<?php
declare(strict_types=1);

require_once __DIR__ . '/database-maintenance.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');

$root = dirname(__DIR__);
$envFile = $root . DIRECTORY_SEPARATOR . '.env';
if (is_file($envFile)) {
    foreach (file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
        if (preg_match('/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/', $line, $m) && getenv($m[1]) === false) {
            putenv($m[1] . '=' . $m[2]);
        }
    }
}

function env_value(string $name, string $default): string {
    $value = getenv($name);
    return $value === false ? $default : $value;
}
function resolve_dir(string $root, string $value): string {
    if (preg_match('/^(?:[A-Za-z]:[\\\\\/]|\/)/', $value)) return rtrim($value, '/\\');
    return $root . DIRECTORY_SEPARATOR . trim($value, './\\');
}

// Minimum seconds between maintenance() sweeps; see that function.
const MAINTENANCE_INTERVAL = 60;
const MAX_REQUEST_BYTES = 10_000_000;

$dataDir = resolve_dir($root, env_value('DATA_DIR', 'data'));
$backupDir = resolve_dir($root, env_value('BACKUP_DIR', 'backups'));
$allowRegistration = strtolower(env_value('ALLOW_REGISTRATION', 'true')) === 'true';
$sessionDays = max(1, (int)env_value('SESSION_DAYS', '30'));
@mkdir($dataDir, 0770, true);
@mkdir($backupDir, 0770, true);

if (!extension_loaded('pdo_sqlite')) {
    http_response_code(500);
    echo json_encode(['error' => '服务器未启用 PHP pdo_sqlite 扩展'], JSON_UNESCAPED_UNICODE);
    exit;
}

$dbPath = $dataDir . DIRECTORY_SEPARATOR . 'kf-knights.db';
$db = new PDO('sqlite:' . $dbPath, null, null, [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
]);
$db->exec('PRAGMA journal_mode=WAL');
$db->exec('PRAGMA foreign_keys=ON');
$db->exec('PRAGMA busy_timeout=5000');
$db->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, username TEXT NOT NULL, username_key TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL, last_used_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS knight_sheets (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, state_json TEXT NOT NULL,
  field_versions_json TEXT NOT NULL DEFAULT '{}', revision INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS sheets_owner_idx ON knight_sheets(user_id, deleted_at, updated_at);
CREATE TABLE IF NOT EXISTS sync_operations (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, operation_id TEXT NOT NULL UNIQUE,
  sheet_id TEXT NOT NULL REFERENCES knight_sheets(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL, client_id TEXT NOT NULL, field_path TEXT NOT NULL,
  value_json TEXT NOT NULL, base_revision INTEGER NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sync_sheet_seq_idx ON sync_operations(sheet_id, seq);
CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  settings_json TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, state_json TEXT NOT NULL, field_versions_json TEXT NOT NULL DEFAULT '{}',
  revision INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS campaigns_owner_idx ON campaigns(user_id,deleted_at,updated_at);
CREATE TABLE IF NOT EXISTS campaign_operations (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, operation_id TEXT NOT NULL UNIQUE,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL, client_id TEXT NOT NULL, field_path TEXT NOT NULL,
  value_json TEXT NOT NULL, base_revision INTEGER NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS campaign_ops_idx ON campaign_operations(campaign_id,seq);
CREATE TABLE IF NOT EXISTS app_meta (
  meta_key TEXT PRIMARY KEY, meta_value TEXT NOT NULL, updated_at TEXT NOT NULL
);
SQL);
$sheetColumns=$db->query('PRAGMA table_info(knight_sheets)')->fetchAll();
if(!array_filter($sheetColumns,fn($column)=>$column['name']==='campaign_id'))$db->exec('ALTER TABLE knight_sheets ADD COLUMN campaign_id TEXT');
$db->exec("UPDATE campaigns SET state_json=json_remove(state_json,'$.expedition','$.log','$.modules.flow')
    WHERE json_type(state_json,'$.expedition') IS NOT NULL
       OR json_type(state_json,'$.log') IS NOT NULL
       OR json_type(state_json,'$.modules.flow') IS NOT NULL");

function stamp(): string { return gmdate('Y-m-d\TH:i:s.v\Z'); }
function uuid4(): string {
    $bytes = random_bytes(16);
    $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
    $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
    $hex = bin2hex($bytes);
    return substr($hex, 0, 8) . '-' . substr($hex, 8, 4) . '-' . substr($hex, 12, 4) . '-' . substr($hex, 16, 4) . '-' . substr($hex, 20);
}
function respond(int $status, array $body, array $headers = []): never {
    http_response_code($status);
    foreach ($headers as $name => $value) header($name . ': ' . $value);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function request_data(bool $preserveObjects = false): array {
    $raw = file_get_contents('php://input', length: MAX_REQUEST_BYTES + 1);
    if (strlen($raw ?: '') > MAX_REQUEST_BYTES) respond(413, ['error' => '请求内容过大']);
    if ($raw === '' || $raw === false) return [];
    try {
        if ($preserveObjects) {
            $data = json_decode($raw, false, 512, JSON_THROW_ON_ERROR);
            if (!$data instanceof stdClass) respond(400, ['error' => 'JSON 格式无效']);
            return (array)$data;
        }
        $data = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        if (!is_array($data)) respond(400, ['error' => 'JSON 格式无效']);
        return $data;
    } catch (JsonException) { respond(400, ['error' => 'JSON 格式无效']); }
}
function text_value(mixed $value, int $max = 5000): string {
    $text = is_scalar($value) ? (string)$value : '';
    return function_exists('mb_substr') ? mb_substr($text, 0, $max) : substr($text, 0, $max);
}
function title_value(mixed $value): string {
    $title = trim(text_value($value, 80));
    return $title === '' ? '未命名骑士' : $title;
}
function knight_catalog(): array {
    return [
        'stoneface'=>'Stoneface','fleischritter'=>'Fleischritter','renholder'=>'Renholder',
        'ser-sonch'=>'Ser Sonch','paracelsa'=>'Paracelsa','ser-ubar'=>'Ser Ubar','kara'=>'Kara',
    ];
}
function default_state(string $knightId='', string $player=''): array {
    $virtues = [];
    foreach (['bravery','tenacity','sagacity','fortitude','might','insight'] as $key) $virtues[$key] = ['value' => 0, 'vice' => [false,false,false,false]];
    $story = [];
    for ($i=0; $i<5; $i++) $story[] = ['quest'=>false,'investigations'=>array_fill(0,3,['attempted'=>false,'success'=>''])];
    $catalog=knight_catalog();
    return [
        'knightId'=>$knightId,'knight'=>$catalog[$knightId]??'','player'=>text_value($player,80),'bane'=>0,'gold'=>0,'leads'=>0,'sigh'=>0,'virtues'=>$virtues,'notes'=>'','prologue'=>false,'story'=>$story,'endgame'=>false,
        'rapport'=>array_fill(0,4,['knight'=>'','hearts'=>[false,false,false],'favor'=>'']),'armory'=>[''],'saints'=>[''],'mercenaries'=>[''],
        'choices'=>(object)[],'choicesUnlocked'=>false,'successfulInvestigations'=>(object)[],'firstDeath'=>false,
    ];
}
// Both formats share the same knight schema. Missing legacy fields get
// defaults, but malformed nested rows must never reach the shared roster.
function validate_imported_sheet(stdClass $sheet, string $label): void {
    $state = (array)$sheet;
    $invalid = static fn(string $key) => respond(400, ['error'=>"$label 的 $key 格式无效"]);
    foreach (['story','rapport','armory','saints','mercenaries'] as $key) {
        if (!array_key_exists($key, $state)) continue;
        if (!is_array($state[$key]) || !array_is_list($state[$key])) $invalid($key);
        foreach ($state[$key] as $index => $entry) {
            $path = "$key.$index";
            if ($key === 'story') {
                if (!$entry instanceof stdClass || !is_array($entry->investigations ?? null)) $invalid("故事章节 $path");
                foreach ($entry->investigations as $i => $item) {
                    if (!$item instanceof stdClass) $invalid("调查记录 $path.investigations.$i");
                }
            } elseif ($key === 'rapport') {
                if (!$entry instanceof stdClass) $invalid("亲和力 $path");
            } else {
                if (!is_string($entry)) $invalid($path);
                validate_value($path, $entry);
            }
        }
    }
    if (array_key_exists('virtues', $state)) {
        if (!$state['virtues'] instanceof stdClass && $state['virtues'] !== []) $invalid('美德');
        foreach ($state['virtues'] as $virtue) {
            if (!$virtue instanceof stdClass || (isset($virtue->vice) && !is_array($virtue->vice))) $invalid('美德');
        }
    }
    foreach (['choices','successfulInvestigations'] as $key) {
        if (array_key_exists($key,$state) && !is_array($state[$key]) && !$state[$key] instanceof stdClass) $invalid($key);
    }
    if (isset($state['notes']) && !is_string($state['notes'])) $invalid('笔记');
    foreach (['notes','bane','gold','leads','sigh'] as $key) {
        if (array_key_exists($key,$state)) validate_value($key,$state[$key]);
    }
}
function default_presentation_state(): array {
    return [
        'scene'=>'map','updatedAt'=>stamp(),'sourceClientId'=>'',
        'settings'=>[
            'mapScale'=>100,'conflictScale'=>100,'conflictRotation'=>90,
            'conflictSwapped'=>false,'conflictBoardVisible'=>true,'conflictBoardAlign'=>'center',
        ],
    ];
}
function default_campaign_state(): array {
    return [
        'schemaVersion'=>2,'kingdom'=>'sunken','leaderSheetId'=>'','party'=>[],'squires'=>[],
        'monsterPool'=>['row'=>0,'cards'=>[],'districts'=>[],'history'=>[]],
        'map'=>['activeKingdom'=>'sunken','kingdoms'=>[
            'sunken'=>['tiles'=>[],'partyTile'=>'','markers'=>[],'round'=>0],
            'stone'=>['tiles'=>[],'partyTile'=>'','markers'=>[],'round'=>0],
        ]],
        'encounter'=>['active'=>false,'monster'=>'','level'=>1,'type'=>'normal','phase'=>'setup','board'=>(object)[],'result'=>''],
        'aibp'=>['monster'=>'','level'=>1,'ai'=>[],'bp'=>[],'discard'=>[],'wounds'=>[],'promotion'=>0,'history'=>[]],
        'modules'=>['map'=>null,'encounter'=>null,'aibp'=>null,'roguePath'=>null],
        'presentation'=>default_presentation_state(),
    ];
}

function normalized_presentation_state(mixed $value): array {
    $base=default_presentation_state();
    if(!is_array($value))return $base;
    $scene=in_array($value['scene']??'', ['map','encounter','conflict','rogue'], true)?$value['scene']:'map';
    $settings=is_array($value['settings']??null)?$value['settings']:[];
    $conflictRotation=((int)($settings['conflictRotation']??90)%360+360)%360;
    $conflictBoardAlign=in_array($settings['conflictBoardAlign']??'', ['top','center','bottom'], true)
        ? $settings['conflictBoardAlign'] : 'center';
    return [
        'scene'=>$scene,
        'updatedAt'=>text_value($value['updatedAt']??$base['updatedAt'],64),
        'sourceClientId'=>text_value($value['sourceClientId']??'',100),
        'settings'=>[
            'mapScale'=>max(50,min(200,(int)($settings['mapScale']??100))),
            'conflictScale'=>max(50,min(200,(int)($settings['conflictScale']??100))),
            'conflictRotation'=>in_array($conflictRotation,[0,90,180,270],true)?$conflictRotation:90,
            'conflictSwapped'=>($settings['conflictSwapped']??false)===true,
            'conflictBoardVisible'=>($settings['conflictBoardVisible']??true)!==false,
            'conflictBoardAlign'=>$conflictBoardAlign,
        ],
    ];
}

function public_aibp_auto_sheet_tokens(array $battle,array $rule): array {
    $monsterId=text_value($battle['monsterId']??'',80);
    $level=max(1,(int)($battle['level']??1));
    $tokens=[];
    $add=function(string $assetId,mixed $count,float $x,float $y)use(&$tokens):void{
        $amount=max(0,(int)$count);
        if($amount)$tokens[]=['assetId'=>$assetId,'count'=>$amount,'x'=>$x,'y'=>$y,'auto'=>true];
    };
    $value=function(string $group,string $key)use($rule):int{
        return max(0,(int)(is_array($rule[$group]??null)?($rule[$group][$key]??0):0));
    };
    if($monsterId==='M_Eggknight'){
        $armor=is_array($rule['eggknight']['armor']??null)?$rule['eggknight']['armor']:[];
        $add('token-armor',$armor[1]??0,56.64,43.0);$add('token-armor',$armor[2]??0,64.0,42.8);$add('token-armor',$armor[3]??0,71.36,42.8);
        $add('token-01',$value('eggknight','counter'),24.3,74.0);$add('token-armor',$value('eggknight','jacked'),96.2,10.4);
    }elseif($monsterId==='M_Stonemason'){
        $armor=is_array($rule['stonemason']['armor']??null)?$rule['stonemason']['armor']:[];
        $add('token-armor',$armor['back']??0,86.38,36.05);$add('token-armor',$armor['right']??0,78.00,60.75);$add('token-armor',$armor['left']??0,94.56,60.21);$add('token-armor',$armor['front']??0,86.28,84.05);
    }elseif($monsterId==='M_Knighteater'){
        $add('token-knighteater-berserk',$value('knighteater','berserk'),25,50);
        if($level>=2)$add('token-01',$value('knighteater','brute'),72,47.5);
    }elseif($monsterId==='M_KnightFen'&&$level>=2){
        $add('token-armor',$value('knightFen','armor'),96.0,8.0);
    }elseif($monsterId==='M_FirstmenLictor'){
        $add('token-01',$rule['lictorDecoyTokens']??0,68.5,8.5);
    }elseif($monsterId==='M_FirstmenWarriors'&&$level>=3){
        $add('token-01',$value('firstmenWarriors','retributionMarkers'),97,28.7);
    }elseif($monsterId==='M_HauntOf'){
        $add('token-01',$value('etherealUnity','counter'),24.3,69.0);
    }elseif($monsterId==='M_Ironcast'&&$level>=2){
        $add('token-01',$value('ironcast','necrofusion'),16.0,66.5);
    }elseif($monsterId==='M_WhiteApe'){
        $add('token-01',$rule['reinforcementTokens']??0,73.7,8.0);
        if($level>=2)$add('token-01',$rule['vengeanceTokens']??0,72.5,88.0);
    }elseif($monsterId==='M_KingLaidLow'&&$level>=2){
        $add('token-01',$value('kingLaidLow','putrid'),73.5,41.0);
    }elseif($monsterId==='M_BogWitch'){
        $positions=[[6.8763,59.1764],[14.0205,59.1083],[21.1545,59.0759]];
        $position=max(0,min(2,$value('bogWitch','position')));
        $add('bog-witch-encounter',1,$positions[$position][0],$positions[$position][1]);
        if($level>=3)$add('token-01',$rule['cookieTokens']??0,94.5,50.5);
    }
    return $tokens;
}

function public_aibp_display_state(mixed $module): ?array {
    if(!is_array($module))return null;
    $battle=is_array($module['battle']??null)?$module['battle']:[];
    $publicKeys=['monsterId','level','clashPhase','mobCount','aiDiscard','aiRemoved','bpDiscard','bpDamage','bpRemoved','activeAI','activeBP','mobTacticCard','lastMobWoundRank','mobActivations','activeMobActivationId','sheetTokens','sheetTraits','singleWounds','doubleWounds','conflictStatus','failureReason','conflictLocation','conflictType','conflictBoard','accursed'];
    $public=[];
    foreach($publicKeys as $key)if(array_key_exists($key,$battle))$public[$key]=$battle[$key];
    $rogue = $battle['rogueBattle'] ?? null;
    if (is_array($rogue) && !empty($rogue['id']) && !empty($rogue['slotId'])) {
        $public['rogueBattle'] = ['id'=>$rogue['id'], 'slotId'=>$rogue['slotId']];
    }
    if(is_array($public['conflictBoard']??null))unset($public['conflictBoard']['foolDeckOrder']);
    $public['bpTrack']=array_map(function($slot){
        if(!is_array($slot))return ['id'=>'','occupied'=>false,'revealed'=>false,'side'=>'face','markers'=>0,'markerTokens'=>(object)[]];
        $revealed=($slot['revealed']??false)===true;
        return [
            'id'=>$revealed?text_value($slot['id']??'',120):'',
            'occupied'=>text_value($slot['id']??'',120)!=='',
            'revealed'=>$revealed,
            'side'=>$revealed&&($slot['side']??'')==='back'?'back':'face',
            'markers'=>max(0,(int)($slot['markers']??0)),
            'markerTokens'=>is_array($slot['markerTokens']??null)?$slot['markerTokens']:new stdClass(),
            'decoy'=>($slot['decoy']??false)===true,
        ];
    },is_array($battle['bpTrack']??null)?$battle['bpTrack']:[]);
    $rule=is_array($battle['ruleState']??null)?$battle['ruleState']:[];
    $public['sheetAutoTokens']=public_aibp_auto_sheet_tokens($battle,$rule);
    $monsterId=text_value($battle['monsterId']??'',80);
    $public['bossMobTrack']=null;
    if($monsterId==='M_KnightFen'){
        $slots=[];
        foreach(array_slice(is_array($rule['doppelgangers']??null)?$rule['doppelgangers']:[],0,10) as $item){
            if(!is_array($item))continue;
            $cards=array_values(array_filter(array_map(fn($id)=>text_value($id,120),is_array($item['cards']??null)?$item['cards']:[])));
            $revealed=($item['revealed']??false)===true;
            $slots[]=['occupied'=>count($cards)>0,'revealed'=>$revealed,'cardCount'=>count($cards),'cardIds'=>$revealed?$cards:[]];
        }
        $public['bossMobTrack']=['type'=>'doppelganger','slots'=>$slots];
    }elseif($monsterId==='M_WhiteApe'){
        $guardians=is_array($rule['guardians']??null)?$rule['guardians']:[];
        $guardianSlots=is_array($guardians['slots']??null)?array_slice($guardians['slots'],0,6):[];
        $carrier=max(0,min(5,(int)($guardians['carrier']??0)));
        $public['bossMobTrack']=['type'=>'guardian','slots'=>array_map(
            fn($occupied,$index)=>['occupied'=>$occupied===true,'carrier'=>$occupied===true&&$index===$carrier],
            array_pad($guardianSlots,6,false),array_keys(array_pad($guardianSlots,6,false))
        )];
    }
    $public['ruleState']=[
        'promotionLevel'=>max(0,(int)($rule['promotionLevel']??0)),
        'pendingCoordinatedAttacks'=>max(0,(int)($rule['pendingCoordinatedAttacks']??0)),
        'reinforcementTokens'=>max(0,(int)($rule['reinforcementTokens']??0)),
        'vengeanceTokens'=>max(0,(int)($rule['vengeanceTokens']??0)),
        'cookieTokens'=>max(0,(int)($rule['cookieTokens']??0)),
        'ruleNotice'=>text_value($rule['ruleNotice']??'',500),
    ];
    $public['aiDeckCount']=is_array($battle['aiDeck']??null)?count($battle['aiDeck']):0;
    $public['bpDeckCount']=is_array($battle['bpDeck']??null)?count($battle['bpDeck']):0;
    $public['deckOrderVisible']=($battle['deckOrderVisible']??true)!==false;
    $public['activeRuleCard']=text_value($rule['ruleCard']??'',120);
    $public['activeRuleCardReason']=text_value($rule['ruleCardReason']??'',200);
    $deckLevels=function(mixed $ids,string $prefix): array {
        if(!is_array($ids))return [];
        $levels=[];
        foreach($ids as $id){
            if(preg_match('/:'.preg_quote($prefix,'/').'([0-3])(?::|$)/',(string)$id,$match))$levels[]=(int)$match[1];
        }
        return $levels;
    };
    $public['aiDeckLevels']=$deckLevels($battle['aiDeck']??[],'AI');
    $public['bpDeckLevels']=$deckLevels($battle['bpDeck']??[],'BP');
    return ['version'=>$module['version']??null,'selectedMonsterId'=>$module['selectedMonsterId']??($battle['monsterId']??''),'battle'=>$public,'updatedAt'=>$module['updatedAt']??null];
}
// Second-screen enrichment: the map module state carries each party member's
// clues but not their virtues (those live in knight_sheets, keyed by sheetId).
// Attach a compact {virtues:{key:value}} map to every knight-type member so the
// conflict showcase can display the six virtues; squires are left untouched and
// keep showing clues. Returns the map module unchanged when nothing to enrich.
function public_map_with_virtues(PDO $db, string $userId, mixed $mapModule): mixed {
    if(!is_array($mapModule))return $mapModule;
    $knights=is_array($mapModule['knights']??null)?$mapModule['knights']:null;
    if(!$knights)return $mapModule;
    $virtueKeys=['bravery','tenacity','sagacity','fortitude','might','insight'];
    $sheetIds=[];
    foreach($knights as $knight){
        if(!is_array($knight)||($knight['memberType']??'')==='squire')continue;
        $sheetId=text_value($knight['sheetId']??'',80);
        if($sheetId!=='')$sheetIds[$sheetId]=true;
    }
    if(!$sheetIds)return $mapModule;
    $ids=array_keys($sheetIds);
    $placeholders=implode(',',array_fill(0,count($ids),'?'));
    $q=$db->prepare("SELECT id,state_json FROM knight_sheets WHERE user_id=? AND deleted_at IS NULL AND id IN ($placeholders)");
    $q->execute(array_merge([$userId],$ids));
    $virtuesBySheet=[];
    foreach($q->fetchAll() as $sheetRow){
        $sheetState=json_decode($sheetRow['state_json'],true);
        $sheetVirtues=is_array($sheetState['virtues']??null)?$sheetState['virtues']:[];
        $compact=[];
        foreach($virtueKeys as $key)$compact[$key]=(int)($sheetVirtues[$key]['value']??0);
        $virtuesBySheet[$sheetRow['id']]=$compact;
    }
    foreach($knights as &$knight){
        if(!is_array($knight)||($knight['memberType']??'')==='squire')continue;
        $sheetId=text_value($knight['sheetId']??'',80);
        if($sheetId!==''&&isset($virtuesBySheet[$sheetId]))$knight['virtues']=$virtuesBySheet[$sheetId];
    }
    unset($knight);
    $mapModule['knights']=$knights;
    return $mapModule;
}
// Signature of the user's knight sheets so the display-state ETag changes when
// a virtue (or any sheet field) is edited even though the campaign revision has
// not moved. Include revisions because multiple edits may share a timestamp.
function knight_sheets_signature(PDO $db, string $userId): string {
    $q=$db->prepare('SELECT id,title,revision,updated_at FROM knight_sheets WHERE user_id=? AND deleted_at IS NULL ORDER BY id');
    $q->execute([$userId]);
    return hash('sha256',json_encode($q->fetchAll(),JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES));
}

// Remap references in module states and their undo snapshots as well as the
// campaign roster. Internal piece IDs are unrelated and must remain unchanged.
function remap_imported_sheet_references(array|stdClass $value, array $sheetMap): array|stdClass {
    foreach($value as $key=>&$item){
        if(is_string($item)&&in_array($key,['sheetId','leaderSheetId'],true))$item=$sheetMap[$item]??$item;
        elseif($key==='party'&&is_array($item))$item=array_map(fn($id)=>is_string($id)?($sheetMap[$id]??$id):$id,$item);
        elseif(is_array($item)||$item instanceof stdClass)$item=remap_imported_sheet_references($item,$sheetMap);
    }
    unset($item);
    return $value;
}
function ensure_default_campaign(PDO $db,string $userId): string {
    $q=$db->prepare('SELECT id FROM campaigns WHERE user_id=? AND deleted_at IS NULL ORDER BY created_at LIMIT 1');$q->execute([$userId]);
    $id=$q->fetchColumn();
    if(!$id){$id=uuid4();$time=stamp();$q=$db->prepare('INSERT INTO campaigns(id,user_id,name,state_json,created_at,updated_at) VALUES(?,?,?,?,?,?)');$q->execute([$id,$userId,'默认战役',json_encode(default_campaign_state(),JSON_UNESCAPED_UNICODE),$time,$time]);}
    return (string)$id;
}
function owned_campaign(PDO $db,string $id,string $userId,bool $deleted=false): ?array {
    $q=$db->prepare('SELECT * FROM campaigns WHERE id=? AND user_id=?'.($deleted?'':' AND deleted_at IS NULL'));$q->execute([$id,$userId]);return $q->fetch()?:null;
}
function parsed_campaign(array $row): array {
    $row['state']=json_decode($row['state_json'],true);$row['fieldVersions']=json_decode($row['field_versions_json'],true);
    $row['deleted']=$row['deleted_at']!==null;unset($row['state_json'],$row['field_versions_json']);return $row;
}
function user_from_session(PDO $db): ?array {
    $token = $_COOKIE['kf_session'] ?? '';
    if ($token === '') return null;
    $hash = hash('sha256', $token);
    $q = $db->prepare('SELECT u.id,u.username FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1');
    $q->execute([$hash, stamp()]);
    $user = $q->fetch();
    if ($user) {
        $u = $db->prepare('UPDATE sessions SET last_used_at=? WHERE token_hash=?');
        $u->execute([stamp(), $hash]);
    }
    return $user ?: null;
}
function require_user(PDO $db): array {
    $user = user_from_session($db);
    if (!$user) respond(401, ['error'=>'请先登录']);
    return $user;
}
function owned_sheet(PDO $db, string $id, string $userId, bool $deleted = false): ?array {
    $sql = 'SELECT * FROM knight_sheets WHERE id=? AND user_id=?' . ($deleted ? '' : ' AND deleted_at IS NULL');
    $q = $db->prepare($sql); $q->execute([$id,$userId]); return $q->fetch() ?: null;
}
function parsed_sheet(array $row): array {
    $row['state'] = json_decode($row['state_json'], true);
    $row['fieldVersions'] = json_decode($row['field_versions_json'], true);
    $row['deleted'] = $row['deleted_at'] !== null;
    unset($row['state_json'],$row['field_versions_json']);
    return $row;
}
function normalize_story_markers(mixed $value): array {
    if (!is_array($value)) return [];
    $markers=[];
    foreach (array_slice($value,0,100,true) as $id=>$checked) {
        if ($checked===true && is_string($id) && preg_match('/^[a-z0-9-]{3,80}$/',$id)) $markers[$id]=true;
    }
    return $markers;
}
function normalize_password_records(mixed $value): array {
    if (!is_array($value)) return [];
    $records=[];$seen=[];$symbols=['dot','filled','outline'];
    foreach (array_slice($value,0,100) as $record) {
        if (!is_array($record)) continue;
        $id=(string)($record['id']??'');if(!preg_match('/^[A-Za-z0-9_-]{8,100}$/',$id)||isset($seen[$id]))continue;
        $matrix=is_array($record['matrix']??null)?array_values($record['matrix']):[];
        $matrix=array_map(fn($symbol)=>in_array($symbol,$symbols,true)?$symbol:'dot',array_pad(array_slice($matrix,0,6),6,'dot'));
        $number=preg_replace('/\D/','',(string)($record['number']??''));$number=substr($number,0,8);
        $records[]=['id'=>$id,'matrix'=>$matrix,'number'=>$number];$seen[$id]=true;
    }
    return $records;
}
function load_user_settings(PDO $db,string $userId): array {
    $q=$db->prepare('SELECT settings_json FROM user_settings WHERE user_id=?');$q->execute([$userId]);$raw=$q->fetchColumn();
    if($raw===false)return [];$settings=json_decode((string)$raw,true);return is_array($settings)?$settings:[];
}
function store_user_settings(PDO $db,string $userId,array $settings): void {
    $q=$db->prepare('INSERT INTO user_settings(user_id,settings_json,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET settings_json=excluded.settings_json,updated_at=excluded.updated_at');
    $q->execute([$userId,json_encode($settings,JSON_UNESCAPED_UNICODE),stamp()]);
}
function public_user_settings(array $settings): array {
    $markers=normalize_story_markers($settings['storyMarkers']??[]);
    return ['storyMarkers'=>$markers?:new stdClass(),'passwords'=>normalize_password_records($settings['passwords']??[]),'jura'=>is_array($settings['jura']??null)?$settings['jura']:null];
}
// Runs inside the settings transaction, after operation-ID deduplication.
function apply_jura_payments(PDO $db, string $userId, array $operation, mixed $current): void {
    $payments = $operation['payments'];
    if (!is_array($payments) || !array_is_list($payments) || !$payments || !array_key_exists('previousJura',$operation)) {
        respond(400, ['error'=>'尤拉支付记录无效']);
    }
    $stale = static function () use ($db, $operation): never {
        $db->exec('ROLLBACK');
        respond(409, ['error'=>'骑士余额或尤拉记录已变化，本次支付未执行，请核对后重试', 'rejectedId'=>$operation['id']]);
    };
    if ($current !== $operation['previousJura']) $stale();
    $seen = [];
    $update = $db->prepare('UPDATE knight_sheets SET state_json=?, field_versions_json=?, revision=?, updated_at=? WHERE id=? AND user_id=?');
    foreach ($payments as $payment) {
        $id = $payment['sheetId'] ?? null;
        $delta = $payment['delta'] ?? null;
        if (!is_string($id) || isset($seen[$id]) || !is_int($delta) || !$delta || abs($delta)>20 || !is_int($payment['before'] ?? null)) {
            respond(400, ['error'=>'尤拉支付金额无效']);
        }
        $seen[$id] = true;
        $sheet = owned_sheet($db,$id,$userId);
        if (!$sheet) $stale();
        $state = json_decode($sheet['state_json'],true,512,JSON_THROW_ON_ERROR);
        $balance = $payment['before'] + $delta;
        if (($state['gold'] ?? 0) !== $payment['before'] || $balance < 0 || $balance > 99999) $stale();
        $versions = json_decode($sheet['field_versions_json'],true,512,JSON_THROW_ON_ERROR);
        $versions['gold'] = $revision = (int)$sheet['revision'] + 1;
        $state['gold'] = $balance;
        $update->execute([json_encode($state,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR),json_encode($versions),$revision,stamp(),$id,$userId]);
    }
}

function apply_user_settings_operations(array $settings, array $operations, PDO $db, string $userId): array {
    $applied = is_array($settings['_appliedOperations'] ?? null) ? $settings['_appliedOperations'] : [];
    $markers = normalize_story_markers($settings['storyMarkers'] ?? []);
    $passwords = array_column(normalize_password_records($settings['passwords'] ?? []), null, 'id');
    $jura = $settings['jura'] ?? null;
    foreach ($operations as $operation) {
        $id = is_array($operation) ? ($operation['id'] ?? null) : null;
        if (!is_string($id) || !preg_match('/^[A-Za-z0-9_-]{8,100}$/D', $id) || !array_key_exists('value', $operation)) {
            respond(400, ['error' => '账号共享记录操作无效']);
        }
        if (isset($applied[$id])) continue;
        $value = $operation['value'];
        $key = $operation['key'] ?? null;
        switch ($operation['section'] ?? '') {
            case 'storyMarkers':
                if (!is_string($key) || !is_bool($value) || !normalize_story_markers([$key => true])) {
                    respond(400, ['error' => '永久故事标记无效']);
                }
                if ($value) $markers[$key] = true;
                else unset($markers[$key]);
                break;
            case 'passwords':
                if (!is_string($key) || !preg_match('/^[A-Za-z0-9_-]{8,100}$/D', $key)) {
                    respond(400, ['error' => '密码记录无效']);
                }
                if ($value === null) {
                    unset($passwords[$key]);
                } elseif (is_array($value) && ($value['create'] ?? false) === true) {
                    if (count($passwords) < 100) $passwords[$key] ??= ['id'=>$key,'matrix'=>array_fill(0,6,'dot'),'number'=>''];
                } elseif (is_array($value) && is_string($value['number'] ?? null) && preg_match('/^[0-9]{0,8}$/D', $value['number'])) {
                    if (isset($passwords[$key])) $passwords[$key]['number'] = $value['number'];
                } elseif (is_array($value) && is_int($value['cell'] ?? null) && $value['cell'] >= 0 && $value['cell'] < 6
                    && in_array($value['symbol'] ?? null, ['dot','filled','outline'], true)) {
                    if (isset($passwords[$key])) $passwords[$key]['matrix'][$value['cell']] = $value['symbol'];
                } else respond(400, ['error' => '密码记录无效']);
                break;
            case 'jura':
                if ($value !== null && !is_array($value)) respond(400, ['error' => '尤拉记录无效']);
                if (array_key_exists('payments',$operation)) apply_jura_payments($db,$userId,$operation,$jura);
                $jura = $value;
                break;
            case 'legacy':
                if (!is_array($value)) respond(400, ['error' => '旧版共享记录无效']);
                $markers = normalize_story_markers($value['storyMarkers'] ?? []);
                $passwords = array_column(normalize_password_records($value['passwords'] ?? []), null, 'id');
                $jura = is_array($value['jura'] ?? null) ? $value['jura'] : null;
                break;
            default:
                respond(400, ['error' => '账号共享记录操作无效']);
        }
        $applied[$id] = true;
    }
    return ['storyMarkers'=>$markers,'passwords'=>array_values($passwords),'jura'=>$jura,
        '_appliedOperations'=>array_slice($applied,-2048,null,true)];
}
function &path_ref(array &$root, array $parts): mixed {
    $ref =& $root;
    foreach ($parts as $part) {
        if (!is_array($ref)) $ref = [];
        if (!array_key_exists($part, $ref)) $ref[$part] = [];
        $ref =& $ref[$part];
    }
    return $ref;
}
function get_path(array $root, string $path): mixed {
    $value = $root;
    foreach (explode('.', $path) as $part) {
        if (!is_array($value) || !array_key_exists($part, $value)) return null;
        $value = $value[$part];
    }
    return $value;
}
function set_path(array &$root, string $path, mixed $value): void {
    $parts = array_values(array_filter(explode('.', $path), fn($v)=>$v!==''));
    if (!$parts || count($parts)>8) respond(400,['error'=>'字段路径无效']);
    foreach ($parts as $part) if (!preg_match('/^[A-Za-z0-9_-]+$/', $part)) respond(400,['error'=>'字段路径无效']);
    $last = array_pop($parts);
    $parent =& path_ref($root, $parts);
    $parent[$last] = $value;
}
function validate_value(string $path, mixed $value): void {
    if (in_array($path,['knight','knightId'],true)) respond(400,['error'=>'骑士身份在创建后不可更改']);
    $encoded = json_encode($value, JSON_UNESCAPED_UNICODE);
    $limit = str_starts_with($path, 'modules.') ? 1_500_000 : 20_000;
    if ($encoded === false || strlen($encoded)>$limit) respond(400,['error'=>'字段内容无效或过长']);
    if (in_array($path,['bane','gold','leads','sigh'],true) && (!is_int($value) || $value<0 || $value>99999)) respond(400,['error'=>'数值超出范围']);
    if (preg_match('/^story\.\d+\.investigations\.\d+\.success$/',$path) && $value!=='' && (!is_int($value) || $value<0 || $value>99)) respond(400,['error'=>'调查数字超出范围']);
}
function map_state_round(mixed $value): int {
    if (!is_array($value)) return 0;
    $round=$value['round']??0;
    return is_int($round)?max(0,$round):0;
}
const MAP_CLUE_TYPES = ['martial', 'errant', 'historic', 'mystic'];

function map_clue_path(string $path): ?array {
    if (!preg_match('/^modules\.map\.knights\.(0|[1-9][0-9]*)\.clues\.(martial|errant|historic|mystic)$/D', $path, $match)) return null;
    return [(int)$match[1], $match[2]];
}

function map_squire_indexes(mixed $map): array {
    $indexes = [];
    if (!is_array($map['knights'] ?? null)) return $indexes;
    foreach ($map['knights'] as $index => $knight) {
        $id = $knight['sheetId'] ?? null;
        if (($knight['memberType'] ?? null) === 'squire' && is_int($index) && is_string($id) && $id !== '') {
            $indexes[$id] ??= $index;
        }
    }
    return $indexes;
}

function map_clue_version_key(string $squireId, string $clue): string {
    return "modules.map.squireClues.$squireId.$clue";
}

function migrate_indexed_map_clue_versions(array &$versions, mixed $map): void {
    $squires = array_flip(map_squire_indexes($map));
    foreach ($versions as $path => $revision) {
        $cluePath = map_clue_path((string)$path);
        if ($cluePath === null) continue;
        [$index, $clue] = $cluePath;
        // A newer whole map may have reordered the members or changed the
        // clue, so only carry forward indexed edits after that snapshot.
        if (isset($squires[$index]) && $revision > ($versions['modules.map'] ?? 0)) {
            $key = map_clue_version_key((string)$squires[$index], $clue);
            $versions[$key] = max($revision, $versions[$key] ?? 0);
        }
        unset($versions[$path]);
    }
}

function resolve_map_clue_write(array $state, array $versions, array $op, array $cluePath, int $base): array {
    [$index, $clue] = $cluePath;
    $map = get_path($state, 'modules.map');
    $indexes = map_squire_indexes($map);
    $delta = $op['clueDelta'] ?? null;
    if (array_key_exists('squireId', $op) || array_key_exists('clueDelta', $op)) {
        $squireId = $op['squireId'] ?? null;
        if (!is_string($squireId) || $squireId === '' || !in_array($delta, [-1, 1], true)) {
            respond(400, ['error'=>'侍从线索调整无效']);
        }
        if (!isset($indexes[$squireId])) respond(409, ['error'=>'该侍从已不在地图队伍中']);
        $index = $indexes[$squireId];
    } else {
        $squireId = array_search($index, $indexes, true);
        if ($squireId === false) respond(409, ['error'=>'该侍从已不在地图队伍中']);
    }
    $key = map_clue_version_key((string)$squireId, $clue);
    if ($delta === null) {
        // An older client supplies an absolute count and an array index.
        // After a competing edit neither is safe to apply without refreshing.
        if (max($versions['modules.map'] ?? 0, $versions[$key] ?? 0) > $base) {
            respond(409, ['error'=>'地图线索已有新修改，请刷新后重试']);
        }
        $value = $op['value'] ?? null;
        if (!is_int($value) || $value < 0) respond(400, ['error'=>'侍从线索数值无效']);
    } else {
        $current = max(0, (int)($map['knights'][$index]['clues'][$clue] ?? 0));
        $value = $current;
        if ($delta < 0 || $current < PHP_INT_MAX) $value = max(0, $current + $delta);
    }
    return ["modules.map.knights.$index.clues.$clue", $key, $value];
}

function merge_newer_map_clues(array $previous, array $incoming, array $versions, int $base): array {
    $previousIndexes = map_squire_indexes($previous);
    foreach (map_squire_indexes($incoming) as $id => $index) {
        if (!isset($previousIndexes[$id])) continue;
        foreach (MAP_CLUE_TYPES as $clue) {
            $current = $previous['knights'][$previousIndexes[$id]]['clues'][$clue] ?? 0;
            if (($versions[map_clue_version_key((string)$id, $clue)] ?? 0) > $base && ($incoming['knights'][$index]['clues'][$clue] ?? 0) !== $current) {
                $incoming['knights'][$index]['clues'][$clue] = $current;
            }
        }
    }
    return $incoming;
}

function record_map_clue_versions(mixed $previous, mixed $selected, array &$versions, int $revision): void {
    $previousIndexes = map_squire_indexes($previous);
    foreach (map_squire_indexes($selected) as $id => $index) {
        foreach (MAP_CLUE_TYPES as $clue) {
            $before = isset($previousIndexes[$id]) ? $previous['knights'][$previousIndexes[$id]]['clues'][$clue] ?? 0 : 0;
            $after = $selected['knights'][$index]['clues'][$clue] ?? 0;
            if ($before !== $after) $versions[map_clue_version_key((string)$id, $clue)] = $revision;
        }
    }
}

function resolve_campaign_sync_conflict(string $path, mixed $previous, mixed $incoming, array $versions, int $base): array {
    $result=['value'=>$incoming,'resolution'=>'incoming'];
    if($path!=='modules.map')return $result;
    $merged = is_array($previous) && is_array($incoming) ? merge_newer_map_clues($previous, $incoming, $versions, $base) : $incoming;
    if (($versions[$path] ?? 0) <= $base && $merged === $incoming) return $result;
    $previousRound=map_state_round($previous);$incomingRound=map_state_round($incoming);
    $result['previousRound']=$previousRound;$result['incomingRound']=$incomingRound;
    if($previousRound>$incomingRound){$result['value']=$previous;$result['resolution']='existing';}
    elseif ($merged !== $incoming) {$result['value']=$merged;$result['resolution']='merged';}
    return $result;
}
function create_backup(PDO $db, string $backupDir, string $label='manual'): string {
    return database_state_backup($db, $backupDir, $label);
}
function migrate_global_knights(PDO $db, string $backupDir): void {
    $key='global-knights-v1';$q=$db->prepare('SELECT meta_value FROM app_meta WHERE meta_key=?');$q->execute([$key]);if($q->fetchColumn()!==false)return;
    $count=(int)$db->query('SELECT COUNT(*) FROM knight_sheets')->fetchColumn();if($count>0)create_backup($db,$backupDir,'before-global-knights');
    $rows=$db->query('SELECT id,user_id,title,state_json,updated_at,deleted_at FROM knight_sheets ORDER BY user_id,updated_at DESC')->fetchAll();
    $canonical=[];$replace=[];$duplicates=[];
    foreach($rows as $row){
        if($row['deleted_at']!==null)continue;$state=json_decode($row['state_json'],true);$knightId=is_array($state)?(string)($state['knightId']??''):'';if($knightId==='')continue;
        $group=$row['user_id'].'|'.$knightId;if(!isset($canonical[$group]))$canonical[$group]=$row['id'];else{$replace[$row['id']]=$canonical[$group];$duplicates[]=$row['id'];}
    }
    $db->beginTransaction();
    try{
        if($replace){
            $campaigns=$db->query('SELECT id,state_json FROM campaigns')->fetchAll();$updateCampaign=$db->prepare('UPDATE campaigns SET state_json=?,revision=revision+1,updated_at=? WHERE id=?');
            foreach($campaigns as $campaign){$state=json_decode($campaign['state_json'],true);if(!is_array($state))continue;$changed=false;$leader=(string)($state['leaderSheetId']??'');if(isset($replace[$leader])){$state['leaderSheetId']=$replace[$leader];$changed=true;}
                $party=is_array($state['party']??null)?$state['party']:[];$mapped=array_values(array_unique(array_map(fn($id)=>$replace[(string)$id]??$id,$party)));if($mapped!==$party){$state['party']=$mapped;$changed=true;}
                if($changed)$updateCampaign->execute([json_encode($state,JSON_UNESCAPED_UNICODE),stamp(),$campaign['id']]);
            }
            $archive=$db->prepare('UPDATE knight_sheets SET title=title||"（跨战役合并备份）",deleted_at=?,updated_at=?,campaign_id=NULL WHERE id=?');$time=stamp();foreach($duplicates as $id)$archive->execute([$time,$time,$id]);
        }
        $db->exec('UPDATE knight_sheets SET campaign_id=NULL');$q=$db->prepare('INSERT INTO app_meta(meta_key,meta_value,updated_at) VALUES(?,?,?)');$q->execute([$key,'complete',stamp()]);$db->commit();
    }catch(Throwable $e){$db->rollBack();throw $e;}
}
function backup_source_signature(PDO $db): string {
    $queries=[
        'SELECT id,username,password_hash,active,created_at FROM users ORDER BY id',
        'SELECT id,user_id,title,version,state_json,field_versions_json,revision,created_at,updated_at,deleted_at,campaign_id FROM knight_sheets ORDER BY id',
        'SELECT id,user_id,name,state_json,field_versions_json,revision,created_at,updated_at,deleted_at FROM campaigns ORDER BY id',
        'SELECT user_id,settings_json,updated_at FROM user_settings ORDER BY user_id',
        // sync_operations and campaign_operations are history, not current state.
        'SELECT meta_key,meta_value,updated_at FROM app_meta ORDER BY meta_key',
    ];
    $hash=hash_init('sha256');
    foreach($queries as $query){
        foreach($db->query($query,PDO::FETCH_NUM) as $row){
            hash_update($hash,json_encode($row,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES));
            hash_update($hash,"\n");
        }
        hash_update($hash,"\0");
    }
    return hash_final($hash);
}
function unique_sheet_title(PDO $db, string $userId, mixed $value, string $excludeId = ''): string {
    $base = title_value($value); $used = [];
    $q = $db->prepare('SELECT title FROM knight_sheets WHERE user_id=? AND deleted_at IS NULL AND id<>?'); $q->execute([$userId, $excludeId]);
    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $title) $used[(string)$title] = true;
    if (!isset($used[$base])) return $base;
    for ($n=1;;$n++) { $suffix=(string)$n; $prefix=function_exists('mb_substr')?mb_substr($base,0,max(1,80-(function_exists('mb_strlen')?mb_strlen($suffix):strlen($suffix)))):substr($base,0,max(1,80-strlen($suffix))); $candidate=$prefix.$suffix; if(!isset($used[$candidate])) return $candidate; }
}
function unique_title_from_set(array &$used, mixed $value): string {
    $base=title_value($value); if(!isset($used[$base])){$used[$base]=true;return $base;}
    for($n=1;;$n++){$suffix=(string)$n;$prefix=function_exists('mb_substr')?mb_substr($base,0,max(1,80-(function_exists('mb_strlen')?mb_strlen($suffix):strlen($suffix)))):substr($base,0,max(1,80-strlen($suffix)));$candidate=$prefix.$suffix;if(!isset($used[$candidate])){$used[$candidate]=true;return $candidate;}}
}
function prune_backups(string $backupDir, int $limit=50): void {
    $files=glob($backupDir.DIRECTORY_SEPARATOR.'*.db')?:[];
    usort($files,fn($a,$b)=>(filemtime($b)<=>filemtime($a))?:strcmp(basename($b),basename($a)));
    foreach(array_slice($files,$limit) as $file)@unlink($file);
}
/**
 * Housekeeping runs on every request, but nothing here is time critical:
 * expired sessions are already filtered out by user_from_session(), and the
 * trash cutoff is 30 days.  backup_source_signature() rescans every sheet and
 * campaign, so on a busy screen (the second display polls once a second) this
 * was a full table scan per second for no benefit.  Run it at most once a
 * minute, tracked by the mtime of a marker file next to the backups.
 */
function maintenance(PDO $db, string $backupDir): void {
    $tick = $backupDir.DIRECTORY_SEPARATOR.'.maintenance-tick';
    $last = is_file($tick) ? (int)@filemtime($tick) : 0;
    if ($last !== 0 && time()-$last < MAINTENANCE_INTERVAL) return;
    // Claim the slot before doing the work so concurrent requests bail out.
    // If the marker cannot be written we simply fall through every time,
    // which is the previous behaviour.
    @touch($tick);
    // Existing installations also need their pre-placeholder history archived.
    // A persistent migration marker makes subsequent sweeps a single lookup.
    try {
        database_maintain_operation_storage($db, $backupDir);
    } catch (Throwable $e) {
        // Failed archival never discards a payload; retry on the next sweep.
        error_log('Operation storage maintenance deferred: ' . $e->getMessage());
    }
    $cutoff = gmdate('Y-m-d\TH:i:s.v\Z', time()-30*86400);
    $q=$db->prepare('DELETE FROM knight_sheets WHERE deleted_at IS NOT NULL AND deleted_at<?');$q->execute([$cutoff]);
    $q=$db->prepare('DELETE FROM campaigns WHERE deleted_at IS NOT NULL AND deleted_at<?');$q->execute([$cutoff]);
    $q=$db->prepare('DELETE FROM sessions WHERE expires_at<?');$q->execute([stamp()]);
    $marker=$backupDir.DIRECTORY_SEPARATOR.'.backup-state.json';
    $state=[];
    if(is_file($marker)){$decoded=json_decode((string)file_get_contents($marker),true);if(is_array($decoded))$state=$decoded;}
    $signature=backup_source_signature($db);
    $lastAt=(int)($state['created_at']??0);
    $changed=($state['source_signature']??'')!==$signature;
    if($lastAt===0||($changed&&time()-$lastAt>=3600)){
        create_backup($db,$backupDir,'automatic');
        file_put_contents($marker,json_encode(['created_at'=>time(),'source_signature'=>$signature],JSON_UNESCAPED_SLASHES),LOCK_EX);
    }
    prune_backups($backupDir);
}

/**
 * AIBP keeps its undo/step history inside modules.aibp.history.  Only the
 * campaign currently being edited needs that history; keeping it in every
 * campaign makes each sync operation needlessly huge.  The campaign state
 * itself remains intact for all other campaigns, with only their history
 * cleared.
 */
function retain_active_aibp_history(PDO $db, string $activeCampaignId, string $userId): void {
    $q = $db->prepare('SELECT id,state_json FROM campaigns WHERE user_id=? AND deleted_at IS NULL AND id<>?');
    $q->execute([$userId, $activeCampaignId]);
    $update = $db->prepare('UPDATE campaigns SET state_json=?,revision=revision+1,updated_at=? WHERE id=?');
    foreach ($q->fetchAll() as $other) {
        $state = json_decode($other['state_json'], true);
        if (!is_array($state)) continue;
        $changed = false;
        foreach (['aibp', 'modules'] as $container) {
            if ($container === 'aibp') {
                if (is_array($state['aibp'] ?? null) && !empty($state['aibp']['history'])) {
                    $state['aibp']['history'] = [];
                    $changed = true;
                }
                continue;
            }
            if (is_array($state['modules']['aibp'] ?? null) && !empty($state['modules']['aibp']['history'])) {
                $state['modules']['aibp']['history'] = [];
                $changed = true;
            }
            foreach (['encounters','rogueEncounters'] as $group) {
                $entries = $state['modules']['aibp'][$group] ?? null;
                if (!is_array($entries)) continue;
                foreach ($entries as $key=>$entry) {
                    if (empty($entry['history'])) continue;
                    $state['modules']['aibp'][$group][$key]['history'] = [];
                    $changed = true;
                }
            }
        }
        if ($changed) $update->execute([json_encode($state, JSON_UNESCAPED_UNICODE), stamp(), $other['id']]);
    }
}

function is_aibp_operation_path(mixed $path): bool {
    $path = (string)$path;
    return $path === 'aibp' || str_starts_with($path, 'aibp.') || $path === 'modules.aibp';
}

migrate_global_knights($db, $backupDir);
maintenance($db, $backupDir);
$route = trim((string)($_GET['route'] ?? ''), '/');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($route === 'health') respond(200,['ok'=>true,'time'=>stamp()]);
    if ($route === 'config') respond(200,['registration'=>$allowRegistration,'atomicJura'=>true]);
    if ($route === 'auth/me') respond(200,['user'=>user_from_session($db)]);
    if ($route === 'auth/register' && $method === 'POST') {
        if (!$allowRegistration) respond(403,['error'=>'服务器已关闭新用户注册']);
        $data=request_data();$username=trim(text_value($data['username']??'',32));$key=function_exists('mb_strtolower')?mb_strtolower($username):strtolower($username);$password=$data['password']??'';
        if(!preg_match('/^[\p{L}\p{N}_.-]{3,32}$/u',$username)||!is_string($password)||strlen($password)<8||strlen($password)>128)respond(400,['error'=>'用户名需为 3–32 位，密码至少 8 位']);
        try{$q=$db->prepare('INSERT INTO users(id,username,username_key,password_hash,created_at) VALUES(?,?,?,?,?)');$q->execute([uuid4(),$username,$key,password_hash($password,PASSWORD_ARGON2ID),stamp()]);}
        catch(PDOException $e){if(str_contains($e->getMessage(),'UNIQUE'))respond(409,['error'=>'用户名已存在']);throw $e;}
        login_user($db,$key,$password,$sessionDays);
    }
    if ($route === 'auth/login' && $method === 'POST') {$data=request_data();$name=trim(text_value($data['username']??'',32));$key=function_exists('mb_strtolower')?mb_strtolower($name):strtolower($name);login_user($db,$key,$data['password']??'',$sessionDays);}
    if ($route === 'auth/logout' && $method === 'POST') {
        $token=$_COOKIE['kf_session']??'';if($token!==''){$q=$db->prepare('DELETE FROM sessions WHERE token_hash=?');$q->execute([hash('sha256',$token)]);}
        setcookie('kf_session','',['expires'=>1,'path'=>'/','httponly'=>true,'samesite'=>'Strict']);respond(200,['ok'=>true]);
    }
    $user=require_user($db);
    $defaultCampaignId=ensure_default_campaign($db,$user['id']);
    if ($route === 'user-settings' && $method === 'GET') respond(200,['settings'=>public_user_settings(load_user_settings($db,$user['id']))]);
    if ($route === 'user-settings' && $method === 'PATCH') {
        $data=request_data();
        $hasOperations=array_key_exists('operations',$data);
        if($hasOperations&&(!is_array($data['operations'])||!array_is_list($data['operations'])||count($data['operations'])>200))respond(400,['error'=>'账号共享记录操作无效']);
        if(!$hasOperations&&!array_key_exists('storyMarkers',$data)&&!array_key_exists('passwords',$data)&&!array_key_exists('jura',$data))respond(400,['error'=>'账号共享记录无效']);
        if(array_key_exists('storyMarkers',$data)&&!is_array($data['storyMarkers']))respond(400,['error'=>'永久故事标记无效']);
        if(array_key_exists('passwords',$data)&&!is_array($data['passwords']))respond(400,['error'=>'密码记录无效']);
        if(array_key_exists('jura',$data)&&$data['jura']!==null&&!is_array($data['jura']))respond(400,['error'=>'尤拉记录无效']);
        $db->exec('BEGIN IMMEDIATE');
        try{
            $settings=load_user_settings($db,$user['id']);
            if($hasOperations)$settings=apply_user_settings_operations($settings,$data['operations'],$db,$user['id']);
            else{
                if(array_key_exists('storyMarkers',$data))$settings['storyMarkers']=normalize_story_markers($data['storyMarkers']);
                if(array_key_exists('passwords',$data))$settings['passwords']=normalize_password_records($data['passwords']);
                if(array_key_exists('jura',$data))$settings['jura']=$data['jura'];
            }
            store_user_settings($db,$user['id'],$settings);
            $db->exec('COMMIT');
        }catch(Throwable $error){$db->exec('ROLLBACK');throw $error;}
        respond(200,['settings'=>public_user_settings($settings)]);
    }
    if ($route === 'campaigns' && $method === 'GET') {
        $trash=($_GET['trash']??'')==='1';$q=$db->prepare('SELECT id,name,revision,created_at,updated_at,deleted_at FROM campaigns WHERE user_id=? AND deleted_at IS '.($trash?'NOT NULL':'NULL').' ORDER BY updated_at DESC');$q->execute([$user['id']]);
        $rows=$q->fetchAll();foreach($rows as &$row)$row['deleted']=$row['deleted_at']!==null;respond(200,['campaigns'=>$rows,'defaultCampaignId'=>$defaultCampaignId]);
    }
    if ($route === 'campaigns' && $method === 'POST') {
        $data=request_data();$id=uuid4();$time=stamp();$state=default_campaign_state();$q=$db->prepare('INSERT INTO campaigns(id,user_id,name,state_json,created_at,updated_at) VALUES(?,?,?,?,?,?)');
        $q->execute([$id,$user['id'],title_value($data['name']??'新战役'),json_encode($state,JSON_UNESCAPED_UNICODE),$time,$time]);respond(201,['campaign'=>parsed_campaign(owned_campaign($db,$id,$user['id']))]);
    }
    if ($route === 'display-state' && $method === 'GET') {
        $id=(string)($_GET['campaignId']??$defaultCampaignId);$row=owned_campaign($db,$id,$user['id']);if(!$row)respond(404,['error'=>'战役不存在']);
        // Fold the knight-sheet signature into the ETag so virtue edits (which
        // do not bump the campaign revision) still refresh the second screen.
        $etag='"'.hash('sha256',$row['id'].':'.$row['revision'].':'.$row['updated_at'].':'.knight_sheets_signature($db,$user['id'])).'"';
        header('Cache-Control: private, no-cache');header('ETag: '.$etag);
        if(trim((string)($_SERVER['HTTP_IF_NONE_MATCH']??''))===$etag){http_response_code(304);exit;}
        $state=json_decode($row['state_json'],true);if(!is_array($state))$state=[];
        $modules=is_array($state['modules']??null)?$state['modules']:[];
        respond(200,[
            'campaign'=>['id'=>$row['id'],'name'=>$row['name'],'revision'=>(int)$row['revision'],'updatedAt'=>$row['updated_at'],'kingdom'=>$state['monsterPool']['kingdom']??$state['kingdom']??'sunken'],
            'presentation'=>normalized_presentation_state($state['presentation']??null),
            'modules'=>['map'=>public_map_with_virtues($db,$user['id'],$modules['map']??null),'encounter'=>$modules['encounter']??null,'aibp'=>public_aibp_display_state($modules['aibp']??null),'roguePath'=>$modules['roguePath']??null],
        ],['ETag'=>$etag,'Cache-Control'=>'private, no-cache']);
    }
    if (preg_match('/^campaigns\/([a-f0-9-]+)(?:\/(copy|trash|restore))?$/',$route,$m)) {
        $action=$m[2]??'';$row=owned_campaign($db,$m[1],$user['id'],$action==='restore');if(!$row)respond(404,['error'=>'战役不存在']);
        if($action===''&&$method==='GET')respond(200,['campaign'=>parsed_campaign($row)]);
        if($action===''&&$method==='PATCH'){$data=request_data();$q=$db->prepare('UPDATE campaigns SET name=?,updated_at=? WHERE id=?');$q->execute([title_value($data['name']??''),stamp(),$row['id']]);respond(200,['ok'=>true]);}
        if($action==='copy'&&$method==='POST'){
            $id=uuid4();$time=stamp();$state=json_decode($row['state_json'],true);
            if(is_array($state['modules']['roguePath']['slots']??null))$state['modules']['roguePath']['campaignId']=$id;
            $q=$db->prepare('INSERT INTO campaigns(id,user_id,name,state_json,created_at,updated_at) VALUES(?,?,?,?,?,?)');$q->execute([$id,$user['id'],$row['name'].'（副本）',json_encode($state,JSON_UNESCAPED_UNICODE),$time,$time]);respond(201,['id'=>$id]);
        }
        if($action==='trash'&&$method==='POST'){
            $q=$db->prepare('SELECT COUNT(*) FROM campaigns WHERE user_id=? AND deleted_at IS NULL');$q->execute([$user['id']]);if((int)$q->fetchColumn()<=1)respond(400,['error'=>'至少保留一个战役']);
            $q=$db->prepare('UPDATE campaigns SET deleted_at=?,updated_at=? WHERE id=?');$q->execute([stamp(),stamp(),$row['id']]);respond(200,['ok'=>true]);
        }
        if($action==='restore'&&$method==='POST'){$q=$db->prepare('UPDATE campaigns SET deleted_at=NULL,updated_at=? WHERE id=?');$q->execute([stamp(),$row['id']]);respond(200,['ok'=>true]);}
    }
    if ($route === 'campaign-sync' && $method === 'POST') {
        $data=request_data();$row=owned_campaign($db,(string)($data['campaignId']??''),$user['id']);if(!$row)respond(404,['error'=>'战役不存在']);
        $operations=is_array($data['operations']??null)?array_slice($data['operations'],0,200):[];$conflicts=[];
        $db->exec('BEGIN IMMEDIATE');
        try{$row=owned_campaign($db,$row['id'],$user['id']);if(!$row)throw new RuntimeException('Campaign disappeared during sync');
            $state=json_decode($row['state_json'],true);$versions=json_decode($row['field_versions_json'],true);$revision=(int)$row['revision'];if(!is_array($state))$state=[];if(!is_array($versions))$versions=[];
            migrate_indexed_map_clue_versions($versions, get_path($state, 'modules.map'));
            $appliedAibp = false;
            $exists=$db->prepare('SELECT seq FROM campaign_operations WHERE operation_id=?');$insert=$db->prepare('INSERT INTO campaign_operations(operation_id,campaign_id,user_id,client_id,field_path,value_json,base_revision,created_at) VALUES(?,?,?,?,?,?,?,?)');
            foreach($operations as $op){if(!is_array($op)||!preg_match('/^[A-Za-z0-9_-]{8,100}$/',(string)($op['id']??''))||!preg_match('/^[A-Za-z0-9_-]{8,100}$/',(string)($op['clientId']??'')))respond(400,['error'=>'战役同步操作无效']);
                $path = (string)($op['path'] ?? '');
                $incoming = $op['value'] ?? null;
                $exists->execute([$op['id']]);
                if ($exists->fetch()) {
                    // A retried map write may have committed with newer clues
                    // merged in. Return the authoritative state again.
                    if ($path === 'modules.map' && get_path($state, $path) !== $incoming) {
                        $conflicts[] = ['path'=>$path, 'resolution'=>'merged'];
                    }
                    continue;
                }
                validate_value($path, $incoming);
                $base = is_int($op['baseRevision'] ?? null) ? $op['baseRevision'] : 0;
                $versionPath = $path;
                $writePath = $path;
                $selected = $incoming;
                $cluePath = map_clue_path($path);
                if ($cluePath !== null) {
                    [$writePath, $versionPath, $selected] = resolve_map_clue_write($state, $versions, $op, $cluePath, $base);
                } elseif ($path === 'modules.map' || ($versions[$path] ?? 0) > $base) {
                    $previous = get_path($state, $path);
                    // Delta-only clue changes have their own versions. Two
                    // snapshots of one round need an explicit choice.
                    if ($path === 'modules.map' && ($versions[$path] ?? 0) > $base
                        && map_state_round($previous) === map_state_round($incoming) && $previous !== $incoming) {
                        $db->exec('ROLLBACK');
                        respond(409,['error'=>'另一页面已更新本轮地图','mapRevision'=>(int)$row['revision']]);
                    }
                    $choice = resolve_campaign_sync_conflict($path, $previous, $incoming, $versions, $base);
                    $selected = $choice['value'];
                    if (($versions[$path] ?? 0) > $base || $selected !== $incoming) {
                        $conflict = ['path'=>$path, 'previous'=>$previous, 'resolution'=>$choice['resolution']];
                        if (isset($choice['previousRound'])) {
                            $conflict['previousRound'] = $choice['previousRound'];
                            $conflict['incomingRound'] = $choice['incomingRound'];
                        }
                        $conflicts[] = $conflict;
                    }
                }
                $revision++;
                if ($path === 'modules.map') record_map_clue_versions($previous, $selected, $versions, $revision);
                set_path($state, $writePath, $selected);
                $versions[$versionPath] = $revision;
                $appliedAibp = $appliedAibp || is_aibp_operation_path($path);
                // The authoritative current module state is already stored in
                // campaigns.state_json.  The operations log is only ever read
                // back for operation_id de-duplication, so storing the full
                // payload here duplicates the whole module state on every
                // keystroke-sized edit.  Log a placeholder for all module
                // paths; small scalar paths keep their value for debugging.
                $loggedValue = (str_starts_with($path,'modules.') || is_aibp_operation_path($path))
                    ? '{"snapshot":true}'
                    : json_encode($incoming,JSON_UNESCAPED_UNICODE);
                $insert->execute([$op['id'],$row['id'],$user['id'],$op['clientId'],$path,$loggedValue,$base,stamp()]);
            }
            if ($revision !== (int)$row['revision']) {
                $q=$db->prepare('UPDATE campaigns SET state_json=?,field_versions_json=?,revision=?,updated_at=? WHERE id=?');$q->execute([json_encode($state,JSON_UNESCAPED_UNICODE),json_encode($versions),$revision,stamp(),$row['id']]);
            }
            // The active AIBP campaign is the only one allowed to retain its
            // undo/step history.  Other campaigns keep their current state,
            // but their historical AIBP snapshots are discarded.
            // Operation IDs remain necessary for offline retries even when
            // their undo snapshots are cleared. A replay must not prune again.
            if ($appliedAibp) {
                retain_active_aibp_history($db, $row['id'], $user['id']);
            }
            $db->exec('COMMIT');
        }catch(Throwable $e){$db->exec('ROLLBACK');throw $e;}respond(200,['state'=>$state,'revision'=>$revision,'conflicts'=>$conflicts]);
    }
    if ($route === 'campaign-export' && $method === 'GET') {
        $id=(string)($_GET['campaignId']??'');$row=owned_campaign($db,$id,$user['id']);if(!$row)respond(404,['error'=>'战役不存在']);
        $q=$db->prepare('SELECT id,title,state_json FROM knight_sheets WHERE user_id=? AND deleted_at IS NULL ORDER BY created_at');$q->execute([$user['id']]);$sheets=[];
        foreach($q->fetchAll() as $sheet)$sheets[]=['id'=>$sheet['id'],'title'=>$sheet['title'],'state'=>json_decode($sheet['state_json'])];
        $backup = ['format'=>'kf-unified-campaign','schemaVersion'=>2,'exportedAt'=>stamp(),'shared'=>public_user_settings(load_user_settings($db,$user['id'])),'campaign'=>['name'=>$row['name'],'state'=>json_decode($row['state_json']),'sheets'=>$sheets]];
        $encoded = json_encode($backup, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_LINE_TERMINATORS | JSON_THROW_ON_ERROR);
        if (strlen($encoded) > MAX_REQUEST_BYTES) respond(413, ['error'=>'战役存档超过可导入的大小，无法生成可恢复的存档文件']);
        echo $encoded;
        exit;
    }
    if ($route === 'campaign-import' && $method === 'POST') {
        $data = request_data(preserveObjects: true);
        if (($data['format'] ?? '') !== 'kf-unified-campaign' || ($data['schemaVersion'] ?? 0) !== 2 || !(($data['campaign'] ?? null) instanceof stdClass)) {
            respond(400, ['error'=>'只支持新版 KF 一体化战役存档（版本 2）']);
        }
        $payload = $data['campaign'];
        $state = $payload->state ?? null;
        $sourceSheets = $payload->sheets ?? null;
        $sharedImport = $data['shared'] ?? new stdClass();
        if (!($state instanceof stdClass) || !is_array($sourceSheets) || !($sharedImport instanceof stdClass)) {
            respond(400, ['error'=>'战役存档缺少有效的战役状态、骑士档案列表或共享记录']);
        }
        if ((property_exists($state, 'party') && !is_array($state->party))
            || (isset($state->modules) && !($state->modules instanceof stdClass) && $state->modules !== [])
            || (isset($sharedImport->storyMarkers) && !($sharedImport->storyMarkers instanceof stdClass) && $sharedImport->storyMarkers !== [])
            || (isset($sharedImport->passwords) && !is_array($sharedImport->passwords))
            || (isset($sharedImport->jura) && !($sharedImport->jura instanceof stdClass) && $sharedImport->jura !== [])) {
            respond(400, ['error'=>'战役存档中的队伍、模块或共享记录格式无效']);
        }
        $importedStoryMarkers = normalize_story_markers((array)($sharedImport->storyMarkers ?? []));
        $passwords = $sharedImport->passwords ?? [];
        if (array_filter($passwords, fn($record) => !($record instanceof stdClass))) {
            respond(400, ['error'=>'战役存档中的密码记录格式无效']);
        }
        $importedPasswords = normalize_password_records(array_map(fn($record) => (array)$record, $passwords));
        $importedJura = ($sharedImport->jura ?? null) instanceof stdClass ? (array)$sharedImport->jura : null;
        $sheetMap = [];
        $sheets = [];
        $catalog = knight_catalog();
        foreach ($sourceSheets as $index => $sheet) {
            $sheetState = $sheet instanceof stdClass ? ($sheet->state ?? null) : null;
            $knightId = $sheetState instanceof stdClass ? ($sheetState->knightId ?? null) : null;
            if (!is_string($knightId) || !isset($catalog[$knightId])) {
                respond(400, ['error'=>'第 '.($index + 1).' 张骑士档案的内容或骑士身份无效']);
            }
            validate_imported_sheet($sheetState, '第 '.($index+1).' 张骑士档案');
            $oldId = $sheet->id ?? '';
            if (!is_string($oldId) || ($oldId !== '' && isset($sheetMap[$oldId]))) {
                respond(400, ['error'=>'第 '.($index + 1).' 张骑士档案的编号无效或重复']);
            }
            $newId = uuid4();
            if ($oldId !== '') $sheetMap[$oldId] = $newId;
            $sheetState = array_replace(default_state($knightId), (array)$sheetState, ['knight'=>$catalog[$knightId]]);
            $sheets[] = ['id'=>$newId, 'title'=>$sheet->title ?? '', 'state'=>json_encode($sheetState, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)];
        }
        $id = uuid4();
        $time = stamp();
        $state = remap_imported_sheet_references(array_replace(default_campaign_state(), (array)$state), $sheetMap);
        $state['schemaVersion'] = 2;
        $state['presentation'] = default_presentation_state();
        if (is_array($state['modules']->roguePath->slots ?? null)) $state['modules']->roguePath->campaignId = $id;
        $encodedState = json_encode($state, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        $db->exec('BEGIN IMMEDIATE');
        try {
            $q = $db->prepare('SELECT title FROM knight_sheets WHERE user_id=? AND deleted_at IS NULL');
            $q->execute([$user['id']]);
            $seenTitles = array_fill_keys($q->fetchAll(PDO::FETCH_COLUMN), true);
            $q = $db->prepare('INSERT INTO campaigns(id,user_id,name,state_json,created_at,updated_at) VALUES(?,?,?,?,?,?)');
            $q->execute([$id,$user['id'],title_value($payload->name??'导入战役').'（导入）',$encodedState,$time,$time]);
            $insert = $db->prepare('INSERT INTO knight_sheets(id,user_id,campaign_id,title,state_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?)');
            foreach ($sheets as $sheet) {
                $title = unique_title_from_set($seenTitles, $sheet['title']);
                $insert->execute([$sheet['id'],$user['id'],null,$title,$sheet['state'],$time,$time]);
            }
            if($importedStoryMarkers||$importedPasswords||$importedJura!==null){$settings=load_user_settings($db,$user['id']);$settings['storyMarkers']=array_replace(normalize_story_markers($settings['storyMarkers']??[]),$importedStoryMarkers);$settings['passwords']=normalize_password_records(array_merge(normalize_password_records($settings['passwords']??[]),$importedPasswords));if($importedJura!==null)$settings['jura']=$importedJura;store_user_settings($db,$user['id'],$settings);}
            $db->exec('COMMIT');
        } catch (Throwable $e) {
            $db->exec('ROLLBACK');
            throw $e;
        }
        respond(201, ['id'=>$id]);
    }
    if ($route === 'sheet-import' && $method === 'POST') {
        $data=request_data(true);
        if(($data['format']??'')!=='kf-unified-knight'||($data['schemaVersion']??0)!==1||!(($data['sheet']??null) instanceof stdClass))respond(400,['error'=>'只支持新版 KF 骑士档案（版本 1）']);
        $payload=(array)$data['sheet'];$incoming=$payload['state']??null;$catalog=knight_catalog();
        if(!$incoming instanceof stdClass)respond(400,['error'=>'骑士档案内容无效']);
        validate_imported_sheet($incoming, '骑士档案');
        $incoming=(array)$incoming;
        if(!is_string($incoming['knightId']??null)||!is_string($incoming['player']??''))respond(400,['error'=>'骑士身份或玩家名称无效']);
        $knightId=(string)($incoming['knightId']??'');if(!isset($catalog[$knightId]))respond(400,['error'=>'导入文件包含无效的骑士身份']);
        $base=default_state($knightId,(string)($incoming['player']??''));foreach($incoming as $key=>$value)$base[$key]=$value;$incoming=$base;
        $replaceId=(string)($data['replaceSheetId']??'');$existing=null;$q=$db->prepare('SELECT * FROM knight_sheets WHERE user_id=? AND deleted_at IS NULL');$q->execute([$user['id']]);
        foreach($q->fetchAll() as $row){$saved=json_decode($row['state_json'],true);if(is_array($saved)&&($saved['knightId']??'')===$knightId&&$row['id']===$replaceId){$existing=$row;break;}}
        $incoming['knight']=$catalog[$knightId];$title=unique_sheet_title($db,$user['id'],$payload['title']??$catalog[$knightId],$existing['id']??'');$time=stamp();
        if($existing){$q=$db->prepare('UPDATE knight_sheets SET title=?,state_json=?,field_versions_json=?,revision=revision+1,updated_at=? WHERE id=? AND user_id=?');$q->execute([$title,json_encode($incoming,JSON_UNESCAPED_UNICODE),'{}',$time,$existing['id'],$user['id']]);$id=$existing['id'];}
        else{$id=uuid4();$q=$db->prepare('INSERT INTO knight_sheets(id,user_id,campaign_id,title,state_json,field_versions_json,revision,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)');$q->execute([$id,$user['id'],null,$title,json_encode($incoming,JSON_UNESCAPED_UNICODE),'{}',0,$time,$time]);}
        respond(201,['sheet'=>parsed_sheet(owned_sheet($db,$id,$user['id'])),'replaced'=>(bool)$existing]);
    }
    if ($route === 'encounters/start' && $method === 'POST') {
        $data=request_data();$row=owned_campaign($db,(string)($data['campaignId']??''),$user['id']);if(!$row)respond(404,['error'=>'战役不存在']);$state=json_decode($row['state_json'],true);
        $monster=text_value($data['monster']??'',80);$level=max(1,min(10,(int)($data['level']??1)));
        $requestedType=$data['type']??'normal';$type=in_array($requestedType,['normal','ambush','special'],true)?$requestedType:'normal';
        $state['encounter']=['active'=>true,'monster'=>$monster,'level'=>$level,'type'=>$type,'phase'=>'setup','board'=>(object)[],'result'=>''];$state['aibp']=['monster'=>$monster,'level'=>$level,'ai'=>[],'bp'=>[],'discard'=>[],'wounds'=>[],'promotion'=>0,'history'=>[]];
        $q=$db->prepare('UPDATE campaigns SET state_json=?,revision=revision+1,updated_at=? WHERE id=?');$q->execute([json_encode($state,JSON_UNESCAPED_UNICODE),stamp(),$row['id']]);respond(200,['state'=>$state]);
    }
    if ($route === 'encounters/complete' && $method === 'POST') {
        $data=request_data();$row=owned_campaign($db,(string)($data['campaignId']??''),$user['id']);if(!$row)respond(404,['error'=>'战役不存在']);$state=json_decode($row['state_json'],true);
        $result=in_array($data['result']??'victory',['victory','defeat','retreat'],true)?$data['result']:'victory';$casualties=text_value($data['casualties']??'',200);$rewards=text_value($data['rewards']??'',500);
        $state['encounter']['active']=false;$state['encounter']['result']=$result;$state['encounter']['resultDetails']=['casualties'=>$casualties,'rewards'=>$rewards];
        $q=$db->prepare('UPDATE campaigns SET state_json=?,revision=revision+1,updated_at=? WHERE id=?');$q->execute([json_encode($state,JSON_UNESCAPED_UNICODE),stamp(),$row['id']]);respond(200,['state'=>$state]);
    }
    if ($route === 'sheets' && $method === 'GET') {
        $trash=($_GET['trash']??'')==='1';$overview=($_GET['overview']??'')==='1';
        $campaignId=(string)($_GET['campaignId']??$defaultCampaignId);if(!owned_campaign($db,$campaignId,$user['id']))respond(404,['error'=>'战役不存在']);
        $columns='id,title,revision,created_at,updated_at,deleted_at'.($overview?',state_json':'');
        $q=$db->prepare("SELECT $columns FROM knight_sheets WHERE user_id=? AND deleted_at IS ".($trash?'NOT NULL':'NULL').' ORDER BY updated_at DESC');$q->execute([$user['id']]);
        $rows=$q->fetchAll();foreach($rows as &$r){$r['deleted']=$r['deleted_at']!==null;if($overview){$r['state']=json_decode($r['state_json'],true);unset($r['state_json']);}}respond(200,['sheets'=>$rows]);
    }
    if ($route === 'sheets' && $method === 'POST') {
        $data=request_data();$campaignId=(string)($data['campaignId']??$defaultCampaignId);if(!owned_campaign($db,$campaignId,$user['id']))respond(404,['error'=>'战役不存在']);
        $catalog=knight_catalog();$knightId=(string)($data['knightId']??'');if(!isset($catalog[$knightId]))respond(400,['error'=>'请选择一个有效的骑士']);
        $id=uuid4();$time=stamp();$state=default_state($knightId,(string)($data['player']??''));$title=unique_sheet_title($db,$user['id'],$data['title']??$catalog[$knightId]);
        $q=$db->prepare('INSERT INTO knight_sheets(id,user_id,campaign_id,title,state_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?)');$q->execute([$id,$user['id'],null,$title,json_encode($state,JSON_UNESCAPED_UNICODE),$time,$time]);
        respond(201,['sheet'=>parsed_sheet(owned_sheet($db,$id,$user['id']))]);
    }
    if (in_array($route,['export','import','game-settings'],true)) respond(410,['error'=>'旧版接口已停用，请使用新版完整存档导入导出']);
    if (preg_match('/^sheets\/([a-f0-9-]+)(?:\/(copy|trash|restore))?$/',$route,$m)) {
        $action=$m[2]??'';$row=owned_sheet($db,$m[1],$user['id'],$action==='restore');if(!$row)respond(404,['error'=>'档案不存在']);
        if($action===''&&$method==='GET')respond(200,['sheet'=>parsed_sheet($row)]);
        if($action===''&&$method==='PATCH'){$data=request_data();$title=unique_sheet_title($db,$user['id'],$data['title']??'', $row['id']);$q=$db->prepare('UPDATE knight_sheets SET title=?,updated_at=? WHERE id=? AND user_id=?');$q->execute([$title,stamp(),$row['id'],$user['id']]);respond(200,['ok'=>true]);}
        if($action==='copy'&&$method==='POST')respond(409,['error'=>'骑士档案跨战役共享，无需复制']);
        if($action==='trash'&&$method==='POST'){
            $time=stamp();$q=$db->prepare('UPDATE knight_sheets SET deleted_at=?,updated_at=? WHERE id=?');$q->execute([$time,$time,$row['id']]);
            $campaigns=$db->prepare('SELECT id,state_json FROM campaigns WHERE user_id=?');$campaigns->execute([$user['id']]);$updateCampaign=$db->prepare('UPDATE campaigns SET state_json=?,revision=revision+1,updated_at=? WHERE id=?');foreach($campaigns->fetchAll() as $campaign){$campaignState=json_decode($campaign['state_json'],true);$changed=false;
                if(($campaignState['leaderSheetId']??'')===$row['id']){$campaignState['leaderSheetId']='';$changed=true;}
                $party=is_array($campaignState['party']??null)?$campaignState['party']:[];$filtered=array_values(array_filter($party,fn($id)=>$id!==$row['id']));if($filtered!==$party){$campaignState['party']=$filtered;$changed=true;}
                if($changed)$updateCampaign->execute([json_encode($campaignState,JSON_UNESCAPED_UNICODE),$time,$campaign['id']]);
            }respond(200,['ok'=>true]);
        }
        if($action==='restore'&&$method==='POST'){$q=$db->prepare('UPDATE knight_sheets SET deleted_at=NULL,updated_at=?,campaign_id=NULL WHERE id=?');$q->execute([stamp(),$row['id']]);respond(200,['ok'=>true]);}
    }
    if ($route === 'sync' && $method === 'POST') {
        $data=request_data();$row=owned_sheet($db,(string)($data['sheetId']??''),$user['id']);if(!$row)respond(404,['error'=>'档案不存在']);
        $operations=is_array($data['operations']??null)?array_slice($data['operations'],0,200):[];$conflicts=[];
        $db->exec('BEGIN IMMEDIATE');
        try{
            $row=owned_sheet($db,$row['id'],$user['id']);if(!$row)throw new RuntimeException('Sheet disappeared during sync');
            $state=json_decode($row['state_json'],true);$versions=json_decode($row['field_versions_json'],true);$revision=(int)$row['revision'];
            $exists=$db->prepare('SELECT seq FROM sync_operations WHERE operation_id=?');$insert=$db->prepare('INSERT INTO sync_operations(operation_id,sheet_id,user_id,client_id,field_path,value_json,base_revision,created_at) VALUES(?,?,?,?,?,?,?,?)');
            foreach($operations as $op){if(!is_array($op)||!preg_match('/^[A-Za-z0-9_-]{8,100}$/',(string)($op['id']??''))||!preg_match('/^[A-Za-z0-9_-]{8,100}$/',(string)($op['clientId']??'')))respond(400,['error'=>'同步操作无效']);
                $exists->execute([$op['id']]);if($exists->fetch())continue;$path=(string)($op['path']??'');$value=$op['value']??null;validate_value($path,$value);$base=is_int($op['baseRevision']??null)?$op['baseRevision']:0;
                if(($versions[$path]??0)>$base)$conflicts[]=['path'=>$path,'previous'=>get_path($state,$path)];$revision++;set_path($state,$path,$value);$versions[$path]=$revision;
                $insert->execute([$op['id'],$row['id'],$user['id'],$op['clientId'],$path,json_encode($value,JSON_UNESCAPED_UNICODE),$base,stamp()]);
            }
            $q=$db->prepare('UPDATE knight_sheets SET state_json=?,field_versions_json=?,revision=?,updated_at=? WHERE id=?');$q->execute([json_encode($state,JSON_UNESCAPED_UNICODE),json_encode($versions),$revision,stamp(),$row['id']]);$db->exec('COMMIT');
        }catch(Throwable $e){$db->exec('ROLLBACK');throw $e;}
        respond(200,['state'=>$state,'revision'=>$revision,'conflicts'=>$conflicts]);
    }
    respond(404,['error'=>'接口不存在']);
} catch (Throwable $e) {
    error_log((string)$e);
    respond(500,['error'=>'服务器内部错误']);
}

function login_user(PDO $db, string $usernameKey, mixed $password, int $sessionDays): never {
    $q=$db->prepare('SELECT * FROM users WHERE username_key=? AND active=1');$q->execute([$usernameKey]);$user=$q->fetch();
    if(!$user||!is_string($password)||!password_verify($password,$user['password_hash']))respond(401,['error'=>'用户名或密码错误']);
    $token=rtrim(strtr(base64_encode(random_bytes(32)),'+/','-_'),'=');$expires=time()+$sessionDays*86400;
    $q=$db->prepare('INSERT INTO sessions(token_hash,user_id,expires_at,last_used_at) VALUES(?,?,?,?)');$q->execute([hash('sha256',$token),$user['id'],gmdate('Y-m-d\TH:i:s.v\Z',$expires),stamp()]);
    setcookie('kf_session',$token,['expires'=>$expires,'path'=>'/','httponly'=>true,'samesite'=>'Strict']);
    respond(200,['user'=>['id'=>$user['id'],'username'=>$user['username']]]);
}

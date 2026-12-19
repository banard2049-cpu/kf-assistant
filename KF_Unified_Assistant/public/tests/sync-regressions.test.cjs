const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const section = (start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
const plain = value => JSON.parse(JSON.stringify(value));

function harness() {
  const requests = [], storage = new Map(), saves = [], timers = [], pendingSaves = [];
  let nextOperation = 0;
  const context = vm.createContext({
    user: { id: 'user-A' }, active: 'sheet-A', state: { knightId: 'stoneface', gold: 1 }, revision: 0,
    activeCampaign: 'campaign-A', campaignState: { kingdom: 'sunken' }, campaignRevision: 0,
    pending: [], campaignPending: [], syncing: false, campaignSyncing: false, saveTimer: null,
    clientId: 'client-A', compatibleUuid: () => `operation_${++nextOperation}`,
    navigator: { onLine: true }, sheets: [{ id: 'sheet-A' }, { id: 'sheet-B' }],
    api: (route, options) => new Promise((resolve, reject) => requests.push({ route, body: options?.body ? JSON.parse(options.body) : undefined, resolve, reject })),
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    pendingSettings: () => [], setSave: (...args) => saves.push(args), renderValues() {}, toast() {},
    renderAll() {}, closeSidebar() {}, renderLists() {}, showOverview() {}, viewMode: 'edit',
    hydrateGameSettings() {}, renderCurrentModule() {}, setTimeout: callback => timers.push(callback), clearTimeout() {}, structuredClone,
  });
  context.localQueues = { sheet: context.pending, campaign: context.campaignPending };
  const snapshotQueue = async () => { pendingSaves.push(plain(context.pending)); };
  context.offlineDb = { put: snapshotQueue, remove: snapshotQueue, setBlocked: snapshotQueue };
  vm.runInContext(section('let lastQueuedAt=0;', 'async function readLocalOperations(')
    + section('const pathGet=', 'function campaignOp(') + section('async function syncCampaign(){', 'function hydrateGameSettings(') + section('let sheetOpenRequest=0;', 'function showEmpty(') + section('async function refreshLists(){', 'function renderLists('), context);
  return { context, requests, storage, saves, timers, pendingSaves };
}

test('export waits for active edits, identifies dirty modules and counts unavailable drafts separately', () => {
  const {context:c}=harness();
  let dirty=[];
  c.window={KF_MODULE_BRIDGE:{pendingModules:()=>dirty}};
  vm.runInContext(section('function exportReadiness(', '$("#exportAll").onclick='), c);
  const ready=()=>c.exportReadiness('campaign-A','user-A');
  c.campaignPending.push({campaignId:'another',userId:'user-A'});
  c.pending.push({sheetId:'removed',syncBlocked:true,userId:'user-A'}, {sheetId:'other',userId:'user-B'});
  assert.equal(ready(),1);
  dirty=['地图','AI/BP'];
  assert.throws(ready,/地图、AI\/BP/);
  dirty=[];
  c.pending[0].syncBlocked=false;
  assert.throws(ready,/保存/);
  c.pending.length=0;
  c.pendingSettings=()=>[{section:'jura'}];
  assert.throws(ready,/保存/);
  c.activeCampaign='another';
  assert.throws(ready,/切换/);
});

test('copied display links from the server PC require a LAN host and preserve port and campaign', () => {
  const {context:c}=harness();
  let host='';
  Object.assign(c,{window:{},URL,location:new URL('http://127.0.0.1:8080/'),$:()=>({value:host})});
  vm.runInContext(section('function isLocalHost(', 'function stopDisplayShare('), c);
  assert.equal(c.secondScreenUrl(),'http://127.0.0.1:8080/modules/display/?campaignId=campaign-A');
  for(host of ['','127.0.0.1','localhost','localhost.','0.0.0.0','[::1]','[::]','invalid/path','127.1','1.2.3.4:80']) {
    assert.equal(c.secondScreenUrl(true),'');
  }
  host='192.168.10.15';
  assert.equal(c.secondScreenUrl(true),'http://192.168.10.15:8080/modules/display/?campaignId=campaign-A');
  c.location=new URL('http://kf.local:1234/');
  assert.equal(c.secondScreenUrl(true),'http://kf.local:1234/modules/display/?campaignId=campaign-A');
});

test('a Jura purchase queues all payer balances with the prior record and protects pending gold edits', () => {
  const {context:c}=harness();
  const writes=[];
  c.sheets[0].state={gold:3};c.sheets[1].state={gold:7};
  c.sharedSettings={jura:{shards:10}};
  c.queueSharedSettingsSave=(section,value,key,extra)=>writes.push({section,value,...extra});
  vm.runInContext(section('function saveJura(', 'const juraPanel='), c);
  const purchase=()=>c.saveJura({shards:7},[{sheetId:'sheet-A',delta:-3},{sheetId:'sheet-B',delta:-2}]);
  c.pending.push({sheetId:'sheet-B',path:'gold',userId:c.user.id});
  assert.throws(purchase,/先同步/);
  assert.equal(c.sheets[0].state.gold,3);
  c.pending.length=0;
  purchase();
  assert.deepEqual(plain(writes),[{section:'jura',previousJura:{shards:10},value:{shards:7},payments:[
    {sheetId:'sheet-A',before:3,delta:-3},{sheetId:'sheet-B',before:7,delta:-2}
  ]}]);
  assert.equal(c.sheets[1].state.gold,5);
  c.pendingSettings=()=>writes;
  assert.throws(()=>c.saveJura({shards:3}),/上一笔/);
  const listeners={};
  c.$=()=>({addEventListener(name,callback){listeners[name]=callback;}});
  vm.runInContext(section('$("#sheetForm").addEventListener("input"', '$("#sheetForm").addEventListener("focusout"'), c);
  listeners.input({target:{dataset:{path:'gold'},value:'15',type:'number'}});
  assert.equal(c.pending.length,0);
});

test('overview payments use the refreshed balance and preserve queued local edits', async()=>{
  const {context:c,requests}=harness();
  c.viewMode='overview';c.state.gold=10;
  const refresh=c.refreshLists();
  requests[0].resolve({sheets:[{id:'sheet-A',revision:4,state:{gold:20}}]});
  requests[1].resolve({sheets:[]});await refresh;
  assert.equal(c.adjustSheetGold('sheet-A',-5),15);
  const second=c.refreshLists();
  requests[2].resolve({sheets:[{id:'sheet-A',revision:4,state:{gold:20}}]});
  requests[3].resolve({sheets:[]});await second;
  assert.equal(c.sheets[0].state.gold,15);
});

test('the gold input rejects decimals, negatives, and exponents and saves zero and positive integers', async () => {
  const { context: c, requests } = harness();
  const listeners = {};
  c.$ = () => ({ addEventListener: (name, callback) => { listeners[name] = callback; } });
  vm.runInContext(section('$("#importKnightFile").onchange=', '$("#sheetForm").addEventListener("focusout"'), c);
  const gold = {
    type: 'number', dataset: { path: 'gold' }, value: '1', min: '0', max: '99999', step: '1',
    get valueAsNumber() { return this.value === '' ? NaN : Number(this.value); },
    hasAttribute: () => false, validity: { badInput: false },
  };

  for (const invalid of ['1.5', '-2', '1e2']) {
    gold.value = invalid;
    listeners.input({ target: gold });
    assert.equal(gold.value, '1', `invalid ${invalid} restores the previous value`);
    assert.equal(c.state.gold, 1);
    assert.equal(c.pending.length, 0);
  }
  for (const data of ['.', '-', '+', 'e', '1.5']) {
    let prevented = false;
    listeners.beforeinput({ target: gold, data, inputType: 'insertText', preventDefault: () => { prevented = true; } });
    assert.ok(prevented, `invalid insertion ${data} is cancelled before editing the input`);
  }
  gold.value = '';
  gold.validity.badInput = true;
  listeners.input({ target: gold });
  assert.equal(gold.value, '1', 'browser-sanitized invalid text is not treated as a cleared value');
  assert.equal(c.pending.length, 0);
  gold.validity.badInput = false;

  for (const value of [0, 12]) {
    const data = String(value);
    listeners.beforeinput({ target: gold, data, inputType: 'insertText', preventDefault: () => assert.fail(`valid insertion ${data} was cancelled`) });
    gold.value = data;
    listeners.input({ target: gold });
    assert.equal(c.state.gold, value);
  }
  const saving = c.sync();
  assert.deepEqual(requests[0].body.operations.map(operation => operation.value), [0, 12]);
  requests[0].resolve({ state: { gold: 12 }, revision: 1 });
  await saving;
  assert.equal(c.pending.length, 0);
});

test('legacy invalid numbers are removed from the durable queue while valid edits on both sheets sync', async () => {
  const { context: c, requests, pendingSaves } = harness();
  const investigationPath = 'story.0.investigations.0.success';
  c.pending.push(
    { id: 'bad-gold', sheetId: 'sheet-A', path: 'gold', value: 1.5 },
    { id: 'good-gold', sheetId: 'sheet-A', path: 'gold', value: 2 },
    { id: 'good-notes', sheetId: 'sheet-A', path: 'notes', value: 'Keep this edit' },
    { id: 'bad-investigation', sheetId: 'sheet-B', path: investigationPath, value: 3.5 },
    { id: 'clear-investigation', sheetId: 'sheet-B', path: investigationPath, value: '' },
    { id: 'good-leads', sheetId: 'sheet-B', path: 'leads', value: 0 },
  );

  const ids = operations => Array.from(operations, operation => operation.id);
  const first = c.sync();
  assert.equal(requests[0].body.sheetId, 'sheet-A');
  assert.deepEqual(ids(requests[0].body.operations), ['good-gold', 'good-notes']);
  assert.deepEqual(ids(pendingSaves.at(-1)), ['good-gold', 'good-notes', 'clear-investigation', 'good-leads']);
  requests[0].resolve({ state: { gold: 2, notes: 'Keep this edit' }, revision: 1 });
  await first;

  const second = c.sync();
  assert.equal(requests[1].body.sheetId, 'sheet-B');
  assert.deepEqual(ids(requests[1].body.operations), ['clear-investigation', 'good-leads']);
  requests[1].resolve({ state: { leads: 0 }, revision: 1 });
  await second;

  assert.deepEqual(ids(c.pending), []);
  assert.deepEqual(pendingSaves.at(-1), []);
});

test('a delayed sheet response updates only its original sheet and cache', async () => {
  const { context: c, requests, storage } = harness();
  c.pending.push({ id: 'edit-A', sheetId: 'sheet-A', path: 'gold', value: 7 });
  const saving = c.sync();
  assert.equal(c.pending.length, 1, 'in-flight operations remain durable until acknowledged');
  c.active = 'sheet-B'; c.state = { knightId: 'kara', gold: 99 }; c.revision = 4;
  requests[0].resolve({ state: { knightId: 'stoneface', gold: 7 }, revision: 1 });
  await saving;
  assert.deepEqual(plain(c.state), { knightId: 'kara', gold: 99 });
  assert.equal(c.revision, 4);
  assert.equal(storage.has('kf-sheet-sheet-B'), false);
  assert.equal(JSON.parse(storage.get('kf-sheet-sheet-A')).state.gold, 7);
  assert.equal(c.pending.length, 0);
});

test('queued edits to an inactive sheet still upload and newer edits survive the response', async () => {
  const { context: c, requests } = harness();
  c.active = 'sheet-B';
  c.pending.push({ id: 'edit-A', sheetId: 'sheet-A', path: 'gold', value: 7 });
  const saving = c.sync();
  assert.equal(requests[0].body.sheetId, 'sheet-A');
  c.pending.push({ id: 'edit-A-new', sheetId: 'sheet-A', path: 'gold', value: 8 });
  requests[0].resolve({ state: { gold: 7 }, revision: 1 });
  await saving;
  assert.deepEqual(plain(c.pending).map(op => op.id), ['edit-A-new']);
  assert.equal(c.sheets[0].state.gold, 8);
});

test('a failed request retains one copy of each queued edit', async () => {
  const { context: c, requests } = harness();
  c.pending.push({ id: 'edit-A', sheetId: 'sheet-A', path: 'gold', value: 7 });
  const saving = c.sync(); requests[0].reject(new Error('offline')); await saving;
  assert.equal(c.pending.length, 1);
});

test('a delayed campaign response cannot replace the newly selected campaign', async () => {
  const { context: c, requests } = harness();
  c.campaignPending.push({ id: 'edit-campaign-A', campaignId: 'campaign-A', path: 'kingdom', value: 'stone' });
  const saving = c.syncCampaign();
  c.activeCampaign = 'campaign-B'; c.campaignState = { kingdom: 'sunken' }; c.campaignRevision = 7;
  requests[0].resolve({ state: { kingdom: 'stone' }, revision: 1 }); await saving;
  assert.equal(c.campaignState.kingdom, 'sunken');
  assert.equal(c.campaignRevision, 7);
  assert.equal(c.campaignPending.length, 0);
});

test('another account cannot upload or receive the previous account edits', async () => {
  const { context: c, requests } = harness();
  c.pending.push({ id: 'edit-A', userId: 'user-B', sheetId: 'sheet-A', path: 'gold', value: 7 });
  await c.sync(); assert.equal(requests.length, 0);
});

test('out-of-order sheet fetches cannot reopen a previously selected sheet', async () => {
  const replies = [], rendered = [], storage = new Map();
  const c = vm.createContext({
    user: { id: 'user-A' }, active: null, state: null, revision: 0, viewMode: 'overview', pending: [],
    api: () => new Promise(resolve => replies.push(resolve)),
    localStorage: { getItem: key => storage.get(key) ?? null },
    cacheSheet() {}, renderAll: title => rendered.push(title), closeSidebar() {}, sync() {}, toast() {}, setSave() {}, structuredClone,
  });
  vm.runInContext(section('const pathSet=', 'const op=') + section('const sheetSnapshots=', 'async function sync(){') + section('let sheetOpenRequest=0;', 'function showEmpty('), c);
  const a = c.openSheet('sheet-A'), b = c.openSheet('sheet-B');
  replies[1]({ sheet: { title: 'B', state: { gold: 2 }, revision: 2 } }); await b;
  replies[0]({ sheet: { title: 'A', state: { gold: 1 }, revision: 1 } }); await a;
  assert.equal(c.active, 'sheet-B');
  assert.equal(c.state.gold, 2);
  assert.deepEqual(rendered, ['B']);
});

for (const campaign of [false, true]) {
  test(`a deleted ${campaign ? 'campaign' : 'sheet'} is retained without blocking other saves or retrying forever`, async () => {
    const { context: c, requests, saves, timers } = harness();
    const key = campaign ? 'campaignId' : 'sheetId', queue = campaign ? c.campaignPending : c.pending;
    const sync = campaign ? c.syncCampaign : c.sync;
    queue.push({ id: 'missing-edit', userId: 'user-A', [key]: 'deleted', path: 'gold', value: 7 });
    queue.push({ id: 'valid-edit', userId: 'user-A', [key]: 'available', path: 'gold', value: 8 });
    const first = sync();
    queue.push({ id: 'later-missing-edit', userId: 'user-A', [key]: 'deleted', path: 'gold', value: 9 });
    requests[0].reject(Object.assign(new Error('not found'), { status: 404 })); await first;
    assert.equal(queue.length, 3, 'unavailable edits stay in the durable queue');
    assert.equal(queue[0].syncBlocked, 404); assert.equal(queue[2].syncBlocked, 404);
    const second = sync();
    assert.equal(requests[1].body[key], 'available');
    requests[1].resolve({ state: { gold: 8 }, revision: 1 }); await second;
    assert.deepEqual(queue.map(item => item.id), ['missing-edit', 'later-missing-edit']);
    assert.equal(timers.length, 1, 'only the remaining valid record schedules a follow-up');
    await sync(); assert.equal(requests.length, 2);
    assert.match(saves.at(-1)[0], /保留本机/); assert.equal(saves.at(-1)[1], true);
    assert.ok(JSON.parse(JSON.stringify(queue)).every(item => item.syncBlocked === 404), 'blocked status survives persistence');
  });
}

test('a restored sheet resumes its preserved edits when it returns to the active list', async () => {
  const { context: c, requests } = harness();
  c.pending.push({ id: 'restored-edit', userId: 'user-A', sheetId: 'sheet-A', path: 'gold', value: 7, syncBlocked: 404 });
  const refreshing = c.refreshLists();
  requests[0].resolve({ sheets: [{ id: 'sheet-A' }] }); requests[1].resolve({ sheets: [] }); await refreshing;
  assert.equal(c.pending[0].syncBlocked, undefined);
  assert.equal(requests[2].body.sheetId, 'sheet-A');
  requests[2].resolve({ state: { gold: 7 }, revision: 1 });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(c.pending.length, 0); assert.equal(c.state.gold, 7);
});

test('restoring a campaign only resumes the current account and available records', () => {
  const { context: c } = harness();
  c.campaignPending.push(
    { userId: 'user-A', campaignId: 'restored', syncBlocked: 404 },
    { userId: 'user-A', campaignId: 'deleted', syncBlocked: 404 },
    { userId: 'user-B', campaignId: 'restored', syncBlocked: 404 },
  );
  assert.equal(c.resumeAvailableOperations('campaign', 'campaignId', [{ id: 'restored' }]), true);
  assert.deepEqual(plain(c.campaignPending).map(item => item.syncBlocked ?? null), [null, 404, 404]);
});

test('temporary server failures remain retryable', async () => {
  const { context: c, requests, timers } = harness();
  c.pending.push({ id: 'edit-A', sheetId: 'sheet-A', path: 'gold', value: 7 });
  const saving = c.sync(); requests[0].reject(Object.assign(new Error('busy'), { status: 500 })); await saving;
  assert.equal(c.pending[0].syncBlocked, undefined); assert.equal(timers.length, 1);
});

test('an unavailable sheet does not prevent another sheet from refreshing remote edits', () => {
  const opened = [];let poll;
  const c = vm.createContext({
    user: { id: 'user-A' }, active: 'sheet-B', viewMode: 'edit', syncing: false,
    pending: [{ userId: 'user-A', sheetId: 'deleted-sheet', syncBlocked: 404 }],
    navigator: { onLine: true }, openSheet: id => opened.push(id), refreshLists() {},
    setInterval: callback => { poll = callback; },
  });
  vm.runInContext(section('const operationOwnedBy=', 'const operationReady=') + section('setInterval(()=>{if(!user)return;', 'initOffline().finally('), c);
  poll(); assert.deepEqual(opened, ['sheet-B']);
  c.pending.push({ userId: 'user-A', sheetId: 'sheet-B', syncBlocked: 404 });
  poll(); assert.deepEqual(opened, ['sheet-B'], 'an unsaved active sheet still keeps its working copy');
});

for (const inactive of [false, true]) {
  test(`an old GET cannot overwrite a save acknowledged while the sheet is ${inactive ? 'inactive' : 'active'}`, async () => {
    const { context: c, requests, storage } = harness();
    const reading = c.openSheet('sheet-A');
    c.pending.push({ id: 'edit-A', userId: 'user-A', sheetId: 'sheet-A', path: 'gold', value: 7 });
    if (inactive) { c.active = 'sheet-B'; c.state = { gold: 99 }; c.revision = 4; }
    const saving = c.sync(); requests[1].resolve({ state: { gold: 7 }, revision: 2 }); await saving;
    requests[0].resolve({ sheet: { title: 'A', state: { gold: 1 }, revision: 1 } }); await reading;
    assert.equal(c.state.gold, 7); assert.equal(c.revision, 2);
    assert.equal(c.pending.length, 0);
    assert.deepEqual(JSON.parse(storage.get('kf-sheet-sheet-A')), { state: { gold: 7 }, revision: 2 });
  });
}

test('a newer acknowledged snapshot still receives edits queued after its acknowledgement', async () => {
  const { context: c, requests } = harness();
  const reading = c.openSheet('sheet-A');
  c.pending.push({ id: 'edit-A', userId: 'user-A', sheetId: 'sheet-A', path: 'gold', value: 7 });
  const saving = c.sync(); requests[1].resolve({ state: { gold: 7 }, revision: 2 }); await saving;
  c.pending.push({ id: 'edit-A-new', userId: 'user-A', sheetId: 'sheet-A', path: 'gold', value: 8 });
  requests[0].resolve({ sheet: { title: 'A', state: { gold: 1 }, revision: 1 } }); await reading;
  assert.equal(c.state.gold, 8); assert.equal(c.revision, 2);
  requests[2].resolve({ state: { gold: 8 }, revision: 3 });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(c.state.gold, 8); assert.equal(c.revision, 3);
});

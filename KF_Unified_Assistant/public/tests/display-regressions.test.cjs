const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '../modules/display', file), 'utf8');
const source = read('app.js');
const tick = () => new Promise(resolve => setImmediate(resolve));

test('the second screen uses the matching rogue battle even if a different save slot is active', () => {
  const c = vm.createContext({});
  vm.runInContext(source.slice(source.indexOf('function conflictPartyRoster('), source.indexOf('function conflictPartyAttributes(')), c);
  const slot = id => ({id, state:{pendingBattle:{handoffId:'battle-'+id}, roster:[
    {name:id, knightId:'stoneface', alive:true, attributes:{might:4}},
    {name:'dead', alive:false}
  ]}});
  const payload = {modules:{
    map:{knights:[{name:'main'}]},
    roguePath:{activeSlotId:'B', slots:[slot('A'),slot('B')]},
    aibp:{battle:{}}
  }};
  const roster = () => c.conflictPartyRoster(payload);
  assert.equal(roster()[0].name, 'main');
  payload.modules.aibp.battle.rogueBattle = {id:'battle-A', slotId:'A'};
  assert.equal(roster().length, 1);
  assert.equal(roster()[0].name, 'A');
  assert.equal(roster()[0].virtues.might, 4);
  payload.modules.aibp.battle.rogueBattle.id = 'old-battle';
  assert.equal(roster()[0].name, 'main');
});

test('the second screen shows stale status, then fetches full content after disconnect and login', async () => {
  const nodes = Object.fromEntries([...read('index.html').matchAll(/id="([^"]+)"/g)].map(match => ['#'+match[1], {}]));
  const requests = [], replies = [200,304,0,200,401,200];
  let poll;
  const scope = {
    window:{}, document:{querySelector: selector => nodes[selector]}, location:{search:'?campaignId=sample'},
    navigator:{onLine:true}, URLSearchParams, AbortController, setTimeout, clearTimeout,
    addEventListener(){}, setInterval(fn){poll=fn;},
    async fetch(url, options) {
      requests.push(options.headers['If-None-Match']);
      const status = replies.shift();
      if (!status) throw new Error('lost connection');
      return {status, ok:status===200, headers:{get:()=> 'etag-1'}, json:async()=>({modules:{}})};
    }
  };
  vm.runInNewContext(source, scope);
  await tick();
  const label = () => nodes['#connectionText'].textContent;
  assert.equal(label(), '已同步');
  poll(); await tick();
  assert.equal(label(), '已同步');
  poll(); await tick();
  assert.equal(label(), '同步中断');
  assert.match(nodes['#connectionDot'].className, /stale/);
  poll(); await tick();
  assert.equal(label(), '已同步');
  poll(); await tick();
  assert.equal(label(), '未登录');
  assert.match(nodes['#displayRoot'].innerHTML,/需要登录/);
  poll(); await tick();
  assert.equal(label(), '已同步');
  assert.match(nodes['#displayRoot'].innerHTML,/探索地图尚未建立/);
  assert.deepEqual(requests,[undefined,'etag-1','etag-1',undefined,'etag-1',undefined]);
});

// Use only with a new browser profile on a local dev server. See the practice-range case.
import assert from 'node:assert/strict';
import { cmd, ev, close } from './cdp.mjs';
const key = 'mimicprotocol.profile.v1';
const source = `(() => {
  for (const op of ['setItem', 'removeItem', 'clear']) {
    const orig = Storage.prototype[op];
    Storage.prototype[op] = function(k, ...args) {
      if (this === localStorage && (op === 'clear' || k.startsWith('${key}'))) {
        const log = JSON.parse(sessionStorage.getItem('rangeAudit') || '[]');
        log.push([window.__game?.state || 'boot', op, k || '*']);
        sessionStorage.setItem('rangeAudit', JSON.stringify(log));
      }
      return orig.call(this, k, ...args);
    };
  }
})()`;
const enter = `__game.configureRange();document.querySelector('#rangeSetup button[type=submit]').click();`;
try {
  assert.equal(await ev(`localStorage.getItem('${key}')`), null, 'Start with a disposable empty origin.');
  const baseline = await ev(`(() => { const g=__game; g.profile.tutorial.done=true; g.profile.tutorial.districtBriefed=true; g.profile.mainline.mode='explore'; g.save(); return localStorage.getItem('${key}'); })()`);
  await cmd('Page.enable'); await cmd('Page.addScriptToEvaluateOnNewDocument', { source }); await ev(source);
  assert.ok(await ev(`Storage.prototype.setItem.toString().includes('rangeAudit')`));
  const death = await ev(`(async () => {
    ${enter} const g=__game,r=g.raid;
    for(let i=0;i<2;i++){r.completeInteract(r.findInteract());r.pickChoice(0);}
    g.range.targets.forEach(e=>r.killEnemy(e)); r.damagePlayer(1e6,r.player.x,r.player.z);
    for(let i=0;i<300 && g.raid===r;i++)await new Promise(requestAnimationFrame);
    if(g.raid===r)throw Error('no respawn');
    const kept=g.raid.player.itemCount; g.refreshRange(); const refresh=g.raid.player.itemCount;
    g.range.openChest(g.raid); g.raid.pickChoice(g.raid.choice.ids.indexOf('reset'));
    return {kept,refresh,nested:[...g.raid.choice.ids].sort()};
  })()`);
  assert.deepEqual(death, {kept:2, refresh:2, nested:['confirm','keep']});
  const epoch = await ev('performance.timeOrigin'); await cmd('Page.reload', {ignoreCache:true});
  let title=false;
  for(let i=0;i<150;i++){try {title=await ev(`performance.timeOrigin!==${epoch} && window.__game?.state==='title'`);} catch {} if(title)break;await new Promise(r=>setTimeout(r,200));}
  assert.ok(title,'Reload reached a distinct fresh title document.');
  assert.ok(await ev(`Storage.prototype.setItem.toString().includes('rangeAudit')`), 'Observer was installed before the reloaded app.');
  assert.equal(await ev(`localStorage.getItem('${key}')`),baseline);
  const outcome=await ev(`(() => { ${enter} const g=__game, fresh=g.raid.player.itemCount; g.leaveRange(); const left=g.state; const writes=JSON.parse(sessionStorage.getItem('rangeAudit')||'[]'); g.startRaid(); return {fresh,left,writes,mode:g.raid.mode,field:g.raid.player.itemCount}; })()`);
  assert.deepEqual(outcome,{fresh:0,left:'title',writes:[],mode:'raid',field:0});
  const control = await ev(`JSON.parse(sessionStorage.getItem('rangeAudit') || '[]').length`); assert.ok(control>0,'Real departure proves the storage observer fires.');
  console.log(JSON.stringify({death,...outcome,profileBytesUnchanged:true,realDepartureWrites:control}));
} finally {close();}

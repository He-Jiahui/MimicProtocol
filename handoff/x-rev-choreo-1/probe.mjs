// Run on a disposable local Chrome profile showing this checkout's title screen.
// node handoff/x-rev-choreo-1/probe.mjs <Chrome debugging port> <local game port>
// Uses native WebSocket/fetch (Node 22+). Reloads the page; use a test profile only.
import assert from 'node:assert/strict';
const [, , debugPort, gamePort] = process.argv;
assert.ok([debugPort, gamePort].every(s => /^\d+$/.test(s)));
const origin = `http://127.0.0.1:${gamePort}/`;
const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
const page = targets.find(p => p.type === 'page' && p.url === origin);
assert.ok(page, `Open ${origin} on the disposable debugging port first`);
const ws = new WebSocket(page.webSocketDebuggerUrl), pending = new Map(); let id = 0;
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
ws.onmessage = e => { const m = JSON.parse(e.data); pending.get(m.id)?.(m); pending.delete(m.id); };
async function send(method, params = {}) {
  const response = await new Promise(resolve => { pending.set(++id, resolve); ws.send(JSON.stringify({id, method, params})); });
  if (response.error) throw new Error(response.error.message);
  return response.result;
}
async function evaluate(fn, arg) {
  const r = await send('Runtime.evaluate', { expression: `(${fn})(${JSON.stringify(arg) ?? ''})`, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}
async function key(name, modifiers = 0) {
  const code = { Tab: 9, Enter: 13, Escape: 27 }[name];
  for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: name, code: name, modifiers,
    windowsVirtualKeyCode: code, ...(name === 'Enter' && type === 'keyDown' ? {text: '\r'} : {}) });
}
async function click(selector) {
  const pos = await evaluate(s => { const el = document.querySelector(s), r = el.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (!el.contains(document.elementFromPoint(x, y))) throw Error(`Not a hit target: ${s}`);
    return {x, y}; }, selector);
  for (const type of ['mousePressed','mouseReleased']) await send('Input.dispatchMouseEvent', {type, ...pos, button: 'left', clickCount: 1});
}
const receipt = {};
try {
  await send('Page.reload', {ignoreCache: true});
  for (let i = 0; i < 200; i++) { await new Promise(r => setTimeout(r, 100)); if (await evaluate(() => window.__game?.state === 'title')) break; }
  assert.equal(await evaluate(() => window.__game?.state), 'title');
  receipt.chrome = (await send('Browser.getVersion')).product;
  await send('Animation.enable'); await send('Animation.setPlaybackRate', {playbackRate: 0});
  receipt.settings = await evaluate(async () => {
    const {clearScreen, showTitle} = await import('/src/ui/hub.js'); clearScreen(); showTitle(__game);
    const title = document.querySelector('.title'), old = title.getAnimations()[0], button = title.querySelector('[data-act=settings]');
    button.focus(); button.click(); const onOpen = document.activeElement.id;
    const lang = document.querySelector('#language'); lang.focus(); lang.value = lang.value === 'en' ? 'zh-CN' : 'en'; lang.onchange();
    return {onOpen, afterRedraw: document.activeElement.id, detached: !title.isConnected, oldAnimation: old.playState,
      replacementStarts: document.querySelector('.title').getAnimations().length};
  });
  await key('Escape'); await evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
  receipt.settings.onReturn = await evaluate(() => document.activeElement.dataset.act);
  assert.deepEqual(receipt.settings, {onOpen:'resumeBtn', afterRedraw:'language', detached:true, oldAnimation:'idle', replacementStarts:0, onReturn:'settings'});
  receipt.retry = await evaluate(() => {
    const g = __game; g.configureRange(); document.querySelector('#rangeSetup [type=submit]').click();
    const get=id=>document.getElementById(id), starts=[], animate=Element.prototype.animate;
    Element.prototype.animate=function(...args){starts.push(this);return animate.apply(this,args);};
    try {
      g.refreshRange(); const banner=get('banner'), entry=banner.getAnimations()[0];
      g.hud.handleEvents([{t:'cell'}, {t:'skill',slot:'m2'}, {t:'wave',n:7,size:4}]);
      const old=[get('ultOrb'),get('skillBar').querySelector('[data-slot=m2]'),get('toasts').firstElementChild].map(e=>e.getAnimations()[0]);
      g.refreshRange(); return {bannerStarts:starts.filter(e=>e===banner).length, objectiveStarts:starts.filter(e=>e===get('rangeCard')).length,
        sameBanner:entry===banner.getAnimations()[0], retired:old.map(a=>a.playState)};
    } finally {Element.prototype.animate=animate;}
  });
  assert.deepEqual(receipt.retry, {bannerStarts:1,objectiveStarts:0,sameBanner:true,retired:['idle','idle','idle']});
  const chest = () => evaluate(() => {const g=__game;g.range.openChest(g.raid);g.hud.handleEvents(g.raid.events.splice(0));
    return {controls:document.querySelectorAll('#choiceCards button').length, tracks:document.querySelector('#choice').getAnimations({subtree:true})
      .map(a=>{const {delay,duration}=a.effect.getTiming();return [delay,duration];})};});
  receipt.reward = await chest(); assert.equal(receipt.reward.controls,5);
  assert.deepEqual(receipt.reward.tracks,[[0,160],[0,200],[24,200],[48,200]]);
  await click('#choiceTitle'); receipt.reward.afterNeutralClick=await evaluate(()=>document.activeElement.id);
  await key('Tab',8); receipt.reward.reverseIndex=await evaluate(()=>document.activeElement.dataset.i);
  await key('Tab'); receipt.reward.forwardIndex=await evaluate(()=>document.activeElement.dataset.i);
  await key('Enter');receipt.reward.claimCount=await evaluate(()=>__game.raid.player.itemCount);
  assert.deepEqual([receipt.reward.afterNeutralClick,receipt.reward.reverseIndex,receipt.reward.forwardIndex,receipt.reward.claimCount],['choice','4','0',1]);
  await chest();receipt.reset=await evaluate(()=>{const g=__game,plate=document.querySelector('#choice').firstElementChild,enter=plate.getAnimations()[0];
    const ink=plate.getAnimations({subtree:true}).filter(a=>a!==enter);document.querySelectorAll('#choiceCards button')[g.raid.choice.ids.indexOf('reset')].click();
    const btn=document.activeElement, focus=g.raid.choice.ids[Number(btn.dataset.i)];g.hud.handleEvents(g.raid.events.splice(0));
    return {focus,sameButton:btn===document.activeElement,samePlate:plate.getAnimations()[0]===enter,oldInk:ink.map(a=>a.playState)};});
  await key('Enter');receipt.reset.preserved=await evaluate(()=>__game.raid.player.itemCount);
  assert.deepEqual(receipt.reset,{focus:'keep',sameButton:true,samePlate:true,oldInk:['idle','idle','idle'],preserved:1});
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  receipt.reduced=await chest(); await click('#choiceCards button');receipt.reduced.claimCount=await evaluate(()=>__game.raid.player.itemCount);
  assert.deepEqual(receipt.reduced,{controls:5,tracks:[],claimCount:2});
  console.log(JSON.stringify(receipt,null,2));
} finally {
  await send('Emulation.setEmulatedMedia',{features:[]});await send('Animation.setPlaybackRate',{playbackRate:1});ws.close();
}

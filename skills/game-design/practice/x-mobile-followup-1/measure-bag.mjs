// X-MOBILE-FOLLOWUP-1 bag probe (design evidence only; changes no product file).
// Opens a disposable seeded raid in headless Chrome with touch emulation, fills the signal rig
// with six sensors and six effectors, opens the raid backpack at phone and tablet landscape sizes
// and UI scales, and prints JSON geometry. Optional second arg: a directory for PNG captures.
// Usage: node skills/game-design/practice/x-mobile-followup-1/measure-bag.mjs [port] [shotDir]
// Launch, server and DevTools plumbing are adapted from tools/mobile-probe.mjs in this repository.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
const cli = process.argv.slice(2), shotDir = cli.find(a => !/^\d+$/.test(a));
process.argv[2] = fileURLToPath(new URL('../../../../', import.meta.url));
process.argv[3] = cli.find(a => /^\d+$/.test(a)) || '5241';
const root = resolve(process.argv[2] || fileURLToPath(new URL('..', import.meta.url)));
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const port = Number(process.argv[3]);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid server port');
const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), 'mobile-probe-'));
const children = [];
function start(exe, args, options) {
  const child = spawn(exe, args, options);
  const closed = once(child, 'close').catch(() => {});
  children.push({ child, closed });
  return child;
}
async function launch() {
  // Wait for *this* server to bind. A busy port must never serve a sibling checkout.
  const server = start(process.execPath, ['tools/serve.mjs', String(port)], {
    cwd: root, env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  const lines = createInterface({ input: server.stdout });
  let ready = false;
  for await (const line of lines) { if (line === `Mimic Protocol demo: http://localhost:${port}`) { ready = true; break; } }
  if (!ready) throw Error('Local game server did not start');
  const browser = start(chrome, ['--headless=new', '--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist',
    '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  // Only the Chrome instance using our temporary profile can publish this endpoint.
  for (let i = 0; i < 60 && browser.pid && browser.exitCode === null && browser.signalCode === null; i++) {
    try {
      const [portLine] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n');
      if (Number(portLine) > 0) return Number(portLine);
    } catch (e) { if (e.code !== 'ENOENT') throw e; }
    await sleep(500);
  }
  throw Error('Chrome did not publish a debugging port');
}
async function stop() {
  for (const { child } of children) child.kill();
  await Promise.all(children.map(({ closed }) => closed));
  rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
}


let socket, seq = 0;
const pending = new Map();
function cmd(method, params = {}) {
  if (socket?.readyState !== WebSocket.OPEN) throw Error('Chrome connection is closed');
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(Error('Chrome timed out: ' + method)); }, 30000);
    pending.set(id, (result, error) => {
      clearTimeout(timer); pending.delete(id);
      if (error) reject(Error(error.message)); else resolve(result);
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function run(body) {
  const res = await cmd('Runtime.evaluate', { expression: '(async()=>{' + body + '})()', returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  return res.result.value;
}


const VIEWPORTS = [[844,390],[667,375],[740,360],[568,320],[1180,820]];
const SCALES = [1, 1.25, 1.5];
const MEASURE = `
window.bagGeom = () => {
  const q = s => document.querySelector(s), box = el => el ? el.getBoundingClientRect() : null;
  const R = b => b ? [b.left,b.top,b.width,b.height].map(Math.round) : null;
  const modal = q('#invModal .modalBox'), body = q('#invBody'), W = innerWidth, H = innerHeight;
  const vis = el => el.checkVisibility({opacityProperty:true, visibilityProperty:true});
  const scrolls = el => { const s = getComputedStyle(el); return /(auto|scroll)/.test(s.overflowY + ' ' + s.overflowX) && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1); };
  const all = [modal, ...modal.querySelectorAll('*')].filter(vis);
  const scrollers = all.filter(scrolls).map(el => ({ el: el.id ? '#'+el.id : el.className.split(' ')[0], screensY: +(el.scrollHeight/el.clientHeight).toFixed(2), sw: el.scrollWidth, cw: el.clientWidth }));
  const mb = box(modal);
  // Anything painted past the modal's right edge or the viewport is clipped or scrolls sideways.
  const pastRight = all.filter(el => { const b = box(el); return b.width > 0 && b.right > Math.min(mb.right, W) + 1; })
    .map(el => (el.className || el.tagName).toString().split(' ')[0]).filter((v,i,a)=>a.indexOf(v)===i).slice(0,10);
  const interactive = all.filter(el => el.matches('button,summary,[role=button]')).map(el => box(el)).filter(b => b.width && b.height);
  const under44 = interactive.filter(b => Math.min(b.width,b.height) < 44).length;
  const tiny = new Set();
  for (const el of all) { if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const px = parseFloat(getComputedStyle(el).fontSize) * (el.currentCSSZoom || 1); if (px < 12) tiny.add((el.className||el.tagName).toString().split(' ')[0] + ' ' + px.toFixed(1)); }
  const grid = q('#invBody .packGrid'), rig = q('#invBody .backpackRig'), links = q('#invBody .rigLinks'), status = q('#invBody .rigStatus');
  const pieces = [...document.querySelectorAll('#invBody .bindPiece')].map(box);
  const slot = box(q('#invBody .packGrid .slot'));
  const scrollTop = modal.scrollTop;
  // Content y measured in modal scroll coordinates, then in visible screens of the modal.
  const y = el => el ? +((box(el).top - mb.top + scrollTop) / modal.clientHeight).toFixed(2) : null;
  const yEnd = el => el ? +((box(el).bottom - mb.top + scrollTop) / modal.clientHeight).toFixed(2) : null;
  return { vw: W, vh: H, modal: R(mb), modalFits: mb.left >= -1 && mb.top >= -1 && mb.right <= W + 1 && mb.bottom <= H + 1,
    modalScreens: +(modal.scrollHeight / modal.clientHeight).toFixed(2), bodyCols: getComputedStyle(body).gridTemplateColumns,
    main: R(box(q('#invBody .bagMain'))), side: R(box(q('#invBody .bagSide'))), scrollers, pastRight,
    pageScrollsX: document.scrollingElement.scrollWidth > W + 1,
    packGrid: R(box(grid)), cell: slot ? Math.round(slot.width) : null, packScroll: (() => { const s = q('#invBody .packScroll'); return s ? { sw: s.scrollWidth, cw: s.clientWidth } : null; })(),
    gridScreens: [y(grid), yEnd(grid)], rigScreens: [y(rig), yEnd(rig)], linksScreens: [y(links), yEnd(links)], statusScreens: [y(status), yEnd(status)],
    links: R(box(links)), linksOverflowX: links ? links.scrollWidth - links.clientWidth : null,
    bindPiece: pieces.length ? { n: pieces.length, minW: Math.round(Math.min(...pieces.map(b=>b.width))), minH: Math.round(Math.min(...pieces.map(b=>b.height))), maxRight: Math.round(Math.max(...pieces.map(b=>b.right))) } : null,
    under44, interactive: interactive.length, tiny: [...tiny].slice(0, 12), statusText: status ? status.innerText.length : 0 };
};`;
const out = { revision, at: new Date().toISOString(), browser: null, rows: [], errors: [] };
try {
  const cdpPort = await launch();
  out.browser = (await (await fetch('http://127.0.0.1:' + cdpPort + '/json/version')).json()).Browser;
  const tab = await (await fetch('http://127.0.0.1:' + cdpPort + '/json/new?about:blank', { method: 'PUT' })).json();
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = fail; });
  socket.onmessage = e => { const { id, result, error } = JSON.parse(e.data); pending.get(id)?.(result, error); };
  await cmd('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await cmd('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
  await cmd('Page.addScriptToEvaluateOnNewDocument', { source: "localStorage.setItem('mimicprotocol.language.v1','en');" });
  await cmd('Page.navigate', { url: 'http://localhost:' + port + '/?raid&god&seed=12&debug' });
  for (let i = 0; i < 90; i++) { await sleep(1000); try { if (await run('return !!(window.__game && __game.raid && __game.state === "raid")')) break; } catch {} }
  await sleep(3000);
  await run(MEASURE + `window.g=window.__game; g.frame=()=>{};
    g.profile.chapter={...g.profile.chapter,step:2,mode:'explore'}; g.startRaid(); g.raid.approach=null; g.raid.mainline=null; g.raid.chapter=null; g.raid.noLethal=true;
    const {SENSORS,EFFECTORS}=await import('/src/sim/accessory-data.js');
    for (const cat of [SENSORS,EFFECTORS]) for (const id of Object.keys(cat).slice(0,6)) g.raid.giveItem(id,true,1);
    return true;`);
  for (const [w, h] of VIEWPORTS) for (const z of SCALES) {
    await cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
    const row = { w, h, scale: z };
    try {
      row.field = await run(`g.input.setTouchMode(true); g.settings.uiScale=${z}; g.applySettings(); g.orientation?.sync?.();
        g.hud.update(g.raid,g.scene,0,g.input); await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const R=s=>{const el=document.querySelector(s); if(!el||!el.getClientRects().length) return null; const b=el.getBoundingClientRect(); return [b.left,b.top,b.width,b.height].map(Math.round);};
        const m=(await import('/tools/layout-probe.js')).measureField();
        const menu=document.querySelector('#touchMenu').getBoundingClientRect();
        // Candidate direct Bag button: the 44 px slot just left of Menu in the inert top band.
        const cand={left:menu.left-48,top:menu.top,right:menu.left-4,bottom:menu.top+44};
        const meet=b=>b.width>0&&b.height>0&&b.left<cand.right&&b.right>cand.left&&b.top<cand.bottom&&b.bottom>cand.top;
        const vis=el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true});
        const hits=[...document.querySelectorAll('#hud *')].filter(el=>vis(el)&&meet(el.getBoundingClientRect())&&!el.children.length).map(el=>el.id||el.className.toString().split(' ')[0]||el.tagName);
        const aimTop=Math.max(document.querySelector('#mapWrap').getBoundingClientRect().bottom,menu.bottom);
        return {candidate:[cand.left,cand.top,44,44].map(Math.round),candidateHits:[...new Set(hits)],candidateAboveAimZone:cand.bottom<=aimTop,addedCoveragePct:+(100*44*44/(innerWidth*innerHeight)).toFixed(2),coverage:m.coverage, menu:R('#touchMenu'), map:R('#mapWrap'), itemRow:R('#itemRow'), mission:R('.mission'), skillBar:R('#skillBar'), fire:R('#touchFire'), status:R('#statusRow'), hp:R('#hpOrb')};`);
      row.open = await run(`g.toggleBag(); await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        await Promise.all(document.querySelector('#invModal').getAnimations({subtree:true}).filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));
        return bagGeom();`);
      if (shotDir && z === 1) await writeFile(join(shotDir, `bag-${w}x${h}-open.png`), Buffer.from((await cmd('Page.captureScreenshot',{format:'png'})).data, 'base64'));
      // Tap one sensor socket: its description is written into the status line under the rig.
      row.selected = await run(`const s=document.querySelector('#invBody [data-bind="s"][data-row="0"]'); s.click();
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); const geo=bagGeom();
        const st=document.querySelector('#invBody .rigStatus').getBoundingClientRect();
        geo.statusOnScreen = st.top >= 0 && st.bottom <= innerHeight; geo.statusTopPx=Math.round(st.top); return geo;`);
      if (shotDir && z === 1) await writeFile(join(shotDir, `bag-${w}x${h}-selected.png`), Buffer.from((await cmd('Page.captureScreenshot',{format:'png'})).data, 'base64'));
      row.ledger = await run(`g.hud.bag.cancelBinding(); const d=document.querySelector('#invBody .backpackRig details[data-ui-mode=Read]'); d.open=true;
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); const geo=bagGeom(); geo.ledgerPx=Math.round(d.getBoundingClientRect().height); d.open=false; return geo;`);
      await run('g.toggleBag(); return true;');
    } catch (e) { row.error = String(e.message).split('\n')[0]; try { await run('if (g.hud.invOpen) g.toggleBag(); return 1;'); } catch {} }
    out.rows.push(row);
  }
  // Tallest blocks inside the deepest hub and pause sheets at 844x390 and 568x320 (UI scale 1).
  out.tallBlocks = {};
  for (const [w, h] of [[844,390],[568,320]]) {
    await cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
    out.tallBlocks[w+'x'+h] = await run(`g.settings.uiScale=1; g.applySettings(); g.input.setTouchMode(true);
      const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const blocks=(root)=>{ const H=root.clientHeight; const rows=[]; const walk=(el,depth)=>{ for(const c of el.children){ const b=c.getBoundingClientRect(); if(b.height>H*0.35){ rows.push({el:(c.id?'#'+c.id:'')+'.'+[...c.classList].slice(0,2).join('.')+(c.tagName==='DETAILS'?'[details]':''), screens:+(b.height/H).toFixed(2), depth}); if(depth<3) walk(c,depth+1);} } }; walk(root,0); return rows; };
      const res={};
      if (g.state !== 'hub') g.openHub(); const hub=await import('/src/ui/hub.js');
      for (const id of ['elevator','liaison','quartermaster','dispatch']) { hub.showStation(g,id); await frame(); const box=document.querySelector('.stationBox'); res[id]=box?blocks(box):'none'; hub.closeStation(g); await frame(); }
      document.querySelector('[data-act=barracks]')?.click(); await frame(); const tree=document.querySelector('#screen .barracks'); res.barracksTree=tree?blocks(tree):'none';
      g.startRaid(); g.raid.noLethal=true; await frame(); g.setPaused(true); const d=document.querySelector('#pause .pauseRack [data-i18n="GRAPHICS"]')?.closest('details'); if(d&&!d.open) d.querySelector('summary').click(); await frame();
      res.pauseGraphics=blocks(document.querySelector('#pause .modalBox')); document.querySelectorAll('#pause details[open]').forEach(x=>x.open=false); g.setPaused(false);
      return res;`);
  }
  // Cause check at 844x390: zero the scroll while open, close, reopen; then the same with focus()
  // forced to preventScroll (a page-only patch), to separate focus scrolling from any other source.
  await cmd('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
  out.causeCheck = await run(`g.settings.uiScale=1; g.applySettings(); const box=()=>document.querySelector('#invModal .modalBox');
    const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const cycle=async()=>{ g.toggleBag(); await frame(); box().scrollTop=0; await frame(); const zeroed=box().scrollTop; g.toggleBag(); await frame();
      g.toggleBag(); await frame(); await frame(); const after=box().scrollTop, focused=document.activeElement?.className||document.activeElement?.id; g.toggleBag(); await frame(); return {zeroed, after, focused}; };
    const plain=await cycle();
    const focus=HTMLElement.prototype.focus; HTMLElement.prototype.focus=function(o){return focus.call(this,{...(o||{}),preventScroll:true});};
    const patched=await cycle(); HTMLElement.prototype.focus=focus; return {plain, patched};`);
} catch (e) { out.errors.push(String(e.stack || e)); }
finally { try { socket?.close(); } catch {} await stop(); }
console.log(JSON.stringify(out, null, 1));

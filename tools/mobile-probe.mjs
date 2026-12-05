// X-MOBILE-CONTROLS-1 probe. Opens a disposable local game in headless Chrome at phone and
// tablet viewports with touch emulation, and prints JSON about each player-facing surface.
// Usage: node tools/mobile-probe.mjs [checkout root] [server port] > receipt.json
// Append --bag-only after the port to run only the MF2 landscape bag matrix.
// Append --hud-bag for MF5 field coverage, top-band geometry and Bag entry checks.
// Requires local npm dependencies, Node with WebSocket, and Chrome (override with CHROME).
// It starts tools/serve.mjs and a throwaway Chrome profile, and stops both. It writes no file in
// the checkout; the game profile it changes lives in the throwaway Chrome profile.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { createInterface } from 'node:readline';

const hudBag = process.argv.includes('--hud-bag');
const bagOnly = process.argv.includes('--bag-only');
// Append --mf9 for the targeted eight-row station/range matrix.
const mf9 = process.argv.includes('--mf9');
const treeOnly = process.argv.includes('--barracks-tree');
const root = resolve(process.argv[2] || fileURLToPath(new URL('..', import.meta.url)));
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const port = Number(process.argv[3] || 5197);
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

// The URL forces a Margin Clerk visit so the stall can be opened. Phone landscape (common, short, smallest), tablet landscape, and phone portrait as the pre-lock case.
const VIEWPORTS = [
  ['phone-land-844x390', 844, 390], ['phone-land-667x375', 667, 375], ['phone-land-740x360', 740, 360],
  ['phone-land-568x320', 568, 320], ['tablet-land-1180x820', 1180, 820], ['tablet-land-1024x768', 1024, 768],
  ['phone-portrait-390x844', 390, 844],
];
const SCALES = [1, 1.5];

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

// Page-side helpers. audit(root) reports whether a surface fits, what scrolls, and which
// controls are unreachable, under 44 CSS px, cut off, or set in text under 11.5 px.
const HELPERS = `
window.g = window.__game;
const vis = el => el.checkVisibility({opacityProperty:true, visibilityProperty:true});
const nm = el => el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.classList.length ? '.' + [...el.classList].slice(0,2).join('.') : '')
  + (el.dataset?.action ? '[data-action=' + el.dataset.action + ']' : '') + (el.dataset?.stick ? '[data-stick=' + el.dataset.stick + ']' : '');
const scrolls = el => { const s = getComputedStyle(el); return /(auto|scroll)/.test(s.overflowY + ' ' + s.overflowX) && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1); };
const inside = (b, W, H) => b.left >= -1 && b.top >= -1 && b.right <= W + 1 && b.bottom <= H + 1;
window.audit = (sel) => {
  const W = innerWidth, H = innerHeight, rootEl = typeof sel === 'string' ? document.querySelector(sel) : sel;
  if (!rootEl || !vis(rootEl)) return { visible: false };
  const r = rootEl.getBoundingClientRect(), all = [rootEl, ...rootEl.querySelectorAll('*')].filter(vis);
  const scrollers = all.filter(scrolls).map(el => ({ el: nm(el), sh: el.scrollHeight, ch: el.clientHeight, sw: el.scrollWidth, cw: el.clientWidth }));
  const reach = el => { const b = el.getBoundingClientRect(); if (inside(b, W, H)) return 'in';
    for (let a = el.parentElement; a; a = a.parentElement) if (scrolls(a) && inside(a.getBoundingClientRect(), W, H)) return 'scroll';
    return 'out'; };
  const interactive = all.filter(el => el.matches('button,summary,select,input,a[href],[role=button],label.slider'));
  const sized = interactive.map(el => [el, el.getBoundingClientRect()]).filter(([,b]) => b.width > 0 && b.height > 0);
  const out = sized.filter(([el]) => reach(el) === 'out').map(([el]) => nm(el));
  const small = sized.filter(([,b]) => Math.min(b.width, b.height) < 44).map(([el,b]) => nm(el) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height));
  const cut = [...new Set(all.filter(el => { const s = getComputedStyle(el); return (s.overflowX === 'hidden' || s.overflowX === 'clip' || s.textOverflow === 'ellipsis')
    && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0 && el.textContent.trim(); }).map(nm))];
  const tiny = new Set();
  for (const el of all) { if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const px = parseFloat(getComputedStyle(el).fontSize) * (el.currentCSSZoom || 1); if (px < 11.5) tiny.add(nm(el) + ' ' + px.toFixed(1) + 'px'); }
  const doc = document.scrollingElement;
  return { visible: true, box: [r.left, r.top, r.right, r.bottom].map(v => Math.round(v)), fits: inside(r, W, H),
    pageScrolls: doc.scrollHeight > H + 1 || doc.scrollWidth > W + 1, scrollers, unreachable: out,
    interactive: sized.length, under44: small.length, under44List: small.slice(0, 14), cut: cut.slice(0, 10), tinyText: tiny.size, tinyList: [...tiny].slice(0, 10) };
};
// Where a press lands on the field: sample each half and name what takes it. A press that
// reaches a canvas is free for a stick created under the finger.
window.halves = () => {
  const W = innerWidth, H = innerHeight, res = {};
  for (const [side, x0] of [['left', 0], ['right', W / 2]]) {
    let free = 0, n = 0; const takers = {};
    for (let i = 0; i < 24; i++) for (let j = 0; j < 16; j++) {
      const x = x0 + (i + 0.5) * W / 48, y = (j + 0.5) * H / 16, el = document.elementFromPoint(x, y); n++;
      if (!el || el.tagName === 'CANVAS') { free++; continue; }
      const k = nm(el.closest('button,[data-stick],[data-action],summary,.frame,#questPanel,#mapWrap,#actionBar') || el); takers[k] = (takers[k] || 0) + 1;
    }
    res[side] = { freePct: +(100 * free / n).toFixed(1), takers: Object.fromEntries(Object.entries(takers).sort((a, b) => b[1] - a[1]).slice(0, 8)) };
  }
  return res;
};
window.touchGeometry = () => {
  const pick = s => [...document.querySelectorAll(s)].filter(vis).map(el => { const b = el.getBoundingClientRect(); return { el: nm(el), x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; });
  return { sticks: pick('.stick'), fire: pick('#touchFire'), skills: pick('#skillBar .skill'), menu: pick('#touchMenu'), map: pick('#openMap'), prompt: pick('#prompt .slotTrigger') };
};
`;

const out = { checkout: root, revision, at: new Date().toISOString(), viewports: VIEWPORTS, scales: SCALES, browser: null, rows: [], errors: [] };
async function probe() {
  const cdpPort = await launch();
  out.browser = (await (await fetch('http://127.0.0.1:' + cdpPort + '/json/version')).json()).Browser;
  const tab = await (await fetch('http://127.0.0.1:' + cdpPort + '/json/new?about:blank', { method: 'PUT' })).json();
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = fail; });
  socket.onmessage = e => { const { id, result, error } = JSON.parse(e.data); pending.get(id)?.(result, error); };
  socket.onclose = () => { for (const finish of pending.values()) finish(null, { message: 'Chrome disconnected' }); };
  await cmd('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await cmd('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
  await cmd('Page.addScriptToEvaluateOnNewDocument', {
    source: `if (location.origin === 'http://localhost:${port}') localStorage.setItem('mimicprotocol.language.v1','en');`,
  });
  await cmd('Page.navigate', { url: 'http://localhost:' + port + (hudBag ? '/?raid&god&seed=12&debug' : '/?raid&god&seed=12&clerk') });
  for (let i = 0; i < 90; i++) { await sleep(1000); try { if (await run('return !!(window.__game && __game.raid && __game.state === "raid")')) break; } catch {} }
  await sleep(3000);
  if (await run('return document.documentElement.lang') !== 'en') throw Error('Expected the English inventory');
  await run(HELPERS + `g.frame=()=>{}; g.settings.fps=${hudBag}; g.applySettings(); return true;`);
  out.coarse = await run('return matchMedia("(pointer: coarse)").matches');

  const setView = async (w, h, z) => {
    await cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
    await run('g.input.setTouchMode(true); g.settings.uiScale=' + z + '; g.applySettings(); await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); return true;');
  };
  const settle = 'g.tick(performance.now()); await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));';
  const surface = async (name, open, sel, close, ready = settle) => {
    try { const v = await run(open + ready + 'return audit(' + JSON.stringify(sel) + ');'); return { name, ...v }; }
    catch (e) { return { name, error: String(e.message).split('\n')[0] }; }
    finally { if (close) try { await run(close); } catch {} }
  };

  const point = async selector => run(`const el=document.querySelector(${JSON.stringify(selector)}), b=el.getBoundingClientRect();
    const x=b.left+b.width/2,y=b.top+b.height/2;
    if (!el.contains(document.elementFromPoint(x,y))) throw Error('No center hit: '+${JSON.stringify(selector)});
    return {x,y};`);
  const press = async selector => {
    await cmd('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[await point(selector)]});
    await cmd('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  if (treeOnly) {
    const { measureBoard } = await import('./mf9-barracks-board.mjs');
    out.barracksBoard = await measureBoard({ cmd, run });
    delete out.viewports; delete out.scales; delete out.rows; // The tree receipt names its own dimensions and zooms.
    return;
  }
  if (hudBag) {
    const { probeHudBag } = await import('./hud-bag-probe.mjs');
    await probeHudBag({cmd,run,setView,press,sleep,out,views:VIEWPORTS.slice(0,5)});
    return;
  }
  const rigTab='[data-bag-tab="rig"]', selectRig=async()=>{
    if(!await run("return document.querySelector('.backpackRig').checkVisibility()")) await press(rigTab);
  };
  const restBag=`await Promise.allSettled(document.querySelector('#invModal').getAnimations({subtree:true})
    .filter(a=>Number.isFinite(a.effect.getComputedTiming().endTime)).map(a=>a.finished));`;
  // The design measurement uses a fresh explore raid and six bound types on both sides.
  // A packed resource and nearby floor cargo exercise a real moving piece and a long list.
  out.bags=[];
  for (const [label,w,h] of VIEWPORTS.slice(0,4)) for (const scale of [1,1.25]) {
    await setView(w,h,scale);
    await run(`g.profile.chapter={...g.profile.chapter,step:2,mode:'explore'}; g.startRaid();
      g.raid.approach=null; g.raid.mainline=null; g.raid.chapter=null; g.raid.noLethal=true;
      const {SENSORS,EFFECTORS}=await import('/src/sim/accessory-data.js');
      const sensors=Object.keys(SENSORS).slice(0,6),effectors=Object.keys(EFFECTORS).slice(0,6);
      if (${w===568 && scale===1.25}) { sensors[2]='slip_coil';effectors[2]='plate_cutter'; }
      for(let i=0;i<6;i++)for(const id of [sensors[i],effectors[i]])if(!g.raid.giveItem(id,true,${w===568 && scale===1.25 ? 3 : 1},i)) throw Error('Could not seed '+id);
      const p=g.raid.player; p.pack={...p.pack,w:16,h:16}; const cargo=g.raid.resource('sample');
      window.probeCargo=cargo; p.inv.push(cargo); g.raid.bagMove(cargo.uid,0,0,0);
      for(let i=0;i<12;i++) g.raid.dropPickup('med',p.x,p.z);
      g.toggleBag(); ${restBag}`);
    const states=async()=>run(`const root=document.querySelector('#invModal .modalBox'), q=s=>root.querySelector(s),
      vis=e=>e.checkVisibility() && e.getBoundingClientRect().width>0,
      rect=e=>{const b=e.getBoundingClientRect();return [b.left,b.top,b.width,b.height]};
      const targets=[...root.querySelectorAll('[data-bag-tab],#closeInv,[data-bag-help],.bagTools button,.pockets .pocket')].filter(vis);
      const frame=q('.packScroll'),cell=q('.packGrid .slot'),rig=q('.backpackRig'),list=q('.bagNearby');
      return {depth:root.scrollHeight/root.clientHeight,side:root.scrollWidth-root.clientWidth,top:root.scrollTop,
        mode:q('#invBody').dataset.tab,focus:document.activeElement.id||document.activeElement.className,
        tabs:[...root.querySelectorAll('[data-bag-tab]')].filter(vis).map(e=>e.dataset.bagTab),
        pack:vis(frame),rig:vis(rig),nearby:!!list&&vis(list),scrollers:audit(root).scrollers.map(s=>s.el),
        frame:rect(frame),cell:rect(cell).slice(2),strip:rect(q('.bagTools')),pockets:[...root.querySelectorAll('.pockets .pocket')].filter(vis).map(rect),
        missed:targets.filter(el=>{const [x,y,w,h]=rect(el);return !el.contains(document.elementFromPoint(x+w/2,y+h/2));}).map(el=>el.dataset.bag||el.id||el.className),
        tools:[...root.querySelectorAll('.bagTools [data-bag]')].filter(vis).map(el=>el.dataset.bag)};`);
    // Filling the rig since the last visit sends even the compact layout straight to Rig.
    const row={label,scale,opening:await states()}; out.bags.push(row);
    await selectRig();row.rig=await states();
    row.cards=[];
    const lifts=[['s',0],['e',0]];
    // A review found the Plate Cutter explanation is taller than the space below this row.
    if (w===568 && scale===1.25) lifts.push(['e',2]);
    for(const [side,index] of lifts) {
      await press('[data-row="'+index+'"][data-bind="'+side+'"]');
      row.cards.push(await run(`const tip=document.querySelector('#tooltip'), b=tip.getBoundingClientRect(), f=document.querySelector('.packScroll').getBoundingClientRect(),
        source=document.querySelector('[data-bind="${side}"][data-row="${index}"]'),dest=[...document.querySelectorAll('[data-bind].destination')];
        return {side:'${side}',id:source.dataset.inspect,readable:parseFloat(getComputedStyle(tip).fontSize)*tip.currentCSSZoom>=12 && tip.scrollHeight<=tip.clientHeight+1 && tip.scrollWidth<=tip.clientWidth+1,visible:g.hud.inspect.visible,targets:dest.length,blocked:[source,...dest].filter(el=>{const r=el.getBoundingClientRect();return r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top}).length,
          size:[b.width,b.height],overPack:b.left>=f.left-.05 && b.right<=f.right+.05 && b.top>=f.top-.05 && b.bottom<=f.bottom+.05};`));
      await run('g.hud.cancelAccessoryAction();');
    }
    await press('[data-bag-tab="nearby"]');row.nearby=await states();
    if (w<700) await press('[data-bag-tab="pack"]');
    else await press(rigTab);
    row.pack=await states();
    const errors=[];
    if(row.cards.some(c=>!c.visible || !c.readable || c.targets!==5 || c.blocked || c.size[0]>280.05 || (w>=700 && !c.overPack))) errors.push('inspect placement on a full rig');
    for(const [key,state] of Object.entries({opening:row.opening,rig:row.rig,nearby:row.nearby,pack:row.pack})) {
      if(state.depth!==1 || state.side!==0 || state.top!==0 || state.missed.length) errors.push(key+' sheet or hit targets');
      const scrollers=[...(state.pack?['div.packScroll']:[]),...(state.nearby?['div.bagNearby']:[])];
      if(state.scrollers.length!==scrollers.length || !scrollers.every(s=>state.scrollers.some(n=>n.includes(s.split('.')[1])))) errors.push(key+' scroll owners');
    }
    if(row.opening.focus!=='invModal' || row.opening.tabs.join()!==(w<700?'pack,rig,nearby':'rig,nearby') ||
       row.opening.mode!=='rig' || !row.pack.pack || !row.rig.rig || !row.nearby.nearby ||
       row.rig.pack!==(w>=700) || row.nearby.pack!==(w>=700) || row.rig.nearby || row.nearby.rig) errors.push('tabs');
    if(row.pack.cell.some(n=>Math.abs(n-44)>.1) || Math.abs(row.pack.strip[3]-44)>.1 || !['rotate','drop','sort'].every(a=>row.pack.tools.includes(a))) errors.push('grid or tools');
    if(w<700 && (new Set(row.pack.pockets.map(r=>r[0])).size!==2 || row.pack.pockets.some(r=>r[0]<row.pack.frame[0]+row.pack.frame[2]-.5))) errors.push('pockets');
    if(w===568){
      const start=await point('.packGrid .piece'), [x,y,fw,fh]=row.pack.frame, hold={x:x+fw-8,y:y+fh-8};
      await cmd('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
      await cmd('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[hold]});
      row.drag=await run(`const f=document.querySelector('.packScroll'),points=[];
        for(let i=0;i<8;i++){await new Promise(requestAnimationFrame);points.push([f.scrollLeft,f.scrollTop]);}
        return {points,zoom:f.currentCSSZoom,source:{...probeCargo.at}};`);
      await cmd('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      row.drag.placed=await run('return {at:probeCargo.at,count:g.raid.player.inv.filter(it=>it.uid===probeCargo.uid).length};');
      if (!row.drag.points.every((p,i,arr)=>!i || p.every((v,k)=>Math.abs((v-arr[i-1][k])*row.drag.zoom-6)<.05)) ||
        row.drag.placed.count!==1 || row.drag.placed.at.x<=0 || row.drag.placed.at.y<=0) errors.push('held edge drag or final placement');
    }
    if(w===667){
      await press('.packGrid .piece');
      const [x,y,fw,fh]=row.pack.frame, start={x:x+fw*.78,y:y+fh*.75};
      const outside=await run(`const f=document.querySelector('.packScroll'),b=f.getBoundingClientRect();
        return [...f.querySelectorAll('[data-cell]')].filter(el=>{const r=el.getBoundingClientRect();
          return r.left>=b.right || r.right<=b.left || r.top>=b.bottom || r.bottom<=b.top;
        }).map(el=>el.dataset.cell);`);
      // Chromium may lock a native gesture to its dominant axis. Pan each axis with a fresh finger.
      for(const [dx,dy] of [[18,0],[0,12]]) {
        await cmd('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
        for(let i=1;i<=6;i++) {
          await cmd('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x-i*dx,y:start.y-i*dy}]});
          await sleep(25);
        }
        await cmd('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await sleep(220);
      }
      // Wait for any native scroll momentum to settle before choosing the destination.
      row.manual=await run(`const f=document.querySelector('.packScroll'),b=f.getBoundingClientRect();
        let last='',quiet=0;for(let i=0;i<90 && quiet<3;i++){await new Promise(requestAnimationFrame);
          const position=f.scrollLeft+','+f.scrollTop;quiet=position===last?quiet+1:0;last=position;}
        // Touch inertia can stop a viewport midpoint in a gutter. Choose a real,
        // newly exposed empty slot whose whole target fits and whose center takes the tap.
        const candidates=new Set(${JSON.stringify(outside)});
        const nearest=[...f.querySelectorAll('[data-cell]')].filter(el=>candidates.has(el.dataset.cell)).flatMap(el=>{
          const r=el.getBoundingClientRect(), x=r.left+r.width/2, y=r.top+r.height/2;
          if(r.left<b.left || r.right>b.right || r.top<b.top || r.bottom>b.bottom || document.elementFromPoint(x,y)!==el)return [];
          return [{el,dist:Math.hypot(x-b.left-b.width/2,y-b.top-b.height/2)}];
        }).sort((a,b)=>a.dist-b.dist);
        const cell=nearest[0]?.el;
        return {scroll:[f.scrollLeft,f.scrollTop],held:g.hud.bag.sel?.uid===probeCargo.uid,cell:cell?.dataset.cell};`);
      if(row.manual.cell) await press('[data-cell="'+row.manual.cell+'"]');
      row.manual.result=await run(`return {at:probeCargo.at,count:g.raid.player.inv.filter(i=>i===probeCargo).length,held:!!g.hud.bag.sel};`);
      if(!row.manual.scroll.every(n=>n>0) || !row.manual.held || !row.manual.cell || row.manual.result.held ||
        row.manual.result.count!==1 || [row.manual.result.at.x,row.manual.result.at.y].join()!==row.manual.cell) errors.push('tap, manual pan and place');
    }
    await press('[data-bag-tab="nearby"]');
    await run('g.toggleBag(); g.toggleBag();'+restBag);
    row.reopen=await run(`return {tab:document.querySelector('#invBody').dataset.tab,top:document.querySelector('#invModal .modalBox').scrollTop,
      focus:document.activeElement.id,hint:document.querySelector('#invModal .bagNote').textContent};`);
    if(row.reopen.tab!=='nearby'||row.reopen.focus!=='invModal'||row.reopen.top!==0||row.reopen.hint!=='') errors.push('last tab, hint or focus on reopen');
    if(w===568 && scale===1.25) {
      await press('.bagNearby .near > span');
      const backState=()=>run(`return {open:g.hud.invOpen,tab:document.querySelector('#invBody').dataset.tab,selected:!!g.hud.bag.sel};`);
      row.back=[await backState()];
      for(let i=0;i<3;i++) {
        for(const type of ['keyDown','keyUp'])await cmd('Input.dispatchKeyEvent',{type,code:'Escape',key:'Escape'});
        await run('g.tick(performance.now());');row.back.push(await backState());
      }
      const [selected,cancelled,home,closed]=row.back;
      if(!selected.open||!selected.selected||selected.tab!=='nearby'||!cancelled.open||cancelled.selected||cancelled.tab!=='nearby'||
        !home.open||home.tab!=='pack'||closed.open) errors.push('Back must cancel selection, return to Pack, then close');
    }
    row.errors=errors;out.errors.push(...errors.map(e=>label+' @'+scale+': '+e));
    await run('if(g.hud.invOpen)g.toggleBag();');
  }

  if (bagOnly) return;

  // MF4: a trusted socket tap must lift and inspect in the same gesture. Use the live,
  // repainted DOM for both exclusions and card bounds; hidden cards have zero area.
  out.inspect=[];
  for (const [label,w,h] of VIEWPORTS.slice(0,4)) for (const scale of [1,1.25]) {
    await setView(w,h,scale);
    await run(`g.startRaid(); g.raid.giveItem('scan_comb',true,2,0); g.raid.giveItem('arc_splitter',true,3,0); g.toggleBag();
      await Promise.allSettled(document.querySelector('#invModal').getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect.getComputedTiming().endTime)).map(a=>a.finished));`);
    await selectRig();
    for (const side of ['s','e']) {
      const at=await run(`const el=document.querySelector('[data-row="0"][data-bind="${side}"]'); el.scrollIntoView({block:'center',inline:'nearest'});
        const b=el.getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2};`);
      await cmd('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[at]});
      await cmd('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      out.inspect.push(await run(`const el=document.getElementById('tooltip'), b=el.getBoundingClientRect(),
        pad=getComputedStyle(document.getElementById('fieldTouchLayer')), safe=k=>Math.max(8,parseFloat(pad[k])||0),
        targets=[...document.querySelectorAll('[data-bind].destination')], rect=r=>[r.left,r.top,r.right,r.bottom];
        const source=document.querySelector('[data-bind="${side}"][data-row="0"]'), rects=[source,...targets].map(n=>n.getBoundingClientRect());
        const blocked=rects.filter(r=>r.left<b.right && r.right>b.left && r.top<b.bottom && r.bottom>b.top).length;
        return {label:'${label}',scale:${scale},side:'${side}',card:rect(b),source:rect(rects[0]),targets:targets.length,blocked,
          selected:g.hud.bag.binding?.side,visible:el.checkVisibility() && b.width>0 && b.height>0,safe:b.left>=safe('paddingLeft')-.05 && b.top>=safe('paddingTop')-.05 && b.right<=innerWidth-safe('paddingRight')+.05 && b.bottom<=innerHeight-safe('paddingBottom')+.05};`));
      await run('g.hud.cancelAccessoryAction();');
    }
    await run('g.toggleBag();');
  }
  if(out.inspect.some(r=>!r.visible || !r.safe || r.blocked || r.targets!==5 || r.selected!==r.side)) out.errors.push('Inspect placement or touch selection failed');

  const center=sel=>run(`const el=document.querySelector(${JSON.stringify(sel)}); el.scrollIntoView({block:'center'}); const b=el.getBoundingClientRect(); return {x:b.x+b.width/2,y:b.y+b.height/2};`);
  const tap=async sel=>{
    const point=await center(sel);
    await cmd('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    await cmd('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  await setView(568,320,1.25);
  await run(`g.startRaid(); const {SENSORS}=await import('/src/sim/accessory-data.js');
    for(const id of Object.keys(SENSORS).slice(0,6)) g.raid.giveItem(id,true,1);
    g.toggleBag(); await Promise.allSettled(document.querySelector('#invModal').getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect.getComputedTiming().endTime)).map(a=>a.finished));`);
  await selectRig();
  await tap('[data-recipes]'); await tap('.recipeRow');
  out.panels=await run(`const bag=g.hud.bag, panel=document.getElementById('rigRecipePanel');
    const inspected=g.hud.inspect.visible; g.hud.cancelAccessoryAction(); const kept=!panel.hidden && !g.hud.inspect.visible;
    g.hud.cancelAccessoryAction(); return {inspected,kept,returned:panel.hidden && document.activeElement.hasAttribute('data-recipes') && g.hud.invOpen};`);
  await tap('.discard > summary'); await tap('.discard details > summary');
  out.panels.confirm=await run(`const box=document.querySelector('.discard details[open] .confirmRemoval');return !!box && box.checkVisibility() && box.innerText.includes('Struck for this raid');`);
  await tap('.discard details[open] [data-cancel]');
  out.panels.cancelled=await run(`return !!document.querySelector('.discard[open]') && !document.querySelector('.discard details[open]') && g.raid.player.itemCount===6;`);
  if(Object.values(out.panels).some(v=>!v)) out.errors.push('Recipe or removal panel interaction failed');
  await run('g.toggleBag();');
  await setView(844,390,1);
  await run(`g.startRaid(); g.raid.draft('Reward',3); g.hud.openChoice(); window.offerBefore=g.raid.choice;
    await Promise.allSettled(document.querySelector('#choice').getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect.getComputedTiming().endTime)).map(a=>a.finished));`);
  const draftPoint=await center('#choiceCards .card[data-inspect] .t');
  await cmd('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[draftPoint]}); await sleep(500);
  await cmd('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  out.draftHold=await run(`return {visible:g.hud.inspect.visible,unchanged:g.raid.choice===offerBefore,count:g.raid.player.itemCount};`);
  await cmd('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[draftPoint]});
  await cmd('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  out.draftHold.freshPick=await run('return g.raid.choice!==offerBefore && g.raid.player.itemCount>0;');
  if(!out.draftHold.visible || !out.draftHold.unchanged || out.draftHold.count || !out.draftHold.freshPick) out.errors.push('Draft hold or fresh pick failed');

  // A redraw can leave an ordinary credit stipend in an accessory draft. It is a pick too.
  await run(`g.startRaid(); const {SENSORS,EFFECTORS}=await import('/src/sim/accessory-data.js');
    const {strike,discardDraft}=await import('/src/sim/accessory-draft.js');
    for (const id of Object.keys(SENSORS).slice(0,6)) g.raid.giveItem(id,true,1);
    g.raid.draft('Supply Cache',2); strike(g.raid.player,g.raid.choice.ids.find(id=>EFFECTORS[id]));
    discardDraft(g.raid,'trigger_cam'); g.hud.openChoice(); window.offerBefore=g.raid.choice; window.creditBefore=g.raid.player.credits;
    await Promise.allSettled(document.querySelector('#choice').getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect.getComputedTiming().endTime)).map(a=>a.finished));`);
  const stipendPoint=await center('#choiceCards [data-inspect="stipend"]');
  await cmd('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[stipendPoint]}); await sleep(500);
  await cmd('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  out.draftHold.stipend=await run(`return g.hud.inspect.visible && document.getElementById('tooltip').innerText.includes('Field Stipend') && g.raid.choice===offerBefore && g.raid.player.credits===creditBefore;`);
  if (!out.draftHold.stipend) out.errors.push('Holding Field Stipend spent the offer or hid its terms');

  await cmd('Emulation.setTouchEmulationEnabled',{enabled:false});
  await cmd('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
  await run(`g.input.setTouchMode(false); g.startRaid(); g.raid.giveItem('scan_comb',true,2,0); g.raid.giveItem('arc_splitter',true,2,0);
    g.input.lockWanted=false; g.hud.update(g.raid,g.scene,0,g.input); g.toggleBag();
    await Promise.allSettled(document.querySelector('#invModal').getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect.getComputedTiming().endTime)).map(a=>a.finished));`);
  const move=at=>cmd('Input.dispatchMouseEvent',{type:'mouseMoved',...at});
  const visible=()=>run(`return g.hud.inspect.visible && document.querySelector('#tooltip').checkVisibility();`);
  // Sample before and after the two dwell thresholds in the game event path.
  const sheet=await center('[data-bind="s"][data-row="0"]');
  await move({x:2,y:2}); await move(sheet); await sleep(190);
  out.mouse={sheetEarly:await visible()}; await sleep(155); out.mouse.sheetDwell=await visible();
  const neighbor=await center('[data-bind="e"][data-row="0"]');
  await move(neighbor); await sleep(165); out.mouse.between=!(await visible());
  await sleep(165); out.mouse.neighbor=await visible();
  await move({x:2,y:2}); await sleep(160); out.mouse.left=!(await visible());
  await run('g.toggleBag(); g.hud.update(g.raid,g.scene,0,g.input);');
  const field=await center('#itemRow [data-inspect]');
  await move(field); await sleep(285); out.mouse.stripEarly=await visible();
  // The charge sample paints during dwell. Identity is the row and piece, not the old node.
  await run(`const row=document.querySelector('#itemRow');row.innerHTML=row.innerHTML;`);
  await sleep(210); out.mouse.stripDwell=await visible();
  await move({x:3,y:3});
  await run('g.raid.player.pairs[0].percent=29; g.hud.bindingSample=-1; g.hud.update(g.raid,g.scene,0,g.input);');
  await sleep(155); out.mouse.stripLeft=!(await visible());
  await move(field); await sleep(485);
  await cmd('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...field});
  await sleep(475); out.mouse.fires=await run('return g.input.mouse.l;'); out.mouse.held=await visible();
  await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,...field});
  const key=async code=>{
    await cmd('Input.dispatchKeyEvent',{type:'keyDown',key:code,code});
    await cmd('Input.dispatchKeyEvent',{type:'keyUp',key:code,code});
  };
  await key('Shift');
  out.mouse.focusRepaint=await run(`const cell=document.querySelector('#itemRow [data-row="0"]'); cell.focus();
    const first=g.hud.inspect.visible; g.raid.player.pairs[0].percent=53; g.hud.bindingSample=-1; g.hud.update(g.raid,g.scene,0,g.input);
    return first && !cell.isConnected && document.activeElement.matches('#itemRow [data-row="0"]') && g.hud.inspect.visible;`);
  await run(`document.activeElement.blur(); g.toggleBag(); document.querySelector('[data-recipes]').click(); document.querySelector('.recipeRow').focus();`);
  await key('Escape');
  out.panels.keyBack=await run(`g.tick(performance.now()); return g.hud.invOpen && !g.hud.inspect.visible && !document.getElementById('rigRecipePanel').hidden;`);
  await key('Escape');
  out.panels.keyReturn=await run(`g.tick(performance.now()); return g.hud.invOpen && document.getElementById('rigRecipePanel').hidden && document.activeElement.hasAttribute('data-recipes');`);
  await run('if(g.hud.invOpen) g.toggleBag();');
  if(!out.mouse.focusRepaint || !out.panels.keyBack || !out.panels.keyReturn) out.errors.push('Focus or Back did not survive a repaint or ledger transition');
  if(out.mouse.sheetEarly || !out.mouse.sheetDwell || !out.mouse.between || !out.mouse.neighbor || !out.mouse.left || out.mouse.stripEarly || !out.mouse.stripDwell || !out.mouse.stripLeft || !out.mouse.fires || out.mouse.held) out.errors.push('Mouse dwell or firing control failed');
  await cmd('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await run('g.startRaid();');

  if (mf9) {
    await (await import('./mf9-station-probe.mjs')).measure({out, run, setView});
    out.barracksBoard = await (await import('./mf9-barracks-board.mjs')).measureBoard({cmd,run});
  }
  if (!mf9) for (const [label, w, h] of VIEWPORTS) for (const z of SCALES) {
    await setView(w, h, z);
    const row = { label, w, h, scale: z, surfaces: [] };
    // MC1 makes portrait a different surface. Measure what actually owns the screen;
    // driving walk-ups or pressing Resume behind a modal is not a player interaction.
    if (h > w && await run('return !!document.querySelector("#orientationGate")')) {
      row.orientationGate = await run(`const plate=document.querySelector('#orientationGate');
        if (!plate.open || g.state !== 'raid' || !g.paused) throw Error('Expected a gated, paused portrait raid');
        let owned=0;
        for (let x=0; x<48; x++) for (let y=0; y<16; y++)
          if (plate.contains(document.elementFromPoint((x+.5)*innerWidth/48, (y+.5)*innerHeight/16))) owned++;
        const gate=audit(plate);
        if (owned!==768 || !gate.visible || !gate.fits) throw Error('Portrait gate does not cover the viewport');
        return {...gate, owned, total:768, paused:g.paused, halves:halves()};`);
      out.rows.push(row);
      continue;
    }
    // Field: restart a settled raid in this viewport.
    try {
      await run('if (g.state !== "raid" || !g.raid || g.raid.over) { g.startRaid(); g.raid.noLethal = true; }' + settle + 'return true;');
      row.field = await run(settle + 'const m = (await import("/tools/layout-probe.js")).measureField(); return { mode:m.mode, coverage:m.coverage, centerPx2:m.centerPx2, offscreen:m.offscreen, collisions:m.collisions, smallTargets:m.targets.filter(t=>Math.min(t.width,t.height)<44).map(t=>t.id+" "+Math.round(t.width)+"x"+Math.round(t.height)), blockedTargets:m.targets.filter(t=>!t.hit).map(t=>t.id), halves: halves(), geometry: touchGeometry() };');
    } catch (e) { row.field = { error: String(e.message).split('\n')[0] }; }
    // Pause and each of its panes.
    for (const pane of ['', 'Guide', 'SETTINGS', 'GRAPHICS', 'COMBAT']) {
      const open = 'g.setPaused(true);' + (pane ? `const d=document.querySelector('#pause .pauseRack [data-i18n="${pane}"]')?.closest('details');
        if(!d) throw Error('Missing pause pane: ${pane}'); if(!d.open) d.querySelector('summary').click();
        if(!d.open) throw Error('Closed pause pane: ${pane}');` : '');
      row.surfaces.push(await surface('pause' + (pane ? ':' + pane : ''), open, '#pause .modalBox',
        'document.querySelectorAll("#pause details[open]").forEach(d=>d.open=false); g.setPaused(false);'));
    }
    row.surfaces.push(await surface('map', 'g.toggleMap();', '#mapModal .modalBox', 'if (g.hud.mapOpen) g.toggleMap();'));
    row.surfaces.push(await surface('bag', 'g.toggleBag();', '#invModal .modalBox', 'if (g.hud.invOpen) g.toggleBag();'));
    row.surfaces.push(await surface('offer', 'const c=n=>({name:"Long offered accessory name "+n, desc:"A sentence of rules text that a player must read before choosing; it names a trigger, an effect and a duration in seconds.", tag:"Enhanced · Lv 1 → 2", col:"#8fe9ff", glyph:"◆"});'
      + 'g.raid.offerChoice("Choose one: three offered pieces", ["a","b","c"], ()=>{}, {a:c(1),b:c(2),c:c(3)});',
      '#choice .modalBox', 'if (g.raid.choice) { g.raid.choice = null; g.hud.closeModals?.(); }'));
    row.surfaces.push(await surface('stall', 'const {openStall,updateClerk}=await import("/src/sim/clerk.js"); const C=g.raid.clerk; if(C?.on&&!C.cur){const {clerkPool}=await import("/src/sim/clerk.js"), q=clerkPool(g.raid)[0]; g.raid.player.x=q.x; g.raid.player.z=q.z; g.raid.zone=1; g.raid.bannerAt=-Infinity; C.dueAt=g.raid.time; for(let i=0;i<600&&!C.cur;i++){C.nextTry=0; updateClerk(g.raid,1/60,g.input.sim);} if(!C.cur) throw Error("Clerk deferred: "+C.why);} const e=C?.cur; if(!e) throw Error("No Margin Clerk visit in this raid"); g.raid.player.x=e.x+1.2; g.raid.player.z=e.z; openStall(g.raid,e); g.hud.update(g.raid,g.scene,0,g.input);',
      '#stall', 'const {closeStall}=await import("/src/sim/clerk.js"); closeStall(g.raid);'));
    // Hub and its stations, then the title and a debrief. Each starts its own state.
    row.surfaces.push(await surface('hub-field', 'g.openHub();', '#hud'));
    try { row.hubField = await run(settle + 'const m=(await import("/tools/layout-probe.js")).measureField(); return {mode:m.mode, offscreen:m.offscreen, collisions:m.collisions, halves:halves()};'); } catch (e) { row.hubField = { error: String(e.message) }; }
    for (const id of ['barracks', 'armory', 'lab', 'quartermaster', 'elevator', 'liaison', 'dispatch']) {
      row.surfaces.push(await surface('station:' + id, 'if (g.state !== "hub") g.openHub(); const {showStation}=await import("/src/ui/hub.js"); showStation(g, ' + JSON.stringify(id) + ');', '#screen > *',
        'const {closeStation}=await import("/src/ui/hub.js"); closeStation(g);'));
    }
    row.surfaces.push(await surface('range-setup', 'g.configureRange();', '#rangeSetup', 'document.querySelector("#rangeSetup").close?.();'));
    row.surfaces.push(await surface('title', 'g.toTitle();', '#screen > *'));
    row.surfaces.push(await surface('debrief', 'g.startRaid(); g.raid.finish("extracted"); g.endRaid();', '#screen > *'));
    await run('g.startRaid(); g.raid.noLethal=true; return true;');
    out.rows.push(row);
  }

  // Section 3's previously unmeasured screens. Keep fixture state out of the historical rows.
  // These samples measure resting geometry after each finite panel entrance has finished.
  if (!mf9) for (const row of out.rows) {
    if (row.orientationGate) continue;
    await setView(row.w, row.h, row.scale);
    await run('const {newProfile}=await import("/src/sim/profile.js"); g.profile=newProfile(); g.openHub();');
    const extra = row.additionalSurfaces = [];
    const sample = async (name, open, selector, close) => {
      const rest = settle + `const root=document.querySelector(${JSON.stringify(selector)});
        if (root) await Promise.allSettled(root.getAnimations({subtree:true})
          .filter(a=>Number.isFinite(a.effect.getComputedTiming().endTime)).map(a=>a.finished));`;
      extra.push(await surface(name, open, selector, close, rest));
    };
    // Resolve a real offer at the counter and let the hub consume its station/deploy event.
    for (const id of ['liaison', 'dispatch', 'armory', 'lab', 'quartermaster', 'elevator', 'barracks']) {
      await sample('walk-up:' + id, `const {stations,gate}=g.hubWorld.hubData;
        const poi=${JSON.stringify(id)}==='elevator' ? gate : stations.find(p=>p.station===${JSON.stringify(id)});
        Object.assign(g.raid.player,{x:poi.x,z:poi.z});
        const offer=g.raid.findInteract(); if(offer?.poi!==poi) throw Error('Expected hub offer');
        g.raid.completeInteract(offer); g.tick(performance.now());`,
        `.stationBox[data-station="${id}"]`, id === 'barracks' ? '' : 'document.querySelector("[data-act=leave]").click();');
    }
    await sample('barracks-tree', 'if (document.querySelector(".stationBox[data-short-station]")) document.querySelector("[data-act=stationPane][data-id=tree]").click(); document.querySelector("[data-act=barracks]").click();', '#screen .barracks:has([data-act=back]):has([role=tab][aria-selected=true]):has([data-node])');
    await sample('bestiary', 'g.openBestiary();', '#rangeSetup[open]:has(.rangeLibrary)', 'document.querySelector("#rangeSetup").close();');
    await sample('cutscene-skip', `g.startPrologue({stage:'P-C1',replay:true}); g.tick(performance.now());
      g.cutscene.update(2.2);`, '#skipPlate');
    await sample('prologue-card', `g.startPrologue({stage:'P-T1',replay:true});`, '#lessonCard:has(.frameTitle)');
    await sample('end-card', 'g.completePrologue();', '#screen .endCard', 'g.endCard.press();');
    await sample('chapter-card', `const {chooseChapterMode}=await import('/src/sim/chapter-track.js');
      chooseChapterMode(g.profile,'mainline'); g.startRaid();`, '#lessonCard:has([data-field-task])');
    // Suspended ward order and one fitting, unselected piece exercise both recovery plates.
    await sample('ward-return', `g.state='debrief'; g.backdrop();
      g.profile.chapter={step:5,mode:'mainline',facts:{carrier:'arcade',dropWindow:{retry:15}}};
      const {showDebrief}=await import('/src/ui/hub.js'); showDebrief(g,{mode:'chapter',outcome:'extracted',
        tier:1,classId:g.profile.classId,value:100,cashGain:9,kept:2,assessed:30,collected:9});`, '#screen .wardReturn');
    await sample('lift-choice', `g.profile.pendingLift={drone:'courier',cargo:[{uid:'probe',kind:'loot',name:'Power Cell',value:45}]};
      g.liftSel=[]; g.liftAsk=null; g.openHub();`, '#screen [aria-labelledby=liftTitle]');
    await sample('lift-confirm', 'document.querySelector("[data-act=confirm]").click();', '#screen [aria-labelledby=liftTitle]:has(.liftAsk)');
  }
}
try { await probe(); }
catch (e) { out.errors.push(String(e.stack || e)); }
finally { try { socket?.close(); } catch {} await stop(); }
console.log(JSON.stringify(out, null, 1));
const invalidRows = treeOnly ? !out.barracksBoard : mf9
  ? out.rows.length !== 8 || out.failures?.length
  : (!bagOnly && !hudBag && out.rows.length !== VIEWPORTS.length * SCALES.length) ||
    out.rows.some(r => !r.orientationGate && (r.field.error || r.hubField.error || [...r.surfaces, ...r.additionalSurfaces].some(s => s.error || !s.visible)));
if (out.errors.length || !out.coarse || invalidRows) process.exitCode = 1;

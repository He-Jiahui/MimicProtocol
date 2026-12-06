// Fixed-camera captures of the real game in headless Chrome, for judging lighting changes.
//
//   node tools/shots.mjs <jobs.json> <out-dir> [--port 5191] [--size 1600x900]
//
// Starts tools/serve.mjs on a spare port and a headless Chrome with WebGPU (Metal through
// ANGLE on a Mac), then for each job loads ?raid&seed=N&god&debug&tp=x,z, freezes the raid
// clock at a fixed night level, hides every page element over the canvas, turns depth of
// field off, sets the camera and writes a PNG. Captures belong outside the repository.
//
// A job: { name, seed, tp: [x, z], nl, wait, settle,
//          view: 'top' | { shoulder: { yaw, pitch } } | { free: { ex, ey, ez, tx, ty, tz, fov, ext } },
//          opts: { rain, steady, ... } (scene options), preset: 'low' | 'medium' | 'high' | 'ultra',
//          walk: { step: [dx, dz], frames, settle } (one PNG per step, the operator moved each time),
//          eval: 'JS run in the page just before the capture; its value is printed', evalWait: ms,
//          stormBearing: degrees from heading; hold a nearby seeded first peak without advancing play,
//          perf: frames (after the capture, stop the page's own frame loop and time that many
//          frames back to back, each waited out on the GPU queue; prints p50/p90/p99 in ms) }
// holdOpen: true holds nl 1 immediately below curfew. Use nl 0.995 for long walks/perf.
// expectState checks both sides of the screenshot and all measured frames; raid jobs
// with this expectation require p99 luma > 40. A job with a skip reason is not run.
// Extra Chrome switches can be passed in CHROME_FLAGS, e.g. CHROME_FLAGS=--force-webgpu-compat.
// Yaw 0 looks north (-z), +pi/2 east; pitch below 0 looks up. A free camera's ext is the shadow
// square's half size in metres (the game uses 70 top-down and 95 over the shoulder).
import { PNG } from 'pngjs';
import { setup } from './shots-setup.mjs';
import { pngLuma } from './shots-luma.mjs';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2);
const flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const [jobsPath, outDir] = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
if (!jobsPath || !outDir) { console.error('usage: node tools/shots.mjs <jobs.json> <out-dir> [--port 5191] [--size 1600x900]'); process.exit(2); }
const port = Number(flag('--port', 5191)), debugPort = port + 1000, [W, H] = flag('--size', '1600x900').split('x').map(Number);
const jobs = JSON.parse(readFileSync(jobsPath, 'utf8'));
mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const server = spawn(process.execPath, [join(root, 'tools/serve.mjs'), String(port)], { stdio: 'ignore' });
const profile = mkdtempSync(join(tmpdir(), 'ds-shots-'));
const chrome = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--enable-unsafe-webgpu', '--enable-gpu',
  '--use-angle=metal', '--ignore-gpu-blocklist', '--hide-scrollbars', `--window-size=${W},${H}`, `--remote-debugging-port=${debugPort}`,
  ...(process.env.CHROME_FLAGS || '').split(/\s+/).filter(Boolean), 'about:blank'], { stdio: 'ignore' });

// Frame times on the fixed camera: the page's rAF loop is stopped (the page is reloaded for the
// next job) and each frame is driven through game.tick and waited out on the GPU queue, so the
// figure is the whole frame, CPU and GPU, without the display's vsync.
const timing = (frames) => `(async () => {
  const g = window.__game, dev = g.renderer.device, times = [];
  g.frame = () => {};
  await new Promise((r) => setTimeout(r, 200));
  const states = new Set([g.state]);
  for (let i = 0; i < ${frames} + 10; i++) {
    const t0 = performance.now();
    g.tick(t0);
    await dev.queue.onSubmittedWorkDone();
    if (i >= 10) times.push(performance.now() - t0);
    states.add(g.state);
  }
  times.sort((a, b) => a - b);
  const q = (p) => +times[Math.min(times.length - 1, Math.floor(p * times.length))].toFixed(2);
  return { p50: q(0.5), p90: q(0.9), p99: q(0.99), n: times.length, states: [...states] };
})()`;

let ok = true;
try {
  let target;
  for (let i = 0; i < 80 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find((t) => t.type === 'page'); } catch {} }
  if (!target) throw new Error('Chrome did not open a debugging target');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  let id = 0; const wait = new Map(), logs = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && wait.has(m.id)) { wait.get(m.id)(m.result || { error: m.error }); wait.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    else if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) logs.push(m.params.type + ' ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  });
  const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => {
    const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (reply.error || reply.exceptionDetails) throw new Error(reply.error?.message || reply.exceptionDetails.exception?.description || reply.exceptionDetails.text);
    return reply.result.value;
  };
  const snapshot = `(() => { const g = window.__game, r = g.raid; return { state: g.state, mode: r?.mode, nl: r?.nl, raidTime: r?.raidTime, ssr: g.renderer.opts.ssr, haze: g.renderer.opts.haze, rain: g.scene.opts.rain, preset: g.settings.preset }; })()`;
  const shot = async (job, name) => {
    const before = await run(snapshot);
    const s = await send('Page.captureScreenshot', { format: 'png' });
    const after = await run(snapshot);
    const bytes = Buffer.from(s.data, 'base64');
    writeFileSync(join(outDir, `${name}.png`), bytes);
    const { width, height, data } = PNG.sync.read(bytes);
    const luma = pngLuma(data);
    const valid = luma.p99 > (job.expectState === 'raid' ? 40 : 0) &&
      (!job.expectState || [before.state, after.state].every(state => state === job.expectState));
    console.log(JSON.stringify({ capture: name, width, height, before, after, luma, valid }));
    if (!valid) { console.error('Capture gate failed:', name); ok = false; }
  };
  await send('Runtime.enable'); await send('Page.enable');
  for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${port}/`); break; } catch { await sleep(250); } }
  for (const job of jobs) {
    if (job.skip) { console.log(JSON.stringify({ skipped: job.name, reason: job.skip })); continue; }
    logs.length = 0;
    const q = new URLSearchParams({ raid: '', seed: String(job.seed ?? 7), god: '', debug: '' });
    if (job.tp) q.set('tp', job.tp.join(','));
    for (const [k, v] of Object.entries(job.params || {})) q.set(k, v);
    await send('Page.navigate', { url: `http://localhost:${port}/?${q.toString().replace(/=(&|$)/g, '$1')}` });
    let ready = false;
    for (let i = 0; i < 160 && !ready; i++) { await sleep(250); ready = await run('!!(window.__game?.raid && window.__game.renderer?.texReady)'); }
    if (!ready) {
      const page = await run(`(document.querySelector('dialog[open]')?.innerText || document.body.innerText || '').slice(0, 300)`);
      console.log(job.name, 'NOT READY', logs.join(' | ').slice(0, 400), JSON.stringify(page)); ok = false; continue;
    }
    await sleep(job.wait ?? 1500);
    const info = await run(setup(job));
    await sleep(job.settle ?? 1500);
    const extra = job.eval ? await run(job.eval) : undefined;
    if (job.evalWait) await sleep(job.evalWait);
    if (job.stormBearing != null) await run(`(async () => {
      const g=__game, s=g.scene, raid=g.raid, r=g.renderer;
      g.frame=()=>{};
      const {storm,thunderDelay,weatherShare}=await import('/src/render/weather.js');
      const w=weatherShare(s.look,s.night);
      for(let t=${Number(job.stormAfter ?? 20)};t<1800;t++) {
        const e=storm(t,raid.seed,s.look,w,false,false);
        if(e.thunderAt===null || Math.abs(e.bearing*180/Math.PI - ${Number(job.stormBearing)})>3) continue;
        const peak=e.thunderAt-thunderDelay(e.dist)+.05;
        r.render(s.build(raid,g.input.build(s,raid,0),0,r.canvas.clientWidth/r.canvas.clientHeight,peak));
        if (!s.opts.steady && s.frame.storm.env<.999) throw Error('Missed storm peak');
        return;
      }
      throw Error('No eligible strike');
    })()`);
    if (job.walk) {
      const { step, frames, settle } = job.walk;
      for (let f = 0; f < frames; f++) {
        await shot(job, `${job.name}-${String(f).padStart(2, '0')}`);
        await run(`(() => { const p = __game.raid.player; p.x += ${step[0]}; p.z += ${step[1]}; })()`);
        await sleep(settle ?? 600);
      }
    } else await shot(job, job.name);
    const perf = job.perf ? await run(timing(job.perf)) : undefined;
    if (perf && job.expectState && perf.states.some(state => state !== job.expectState)) {
      console.error('Timing state changed:', job.name, perf.states); ok = false;
    }
    console.log(JSON.stringify({ job: job.name, setup: info, extra, perf, messages: logs.slice(0, 4) }));
  }
  ws.close();
} finally {
  chrome.kill(); server.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
process.exit(ok ? 0 : 1);

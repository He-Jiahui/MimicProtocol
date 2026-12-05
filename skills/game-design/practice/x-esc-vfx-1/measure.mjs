// X-ESC-VFX-1 probes: one operator action, from press to rest.
// Usage, from a checkout:  node skills/game-design/practice/x-esc-vfx-1/measure.mjs [checkout path] [section]
// Sections: press, skills, hold, whiff, buffer, react. Default: all.
// Read-only: simulation and score code are imported, never changed. No browser, no GPU, no audio device, no person.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const root = resolve(process.argv[2] || '.'), only = process.argv[3];
const load = (p) => import(pathToFileURL(resolve(root, p)).href);
const { generateWorld } = await load('src/sim/world.js');
const { Raid, stepRaid } = await load('src/sim/raid.js');
const { LiveScores } = await load('src/ui/live-scores.js');
const { HitStop } = await load('src/ui/hitstop.js');

const HZ = 60, DT = 1 / HZ, out = {}, n2 = (x) => x == null ? null : +x.toFixed(2);
const ms = (f) => f == null ? null : Math.round(f * 1000 / HZ);
const CLASSES = { blade: 2.2, seamwright: 2.6, rifleman: 6, surveyor: 6, summoner: 6, toxic: 6 };
const lens = (c) => !c ? 0 : Math.abs(c.shake || 0) / 7 + ['radial', 'color', 'distortion', 'vignette', 'blur'].reduce((s, k) => s + Math.abs(c[k] || 0), 0);

// The yard of x-esc-skills-2. Target 'dummy' never moves or dies.
function yard(classId, kind = 'dummy', off = 0) {
  const w = generateWorld(7, { annex: true }); w.fillRect(41, 61, 159, 139, 0);
  const r = new Raid({ world: w, seed: 19, mode: 'sandbox', classId }), p = r.player, d = CLASSES[classId];
  Object.assign(p, { x: 100, z: 100, crit: 0, face: 0 }); w.place(p); r.noLethal = true;
  const e = r.spawnEnemy(kind, 100 + d, 100 + off, { state: 'hunt' });
  if (kind === 'dummy') e.hp = e.maxHp = 1e6;
  const live = new LiveScores(); live.bind(r); r.events.length = 0;
  const input = { mx: 0, mz: 0, aimX: 100 + d, aimZ: 100, aimY: 1.3, aimPick: off ? 0 : e.id };
  return { r, p, e, live, input };
}
// One display frame, in the order main.js uses: native hold, simulation, events, score transport.
function frame(g, press, log, f) {
  const { r, live, input } = g; g.stop ||= new HitStop(); g.acc = (g.acc || 0) + g.stop.advance(DT);
  g.p.hp = g.p.maxHp;
  while (g.acc >= DT - 1e-9) { stepRaid(r, DT, { ...input, ...press }); g.acc -= DT; }
  const ev = r.events.splice(0); g.stop.fromEvents(ev);
  for (const e of ev) if (['dmg', 'hit', 'hitmark', 'sfx', 'muzzle', 'slash'].includes(e.t)) {
    // This sheet measures attack voices. A refused Summoner launch now has a UI tick
    // but still has no cast, damage or attack voice. P13 measures those slot ticks separately.
    if (e.t === 'sfx' && (e.name === 'skillDenied' || e.name === 'skillReady')) continue;
    const claimed = e.t === 'sfx' && live.claimed.has(e);
    log.push({ f, t: e.t === 'sfx' ? 'sfx:' + e.name + (claimed ? ' (handed to score)' : '') : e.t });
  }
  const a = live.transport.advance(DT, (cue, at) => { if (at.nativeCue !== cue) log.push({ f, t: 'score cue:' + cue }); }, true);
  return { ...a, load: lens(live.transport.focus?.state.channels), held: live.transport.held };
}
const run = (name, fn) => { if (!only || only === name) out[name] = fn(); };
const first = (log, test) => { const x = log.find((l) => test(l.t)); return x ? x.f : null; };

// One press (one frame of input) on an exposed target. Times in ms after the press frame.
run('press', () => Object.keys(CLASSES).map((classId) => {
  const g = yard(classId), log = [], frames = []; for (let i = 0; i < 30; i++) frame(g, {}, [], -1);
  for (let f = 0; f < 60; f++) frames.push(frame(g, { m1: f === 0 }, log, f));
  const shown = frames.findIndex((x) => x.held);
  return { classId, damageMs: ms(first(log, (t) => t === 'dmg')), hitMarkMs: ms(first(log, (t) => t === 'hitmark')),
    contactTickMs: ms(first(log, (t) => t.startsWith('sfx:contact'))), attackVoiceAskedMs: ms(first(log, (t) => /^sfx:(?!contact)/.test(t))),
    attackVoiceHeardMs: ms(first(log, (t) => t.startsWith('score cue') || /^sfx:(?!contact)[^(]*$/.test(t))),
    firstHeldFrameMs: shown < 0 ? null : ms(shown), clockLostMs: Math.round(frames.reduce((s, x) => s + (1 - x.dt / DT), 0) * 1000 / HZ),
    repeatedPictures: frames.filter((x) => x.repeat).length, lensPeak: n2(Math.max(...frames.map((x) => x.load))), lensFramesAbove005: frames.filter((x) => x.load > 0.05).length };
}));

// M2 and R with the resource filled. 'asked' is the simulation's voice, 'heard' the score's cue.
run('skills', () => Object.keys(CLASSES).flatMap((classId) => [['m2', { m2: true }], ['r', { ult: true }]].map(([slot, key]) => {
  const g = yard(classId), log = [], frames = []; for (let i = 0; i < 90; i++) frame(g, { m1: i < 60 }, [], -1);
  Object.assign(g.p, { momentum: 100, cells: 6, comboPoints: 5 }); g.p.cd.m2 = g.p.cd.r = 0; for (let i = 0; i < 30; i++) frame(g, {}, [], -1);
  for (let f = 0; f < 60; f++) frames.push(frame(g, f === 0 ? key : {}, log, f));
  return { classId, slot, acted: log.length > 0, damageMs: ms(first(log, (t) => t === 'dmg')), voiceAskedMs: ms(first(log, (t) => /^sfx:(?!contact)/.test(t))), scoreCueMs: ms(first(log, (t) => t.startsWith('score cue'))),
    clockLostMs: Math.round(frames.reduce((s, x) => s + (1 - x.dt / DT), 0) * 1000 / HZ), lensPeak: n2(Math.max(...frames.map((x) => x.load))) };
})));

// M1 held for 10 s on a target that never dies.
run('hold', () => Object.keys(CLASSES).map((classId) => {
  const g = yard(classId), log = [], frames = [];
  for (let f = 0; f < 600; f++) frames.push(frame(g, { m1: true }, log, f));
  const per = (n) => n2(n / 10), sum = (fn) => frames.reduce((s, x) => s + fn(x), 0);
  let worst = 0, w = 0; frames.forEach((x, i) => { w += (1 - x.dt / DT) - (i >= HZ ? 1 - frames[i - HZ].dt / DT : 0); worst = Math.max(worst, w); });
  return { classId, hitsPerS: per(log.filter((l) => l.t === 'dmg').length), attackVoicesPerS: per(log.filter((l) => l.t.startsWith('score cue') || /^sfx:(?!contact)[^(]*$/.test(l.t)).length),
    clockLostMsPerS: Math.round(sum((x) => 1 - x.dt / DT) * 100 / HZ), worstClockLostMsIn1s: Math.round(worst * 1000 / HZ), repeatedPicturesPerS: per(sum((x) => x.repeat ? 1 : 0)),
    lensPeak: n2(Math.max(...frames.map((x) => x.load))), lensOnPctOfTime: Math.round(sum((x) => x.load > 0.05 ? 1 : 0) / 6) };
}));

// Same press with the target 6 m aside: which channels can tell a hit from a miss?
run('whiff', () => Object.keys(CLASSES).map((classId) => {
  const go = (off) => { const g = yard(classId, 'dummy', off), log = [], fr = []; for (let f = 0; f < 60; f++) fr.push(frame(g, { m1: f === 0 }, log, f));
    return { events: [...new Set(log.map((l) => l.t))], clockLostMs: Math.round(fr.reduce((s, x) => s + (1 - x.dt / DT), 0) * 1000 / HZ), lensPeak: n2(Math.max(...fr.map((x) => x.load))) }; };
  const hit = go(0), miss = go(9);
  return { classId, sameLens: hit.lensPeak === miss.lensPeak, sameHold: hit.clockLostMs === miss.clockLostMs, onlyOnHit: hit.events.filter((t) => !miss.events.includes(t)) };
}));

// A one-frame tap while M1 is still cooling. Does it ever act?
run('buffer', () => Object.keys(CLASSES).map((classId) => {
  const row = { classId, slot: 'm1', actedWhenTappedEarlyBy: {} };
  for (const early of [1, 3, 6, 9]) {
    const g = yard(classId), log = []; frame(g, { m1: true }, log, 0);
    let f = 1; while (g.p.cd.m1 > early * DT + 1e-6 && f < 90) frame(g, {}, log, f++);
    const before = g.p.cd.m1; frame(g, { m1: true }, log, f++); let acted = g.p.cd.m1 > before;
    for (let i = 0; i < 20; i++) { const b = g.p.cd.m1; frame(g, {}, log, f++); if (g.p.cd.m1 > b) acted = true; }
    row.actedWhenTappedEarlyBy[ms(early) + 'ms'] = acted;
  }
  return row;
}));

// One M1 cast on a live body: how far does the body itself answer?
run('react', () => Object.keys(CLASSES).flatMap((classId) => ['walker', 'mite', 'brute'].map((kind) => {
  const move = (press) => { const g = yard(classId, kind); g.e.speed = Math.min(g.e.speed, 1e-3); g.e.atkCd = 99; const x0 = g.e.x, z0 = g.e.z, log = []; let flash = 0, stun = 0, far = 0, flashFrames = 0, hp = g.e.hp;
    for (let f = 0; f < 45; f++) { frame(g, { m1: press && f === 0 }, log, f); flash = Math.max(flash, g.e.hitFlash || 0); if (g.e.hitFlash > 0) flashFrames++; stun = Math.max(stun, g.e.stunT || 0); far = Math.max(far, Math.hypot(g.e.x - x0, g.e.z - z0)); }
    return { far, flash, flashFrames, stun, hurtPct: Math.round(100 * (hp - g.e.hp) / hp), dead: g.e.dead }; };
  const a = move(true), b = move(false);
  return { classId, kind, damagePctOfHp: a.hurtPct, pushedM: n2(a.far - b.far), flashMs: a.dead ? null : ms(a.flashFrames), flinchRad: n2(Math.min(0.3, a.flash * 5 * 0.25)), stunMs: Math.round(a.stun * 1000), killed: a.dead };
})));
console.log(JSON.stringify(out, null, 1));

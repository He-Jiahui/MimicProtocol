// X-ESC-SKILLS-2 probes: presentation ladder and enemy routine feel.
// Usage, from a checkout with dependencies installed:
//   node skills/game-design/practice/x-esc-skills-2/measure.mjs [checkout path] [section]
// Sections: ladder, lens, holds, tells, crowd, sight, contact, faults, refuse. Default: all.
// Read-only: simulation and score code are imported, never changed. No browser, no audio, no person.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const root = resolve(process.argv[2] || '.'), only = process.argv[3];
const load = (p) => import(pathToFileURL(resolve(root, p)).href);
const { generateWorld } = await load('src/sim/world.js');
const { Raid, stepRaid } = await load('src/sim/raid.js');
const { scores, pickupFrames } = await load('src/vfx/library.js');
const { sample } = await load('src/vfx/score.js');
const { Transport } = await load('src/vfx/transport.js');

const HZ = 60, DT = 1 / HZ, idle = { mx: 0, mz: 0, aimX: 100, aimZ: 90 }, out = {};
const n2 = (x) => x === null || x === undefined ? null : +x.toFixed(2);
const mean = (a) => a.length ? n2(a.reduce((s, x) => s + x, 0) / a.length) : null;
const run = (name, fn) => { if (!only || only === name) out[name] = fn(); };
function raid({ seed = 19, walls = [], ...o } = {}) {
  const w = generateWorld(7, { annex: true });
  w.fillRect(41, 61, 159, 139, 0);
  for (const b of walls) w.fillRect(...b, 1);
  const r = new Raid({ world: w, seed, mode: 'sandbox', ...o });
  Object.assign(r.player, { x: 100, z: 100, crit: 0 }); w.place(r.player); r.noLethal = true;
  return r;
}
const step = (r, input = idle) => { r.player.hp = r.player.maxHp; stepRaid(r, DT, input); return r.events.splice(0); };
const ring = (r, kind, n, d = 12) => Array.from({ length: n }, (_, i) => r.spawnEnemy(kind, 100 + d * Math.cos(i * 6.283 / n), 100 + d * Math.sin(i * 6.283 / n), { state: 'hunt' }));

// Lens load = shake/7 + radial + color + distortion + vignette + blur, sampled every quarter frame.
// [peak, area in load-milliseconds, frames from release to the last sample above 0.01]
run('ladder', () => Object.fromEntries(Object.values(scores).map((s) => {
  let peak = 0, area = 0, rest = 0;
  for (let f = 0; f < s.end; f += 0.25) {
    const c = sample(s, f).channels;
    let L = Math.abs(c.shake || 0) / 7;
    for (const k of ['radial', 'color', 'distortion', 'vignette', 'blur']) L += Math.abs(c[k] || 0);
    peak = Math.max(peak, L); area += L * 0.25 / 60 * 1000; if (L > 0.01) rest = f;
  }
  return [s.id, peak ? [n2(peak), Math.round(area), n2(rest - s.phases.Impact[1])] : [0, 0, 0]];
})));

// A routine cast starts 12 frames into an important one. How many frames does it own the lens?
run('lens', () => {
  const pairs = [['shearwake', 'walker.slash'], ['matron.transition', 'walker.slash'], ['datumStake', 'walker.slash'], ['barrage', 'elite.trail'], ['barrage', 'mite.pounce'], ['matron.transition', 'burstRifle']];
  const rows = pairs.map(([big, small]) => {
    const t = new Transport(); let stolen = 0;
    t.start(scores[big], { x: 0, z: 0 }, pickupFrames(scores[big]), 0);
    for (let i = 0; i < 60; i++) {
      if (i === 12) t.start(scores[small], { x: 0, z: 0 }, pickupFrames(scores[small]), 0);
      t.advance(DT, () => {}, true);
      if (i >= 12 && t.focus?.score.id === small) stolen++;
    }
    return { big, small, framesOwnedBySmall: stolen };
  });
  const t = new Transport(), cues = [];
  t.start(scores.shearwake, { x: 0, z: 0, me: true }, pickupFrames(scores.shearwake), 0);
  for (let i = 0; i < 32; i++) t.start(scores['walker.slash'], { x: 0, z: 0 }, pickupFrames(scores['walker.slash']), 0);
  const alive = t.casts.some((c) => c.score.id === 'shearwake');
  for (let i = 0; i < 60; i++) t.advance(DT, (c, a) => { if (a.me) cues.push(c); }, true);
  return { rows, overflow: { ultimateAliveAfter32Walkers: alive, itsCuesPlayed: cues.length } };
});

// Enemy pressure alone; the operator never acts. 'Clock lost' is world-presentation time that score holds
// removed. 'Repeated picture' counts only frames that resubmit the previous picture, without the entry frame.
run('holds', () => [[3, 'walker'], [8, 'walker'], [8, 'mite'], [8, 'skitter'], [6, 'brute'], [1, 'titan']].map(([n, kind]) => {
  const r = raid(); ring(r, kind, n);
  const t = new Transport(), held = [], same = []; let releases = 0;
  r.onPresentation = (id, actor, at = actor) => { const s = scores[id]; if (s && at) { releases++; t.start(s, { actor, x: at.x, z: at.z }, pickupFrames(s), actor?.windupMax > 0 ? s.wind - 1 : 0); } };
  for (let i = 0; i < 60 * HZ; i++) { step(r); const a = t.advance(DT, () => {}, true); held.push(1 - a.dt / DT); same.push(a.repeat ? 1 : 0); }
  const window = (a) => { let w = 0, s = 0; for (let i = 0; i < a.length; i++) { s += a[i] - (a[i - HZ] || 0); w = Math.max(w, s); } return Math.round(w * 1000 / HZ); };
  return { group: n + ' ' + kind, releases, meanClockLostMsPerS: Math.round(held.reduce((a, b) => a + b, 0) / 60 * 1000 / HZ), worstClockLostMsIn1s: window(held), worstRepeatedPictureMsIn1s: window(same) };
}));

const KINDS = ['walker', 'mite', 'spitter', 'skitter', 'brute', 'mote', 'lobber', 'titan', 'hollow', 'shrike', 'coilwick', 'slabback', 'buffer', 'rimepump', 'bellows', 'spindle'];
// One body, open yard, stationary operator, 60 s.
run('tells', () => KINDS.map((kind) => {
  const r = raid(), e = r.spawnEnemy(kind, 112, 100, { state: 'hunt' }), tells = [], recs = []; let rec = null;
  for (let i = 0; i < 60 * HZ && !e.dead; i++) {
    const was = e.windupT > 0, areas = new Set(r.areas); e.hp = Math.max(e.hp, e.maxHp * 0.9);
    const ev = step(r), now = e.windupT > 0;
    if (!was && now) tells.push({ t: r.time, s: e.windupMax, call: ev.filter((x) => x.t === 'sfx' && x.x !== undefined).map((x) => x.name), shape: r.areas.filter((a) => !areas.has(a) && a.owner === 'enemy').map((a) => a.lane ? 'lane' : a.half ? 'cone or line' : 'disc') });
    const resting = !e.dead && (e.mode === 'recover' || e.mode === 'grounded');
    if (resting && rec === null) rec = r.time; if (!resting && rec !== null) { recs.push(r.time - rec); rec = null; }
  }
  return { kind, tells: tells.length, firstTellS: n2(tells[0]?.s), calls: [...new Set(tells.flatMap((x) => x.call))].join('+') || 'none', shapes: [...new Set(tells.flatMap((x) => x.shape))].join('+') || 'none', meanGapS: mean(tells.slice(1).map((x, i) => x.t - tells[i].t)), meanRecoverS: mean(recs) };
}));

run('crowd', () => [[8, 'walker'], [8, 'mite'], [8, 'skitter'], [6, 'spitter'], [6, 'brute']].map(([n, kind]) => {
  const r = raid(), es = ring(r, kind, n); let most = 0, starts = [];
  for (let i = 0; i < 60 * HZ; i++) {
    const was = es.map((e) => e.windupT > 0); step(r);
    most = Math.max(most, es.filter((e) => e.windupT > 0).length);
    es.forEach((e, j) => { if (!was[j] && e.windupT > 0) starts.push(r.time); });
  }
  return { group: n + ' ' + kind, mostWindupsAtOnce: most, startsPerMinute: starts.length, startsWithin200msOfPrevious: starts.slice(1).filter((t, i) => t - starts[i] < 0.2).length };
}));

// A wall blocks sight; the hunter walks round it. Seconds from first line of sight to first wind-up, 20 seeds.
run('sight', () => ['walker', 'mite', 'spitter', 'skitter', 'mote', 'lobber', 'brute', 'rimepump', 'coilwick', 'slabback'].map((kind) => {
  const gaps = []; let blind = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const r = raid({ seed, walls: [[108, 90, 110, 110]] }), e = r.spawnEnemy(kind, 124, 100 + (seed % 5 - 2) * 2, { state: 'hunt' }); let seen = null;
    for (let i = 0; i < 25 * HZ; i++) {
      step(r); if (seen === null && e.los) seen = r.time;
      if (e.windupT > 0) { if (seen === null) blind++; else gaps.push(r.time - seen); break; }
    }
  }
  gaps.sort((a, b) => a - b);
  return { kind, committedBeforeSight: blind, medianS: n2(gaps[gaps.length >> 1]), under250ms: gaps.filter((g) => g < 0.25).length };
}));

run('contact', () => {
  const res = {};
  res.brokenSight = {};
  for (const kind of ['walker', 'skitter', 'mote']) { const r = raid({ walls: [[80, 70, 82, 130]] }), e = r.spawnEnemy(kind, 106, 100, { state: 'hunt' });
    for (let i = 0; i < HZ; i++) step(r);
    r.player.x = 60; r.world.place(r.player); let blind = 0; const modes = new Set(), cues = new Set();
    for (let i = 0; i < 25 * HZ; i++) { for (const x of step(r, { ...idle, aimX: 60 })) if (x.t === 'sfx' || x.t === 'toast') cues.add(x.name || x.text); modes.add(e.state + '/' + e.mode); if (!e.los) blind++; else if (blind) break; }
    res.brokenSight[kind] = { blindS: n2(blind / HZ), modes: [...modes], cues: [...cues], foundAgain: !!e.los }; }
  { const r = raid(); r.player.x = 50; r.world.place(r.player); const e = r.spawnEnemy('walker', 125, 100, { state: 'hunt' }); r.events.length = 0; let t = 0, ev = 0;
    while (!e.dead && t < 10) { ev += step(r).length; t += DT; }
    res.leftBehind = { removedAfterS: n2(t), events: ev }; }
  { const r = raid({ seed: 4 }), e = r.spawnEnemy('walker', 103, 100, { state: 'disguised' }); Object.assign(e, { habit: 'stroll', waitT: 1e9 }); r.events.length = 0; let sus = null, full = null, ev = 0;
    for (let i = 0; i < 60 * HZ; i++) { ev += step(r).length; if (sus === null && e.state === 'suspicious') sus = r.time; if (full === null && e.aware >= 1) full = r.time; }
    res.disguised = { suspiciousAtS: n2(sus), fullAwarenessAtS: n2(full), stateAfter60s: e.state, events: ev }; }
  return res;
});

run('faults', () => {
  const res = {};
  { const r = raid(), e = r.spawnEnemy('spitter', 112, 100, { state: 'hunt' }); let shots = 0, fired = false, path = 0, x = e.x, z = e.z; const modes = {};
    for (let i = 0; i < 20 * HZ; i++) { const was = e.windupT > 0; step(r); if (was && !(e.windupT > 0)) { shots++; fired = true; } modes[e.mode] = (modes[e.mode] || 0) + 1; if (fired) path += Math.hypot(e.x - x, e.z - z); x = e.x; z = e.z; }
    res.bloatRelocation = { shots, framesByMode: modes, metresMovedAfterFirstShot: n2(path) }; }
  { const r = raid(), e = r.spawnEnemy('brute', 103, 100, { state: 'hunt' }); for (let i = 0; i < 900 && !(e.windupT > 0); i++) step(r);
    const t0 = r.time; e.stunT = 1.2; let gone = null, blow = null;
    for (let i = 0; i < 400 && blow === null; i++) { const ev = step(r); if (gone === null && !r.areas.some((a) => a.kind === 'tele' && a.src === e && a.t < a.life)) gone = r.time - t0; if (ev.some((x) => x.t === 'hurt')) blow = r.time - t0; }
    res.stunnedBruteSlam = { stunS: 1.2, warningShapeGoneAtS: n2(gone), blowLandsAtS: n2(blow) }; }
  res.interruptEvents = Object.fromEntries(['walker', 'spitter', 'skitter', 'slabback', 'brute'].map((kind) => {
    const r = raid(), e = r.spawnEnemy(kind, 102 + (kind === 'spitter' ? 8 : kind === 'skitter' ? 4 : 0), 100, { state: 'hunt' }); for (let i = 0; i < 900 && !(e.windupT > 0); i++) step(r);
    const before = e.windupT; r.damageEnemy(e, e.maxHp * 0.4, { aimed: true });
    return [kind, { cancelled: before > 0 && !(e.windupT > 0), events: r.events.map((x) => x.name ? x.t + ':' + x.name : x.t) }];
  }));
  return res;
});

// Press a skill that is still cooling, then each class's M2 with its resource empty.
run('refuse', () => {
  const res = {};
  for (const classId of ['rifleman', 'blade', 'seamwright', 'surveyor', 'summoner', 'toxic']) {
    const r = raid({ classId }), p = r.player; Object.assign(p.cd, { m1: 5, m2: 5, s: 5, r: 5 }); p.charges = 0; p.momentum = 0; p.reserve = 0; p.cells = 0; step(r); step(r);
    const cooling = step(r, { ...idle, m2: true, dodge: true, ult: true }).map((x) => x.t);
    step(r); p.cd.m2 = 0; const empty = step(r, { ...idle, m2: true }).filter((x) => x.t !== 'area').map((x) => x.name ? x.t + ':' + x.name : x.t);
    res[classId] = { coolingPressEvents: cooling, m2PressWithEmptyResource: empty };
  }
  return res;
});

console.log(JSON.stringify(out, null, 1));

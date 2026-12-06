// The prologue's sound (t390u PR-F6; ALLOC "PR-F6 · Prologue sound" success criteria; DESIGN 7.5
// Sound column and paragraph, 2.4 P-C1, 2.5 P-T1 d, 7.7). A recorded headless run of the whole
// prologue, on the real script and the real cutscene runner with PR-F5's shots, plays each cue at
// its beat: the H5 events the script emits once, P-C1's authored times, the ending's banner cue and
// the static before the Mayday. P-C1 ends in 0.8 s of silence; the static plays for its 2.0 s
// before the first line. A district, the hub and the Annex get no cue, no bed and no silence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { generateWorld } from '../src/sim/world.js';
import { PROLOGUE_SEED } from '../src/sim/prologue-world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { prologueRaidOptions } from '../src/sim/prologue-mode.js';
import { makePrologue, lineHold, LINES, PROLOGUE_BEATS, WAYPOINT_REACH, REVIVE_TIME, LZ_WAIT, BANNER_AT } from '../src/sim/prologue.js';
import { Scene } from '../src/render/scene.js';
import { Cutscene } from '../src/render/cutscene.js';
import { PROLOGUE_SHOTS, C1 } from '../src/render/prologue-shots.js';
import { ambientLevel } from '../src/ui/ambient-level.js';
import { AudioSys, BEDS as BED_SPECS } from '../src/ui/audio.js';
import { SAMPLED_CUES } from '../src/ui/sound-assets.js';
import {
  PrologueSound, H5_CUES, SHOT_CUES, SILENCE, IMPACT_LEAD, STATIC_LINE, MIST_MIN, BEDS, isPrologueRaid,
} from '../src/ui/prologue-sound.js';

const sheet = generateWorld(PROLOGUE_SEED, { prologue: true }), D = sheet.prologueData;
const DT = 1 / 60;
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const near = (a, b, tol, why) => assert.ok(Math.abs(a - b) <= tol, why + ': ' + a + ' vs ' + b);

// A scene without a GPU (as test/prologue-shots.test.js builds it).
function fakeScene(raid) {
  const s = Object.create(Scene.prototype);
  Object.assign(s, {
    cam: { mode: 'top', blend: 0, yaw: 0, pitch: 0.18, dist: 36, free: null, ex: 0, ey: 30, ez: 0, tx: 0, ty: 0, tz: 0, fov: 0.63,
      view: new Float32Array(16), proj: new Float32Array(16), vp: new Float32Array(16), right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1], tanX: 1, tanY: 1, shake: 0 },
    px: raid.player.x, pz: raid.player.z, py: 0, eyeCut: false, opts: { shake: 1 }, world: raid.world,
  });
  return s;
}

// What the director asks of the audio, with the raid's time: the recording of a run.
function recorder(clock) {
  const calls = [];
  return {
    calls,
    play(name, dist = 0, pan = null, len = null) { calls.push({ fn: 'play', name, dist, pan, len, time: clock() }); },
    bed(name, level, pan = 0) { calls.push({ fn: 'bed', name, level, pan, time: clock() }); },
    hush(on) { calls.push({ fn: 'hush', on, time: clock() }); },
  };
}

// The prologue as main.js runs one frame: the raid steps; its events go to the sfx path and the cue
// table; the camera moves (a cue it fires lands in the next frame's events); then the beds.
function drive({ stage = 0 } = {}) {
  let cs = null, frame = 0;
  const script = makePrologue({ stage, checkpoint() {}, play: (r, shot) => cs.play(r, shot), shots: PROLOGUE_SHOTS });
  const r = new Raid(prologueRaidOptions({ world: sheet, script }));
  const sc = fakeScene(r);
  cs = new Cutscene(sc);
  const audio = recorder(() => r.time), ps = new PrologueSound(audio);
  const p = r.player, rec = [], frames = [];
  const sfx = [];
  const handle = () => {
    for (const e of r.events) { rec.push({ f: frame, time: r.time, beat: script.beat, ...e }); if (e.t === 'sfx') sfx.push({ name: e.name, time: r.time }); }
    ps.events(r, r.events);
    r.events.length = 0;
  };
  handle();
  const input = (o = {}) => ({ mx: 0, mz: 0, aimX: p.x, aimZ: p.z - 5, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false, ...o });
  const step = (o, skip = false) => {
    frame++;
    stepRaid(r, DT, input(o));
    sc.px = p.x; sc.pz = p.z; sc.py = r.world.floorAt(p.x, p.z);
    handle();
    cs.update(DT, { skip });
    if (!sc.cam.free) sc.updateCamera(r, input(o), DT, 16 / 9);
    ps.frame(r, cs, sc);
    frames.push({ f: frame, time: r.time, beat: script.beat, shot: cs.active ? cs.shot.id : null, st: cs.active ? cs.t : null, state: cs.state, hushed: ps.hushed, levels: { ...ps.levels } });
  };
  const run = (sec, o) => { for (let i = 0, n = Math.round(sec / DT); i < n; i++) step(o); };
  const until = (pred, sec, why, o, skip) => {
    for (let i = 0, n = Math.round(sec / DT); i < n; i++) { if (pred()) return; step(o, skip); }
    assert.ok(pred(), why + ' (beat ' + script.beat + ')');
  };
  const tp = (x, z) => { p.x = x; p.z = z; };
  const plays = (name) => audio.calls.filter((c) => c.fn === 'play' && c.name === name);
  return { r, s: script, p, cs, sc, ps, audio, rec, frames, sfx, step, run, until, tp, plays, get frame() { return frame; } };
}

// The whole prologue, beat by beat (the same moves as test/prologue-script.test.js's full run).
function fullRun() {
  const d = drive();
  const { r, s, cs, until, run, tp } = d;
  d.step();
  until(() => cs.state === 'held', 14, 'P-C1 ends');
  d.step();
  until(() => !cs.active, 32, 'P-C2 hands control back');
  for (let i = 0; i < 3; i++) { tp(D.waypoints[i].x + WAYPOINT_REACH - 0.05, D.waypoints[i].z); d.step(); run(0.5); }
  tp(D.tree.x, D.tree.gap.z0 - 0.5); d.step();
  tp(D.box.x, D.box.z + 1); d.step({ interact: true }); d.step();
  until(() => s.beat === 'P-T2', 40, 'first contact');
  tp(D.signal.x - 3, D.signal.z); run(0.2); d.step({ scan: true });
  until(() => s.beat === 'P-T3', 30, 'P-T3');
  d.step({ quick1: true });
  until(() => s.beat === 'P-S1', 12, 'the boulder');
  until(() => s.beat === 'P-T4', 9, 'the pack arrives');
  for (const e of s.pack) { e.hp = e.hpFloor; d.step(); }
  until(() => s.beat === 'P-T5', 10, 'P-T5');
  for (const e of s.pack) r.killEnemy(e);
  d.step();
  until(() => s.beat === 'P-C3', 20, 'P-C3');
  until(() => s.beat === 'P-T6', 9, 'P-T6');
  // Stand by teammate 1 for a few of its beacon's pulses before reviving anyone.
  tp(D.mates[0].x + 1, D.mates[0].z); run(4.5);
  for (const i of [1, 0, 2]) { tp(D.mates[i].x + 1, D.mates[i].z); d.step({ interact: true }); run(REVIVE_TIME + 0.1); }
  until(() => s.beat === 'P-T7', 3, 'P-T7');
  const h = r.prologueHorde;
  for (let i = 0; i < 4; i++) { r.killEnemy(h.a[i]); d.step(); }
  for (const e of [...h.a, ...h.b]) if (!e.killed) { r.killEnemy(e); d.step(); }
  for (const k of h.drops) { tp(k.x, k.z); run(0.4); if (r.pickups.includes(k)) { d.step({ interact: true }); run(0.5); } }
  until(() => s.beat === 'P-T8', 25, 'P-T8');
  run(8);   // the helicopter comes in from the north
  tp(D.lz.x + 3, D.lz.z); d.step({ interact: true });
  run(LZ_WAIT + 0.3);
  assert.equal(s.beat, 'P-END');
  until(() => s.ended, 10, 'the ending shot ends');
  return d;
}

let RUN = null;
const recorded = () => (RUN ||= fullRun());
// The frame an H5 event arrived on, and what the director recorded on it.
const h5 = (d, what) => d.rec.filter((e) => e.t === 'prologue' && e.what === what);
const logAt = (d, what) => d.ps.log.filter((l) => l.what === what);

test('the cue table names every H5 event and only cues the audio has (7.5); nothing is voiced', () => {
  assert.deepEqual(Object.keys(H5_CUES).sort(), ['board', 'boulder', 'gate', 'heloArrive', 'liftOff', 'lzLit', 'mateUp', 'signalLit', 'signalPlaced', 'wreck'].sort());
  // Reused as they are: scan, heal, pickup, blast, extract, banner.
  for (const reused of ['scan', 'heal', 'pickup', 'blast', 'extract', 'banner']) assert.ok(SAMPLED_CUES[reused], reused + ' is an existing recorded cue');
  // New: rain bed, engines, break-up and impact, fires, static and carrier, mist, beacon chirp, rotors and downwash.
  assert.deepEqual(BEDS, ['rainbed', 'engines', 'fires', 'rotors', 'downwash']);
  for (const b of BEDS) assert.ok(BED_SPECS[b], b + ' is a bed of ui/audio.js');
  const audioSrc = read('../src/ui/audio.js');
  for (const cue of ['breakup', 'impact', 'static', 'mist', 'chirp']) assert.match(audioSrc, new RegExp("case '" + cue + "':"), cue + ' is a cue of ui/audio.js');
  // No voice: no speech, no new recorded file.
  assert.doesNotMatch(audioSrc + read('../src/ui/prologue-sound.js'), /speechSynthesis|SpeechSynthesis/);
  assert.equal(SHOT_CUES['P-C1'].length, 4);
});

test('a recorded run plays every H5 cue on the frame its event arrives, once each', () => {
  const d = recorded();
  const play = (name) => d.plays(name);
  // One frame: the event's frame, the director's cue, the audio call.
  const onFrame = (what, cue, n = 1) => {
    const ev = h5(d, what), log = logAt(d, what);
    assert.equal(ev.length, n, what + ' emitted ' + n + ' time(s)');
    assert.equal(log.length, n, what + ' cued ' + n + ' time(s)');
    ev.forEach((e, k) => { assert.equal(log[k].time, e.time, what + ' cued on its own frame'); assert.equal(log[k].cue, cue); });
    return { ev, log };
  };
  onFrame('signalPlaced', 'pickup');
  assert.ok(play('pickup').some((c) => c.time === h5(d, 'signalPlaced')[0].time), 'pickup plays as the signal point goes down');
  // signalLit: the existing scan sound, played once through the sfx path; the table does not double it.
  const lit = onFrame('signalLit', 'scan').log[0];
  assert.equal(lit.via, 'sfx');
  // The scan sound on activation comes through the sfx path on that frame (the stand-ins of this tip raise it
  // twice on one frame; the audio's same-name gate of 35 ms plays it once).
  assert.ok(d.sfx.some((x) => x.name === 'scan' && x.time === lit.time), 'the scan sound on activation');
  assert.equal(play('scan').length, 0, 'not a second scan from the table');
  onFrame('boulder', 'blast');
  onFrame('wreck', 'blast');
  assert.equal(play('blast').length, 2);
  assert.deepEqual(play('blast').map((c) => c.time), [h5(d, 'boulder')[0].time, h5(d, 'wreck')[0].time]);
  // Every gate, with the length of its own fade (7.10; G1 clears in a frame under the blast).
  const gates = onFrame('gate', 'mist', 4).ev.map((e) => e.id);
  assert.deepEqual(gates, ['G1', 'G2', 'G3', 'G4']);
  assert.deepEqual(play('mist').map((c) => c.len), [MIST_MIN, D.gates.G2.fade, D.gates.G3.fade, D.gates.G4.fade]);
  const ups = onFrame('mateUp', 'heal', 3);
  assert.deepEqual(ups.log.map((l) => l.i), [1, 0, 2]);
  assert.deepEqual(play('heal').filter((c) => ups.ev.some((e) => e.time === c.time)).length, 3);
  onFrame('lzLit', 'extract');
  assert.equal(play('extract').length, 1);
  onFrame('heloArrive', 'rotors');
  onFrame('board', 'downwash');
  onFrame('liftOff', 'rotors');
  // The ending's banner: on the cue at 3 s into the ending.
  const banner = play('banner');
  assert.equal(banner.length, 1);
  const endStart = d.frames.find((f) => f.shot === 'P-END').time;
  near(banner[0].time - endStart, BANNER_AT + DT, 2 * DT, 'the banner sound at 3 s into the ending');
});

test('P-C1: rain on leaves, engines far off then close, the break-up at 5.5, 7.0 and 7.6 s, the impact, then 0.8 s of silence', () => {
  const d = recorded();
  const c1 = d.frames.filter((f) => f.shot === 'P-C1');
  const at = (t) => c1.find((f) => f.st >= t);
  // The bed follows the world's look (w.look.ambient through ambientLevel) until the strike.
  near(at(1).levels.rainbed, ambientLevel(sheet, 0), 1e-9, 'the rain bed at the look\'s ambient level');
  assert.ok(ambientLevel(sheet, 0) > 0.9, 'the prologue look keeps the bed on');
  // The aircraft: far off, then close (the level follows its distance from the shot's subject).
  const e = (t) => at(t).levels.engines;
  assert.ok(e(0.5) > 0 && e(0.5) < 0.15, 'far off at the start: ' + e(0.5));
  assert.ok(e(0.5) < e(6) && e(6) < e(9) && e(9) < e(12.3), 'closing');
  assert.ok(e(12.3) > 0.9, 'close at the strike');
  assert.equal(at(1).levels.fires || 0, 0, 'no fire before the crash');
  // The break-up as each section shears away, the impact swelling into the cut.
  const cues = d.ps.log.filter((l) => l.shot === 'P-C1' && ['breakup', 'impact'].includes(l.cue));
  assert.deepEqual(cues.map((l) => l.cue + (l.part ? ' ' + l.part : '')), ['breakup tail', 'breakup west', 'breakup east', 'impact']);
  for (const [l, t] of cues.map((l, k) => [l, [C1.tail, C1.west, C1.east, C1.strike - IMPACT_LEAD][k]])) near(l.st, t, DT + 1e-9, l.cue + ' at its time');
  const impact = d.plays('impact')[0];
  assert.equal(impact.len, IMPACT_LEAD, 'the impact ends at the cut');
  near(cues[3].st + impact.len, C1.strike, DT + 1e-9, 'it ends with the strike');
  // The strike: 0.8 s of black and silence, to the end of the shot.
  near(SILENCE.to - SILENCE.from, 0.8, 1e-9, 'the silence is 0.8 s');
  near(SILENCE.to, C1.strike + C1.black, 1e-9, 'to the end of P-C1');
  const black = c1.filter((f) => f.st >= C1.strike);
  assert.ok(black.length >= Math.floor(0.8 / DT), 'the black lasts its 0.8 s: ' + black.length + ' frames');
  near(black.at(-1).st - black[0].st, 0.8, DT + 1e-9, 'from the strike to the end of P-C1');
  for (const f of black) {
    assert.equal(f.hushed, true, 'silent at ' + f.st);
    for (const b of BEDS) assert.equal(f.levels[b] || 0, 0, b + ' at ' + f.st);
  }
  const from = black[0].time, to = black.at(-1).time;
  assert.deepEqual(d.audio.calls.filter((c) => c.fn === 'play' && c.time >= from && c.time <= to), [], 'no cue plays in the silence');
  assert.deepEqual(d.sfx.filter((x) => x.time >= from && x.time <= to), [], 'and nothing through the sfx path');
  const hush = d.audio.calls.filter((c) => c.fn === 'hush');
  assert.deepEqual(hush.map((c) => c.on), [true, false], 'silence once, let go once');
  assert.equal(hush[0].time, from, 'silent from the frame of the strike');
  // Sound comes back with P-C2's first frame: the fire and the rain.
  const c2 = d.frames.find((f) => f.shot === 'P-C2');
  assert.equal(hush[1].time, c2.time);
  assert.equal(c2.hushed, false);
  assert.ok(c2.levels.rainbed > 0.9 && c2.levels.fires > 0.2, 'fire and rain: ' + JSON.stringify(c2.levels));
  assert.equal(c2.levels.engines || 0, 0, 'no engine after the crash');
});

test('P-C2 and play: fire in open ground, then only rain over the forest; the wing panel\'s fire close by the fallen tree', () => {
  const d = recorded();
  const c2 = d.frames.filter((f) => f.shot === 'P-C2');
  const at = (t) => c2.find((f) => f.st >= t).levels.fires;
  assert.ok(at(1) > 0.25, 'Shot 1, three fires from the air: ' + at(1));
  assert.ok(at(9) > 0.6 && at(14) > 0.6, 'Shot 2, the long lens at each cabin: ' + at(9) + ', ' + at(14));
  assert.ok(at(22) < at(1) / 2, 'Shot 3, over the dark forest: ' + at(22));
  // In play, by the third trail post, the wing panel burns beside the trunk.
  const fire = d.audio.calls.filter((c) => c.fn === 'bed' && c.name === 'fires');
  const w3 = d.rec.find((e) => e.t === 'sfx' && e.name === 'pickup' && e.beat === 'P-T1' && d.rec.filter((x) => x.t === 'sfx' && x.name === 'pickup' && x.time <= e.time).length === 3);
  const there = fire.filter((c) => c.time >= w3.time).at(0);
  assert.ok(there.level > 0.4, 'loud by the wing panel: ' + there.level);
  // The third rescue: the tail goes up and burns high for the rest of the prologue.
  const wreck = h5(d, 'wreck')[0].time;
  const before = fire.filter((c) => c.time < wreck).at(-1).level, afterLvl = fire.filter((c) => c.time > wreck).at(0).level;
  assert.ok(afterLvl > before, 'the tail fire flares: ' + before + ' -> ' + afterLvl);
});

test('the static plays for its 2.0 s before the Mayday, with the carrier tone at its end', () => {
  const d = recorded();
  const st = d.s.lineTimes(STATIC_LINE), mayday = d.s.lineTimes('prologue.t1.mayday');
  assert.equal(lineHold(LINES[STATIC_LINE]), 2);
  const play = d.plays('static');
  assert.equal(play.length, 1, 'once');
  assert.equal(play[0].time, st.start, 'as the box opens on it');
  assert.equal(play[0].len, 2, 'for 2.0 s');
  near(play[0].time + play[0].len, mayday.start, 1e-9, 'it ends as the Mayday shows');
  assert.equal(LINES[STATIC_LINE].text, '', 'no text: an effect, not a voice');
});

test('beacon chirps: near each body still down, on its two-second pulse, from P-C3; none once it is up', () => {
  const d = recorded();
  const chirps = d.ps.log.filter((l) => l.cue === 'chirp');
  assert.ok(chirps.length >= 3, 'chirps: ' + chirps.length);
  assert.ok(chirps.every((l) => PROLOGUE_BEATS.indexOf(l.beat) >= PROLOGUE_BEATS.indexOf('P-C3')), 'not before P-C3');
  const up = Object.fromEntries(h5(d, 'mateUp').map((e) => [e.i, e.time]));
  for (const l of chirps) assert.ok(l.time < up[l.i], 'teammate ' + (l.i + 1) + ' chirps only while down');
  const zero = chirps.filter((l) => l.i === 0).map((l) => l.time);
  for (let k = 1; k < zero.length; k++) near(zero[k] - zero[k - 1], 2, DT + 1e-9, 'once every two seconds');
  // Soft and near: louder beside the body than from across the clearing.
  const calls = d.plays('chirp');
  assert.ok(calls.some((c) => c.dist < 3), 'beside teammate 1');
});

test('P-T8 and the ending: rotors arrive from the north, downwash as it comes down, the climb away', () => {
  const d = recorded();
  const bed = (name) => d.audio.calls.filter((c) => c.fn === 'bed' && c.name === name);
  const arrive = h5(d, 'heloArrive')[0].time, board = h5(d, 'board')[0].time, lift = h5(d, 'liftOff')[0].time;
  assert.ok(bed('rotors').every((c) => c.time >= arrive), 'no rotors before the helicopter');
  const rot = bed('rotors'), first = rot[0].level, later = rot.filter((c) => c.time < board).at(-1).level;
  assert.ok(first < 0.15 && later > 0.6, 'arriving: ' + first + ' -> ' + later);
  const dw = bed('downwash'), atBoard = dw.filter((c) => c.time <= board).at(-1).level, lowered = dw.filter((c) => c.time > board && c.time < lift).at(-1).level;
  assert.ok(lowered > atBoard && lowered > 0.6, 'downwash as it comes down: ' + atBoard + ' -> ' + lowered);
  // From the pad, the rotors fall away as the hull climbs north (render/prologue-props.js heloPose).
  const away = rot.filter((c) => c.time > lift + 1);
  assert.ok(away.length > 10);
  for (let k = 1; k < away.length; k++) assert.ok(away[k].level <= away[k - 1].level + 1e-9, 'falling away');
  const atLift = rot.filter((c) => c.time <= lift + 1e-9).at(-1).level;
  assert.ok(away.at(-1).level < atLift * 0.6, 'climbing away: ' + atLift + ' -> ' + away.at(-1).level);
  assert.ok(away.at(-1).time > d.frames.findLast((f) => f.shot === 'P-END').time - 0.1, 'to the end of the ending');
});

test('a skipped P-C1 drops its break-up and impact; a skipped P-C2 keeps the sound on', () => {
  const d = drive();
  d.step();
  d.run(2);
  d.until(() => d.cs.shot?.id === 'P-C2', 3, 'P-C1 skipped', {}, true);
  assert.deepEqual(d.ps.log.filter((l) => l.cue === 'breakup' || l.cue === 'impact'), [], 'nothing jumped over plays');
  d.step();
  assert.equal(d.ps.hushed, false, 'P-C2 has its sound');
  assert.ok(d.ps.levels.rainbed > 0.9);
});

test('a resume plays no set-piece cue again; the helicopter is overhead at a P-T8 resume', () => {
  const d = drive({ stage: 'P-T8' });
  d.run(1);
  assert.deepEqual(d.ps.log.filter((l) => ['blast', 'heal', 'extract', 'static'].includes(l.cue)), [], 'no replayed cue');
  assert.ok(d.ps.levels.rotors > 0, 'rotors on from the restored set piece');
});

test('district, hub and Annex audio are unchanged: the director makes no call for any other world', async () => {
  const worlds = {
    district: generateWorld(7),
    annex: generateWorld(7, { annex: true }),
    hub: { hub: true },
  };
  for (const [name, w] of Object.entries(worlds)) {
    const calls = [], audio = { play: (...a) => calls.push(['play', ...a]), bed: (...a) => calls.push(['bed', ...a]), hush: (...a) => calls.push(['hush', ...a]) };
    const ps = new PrologueSound(audio), raid = { world: w, time: 1, nl: 0.5, player: { x: 0, z: 0 }, events: [] };
    assert.equal(isPrologueRaid(raid), false, name);
    const ev = [
      { t: 'sfx', name: 'shot' }, { t: 'banner', title: 'X', cine: true },
      ...Object.keys(H5_CUES).map((what) => ({ t: 'prologue', what, id: 'G1', i: 0 })),
    ];
    for (let k = 0; k < 120; k++) { ps.events(raid, ev); ps.frame(raid, null, null); raid.time += DT; }
    ps.frame(null);
    assert.deepEqual(calls, [], name + ': no cue, no bed, no silence');
  }
  // main.js: the sfx path is as it was; the director is two lines beside it, plus its quiet-off-play line.
  const main = read('../src/main.js');
  assert.match(main, /this\.audio\.play\(e\.name,d,cue\?\.pan\);/);
  assert.match(main, /if \(e\.t === 'sfx'\) this\.audio\.play\(e\.name, 0\);/, 'the hub sfx path is untouched');
  assert.match(main, /this\.audio\.setAmbient\(0, scene\.frame\.shelter, scene\.frame\.indoors\);/, 'the Hub selects its roof mix at level zero');
  assert.match(main, /this\.audio\.setAmbient\(ambientLevel\(raid\.world, raid\.nl\), scene\.frame\.shelter, scene\.frame\.indoors\);\n\s+this\.prologueSound\.frame\(raid, this\.cutscene, scene\);/);
  assert.match(main, /this\.prologueSound\.events\(raid, ev, scene\.time\);[^\n]*\n\s+ev\.length = 0;/);
  assert.match(main, /if \(!isPlayState\(this\.state\)\) this\.prologueSound\.frame\(null\);/);
  assert.equal(ambientLevel(worlds.annex, 0.7), 0, 'the Annex keeps level zero');
  near(ambientLevel(worlds.district, 0.5), 0.8, 1e-9, 'a district bed still rises with nightfall');
});

// ---- ui/audio.js, on a recording Web Audio context ----
function webAudio(t) {
  const nodes = [];
  const param = (owner, key) => {
    const p = { value: 0, events: [] };
    for (const m of ['setValueAtTime', 'exponentialRampToValueAtTime', 'linearRampToValueAtTime', 'setTargetAtTime']) p[m] = (...a) => { p.events.push([m, ...a]); if (m === 'setValueAtTime') p.value = a[0]; };
    return p;
  };
  const node = (kind) => () => {
    const n = { kind, connect(to) { this.output = to; }, start(at = 0) { this.started = at; }, stop(at) { this.stopped = at; } };
    n.gain = param(n, 'gain'); n.frequency = param(n, 'frequency'); n.pan = param(n, 'pan'); n.Q = {};
    nodes.push(n); return n;
  };
  class Context {
    state = 'running'; currentTime = 10; sampleRate = 64;
    createGain = node('gain'); createDynamicsCompressor = node('comp'); createBufferSource = node('source'); createBiquadFilter = node('filter');
    createOscillator = node('osc'); createStereoPanner = node('pan');
    createBuffer() { return { getChannelData: () => new Float32Array(128) }; }
    decodeAudioData() { return new Promise(() => {}); }
  }
  t.mock.method(globalThis, 'fetch', () => new Promise(() => {}));
  globalThis.window = { AudioContext: Context }; t.after(() => { delete globalThis.window; });
  const audio = new AudioSys(); audio.start();
  return { audio, nodes };
}

test('ui/audio.js: no bed exists until asked; a bed sits on the master; hush silences everything and lets go', (t) => {
  const { audio, nodes } = webAudio(t);
  const before = nodes.length;
  audio.bed('engines', 0);
  assert.equal(nodes.length, before, 'a zero level builds nothing');
  assert.equal(audio.beds, undefined);
  audio.setVolume(0.5);
  assert.equal(audio.master.gain.value, 0.5, 'volume as before');
  audio.bed('engines', 0.5, -0.4);
  const b = audio.beds.engines;
  assert.equal(b.pan.output, audio.master);
  assert.deepEqual(b.gain.gain.events.at(-1).slice(0, 2), ['setTargetAtTime', BED_SPECS.engines.gain * 0.5]);
  assert.deepEqual(b.pan.pan.events.at(-1).slice(0, 2), ['setTargetAtTime', -0.4]);
  audio.bed('engines', 0);
  assert.deepEqual(b.gain.gain.events.at(-1).slice(0, 2), ['setTargetAtTime', 0], 'it fades to nothing');
  audio.hush(true);
  assert.equal(audio.master.gain.value, 0, 'silence');
  audio.setVolume(0.8);
  assert.equal(audio.master.gain.value, 0, 'a volume change does not break the silence');
  audio.hush(false);
  assert.equal(audio.master.gain.value, 0.8, 'sound back at the set volume');
  for (const name of Object.keys(BED_SPECS)) audio.bed(name, 1);
  assert.deepEqual(Object.keys(audio.beds).sort(), Object.keys(BED_SPECS).sort());
  // Off the prologue every bed fades and its voices stop; nothing keeps running.
  const voices = Object.values(audio.beds).flatMap((x) => x.sources);
  audio.endBeds();
  assert.equal(audio.beds, undefined);
  for (const v of voices) near(v.stopped, audio.ctx.currentTime + 0.6, 1e-9, 'stopped after the fade');
});

test('leaving the prologue ends its beds and lets go of any silence', () => {
  const d = drive();
  d.step(); d.run(12.7);
  assert.equal(d.ps.hushed, true, 'in the black after the strike');
  let ended = 0;
  d.audio.endBeds = () => { ended++; };
  d.ps.frame(null);
  assert.equal(ended, 1, 'the beds end');
  assert.equal(d.ps.hushed, false);
  assert.deepEqual(d.audio.calls.at(-1), { fn: 'hush', on: false, time: d.r.time });
  d.ps.frame(null);
  assert.equal(ended, 1, 'once');
});

test('ui/audio.js: the static stops at 2.0 s with the carrier tone at its end; the impact is done by the cut', (t) => {
  const { audio, nodes } = webAudio(t);
  const t0 = audio.ctx.currentTime;
  let n = nodes.length;
  audio.play('static', 0, null, 2);
  const stat = nodes.slice(n), stops = stat.filter((x) => x.stopped !== undefined).map((x) => x.stopped);
  assert.ok(stops.length >= 2);
  for (const s of stops) near(s, t0 + 2, 1e-9, 'every voice of the static ends at 2.0 s');
  const osc = stat.find((x) => x.kind === 'osc');
  assert.ok(osc.started > t0 && osc.started < t0 + 2, 'the carrier comes in after the hiss: ' + (osc.started - t0));
  n = nodes.length;
  audio.play('impact', 0, null, IMPACT_LEAD);
  for (const x of nodes.slice(n).filter((x) => x.stopped !== undefined)) assert.ok(x.stopped <= t0 + IMPACT_LEAD + 1e-9, 'no impact voice runs past the cut: ' + (x.stopped - t0));
  n = nodes.length;
  audio.play('mist', 0, null, 3);
  assert.ok(nodes.slice(n).some((x) => Math.abs(x.stopped - (t0 + 3.02)) < 1e-9), 'a bank\'s mist lasts its fade');
  for (const cue of ['breakup', 'chirp']) { n = nodes.length; audio.play(cue, 0); assert.ok(nodes.length > n, cue + ' sounds'); }
});

// The recorded run, for the report (PRF6_RECORD=<file> writes it).
test('the recorded run lists every cue with its beat and time', () => {
  const d = recorded();
  const rows = d.ps.log.map((l) => ({ time: +l.time.toFixed(3), beat: l.beat, shot: l.shot, st: l.st == null ? null : +l.st.toFixed(3), cue: l.cue, what: l.what ?? null, id: l.id ?? null, i: l.i ?? null, part: l.part ?? null, via: l.via ?? null }));
  assert.ok(rows.length > 20);
  const out = globalThis.process?.env?.PRF6_RECORD;
  if (out) writeFileSync(out, JSON.stringify({ cues: rows, plays: d.audio.calls.filter((c) => c.fn !== 'bed'), beds: d.frames.filter((f, k) => k % 15 === 0).map((f) => ({ time: +f.time.toFixed(3), beat: f.beat, shot: f.shot, st: f.st == null ? null : +f.st.toFixed(3), hushed: f.hushed, levels: Object.fromEntries(Object.entries(f.levels).map(([k, v]) => [k, +v.toFixed(3)])) })) }, null, 1));
});

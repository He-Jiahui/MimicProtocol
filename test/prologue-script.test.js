// The prologue script (t390u PR-O4; ALLOC "PR-O4" success criteria, contract H5; DESIGN 2.2, 2.4,
// 2.5, 2.6, 7.10). A headless run on the prologue sheet drives every beat in order to
// prologueComplete and observes each "Done when"; every 2.6 resume row rebuilds its operator, items
// and world facts with nothing replayed; idle help repeats the line at 20 s and highlights the target
// at 45 s; C, right mouse and R do nothing until they are taught; the H5 events and the landed
// helpers fire at their beats.
//
// Stand-ins, where a producer package is not on this branch: the roll through the tree is a move
// past the trunk's far line (PR-A3), the pinning of the pack is its floor written directly (PR-A1's
// clamp), and the laser's chain is the five killed through the raid's kill path (PR-A1). The
// revive and landing-zone waits run on the script's own H7 driver until PR-A2's hook is in raid.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateWorld } from '../src/sim/world.js';
import { PROLOGUE_SEED, breakBoulder } from '../src/sim/prologue-world.js';
import { blowWreck } from '../src/sim/prologue-props.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { prologueRaidOptions, PROLOGUE_START_HEALTH } from '../src/sim/prologue-mode.js';
import {
  makePrologue, prologueStage, lineHold, LINES, PROLOGUE_BEATS, RESUME_ROWS, BOULDER_DELAY, IDLE_REPEAT, IDLE_HIGHLIGHT, WAYPOINT_REACH, REVIVE_TIME, LZ_WAIT, HINTS,
} from '../src/sim/prologue.js';
import { Scene } from '../src/render/scene.js';
import { Cutscene } from '../src/render/cutscene.js';
import { CutsceneView } from '../src/ui/cutscene-view.js';
import { prologueCardHTML, pauseBriefHTML } from '../src/ui/mode-panels.js';
import { HUD_MODES } from '../src/ui/hud-modes.js';

const sheet = generateWorld(PROLOGUE_SEED, { prologue: true }), D = sheet.prologueData;
const DT = 1 / 60;
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const src = (x) => (x && typeof x === 'object' ? x.source : x);
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

// A scene without a GPU (as test/cutscene.test.js builds it): the runner's camera object only.
function fakeScene(raid) {
  const s = Object.create(Scene.prototype);
  Object.assign(s, {
    cam: { mode: 'top', blend: 0, yaw: 0, pitch: 0.18, dist: 36, free: null, ex: 0, ey: 30, ez: 0, tx: 0, ty: 0, tz: 0, fov: 0.63,
      view: new Float32Array(16), proj: new Float32Array(16), vp: new Float32Array(16), right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1], tanX: 1, tanY: 1, shake: 0 },
    px: raid.player.x, pz: raid.player.z, py: 0, eyeCut: false, opts: { shake: 1 }, world: raid.world,
  });
  return s;
}

// A prologue raid with the script, and (runner: true) the real cutscene runner on a fake scene.
// Every frame's events are kept with the frame, the beat and whether a camera held the frame.
function drive({ stage = 0, runner = false, say = false, onComplete = null } = {}) {
  const saves = [], rec = [];
  let cs = null, frame = 0;
  const script = makePrologue({ stage, checkpoint: (v) => saves.push(v), play: runner ? (r, shot) => cs.play(r, shot) : null, onComplete });
  const r = new Raid(prologueRaidOptions({ world: sheet, script }));
  const sc = runner ? fakeScene(r) : null;
  if (runner) cs = new Cutscene(sc);
  if (say) r.say = (txt, o) => r.emit({ t: 'relay', text: txt, key: o.key, valid: o.valid, speaker: o.speaker, kind: o.kind });
  const p = r.player;
  const keep = (list) => { for (const e of list) rec.push({ f: frame, beat: script.beat, cut: !!r.cutscene, ...e }); list.length = 0; };
  keep(r.events);   // what start() emitted
  const input = (o = {}) => ({ mx: 0, mz: 0, aimX: p.x, aimZ: p.z - 5, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false, ...o });
  const step = (o) => {
    frame++;
    stepRaid(r, DT, input(o));
    if (cs) { sc.px = p.x; sc.pz = p.z; sc.py = r.world.floorAt(p.x, p.z); cs.update(DT, {}); }
    keep(r.events);
  };
  const run = (sec, o) => { for (let i = 0, n = Math.round(sec / DT); i < n; i++) step(o); };
  const until = (pred, sec, why, o) => {
    for (let i = 0, n = Math.round(sec / DT); i < n; i++) { if (pred()) return; step(o); }
    assert.ok(pred(), why + ' (beat ' + script.beat + ', sub ' + script.sub + ')');
  };
  const tp = (x, z) => { p.x = x; p.z = z; };
  const press = (o) => { step(o); };
  const ev = (pred) => rec.filter(pred);
  return { r, s: script, p, cs, sc, saves, rec, step, run, until, tp, press, ev, get frame() { return frame; } };
}
const H5 = (d, what) => d.ev((e) => e.t === 'prologue' && e.what === what);
const uids = (r) => [...r.player.inv.map((i) => i.uid), ...r.player.pockets.filter(Boolean).map((i) => i.uid)].sort();

// ---------- the whole prologue, beat by beat ----------
test('a headless run drives every beat in order to prologueComplete, observing each Done when (2.4, 2.5)', () => {
  let completed = 0;
  const d = drive({ runner: true, onComplete: () => completed++ });
  const { r, s, p, cs, sc, until, run, tp, press } = d;

  // P-C1: the crash dive. Every verb is locked while the camera runs; it ends on the held black frame.
  d.step();
  assert.equal(s.beat, 'P-C1');
  assert.equal(cs.shot.id, 'P-C1');
  assert.ok(r.cutscene, 'the camera holds input');
  until(() => cs.state === 'held', 14, 'P-C1 reaches its held last frame');
  assert.ok(s.facts.cam1Done !== undefined, 'P-C1 done when the black frame is reached: cam1Done');
  // P-C2: wrecks, survivors, the armory; it hands off behind the operator at the hatch, facing north.
  d.step();
  assert.equal(s.beat, 'P-C2'); assert.equal(cs.shot.id, 'P-C2');
  until(() => !cs.active, 30, 'P-C2 hands control back');
  assert.equal(sc.cam.free, null, 'the camera is back in play');
  assert.equal(sc.cam.mode, 'shoulder');
  assert.equal(r.cutscene, null);
  assert.ok(Math.hypot(p.x - D.hatch.x, p.z - D.hatch.z) < 0.01, 'control is given where Camera 2 placed the operator');
  assert.ok(s.facts.controlGiven !== undefined);
  assert.equal(s.beat, 'P-T1');

  // P-T1 a: the three waypoints, one marker at a time, in order.
  assert.equal(p.hp, Math.max(1, Math.floor(p.maxHp * PROLOGUE_START_HEALTH)), 'barely any health');
  for (let i = 0; i < 3; i++) {
    d.step();
    assert.equal(r.markers.length, 1, 'one marker at a time');
    assert.deepEqual([r.markers[0].x, r.markers[0].z], [D.waypoints[i].x, D.waypoints[i].z], 'W' + (i + 1) + ' shows');
    assert.equal(src(s.objective().progress), '{count}/3 markers');
    assert.equal(s.objective().progress.values.count, i);
    tp(D.waypoints[i].x + WAYPOINT_REACH - 0.05, D.waypoints[i].z);
    d.step();
  }
  assert.equal(s.sub, 'b', 'W3 reached reveals the tree prompt');
  assert.equal(src(s.objective().hint), src(HINTS.roll));
  assert.equal(r.markers, null, 'the tree glows; it carries no marker');
  // b: past the trunk's far line (the roll itself is PR-A3's).
  tp(D.tree.x, D.tree.gap.z1 + 0.5); d.step();
  assert.equal(s.sub, 'b', 'still on the near side');
  tp(D.tree.x, D.tree.gap.z0 - 0.5); d.step();
  assert.equal(s.sub, 'c', 'past the far line');
  assert.deepEqual([r.markers[0].x, r.markers[0].z], [D.box.x, D.box.z], 'a marker on the case');
  // c: E at the case. Four items once each, four toasts, the case gone from its spot.
  tp(D.box.x, D.box.z + 1); press({ interact: true }); d.step();
  assert.deepEqual(d.ev((e) => e.t === 'toast').map((e) => src(e.text)), ['Communicator', 'Temporary Signal Point', 'Medkit', 'Black Box (quest item)']);
  assert.deepEqual(Object.keys(r.prologueGrants).sort(), ['prologue-blackbox', 'prologue-communicator', 'prologue-medkit', 'prologue-signal']);
  assert.deepEqual(uids(r), ['prologue-blackbox', 'prologue-medkit', 'prologue-signal']);
  assert.equal(r.player.pockets[0].uid, 'prologue-medkit', 'the medkit in the first pocket (key 1)');
  assert.equal(r.setPieces.case, false);
  // d: static, then Mayday, then Command; the task ends when the reply has had its full hold.
  assert.deepEqual(s.said, ['prologue.t1.static', 'prologue.t1.mayday', 'prologue.t1.hq_reply']);
  const reply = s.lineTimes('prologue.t1.hq_reply'), mayday = s.lineTimes('prologue.t1.mayday');
  assert.ok(Math.abs(mayday.start - (s.lineTimes('prologue.t1.static').start + 2)) < 1e-9, 'Mayday after 2.0 s of static');
  until(() => r.time >= reply.end - DT, 30, 'the reply holds');
  assert.equal(s.beat, 'P-T1', 'not before the reply has been on screen for its hold');
  until(() => s.beat === 'P-T2', 1, 'P-T2 starts on firstContact');
  assert.ok(s.facts.firstContact >= reply.end);

  // P-T2: the signal point is set down; C within 4 m lights it.
  assert.equal(H5(d, 'signalPlaced').length, 1);
  assert.equal(H5(d, 'signalPlaced')[0].beat, 'P-T2');
  assert.equal(r.locks.scan, false, 'C is unlocked at P-T2');
  tp(D.signal.x - 6, D.signal.z); press({ scan: true }); d.step();
  assert.ok(d.ev((e) => e.t === 'toast' && e.text === 'Move closer to the signal point').length, 'out of range: the hint');
  assert.ok(!r.signalActive);
  tp(D.signal.x - 3, D.signal.z); run(0.2); press({ scan: true });
  assert.ok(r.signalActive, 'Done when: C within 4 m');
  assert.equal(H5(d, 'signalLit').length, 1);
  assert.equal(r.findCargo('prologue-signal'), null, 'the signal point is spent');
  assert.deepEqual([r.scanFx.x, r.scanFx.z], [D.signal.x, D.signal.z], 'the pulse comes from the device');
  until(() => s.beat === 'P-T3', 30, 'P-T3 starts as the self-aid line shows');
  assert.ok(r.time >= s.lineTimes('prologue.t2.self_aid').start);
  assert.deepEqual(s.said.slice(3), ['prologue.t2.hq_located', 'prologue.t2.copy', 'prologue.t2.self_aid']);
  assert.equal(p.hp, Math.max(1, Math.floor(p.maxHp * PROLOGUE_START_HEALTH)), 'still barely any health: regeneration waits for the kit');

  // P-T3: key 1; done when the application finishes; then P-S1 after 1.5 s.
  press({ quick1: true });
  assert.ok(p.medT > 0, 'the kit is being applied');
  until(() => p.medT <= 0, 5, 'the application finishes');
  d.step();
  assert.ok(s.facts.healed !== undefined, 'healed');
  const healedAt = s.facts.healed;
  until(() => s.beat === 'P-S1', 3, 'the boulder breaks');
  assert.ok(Math.abs(r.time - (healedAt + BOULDER_DELAY)) < 2 * DT, 'healed plus 1.5 s');

  // P-S1: boulder, its 0.35 explosion and G1 in one frame; five come through the cut.
  const s1 = d.rec.filter((e) => e.beat === 'P-S1' && (e.t === 'prologue' || e.t === 'explode'));
  assert.deepEqual(s1.map((e) => e.what || e.t), ['boulder', 'explode', 'gate']);
  assert.equal(new Set(s1.map((e) => e.f)).size, 1, 'one frame');
  assert.equal(s1[1].shake, 0.35);
  assert.equal(s1[2].id, 'G1');
  assert.ok(r.boulderBroken && r.mistGates.G1.open);
  assert.equal(s.pack.length, 5);
  until(() => s.beat === 'P-T4', 9, 'the five reach the glade');
  assert.ok(s.pack.every((e) => e.z >= D.boulder.rect.z1), 'Done when: all five out of the cut');
  assert.ok(s.facts.packArrived - d.rec.find((e) => e.what === 'boulder' && e.t === 'prologue').f * DT < 8);

  // P-T4: pinned one by one at half health; right mouse still does nothing.
  assert.equal(r.locks.m2, true);
  assert.equal(text(prologueCardHTML(r)), 'PROLOGUE 4/8 ▶ Open fire 0/5 pinned at half health Left mouse: fire at the monsters');
  for (let i = 0; i < 5; i++) {
    s.pack[i].hp = s.pack[i].hpFloor; d.step();
    if (i < 4) assert.equal(s.objective().progress.values.count, i + 1);
  }
  assert.ok(s.facts.packPinned !== undefined, 'Done when: all five at their floor');
  assert.equal(s.said.at(-1), 'prologue.t4.marksman');
  until(() => s.beat === 'P-T5', 1, 'P-T5 as the narration shows');
  assert.equal(r.locks.m2, false, 'right mouse unlocked at P-T5');
  assert.ok(s.pack.every((e) => e.floorExcept.has('piercingLine') && e.floorExcept.has('piercingLineBurst')), 'the line passes the floor now');

  // P-T5: all five dead; the operator's line; P-C3 when it has ended.
  for (const e of s.pack) r.killEnemy(e);
  d.step();
  assert.ok(s.facts.packDead !== undefined, 'Done when: all five dead');
  const find = s.lineTimes('prologue.t5.find_team');
  until(() => s.beat === 'P-C3', 20, 'P-C3 after the line (queued behind the narration)');
  assert.ok(r.time >= find.end);

  // P-C3: up, over to teammate 1 while the clearing thins (G2), and back.
  d.step();
  assert.equal(cs.shot.id, 'P-C3');
  until(() => r.mistGates?.G2, 6, 'G2 opens during the pan');
  assert.ok(H5(d, 'gate').find((e) => e.id === 'G2').cut, 'while the camera is over it');
  until(() => !cs.active, 8, 'back to the shoulder view');
  assert.equal(s.beat, 'P-T6');
  assert.ok(s.facts.mateShown !== undefined);
  d.step();
  assert.deepEqual(r.markers.map((m) => [m.x, m.z]), [[D.mates[0].x, D.mates[0].z]], 'teammate 1 marked, 2 and 3 not');

  // P-T6: three revives (2.5 s each in reach; leaving reach starts it again).
  const mate = (i) => tp(D.mates[i].x + 1, D.mates[i].z);
  mate(1); press({ interact: true }); run(REVIVE_TIME - 0.5);
  assert.equal(H5(d, 'mateUp').length, 0, 'not yet');
  tp(D.mates[1].x + 8, D.mates[1].z); d.step();
  mate(1); run(1);
  assert.equal(H5(d, 'mateUp').length, 0, 'leaving reach dropped the wait');
  press({ interact: true }); run(REVIVE_TIME + 0.1);
  assert.deepEqual(H5(d, 'mateUp').map((e) => e.i), [1]);
  assert.equal(s.objective().progress.values.count, 1);
  mate(0); press({ interact: true }); run(REVIVE_TIME + 0.1);
  assert.deepEqual(r.markers, null, 'teammate 1 up: no marker left');
  mate(2); press({ interact: true });
  assert.equal(r.locks.ult, true, 'R is still locked');
  run(REVIVE_TIME + 0.1);
  // The third rescue: mateUp, the wreck, its 0.9 explosion and G3 on one frame.
  const up = H5(d, 'mateUp').at(-1), third = d.rec.filter((e) => e.f === up.f && (e.t === 'prologue' || e.t === 'explode'));
  assert.deepEqual(third.map((e) => e.what || e.t), ['mateUp', 'wreck', 'explode', 'gate']);
  assert.equal(third[2].shake, 0.9); assert.equal(third[2].r, 14); assert.equal(third[3].id, 'G3');
  assert.ok(s.facts.threeRevived !== undefined, 'Done when: three revives complete');
  assert.equal(r.prologueHorde.a.length, 8, 'wave A walks in');
  const horde = s.lineTimes('prologue.t6.horde');
  until(() => s.beat === 'P-T7', 3, 'P-T7 as the horde narration shows');
  const t7 = s.log.find((l) => l.beat === 'P-T7').at;
  assert.ok(t7 >= horde.start && t7 < horde.start + 2 * DT, 'on the frame the narration appears');
  assert.equal(r.locks.ult, false, 'R unlocked as the narration appears');

  // P-T7: the waves, then the three drops; done when all are dead and every drop is taken.
  const h = r.prologueHorde;
  for (let i = 0; i < 3; i++) { r.killEnemy(h.a[i]); d.step(); }
  assert.equal(h.b.length, 0, 'no wave B before half of wave A is dead');
  r.killEnemy(h.a[3]); d.step();
  assert.equal(h.b.length, 6, 'wave B at half');
  for (const e of [...h.a, ...h.b]) if (!e.killed) { r.killEnemy(e); d.step(); }
  assert.equal(h.drops.length, 3);
  assert.equal(s.facts.hordeCleared, undefined, 'not cleared while the drops lie there');
  assert.equal(src(s.objective().hint), src(HINTS.loot));
  for (const k of h.drops) {
    tp(k.x, k.z); run(0.4);
    if (r.pickups.includes(k)) { press({ interact: true }); run(0.5); }
    assert.ok(!r.pickups.includes(k), k.item.uid + ' taken');
  }
  d.step();
  assert.ok(s.facts.hordeCleared !== undefined, 'Done when: every monster dead and every drop collected');
  assert.ok(r.findCargo('prologue-sample-1') && r.findCargo('prologue-sample-2'));
  until(() => s.beat === 'P-T8', 20, 'P-T8 as the operator answers');
  assert.ok(r.time >= s.lineTimes('prologue.t7.copy').start);

  // P-T8: G4, the pad lit and the helicopter on entry; the landing-zone wait completes it.
  const t8 = d.rec.filter((e) => e.beat === 'P-T8' && e.t === 'prologue');
  assert.deepEqual(t8.map((e) => e.what + (e.id ? ' ' + e.id : '')), ['gate G4', 'lzLit', 'heloArrive']);
  assert.equal(new Set(t8.map((e) => e.f)).size, 1);
  assert.deepEqual([r.markers[0].x, r.markers[0].z], [D.lz.x, D.lz.z]);
  tp(D.lz.x + 3, D.lz.z); press({ interact: true });
  assert.equal(H5(d, 'board').length, 1, 'the helicopter comes down as the wait starts');
  run(LZ_WAIT - 0.2);
  assert.equal(s.beat, 'P-T8');
  run(0.4);
  assert.ok(s.facts.prologueComplete !== undefined, 'Done when: the landing-zone wait completes');

  // P-END: input locked, lift-off, the held shot with the banner over it.
  assert.equal(s.beat, 'P-END');
  assert.ok(Object.values(r.locks).every(Boolean), 'everything locked');
  assert.equal(H5(d, 'liftOff').length, 1);
  assert.equal(cs.shot.id, 'P-END');
  until(() => d.ev((e) => e.t === 'banner' && e.title === 'PROLOGUE COMPLETE').length, 4, 'the banner');
  const banner = d.ev((e) => e.t === 'banner').at(-1);
  assert.ok(banner.cine && banner.cut, 'shown over the camera');
  until(() => s.ended, 4, 'the ending shot ends');
  assert.equal(completed, 1, 'the end card hook (PR-O5) is called once');
  assert.equal(cs.state, 'held', 'the last frame holds for the end card');

  // In order, every beat, once each; every line once.
  assert.deepEqual(s.log.map((l) => l.beat), PROLOGUE_BEATS);
  assert.deepEqual(s.said, Object.keys(LINES));
  const lines = d.ev((e) => e.t === 'relay').map((e) => src(e.text));
  assert.equal(new Set(lines).size, lines.length - 1, 'no line twice ("Copy." is two lines)');
  // Checkpoints at each task start; P-T5 keeps P-T4's.
  assert.deepEqual(d.saves.map((v) => (typeof v === 'object' ? v.beat : v)), ['P-T1', 'P-T2', 'P-T3', 'P-T4', 'P-T6', 'P-T7', 'P-T8']);
  // The one-shot helpers stay one-shot.
  const n = r.events.length;
  assert.equal(breakBoulder(r), false); assert.equal(blowWreck(r), false);
  assert.equal(r.events.length, n);
});

// t458u: First aid reads a treatment, not the identity of a missing item.
for (const supply of ['case kit', 'different pocket kit']) {
  test(`First aid credits the ${supply} used before the signal; no second dose is needed`, () => {
    const d = drive({ stage: 'P-T2', say: true });
    if (supply === 'different pocket kit') {
      const other = d.r.medkit('standard');
      assert.ok(d.r.stowMedkit(other)); assert.ok(d.r.bagPocket(other.uid, 0));
    }
    d.press({ quick1: true }); assert.ok(d.p.medT > 0);
    d.until(() => d.p.medT === 0, 3, 'the early treatment finishes');
    const kitsLeft = supply === 'case kit' ? 0 : 1;
    assert.equal(d.p.medkits, kitsLeft);
    d.press({ scan: true }); d.until(() => d.s.beat === 'P-T3', 20, 'the medical task opens');
    assert.equal(d.s.objective().hint, null, 'no desktop or touch order to use an already applied kit');
    assert.match(text(prologueCardHTML(d.r)), /First aid done/);
    const selfAid = d.ev(e => e.t === 'relay' && src(e.text) === src(LINES['prologue.t2.self_aid'].text));
    assert.ok(selfAid.every(e => e.valid?.() === false), 'no stale order waiting in the dialogue queue');
    d.until(() => d.s.beat === 'P-T4', 15, 'the boulder opens and combat starts without another press');
    assert.equal(d.p.medkits, kitsLeft, 'no second grant or consumption');
    assert.equal(H5(d, 'boulder').length, 1);
  });
}

test('First aid can resume at its checkpoint during early treatment with one usable kit', () => {
  const d = drive({ stage: 'P-T2' });
  d.press({ scan: true });
  d.until(() => d.r.time >= d.s.lineTimes('prologue.t2.self_aid').start - 0.1, 20, 'just before the medical task');
  d.press({ quick1: true }); d.until(() => d.s.beat === 'P-T3', 1, 'P-T3 starts during treatment');
  assert.ok(d.p.medT > 0); assert.equal(d.p.medkits, 0);
  assert.equal(d.s.objective().hint, null); assert.equal(d.s.facts.healed, undefined);
  // Prologue checkpoints restore task starts, not partial application clocks or spent inventory.
  assert.equal(d.saves.at(-1), 'P-T3');
  const back = drive({ stage: JSON.parse(JSON.stringify(d.saves.at(-1))) });
  assert.ok(back.p.hp < back.p.maxHp); assert.equal(back.p.medkits, 1); assert.equal(back.p.medT, 0);
  back.press({ quick1: true }); assert.ok(back.p.medT > 0);
  for (const run of [d, back]) {
    run.until(() => run.p.medT === 0, 3, 'treatment completes');
    run.until(() => run.s.beat === 'P-T4', 15, 'the following combat task starts');
    assert.equal(run.p.hp, run.p.maxHp); assert.equal(run.p.medkits, 0);
    assert.equal(H5(run, 'boulder').length, 1);
  }
});

test('First aid readies an existing packed kit without issuing a duplicate', () => {
  const d = drive({ stage: 'P-T2' });
  const kit = d.p.pockets[0];
  d.press({ scan: true });
  assert.ok(d.r.bagMove(kit.uid, 0, 0));
  assert.equal(d.p.pockets[0], kit, 'bag moves normally refill the empty pocket immediately');
  // Exercise the entry guard itself with an unsynced packed spare and zero ready kits.
  d.p.pockets[0] = null; kit.at = { x: 0, y: 0, r: 0 }; d.p.inv.push(kit); d.p.medkits = 0;
  d.until(() => d.s.beat === 'P-T3', 20, 'the medical task opens');
  assert.deepEqual(d.p.pockets.filter(Boolean), [kit]); assert.equal(d.p.pockets[0], kit);
  assert.equal(d.p.inv.filter(it => it.kind === 'med').length, 0);
  d.press({ quick1: true }); d.until(() => d.s.beat === 'P-T4', 10, 'the original dose clears the medical task');
  assert.equal(d.p.medkits, 0);
});

test('First aid supplies exactly one ready treatment if the pocket is empty without a treatment receipt', () => {
  const d = drive({ stage: 'P-T2' });
  // Inject missing inventory, not a fake use: inventory loss must not satisfy the lesson.
  d.p.pockets[0] = null; d.r.reweigh();
  d.press({ scan: true }); d.until(() => d.s.beat === 'P-T3', 20, 'the medical task opens');
  d.run(8);
  assert.equal(d.s.beat, 'P-T3'); assert.equal(d.s.facts.healed, undefined);
  assert.equal(d.p.medkits, 1); assert.equal(src(d.s.objective().hint), src(HINTS.med));
  d.press({ quick1: true }); assert.ok(d.p.medT > 0);
  d.until(() => d.s.beat === 'P-T4', 10, 'the replacement treatment admits the pack');
  assert.equal(d.p.hp, d.p.maxHp); assert.equal(d.p.medkits, 0);
  assert.equal(H5(d, 'boulder').length, 1);
});

// ---------- the dialogue speakers (H3) ----------
test('every line goes through raid.say with its speaker and kind; the static comes before the Mayday', () => {
  const d = drive({ stage: 'P-T1', say: true });
  const { s, tp, press } = d;
  for (const w of D.waypoints) { tp(w.x, w.z); d.step(); }
  tp(D.tree.x, D.tree.gap.z0 - 0.5); d.step();
  tp(D.box.x, D.box.z + 1); press({ interact: true }); d.step();
  const said = d.ev((e) => e.t === 'relay').map((e) => [e.speaker, e.kind, src(e.text)]);
  assert.deepEqual(said, [
    ['effect', 'moment', ''],
    ['operator', 'lesson', src(LINES['prologue.t1.mayday'].text)],
    ['relay', 'lesson', src(LINES['prologue.t1.hq_reply'].text)],
  ]);
  // The speaker table, from 2.5.
  const table = Object.fromEntries(Object.entries(LINES).map(([id, l]) => [id, l.speaker + '/' + l.kind]));
  assert.deepEqual(table, {
    'prologue.t1.static': 'effect/moment', 'prologue.t1.mayday': 'operator/lesson', 'prologue.t1.hq_reply': 'relay/lesson',
    'prologue.t2.hq_located': 'relay/lesson', 'prologue.t2.copy': 'operator/moment', 'prologue.t2.self_aid': 'self/moment',
    'prologue.t4.marksman': 'narration/lesson', 'prologue.t5.find_team': 'operator/moment', 'prologue.t6.horde': 'narration/lesson',
    'prologue.t7.helo': 'relay/lesson', 'prologue.t7.copy': 'operator/moment',
  });
  assert.equal(lineHold(LINES['prologue.t1.static']), 2);
  assert.equal(LINES['prologue.t6.horde'].text.touch, 'The noise has drawn the horde. Fight with everything you have to survive. Tap Ultimate to clear the monsters nearby.');
  assert.equal(s.sub, 'd');
});

// The same P-T3 must work for a player who kept the case kit and one who
// treated the wound before the mission. The main walkthrough covers the former.
function reachFirstAid(d) {
  d.tp(D.signal.x, D.signal.z);
  d.press({ scan: true });
  d.until(() => d.s.beat === 'P-T3', 30, 'First aid appears');
}

test('First aid credits early treatment and never asks an empty pocket to heal again', () => {
  const d = drive({ stage: 'P-T2' });
  d.press({ quick1: true });
  assert.ok(d.p.medT > 0); assert.equal(d.p.medkits, 0);
  reachFirstAid(d);
  assert.equal(d.s.objective().hint, null, 'no dead Medkit action after use');
  assert.equal(d.p.medkits, 0, 'no extra supplies once treated');
  d.until(() => d.s.beat === 'P-S1', 7, 'early treatment advances without another input');
  assert.equal(H5(d, 'boulder').length, 1);
});

test('First aid recognizes an actual early treatment even when the case UID remains at full HP', () => {
  const d = drive({ stage: 'P-T2' }), spare = d.r.medkit('stabilizer');
  d.r.stowMedkit(spare); d.r.bagPocket(spare.uid, 0);
  d.press({ quick1: true });
  assert.ok(d.p.medT > 0 && d.r.findCargo('prologue-medkit'));
  d.until(() => d.p.hp === d.p.maxHp, 45, 'the early treatment and ordinary regeneration reach full HP');
  reachFirstAid(d);
  assert.equal(d.r.useMedkit(), false, 'regular healing still refuses at full HP');
  d.until(() => d.s.beat === 'P-S1', 7, 'the spare treated the wound');
  assert.ok(d.r.findCargo('prologue-medkit'), 'the objective did not spend a second kit');
});

test('First aid waits for a treatment that straddles the mission boundary, even with another kit still pocketed', () => {
  const d = drive({ stage: 'P-T2' }), spare = d.r.medkit('standard');
  d.r.stowMedkit(spare); d.r.bagPocket(spare.uid, 0);
  d.tp(D.signal.x, D.signal.z); d.press({ scan: true });
  const at = d.s.lineTimes('prologue.t2.self_aid').start;
  d.until(() => d.r.time >= at - 0.1, 30, 'just before the self-aid beat');
  d.press({ quick1: true });
  d.until(() => d.s.beat === 'P-T3', 1, 'First aid appears');
  assert.ok(d.p.medT > 0); assert.equal(d.s.objective().hint, null);
  d.run(1); assert.ok(d.p.medT > 0); assert.equal(d.s.facts.healed, undefined);
  d.until(() => d.s.beat === 'P-S1', 7, 'one completed treatment counts without requiring full HP');
  assert.ok(d.p.hp < d.p.maxHp && d.r.findCargo('prologue-medkit'));
});

test('First aid supplies one usable kit to an untreated empty inventory without replaying the case', () => {
  const d = drive({ stage: 'P-T2' });
  // Recovery control: inventory cannot prove treatment. Keep the case receipts
  // and remove the payload without ever calling the treatment action.
  const kit = d.r.findCargo('prologue-medkit');
  d.p.pockets[kit.i] = null; d.r.reweigh();
  reachFirstAid(d);
  assert.equal(d.p.medkits, 1);
  assert.deepEqual(uids(d.r), ['prologue-blackbox', 'prologue-medkit']);
  assert.equal(d.s.objective().hint, HINTS.med);
  d.run(5);
  assert.equal(d.p.medkits, 1); assert.equal(d.s.beat, 'P-T3');
  d.press({ quick1: true });
  assert.ok(d.p.medT > 0); assert.equal(d.p.medkits, 0);
  d.until(() => d.s.beat === 'P-S1', 5, 'replacement treatment completes the lesson');
  assert.equal(d.p.hp, d.p.maxHp);
});

test('First aid reuses a carried supply and can issue into a free pocket over a completely full pack', () => {
  for (const hasSpare of [false, true]) {
    const d = drive({ stage: 'P-T2' }); d.tp(D.signal.x, D.signal.z); d.press({ scan: true });
    const { item: issued, i } = d.r.findCargo('prologue-medkit');
    assert.ok(d.r.bagMove(issued.uid, 0, 1));
    assert.equal(d.r.findCargo(issued.uid).where, 'pocket', 'an ordinary bag move readies the spare');
    d.p.pockets[i] = null;
    d.r.reweigh();
    let n = 0;
    while (d.r.addInv({ uid: `ballast-${n++}`, kind: 'loot', name: 'Ballast', value: 0 })) {}
    const cargo = uids(d.r);
    // Unsynchronized inventory boundary: a packed spare and a free pocket. Do
    // not manufacture a second copy merely because the HUD count still says 0.
    if (hasSpare) d.p.inv.push(issued);
    d.until(() => d.s.beat === 'P-T3', 30, 'First aid appears');
    assert.equal(d.p.medkits, 1);
    assert.deepEqual(uids(d.r), [...cargo, issued.uid].sort());
    if (hasSpare) assert.equal(d.p.pockets.find(Boolean), issued);
    d.press({ quick1: true });
    d.until(() => d.s.beat === 'P-S1', 5, 'pocketed treatment completes');
  }
});

// ---------- resume (2.6) ----------
const START_HP = (p) => Math.max(1, Math.floor(p.maxHp * PROLOGUE_START_HEALTH));
const ROWS = {
  'P-T1': { at: () => D.hatch, hp: START_HP, items: [], locked: ['m2', 'scan', 'ult'] },
  'P-T2': { at: () => D.box, near: 1.5, hp: START_HP, items: ['prologue-blackbox', 'prologue-medkit', 'prologue-signal'], locked: ['m2', 'ult'] },
  'P-T3': { at: () => D.box, near: 1.5, hp: START_HP, items: ['prologue-blackbox', 'prologue-medkit'], locked: ['m2', 'ult'] },
  'P-T4': { at: () => D.box, near: 1.5, hp: (p) => p.maxHp, items: ['prologue-blackbox'], locked: ['m2', 'ult'] },
  'P-T6': { at: () => ({ x: D.boulder.x, z: 156.5 }), near: 1, hp: (p) => p.maxHp, items: ['prologue-blackbox'], locked: ['ult'] },
  'P-T7': { at: () => D.mates[2], near: 2, hp: (p) => p.maxHp, items: ['prologue-blackbox'], locked: [] },
  'P-T8': { at: () => ({ x: 152, z: 104 }), near: 0.01, hp: () => 40, items: ['prologue-blackbox', 'prologue-horde-medkit', 'prologue-sample-1', 'prologue-sample-2'], locked: [],
    stage: { beat: 'P-T8', x: 152, z: 104, hp: 40, kit: true } },
};
for (const [row, want] of Object.entries(ROWS)) {
  test('resume at ' + row + ' rebuilds its operator, items and world facts with nothing replayed (2.6)', () => {
    const d = drive({ stage: want.stage ?? row });
    const { r, s, p } = d;
    d.run(1);
    assert.equal(s.beat, row);
    const at = want.at();
    assert.ok(Math.hypot(p.x - at.x, p.z - at.z) <= (want.near ?? 0.01), 'operator at ' + JSON.stringify(at) + ', not ' + [p.x, p.z]);
    assert.equal(Math.round(p.hp), Math.round(want.hp(p)), 'health');
    assert.deepEqual(uids(r), want.items, 'items, once each');
    assert.deepEqual(Object.entries(r.locks).filter(([, v]) => v).map(([k]) => k).sort(), want.locked, 'locks');
    const o = order(row);
    // World facts of the row.
    assert.equal(r.setPieces.case === false, o >= order('P-T2'), 'case open');
    assert.equal(!!r.signalActive && r.setPieces.signalLit === true, o >= order('P-T3'), 'signal point active');
    assert.equal(!!r.boulderBroken && !!r.mistGates?.G1?.open, o >= order('P-T4'), 'boulder broken, G1 open');
    if (row === 'P-T4') assert.ok(s.pack.length === 5 && s.pack.every((e) => !e.dead && e.hp === e.maxHp), 'five fresh monsters at the gap');
    else assert.equal(r.prologuePack, undefined, 'no pack');
    assert.equal(!!r.mistGates?.G2?.open, o >= order('P-T6'), 'mist cleared over the clearing');
    if (row === 'P-T6') assert.deepEqual(r.markers.map((m) => [m.x, m.z]), [[D.mates[0].x, D.mates[0].z]], 'teammate 1 marked, zero revived');
    assert.equal(r.wreckBlown !== undefined && !!r.mistGates?.G3?.open, o >= order('P-T7'), 'wreck burning, G3 open');
    assert.equal(JSON.stringify(r.setPieces.mates), o >= order('P-T7') ? '[true,true,true]' : undefined, 'three revived');
    if (row === 'P-T7') assert.ok(r.prologueHorde.a.length === 8 && r.prologueHorde.a.every((e) => !e.dead), 'wave A at its spawns');
    if (row === 'P-T8') {
      assert.equal(r.prologueHorde, undefined, 'horde dead');
      assert.ok(r.mistGates.G4.open && r.setPieces.lz === true && r.setPieces.helo === 'arrive' && r.groundMarks.pad === true, 'pad lit, helicopter overhead');
    }
    // Nothing replayed: no explosion, no shake, no line, no toast, no item notice; no set-piece
    // event except the task's own entry action (P-T2 sets the signal point down).
    const loud = d.ev((e) => ['explode', 'shake', 'relay', 'toast', 'loot', 'banner'].includes(e.t));
    assert.deepEqual(loud.map((e) => e.t), []);
    assert.deepEqual(d.ev((e) => e.t === 'prologue').map((e) => e.what), row === 'P-T2' ? ['signalPlaced'] : []);
    assert.deepEqual(s.said, []);
    assert.deepEqual(d.saves, [], 'resuming does not write the same checkpoint again');
    // A second grant on top of the rebuild changes nothing.
    if (o >= order('P-T2')) {
      const before = uids(r);
      assert.ok(!s.interactables(r).some((x) => x.key === 'box'), 'no case to take');
      assert.deepEqual(uids(r), before);
    }
  });
}
const order = (b) => PROLOGUE_BEATS.indexOf(b);

test('resume stages: P-T5 resumes as P-T4, a camera as P-C1; numbers are task numbers; P-T8 keeps its record', () => {
  assert.equal(prologueStage('P-T5'), 'P-T4');
  assert.equal(prologueStage('P-C2'), 'P-C1');
  assert.equal(prologueStage(0), 'P-C1');
  assert.equal(prologueStage(null), 'P-C1');
  assert.equal(prologueStage(3), 'P-T3');
  assert.equal(prologueStage('6'), 'P-T6');
  assert.equal(prologueStage(5), 'P-T4');
  assert.equal(prologueStage({ beat: 'P-T8', x: 1, z: 2 }), 'P-T8');
  assert.equal(prologueStage('P-T9'), 'P-C1');
  assert.deepEqual(RESUME_ROWS, ['P-C1', 'P-T1', 'P-T2', 'P-T3', 'P-T4', 'P-T6', 'P-T7', 'P-T8']);
  // A live run saved at P-T4, quit and resumed: no item twice, no line or toast again.
  const live = drive({ stage: 'P-T3' });
  live.press({ quick1: true });
  live.until(() => live.s.beat === 'P-T4', 6, 'to P-T4');
  assert.deepEqual(live.saves, ['P-T4']);
  const back = drive({ stage: live.saves.at(-1) });
  back.run(0.5);
  assert.equal(back.s.beat, 'P-T4');
  assert.deepEqual(uids(back.r), ['prologue-blackbox']);
  assert.deepEqual(back.ev((e) => e.t === 'toast' || e.t === 'relay' || e.t === 'explode'), []);
});

// ---------- idle help (2.2) ----------
test('an idle operator gets the step\'s line again after 20 s and the target highlighted after 45 s', () => {
  const d = drive({ stage: 'P-T1' });
  const { r, s } = d;
  const lines = () => d.ev((e) => e.t === 'relay');
  d.run(IDLE_REPEAT - 0.1);
  assert.equal(lines().length, 0);
  d.run(0.2);
  assert.equal(lines().length, 1, 'the line again at 20 s');
  assert.equal(src(lines()[0].text), src(HINTS.move));
  assert.ok(!r.markers[0].hi && !s.objective().highlight);
  d.run(IDLE_HIGHLIGHT - IDLE_REPEAT - 0.2);
  assert.equal(lines().length, 2, 'and at 40 s');
  assert.ok(!r.markers[0].hi);
  d.run(0.2);
  assert.ok(r.markers[0].hi && s.objective().highlight, 'the target highlighted at 45 s');
  assert.deepEqual([r.markers[0].x, r.markers[0].z], [D.waypoints[0].x, D.waypoints[0].z]);
  assert.match(prologueCardHTML(r), /class="prog hint hi"/);
  // Progress resets it.
  d.tp(D.waypoints[0].x, D.waypoints[0].z); d.step();
  assert.ok(!r.markers[0].hi && !s.objective().highlight);
  // A step with no marker of its own gets its target put up when highlighted (P-T2: the signal point).
  const t2 = drive({ stage: 'P-T2' });
  t2.run(IDLE_HIGHLIGHT + 0.1);
  assert.ok(t2.r.markers?.[0]?.hi);
  assert.deepEqual([t2.r.markers[0].x, t2.r.markers[0].z], [D.signal.x, D.signal.z]);
});

test('P-T6 idle: after 20 s the nearest teammate still down gets a marker', () => {
  const d = drive({ stage: 'P-T6' });
  d.tp(D.mates[0].x + 1, D.mates[0].z); d.press({ interact: true }); d.run(REVIVE_TIME + 0.1);
  assert.equal(d.r.markers, null, 'teammates 2 and 3 carry no marker at first');
  d.run(IDLE_REPEAT + 0.1);
  const near = [1, 2].sort((a, b) => Math.hypot(D.mates[a].x - d.p.x, D.mates[a].z - d.p.z) - Math.hypot(D.mates[b].x - d.p.x, D.mates[b].z - d.p.z))[0];
  assert.deepEqual(d.r.markers.map((m) => [m.x, m.z]), [[D.mates[near].x, D.mates[near].z]]);
});

test('idle help does not repeat a prompt while the step\'s own dialogue plays (P-T1 d)', () => {
  // A dialogue wait has no prompt, so nothing repeats over first contact.
  const t1 = drive({ stage: 'P-T1' });
  for (const w of D.waypoints) { t1.tp(w.x, w.z); t1.step(); }
  t1.tp(D.tree.x, D.tree.gap.z0 - 0.5); t1.step();
  t1.tp(D.box.x, D.box.z + 1); t1.press({ interact: true });
  t1.run(21);
  assert.equal(t1.s.sub, 'd');
  assert.equal(t1.ev((e) => e.t === 'relay' && e.key === 'prologue-line').length, 0, 'no prompt repeated over first contact');
});

// ---------- verbs unlocked as taught (2.2) ----------
test('C does nothing before P-T2, right mouse nothing before P-T5, R nothing before the horde narration; locked slots dim', () => {
  const mash = { scan: true, m2: true, ult: true };
  const t1 = drive({ stage: 'P-T1' });
  t1.run(0.3, mash);
  assert.equal(t1.r.scanFx, null, 'no pulse');
  assert.equal(t1.p.cd.scan || 0, 0, 'no scan cooldown spent');
  assert.equal(t1.ev((e) => e.t === 'scan' || (e.t === 'skill' && (e.slot === 'm2' || e.slot === 'r'))).length, 0, 'no laser, no Barrage');
  assert.ok(!t1.p.channel);
  // The action bar: m2, R and Scan dimmed with the lock glyph; fire, roll and the medkit are not.
  const cls = () => { const set = new Set(); return { set, toggle: (c, on) => (on ? set.add(c) : set.delete(c)), contains: (c) => set.has(c) }; };
  const slot = (name) => ({ dataset: { slot: name }, classList: cls() });
  const slots = { m1: slot('m1'), m2: slot('m2'), s: slot('s'), r: slot('r'), scan: slot('scan'), med: slot('med') };
  const bar = { firstElementChild: slots.m1, querySelector: (q) => (q === '.skill.potion' ? slots.med : slots[q.match(/data-slot="(\w+)"/)[1]]) };
  const root = { classList: cls(), querySelector: (q) => (q === '#skillBar' ? bar : null) };
  const view = new CutsceneView({ body: { append() {} }, createElement: () => ({}) });
  view.showLocks(root, t1.r);
  assert.deepEqual(Object.entries(slots).filter(([, e]) => e.classList.contains('locked')).map(([k]) => k), ['m2', 'r', 'scan']);
  // P-T2: C works (the signal point, or a pulse); right mouse and R still do nothing.
  const t2 = drive({ stage: 'P-T2' });
  t2.run(0.3, mash);
  assert.ok(t2.ev((e) => e.t === 'scan' || e.t === 'toast' || (e.t === 'prologue' && e.what === 'signalLit')).length, 'C answers');
  assert.equal(t2.ev((e) => e.t === 'skill' && (e.slot === 'm2' || e.slot === 'r')).length, 0);
  // P-T6 (after P-T5): right mouse works; R still does not.
  const t6 = drive({ stage: 'P-T6' });
  t6.run(0.3, { m2: true, ult: true });
  assert.ok(t6.ev((e) => e.t === 'skill' && e.slot === 'm2').length, 'the laser fires');
  assert.equal(t6.ev((e) => e.t === 'skill' && e.slot === 'r').length, 0, 'no Barrage');
  // P-T7: R works.
  const t7 = drive({ stage: 'P-T7' });
  t7.run(0.3, { ult: true });
  assert.ok(t7.ev((e) => e.t === 'skill' && e.slot === 'r').length, 'the Barrage');
  view.showLocks(root, t7.r);
  assert.equal(Object.values(slots).filter((e) => e.classList.contains('locked')).length, 0);
  // The medkit key is never locked: it works whenever a kit is in a pocket (2.2).
  assert.equal(t1.r.locks.med, false);
});

// ---------- the card and the hook ----------
test('the lesson card reads "PROLOGUE n/8 · title", the progress line and the prompt; the pause brief too', () => {
  const titles = {};
  for (const row of ['P-T1', 'P-T2', 'P-T3', 'P-T4', 'P-T6', 'P-T7', 'P-T8']) {
    const d = drive({ stage: row }); d.step();
    titles[row] = text(prologueCardHTML(d.r)).replace(/ ▶.*/, '') + ' · ' + src(d.s.objective().title);
  }
  assert.deepEqual(titles, {
    'P-T1': 'PROLOGUE 1/8 · Follow the path', 'P-T2': 'PROLOGUE 2/8 · The temporary signal point', 'P-T3': 'PROLOGUE 3/8 · First aid',
    'P-T4': 'PROLOGUE 4/8 · Open fire', 'P-T6': 'PROLOGUE 6/8 · Rescue your squad', 'P-T7': 'PROLOGUE 7/8 · Hold them off', 'P-T8': 'PROLOGUE 8/8 · Extraction',
  });
  const d = drive({ stage: 'P-T6' }); d.step();
  assert.equal(text(prologueCardHTML(d.r)), 'PROLOGUE 6/8 ▶ Rescue your squad 0/3 teammates Press E beside a downed teammate');
  assert.equal(text(prologueCardHTML(d.r, true)), 'PROLOGUE 6/8 ▶ Rescue your squad 0/3 teammates Tap Use beside a downed teammate');
  assert.equal(text(pauseBriefHTML(HUD_MODES.prologue, d.r)), 'PROLOGUE 6/8 · Rescue your squad 0/3 teammates Press E beside a downed teammate');
  // Cameras have no card.
  const c = drive({ stage: 0, runner: true }); c.step();
  assert.equal(c.s.objective(), null);
});

test('startPrologue builds makePrologue with the checkpoint and the cutscene runner', () => {
  const i = main.indexOf('\n  startPrologue('), body = main.slice(i, main.indexOf('\n  startRaid(', i));
  // PR-F5 adds its authored shots (contract H4: shots: {'P-C1', 'P-C2', 'P-C3', 'P-END'}).
  // PR-O5 passes onComplete: the end card runs after the frame the ending shot ends on.
  assert.match(body, /const script = makePrologue\(\{ stage: stage \?\? \(this\.replaying \? 0 : t\.prologue \?\? 0\), checkpoint, onComplete: \(\) => this\.modeActs\.push\('completePrologue'\), play: \(r, shot\) => this\.cutscene\.play\(r, shot\), shots: PROLOGUE_SHOTS \}\);/);
  assert.ok(!/makePrologueStub/.test(main), 'the stub is no longer used by the game');
});

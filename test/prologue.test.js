// PR-A4: the public contract across the raid, the authored cameras and the saved profile.
// The fixture supplies inputs and a clock. All transitions, grants, waits and saves are production code.
import test from 'node:test';
import { operationFixture } from './operation-fixture.js';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/sim/world.js';
import { PROLOGUE_SEED } from '../src/sim/prologue-world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { prologueRaidOptions } from '../src/sim/prologue-mode.js';
import { makePrologue, LINES } from '../src/sim/prologue.js';
import { Cutscene } from '../src/render/cutscene.js';
import { PROLOGUE_SHOTS } from '../src/render/prologue-shots.js';
import { newProfile, loadProfile, saveProfile, PROFILE_KEY, syncHubTutorial } from '../src/sim/profile.js';
import { prologueReplay, prologueCheckpoint, completePrologue, skipPrologue } from '../src/ui/prologue-flow.js';
import { medSpec } from '../src/sim/meds.js';
import { t } from '../src/i18n/index.js';

const sheet = generateWorld(PROLOGUE_SEED, { prologue: true }), D = sheet.prologueData;
const beats = 'P-C1 P-C2 P-T1 P-T2 P-T3 P-S1 P-T4 P-T5 P-C3 P-T6 P-T7 P-T8 P-END'.split(' ');
const checkpoints = 'P-T1 P-T2 P-T3 P-T4 P-T6 P-T7 P-T8'.split(' ');
const dt = 1 / 32; // 2.5 s and 6 s are exact frame counts.
const xy = ({ x, z }) => [x, z];
const inventory = r => [...r.player.inv, ...r.player.pockets.filter(Boolean)].map(i => i.uid).sort();
const caseItems = ['prologue-blackbox', 'prologue-medkit', 'prologue-signal'];
const receipts = ['prologue-blackbox', 'prologue-communicator', 'prologue-medkit', 'prologue-signal'];
const drops = ['prologue-horde-medkit', 'prologue-sample-1', 'prologue-sample-2'];
const cues = (r, what) => r.events.filter(e => e.t === 'prologue' && e.what === what);
const hasFact = (s, id) => assert.ok(Number.isFinite(s.facts[id]), id);

function start(stage, { observe, ...options } = {}) {
  const scene = { cam: { mode: 'top', yaw: Math.PI } };
  const camera = new Cutscene(scene);
  const script = makePrologue({ stage, shots: PROLOGUE_SHOTS, play: (r, shot) => camera.play(r, shot), ...options });
  const r = new Raid(prologueRaidOptions({ world: sheet, script }));
  const p = r.player;
  scene.world = r.world;
  observe?.(r);
  function frame(input, skip = false) {
    stepRaid(r, dt, { mx: 0, mz: 0, aimX: p.x, aimZ: p.z - 1, ...input });
    Object.assign(scene, { px: p.x, pz: p.z, py: r.world.floorAt(p.x, p.z) });
    camera.update(dt, { skip });
    observe?.(r);
  }
  function until(pred, label, seconds = 32) {
    for (let i = 0; !pred() && i < seconds / dt; i++) frame();
    assert.ok(pred(), `${label} (${script.beat}, ${script.sub})`);
  }
  function skip(id) {
    until(() => camera.shot?.id === id, id);
    frame(); // release the previous hold, then skip before any later cue
    for (let i = 0; i < 1 / dt; i++) frame({}, true);
    assert.equal(camera.skipped, true, `${id} accepted the hold`);
  }
  function place({ x, z }) { Object.assign(p, { x, z }); r.world.place(p); }
  return { r, p, s: script, scene, camera, frame, until, skip, place };
}

function opening(d, skipFirst = true, skipSecond = true) {
  if (skipFirst) d.skip('P-C1');
  d.until(() => d.s.beat === 'P-C2', 'crash shot ends'); hasFact(d.s, 'cam1Done');
  if (skipSecond) d.skip('P-C2');
  d.until(() => d.s.beat === 'P-T1', 'control at hatch');
  assert.deepEqual(xy(d.p), xy(D.hatch)); assert.equal(d.p.face, -Math.PI / 2);
  assert.deepEqual([d.scene.cam.mode, d.scene.cam.yaw, d.scene.cam.free, d.r.cutscene], ['shoulder', 0, null, null]);
  hasFact(d.s, 'controlGiven');
}

function takeCase(d) {
  const { r, s, p, frame, place } = d;
  frame();
  for (const w of D.waypoints) {
    assert.equal(s.sub, 'a'); assert.deepEqual(r.markers.map(xy), [xy(w)]);
    place(w); frame();
  }
  const g = D.tree.gap;
  assert.equal(s.sub, 'b'); place({ x: g.x, z: g.z + 2.95 }); frame();
  assert.equal(s.facts.treePassed, undefined);
  frame({ dodge: true }); d.until(() => !p.dash, 'roll ends');
  assert.ok(p.z < g.z0); hasFact(s, 'treePassed'); assert.equal(s.sub, 'c');
  frame({ interact: true }); assert.equal(s.facts.caseTaken, undefined, 'E outside case reach');
  place(D.box); frame(); assert.deepEqual(inventory(r), []);
  frame({ interact: true }); frame(); hasFact(s, 'caseTaken');
  assert.deepEqual(inventory(r), caseItems); assert.deepEqual(Object.keys(r.prologueGrants).sort(), receipts);
  assert.deepEqual(r.events.filter(e => e.t === 'toast').map(e => t(e.text)),
    ['Communicator', 'Temporary Signal Point', 'Medkit', 'Black Box (quest item)']);
}

function firstAid(d) {
  const { s, r, p, until, frame, place } = d;
  const reply = s.lineTimes('prologue.t1.hq_reply');
  const words = t(LINES['prologue.t1.hq_reply'].text);
  assert.ok(Math.abs(reply.end - reply.start - Math.max(6, words.length * 0.075)) < 1e-8, 'full lesson hold');
  until(() => r.time + dt >= reply.end, 'last frame of HQ reply');
  assert.equal(s.beat, 'P-T1'); assert.equal(s.facts.firstContact, undefined);
  until(() => s.beat === 'P-T2', 'first contact'); assert.ok(s.facts.firstContact >= reply.end);
  place({ x: D.signal.x - 4.01, z: D.signal.z }); frame({ scan: true }); assert.ok(!r.signalActive);
  place({ x: D.signal.x - 4, z: D.signal.z }); frame(); frame({ scan: true });
  assert.equal(r.signalActive, true); assert.equal(r.findCargo('prologue-signal'), null);
  until(() => s.beat === 'P-T3', 'self aid'); hasFact(s, 'signalActive');
  const wound = p.hp; assert.equal(medSpec(p.pockets[0]).time, 2);
  frame({ quick1: true }); assert.ok(p.medT > 0);
  for (let i = 0; p.medT > 0 && i < 5 / dt; i++) {
    assert.equal(s.facts.healed, undefined, 'still applying'); frame();
  }
  assert.ok(p.medT <= 0 && p.hp > wound); frame(); hasFact(s, 'healed');
  until(() => s.beat === 'P-S1', 'boulder'); assert.ok(r.boulderBroken);
  until(() => s.beat === 'P-T4', 'pack arrival'); hasFact(s, 'packArrived');
  assert.ok(s.pack.every(e => e.z >= D.boulder.rect.z1));
}

function clearPack(d) {
  const { r, s, frame, until } = d;
  assert.equal(s.pack.length, 5);
  for (const [i, e] of s.pack.entries()) {
    assert.equal(s.facts.packPinned, undefined); assert.equal(e.hpFloor, e.maxHp / 2);
    // An exact nonlethal dose reaches half without borrowing the missing A1 clamp.
    r.damageEnemy(e, e.hp - e.hpFloor); frame(); assert.equal(e.hp, e.hpFloor); assert.ok(!e.killed);
    if (i < 4) assert.equal(s.beat, 'P-T4');
  }
  hasFact(s, 'packPinned'); until(() => s.beat === 'P-T5', 'laser lesson');
  for (const e of s.pack) {
    assert.equal(s.facts.packDead, undefined); r.killEnemy(e); frame();
  }
  hasFact(s, 'packDead'); assert.deepEqual(r.pickups, []);
  d.skip('P-C3'); assert.equal(r.mistGates.G2.open, true, 'G2 immediately on skip');
  assert.ok(D.gates.G2.cells.every(i => !r.world.grid[i]));
  until(() => s.beat === 'P-T6', 'pan handoff'); hasFact(s, 'mateShown');
}

function rescue(d, order) {
  const { r, s, frame } = d;
  for (const [n, i] of order.entries()) {
    d.place(D.mates[i]); frame(); frame({ interact: true });
    for (let f = 1; f < 2.5 / dt - 1; f++) frame();
    assert.equal(r.squad[i].state, 'downed'); assert.equal(s.facts.threeRevived, undefined);
    assert.equal(r.prologueHorde, undefined); assert.equal(cues(r, 'wreck').length, 0);
    frame(); assert.deepEqual(cues(r, 'mateUp').map(e => e.i), order.slice(0, n + 1));
    assert.equal(r.squad[i].state, 'standing');
  }
  assert.equal(s.facts.threeRevived, r.time); assert.equal(cues(r, 'wreck').length, 1);
  assert.equal(r.events.filter(e => e.t === 'explode' && e.shake === 0.9).length, 1);
  assert.equal(s.said.filter(id => id === 'prologue.t6.horde').length, 1);
  assert.deepEqual(r.prologueHorde.a.map(e => e.kind), Array(8).fill('walker'));
  d.until(() => s.beat === 'P-T7', 'wave A');
}

function collectHorde(d, lastEnemy = false) {
  const { r, s, frame } = d, h = r.prologueHorde;
  for (const e of h.a.slice(0, 3)) r.killEnemy(e);
  frame(); assert.equal(h.b.length, 0);
  r.killEnemy(h.a[3]); frame();
  assert.deepEqual(h.b.map(e => e.kind).sort(), ['skitter','skitter','walker','walker','walker','walker']);
  // Alternate which half of the AND is satisfied first: all drops taken, or all enemies dead.
  for (const e of [...h.a.slice(4, lastEnemy ? -1 : undefined), ...h.b]) { r.killEnemy(e); frame(); }
  assert.deepEqual(h.drops.map(k => k.item.uid), drops);
  assert.ok(h.drops.slice(1).every(k => k.item.key === 'organism-sample' && k.item.value === 0));
  for (let f = 0; f < 1 / dt; f++) frame(); // let the pickups settle
  for (const k of h.drops) {
    assert.equal(s.facts.hordeCleared, undefined);
    d.place(k); frame();
    if (k.item.kind !== 'med') { assert.ok(r.pickups.includes(k), 'sample requires E'); frame({ interact: true }); }
    frame();
    assert.ok(!r.pickups.includes(k), k.item.uid);
  }
  if (lastEnemy) { assert.equal(s.facts.hordeCleared, undefined); r.killEnemy(h.a.at(-1)); frame(); }
  assert.ok([...h.a, ...h.b].every(e => e.killed)); hasFact(s, 'hordeCleared');
  assert.deepEqual(inventory(r), [caseItems[0], ...drops]);
  assert.deepEqual([d.p.xp, d.p.level, d.p.credits, r.choice], [0, 1, 0, null]);
  d.until(() => s.beat === 'P-T8', 'landing zone');
  assert.equal(r.mistGates?.G4?.at, s.log.at(-1).at, 'G4 starts opening at P-T8 entry');
  assert.equal(cues(r, 'gate').filter(e => e.id === 'G4').length, 1);
  d.until(() => r.mistGates.G4.open, 'G4 passable');
}

function extract(d) {
  const { r, s, frame } = d;
  const outside = { x: D.lz.x, z: D.lz.z + D.lz.r + 1 };
  d.place(outside); frame({ interact: true }); assert.equal(cues(r, 'board').length, 0);
  d.place(D.lz); frame(); frame({ interact: true });
  for (let i = 0; i < 2 / dt; i++) frame();
  d.place(outside); frame(); d.place(D.lz);
  for (let i = 0; i < 6 / dt; i++) frame();
  assert.equal(s.beat, 'P-T8', 'leaving cancels the wait; returning requires a fresh E');
  frame({ interact: true });
  for (let f = 1; f < 6 / dt - 1; f++) frame();
  assert.equal(s.beat, 'P-T8'); assert.equal(s.facts.prologueComplete, undefined);
  frame(); hasFact(s, 'prologueComplete'); assert.ok(r.squad.every(m => m.state === 'boarded'));
  d.skip('P-END'); hasFact(s, 'ended');
}

function journey(d) {
  opening(d); takeCase(d); firstAid(d); clearPack(d); rescue(d, [0, 1, 2]); collectHorde(d); extract(d);
  assert.deepEqual(d.s.log.map(l => l.beat), beats);
  assert.deepEqual(d.s.said, ['t1.static', 't1.mayday', 't1.hq_reply', 't2.hq_located', 't2.copy', 't2.self_aid',
    't4.marksman', 't5.find_team', 't6.horde', 't7.helo', 't7.copy'].map(id => 'prologue.' + id));
}

for (const order of [[0,1,2], [0,2,1], [1,0,2], [1,2,0], [2,0,1], [2,1,0]]) {
  test(`revives ${order.map(i => i + 1).join('-')}: third rescue through G4`, () => {
    const d = start('P-T6'); rescue(d, order); collectHorde(d, order[0] === 1);
  });
}

// PR-O5 owns the title DOM and confirmation/keypress tests. Exercise its actual writers at the
// profile boundary here, including same-byte writes, which comparing JSON alone would miss.
function flow({ finished = false, done = false } = {}) {
  const profile = newProfile(), map = new Map(), writes = [];
  profile.tutorial.done = done;
  if (finished) profile.tutorial.prologueDone = profile.tutorial.annex = true;
  const storage = {
    getItem: k => map.get(k) ?? null,
    setItem(k, v) { writes.push(k); map.set(k, v); },
    removeItem(k) { writes.push(k); map.delete(k); },
  };
  const game = { profile, state: 'prologue', replaying: prologueReplay(profile),
    save: () => saveProfile(storage, profile), backdrop() {}, toTitle() { this.state = 'title'; },
    openHub() { if (syncHubTutorial(profile)) this.save(); this.state = 'hub'; },
  };
  game.save(); writes.length = 0;
  return { game, writes, storage, bytes: () => storage.getItem(PROFILE_KEY) };
}
const doc = { getElementById: () => ({}) }; // EndCard's rendering surface, no browser required

function checkResume(stage, row, saved) {
  const d = start(stage), { r, s, p } = d;
  const number = row.startsWith('P-T') ? Number(row.slice(3)) : 0;
  assert.equal(s.beat, row, `reload ${JSON.stringify(stage)}`);
  const at = number <= 1 ? D.hatch : number <= 4 ? D.box : number === 6 ? { x: D.boulder.x, z: 156.5 }
    : number === 7 ? D.mates[2] : saved;
  const distance = Math.hypot(p.x - at.x, p.z - at.z);
  assert.ok(distance <= (number === 7 ? 2 : [2, 3, 4].includes(number) ? 1.5 : 0.001), `position at ${row}: ${distance}`);
  assert.equal(p.hp, number === 8 ? saved.hp : number >= 4 ? p.maxHp : Math.floor(0.15 * p.maxHp));
  const items = number < 2 ? [] : number === 2 ? caseItems : number === 3 ? caseItems.slice(0, 2) : [caseItems[0]];
  const expected = number === 8 ? [...items, ...drops.slice(saved.kit ? 0 : 1)] : items;
  assert.deepEqual(inventory(r), expected, `${row}: exact items`);
  assert.deepEqual(Object.keys(r.prologueGrants ?? {}).sort(), number >= 2 ? receipts : []);
  assert.equal(r.setPieces.case === false, number >= 2);
  assert.equal(!!r.signalActive, number >= 3); assert.equal(!!r.setPieces.signalLit, number >= 3);
  assert.equal(!!r.boulderBroken, number >= 4);
  for (const [id, threshold] of [['G1', 4], ['G2', 6], ['G3', 7], ['G4', 8]]) {
    assert.equal(!!r.mistGates?.[id]?.open, number >= threshold, `${row} ${id}`);
    assert.ok(D.gates[id].cells.every(i => r.world.grid[i] === (number >= threshold ? 0 : 1)), `${row} ${id} collision`);
  }
  assert.deepEqual(s.revived, Array(3).fill(number >= 7));
  assert.deepEqual(r.squad.map(m => m.state), Array(3).fill(number >= 7 ? 'follow' : 'downed'));
  assert.equal(r.wreckBlown !== undefined, number >= 7);
  if (number === 4) {
    assert.equal(s.pack.length, 5);
    assert.deepEqual(s.pack.map(xy), D.packSpawns.map(xy));
    assert.ok(s.pack.every(e => !e.dead && e.hp === e.maxHp));
  } else assert.ok(!r.prologuePack);
  if (number === 7) {
    assert.deepEqual(r.prologueHorde?.a.map(e => e.kind), Array(8).fill('walker'), 'wave A restored');
    assert.equal(r.prologueHorde.b.length, 0);
    assert.ok(r.prologueHorde.a.every(e => !e.dead && D.hordeSpawns.a.some(a => Math.hypot(a.x - e.x, a.z - e.z) < 2.5)));
  } else assert.ok(!r.prologueHorde);
  if (number === 8) { assert.equal(r.setPieces.helo, 'arrive'); assert.equal(r.setPieces.lz, true); }
  d.frame();
  if (number === 0) assert.equal(d.camera.shot.id, 'P-C1');
  else assert.equal(d.camera.shot, null, 'no camera replayed');
  if (number === 1 || number === 6) assert.deepEqual(r.markers.map(xy), [xy(number === 1 ? D.waypoints[0] : D.mates[0])]);
  if (number >= 2) { d.place(D.box); d.frame({ interact: true }); d.frame(); } // retry the original take
  for (let i = 0; i < 1 / dt; i++) d.frame();
  assert.deepEqual(inventory(r), expected); assert.deepEqual(s.said, []); assert.deepEqual(s.saves, []);
  assert.deepEqual(r.events.filter(e => ['relay','toast','loot','banner','explode','shake'].includes(e.t)), []);
  assert.deepEqual(cuesForResume(r), number === 2 ? ['signalPlaced'] : []);
}
const cuesForResume = r => r.events.filter(e => e.t === 'prologue').map(e => e.what);

test('first run: every Done when, skip all four authored cameras and reload each actual saved row', () => {
  const f = flow(), { game } = f, save = prologueCheckpoint(game), records = [];
  let d, ends = 0;
  d = start(0, { checkpoint(at) {
    save(at);
    const row = loadProfile(f.storage).tutorial.prologue; records.push(row.beat ?? row);
    if (at.beat === 'P-T8') assert.deepEqual(row, { beat: 'P-T8', x: d.p.x, z: d.p.z, hp: d.p.hp, kit: !!d.r.findCargo(drops[0]) });
    checkResume(row, row.beat ?? row, at);
  }, onComplete() { ends++; } });
  journey(d); assert.deepEqual(records, checkpoints); assert.equal(ends, 1);
});

for (const [stage, row] of [['P-C1','P-C1'], ['P-C2','P-C1'], ['P-T5','P-T4']]) {
  test(`interruption at ${stage} resumes at ${row}`, () => {
    checkResume(stage, row);
    if (stage === 'P-C1') { opening(start(stage), false, false); opening(start(stage), true, false); }
    if (stage === 'P-C2') opening(start(stage), false, true);
  });
}
test('P-T8 reload keeps spent kit spent and preserves the injury and location', () => {
  const at = { beat: 'P-T8', x: D.mates[0].x, z: D.mates[0].z, hp: 40, kit: false };
  checkResume(at, at.beat, at);
});

test('finished profile: full replay through the end card writes no bytes', () => {
  const f = flow({ finished: true }), before = f.bytes();
  const d = start(0, { checkpoint: prologueCheckpoint(f.game), onComplete: () => completePrologue(f.game, { doc }) });
  journey(d); assert.deepEqual(d.s.saves.map(v => v.beat ?? v), checkpoints);
  assert.equal(f.game.state, 'endCard'); f.game.endCard.press(); assert.equal(f.game.state, 'title');
  assert.deepEqual(f.writes, []); assert.equal(f.bytes(), before); assert.equal(JSON.stringify(f.game.profile), before);
});

for (const action of ['completion', 'skip']) {
  test(`${action} saves no prologue stash or stats and preserves tutorial.done`, () => {
    for (const done of [false, true]) {
      const { game, bytes } = flow({ done }), p = game.profile;
      const before = structuredClone(p);
      const stage = { beat: 'P-T8', x: D.lz.x, z: D.lz.z, hp: 40, kit: true };
      p.tutorial.prologue = stage;
      const d = start(stage, { onComplete: () => completePrologue(game, { doc }) }); game.raid = d.r;
      assert.deepEqual(inventory(d.r), [caseItems[0], ...drops]);
      if (action === 'completion') { extract(d); assert.equal(game.state, 'endCard'); game.endCard.press(); }
      else skipPrologue(game);
      assert.equal(game.state, 'hub');
      // The hub legitimately seeds two cases and one Carapace. Compare with an independent hub
      // entry from the same starting record so even one extra carried sample/stat is visible.
      before.tutorial.prologueDone = before.tutorial.annex = true; syncHubTutorial(before);
      assert.ok(!p.stash.some(i => i.uid.startsWith('prologue-')));
      assert.deepEqual(p.stats, newProfile().stats);
      assert.deepEqual(p, before); assert.deepEqual(JSON.parse(bytes()), before);
      assert.equal(p.tutorial.done, done);
    }
  });
}

function districtMix(r) {
  const h = r.prologueHorde;
  assert.deepEqual([r.world.prologue, r.world.annex], [true, false]);
  assert.deepEqual([r.mode, r.comms, r.jobs.list, r.evts.list, r.clerk.on, r.nest, r.contracts, r.mainline],
    ['prologue', null, [], [], false, null, [], null]);
  assert.deepEqual([r.raidTime, r.nl, r.waveN, !!r.over], [0, 0, 0, false], 'no curfew or horde clock');
  const scripted = new Set([...(r.prologuePack ?? []), ...(h?.a ?? []), ...(h?.b ?? [])]);
  assert.ok(r.enemies.every(e => scripted.has(e) && ['walker', 'skitter'].includes(e.kind) && e.state !== 'civ'), 'only scripted hostiles');
}
test('district mix stays absent through the raid, including pack and horde traffic', () => {
  const d = start(0, { observe: districtMix }); journey(d);
  // Two distinct scripted replies say ‘Copy.’; check order and multiplicity, not a set of text.
  const lines = d.r.events.filter(e => e.t === 'relay' && e.speaker !== 'effect').map(e => t(e.text));
  assert.deepEqual(lines, d.s.said.filter(id => id !== 'prologue.t1.static').map(id => t(LINES[id].text)));
});

// Producer contracts (PR-A1, PR-A2, PR-O2; REPORT-PR-O4.md "For integration" 1-3). PR-A4 wrote them
// skipped on a tip that still ran the PR-O4 stand-ins; X-INT-1 merged the producers, wired them into
// prologue-systems.js and removed the skips. Each now asserts the producer's own fact.

test('Husk maximum health is 48 at every beat', () => {
  const hp = new Map(), encounterHusks = new Map();
  journey(start(0, { observe(r) {
    const beat = r.script.beat;
    for (const e of r.enemies) if (e.kind === 'walker') encounterHusks.set(e.id, e.maxHp);
    if (hp.has(beat)) return;
    const probe = r.spawnEnemy('walker', r.player.x, r.player.z);
    hp.set(beat, probe.maxHp); r.enemies.splice(r.enemies.indexOf(probe), 1);
  } }));
  assert.deepEqual([...hp], beats.map(id => [id, 48]));
  assert.deepEqual([...encounterHusks.values()], Array(5 + 8 + 4).fill(48), 'pack and both horde waves');
});

test('ordinary damage cannot cross the P-T4 half-health floor', () => {
  const { r, s } = start('P-T4'), e = s.pack[0];
  r.damageEnemy(e, e.maxHp * 2);
  assert.deepEqual([e.hp, e.killed === true], [e.maxHp / 2, false]);
});

test('first pack cannot hurt the operator before the laser lesson ends', () => {
  const { r, s, p } = start('P-T4'), e = s.pack[0];
  Object.assign(e, { x: p.x, z: p.z - 1, face: Math.PI / 2, atkAngle: Math.PI / 2 }); r.world.place(e);
  const before = p.hp; r.enemyStrike(e, 1); assert.equal(p.hp, before);
});

test('one marked Piercing Line clears the pinned wedge', () => {
  const { r, s, frame } = start('P-T4');
  for (let i = 0; i < 12 / dt; i++) frame(); // let the bodies settle without moving them
  for (const e of s.pack) r.damageEnemy(e, e.hp - e.hpFloor);
  frame(); assert.equal(s.beat, 'P-T5');
  const middle = s.pack[0];
  for (let i = 0; i < 4 / dt && middle.st.supp < 3 && !middle.killed; i++) frame({ aimX: middle.x, aimZ: middle.z, m1: true });
  assert.equal(middle.st.supp, 3); assert.ok(s.pack.every(e => !e.killed));
  frame({ aimX: middle.x, aimZ: middle.z, m2: true });
  assert.ok(r.lastM2.bursts >= 1 && s.pack.every(e => e.killed)); hasFact(s, 'packDead');
});

test('named kill text uses Unidentified', () => {
  const { r, s } = start('P-T4'), e = s.pack[0];
  // Normal pack kills intentionally have no toast. Exercise the named-text consumer itself.
  e.noDrop = false; e.elite = ['armored']; r.killEnemy(e);
  const notice = r.events.find(ev => ev.t === 'toast' && ev.text?.values?.enemy);
  assert.equal(t(notice.text.values.enemy), 'Unidentified');
});

test('the fourth wave-A kill spawns wave B before the next tick', () => {
  const { r } = start('P-T7'), h = r.prologueHorde;
  for (const e of h.a.slice(0, 4)) r.killEnemy(e);
  assert.deepEqual(h.b.map(e => e.kind).sort(), ['skitter','skitter','walker','walker','walker','walker']);
});

test('case treatment restores the cold-open wound to full in two seconds', () => {
  const { p, frame } = start('P-T3'), spec = medSpec(p.pockets[0]);
  frame({ quick1: true }); for (let i = 0; i < 2 / dt; i++) frame();
  assert.deepEqual([spec.heal, spec.time, p.medT, p.hp], [0.85, 2, 0, p.maxHp]);
});

test('first contact delivers the silent static, Operator and Relay speaker events', () => {
    const d = start('P-T1'); takeCase(d);
    assert.deepEqual(d.r.events.filter(e => e.t === 'relay').map(e => [e.speaker, e.kind]),
      [['effect', 'moment'], ['operator', 'lesson'], ['relay', 'lesson']]);
  });

test('fixed wave-B drops exist at the kill before the script polls', () => {
  const { r, frame } = start('P-T7'), h = r.prologueHorde;
  for (const e of h.a) r.killEnemy(e);
  frame(); for (const e of h.b) r.killEnemy(e);
  assert.deepEqual(h.drops.map(k => k.item.uid), drops);
});

test('the walk-over horde medkit is ready in an empty pocket', () => {
  const d = start('P-T7'); collectHorde(d);
  assert.equal(d.r.findCargo(drops[0])?.where, 'pocket');
});

test('P-T2 shows the scan verb only within four metres with the unspent signal in cargo, even during pulse cooldown', () => {
  const {r,p,place,frame} = start({beat:'P-T2'}), {paint} = operationFixture('prologue');
  const prompt = () => paint(r).scanMarkHint.html;
  place({x:D.signal.x-4.01,z:D.signal.z}); frame(); assert.equal(prompt(),'');
  place({x:D.signal.x-4,z:D.signal.z}); frame(); p.cd.scan = 10;
  assert.match(prompt(),/Temporary Signal Point/);
  const i = p.inv.findIndex(item=>item.uid==='prologue-signal'), [device] = p.inv.splice(i,1);
  assert.ok(device); assert.equal(prompt(),''); p.inv.splice(i,0,device);
  frame({scan:true}); assert.ok(r.signalActive && p.cd.scan>0); assert.equal(prompt(),'');
  r.ops={marks:[{kind:'survey',x:p.x,z:p.z}]}; p.cd.scan=0;
  assert.equal(prompt(),'','a foreign district mark cannot claim prologue input');
});

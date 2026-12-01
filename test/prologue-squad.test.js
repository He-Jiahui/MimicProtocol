import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/sim/world.js';
import { PROLOGUE_SEED } from '../src/sim/prologue-world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { prologueRaidOptions } from '../src/sim/prologue-mode.js';
import { makePrologue } from '../src/sim/prologue.js';
import { mateAt, noteSetPiece, setPieceState } from '../src/render/prologue-props.js';
import { t } from '../src/i18n/index.js';

const sheet = generateWorld(PROLOGUE_SEED, { prologue: true }), D = sheet.prologueData;
const DT = 1 / 32, range = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function start(stage, onComplete) {
  return new Raid(prologueRaidOptions({ world: sheet, script: makePrologue({ stage, onComplete }) }));
}
function frame(r, controls = {}, dt = DT) {
  stepRaid(r, dt, { mx: 0, mz: 0, aimX: r.player.x, aimZ: r.player.z - 1, ...controls });
}
function idle(r, frames) { for (let i = 0; i < frames; i++) frame(r); }
function walk(r, x, z) {
  const p = r.player;
  for (let i = 0; i < 1000; i++) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < 0.05) return;
    const k = 1 / Math.max(d, p.speed * p.loadMul * DT);
    frame(r, { mx: (x - p.x) * k, mz: (z - p.z) * k });
  }
  assert.fail(`Could not walk from (${p.x}, ${p.z}) to (${x}, ${z})`);
}
const cues = (r, what) => r.events.filter(e => e.t === 'prologue' && e.what === what);
const position = (r, x, z) => { Object.assign(r.player, { x, z }); r.world.place(r.player); };

test('from the cold open, walk W1–W3, roll through the closed tree and take the case with one press', () => {
  const r = start(), p = r.player, g = D.tree.gap;
  idle(r, 2); // the two opening camera handoffs (headless skip)
  assert.equal(r.script.beat, 'P-T1');
  for (const q of D.waypoints) walk(r, q.x, q.z);
  assert.equal(r.script.sub, 'b');
  walk(r, g.x, g.z + 2.95);
  const z0 = p.z;
  frame(r, { dodge: true });
  assert.ok(p.dash && p.iframes >= p.dash.t);
  const samples = [];
  while (p.dash) {
    frame(r); samples.push(p.z);
    assert.ok(D.tree.cells.every(i => r.world.grid[i] === 1), 'no frame opens the trunk to walkers or shots');
  }
  assert.ok(samples.some(z => z > g.z0 && z < g.z1), 'intermediate positions inside the trunk');
  assert.ok(Math.abs(z0 - p.z - 5) < 1e-8);
  assert.equal(r.script.sub, 'c');
  walk(r, D.box.x, D.box.z); frame(r, { interact: true });
  assert.ok(r.script.facts.caseTaken > r.script.facts.treePassed);
  assert.deepEqual(r.script.log.map(b => b.beat), ['P-C1', 'P-C2', 'P-T1']);
});

test('walking stops on either face; only the gap-crossing roll of five directions passes', () => {
  const g = D.tree.gap;
  for (const [side, angles] of [[1, [-55, -30, 0, 30, 55]], [-1, [0]]]) {
    for (const angle of angles) {
      const r = start('P-T1'), p = r.player;
      position(r, g.x, g.z + side * 3);
      frame(r, { mz: -side }, 1); // even coarse walking steps stop at the near face
      frame(r, { mz: -side });
      const face = side > 0 ? g.z1 : g.z0;
      assert.ok(Math.abs(p.z - face - side * p.r) < 1e-8, `walking, side ${side}`);
      const hp = p.hp, a = angle * Math.PI / 180;
      frame(r, { dodge: true, aimX: p.x + Math.sin(a), aimZ: p.z - side * Math.cos(a) });
      assert.equal(p.cd.s, 5);
      frame(r, {}, 0.26); // even a whole roll in one simulation step cannot tunnel
      if (!angle) assert.ok((g.z - p.z) * side > 1);
      else {
        assert.ok((p.z - face) * side >= p.r - 1e-8, `bump at ${angle}°`);
        assert.equal(p.hp, hp);
        frame(r, { dodge: true }); assert.equal(p.dash, null);
        walk(r, g.x, g.z + side * 2); idle(r, Math.ceil(p.cd.s / DT));
        frame(r, { dodge: true }); idle(r, 9); assert.ok(p.z < g.z0, 'can retry after cooldown');
      }
    }
  }
});

test('a diagonal line through both ends of the aperture works; the same aim from beyond 3 m bumps', () => {
  const g = D.tree.gap, r = start('P-T1'), p = r.player;
  const cast = () => { frame(r, { dodge: true, aimX: g.x, aimZ: g.z }); idle(r, 9); };
  position(r, g.x - 1, g.z + 3.1); cast(); assert.ok(p.z > g.z1);
  idle(r, Math.ceil(p.cd.s / DT));
  position(r, g.x - 1, g.z + 3); cast(); assert.ok(p.z < g.z0 && p.x > g.x);
});

for (const order of [[0,1,2], [0,2,1], [1,0,2], [1,2,0], [2,0,1], [2,1,0]]) {
  test(`rescue ${order.map(i => i + 1).join('–')}: third completion triggers the wreck, narration and wave A once`, () => {
    const r = start('P-T6');
    for (const [n, i] of order.entries()) {
      const q = D.mates[i], trailX = D.mates[0].x;
      walk(r, trailX, r.player.z); walk(r, trailX, q.z); walk(r, q.x, q.z); frame(r);
      assert.equal(t(r.findInteract().label), 'Revive teammate');
      assert.equal(t(r.prompt.label), 'Dawn Squad: Revive teammate');
      frame(r, { interact: true }); idle(r, 78);
      assert.equal(cues(r, 'mateUp').length, n);
      assert.equal(r.squad[i].state, 'downed');
      assert.equal(r.prologueHorde, undefined);
      const from = r.events.length;
      frame(r); // exactly 80 frames (2.5 s) including the press
      assert.equal(r.squad[i].state, 'standing');
      assert.deepEqual(cues(r, 'mateUp').map(e => e.i), order.slice(0,n+1));
      if (n === 2) {
        assert.equal(r.script.facts.threeRevived, r.time);
        assert.deepEqual(r.events.slice(from).filter(e => e.t === 'prologue' || e.t === 'explode').map(e => e.what || e.t), ['mateUp','wreck','explode','gate']);
        assert.equal(cues(r, 'gate').at(-1).id, 'G3');
        assert.equal(r.script.said.filter(line => line === 'prologue.t6.horde').length, 1);
        assert.equal(r.prologueHorde.a.length, 8);
      }
    }
    frame(r); assert.equal(r.script.beat, 'P-T7');
    // Release O4's combat stand-ins through their ordinary kill/drop callbacks;
    // only the rescue order varies. Every route must produce the same G4 opening.
    const h = r.prologueHorde;
    for (const wave of ['a', 'b']) { for (const e of h[wave]) r.killEnemy(e); frame(r); }
    idle(r, 32);
    for (const drop of h.drops) {
      position(r, drop.x, drop.z); frame(r); frame(r, { interact: true });
    }
    for (let i = 0; i < 1000 && r.script.beat !== 'P-T8'; i++) frame(r);
    assert.equal(r.script.beat, 'P-T8');
    assert.equal(cues(r, 'gate').filter(e => e.id === 'G4').length, 1);
    assert.equal(cues(r, 'heloArrive').length, 1);
    if (order.join('') === '012') {
      // From the horde drops, return through the clearing and walk up the open spur.
      walk(r, D.mates[2].x, r.player.z); walk(r, D.mates[2].x, D.mates[2].z);
      walk(r, D.lz.x, D.mates[2].z); walk(r, D.lz.x, D.lz.z + D.lz.r - 0.1);
      assert.ok(r.squad.every(m => range(m, r.player) <= 6.1), 'all three followed to the pad entrance');
      frame(r, { interact: true }); idle(r, 191);
      assert.equal(r.script.beat, 'P-END'); assert.ok(r.squad.every(m => m.state === 'boarded'));
    }
  });
}

test('leaving revive reach requires a fresh press and all 2.5 seconds; the survivor follows out of the west pocket', () => {
  const r = start('P-T6'), m = r.squad[1], q = D.mates[1];
  position(r, q.x + 2, q.z); frame(r, { interact: true }); idle(r, 56);
  walk(r, q.x + 3, q.z); assert.equal(r.interactKey, null);
  walk(r, q.x + 2, q.z); idle(r, 80); assert.equal(m.state, 'downed');
  frame(r, { interact: true }); idle(r, 78); assert.equal(m.state, 'downed');
  frame(r); assert.equal(m.state, 'standing');
  walk(r, D.mates[0].x, q.z); walk(r, D.mates[0].x, D.mates[0].z);
  idle(r, 32);
  assert.ok(range(m, r.player) >= 4 - 1e-7 && range(m, r.player) <= 6 + 1e-7, `following at ${range(m, r.player)} m`);
  assert.ok(m.phase > 0 && m.state === 'follow');
  assert.equal(mateAt(r, 1).x, m.x);
});

test('a nearby body is absent from combat, scan, blast and kill counts; a hostile round passes through it', () => {
  const r = start('P-T6'), m = r.squad[0], p = r.player;
  position(r, m.x, m.z + 2); frame(r, { scan: true, m1: true });
  assert.ok(r.squad.every(m => !r.enemies.includes(m) && !r.isTarget(m)));
  assert.equal(r.nearestTarget(m.x, m.z, 20), null); assert.equal(r.hostileCount(), 0);
  const scan = r.events.find(e => e.t === 'scan'); assert.deepEqual([scan.humans, scan.links, scan.traces], [0, 0, 0]);
  const hit = []; r.forRadius(m.x, m.z, 14, e => hit.push(e)); assert.deepEqual(hit, []);
  const hp = p.hp;
  r.projectiles.push({ owner: 'enemy', x: m.x, z: m.z - 1, y: r.world.floorAt(m.x, m.z) + 1, vx: 0, vz: 8, r: 0.3, life: 1, dmg: 10 });
  idle(r, 16);
  assert.ok(p.hp < hp, 'the operator behind the survivor takes the hit');
  assert.equal(m.state, 'downed'); assert.equal(r.kills + r.civKills, 0);
  assert.ok(!('hp' in m) && !('weapon' in m) && !('scanned' in m));
});

test('P-T8 restores followers; one press at radius 11 starts boarding, leaving resets the six seconds, only the script completes', () => {
  let ends = 0;
  const lz = D.lz, r = start({ beat:'P-T8', x:lz.x, z:lz.z + lz.r }, () => ends++);
  r.finish = outcome => assert.fail(`ordinary raid finish: ${outcome}`);
  assert.equal(cues(r, 'mateUp').length, 0);
  assert.ok(r.squad.every(m => m.state === 'follow' && r.world.circleFree(m.x,m.z,r.player.r)));
  assert.equal(r.findInteract().type, 'extract');
  frame(r, { interact:true }); assert.equal(cues(r, 'board').length, 1);
  const firstPress = r.time;
  noteSetPiece({ time: r.time }, r, cues(r, 'board')[0]); assert.equal(setPieceState(r).board, r.time, 'resume accepts the later helicopter cue');
  const before = r.squad.map(m => ({ ...m })); idle(r, 3);
  assert.ok(r.squad.every((m,i) => m.state === 'toPad' && range(m,before[i]) > 0 && m.moving));
  idle(r, 92);
  assert.ok(r.time - firstPress < 4 && r.squad.every(m => m.state === 'toPad'), 'nobody boards the airborne helicopter');
  frame(r, { mz:1 }); assert.equal(r.interactKey, null); assert.equal(r.interactT, 0);
  walk(r, lz.x, lz.z + lz.r); idle(r, 192);
  assert.equal(r.script.beat, 'P-T8'); assert.equal(r.squad.some(m => m.state === 'boarded'), false);
  frame(r, { interact:true });
  for (let i = 1; i < 191; i++) {
    frame(r);
    for (const m of r.squad) assert.ok(r.world.circleFree(m.x, m.z, r.player.r - 1e-7));
  }
  assert.equal(r.script.beat, 'P-T8'); assert.equal(ends, 0);
  assert.ok(r.squad.every(m => m.state === 'boarded' && range(m, lz) < 1e-7));
  frame(r); assert.equal(r.script.beat, 'P-END'); assert.equal(ends, 1);
  assert.equal(cues(r,'board').length, 1); assert.equal(cues(r,'liftOff').length, 1); assert.ok(!r.over);
});

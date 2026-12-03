import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { ART, RAID_CARD_PATH } from '../src/render/fx-masks.js';
import { TEXTURE_PATHS } from '../src/render/assets.js';
import { SAMPLED_CUES } from '../src/ui/sound-assets.js';
import { Scene } from '../src/render/scene.js';
import { RANGE_RIM, LANE_RIM } from '../src/render/skill-range.js';
import { CAST } from '../src/render/cast-shapes.js';
import { FX } from '../src/render/vfx.js';
import { Raid } from '../src/sim/raid.js';
import { startBoss, updateBoss, slam } from '../src/sim/boss.js';
import { castSkill } from '../src/sim/skills.js';
import { rosterStrike } from '../src/sim/roster.js';
import { AUTO_CAP } from '../src/sim/data.js';
import { generateWorld, INST_FLOATS, MAT, SHAPE } from '../src/sim/world.js';

const map = generateWorld(192, { annex: true });
map.fillRect(45, 60, 159, 139, 0);
map.setFloor(45, 60, 159, 139, 8);
const site = { x: 100, z: 100, hx: 12, hz: 12, r: 12, y: 8 };
function room(classId = 'rifleman') {
  const r = new Raid({ world: map, mode: 'sandbox', classId, warning: 1.5 }),
    p = r.player;
  Object.assign(p, { x: 100, z: 103, face: 0 });
  r.world.place(p);
  const s = new Scene({ globals: new Float32Array(8192), post: new Float32Array(64), opts: {}, height: 720 });
  s.bindRaid(r);
  const input = { aimX: 106, aimZ: 103, mx: 0, mz: 0 };
  const frame = (dt = 1 / 60) => {
    s.handleEvents(r.events.splice(0));
    const f = s.build(r, input, dt, 1.6);
    const cards = [];
    for (let i = 0; i < f.spriteCount; i++) {
      const c = f.sprites.slice(i * 12, i * 12 + 12);
      if (c[7] >= CAST.gate) assert.ok(c.every(Number.isFinite), 'finite skill card');
      cards.push(c);
    }
    return (kind) => cards.filter((c) => c[7] === kind);
  };
  return { r, p, s, frame, input, cast: (slot) => castSkill(r, slot, input) };
}
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, `${a} vs ${b}`);
const addCount = (r) => r.enemies.filter((e) => e.group === 'boss' && !e.dead).length;
function encounter(roof = false) {
  const q = room();
  startBoss(q.r, roof ? 'finial' : 'works', site);
  const B = q.r.boss;
  B.atkT = B.loomT = 100;
  B.e.speed = 0;
  return { ...q, B };
}
function open(q) {
  q.B.intro = 0;
  q.B.addT = 0;
  updateBoss(q.r, 0.01);
  assert.ok(q.B.portal);
  return q.B.portal;
}
test('boss wave is announced on its floor before any add, then releases the advertised roster through that mouth', () => {
  const q = encounter(),
    { r, frame } = q,
    g = open(q);
  updateBoss(r, g.lead - 0.01);
  const [card] = frame()(CAST.gate);
  assert.ok(card);
  close(card[0], g.x);
  close(card[2], g.z);
  close(card[1], 8.075);
  assert.equal(addCount(r), 0);
  close(g.lead, r.warn(0.85));
  updateBoss(r, 0.02);
  assert.equal(addCount(r), 1);
  updateBoss(r, g.beat);
  assert.equal(addCount(r), 2);
  for (const e of r.enemies.filter((e) => e.group === 'boss')) {
    assert.deepEqual([e.kind, e.fy, e.x, e.z, e.xp, e.credits], ['walker', g.fy, g.x, g.z, 3, 2]);
  }
  updateBoss(r, 0.55);
  assert.equal(q.B.portal, null);
  assert.equal(frame()(CAST.gate).length, 0);
});
test('wave clocks cancel at a notch, a dead hatching cyst or an arena reset, and respect capacity at release', () => {
  const q = encounter(),
    { r, B, frame } = q;
  open(q);
  B.e.hp = B.e.maxHp * 0.69;
  updateBoss(r, 0.01);
  assert.equal(B.portal, null);
  assert.equal(frame()(CAST.nest).length,12);
  updateBoss(r, 3.05);
  assert.equal(addCount(r), 0);
  B.hatchT = 0;
  updateBoss(r, 0.01);
  const g = B.portal;
  assert.ok(g.around);
  g.around.dead = true;
  updateBoss(r, g.lead + 0.31);
  assert.equal(B.portal, null);
  assert.equal(addCount(r), 0);
  const q2 = encounter();
  open(q2);
  q2.p.x += 60;
  updateBoss(q2.r, 2);
  assert.equal(q2.r.boss, null);
  assert.equal(addCount(q2.r), 0);
  assert.equal(q2.frame()(CAST.gate).length, 0);
  const q3 = encounter(),
    g3 = open(q3);
  while (q3.r.hostileCount() < AUTO_CAP) q3.r.spawnEnemy('walker', 95, 103);
  updateBoss(q3.r, g3.life + 0.01);
  assert.equal(addCount(q3.r), 0);
});
test('the roof gate releases Shrikes on the deck, and neither encounter uses blocked or wrong-storey exits', () => {
  const q = encounter(true);
  q.B.intro = 0;
  q.B.e.hp = q.B.e.maxHp * 0.69;
  updateBoss(q.r, 0.01);
  updateBoss(q.r, 3.1);
  const g = open(q);
  updateBoss(q.r, g.lead + 0.01);
  const wing = q.r.enemies.find((e) => e.group === 'boss');
  assert.equal(wing.kind, 'shrike');
  assert.deepEqual([wing.x, wing.z, wing.ay], [g.x, g.z, g.fy]);
  assert.equal(q.frame()(CAST.gate)[0][9], 1);
  const blocked = encounter();
  const mouth = open(blocked);
  blocked.r.world.fillRect(mouth.x - 1, mouth.z - 1, mouth.x + 1, mouth.z + 1, 1);
  updateBoss(blocked.r, mouth.life + 0.01);
  assert.equal(addCount(blocked.r), 0);
  const wrong = encounter(true);
  wrong.B.intro = 0;
  wrong.B.phase = 2;
  wrong.B.addT = 0;
  wrong.r.bossArena.y = 80;
  updateBoss(wrong.r, 0.01);
  assert.equal(wrong.B.portal, undefined);
  assert.equal(addCount(wrong.r), 0);
});
test('a cancelled slam has no release; a committed sector keeps the quills in front of the boss', () => {
  const { r, B, frame } = encounter();
  B.intro = 0;
  slam(r, B);
  B.token++;
  r.updateAreas(3);
  assert.equal(frame()(CAST.facet).length, 0);
  slam(r, B);
  const a = r.areas.at(-1);
  r.updateAreas(3);
  const q = frame()(CAST.facet);
  assert.ok(q.length);
  for (const c of q) {
    const dx = c[0] - a.x,
      dz = c[2] - a.z,
      angle = Math.atan2(dz, dx) - a.angle;
    assert.ok(Math.hypot(dx, dz) < a.r && Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) <= a.half);
    close(c[1], 8.08);
  }
});
test('rail light ends at the traced wall; Latchcut and Switchyard only mark successful casts', () => {
  const rifle = room();
  rifle.r.world.fillRect(110, 100, 111, 107, 1);
  rifle.cast('m2');
  const rail = rifle.r.events.find((e) => e.cast === 'laser');
  assert.ok(rail.x2 <= 110.01);
  const [axis] = rifle.frame()(CAST.flux);
  close(axis[0] + axis[8] * axis[11], rail.x2);
  close(axis[1] + axis[9] * axis[11], rail.y2);
  const blade = room('blade');
  blade.p.momentum = 100;
  assert.equal(blade.cast('m2'), false);
  assert.equal(blade.frame()(CAST.seal).length, 0);
  const mark = blade.r.spawnEnemy('walker', 103, 103);
  blade.cast('m2');
  assert.equal(blade.p.chain.target, mark);
  assert.ok(
    blade
      .frame()(CAST.seal)
      .some((c) => c[0] === mark.x)
  );
  const wing = room('summoner');
  wing.p.radio = 80;
  assert.equal(wing.cast('r'), false);
  assert.equal(wing.frame()(CAST.seal).length, 0);
  wing.r.spawnEnemy('walker', 106, 103);
  wing.cast('r');
  assert.ok(wing.r.wing);
  assert.ok(
    wing
      .frame()(CAST.seal)
      .some((c) => c[0] === 106)
  );
});
test('range rims follow ownership, including a friendly wind-up and two identically colored pools', () => {
  const { r, s, frame } = room();
  const col = [0.1, 0.8, 1], base = { x: 99, z: 100, r: 2.2, life: 1, col };
  const attack = r.enemyBlast(base.x, base.z, base.r, base.life, 10, col, { half: 0.11, angle: -1.8 });
  attack.t = 0.9;
  r.addArea({ ...base, kind: 'tele', x: 102 });
  r.addArea({ ...base, kind: 'pool', x: 104 });
  r.addArea({ ...base, kind: 'pool', x: 106, owner: 'enemy' });
  r.addArea({ ...base, kind: 'wreck', x: 108 });
  s.opts.steady = true;
  const cards = frame(), rims = cards(RANGE_RIM);
  assert.equal(rims.length, 4, 'one rim per live footprint, none for collectible wreckage');
  for (const rim of rims) {
    close(rim[1], 8.09); close(rim[3], base.r);
    const enemy = rim[0] === 99 || rim[0] === 106;
    assert.ok(enemy ? rim[4] > 5 * rim[5] : rim[5] > 5 * rim[4]);
  }
  const sector = rims.find(c => c[0] === 99);
  close(sector[10], attack.angle); close(sector[11], attack.half);
  assert.ok(cards(FX.tell).some(c => c[0] === 99 && c[9] === 1), 'steady inner warning still shows');
  r.updateAreas(1);
  assert.equal(frame()(RANGE_RIM).length, 0);
});

test('the lane rim uses the locked lane origin, heading and dimensions instead of a radial warning', () => {
  const { r, frame } = room();
  const lane = { x: 102, z: 104, ux: 0.6, uz: 0.8, len: 11, hw: 1.4 };
  r.addArea({ kind: 'tele', owner: 'enemy', x: 101, z: 103, r: lane.len, lane, life: 2 });
  const cards = frame(), [rim] = cards(LANE_RIM), [inner] = cards(4);
  assert.equal(cards(RANGE_RIM).length, 0);
  assert.ok(rim[4] > 5 * rim[5]);
  for (const i of [0, 2, 3, 8, 10, 11]) close(rim[i], inner[i]);
  close(rim[1], 8.09);
});

test('Shearwake carries turning cuts between pulses on the operator floor until the storm ends', () => {
  const { r, p, cast, frame } = room('blade');
  r.time = 17.3;
  assert.equal(frame()(FX.sweep).length, 0);
  cast('r');
  const start = frame(), radius = p.storm.k.radius;
  assert.ok(start(CAST.facet).length, 'cast pulse');
  const bearings = start(FX.sweep).map(c => c[10]);
  assert.equal(bearings.length, 3);
  r.time += 0.45;
  p.x += 1.1;
  p.z -= 0.8;
  frame(0.45);
  const between = frame(), cuts = between(FX.sweep);
  assert.equal(between(CAST.facet).length, 0, 'pulse has faded');
  assert.equal(cuts.length, bearings.length);
  for (const [i, c] of cuts.entries()) {
    close(c[0], p.x); close(c[2], p.z);
    assert.ok(c[1] > p.fy && c[1] < p.fy + 1.5 && c[3] <= radius + 1e-5);
    assert.ok(Math.abs(c[10] - bearings[i]) > 0.5 && c[4] > c[6], 'turning rose edge');
  }
  assert.ok(between(1).some(c => Math.abs(c[3] - radius) < 1e-5 && Math.abs(c[0] - p.x) < 1e-5));
  const [rim] = between(RANGE_RIM);
  close(rim[0], p.x); close(rim[2], p.z); close(rim[3], radius);
  assert.ok(rim[5] > 5 * rim[4], 'friendly rim moves with the storm');
  assert.deepEqual(frame()(FX.sweep), cuts, 'raid clock held');
  r.time = p.storm.end - 0.01;
  assert.equal(frame()(FX.sweep).length, 3);
  r.time = p.storm.end;
  assert.equal(frame()(FX.sweep).length, 0);
  assert.equal(frame()(RANGE_RIM).length, 0);
});

test('Shearwake turns the walking operator and held edge through a hop, then restores the ordinary pose', () => {
  const { r, p, s, input, cast } = room('blade');
  p.moving = true; p.animT = 1.2; p.face = 0.7;
  const pose = () => {
    s.counts.fill(0);
    s.drawPlayer(r, 3, input);
    const boxes = s.dyn[SHAPE.BOX];
    for (let i = 0; i < s.counts[SHAPE.BOX] * INST_FLOATS; i += INST_FLOATS) {
      if (boxes[i + 3] === MAT.EMISSIVE && boxes[i + 5] > 0.8) {
        return { yaw: Math.atan2(s.Fw[2], s.Fw[0]), edge: [boxes[i] - p.x, boxes[i + 1], boxes[i + 2] - p.z] };
      }
    }
    assert.fail('missing held blade');
  };
  const ordinary = pose();
  cast('r');
  r.time += 0.25;
  const a = pose();
  r.time += 0.2;
  const b = pose();
  assert.ok(Math.cos(b.yaw - a.yaw) < 0.3, 'body turned');
  assert.ok(Math.hypot(b.edge[0] - a.edge[0], b.edge[2] - a.edge[2]) > 1, 'held blade swept through space');
  p.momentum = 100;
  r.spawnEnemy('walker', p.x + 3, p.z);
  cast('m2');
  r.time = p.chain.due - p.chain.k.spacing / 2;
  const aloft = pose();
  p.chain = null;
  const ground = pose();
  close(aloft.yaw, ground.yaw);
  assert.ok(aloft.edge[1] > ground.edge[1] + 0.45, 'held blade rises with the hop');
  close(p.face, 0.7);
  r.time = p.storm.end;
  assert.deepEqual(pose(), ordinary);
});

test('field kits retain their measured footprints and casts and shields expire independently', () => {
  const q = room('seamwright');
  q.r.fillResource();
  q.cast('m2');
  const trap = q.r.areas.at(-1);
  const seals = () => q.frame()(CAST.seal).filter((c) => c[0] === trap.x && Math.abs(c[3] - trap.r * 0.76) < 0.001);
  q.r.updateAreas(0.4);
  assert.equal(seals().length, 0, 'no seal while the fuse runs');
  assert.equal(q.frame()(RANGE_RIM)[0][9], 1, 'friendly rim stays dashed while arming');
  q.r.updateAreas(0.5);
  assert.equal(seals().length, 1, 'an armed trap shows its seal at the measured footprint');
  assert.equal(q.frame()(RANGE_RIM)[0][9], 0, 'armed rim becomes continuous');
  q.input.aimZ = 107;
  q.cast('m2');
  const next = q.r.areas.at(-1);
  q.r.rSpark.float = () => 0; // due east, across the old trap-to-trap line
  q.r.updateAreas(0.6); q.r.updateAreas(0.03);
  assert.deepEqual([trap.links, next.links], [[], []]);
  const frame = q.frame(), heads = frame(0), streaks = frame(2);
  const fromTo = (c, a, b) => Math.hypot(c[0] - a.x, c[2] - a.z) < 0.05 &&
    Math.hypot(c[0] + c[8] * c[11] - b.x, c[2] + c[10] * c[11] - b.z) < 0.05;
  assert.ok(!streaks.some(c => fromTo(c, trap, next) || fromTo(c, next, trap)), 'no visible chord between the poles');
  const spark = q.r.areas.find(a => a.kind === 'seamSpark' && a.emitterId === next.id);
  assert.ok(spark.x > next.x + 0.2 && spark.z < next.z, 'eastward launch already bends toward the other trap');
  assert.ok(heads.some(c => Math.abs(c[0] - spark.x) < 1e-4 && Math.abs(c[1] - (spark.fy + 0.22)) < 1e-4 &&
    Math.abs(c[2] - spark.z) < 1e-4 && Math.abs(c[3] - spark.r) < 1e-4), 'visible spark at its collision position');
  q.cast('r');
  q.frame();
  q.p.shield = 12;
  q.p.shieldT = 1.5;
  assert.ok(q.frame()(CAST.veil).length && q.frame()(CAST.veil).every((c) => c[3] < 1));
  q.p.shield = 0;
  assert.equal(q.frame()(CAST.veil).length, 0);
  const pen = room('surveyor');
  const held = pen.r.spawnEnemy('dummy', 104, 103, { state: 'static' });
  held.hp = held.maxHp = 1000;
  pen.p.deathMarks = 1;
  pen.cast('r');
  pen.cast('m1');
  const staked = pen.frame();
  assert.equal(staked(CAST.facet).length, 1, 'one seeking dart');
  assert.ok(staked(CAST.seal).some((c) => c[0] === 100 && c[2] === 103), 'the stake seal');
  assert.ok(staked(2).some((c) => c[0] === 100 && c[2] === 103 && c[8] > 0.9), 'a tether line toward the held body');
  const acid = room('toxic');
  acid.cast('s');
  acid.p.dash.onEnd();
  acid.r.updateAreas(0.3);
  const pool = acid.r.areas.at(-1),
    ink = acid.frame();
  assert.ok(ink(FX.slick).some((c) => c[3] === pool.r));
  assert.ok(ink(CAST.fumes).every((c) => c[1] > pool.fy));
  assert.ok(ink(CAST.fumes).length);
  acid.r.updateAreas(6);
  assert.equal(acid.frame()(CAST.fumes).length, 0);
});
test('a voltaic wake follows observed turns and vanishes with the shot; a rime bolt has its own facets', () => {
  const { r, p, frame, s } = room();
  const e = r.spawnEnemy('walker', 89, 103, { elite: ['voltaic'] });
  e.affT = 0;
  r.updateAffixes(e, 0.02, 11);
  assert.equal(frame()(CAST.horizon).length, 0);
  r.timers.pop().fn();
  const orb = r.projectiles[1];
  p.z += 6;
  for (let i = 0; i < 14; i++) {
    r.updateProjectiles(0.045);
    frame();
  }
  const path = s.shotTrails.get(orb);
  assert.ok(path.length >= 4 && path.length <= 8);
  assert.ok(path[0].z < path.at(-1).z);
  const cards = frame();
  assert.ok(cards(CAST.horizon).some((c) => Math.hypot(c[0] - orb.x, c[2] - orb.z) < 0.001));
  r.projectiles.length = 0;
  assert.equal(frame()(CAST.horizon).length, 0);
  const pump = r.spawnEnemy('rimepump', 96, 100);
  pump.atkAngle = 0;
  pump.aimVy = 0;
  rosterStrike(r, pump);
  assert.equal(frame()(CAST.iceBolt).length,3);
});
test('the gravity lens needs a real pull from an equipped magnet; ineligible cargo and other levels stay dark', () => {
  const { r, p, frame } = room();
  assert.ok(r.giveItem('salvage_loop',true));
  r.pickups.push({ id: 701, x: 103, z: p.z, fy: 30, t: 1, amount: 1, kind: 'xp' });
  r.updatePickups(0.01);
  assert.equal(frame()(CAST.horizon).length, 0);
  const k = r.pickups.at(-1);
  k.fy = p.fy;
  r.updatePickups(0.01);
  assert.ok(k.x < 103);
  assert.equal(frame()(CAST.horizon).length, 1);
  k.item = {};
  r.updatePickups(0.01);
  assert.equal(frame()(CAST.horizon).length, 0);
  delete k.item;
  r.removeItem('salvage_loop');
  r.updatePickups(0.01);
  assert.equal(frame()(CAST.horizon).length, 0);
});

test('a movement cast leaves ribbons only behind the distance actually covered; breaking a shield produces one release', () => {
  const { r, p, frame, cast } = room('rifleman');
  cast('s');
  assert.equal(frame()(CAST.flux).length, 0);
  r.movePlayer(0.06, { mx: 0, mz: 0 }, 1);
  const cards = frame()(CAST.flux);
  assert.equal(cards.length, 2);
  for (const c of cards) {
    assert.ok(c[0] >= p.dash.x0 - 0.001);
    close(c[0] + c[8] * c[11], p.x);
  }
  p.invuln = false;
  p.iframes = 0;
  p.shield = 12;
  p.shieldT = 1;
  p.dr = 0;
  r.damagePlayer(5, p.x - 1, p.z);
  assert.equal(r.events.filter((e) => e.t === 'wardBreak').length, 0);
  r.damagePlayer(8, p.x - 1, p.z);
  r.damagePlayer(1, p.x - 1, p.z);
  assert.equal(r.events.filter((e) => e.t === 'wardBreak').length, 1);
  assert.ok(frame()(CAST.facet).length > 0);
  assert.equal(p.shield, 0);
});


test('a live marker selects the packed cinder cell in flight and the impact sample on landing', async () => {
  const q = room('summoner');
  assert.ok(TEXTURE_PATHS.includes(RAID_CARD_PATH));
  const webp = await readFile(new URL('../' + RAID_CARD_PATH, import.meta.url));
  assert.equal(webp.toString('ascii', 8, 12), 'WEBP');
  q.cast('m1');
  const shell = q.r.projectiles.at(-1);
  close(shell.T, .42); close(q.p.cd.m1, .62); close(shell.h, 3.2);
  q.r.updateProjectiles(.15);
  const before = [shell.x, shell.y, shell.z, shell.life, q.p.reserve, q.p.cd.m1];
  const [body] = q.frame()(CAST.globule);
  assert.equal(body[10], ART.cinder);
  for (const [i,v] of before.slice(0,3).entries()) close(body[i], v);
  assert.deepEqual([shell.x, shell.y, shell.z, shell.life, q.p.reserve, q.p.cd.m1], before);
  q.r.updateProjectiles(.28);
  const impact = q.r.events.find(e => e.t === 'explode');
  assert.equal(impact.r, 3);
  assert.ok(q.r.events.some(e => e.t === 'sfx' && SAMPLED_CUES[e.name]?.file.endsWith('/explosionCrunch_000.ogg')));
  const cards = q.frame();
  assert.equal(cards(CAST.globule).length, 0); assert.ok(cards(FX.flash).length);
});

test('Offset Break draws a friendly warning at the marked footprint until detonation', () => {
  const q = room('surveyor'), e = q.r.spawnEnemy('dummy', 104, 103, { state: 'static' });
  e.st.offsetMark = true; q.p.readerMarks = [e]; q.cast('m2');
  e.x += 6; q.r.updateAreas(0.49);
  const rim = q.frame()(RANGE_RIM).find(c => c[0] === 104 && c[2] === 103);
  assert.ok(rim && rim[3] === 5 && rim[5] > 5 * rim[4]);
  q.r.updateAreas(0.01); assert.ok(q.r.events.some(e => e.t === 'explode' && e.x === 104 && e.r === 5));
  assert.equal(q.frame()(RANGE_RIM).length, 0);
});


test('Fuse Tack sends a radial wheel of sparks across its footprint on the trigger and repeat', () => {
  const q = room('seamwright'); q.cast('m2'); const trap = q.r.areas.at(-1);
  const e = q.r.spawnEnemy('dummy', trap.x, trap.z, { state: 'static' }); e.hp = 1000;
  for (const dt of [0.8, 2]) {
    q.r.updateAreas(dt); q.frame(0.2);
    const spokes = q.frame()(CAST.flux);
    assert.equal(spokes.length, 10);
    assert.ok(spokes.every(c => Math.hypot(c[0] - trap.x, c[2] - trap.z) < trap.r && c[11] > 1));
    assert.ok(spokes.some(c => c[0] < trap.x) && spokes.some(c => c[0] > trap.x));
    q.frame(0.5);
  }
});

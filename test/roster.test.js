import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { generateWorld, INST_FLOATS } from '../src/sim/world.js';
import { heightYard, heightYardEdges } from '../src/sim/height.js';
import { updateHorde } from '../src/sim/horde.js';
import { ENEMIES, ELITE_HP, HOSTILE_CAP, SCAN_RANGE } from '../src/sim/data.js';
import { Scene } from '../src/render/scene.js';
import zh from '../src/i18n/zh-CN.js';

const kinds = ['coilwick', 'slabback', 'buffer', 'rimepump', 'bellows', 'spindle'];
const DT = 1 / 60, idle = { mx: 0, mz: 0, aimX: 100, aimZ: 90 };
const city = generateWorld(20261125), yard = generateWorld(7, { annex: true });
yard.fillRect(41, 61, 159, 139, 0);
function place(r, b, x, z) { b.x = x; b.z = z; r.world.place(b); }
function setup(world = yard, opts = {}) {
  const r = new Raid({ world, seed: 19, mode: 'sandbox', ...opts });
  place(r, r.player, 100, 100); r.player.crit = 0; return r;
}
function until(r, condition, seconds = 8) {
  for (let i = 0; i < seconds * 60; i++) { stepRaid(r, DT, idle); if (condition()) return; }
  assert.fail(`condition not reached in ${seconds} seconds`);
}
function shot(r, e, aimY, damage = 9) {
  const p = r.player, dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz), hp = e.hp;
  r.lastInput = { ...idle, aimX: e.x, aimZ: e.z, aimY, aimLine: true };
  r.fireBullet(p.x, p.z, dx / d, dz / d, { dmg: damage });
  for (let i = 0; i < 40; i++) r.updateProjectiles(DT);
  return hp - e.hp;
}

test('ordinary street waves spawn all six kinds without a roost, event or scripted pack', () => {
  const r = new Raid({ world: city, seed: 52 }), p = r.player;
  const at = city.containers.find((c) => c.zone === 4 && !c.indoor);
  place(r, p, at.x, at.z); r.zone = 4; r.computeField(); r.pressT = 120;
  r.surgeT = r.eliteT = r.titanT = Infinity;
  const seen = new Set();
  for (let i = 0; i < 70 && seen.size < kinds.length; i++) {
    r.dirT = r.waveT = 0; updateHorde(r, DT);
    for (const e of r.enemies) if (r.isHostile(e)) { if (kinds.includes(e.kind)) seen.add(e.kind); e.dead = true; }
  }
  assert.deepEqual([...seen].sort(), [...kinds].sort());
});

test('Scan Pulse promotes two in three eligible catches, preserves wounds and never promotes excluded bodies', () => {
  const r = setup(), { x, z } = r.player;
  r.world.fillRect(101, 97, 102, 103, 1); // the pulse, unlike gunfire, passes a wall
  const elite = r.spawnEnemy('slabback', x + 4, z, { elite: ['armored'] });
  const original = [elite.hp, elite.maxHp, elite.dmg, elite.plate, elite.xp];
  const skip = [r.spawnEnemy('spindle', x + SCAN_RANGE + 0.01, z), ...['titan', 'mite', 'cyst', 'sac', 'dummy', 'matron'].map((k) => r.spawnEnemy(k, x + 4, z)),
    ...['civ', 'patient', 'flee'].map((state) => r.spawnEnemy('walker', x + 4, z, { state, isMimic: false })),
    Object.assign(r.spawnEnemy('buffer', x + 2, z), { dead: true }), Object.assign(r.spawnEnemy('buffer', x + 4, z), { decoyT: 2 })];
  const crowd = Array.from({ length: 360 }, (_, i) => {
    const e = r.spawnEnemy(kinds[i % kinds.length], x + SCAN_RANGE, z, { state: i % 2 ? 'revealing' : 'hunt' });
    e.hp = e.maxHp * 0.25; return e;
  });
  const lurkers = Array.from({ length: 12 }, () => r.spawnEnemy('walker', x + 4, z, { state: 'disguised' }));
  r.doScan();
  const promoted = crowd.filter((e) => e.elite);
  assert.ok(promoted.length >= 207 && promoted.length <= 273, `seeded promotions: ${promoted.length}/360`);
  assert.ok(crowd.every((e) => e.outlineT > 0) && promoted.every((e) => e.hp === e.maxHp * 0.25));
  assert.deepEqual(new Set(promoted.map((e) => e.kind)), new Set(kinds));
  assert.ok(skip.every((e) => !e.elite)); assert.equal(skip[0].outlineT, 0);
  assert.deepEqual([elite.hp, elite.maxHp, elite.dmg, elite.plate, elite.xp], original);
  assert.ok(lurkers.some((e) => e.elite));
  assert.ok(lurkers.every((e) => r.damageEnemy(e, 200) === 0 && e.state === 'disguised' && e.hp === e.maxHp && e.linkT > 0));
  const scan = r.events.find((e) => e.t === 'scan');
  assert.equal(scan.promoted, promoted.length + lurkers.filter((e) => e.elite).length);
});

test('local danger, sector Intel and night only add affixes, including on a guaranteed pack leader', () => {
  const points = [1, 2, 3, 4].map((z) => city.containers.find((c) => c.zone === z));
  function rolls(i, sector = 0, nl = 0) {
    const at = points[i], r = setup(city, { sectors: { [city.styleAt(at.x, at.z)]: sector } }); r.nl = nl;
    return Array.from({ length: 150 }, () => {
      const a = r.rollAffixes(false, at); assert.equal(new Set(a).size, a.length); return a.length;
    });
  }
  const calm = rolls(0), hot = rolls(2), core = rolls(3), secured = rolls(3, 3), late = rolls(3, 3, 1);
  assert.ok(calm.every((n) => n === 1) && hot.every((n) => n === 2));
  const thirds = (v) => v.filter((n) => n === 3).length;
  assert.ok(thirds(core) > 30 && thirds(secured) > thirds(core) && thirds(late) === late.length);
  assert.ok(core.every((n, i) => n <= secured[i] && secured[i] <= late[i]));
  const r = setup(city), at = points[2]; place(r, r.player, points[0].x, points[0].z);
  const [m] = r.spawnPack(at.x, at.z, ['walker'], { elite: true, spread: 0 });
  assert.equal(m.elite.length, 2, 'the pack uses its own Hot sector, not the distant operator');
  assert.ok(Math.abs(m.maxHp - ENEMIES.walker.hp * r.scaleAt('walker', m.x, m.z).hpMul * ELITE_HP) < 1e-8);
});

test('Voltaic and Hivebound both fire on one elite; its brood respects the existing hostile cap', () => {
  const r = setup(), e = r.spawnEnemy('slabback', 109, 100, { elite: ['voltaic', 'hivebound', 'armored'] });
  while (r.hostileCount() < HOSTILE_CAP - 1) r.spawnEnemy('mite', 120, 110);
  e.affT = e.hiveT = 0; r.updateAffixes(e, DT, 9);
  assert.equal(r.hostileCount(), HOSTILE_CAP); assert.equal(e.hiveKids, 1);
  until(r, () => r.projectiles.some((pr) => pr.kind === 'orb'), 2);
  const orbs = r.projectiles.filter((pr) => pr.owner === 'enemy' && pr.kind === 'orb' && pr.seek);
  assert.equal(orbs.length, 3);
  for (const orb of orbs) assert.equal(orb.dmg, e.dmg * 0.2);
  e.hiveT = 0; r.updateAffixes(e, DT, 9);
  assert.equal(e.hiveKids, 1);
});

test('Coilwick relays a warned arc through a living packmate; moving or killing the relay breaks the hit', () => {
  for (const response of ['stand', 'evade', 'break']) {
    const r = setup(), p = r.player, hp = p.hp;
    const via = r.spawnEnemy('slabback', 106, 100); via.stunT = 10;
    const e = r.spawnEnemy('coilwick', 115, 100); e.atkCd = 0;
    const civ = r.spawnEnemy('walker', 100.3, 100, { state: 'civ', isMimic: false }); civ.waitT = 10;
    until(r, () => e.windupT > 0); assert.equal(e.arcVia, via);
    assert.ok(r.areas.some((a) => a.src === e && a.x === 100 && a.z === 100));
    if (response === 'evade') place(r, p, 100, 103);
    if (response === 'break') r.damageEnemy(via, 1e6);
    until(r, () => e.mode === 'recover');
    assert.equal(p.hp < hp, response === 'stand'); assert.equal(civ.hp, civ.maxHp);
    if (response === 'stand') assert.ok(r.events.some((v) => v.t === 'beam' && v.x === via.x && v.x2 === 100));
  }
});

test('Slabback has a flank and a recovery opening; the Buffer Ram only shoves on contact and stops at walls', () => {
  const r = setup(), s = r.spawnEnemy('slabback', 109, 100); s.face = Math.PI;
  assert.equal(r.damageEnemy(s, 10), 5.5);
  assert.equal(r.damageEnemy(s, 10, { fx: 111, fz: 100 }), 10);
  s.mode = 'recover'; assert.equal(r.damageEnemy(s, 10), 10);
  for (const response of ['open', 'wall', 'dodge']) {
    const r = setup(), p = r.player, e = r.spawnEnemy('buffer', 98.3, 100);
    e.atkCd = 0; if (response === 'wall') r.world.fillRect(102, 97, 103, 103, 1);
    until(r, () => e.windupT > 0); if (response === 'dodge') p.iframes = 2;
    until(r, () => e.mode === 'recover');
    for (let i = 0; i < 18; i++) stepRaid(r, DT, idle);
    if (response === 'dodge') assert.equal(p.x, 100);
    else if (response === 'wall') assert.ok(p.x > 101 && p.x <= 102 - p.r + 1e-8);
    else assert.ok(Math.abs(p.x - 102.16) < 1e-6);
  }
});

test('Rime Pump locks a firing lane; a connecting pellet slows and a sidestep avoids it', () => {
  for (const evade of [false, true]) {
    const r = setup(), p = r.player, e = r.spawnEnemy('rimepump', 109, 100); e.atkCd = 0;
    until(r, () => e.windupT > 0);
    assert.ok(r.areas.some((a) => a.src === e && a.half > 0));
    if (evade) place(r, p, 100, 103);
    until(r, () => r.projectiles.some((pr) => pr.src === e));
    for (let i = 0; i < 60; i++) stepRaid(r, DT, idle);
    assert.equal(p.slowT > 0, !evade); assert.equal(p.hp < p.maxHp, !evade);
  }
});

test('Bellows Ray drops a real shell on the marked floor; level fire misses at cruise but kills on the low pass', () => {
  const r = setup(yard, { warning: 1.8 }), p = r.player, e = r.spawnEnemy('bellows', 106, 100);
  const civ = r.spawnEnemy('walker', 110, 110, { state: 'civ', isMimic: false }); civ.waitT = 20;
  const hp = p.hp;
  until(r, () => e.windupT > 0);
  assert.equal(e.windupMax, ENEMIES.bellows.windup * 1.8);
  assert.ok(r.areas.some((a) => a.src === e && a.x === p.x && a.z === p.z));
  assert.equal(shot(r, e, 1.3), 0, 'level fire passes below the cruising body');
  assert.ok(shot(r, e, r.aimHeightOf(e)) > 0, 'a deliberately raised shot reaches the same body');
  until(r, () => r.projectiles.some((pr) => pr.kind === 'lob'));
  place(r, civ, p.x, p.z); // inside the blast, clear of the preceding deliberate shot
  const shell = r.projectiles.find((pr) => pr.kind === 'lob');
  assert.equal(shell.T, 0.8); assert.ok(shell.y > 9 && shell.x1 === p.x && shell.z1 === p.z);
  for (let i = 0; i < 20; i++) stepRaid(r, DT, idle);
  assert.ok(shell.y < shell.ya && shell.y > shell.yb); assert.equal(p.hp, hp);
  until(r, () => p.hp < hp); assert.equal(civ.hp, civ.maxHp); assert.equal(civ.state, 'civ');
  place(r, civ, 110, 110);
  until(r, () => e.ay < 1.55);
  assert.ok(shot(r, e, 1.3, 1000) > 0 && e.dead);
});

test('a released bomb stays on its mark after the Ray dies; an operator who steps away takes no damage', () => {
  const r = setup(), p = r.player, hp = p.hp, e = r.spawnEnemy('bellows', 106, 100);
  until(r, () => e.windupT > 0);
  const { x, z } = e.dropMark;
  place(r, p, x, z + 4);
  until(r, () => r.projectiles.some((pr) => pr.kind === 'lob'));
  r.damageEnemy(e, 1e4); assert.ok(e.dead);
  until(r, () => r.events.some((v) => v.t === 'explode' && v.x === x && v.z === z));
  assert.equal(p.hp, hp);
});

test('Spindle Kite slows on its warned low pass; both fliers cross a parapet and descend even when denied an attack', () => {
  const r = setup(), p = r.player, kite = r.spawnEnemy('spindle', 105, 100);
  until(r, () => kite.windupT > 0); assert.equal(kite.mode, 'skim'); assert.ok(kite.ay <= 2);
  assert.ok(r.areas.some((a) => a.src === kite)); until(r, () => p.sapT > 0);
  const world = generateWorld(7, { annex: true }); world.fillRect(41, 61, 159, 139, 0);
  heightYard(world, 100, 80); heightYardEdges(world, 100, 80);
  for (const kind of ['bellows', 'spindle']) {
    const r = setup(world); place(r, r.player, 110.5, 89.5);
    const e = r.spawnEnemy(kind, 110.5, 108); e.atkCd = Infinity;
    let prev = e.ay, crossed = false, exposed = false;
    for (let i = 0; i < 900; i++) {
      stepRaid(r, DT, idle);
      assert.ok(Math.abs(e.ay - prev) < 0.07, 'air height changes continuously across the ledge'); prev = e.ay;
      if (e.fy === 4) crossed = true;
      if (e.mode === 'skim' && e.fy === 4 && e.ay < 5.6) exposed = true;
    }
    assert.ok(crossed && exposed, kind);
  }
});

test('new enemy bodies emit finite meshes at their simulation height and have localized names', () => {
  const r = setup(), scene = new Scene({ opts: {}, globals: new Float32Array(8192) });
  scene.world = r.world; scene.by = 0;
  for (const kind of kinds) {
    const e = r.spawnEnemy(kind, 102, 100); scene.counts.fill(0);
    if (e.flier) e.ay = 7;
    scene.drawEnemy(e, 1.2);
    assert.ok(scene.counts.reduce((a, b) => a + b) >= 8, kind);
    for (let j = 0; j < scene.counts.length; j++) {
      const data = scene.dyn[j].subarray(0, INST_FLOATS * scene.counts[j]);
      assert.ok(data.every(Number.isFinite), kind);
      if (e.flier) for (let o = 1; o < data.length; o += INST_FLOATS) assert.ok(data[o] >= 6.8, 'no parts left on the ground');
    }
    assert.match(zh[ENEMIES[kind].name], /\p{Script=Han}/u);
  }
});

test('Buffer contact injects momentum on the locked bearing, then brakes to rest over 2.16 m', () => {
  const r = setup(), p = r.player, e = r.spawnEnemy('buffer', 100, 98.3);
  e.atkAngle = Math.PI / 2;
  r.enemyStrike(e, 1.7);
  assert.equal(p.z, 100);
  assert.ok(Math.abs(p.shove[0].speed - 18) < 1e-9);
  r.movePlayer(0.12, idle, 0);
  assert.ok(Math.abs(p.z - 101.62) < 1e-9);
  r.movePlayer(0.4, idle, 0);
  assert.ok(Math.abs(p.z - 102.16) < 1e-9);
  assert.equal(p.shove, null);
  assert.equal(p.x, 100);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { generatePrologue } from '../src/sim/prologue-world.js';
import { prologueRaidOptions } from '../src/sim/prologue-mode.js';
import { spawnProloguePack, unlockPrologueLine, startPrologueHorde } from '../src/sim/prologue-combat.js';
import { castSkill } from '../src/sim/skills.js';
import { overhead } from '../src/sim/lurkers.js';
import { t } from '../src/i18n/index.js';

const sheet = generatePrologue(), dt = 1 / 30;
const raid = (seed = 1) => new Raid({ ...prologueRaidOptions({ world: sheet }), seed });
function open(r, ...banks) {
  for (const bank of banks) for (const i of bank.cells) r.world.grid[i] = 0;
}
function place(r, body, x, z) { Object.assign(body, { x, z }); r.world.place(body); }
function aim(at, keys) { return { mx: 0, mz: 0, aimX: at.x, aimZ: at.z, ...keys }; }
function step(r, seconds, input) { for (let i = 0; i < Math.round(seconds / dt); i++) r.step(dt, input); }
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('P-S1 through P-T5: real rifle fire pins the wedge, then one marked line clears it across the glade', (trial) => {
  const glade = [[150,189], [141,175], [150,175], [159,175], [150,184], [141,191], [159,191], [143,184], [157,183], [153,188]];
  const misses = [];
  for (const [seed, [x, z]] of glade.entries()) {
    const r = raid(seed + 21), d = r.world.prologueData;
    open(r, d.boulder, d.gates.G1); place(r, r.player, x, z);
    const pack = spawnProloguePack(r), middle = pack[0];
    assert.equal(pack.length, 5);
    for (const [i, e] of pack.entries()) {
      assert.equal(dist(e, d.packSpawns[i]), 0);
      assert.deepEqual([e.kind, e.state, e.harmless, e.hp, e.hpFloor, e.noDrop, e.xp, e.credits], ['walker', 'hunt', true, 48, 24, true, 0, 0]);
    }
    step(r, 12);
    assert.ok(Math.abs(dist(r.player, middle) - 10) < 0.1, `stand-off at ${x},${z}`);
    for (const e of pack) {
      assert.ok(r.world.circleFree(e.x, e.z, e.r * 0.8));
      for (const other of pack) assert.ok(dist(e, other) <= 2.2, `spread at ${x},${z}`);
      for (let n = 0; n < 120 && e.hp > 24; n++) r.step(dt, aim(e, { m1: true }));
      assert.equal(e.hp, 24, `rifle pins slot ${e.packSlot} at ${x},${z}`);
    }
    r.step(dt, aim(middle, { m2: true })); // even a laser during T4 obeys the floor
    assert.ok(pack.every(e => !e.dead && e.hp === 24));
    step(r, 5.1); // let marks expire and the free cast recover
    unlockPrologueLine(pack);
    for (let n = 0; n < 70 && middle.st.supp < 3; n++) r.step(dt, aim(middle, { m1: true }));
    assert.equal(middle.st.supp, 3);
    // Rifle rounds pierce a second target. Isolate the acceptance case:
    // one three-stack centre, with no bonus burst from a neighbour.
    for (const e of pack.slice(1)) e.st.supp = e.st.suppT = 0;
    r.step(dt, aim(middle, { m2: true }));
    assert.ok(r.lastM2.bursts === 1 && r.lastM2.hits < 5, `single burst required at ${x},${z}`);
    if (!pack.every(e => e.killed)) misses.push([x, z]);
    assert.deepEqual(r.pickups, []);
  }
  trial.diagnostic(`${glade.length - misses.length}/${glade.length} single-mark clears`);
  assert.ok(misses.length <= 1, `misses: ${JSON.stringify(misses)}`);
});

test('H6: even at its floor a harmless Husk staggers, but cannot hurt the operator', () => {
  const r = raid(), p = r.player, e = r.spawnEnemy('walker', p.x, p.z - 1);
  e.harmless = true; e.hpFloor = 24; e.face = Math.PI / 2;
  const hp = p.hp;
  r.enemyStrike(e, 1); assert.equal(p.hp, hp); assert.equal(r.hits, 0);
  e.harmless = false; r.enemyStrike(e, 1); assert.ok(p.hp < hp, 'same strike lands normally');
  assert.equal(r.damageEnemy(e, 999), 24);
  e.stunT = 0; e.windupT = 0.3;
  assert.equal(r.damageEnemy(e, 12), 0);
  assert.equal(e.hp, 24); assert.ok(e.stunT > 0); assert.equal(e.windupT, 0);
  assert.equal(e.dead, false);
  // An allowed but nonfatal hit can already have crossed the floor. A later
  // blocked source must neither finish the body nor heal it back to 24.
  e.floorExcept = new Set(['piercingLine']); r.damageEnemy(e, 6, { source: 'piercingLine' });
  assert.equal(r.damageEnemy(e, 999), 0); assert.equal(e.hp, 18);
});

test('H6: Barrage, Venom, summons, ordinary skill bursts and a roll refund never bypass the floor', () => {
  const r = raid(), p = r.player;
  place(r, p, 150, 188);
  const target = r.spawnEnemy('walker', 150, 181, { state: 'static' });
  target.hpFloor = 24; target.floorExcept = new Set(); unlockPrologueLine([target]);
  step(r, 1.2, aim(target, { ult: true }));
  assert.equal(p.channel.kind, 'barrage'); assert.equal(target.hp, 24);
  step(r, 3.5, aim(target));
  for (const kind of ['venom', 'summon', 'skill', 'direct']) {
    target.hp = 35;
    if (kind === 'venom') { target.st.venom = 40; target.st.venomT = 1; r.updateDots(1); }
    else if (kind === 'summon') { target.st.venom = 0; p.face=-Math.PI/2;r.addSummon('sentry', p.x, p.z, 2); step(r, 2.5, aim(target)); }
    else if (kind === 'direct') r.damageEnemy(target, 99, { carBlast: true });
    else r.playerHit(target, 99, kind, { noProc: true, m2: true });
    assert.equal(target.hp, 24, kind);
  }
  target.st.supp = 3; target.st.suppT = 4;
  p.cd.m2 = 5; castSkill(r, 's', aim(target));
  assert.ok(p.cd.m2 > 0 && p.cd.m2 < 5); assert.equal(target.hp, 24);
  assert.equal(target.dead, false);
});

test('P-T7: the fourth A kill starts B immediately; B kills 4, 5, 6 pay only the three fixed pickups', () => {
  const r = raid(), d = r.world.prologueData, p = r.player;
  open(r, d.gates.G2, d.gates.G3); place(r, p, d.mates[1].x, d.mates[1].z);
  const h = startPrologueHorde(r), kill = e => r.damageEnemy(e, 9999);
  assert.equal(h.a.length, 8); assert.deepEqual(h.b, []);
  for (const [i, e] of h.a.entries()) assert.ok(dist(e, d.hordeSpawns.a[i % 4]) < 1.3);
  step(r, 1);
  for (const [i, e] of h.a.entries()) assert.ok(dist(e, d.hordeSpawns.a[i % 4]) < 4, 'slow opening');
  for (const e of h.a.slice(0, 3)) { kill(e); assert.equal(h.b.length, 0); }
  kill(h.a[3]); assert.deepEqual(h.b.map(e => e.kind), ['walker','walker','walker','walker','skitter','skitter']);
  for (const [i, e] of h.b.entries()) assert.ok(dist(e, d.hordeSpawns.b[i % 2]) < 2.5 && r.world.circleFree(e.x, e.z, e.r));
  for (const e of [...h.a, ...h.b]) {
    assert.equal(e.state, 'hunt'); assert.equal(e.noDrop, true); assert.equal(e.xp + e.credits, 0);
    assert.equal(e.maxHp, e.kind === 'walker' ? 48 : 36); assert.ok(!e.hpFloor && !e.harmless);
  }
  step(r, 70);
  assert.ok(r.taken > 0 && !p.dead, 'horde reaches and attacks at the far west rescue');
  assert.ok([...h.a.slice(4), ...h.b].every(e => !e.dead && dist(e, p) < 12), 'nobody recycles or stalls in the trees');
  for (const i of [5, 1, 4]) kill(h.b[i]);
  assert.deepEqual(r.pickups, []);
  // Use death order, not spawn order. The third spot has a blocked clearing
  // cell between the body and the nearest free part of the clearing.
  const falls = [[147.3, 142.8], [181, 132.4], [148.6, 118]];
  r.world.grid[120 * r.world.size + 148] = 1;
  const expected = [[147.3, 142.8], [173.5, 132.5], [149.5, 120.5]];
  for (const [i, index] of [3, 0, 2].entries()) {
    const e = h.b[index]; place(r, e, ...falls[i]); kill(e); kill(e);
    assert.equal(r.pickups.length, i + 1);
    assert.deepEqual([h.drops[i].x, h.drops[i].z], expected[i]);
    assert.ok(r.world.circleFree(h.drops[i].x, h.drops[i].z, 0.4));
  }
  for (const e of h.a.slice(4)) kill(e);
  assert.deepEqual(r.pickups.map(k => k.kind), ['med', 'loot', 'loot']);
  assert.equal(new Set(h.drops.map(k => k.item.uid)).size, 3);
  assert.equal(r.areas.filter(a => a.kind === 'lootRing').length, 3);
  for (const [i, k] of h.drops.entries()) {
    place(r, p, k.x, k.z); step(r, 0.4);
    if (!i) { assert.ok(p.pockets.includes(k.item)); assert.ok(r.useMedkit()); }
    else {
      assert.ok(r.pickups.includes(k)); assert.equal(k.item.name, 'Organism Sample');
      assert.equal(k.item.value, 0); assert.ok(k.item.key);
      r.step(dt, aim(k, { interact: true })); assert.ok(p.inv.includes(k.item));
    }
  }
  r.step(dt); assert.ok(!r.areas.some(a => a.kind === 'lootRing'));
  assert.deepEqual(r.pickups, []); assert.equal(r.sellableValue(), 0);
  assert.deepEqual([p.xp, p.level, p.credits, r.samples, r.cores, r.rewards.length, r.choice], [0, 1, 0, 0, 0, 0, null]);
});

test('prologue spawns stay at base health across the clock and conceal kind without changing identity', () => {
  const r = raid();
  for (let beat = 1; beat <= 8; beat++) {
    r.updateClock(600); assert.equal(r.nl, 0);
    const e = r.spawnEnemy('walker', 150, 188);
    assert.equal(e.maxHp, 48); assert.equal(e.kind, 'walker'); assert.equal(t(e.displayName), 'Unidentified');
    // Normal open hunters have no species caption. The scan readout uses the
    // public label even if a consumer asks for an identified kind.
    Object.assign(e, { state: 'disguised', scanned: true, outlineT: 2 });
    assert.equal(t(overhead(r, e).kind), 'Unidentified');
  }
});

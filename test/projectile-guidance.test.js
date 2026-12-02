import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';

const yard = generateWorld(7, { annex: true });
yard.fillRect(41, 61, 159, 139, 0);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} vs ${expected}`);

function launchOrbs() {
  const raid = new Raid({ world: yard, mode: 'sandbox' });
  raid.world.setFloor(90, 100, 92, 102, 14);
  Object.assign(raid.player, { x: 91, z: 101, fy: 14 });
  const elite = raid.spawnEnemy('walker', 71, 101, { state: 'hunt', elite: ['voltaic'] });
  elite.fy = 6; elite.affT = 0;
  raid.updateAffixes(elite, 1 / 60, 20);
  raid.timers.at(-1).fn();
  assert.equal(raid.projectiles.length, 3);
  return { raid, orb: raid.projectiles[1] };
}

test('Voltaic orbs accelerate under lift, coast at their cap and brake through a reversal of target height', () => {
  const { raid, orb } = launchOrbs(), y0 = orb.y;
  raid.updateProjectiles(0.1);
  near(orb.vy, 1.95); near(orb.y - y0, 0.0975);
  raid.updateProjectiles(0.3);
  near(orb.vy, 6); near(orb.y - y0, 6 * 0.4 - 0.5 * 6 ** 2 / 19.5);
  const y1 = orb.y;
  Object.assign(raid.player, { x: 88, fy: 0 });
  raid.updateProjectiles(0.1);
  near(orb.vy, 4.05); near(orb.y - y1, 0.5025);
  raid.updateProjectiles(0.6);
  near(orb.vy, -6); near(Math.hypot(orb.vx, orb.vz), 7.5);
});

test('a guided orb spends only its remaining lifetime on steering and lift', () => {
  const { raid, orb } = launchOrbs();
  raid.player.z += 12;
  orb.life = 0.01;
  const y = orb.y, x = orb.x, z = orb.z;
  raid.updateProjectiles(0.2);
  assert.ok(!raid.projectiles.includes(orb));
  near(Math.atan2(orb.vz, orb.vx), 0.026);
  near(Math.hypot(orb.x - x, orb.z - z), 0.075);
  near(orb.vy, 0.195); near(orb.y - y, 0.000975);
});

test('a Reader dart spends its turn budget laterally; a lost lock coasts and a wall stops the round', () => {
  const raid = new Raid({ world: yard, mode: 'sandbox', classId: 'surveyor' });
  const target = raid.spawnEnemy('dummy', 91, 118, { state: 'static' });
  const { speed, turn, range, damage } = raid.skillBuild.slots.m1.params;
  raid.fireBullet(71, 101, 1, 0, { kind: 'readerDart', y: 1.3, line: { k: 0 }, speed, turn, range, dmg: damage, home: target });
  const [dart] = raid.projectiles;
  raid.updateProjectiles(1 / 60);
  near(Math.atan2(dart.vz, dart.vx), 0.1); near(Math.hypot(dart.vx, dart.vz), 64);
  target.dead = true;
  const { vx, vz } = dart;
  raid.world.fillRect(75, 95, 76, 110, 1);
  raid.updateProjectiles(0.1);
  assert.equal(dart.home, null); assert.equal(dart.vx, vx); assert.equal(dart.vz, vz);
  assert.ok(!raid.projectiles.includes(dart)); near(dart.x, 75);
});

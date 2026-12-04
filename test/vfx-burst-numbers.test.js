import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { castSkill } from '../src/sim/skills.js';
import { enableCombatMeter } from '../src/sim/combat-meter.js';
import { Hud } from '../src/ui/hud.js';

// Parent 76cc02cc: one real press, seed 5, 30 simulation ticks; the HUD only consumes receipts.
test('Rifleman burst adds only dmg.id, preserves the parent state hash and meter, and prints one sum', t => {
  const world = generateWorld(192, { annex: true }); world.fillRect(45, 60, 159, 139, 0);
  const raid = new Raid({ world, seed: 5, mode: 'sandbox', classId: 'rifleman' }), p = raid.player;
  Object.assign(p, { x: 100, z: 100, face: 0 }); world.place(p);
  const body = raid.spawnEnemy('dummy', 106, 100), initialHP = body.hp;
  enableCombatMeter(raid, true);
  const input = { mx: 0, mz: 0, aimX: 106, aimZ: 100 }, hud = { nums: [] };
  const states = [], damage = [], ids = [];
  t.mock.method(performance, 'now', () => raid.time * 1000);
  castSkill(raid, 'm1', input);
  for (let frame = 1; frame <= 30; frame++) {
    stepRaid(raid, 1 / 60, input);
    for (const event of raid.events.splice(0)) if (event.t === 'dmg') {
      const { id, ...original } = event;
      ids.push(id); damage.push([frame, original]); Hud.prototype.handleEvents.call(hud, [event]);
    }
    for (const n of hud.nums) n.t += 1 / 60;
    states.push([raid.time, p.x, p.z, p.hp, p.cd.m1, p.credits, p.cells, body.id, body.hp, body.st.supp,
      raid.kills, raid.projectiles.length, raid.timers.length, raid.rCombat.s, raid.meter.read(raid.time, 'dealt')]);
  }
  const digest = rows => createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  assert.equal(digest(states), '38a76989228af58d3d3a1d063158ca9d746d4db5c74baeac621cd085f5cabd2f');
  assert.equal(digest(damage), 'eef6575935ef8656e75ec0ddc83999f4d2942654f2a44d65b660b5216a2b1c6d');
  assert.deepEqual(damage.map(([frame, e]) => [frame, e.amount]), [[5, 9], [9, 9], [13, 9]]);
  assert.equal(initialHP - body.hp, 27); assert.equal(raid.meter.read(raid.time, 'dealt').total, 27);
  assert.deepEqual(ids, [body.id, body.id, body.id]);
  assert.deepEqual(hud.nums.map(n => n.amount), [27]);
});

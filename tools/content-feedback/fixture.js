// Same cast for headless simulation, browser GPU and matched PCM probes.
import { Raid } from '../../src/sim/raid.js';
import { generateWorld } from '../../src/sim/world.js';
import { castSkill } from '../../src/sim/skills.js';
export function lane() {
  const world = generateWorld(192, { annex: true });
  world.fillRect(45, 60, 159, 139, 0);
  return world;
}
export function shot(world, count, options = {}) {
  const raid = new Raid({ world, mode: 'sandbox', seed: 5, classId: 'rifleman' });
  const p = raid.player;
  Object.assign(p, { x: 100, z: 100, face: 0, crit: 0 }); world.place(p);
  const targets = [0, 1].map(i => {
    const e = raid.spawnEnemy('walker', 105 + i * 5, 100 + (i < count ? 0 : 7), { state: 'hunt' });
    Object.assign(e, { hp: 1000, maxHp: 1000 }, options);
    return e;
  });
  const input = { aimX: 120, aimZ: 100, mx: 0, mz: 0 };
  raid.events.length = 0;
  castSkill(raid, 'm2', input);
  return { raid, input, targets };
}

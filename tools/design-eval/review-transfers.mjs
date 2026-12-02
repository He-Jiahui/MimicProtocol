// Two catalog counterexamples outside the range. These witness one node and one detour;
// neither projection is a progression-tree or exploration-wide acceptance test.
import { generateWorld } from '../../src/sim/world.js';
import { Raid } from '../../src/sim/raid.js';
import { containerPrompt, searchNoise } from '../../src/sim/containers.js';

export function observeTransfers() {
  const world = generateWorld(20261125);
  function shoot(broad, offset) {
    const tree = broad ? {lingeringFire: 1, broadAperture: 1} : {lingeringFire: 1};
    const r = new Raid({world, mode: 'sandbox', seed: 10, tree});
    const p = r.player; p.face = 0; p.crit = 0;
    const target = r.spawnEnemy('dummy', p.x + 5, p.z + offset);
    r.castM2({});
    return target.maxHp - target.hp;
  }
  const growth = {node: 'Broad Aperture', edgeDamage: [shoot(false, 1.3), shoot(true, 1.3)],
    axisDamage: [shoot(false, 0), shoot(true, 0)]};
  const raid = new Raid({world, seed: 10});
  const chest = world.containers.find(c => c.kind === 'bond'), state = raid.cont[chest.id];
  const released = {locked: false};
  const exploration = {fixture: chest.kind, locked: state.locked,
    seconds: [containerPrompt(chest, released).need, containerPrompt(chest, state).need],
    noise: [searchNoise(chest, released), searchNoise(chest, state)]};
  for (const [dx, dz] of [[0,1.1],[1.1,0],[0,-1.1],[-1.1,0]]) {
    Object.assign(raid.player, {x: chest.x + dx, z: chest.z + dz}); world.place(raid.player);
    if (world.circleFree(raid.player.x, raid.player.z, 0.45) && raid.findInteract()?.c === chest) break;
  }
  const listener = raid.spawnEnemy('walker', chest.x + 23, chest.z, {state: 'disguised'});
  exploration.awareBefore = listener.aware;
  raid.updateInteract(0.1, {interact: true});
  exploration.awareDuring = listener.aware;
  exploration.inProgress = state.progress > 0 && !state.opened;
  for (let frame = 0; frame < 250; frame++) raid.updateInteract(1 / 60, {});
  exploration.opened = !!state.opened;
  exploration.prizeBeforeReopen = state.prize ?? null;
  if (state.opened) raid.openContainer(chest, state);
  exploration.prizeAfterReopen = state.prize ?? null;
  exploration.searchCount = raid.searched;
  return {worldSeed: 20261125, raidSeed: 10, growth, exploration};
}

// Combat for the boulder pack and the two horde waves. The beat script owns opening the
// boulder/gates, unlocking input and deciding when to call these entry points.
import { angleDiff } from '../core/math.js';
import { message } from '../i18n/index.js';
import { PIERCING_LINE, LINE_BURST } from './enemy-rules.js';

export function prologueEnemy(e) {
  e.noDrop = true;
  e.xp = e.credits = 0;
  e.displayName = message('Unidentified'); // keep the actual kind for combat, animation and corpses
}

// Lateral / forward metres relative to the aim at the centre body. The outer
// wing is off the primary beam: the marked centre's burst must reach it.
const SLOTS = [[0, 0], [-0.78, 0.67], [-0.78, -0.67], [0.58, 0.88], [1.25, -0.1]];
const HOLD = 10;

export function spawnProloguePack(raid) {
  if (raid.prologuePack) return raid.prologuePack;
  return raid.prologuePack = raid.world.prologueData.packSpawns.map(({ x, z }, i) => {
    const e = raid.spawnEnemy('walker', x, z, { state: 'hunt' });
    e.packSlot = i;
    e.hpFloor = e.maxHp / 2;
    e.floorExcept = new Set(); // P-T4: even a premature laser cannot kill
    e.harmless = true;
    return e;
  });
}

export function unlockPrologueLine(pack) {
  for (const e of pack) { e.floorExcept.add(PIERCING_LINE); e.floorExcept.add(LINE_BURST); }
}

// Prefer the mouth of the cut. When the operator is close to a bank, turn
// along the 10 m circle until the entire wedge fits on visible glade ground.
function packGoal(raid, mouth) {
  const p = raid.player, old = raid.packGoal;
  if (old && Math.hypot(old.px - p.x, old.pz - p.z) < 0.4) return old;
  const toward = Math.atan2(mouth.z - p.z, mouth.x - p.x);
  for (let i = 0; i < 72; i++) {
    const a = toward + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 36;
    const nx = Math.cos(a), nz = Math.sin(a), x = p.x + nx * HOLD, z = p.z + nz * HOLD;
    if (z < mouth.z + 1.5 || !raid.world.circleFree(x, z, 1.8) || !raid.world.hasLos(p.x, p.z, x, z)) continue;
    return raid.packGoal = { x, z, nx, nz, px: p.x, pz: p.z };
  }
  // No open position on the circle: wait at the mouth until the operator moves.
  return raid.packGoal = { x: mouth.x, z: mouth.z + 2, nx: 0, nz: -1, px: p.x, pz: p.z };
}

export function steerProloguePack(raid, e, dt) {
  const b = raid.world.prologueData.boulder, mouth = { x: b.x, z: b.rect.z1 };
  const [side, ahead] = SLOTS[e.packSlot];
  let x, z, speed = e.speed * 1.6;
  if (e.z >= mouth.z + 0.7) e.throughCut = true;
  if (!e.throughCut) {
    // First pass between the walls; aiming straight at a player on either
    // flank would drive the back rank into the side of the cut.
    x = mouth.x + side; z = mouth.z + 2;
  } else {
    const g = packGoal(raid, mouth);
    x = g.x - g.nz * side + g.nx * ahead; z = g.z + g.nx * side + g.nz * ahead;
    if (Math.hypot(x - e.x, z - e.z) < 2) speed = e.speed * 0.25;
  }
  const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz);
  if (d > 0.002) raid.moveEnemy(e, dx / d, dz / d, Math.min(speed, d / dt), dt);
  else {
    e.packHeld = true;
    e.face += angleDiff(e.face, Math.atan2(raid.player.z - e.z, raid.player.x - e.x)) * Math.min(1, dt * 9);
  }
}

function spawnWave(raid, wave) {
  const anchors = raid.world.prologueData.hordeSpawns[wave];
  const count = wave === 'a' ? 8 : 6;
  return Array.from({ length: count }, (_, i) => {
    const a = anchors[i % anchors.length], row = Math.floor(i / anchors.length);
    const kind = wave === 'b' && i >= 4 ? 'skitter' : 'walker';
    // One file at each anchor, with space between its bodies.
    const e = raid.spawnEnemy(kind, a.x + row * 1.2, a.z, { state: 'hunt' });
    e.hordeWave = wave;
    return e;
  });
}

export function startPrologueHorde(raid) {
  return raid.prologueHorde ??= { a: spawnWave(raid, 'a'), b: [], drops: [] };
}

function clearingDrop(world, e) {
  const { gates, mates } = world.prologueData;
  // G2 owns the clearing and the two rescue pockets. The first teammate
  // stands in the clearing proper; use that rectangle, not the whole gate.
  const inside = (r, p) => p.x >= r.x0 && p.x < r.x1 && p.z >= r.z0 && p.z < r.z1;
  const rect = gates.G2.rects.find(r => inside(r, mates[0]));
  if (inside(rect, e) && world.circleFree(e.x, e.z, 0.4)) return e;
  let best, min = Infinity;
  for (let z = rect.z0 + 0.5; z < rect.z1; z++) for (let x = rect.x0 + 0.5; x < rect.x1; x++) {
    const d = (x - e.x) ** 2 + (z - e.z) ** 2;
    if (d < min && world.circleFree(x, z, 0.4)) { min = d; best = { x, z }; }
  }
  return best;
}

// PR-A2 owns final item definitions. Until then, keep the kit usable with
// existing Standard treatment and use keyed cargo, never a lab resource.
function fixedDropItem(index) {
  if (!index) return { uid: 'prologue-horde-medkit', kind: 'med', quality: 'standard', name: 'Medkit' };
  return { uid: `prologue-sample-${index}`, kind: 'loot', key: 'organism-sample', name: 'Organism Sample', value: 0 };
}

export function prologueHordeKill(raid, e) {
  const h = raid.prologueHorde, wave = e.hordeWave;
  const left = h[wave].filter(body => !body.killed).length;
  if (wave === 'a') {
    if (left === 4 && !h.b.length) h.b = spawnWave(raid, 'b');
  } else if (left < 3) {
    const { x, z } = clearingDrop(raid.world, e);
    const item = fixedDropItem(2 - left), med = item.kind === 'med';
    const pickup = raid.dropPickup(med ? 'med' : 'loot', x, z, { item, readyMed: med });
    h.drops.push(pickup);
    // A neutral ground ring shares the pickup's lifetime, including hand-takes from the bag.
    raid.addArea({ kind: 'lootRing', owner: 'neutral', x, z, r: 1.1, col: [0.82, 0.9, 1],
      life: Infinity, cancel: () => !raid.pickups.includes(pickup) });
  }
}

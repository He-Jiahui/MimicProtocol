// The survivors are scenery with walking poses, never combat actors. H1 owns their
// starting positions; the calling script owns the rescue facts and all H5 cues.
import { message } from '../i18n/index.js';
import { navMesh, corridor, walkingPath } from './navmesh.js';

export const REVIVE_TIME = 2.5, REVIVE_REACH = 2.3, LZ_WAIT = 6;
export const HELO_LOWER_TIME = 4; // landed helicopter motion (PR-F4, board cue)
const FOLLOW_MIN = 4, FOLLOW_MAX = 6;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// A crossing must enter AND exit through the opening on the original roll line.
// The private collision view sees through just its trunk cells. The live grid
// stays solid for walkers, shots and every other body, even during the roll.
export function rollCollision(raid, dash) {
  const w = raid.world, tree = w.prologueData.tree, g = tree.gap, p = raid.player;
  if (Math.abs(p.z - g.z) > 3 || !dash.vz) return null;
  const dz = dash.vz * dash.t, end = p.z + dz;
  if (Math.min(p.z, end) > g.z0 - p.r || Math.max(p.z, end) < g.z1 + p.r) return null;
  for (const z of [g.z0, g.z1]) {
    const x = p.x + (z - p.z) * dash.vx / dash.vz;
    if (x < g.x0 || x > g.x1) return null;
  }
  const aperture = tree.cells.filter(i => i % w.size < g.x1 && i % w.size + 1 > g.x0);
  const collision = Object.create(w);
  collision.cell = (x, z) => aperture.includes(z * w.size + x) ? 0 : w.cell(x, z);
  return collision;
}

export function resolveTrunkStep(w, p, x, z, collision = w) {
  const mx = p.x - x, mz = p.z - z, r = p.r, rect = w.prologueData.tree.rect;
  // Sweep a long step at the trunk so neither a walker nor a missed roll can
  // tunnel past in one frame. Everywhere else keep the normal movement resolver.
  const near = Math.max(p.z, z) >= rect.z0 - r && Math.min(p.z, z) <= rect.z1 + r &&
    Math.max(p.x, x) >= rect.x0 - r && Math.min(p.x, x) <= rect.x1 + r;
  const n = near ? Math.ceil(Math.hypot(mx, mz) / r) : 1;
  if (n <= 1) return collision.resolveCircle(p, r);
  p.x = x; p.z = z;
  for (let i = 0; i < n; i++) { p.x += mx / n; p.z += mz / n; collision.resolveCircle(p, r); }
}

// A reload after the third rescue restores the squad around the operator, on
// the same connected ground. It must not replay revives or start them in the pockets.
function restoredSpot(raid, i, spacing) {
  const w = raid.world, p = raid.player;
  for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const angle = p.face + Math.PI + (turn + i - 1) * Math.PI / 4;
    const x = p.x + spacing * Math.cos(angle), z = p.z + spacing * Math.sin(angle);
    if (w.circleFree(x, z, p.r) && w.walkDrop(p.x, p.z, x, z) === 0) return { x, z };
  }
  return { x: p.x, z: p.z };
}

export function initSquad(raid, revived) {
  const anchors = raid.world.prologueData.mates;
  raid.squad = anchors.map((anchor, i) => {
    const spacing = FOLLOW_MIN + i * (FOLLOW_MAX - FOLLOW_MIN) / (anchors.length - 1);
    const at = revived[i] ? restoredSpot(raid, i, spacing) : anchor;
    return { x: at.x, z: at.z, spacing, state: revived[i] ? 'follow' : 'downed', label: message('Dawn Squad'), phase: 0, moving: false };
  });
}

function stride(m, x0, z0, speed) {
  const d = Math.hypot(m.x - x0, m.z - z0);
  m.moving = d > 1e-8;
  if (m.moving) {
    m.face = Math.atan2(m.z - z0, m.x - x0);
    m.phase += d * 11 / speed; // same walk cycle per metre as the operator
  }
}

export function followSquad(raid, revived, dt) {
  const p = raid.player;
  for (const [i, m] of raid.squad.entries()) {
    if (!revived[i] || m.state === 'boarded' || raid.interactKey === 'lz') continue;
    if (m.state === 'downed') { m.state = 'standing'; continue; }
    m.state = 'follow'; m.route = null;
    const d = distance(m, p), x = m.x, z = m.z;
    if (d > m.spacing) {
      // Use the raid's walkable flow field to leave a side pocket or turn onto the pad path.
      raid.chaseDir(m);
      const step = Math.min(d - m.spacing, p.speed * dt * (d > FOLLOW_MAX ? FOLLOW_MAX / FOLLOW_MIN : 1));
      m.x += raid.dirX * step; m.z += raid.dirZ * step;
    } else if (d < FOLLOW_MIN) {
      const a = d ? Math.atan2(m.z - p.z, m.x - p.x) : p.face + Math.PI;
      const step = Math.min(FOLLOW_MIN - d, p.speed * dt);
      m.x += Math.cos(a) * step; m.z += Math.sin(a) * step;
    }
    raid.world.resolveCircle(m, p.r);
    stride(m, x, z, p.speed);
  }
}

function padPath(raid, m, pad) {
  // G4 changes the walkable grid on opening. Its state identifies the open
  // sheet even if someone previously requested a route on the closed one.
  const mesh = navMesh(raid.world, raid.mistGates.G4.open), start = mesh.at(m.x, m.z), end = mesh.at(pad.x, pad.z);
  const node = start && end && corridor(raid, mesh, start, new Map([[end, pad]]));
  return node ? walkingPath(raid, mesh, node, { x: m.x, z: m.z }, raid.player.r).path.slice(1) : null;
}

function walkToPad(raid, dt, elapsed) {
  const p = raid.player, pad = raid.world.prologueData.lz;
  raid.boardReadyAt ??= raid.time + HELO_LOWER_TIME;
  const frameStart = raid.time - dt;
  const untilLanded = Math.max(dt, raid.boardReadyAt - frameStart);
  const untilComplete = Math.max(dt, LZ_WAIT - elapsed + dt);
  for (const m of raid.squad) {
    if (m.state === 'boarded') continue;
    m.state = 'toPad';
    m.route ??= padPath(raid, m, pad);
    if (!m.route) continue;
    const x = m.x, z = m.z;
    const left = m.route.reduce((n, q, i, a) => n + distance(i ? a[i - 1] : m, q), 0);
    // Walk at normal speed where possible. Pace a short approach to the
    // helicopter's descent and a long approach to the end of the wait.
    let step = Math.min(left * dt / untilLanded, Math.max(p.speed * dt, left * dt / untilComplete));
    while (m.route.length) {
      const q = m.route[0], d = distance(m, q);
      if (d <= step + 1e-9) { m.x = q.x; m.z = q.z; step = Math.max(0, step - d); m.route.shift(); }
      else { m.x += (q.x - m.x) * step / d; m.z += (q.z - m.z) * step / d; break; }
    }
    stride(m, x, z, p.speed);
    if (!m.route.length && raid.time >= raid.boardReadyAt) { m.state = 'boarded'; m.moving = false; }
  }
}

export function reviveOffers(raid, revived, onRevive) {
  return raid.squad.flatMap((m, i) => revived[i] ? [] : [{
    key: 'revive' + i, type: 'revive', x: m.x, z: m.z, r: REVIVE_REACH, mode: 'wait', need: REVIVE_TIME,
    subject: m.label, label: message('Revive teammate'), resetOnLeave: true, onDone: r => onRevive(r, i),
  }]);
}

export function landingOffer(raid, onDone) {
  const { x, z, r } = raid.world.prologueData.lz;
  return { key: 'lz', type: 'extract', x, z, r, mode: 'wait', need: LZ_WAIT, label: message('Extraction'), resetOnLeave: true,
    onHold: (dt, elapsed) => walkToPad(raid, dt, elapsed), onDone };
}

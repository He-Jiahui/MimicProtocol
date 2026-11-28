import { dist } from '../core/math.js';

export const aimDir = (p) => [Math.cos(p.face), Math.sin(p.face)];
export const clampAim = (p, input, max) => {
  let dx = input.aimX - p.x, dz = input.aimZ - p.z;
  const l = Math.hypot(dx, dz) || 1;
  if (l > max) { dx = dx / l * max; dz = dz / l * max; }
  return [p.x + dx, p.z + dz];
};
// Pull a landing point back to open ground if the aim is inside a wall.
export const landing = (raid, p, x, z) => {
  const t = raid.world.raycast(p.x, p.z, x, z);
  if (t < 1) { const k = Math.max(0, t - 0.04); return [p.x + (x - p.x) * k, p.z + (z - p.z) * k]; }
  return [x, z];
};

// Roll, Hop and Slide share directional movement; their class payoffs run at
// cast time or on landing. Lunge instead follows aim and hits along its path.
export function dodge(raid, input, params, onLand) {
  const [dx, dz] = raid.dodgeDir(input);
  raid.startDash(dx, dz, params.distance, params.duration, params.iframes, onLand);
  raid.setCd('s', params.cd);
}

// A post or leap must have a clear approach for the whole body, including low cover.
export function clearRoute(w, p, x, z, radius) {
  if (w.walkDrop(p.x, p.z, x, z) !== 0 || !w.circleFree(x, z, radius)) return false;
  const steps = Math.ceil(dist(p.x, p.z, x, z) / 0.4);
  for (let i = 1; i < steps; i++) if (!w.circleFree(p.x + (x - p.x) * i / steps, p.z + (z - p.z) * i / steps, radius)) return false;
  return true;
}

// The marker sight and the actual lob use the same parabola, from chest to floor.
export const lobHeight = (start, end, rise, fraction) => start + (end - start) * fraction + 4 * rise * fraction * (1 - fraction);

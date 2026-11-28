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

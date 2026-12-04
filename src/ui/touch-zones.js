import { clamp } from '../core/math.js';

// All distances are viewport CSS pixels; the HUD may be zoomed independently.
const guard = inset => Math.max(12, inset);
function insideGuard(v, x, y) {
  return x >= guard(v.left) && x <= v.width - guard(v.right) && y >= guard(v.top) && y <= v.height - guard(v.bottom);
}
export function canStartAim(v, x, y, skills) {
  return insideGuard(v, x, y) && x >= v.width / 2 && y >= v.aimTop
    && !(x >= skills.left && x < skills.right && y >= skills.top && y < skills.bottom);
}
export function canStartMove(v, x, y) {
  return insideGuard(v, x, y) && x < v.width / 2 && y >= Math.max(v.missionBottom, v.height / 4);
}
export function spawnBase(v, x, y) {
  const radius = clamp(.16 * v.height, 48, 72);
  return { x: clamp(x, guard(v.left) + radius, v.width - guard(v.right) - radius),
    y: clamp(y, guard(v.top) + radius, v.height - guard(v.bottom) - radius), radius };
}
export function sampleMove(base, x, y, follow = true) {
  const dx = x - base.x, dy = y - base.y, distance = Math.hypot(dx, dy), { radius } = base;
  if (distance < .12 * radius) return { base, x: 0, y: 0 };
  const scale = Math.max(radius, distance), vx = dx / scale, vy = dy / scale;
  // On the first sample keep the clamped spawn, even at a diagonal corner.
  if (follow && distance > radius) base = { x: x - vx * radius, y: y - vy * radius, radius };
  return { base, x: vx, y: vy };
}

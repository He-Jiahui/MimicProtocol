// Positive elevation points up. Both values are starting guesses for playtesting.
export const MIN_ELEVATION = -60 * Math.PI / 180, MAX_ELEVATION = 75 * Math.PI / 180;
export const clampElevation = (a) => Math.max(MIN_ELEVATION, Math.min(MAX_ELEVATION, a));

// Clip a ray against both the footprint and the height interval of an upright body.
// Direction need not be normalized: t is in the caller's units (metres or step fractions).
export function bodyEntry(x, y, z, dx, dy, dz, e, radius, bottom, top, near, far) {
  const ox = x - e.x, oz = z - e.z, a = dx * dx + dz * dz;
  const b = ox * dx + oz * dz, c = ox * ox + oz * oz - radius * radius;
  if (a > 1e-12) {
    const disc = b * b - a * c;
    if (disc < 0) return Infinity;
    const root = Math.sqrt(disc);
    near = Math.max(near, (-b - root) / a); far = Math.min(far, (-b + root) / a);
  } else if (c > 0) return Infinity;
  if (Math.abs(dy) > 1e-9) {
    const lo = (bottom - y) / dy, hi = (top - y) / dy;
    near = Math.max(near, Math.min(lo, hi)); far = Math.min(far, Math.max(lo, hi));
  } else if (y < bottom || y > top) return Infinity;
  return near <= far ? near : Infinity;
}

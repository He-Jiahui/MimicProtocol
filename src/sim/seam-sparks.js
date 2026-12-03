// Fuse Tack field model. One unit-mass spark; metres and simulation seconds.
// This is a softened central attraction, not a dipole or a Lorentz-force solver.
const STRENGTH = 1000; // m³/s²
const SOFTENING = 2; // m; finite even when traps overlap
const MAX_STEP = 1 / 120;
const LAUNCH_SPEED = 9; // m/s along the emitter's floor
const LIFE = 1.2; // s; even a spark in empty space must release its visual and damage budget

export function launchSpark(emitter, azimuth, width) {
  return { kind: 'seamSpark', emitterId: emitter.id, origin: emitter.origin, copy: emitter.copy, x: emitter.x, fy: emitter.fy ?? 0, z: emitter.z,
    vx: LAUNCH_SPEED * Math.cos(azimuth), vy: 0, vz: LAUNCH_SPEED * Math.sin(azimuth),
    r: width, col: emitter.col, share: emitter.share, t: 0, life: LIFE };
}

export function advanceSpark(s, dt, poles, sweep) {
  const span = Math.min(dt, s.life - s.t);
  const steps = Math.ceil(span / MAX_STEP);
  for (let i = 0; i < steps; i++) {
    const h = span / steps, { x, fy, z } = s;
    let ax = 0, ay = 0, az = 0;
    for (const p of poles) {
      if (p.id === s.emitterId) continue;
      const dx = p.x - x, dy = (p.fy ?? 0) - fy, dz = p.z - z;
      const d2 = dx * dx + dy * dy + dz * dz + SOFTENING * SOFTENING;
      const gain = STRENGTH / (d2 * Math.sqrt(d2));
      ax += dx * gain; ay += dy * gain; az += dz * gain;
    }
    s.vx += ax * h; s.vy += ay * h; s.vz += az * h;
    s.x += s.vx * h; s.fy += s.vy * h; s.z += s.vz * h;
    sweep(s, x, fy, z);
  }
  s.t += span;
  return s.t < s.life - 1e-9;
}

// Planar impulses use kg-equivalent game mass, metres and simulation seconds.
// Keep the burst's momentum separate from other loads: planting a foot must
// not cancel a simultaneous shove. Velocity is a readout, never the command.
class Burst {
  constructor(mass, duration) {
    this.mass = mass;
    this.px = 0; this.pz = 0;
    this.t = duration;
  }
  get vx() { return this.px / this.mass; }
  get vz() { return this.pz / this.mass; }
}

// Instantaneous limit of a force pulse: J = integral(F dt), delta p = J.
export function applyImpulse(motion, jx, jz) {
  motion.px += jx; motion.pz += jz;
}

export function launchBurst(dx, dz, distance, duration, mass = 1) {
  if (!(duration > 0 && mass > 0)) throw new RangeError('A burst needs positive duration and mass');
  const motion = new Burst(mass, duration);
  const length = Math.hypot(dx, dz);
  if (length) {
    // No authored planar drag during these windows: D = (J / m) T.
    const j = mass * distance / duration;
    applyImpulse(motion, dx / length * j, dz / length * j);
  }
  return motion;
}

// Existing velocity sources (including the operator's shove) and momentum
// sources use the same position integration. The mover owns world contacts.
export function integratePlanar(motion, dt, move) {
  return move(motion.vx * dt, motion.vz * dt, dt);
}

export function advanceBurst(motion, dt, move) {
  const step = Math.min(dt, motion.t);
  if (!(step > 0)) return;
  const result = integratePlanar(motion, step, move);
  motion.t -= step;
  if (motion.t < 1e-10) {
    motion.t = 0;
    applyImpulse(motion, -motion.px, -motion.pz); // foot plant / end of thrust
  }
  return result;
}

// Collision resolvers operate on one footprint at a time. Sample a long
// integrated displacement before its endpoint could skip a wall or a victim.
export function sweepPlanar(dx, dz, dt, maxStride, visit) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / maxStride));
  for (let i = 0; i < n; i++) if (visit(dx / n, dz / n, dt / n) === false) return false;
  return true;
}

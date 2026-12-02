// An instant Piercing Line has no spare wind-up after damage. Enter the settled
// timeline's normal impact at contact: two 60 Hz frames, then its recovery.
// Returning null keeps the last completed canvas picture, including its weather.
const HOLD = 2, RECOVERY = 12, FPS = 60;
export class RailContact {
  constructor() { this.clear(); }
  clear() { this.pending = false; this.age = Infinity; this.offset = 0; }
  advance(dt, enabled) {
    if (!enabled) { this.clear(); return dt; }
    if (this.pending) { this.pending = false; this.age = 0; this.offset = 0; return 0; }
    if (!Number.isFinite(this.age)) return dt;
    const before = this.age;
    this.age += dt * FPS;
    if (this.age < HOLD - 1e-8) return null;
    const f = Math.max(0, this.age - HOLD);
    const passed = Math.min(dt, f / FPS);
    if (f >= RECOVERY - 1e-8) this.clear();
    else this.offset = 6 * Math.exp(-f / 2.2) * Math.cos(f * 1.5);
    return before < HOLD ? passed : dt;
  }
}

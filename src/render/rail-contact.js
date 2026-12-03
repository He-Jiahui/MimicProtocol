// The direct Piercing Line preview uses the same short recovery on a resolved hit.
// Age is in frames at 60 Hz. Every frame draws the live world, including contact.
const RECOVERY = 12, FPS = 60;
export class RailContact {
  constructor() { this.clear(); }
  clear() { this.pending = false; this.age = Infinity; this.offset = 0; }
  advance(dt, enabled) {
    if (!enabled) { this.clear(); return; }
    if (this.pending) { this.pending = false; this.age = 0; }
    else this.age += dt * FPS;
    if (this.age >= RECOVERY - 1e-8) this.clear();
    else this.offset = 6 * Math.exp(-this.age / 2.2) * Math.cos(this.age * 1.5);
  }
}

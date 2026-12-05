import { clamp } from '../core/math.js';

// All distances except pointer coordinates are in world metres. The canvas never resizes to zoom.
export class MapView {
  constructor(extent) {
    this.extent = extent;
    this.zoom = 1; this.x = 0; this.z = 0;
  }
  get span() { return this.extent / this.zoom; }
  worldAt(x, y, size) { return { x: this.x + x / size * this.span, z: this.z + y / size * this.span }; }
  moveTo(x, z) {
    const limit = this.extent - this.span;
    this.x = clamp(x, 0, limit); this.z = clamp(z, 0, limit);
  }
  zoomAt(zoom, x, y, size) {
    this.placeAt(zoom, this.worldAt(x, y, size), x / size, y / size);
  }
  // Place a world point at a fraction of the visible crop, subject to district bounds.
  placeAt(zoom, at, u, v) {
    this.zoom = clamp(zoom, 1, 16);
    this.moveTo(at.x - u * this.span, at.z - v * this.span);
  }
  pan(dx, dy, size) { this.moveTo(this.x - dx / size * this.span, this.z - dy / size * this.span); }
}

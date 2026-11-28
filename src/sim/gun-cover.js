// The navigation grid covers walls, ground and parapets. Guns can also strike the
// overhead panels already present in the street geometry, without changing navigation.
import { INST_FLOATS, MAT, SHAPE, SUB } from './emit.js';
import { LOW_TOP } from './data.js';

const cache = new WeakMap(), BIN = 8;
function panels(world) {
  if (cache.has(world)) return cache.get(world);
  const bins = new Map(), stride = Math.ceil(world.size / BIN) + 2;
  for (const shape of [SHAPE.BOX, SHAPE.WEDGE]) {
    const data = world.shapes?.[shape]?.data || [];
    for (let i = 0; i < data.length; i += INST_FLOATS) {
      const x = data[i], y = data[i + 1], z = data[i + 2], mat = data[i + 3] & 15;
      const w = data[i + 4], h = data[i + 5], d = data[i + 6];
      // Broad, horizontal structural panels (arcade glazing, deck slabs, fabric awnings).
      // Leave lights, signs, grates, foliage and vertical decoration out of the firing path.
      if ((mat !== MAT.PLAIN && mat !== MAT.GLOSS) || data[i + 16] === SUB.BARS ||
          Math.min(w, d) < 1 || h > Math.min(w, d) || y - h / 2 < world.floorAt(x, z) + 1.9 ||
          Math.abs(data[i + 8]) + Math.abs(data[i + 10]) > 0.001) continue;
      const sin = 2 * data[i + 9] * data[i + 11], cos = 1 - 2 * data[i + 9] ** 2;
      const rx = (Math.abs(cos) * w + Math.abs(sin) * d) / 2, rz = (Math.abs(sin) * w + Math.abs(cos) * d) / 2;
      const panel = { x, y, z, w, h, d, sin, cos, wedge: shape === SHAPE.WEDGE };
      for (let bz = Math.floor((z - rz) / BIN); bz <= Math.floor((z + rz) / BIN); bz++) {
        for (let bx = Math.floor((x - rx) / BIN); bx <= Math.floor((x + rx) / BIN); bx++) {
          const key = bz * stride + bx;
          if (!bins.has(key)) bins.set(key, []);
          bins.get(key).push(panel);
        }
      }
    }
  }
  const index = { bins, stride }; cache.set(world, index); return index;
}

// Clip against the planes of the panel in its own normalized frame. On a wedge
// the top slopes from +0.5 at the back to -0.5 at the front (y + z <= 0).
function panelHit(p, x, y, z, dx, dy, dz, far) {
  const lx = ((x - p.x) * p.cos - (z - p.z) * p.sin) / p.w, ux = (dx * p.cos - dz * p.sin) / p.w;
  const lz = ((x - p.x) * p.sin + (z - p.z) * p.cos) / p.d, uz = (dx * p.sin + dz * p.cos) / p.d;
  const ly = (y - p.y) / p.h, uy = dy / p.h;
  let near = 0, end = far;
  function clip(distance, rate) {
    if (Math.abs(rate) < 1e-10) return distance >= 0;
    if (rate > 0) end = Math.min(end, distance / rate); else near = Math.max(near, distance / rate);
    return near <= end;
  }
  return clip(0.5 - lx, ux) && clip(0.5 + lx, -ux) && clip(0.5 - lz, uz) && clip(0.5 + lz, -uz) &&
    clip(0.5 + ly, -uy) && (p.wedge ? clip(-ly - lz, uy + uz) : clip(0.5 - ly, uy)) ? near : far;
}

export function gunRaycast(world, x, z, nx, nz, y, ny) {
  let hit = world.raycast(x, z, nx, nz, y, ny, true, LOW_TOP);
  const { bins, stride } = panels(world), dx = nx - x, dy = ny - y, dz = nz - z;
  const ex = x + dx * hit, ez = z + dz * hit;
  for (let bz = Math.floor(Math.min(z, ez) / BIN); bz <= Math.floor(Math.max(z, ez) / BIN); bz++) {
    for (let bx = Math.floor(Math.min(x, ex) / BIN); bx <= Math.floor(Math.max(x, ex) / BIN); bx++) {
      const list = bins.get(bz * stride + bx);
      if (list) for (const p of list) hit = panelHit(p, x, y, z, dx, dy, dz, hit);
    }
  }
  return hit;
}

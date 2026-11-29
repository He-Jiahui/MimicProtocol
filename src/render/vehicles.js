// Two instanced CC0 meshes, each split into material ranges so they share the city's
// wet enamel, glazing and light shaders. Only nearby cars enter the dynamic buffer.
import { HOVER_RANGES, MAT, PROP_RANGES, SHAPE_COUNT, SUB } from '../sim/emit.js';
import { WEAR } from './wardrobe.js';

export const VEHICLE_PATH = 'assets/models/vehicles.bin';
const PARTS = 7;
export const vehicleCaps = Array(2 * PARTS).fill(160);
const glass = [0.037, 0.061, 0.082], trim = [0.14, 0.15, 0.16], rubber = [0.027, 0.027, 0.03];
const amber = [0.45, 0.26, 0.053], head = [0.88, 0.92, 0.94], tail = [0.69, 0.045, 0.025], sign = [0.98, 0.73, 0.34];

// CAR1: model, material, then vertex/index counts (u16), position (3 x i16),
// normal (3 x i8), triangle indices (u16). Expand once into the shared GPU mesh buffer.
export function appendCityMeshes(buffer, out, ranges) {
  const view = new DataView(buffer);
  const tag = at => String.fromCharCode(...new Uint8Array(buffer, at, 4));
  if (tag(0) !== 'CAR1') throw new Error('Invalid vehicle mesh');
  let at = 4;
  function readRange() {
    const count = view.getUint16(at, true), indices = view.getUint16(at + 2, true); at += 4;
    const vertices = at; at += count * 9;
    if (indices % 3 || at + indices * 2 > buffer.byteLength) throw new Error('Invalid mesh range');
    const range = [out.length / 6, indices];
    for (let k = 0; k < indices; k++, at += 2) {
      const index = view.getUint16(at, true);
      if (index >= count) throw new Error('Invalid mesh index');
      const p = vertices + index * 9;
      out.push(view.getInt16(p, true) / 32766, view.getInt16(p + 2, true) / 32766, view.getInt16(p + 4, true) / 32766,
        view.getInt8(p + 6) / 127, view.getInt8(p + 7) / 127, view.getInt8(p + 8) / 127);
    }
    return range;
  }
  const cars = Array.from({ length: 2 * PARTS }, readRange);
  for (const [magic, shapes] of [['PRP1', PROP_RANGES], ['HOV1', HOVER_RANGES]]) {
    const tags = Object.values(shapes);
    if (tag(at) !== magic || view.getUint16(at + 4, true) !== tags.length) throw new Error(`Invalid ${magic} mesh section`);
    at += 6;
    for (const name of tags) {
      if (tag(at) !== name) throw new Error(`Missing outdoor mesh: ${name}`);
      at += 4; ranges.push(readRange());
    }
  }
  if (at !== buffer.byteLength) throw new Error('Unexpected city mesh length');
  // Static ranges must stay contiguous. The car bytes precede props on disk only.
  return cars;
}

export function drawCars(scene, raid) {
  for (const v of raid.cars) {
    if (!v.hp || Math.abs(v.x - scene.px) > 115 || Math.abs(v.z - scene.pz) > 115) continue;
    const taxi = v.kind === 'taxi', first = SHAPE_COUNT + Object.keys(WEAR).length + (taxi ? PARTS : 0), height = taxi ? 1.61 : 1.43;
    const q = v.yaw / 2, sy = Math.sin(q), cy = Math.cos(q), running = raid.driving === v || v.speed !== 0;
    const part = (i, mat, col, light = 0, sub = 0) => scene.emit(first + i, v.x, height / 2, v.z, v.W, height, v.L, 0, sy, 0, cy, mat, col, light, sub);
    part(0, MAT.ENAMEL, taxi ? amber : v.col);
    part(1, MAT.GLOSS, glass, 0, 1);
    part(2, MAT.PLAIN, trim, 0, SUB.METAL);
    part(3, MAT.PLAIN, rubber, 0, SUB.RUBBER);
    part(4, MAT.EMISSIVE, head, running ? 2.3 : 0.18);
    part(5, MAT.EMISSIVE, tail, running ? 1.5 : 0.12);
    if (taxi) part(6, MAT.EMISSIVE, sign, 1.3);
  }
}

// The static buffer is already ordered by block. With multiple fixture ranges, drawing
// each visible block separately costs more submissions than the small meshes need.
// Fuse touching instance ranges only; a culled block with instances always splits a run.
export function drawPropRows(pass, vertices, range, n, x0, x1, z0, z1, cull) {
  let first = 0, end = 0, draws = 0, instances = 0;
  const flush = () => {
    if (end > first) {
      pass.draw(vertices[1], end - first, vertices[0], first);
      draws++; instances += end - first;
    }
  };
  for (let z = z0; z <= z1; z++) {
    let left = x0, right = x1;
    // A half plane cuts a row only once, so its visible columns form one interval.
    if (cull) {
      const hidden = x => (x * 100 + 50 - cull[0]) * cull[2] + (z * 100 + 50 - cull[1]) * cull[3] < -78;
      while (left <= right && hidden(left)) left++;
      while (right >= left && hidden(right)) right--;
    }
    if (left > right) continue;
    const start = range[2 * (z * n + left)], last = 2 * (z * n + right);
    const stop = range[last] + range[last + 1];
    if (start === stop) continue;
    if (start !== end) { flush(); first = start; }
    end = stop;
  }
  flush();
  return [draws, instances];
}

// Two instanced CC0 meshes, each split into material ranges so they share the city's
// wet enamel, glazing and light shaders. Only nearby cars enter the dynamic buffer.
import { MAT, SHAPE_COUNT, SUB } from '../sim/emit.js';
import { WEAR } from './wardrobe.js';

export const VEHICLE_PATH = 'assets/models/vehicles.bin';
const PARTS = 7;
export const vehicleCaps = Array(2 * PARTS).fill(160);
const glass = [0.037, 0.061, 0.082], trim = [0.14, 0.15, 0.16], rubber = [0.027, 0.027, 0.03];
const amber = [0.45, 0.26, 0.053], head = [0.88, 0.92, 0.94], tail = [0.69, 0.045, 0.025], sign = [0.98, 0.73, 0.34];

// CAR1: model, material, then vertex/index counts (u16), position (3 x i16),
// normal (3 x i8), triangle indices (u16). Expand once into the shared GPU mesh buffer.
export function appendCarMeshes(buffer, out, ranges) {
  const view = new DataView(buffer);
  if (view.getUint32(0) !== 0x43415231) throw new Error('Invalid vehicle mesh');
  let at = 4;
  for (let part = 0; part < 2 * PARTS; part++) {
    const count = view.getUint16(at, true), indices = view.getUint16(at + 2, true); at += 4;
    const vertices = at; at += count * 9;
    ranges.push([out.length / 6, indices]);
    for (let k = 0; k < indices; k++, at += 2) {
      const p = vertices + view.getUint16(at, true) * 9;
      out.push(view.getInt16(p, true) / 32766, view.getInt16(p + 2, true) / 32766, view.getInt16(p + 4, true) / 32766,
        view.getInt8(p + 6) / 127, view.getInt8(p + 7) / 127, view.getInt8(p + 8) / 127);
    }
  }
  if (at !== buffer.byteLength) throw new Error('Unexpected vehicle mesh length');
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

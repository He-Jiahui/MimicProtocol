// Rigged pedestrians: indexed meshes and half-float rows of baked joint transforms.
import { INST_FLOATS } from '../sim/emit.js';

export const PEOPLE_MESH = 'assets/models/people.bin';
export const PEOPLE_META = 'assets/models/people.json';
export const PEOPLE_ASSETS = [PEOPLE_MESH, PEOPLE_META];
export const PEOPLE_STRIDE = 32;
export const PEOPLE_CAP = 64; // visible instances per outfit

export function decodePeople(bytes, meta) {
  const { models, sets, vertices, indices, anim } = meta;
  if (meta.stride !== PEOPLE_STRIDE || !models.length || !sets.length || vertices.offset !== 0 || vertices.bytes % PEOPLE_STRIDE ||
      indices.offset !== vertices.bytes || indices.bytes % 2 || anim.offset < indices.offset + indices.bytes || anim.offset % 4 ||
      anim.width !== anim.joints * 3 || anim.offset + anim.width * anim.height * 8 !== bytes.byteLength) throw new Error('Invalid pedestrian mesh pack');
  for (const model of models) {
    if (!sets[model.set] || model.height <= 0 || model.count % 3 || model.base < 0 || model.first < 0 ||
        (model.base + model.verts) * PEOPLE_STRIDE > vertices.bytes || (model.first + model.count) * 2 > indices.bytes) throw new Error(`Invalid pedestrian model: ${model.name}`);
  }
  for (const set of sets) for (const name of ['Idle', 'Walk', 'Run', 'Wave', 'Death']) {
    const clip = set.clips[name];
    if (!clip || clip.frames < 1 || clip.row < 0 || clip.fps <= 0 || clip.row + clip.frames > anim.height) throw new Error(`Invalid pedestrian animation: ${set.name}/${name}`);
  }
  return {
    meta,
    vertices: new Uint8Array(bytes, vertices.offset, vertices.bytes),
    indices: new Uint8Array(bytes, indices.offset, anim.offset - indices.offset), // includes GPU alignment padding
    animation: new Uint8Array(bytes, anim.offset),
  };
}

export function animationFrame(clip, seconds) {
  const elapsed = Math.max(0, seconds * clip.fps);
  const frame = clip.loop ? elapsed % clip.frames : Math.min(clip.frames - 1, elapsed);
  const a = Math.floor(frame), b = clip.loop ? (a + 1) % clip.frames : Math.min(a + 1, clip.frames - 1);
  return [clip.row + a, clip.row + b, frame - a];
}

export class PeopleBatch {
  constructor(meta) {
    this.meta = meta;
    this.outfits = ['man_', 'woman_'].map(prefix => meta.models.flatMap((m, i) => m.name.startsWith(prefix) ? [i] : []));
    this.counts = new Uint16Array(meta.models.length);
    this.data = meta.models.map(() => new Float32Array(PEOPLE_CAP * INST_FLOATS));
  }
  choose(look, woman) {
    const list = this.outfits[woman ? 1 : 0];
    return list.length ? list[(look >>> 2) % list.length] : look % this.meta.models.length;
  }
  emit(index, x, y, z, yaw, scale, color, em, clip, time) {
    const n = this.counts[index];
    if (n >= PEOPLE_CAP) return;
    this.counts[index]++;
    const [a, b, blend] = animationFrame(this.meta.sets[this.meta.models[index].set].clips[clip], time);
    this.data[index].set([x, y, z, 0, scale, scale, scale, em, 0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2),
      ...color, 1, a, b, blend, 0], n * INST_FLOATS);
  }
}

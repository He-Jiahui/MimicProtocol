import { FURNITURE_TAGS } from '../sim/emit.js';

export const FURNITURE_PATH = 'assets/models/furniture.bin';
export function appendFurniture(buffer, out, ranges) {
  const r = meshReader(buffer, out);
  r.section('FUR1', FURNITURE_TAGS, ranges);
  r.finish();
}

// Shared position/normal and 16-bit index encoding used by the city packs.
export function meshReader(buffer, out, start = 0) {
  const view = new DataView(buffer);
  const tag = at => String.fromCharCode(...new Uint8Array(buffer, at, 4));
  let at = start;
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
  function section(magic, tagsInOrder, ranges) {
    if (tag(at) !== magic || view.getUint16(at + 4, true) !== tagsInOrder.length) throw new Error(`Invalid ${magic} mesh section`);
    at += 6;
    for (const name of tagsInOrder) {
      if (tag(at) !== name) throw new Error(`Missing packed mesh: ${name}`);
      at += 4; ranges.push(readRange());
    }
  }
  function finish() { if (at !== buffer.byteLength) throw new Error('Unexpected mesh pack length'); }
  return { tag, readRange, section, finish };
}

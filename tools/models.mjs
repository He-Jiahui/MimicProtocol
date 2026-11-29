// Build step for character models: reads rigged glTF 2.0 files (GLB or JSON with an embedded
// buffer, as the Quaternius "Ultimate Modular Men / Women" packs ship them, CC0) and writes
// what the renderer loads: one vertex buffer, one index buffer and one animation texture.
//
//   node tools/models.mjs <dir with men/ and women/ GLBs or glTFs> [out dir, default assets/models]
//
// Output: people.bin and people.json.
//   vertices  32 bytes each: position f32 x3 | normal snorm8 x4 | colour unorm8 x4 (alpha:
//             255 fixed, 0 main garment, 128 second garment) | material u8 x4 (material id,
//             sub-material, 0, 0) | joints u8 x4 | weights unorm8 x4
//   indices   u16, per model, relative to the model's first vertex
//   animation float16 RGBA texels, 3 per joint (the top three rows of joint world x inverse
//             bind), one texture row per sampled frame; clips of one skeleton follow each other
// Every clip is sampled at 20 frames a second; the vertex shader blends two neighbouring rows.
// Pure Node, no dependencies. The source files are data: they are parsed, never run.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export const FPS = 20, STRIDE = 32;
// Clips kept, and whether they loop. Names as authored in the packs.
export const CLIPS = { Idle: true, Walk: true, Run: true, Wave: true, Interact: true, Death: false, HitRecieve: false };
// Sub-materials of the plain material, as the scene builder numbers them.
const FAB = 5, SKN = 7, HAR = 8, RUB = 9;
const COMP = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

// ---- small matrix kit: 4x4, column-major, as glTF stores them ----
export const mul = (a, b) => {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
};
export function trs(t, q, s) {
  const [x, y, z, w] = q, o = new Float64Array(16);
  o[0] = (1 - 2 * (y * y + z * z)) * s[0]; o[1] = 2 * (x * y + z * w) * s[0]; o[2] = 2 * (x * z - y * w) * s[0];
  o[4] = 2 * (x * y - z * w) * s[1]; o[5] = (1 - 2 * (x * x + z * z)) * s[1]; o[6] = 2 * (y * z + x * w) * s[1];
  o[8] = 2 * (x * z + y * w) * s[2]; o[9] = 2 * (y * z - x * w) * s[2]; o[10] = (1 - 2 * (x * x + y * y)) * s[2];
  o[12] = t[0]; o[13] = t[1]; o[14] = t[2]; o[15] = 1;
  return o;
}
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export function slerp(a, b, k) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = d < 0 ? -1 : 1; d = Math.abs(d);
  let ka = 1 - k, kb = k;
  if (d < 0.9995) { const th = Math.acos(d), sn = Math.sin(th); ka = Math.sin((1 - k) * th) / sn; kb = Math.sin(k * th) / sn; }
  const o = [a[0] * ka + b[0] * kb * s, a[1] * ka + b[1] * kb * s, a[2] * ka + b[2] * kb * s, a[3] * ka + b[3] * kb * s];
  const l = Math.hypot(...o) || 1;
  return o.map((v) => v / l);
}
// IEEE half float, round to nearest.
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
export function half(v) {
  f32[0] = v;
  const x = u32[0], sign = (x >>> 16) & 0x8000, exp = (x >>> 23) & 0xff, man = x & 0x7fffff;
  if (exp === 255) return sign | 0x7c00 | (man ? 0x200 : 0);
  const e = exp - 127 + 15;
  if (e >= 31) return sign | 0x7c00;
  if (e <= 0) { if (e < -10) return sign; const m = (man | 0x800000) >>> (1 - e); return sign | ((m + 0x1000) >>> 13); }
  return (sign | (e << 10) | (man >>> 13)) + ((man >>> 12) & 1);
}

// ---- glTF reading ----
export function parseGltf(input) {
  let bin = null, text = input;
  if (Buffer.isBuffer(input)) {
    if (input.length < 28 || input.readUInt32LE(0) !== 0x46546c67 || input.readUInt32LE(4) !== 2 || input.readUInt32LE(8) !== input.length) throw new Error('Invalid glTF 2.0 binary');
    const end = 20 + input.readUInt32LE(12);
    if (end + 8 > input.length || input.readUInt32LE(16) !== 0x4e4f534a || input.readUInt32LE(end + 4) !== 0x004e4942 || end + 8 + input.readUInt32LE(end) !== input.length) throw new Error('Invalid GLB chunks');
    text = input.toString('utf8', 20, end);
    bin = input.subarray(end + 8);
  }
  const g = JSON.parse(text);
  const bufs = g.buffers.map((b, i) => {
    if (!b.uri && bin && i === 0) return bin;
    if (!b.uri?.startsWith('data:')) throw new Error('only embedded buffers are read');
    return Buffer.from(b.uri.slice(b.uri.indexOf(',') + 1), 'base64');
  });
  const read = (i) => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], [T, size] = COMP[a.componentType], n = WIDTH[a.type];
    const stride = v.byteStride || size * n, buf = bufs[v.buffer], start = buf.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0);
    const out = new Float64Array(a.count * n), dv = new DataView(buf.buffer, start, (a.count - 1) * stride + size * n);
    const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    const norm = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 0;
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) { const raw = dv[get](k * stride + c * size, true); out[k * n + c] = norm ? Math.max(raw / norm, -1) : raw; }
    void T;
    return out;
  };
  return { g, read };
}

// Node transforms at rest, or with a clip applied at time t. Returns world matrices by node.
function pose(g, clip, t) {
  const local = g.nodes.map((n) => ({ t: n.translation || [0, 0, 0], r: n.rotation || [0, 0, 0, 1], s: n.scale || [1, 1, 1], m: n.matrix || null }));
  if (clip) for (const ch of clip.channels) {
    const { times, values, width } = ch, L = local[ch.node];
    let i = 0;
    while (i < times.length - 2 && times[i + 1] <= t) i++;
    const a = times[i], b = times[Math.min(i + 1, times.length - 1)], k = b > a ? Math.min(1, Math.max(0, (t - a) / (b - a))) : 0, j = Math.min(i + 1, times.length - 1);
    const A = Array.from(values.subarray(i * width, i * width + width)), B = Array.from(values.subarray(j * width, j * width + width));
    if (ch.path === 'rotation') L.r = ch.step ? A : slerp(A, B, k); else if (ch.path === 'translation') L.t = ch.step ? A : lerp3(A, B, k); else if (ch.path === 'scale') L.s = ch.step ? A : lerp3(A, B, k);
  }
  const world = new Array(g.nodes.length), parent = new Int32Array(g.nodes.length).fill(-1);
  g.nodes.forEach((n, i) => { for (const c of n.children || []) parent[c] = i; });
  const at = (i) => { if (world[i]) return world[i]; const L = local[i], m = L.m ? Float64Array.from(L.m) : trs(L.t, L.r, L.s); return (world[i] = parent[i] < 0 ? m : mul(at(parent[i]), m)); };
  for (let i = 0; i < g.nodes.length; i++) at(i);
  return world;
}

// One character: its merged skinned mesh and its skeleton with the clips kept.
export function readCharacter(text, name) {
  const { g, read } = parseGltf(text);
  const skin = g.skins[0], ibm = read(skin.inverseBindMatrices), joints = skin.joints;
  const groups = [];
  for (const node of g.nodes) {
    if (node.mesh === undefined || node.skin === undefined) continue;
    for (const p of g.meshes[node.mesh].primitives) {
      const mat = g.materials[p.material] || { name: 'none' }, col = (mat.pbrMetallicRoughness && mat.pbrMetallicRoughness.baseColorFactor) || [0.5, 0.5, 0.5, 1];
      const pos = read(p.attributes.POSITION), nrm = read(p.attributes.NORMAL), jn = read(p.attributes.JOINTS_0), wt = read(p.attributes.WEIGHTS_0), idx = read(p.indices);
      const kind = /^skin/i.test(mat.name) ? 'skin' : /hair|eyebrow|moustache|beard/i.test(mat.name) ? 'hair' : /^eye/i.test(mat.name) ? 'eye' : 'cloth';
      groups.push({ mat: mat.name, kind, col, pos, nrm, jn, wt, idx });
    }
  }
  // The two largest garments take the instance's tint, so one model dresses many people.
  const cloth = {};
  for (const G of groups) if (G.kind === 'cloth') cloth[G.mat] = (cloth[G.mat] || 0) + G.idx.length;
  const ranked = Object.keys(cloth).sort((a, b) => cloth[b] - cloth[a]);
  let nv = 0, ni = 0;
  for (const G of groups) { nv += G.pos.length / 3; ni += G.idx.length; }
  if (nv > 65535) throw new Error(`${name}: ${nv} vertices do not fit 16-bit indices`);
  const vb = new ArrayBuffer(nv * STRIDE), dv = new DataView(vb), ib = new Uint16Array(ni);
  let v = 0, io = 0, top = 0, wide = 0;
  for (const G of groups) {
    const flag = G.kind !== 'cloth' ? 255 : G.mat === ranked[0] ? 0 : G.mat === ranked[1] ? 128 : 255, sub = G.kind === 'skin' ? SKN : G.kind === 'hair' ? HAR : G.kind === 'eye' ? RUB : FAB, base = v;
    for (let k = 0; k < G.pos.length / 3; k++, v++) {
      const o = v * STRIDE;
      for (let c = 0; c < 3; c++) { dv.setFloat32(o + c * 4, G.pos[k * 3 + c], true); dv.setInt8(o + 12 + c, Math.round(Math.max(-1, Math.min(1, G.nrm[k * 3 + c])) * 127)); dv.setUint8(o + 16 + c, Math.round(Math.max(0, Math.min(1, G.col[c])) * 255)); }
      dv.setUint8(o + 19, flag);
      dv.setUint8(o + 20, 0); dv.setUint8(o + 21, sub);
      // Weights as bytes that sum to exactly 255, the largest taking the rounding.
      const w = [0, 1, 2, 3].map((c) => G.wt[k * 4 + c]), sum = w[0] + w[1] + w[2] + w[3] || 1, q = w.map((x) => Math.round(x / sum * 255));
      q[q.indexOf(Math.max(...q))] += 255 - (q[0] + q[1] + q[2] + q[3]);
      for (let c = 0; c < 4; c++) { dv.setUint8(o + 24 + c, G.jn[k * 4 + c]); dv.setUint8(o + 28 + c, q[c]); }
      top = Math.max(top, G.pos[k * 3 + 1]); wide = Math.max(wide, Math.abs(G.pos[k * 3]));
    }
    for (let k = 0; k < G.idx.length; k++) ib[io++] = base + G.idx[k];
  }
  // Clips: channels by node, their key times and values.
  const clips = {};
  for (const an of g.animations || []) {
    if (!(an.name in CLIPS)) continue;
    const channels = an.channels.filter((c) => c.target.node !== undefined).map((c) => { const s = an.samplers[c.sampler]; return { node: c.target.node, path: c.target.path, times: read(s.input), values: read(s.output), width: c.target.path === 'rotation' ? 4 : 3, step: s.interpolation === 'STEP' }; });
    clips[an.name] = { channels, duration: Math.max(...channels.map((c) => c.times[c.times.length - 1])) };
  }
  return { name, g, joints, ibm, vb: new Uint8Array(vb), ib, verts: nv, clips, height: top, wide, materials: groups.map((G) => G.mat) };
}

// A skeleton's clips as texture rows: 3 texels a joint, one row a frame.
export function bake(ch) {
  const rows = [], index = {}, J = ch.joints.length;
  for (const name of Object.keys(CLIPS)) {
    const clip = ch.clips[name];
    if (!clip) throw new Error(`${ch.name}: no clip ${name}`);
    const loop = CLIPS[name], frames = loop ? Math.max(2, Math.round(clip.duration * FPS)) : Math.floor(clip.duration * FPS) + 1;
    index[name] = { row: rows.length, frames, fps: FPS, loop };
    for (let f = 0; f < frames; f++) {
      const world = pose(ch.g, clip, loop ? (f / frames) * clip.duration : Math.min(f / FPS, clip.duration)), row = new Uint16Array(J * 12);
      for (let j = 0; j < J; j++) {
        const m = mul(world[ch.joints[j]], ch.ibm.subarray(j * 16, j * 16 + 16));
        for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) row[j * 12 + r * 4 + c] = half(m[c * 4 + r]);
      }
      rows.push(row);
    }
  }
  return { rows, index };
}
const sameSkeleton = (a, b) => a.joints.length === b.joints.length && a.ibm.length === b.ibm.length && a.ibm.every((v, i) => Math.abs(v - b.ibm[i]) < 1e-5);

export function build(sources) {
  const chars = sources.map((s) => readCharacter(s.text, s.name));
  const sets = [], models = [];
  let vbytes = 0, ibytes = 0;
  for (const ch of chars) {
    let si = sets.findIndex((s) => sameSkeleton(s.ch, ch));
    if (si < 0) { si = sets.length; sets.push({ ch, ...bake(ch) }); }
    models.push({ name: ch.name, set: si, base: vbytes / STRIDE, verts: ch.verts, first: ibytes / 2, count: ch.ib.length, height: +ch.height.toFixed(3), wide: +ch.wide.toFixed(3) });
    vbytes += ch.vb.byteLength; ibytes += ch.ib.byteLength;
  }
  const J = sets[0].ch.joints.length, width = J * 3;
  for (const s of sets) if (s.ch.joints.length !== J) throw new Error('skeletons differ in joint count');
  let row = 0;
  const meta = sets.map((s) => { const clips = {}; for (const k in s.index) clips[k] = { ...s.index[k], row: s.index[k].row + row }; row += s.rows.length; return { name: s.ch.name, clips }; });
  const ipad = (4 - (ibytes % 4)) % 4, abytes = row * width * 8, bin = new Uint8Array(vbytes + ibytes + ipad + abytes);
  let o = 0;
  for (const ch of chars) { bin.set(ch.vb, o); o += ch.vb.byteLength; }
  for (const ch of chars) { bin.set(new Uint8Array(ch.ib.buffer, ch.ib.byteOffset, ch.ib.byteLength), o); o += ch.ib.byteLength; }
  o += ipad;
  for (const s of sets) for (const r of s.rows) { bin.set(new Uint8Array(r.buffer), o); o += r.byteLength; }
  const json = { stride: STRIDE, fps: FPS, vertices: { offset: 0, bytes: vbytes }, indices: { offset: vbytes, bytes: ibytes }, anim: { offset: vbytes + ibytes + ipad, width, height: row, joints: J }, sets: meta, models };
  return { bin, json };
}

// Run as a script: the pedestrians of the demo.
if (process.argv[1] && process.argv[1].endsWith('models.mjs')) {
  const src = process.argv[2], out = process.argv[3] || 'assets/models';
  if (!src) { console.error('usage: node tools/models.mjs <source dir> [out dir]'); process.exit(1); }
  const want = [['men', 'Casual_2'], ['men', 'Casual_Hoodie'], ['men', 'Suit'], ['men', 'Worker'], ['men', 'Punk'], ['women', 'Casual'], ['women', 'Formal'], ['women', 'Suit'], ['women', 'Worker'], ['women', 'Punk']];
  const sources = want.flatMap(([d, f]) => {
    const stem = join(src, d, f), name = `${d === 'men' ? 'man' : 'woman'}_${f.toLowerCase()}`;
    if (existsSync(`${stem}.glb`)) return [{ name, text: readFileSync(`${stem}.glb`) }];
    if (existsSync(`${stem}.gltf`)) return [{ name, text: readFileSync(`${stem}.gltf`, 'utf8') }];
    return [];
  });
  if (!sources.length) { console.error('No supported models found under men/ or women/.'); process.exit(1); }
  const { bin, json } = build(sources);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'people.bin'), bin);
  writeFileSync(join(out, 'people.json'), JSON.stringify(json));
  console.log(`${json.models.length} models, ${json.sets.length} skeletons, ${json.vertices.bytes / STRIDE} vertices, ${json.indices.bytes / 2 / 3} triangles, animation ${json.anim.width} x ${json.anim.height}, ${(bin.byteLength / 1048576).toFixed(2)} MB`);
  for (const m of json.models) console.log(' ', m.name.padEnd(22), 'set', m.set, 'verts', m.verts, 'height', m.height);
  for (const s of json.sets) console.log('  set', s.name, Object.entries(s.clips).map(([k, c]) => `${k}@${c.row}x${c.frames}`).join(' '));
}

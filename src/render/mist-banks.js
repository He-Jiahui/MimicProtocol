// The local mist of the prologue (DESIGN.md 2.2 "Darkness and mist", 7.10; ALLOC PR-F3, H5).
// Everything but the path is under dark mist. The wall has three layers from the path out: the
// tree belt (src/sim/prologue-forest.js), then from about 4 m behind the first trunks tall soft
// banks, a little lighter than the night so their shape reads, drifting slowly along the edge and
// fully opaque within 6 m, then nothing lit beyond. The banks never come toward the player: their
// extent is fixed by the ground; only their tops and their grain move, along the edge.
//
// Four more banks stand over the ground the route has not opened yet, the gates G1 to G4, and
// dissolve as openMistGate (src/sim/prologue-world.js) runs: G1 at once (the blast), G2 thinning
// from above, G3 burnt back from the tail section, G4 lifting from the clearing toward the pad.
//
// This is not the scene-wide street mist (look.mistMul, render/nightfall.js), which stays as the
// look profile sets it. It is drawn in the screen-space apply pass (fxShader, render/shaders.js):
// each pixel's ray is marched through two small maps baked here from the sheet, so a bank hides
// the sky, the trees and every light behind it alike.
//
//   mist A (one texel a cell): bank density, the edge's direction (x, z), the ground height
//   mist B (one texel a cell): how much of G1, G2, G3, G4 stands over the cell

import { distanceTo, terrainAt } from '../sim/terrain.js';
import { inView } from '../sim/prologue-forest.js';
import { mistGateFade } from '../sim/prologue-world.js';

export const MIST = {
  start: 7, full: 10.5,   // metres from the playable edge: the banks begin about 4 m behind the first trunks
  // Far from the route the banks lie lower (X-HILL-1): from 30 m out to 60 m their tops sink to
  // 0.4 of their height, a ground mist among the trunks, so from the air the forest stands out of
  // it instead of drowning in it. No camera on the ground sees past the first 6 m of a full bank.
  low: [30, 60], lowTop: 0.4,
  view: 0.05,             // what is left of a bank across the two kept views (W2, the pad's north side): low ground mist
  sigma: 0.8,             // extinction per metre at full density: opaque (under 1% through) within 6 m
  spread: 2.5,            // how far a gate's bank reaches out over the blocked ground round it
  lo: -12, span: 36,      // ground height range the maps encode (m); X-HILL-1 widened it from -4..20 for the relief
  top: 30,                // nothing is marched above this height
};
export const GATE_IDS = ['G1', 'G2', 'G3', 'G4'];
const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// The two maps for a prologue sheet, or null for any other world.
export function bakeMist(w) {
  const D = w?.prologueData;
  if (!D?.gates || !w.reach) return null;
  const S = w.size, n = S * S;
  const walk = Uint8Array.from(w.reach, (v) => (v ? 1 : 0));
  const { d } = distanceTo(S, walk);
  const A = new Uint8Array(n * 4), B = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = (i % S) + 0.5, z = ((i / S) | 0) + 0.5;
    let dens = ease(MIST.start, MIST.full, d[i]);
    if (inView(x, z)) dens *= MIST.view;
    const ix = i % S, iz = (i / S) | 0;
    const gx = d[iz * S + Math.min(S - 1, ix + 1)] - d[iz * S + Math.max(0, ix - 1)], gz = d[Math.min(S - 1, iz + 1) * S + ix] - d[Math.max(0, iz - 1) * S + ix];
    // The edge's direction; its length carries how far out the cell lies (1 near, 0.25 at MIST.low[1]).
    const l = Math.hypot(gx, gz), far = 0.75 * ease(MIST.low[0], MIST.low[1], d[i]);
    const ex = l > 0.3 ? -gz / l : 1, ez = l > 0.3 ? gx / l : 0;
    A[i * 4] = Math.round(dens * 255);
    A[i * 4 + 1] = Math.round((ex * (1 - far) * 0.5 + 0.5) * 255);
    A[i * 4 + 2] = Math.round((ez * (1 - far) * 0.5 + 0.5) * 255);
    A[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, (terrainAt(w, x, z) - MIST.lo) / MIST.span)) * 255);
  }
  GATE_IDS.forEach((id, k) => {
    const g = D.gates[id], own = new Uint8Array(n);
    for (const r of g.rects) for (let z = r.z0; z < r.z1; z++) for (let x = r.x0; x < r.x1; x++) own[z * S + x] = 1;
    const reach = distanceTo(S, own).d;
    for (let i = 0; i < n; i++) {
      const v = own[i] ? 1 : walk[i] ? 0 : Math.max(0, 1 - reach[i] / MIST.spread);
      B[i * 4 + k] = Math.round(v * 255);
    }
  });
  // Where the fire burns G3 back from, and the line G4 lifts along (the clearing's north edge to
  // the pad's far side).
  const lz = D.lz, g4 = D.gates.G4.rects[0];
  return { size: S, a: A, b: B, burn: [D.wreck.x, D.wreck.z], lift: [g4.z1, lz.z - lz.r - 1] };
}

// Per frame: how far each gate's bank has gone, 0 to 1 (G1 to G4).
export function mistFrame(raid, out = new Float32Array(4)) {
  GATE_IDS.forEach((id, k) => { out[k] = mistGateFade(raid, id); });
  return out;
}

// WGSL for the apply pass (fxShader). Needs F (Fx: c gate fades, d on / sheet size, e burn and
// lift), G, smp, rayDir, distAt, ign and hazeColor from that shader.
export const mistWgsl = /* wgsl */ `
@group(0) @binding(10) var mistA: texture_2d<f32>;
@group(0) @binding(11) var mistB: texture_2d<f32>;
fn mHash(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn mNoise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mHash(i), mHash(i + vec2f(1.0, 0.0)), u.x), mix(mHash(i + vec2f(0.0, 1.0)), mHash(i + vec2f(1.0, 1.0)), u.x), u.y);
}
// Bank density at a point: the standing banks, and any gate's bank still over its ground.
fn mistAt(p: vec3f, time: f32) -> f32 {
  let uv = p.xz / F.d.y;
  let a = textureSampleLevel(mistA, smp, uv, 0.0);
  let up = p.y - (a.a * ${MIST.span.toFixed(1)} + ${MIST.lo.toFixed(1)});
  if (up < -0.3) { return 0.0; }
  // Tall soft banks: their tops roll between about 4 and 12 m and their grain drifts along the
  // edge (a.gb), never across it.
  let edge = a.gb * 2.0 - 1.0;
  let q = p.xz + edge * time * 0.35;
  let n1 = mNoise(q * 0.045 + vec2f(time * 0.004, 0.0)) * 0.65 + mNoise(q * 0.11) * 0.35;
  let n2 = mNoise(q * 0.21 - vec2f(0.0, time * 0.01));
  // Thin fringes (and the two kept views) lie low: only a full bank stands tall.
  // Far out the banks lie low (MIST.low): the edge direction's length says how far.
  let low = mix(${MIST.lowTop.toFixed(2)}, 1.0, clamp((length(edge) - 0.25) / 0.75, 0.0, 1.0));
  let top = (4.0 + 8.0 * n1) * (0.15 + 0.85 * smoothstep(0.05, 0.6, a.r)) * low;
  var dens = a.r * (1.0 - smoothstep(top - 4.0, top, up)) * (0.5 + 1.0 * n2);
  let g = textureSampleLevel(mistB, smp, uv, 0.0);
  if (dot(g, vec4f(1.0)) > 0.002) {
    let gtop = 9.0 + 4.0 * n1;
    let body = (1.0 - smoothstep(gtop - 3.0, gtop, up)) * (0.75 + 0.5 * n2);
    // G1: the blast clears it in one frame.
    var gate = g.r * step(F.c.x, 0.5);
    // G2: thins from above while the camera is over it.
    let top2 = mix(gtop, -1.0, F.c.y);
    gate = max(gate, g.g * (1.0 - smoothstep(top2 - 2.0, top2, up)) * (1.0 - 0.5 * F.c.y) * step(F.c.y, 0.999));
    // G3: the fire burns it back from the tail section.
    let burn = F.c.z * 44.0;
    gate = max(gate, g.b * smoothstep(burn - 6.0, burn, distance(p.xz, F.e.xy)) * step(F.c.z, 0.999));
    // G4: lifts from the clearing toward the pad, as if the rotor wash were pushing it.
    let order = clamp((F.e.z - p.z) / max(F.e.z - F.e.w, 1.0), 0.0, 1.0);
    let lift = clamp(F.c.w * 1.7 - order * 0.7, 0.0, 1.0);
    gate = max(gate, g.a * (1.0 - lift) * smoothstep(lift * 10.0, lift * 10.0 + 1.5, up));
    dens = max(dens, gate * body);
  }
  return dens;
}
// A little lighter than the night, so the banks' shape can be read; lit by nothing.
fn mistColor(dir: vec3f) -> vec3f { return G.fogColor.rgb * 1.45 + cityGlow(dir) * 0.6 + vec3f(0.0011, 0.0015, 0.0021); }
// March the pixel's ray from the camera to whatever it hit (or 150 m) through the banks.
fn mistBanks(uv: vec2f, col: vec3f) -> vec3f {
  if (F.d.x < 0.5) { return col; }
  let dir = rayDir(uv);
  let cam = G.camPos.xyz;
  var t = 0.0;
  var t1 = min(distAt(uv), 150.0);
  if (cam.y > ${MIST.top.toFixed(1)}) { if (dir.y >= 0.0) { return col; } t = (cam.y - ${MIST.top.toFixed(1)}) / -dir.y; }
  if (dir.y > 0.0) { t1 = min(t1, (${MIST.top.toFixed(1)} - cam.y) / dir.y); }
  if (t1 <= t) { return col; }
  let time = G.camPos.w;
  let jitter = ign(uv * vec2f(textureDimensions(frame)));
  var trans = 1.0;
  for (var i = 0; i < 44; i++) {
    let step = min(0.45 + t * 0.09, t1 - t);
    if (step <= 0.001) { break; }
    let dens = mistAt(cam + dir * (t + step * jitter), time);
    trans *= exp(-dens * ${MIST.sigma.toFixed(2)} * step);
    if (trans < 0.01) { trans = 0.0; break; }
    t += step;
  }
  return mix(mistColor(dir), col, trans);
}
`;

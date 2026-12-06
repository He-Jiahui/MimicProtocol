import { canalWaves, MAX_CANAL_AXES } from './canal.js';
import { rainStages, rainRings, mistPockets } from './weather.js';
import { FX, vfxVertex, vfxFragment } from './vfx.js';
// WGSL shaders (doc 11: dark ambient, bright emissive accents, wet reflective
// ground, depth haze, bloom), with material maps layered over procedural geometry.
import { foliageLit, foliageShadow } from './vegetation.js';
import { STYLE, SUB, SURF } from '../sim/emit.js';
import { FACE_LAYER, DETAIL_MATERIALS, SCENE_MATERIALS } from './assets.js';
import { mistWgsl } from './mist-banks.js';
import { lampWgsl, RAID_SECONDS } from './lamps.js';
import { lookWgsl } from './look.js';
const detail = Object.fromEntries(DETAIL_MATERIALS.map((name, i) => [name, i * 2]));

const district = Object.fromEntries(SCENE_MATERIALS.map((name, i) => [name, i * 2]));

export const MAX_LIGHTS = 40;
// Vertex ranges of the box and the cylinder in the shared mesh buffer (basicShapes in gpu.js).
export const BOX_VERTS = 36, CYL_RANGE = [624, 168];
export const MAX_BLOBS = 32;
const canalOffset = 108 + MAX_LIGHTS * 8 + MAX_BLOBS * 4;
export const GLOBALS_FLOATS = canalOffset + 4 * MAX_CANAL_AXES;
export const GLOBALS_SIZE = GLOBALS_FLOATS * 4;
// Float offsets into the globals block, shared with the scene builder.
export const GO = { viewProj: 0, lightVP: 16, camPos: 32, camRight: 36, camUp: 40, camFwd: 44, focus: 48, fog: 52, ambient: 56, world: 60, misc: 64, scan: 68, lightDir: 72, lightCol: 76, skyGrade: 80, zenith: 84, night: 88, lamps: 92, weather: 96, dropField: 100, flash: 104, lights: 108, blobs: 108 + MAX_LIGHTS * 8, canalAxes: canalOffset };

const globals = /* wgsl */`
struct Light { pos: vec4f, col: vec4f }
struct Globals {
  viewProj: mat4x4f,
  lightVP: mat4x4f,
  camPos: vec4f,    // xyz, time
  camRight: vec4f,  // xyz, tan(half fov x)
  camUp: vec4f,     // xyz, tan(half fov y)
  camFwd: vec4f,
  focus: vec4f,     // player xyz, cut-away radius
  fogColor: vec4f,  // rgb, density
  ambient: vec4f,   // rgb, night level (linear, as the sim keeps it)
  world: vec4f,     // size, block count, annex flag, wetness
  misc: vec4f,      // light count, blob count, lantern glow, textures enabled
  scan: vec4f,      // origin x, origin z, radius, intensity
  lightDir: vec4f,  // direction to the key light, shadow strength
  lightCol: vec4f,  // key light colour
  // From the nightfall track (render/nightfall.js):
  skyGrade: vec4f,  // panorama multiplier rgb, panorama turn (turns)
  zenith: vec4f,    // sky overhead without the panorama rgb, dusk glow strength
  night: vec4f,     // stars, lit-window factor, lamp haze factor, street mist (per metre)
  lamps: vec4f,     // switch-on clock (night level; over 10 indoors: all on), steady, share of rooms lit, far view (render/look.js: 0 all round, 1 the city to the north)
  weather: vec4f,   // quality tier, world weather share, rain density slider, strike shape seed
  dropField: vec4f, // centre xz, instance count, near share
  flash: vec4f,     // vector from eye to cloud anchor (metres), normalized envelope
  lights: array<Light, ${MAX_LIGHTS}>,
  blobs: array<vec4f, ${MAX_BLOBS}>,
  canalAxes: array<vec4f, ${MAX_CANAL_AXES}>, // centre xz, unit flow xz; zero terminates
}
@group(0) @binding(0) var<uniform> G: Globals;
`;

// One atmosphere for the sky pass, the fog on every surface, the sky that wet and glossy surfaces
// mirror and the screen-space reflections that replace it. Light has two bearings and no more:
// the Lantern (G.lightDir), the only key light, with the panorama turned so that its brightest
// cloud sits round it (G.skyGrade.w, in turns); and the dusk afterglow, low in the west where the
// sun went down, which tints the sky, the haze and their reflections but casts no shadow. The
// panorama's own warm horizon band lands in the west too.
const atmosphere = /* wgsl */`
const GLOW_BEARING = vec2f(-1.0, 0.0);
const GLOW_COLOR = vec3f(0.9, 0.3, 0.25);
const MIST_HEIGHT = 9.0;
fn duskGlow(dir: vec3f) -> vec3f {
  let toward = max(dot(normalize(dir.xz + vec2f(0.0001, 0.0)), GLOW_BEARING), 0.0);
  return GLOW_COLOR * pow(toward, 3.0) * exp(-max(dir.y, 0.0) * 7.0) * G.zenith.w;
}
// The colour of the air looking along dir: the night's fog colour, warmed toward the afterglow.
// The sky meets it at the horizon, so a fully fogged tower matches the sky behind it.
// After dark the rain mist low over the city carries the glow of its lamps, warm and strongest
// at the horizon, as the rooms come on (G.lamps.z): the far skyline stands against it.
// On a hillside with the city to the north the glow keeps to that side (cityBearing, render/look.js).
fn cityGlow(dir: vec3f) -> vec3f { return vec3f(0.011, 0.0065, 0.0035) * G.lamps.z * exp(-max(dir.y, 0.0) * 9.0) * step(G.world.z, 0.5) * cityBearing(normalize(dir.xz + vec2f(0.0001, 0.0))); }
// Henyey-Greenstein with g=.6, scaled to a peak of .04 times the key.
fn lanternScatter(dir: vec3f) -> vec3f {
  let q = 1.36 - 1.2 * clamp(dot(dir, G.lightDir.xyz), -1.0, 1.0);
  return G.lightCol.rgb * (0.00256 * inverseSqrt(q*q*q) * step(G.world.z, 0.5));
}
fn hazeColor(dir: vec3f) -> vec3f { return G.fogColor.rgb + duskGlow(dir) + cityGlow(dir) + lanternScatter(dir); }
// How much of the panorama shows through the horizon haze.
fn skyOpen(dir: vec3f) -> f32 { return smoothstep(0.0, 0.16, dir.y + 0.02); }
fn panoUv(dir: vec3f) -> vec2f {
  return vec2f(atan2(dir.z, dir.x) * 0.15915494 + 0.5 + G.skyGrade.w, acos(clamp(dir.y, -1.0, 1.0)) * 0.31830989);
}
// The sky a surface mirrors, given the graded panorama along dir: the horizon haze, the panorama
// and the afterglow as the sky pass draws them, without stars, cloud or the Lantern's disc (the
// key light's own highlight is that).
fn mirroredSky(dir: vec3f, pano: vec3f) -> vec3f { return skyline(dir, mix(hazeColor(dir), pano * 1.6 + duskGlow(dir) + lanternScatter(dir), skyOpen(dir)), false); }

// The painted far skyline: the city goes on past the map. Three rings of tower silhouettes stand
// round the district, 0.9, 1.8 and 3.6 km from its middle, each farther one taller and paler
// with the haze; mist pools at the foot of each and drifts slowly along it. Rooms are lit here
// and there as the night goes on (G.lamps.z, the share of rooms lit), and the tallest towers
// carry an aircraft light. Each ring is met along the view ray, so it moves with the camera as a
// far thing should and sinks as the camera climbs. Nothing is drawn above the highest crest, so
// open sky pays only the elevation test. It is painted into the sky pass, the sky that wet and
// glossy surfaces mirror and the sky the reflection pass takes back, so all three agree.
// over: the colour behind the skyline along dir; windows: draw single lit rooms (the sky pass).
const SKYLINE_TAN = 0.26;
fn skyHash(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn skyline(dir: vec3f, over: vec3f, windows: bool) -> vec3f {
  let flat = length(dir.xz);
  if (G.world.z > 0.5 || flat < 1.0e-3 || dir.y / flat > SKYLINE_TAN) { return over; }
  let o = G.camPos.xz - vec2f(G.world.x * 0.5);
  let d = dir.xz / flat;
  let rise = dir.y / flat;
  var col = over;
  for (var i = 2; i >= 0; i--) {
    let L = f32(i);
    let D = 900.0 * exp2(L);
    let b = dot(o, d);
    let t = -b + sqrt(max(b * b - dot(o, o) + D * D, 0.0));
    let p = o + d * t;
    let s = (atan2(p.y, p.x) + 3.14159265) * D;     // metres along the ring
    let y = G.camPos.y + rise * t;                   // height of the ray where it meets the ring
    let px = t * G.camFwd.w;                         // metres per pixel there
    // Towers of varied width with low fabric between; stepped crowns on some, a mast on a few.
    let w = 34.0 + 22.0 * L;
    let c = floor(s / w);
    let f = fract(s / w);
    let h1 = skyHash(vec2f(c, L * 17.0 + 3.0));
    let h2 = skyHash(vec2f(c * 1.7 + 5.0, L * 31.0 + 1.0));
    let tall = step(0.55, h1);
    let top = mix(24.0 + 22.0 * h2, (55.0 + 25.0 * L) + (80.0 + 110.0 * L) * h1 * h1, tall);
    let inset = abs(f - 0.5);
    var h = select(top * mix(0.55, 0.95, h2), top, inset < 0.36 - 0.12 * h2);
    h = select(h, top + 0.1 * top * step(0.75, h2), inset < 0.14);
    let mast = tall * step(0.86, h2) * step(abs(f - 0.5) * w, 0.9 + px);
    h = max(h, (top * 1.1 + 18.0 + 10.0 * L) * mast);
    let cover = clamp((h - y) / max(px, 0.01) + 0.5, 0.0, 1.0) * cityBearing(p / D);
    if (cover <= 0.0) { continue; }
    // Paler with distance, and with mist at the foot that drifts along the ring. The foot is
    // taken from the horizon line, not the ground: from a roof the ground plane hides the rest.
    let air = 0.7 + 0.09 * L;
    let drift = 0.6 + 0.8 * skyHash(vec2f(floor(s / 260.0 + G.camPos.w * 0.004 * (1.0 + L)), L));
    let foot = exp(-max(rise * t, 0.0) / ((22.0 + 16.0 * L) * drift));
    // The city's glow is in the mist in front of and behind a ring, more behind: the towers stand
    // dark against it.
    let haze = hazeColor(dir) - cityGlow(dir) * 0.5 * (1.0 - foot);
    var sil = mix(G.fogColor.rgb * 0.42, haze, min(air + (1.0 - air) * foot, 1.0));
    if (windows) {
      // Lit rooms, a few to a tower, more as the night deepens; too small to draw, a faint glow.
      let cell = vec2f(s / (6.5 + 2.0 * L), y / 4.2);
      let id = floor(cell);
      let fw = abs(fract(cell) - 0.5);
      let lit = step(skyHash(id + vec2f(c * 3.1, L * 7.0)), 0.075 * G.lamps.z * (0.6 + 0.8 * h2)) * step(8.0, y) * step(y, h - 4.0);
      let sharp = smoothstep(0.42, 0.25, fw.x) * smoothstep(0.38, 0.22, fw.y);
      let seen = smoothstep(1.2, 3.0, (6.5 + 2.0 * L) / px);
      let warm = mix(vec3f(1.0, 0.72, 0.42), vec3f(0.6, 0.8, 1.0), step(0.6, skyHash(id * 1.3 + c)));
      sil += warm * (lit * sharp * seen * 0.55 + 0.03 * G.lamps.z * (1.0 - seen) * step(8.0, y)) * (1.0 - foot) * (1.0 - 0.25 * L);
      // A red aircraft light on each mast, slow, and steady with the steady setting.
      let blink = select(step(0.82, fract(G.camPos.w * 0.5 + h1 * 7.0)), 0.6, G.lamps.y > 0.5);
      let ac = mast * smoothstep(3.0 + px * 1.5, 0.0, length(vec2f(abs(f - 0.5) * w, y - h + 1.5))) * blink;
      sil += vec3f(1.0, 0.12, 0.06) * ac * 2.2;
    }
    col = mix(col, sil, cover);
  }
  // Where the city is to one side only, a wooded ridge stands across the rest (render/look.js).
  return ridgeLine(dir, o, d, rise, col);
}
${lookWgsl}`;

const common = globals + atmosphere + lampWgsl + /* wgsl */`
@group(0) @binding(1) var zoneTex: texture_2d<f32>;
@group(0) @binding(2) var surfTex: texture_2d<f32>;
@group(0) @binding(3) var shadowTex: texture_depth_2d;
@group(0) @binding(4) var shadowSmp: sampler_comparison;
@group(0) @binding(5) var texCol: texture_2d_array<f32>;   // surface colour, 7 layers
@group(0) @binding(6) var texNrm: texture_2d_array<f32>;   // normal xy + roughness
@group(0) @binding(7) var texSmp: sampler;
@group(0) @binding(8) var skyTex: texture_2d<f32>;         // equirectangular night sky
@group(0) @binding(9) var signTex: texture_2d<f32>;        // generated sign atlas

@group(0) @binding(10) var detailTex: texture_2d_array<f32>;
@group(0) @binding(12) var coverTex: texture_2d<f32>;      // rain shelter: amount, height of the lowest cover
@group(0) @binding(13) var floorTex: texture_2d<f32>;      // floor + 64 in 0.25 m units, height mark (doc 64 Package 8)
@group(0) @binding(14) var canyonTex: texture_2d<f32>;     // canyon openness and Lantern visibility (openness.js)

// Floor height (m) and height mark of the cell under p.
fn floorCell(p: vec2f) -> vec2f {
  let s = i32(G.world.x);
  let t = textureLoad(floorTex, clamp(vec2i(floor(p)), vec2i(0), vec2i(s - 1)), 0);
  return vec2f((round(t.r * 255.0) - 64.0) * 0.25, round(t.g * 255.0));
}

const PI = 3.14159265;

@group(0) @binding(11) var sceneTex: texture_2d_array<f32>;

fn districtAt(p: vec2f) -> i32 {
  let b = clamp(vec2i(floor(p * G.world.y / G.world.x)), vec2i(0), vec2i(i32(G.world.y) - 1));
  return i32(textureLoad(zoneTex, b, 0).g * 255.0 + 0.5);
}
fn hasSceneMaps() -> bool { return G.misc.w > 0.5 && textureDimensions(sceneTex, 0).x > 1u; }
// RGB is a multiplier for the mesh tint. The second layer is OpenGL normal XY and roughness.
struct SceneMaps { ink: vec3f, xy: vec2f, rough: f32 }
fn sceneMaps(uv: vec2f, layer: i32, tile: f32, dist: f32) -> SceneMaps {
  let lod = log2(max(1.0, dist * G.camFwd.w * f32(textureDimensions(sceneTex, 0).x) / tile)) + 0.4;
  let ink = textureSampleLevel(sceneTex, texSmp, uv / tile, layer, lod).rgb * 2.0;
  let nr = textureSampleLevel(sceneTex, texSmp, uv / tile, layer + 1, lod).rgb;
  return SceneMaps(ink, nr.xy * 2.0 - 1.0, nr.z);
}
// Old stone lanes, dark arcade slate, residential herringbone, polished plaza, freight concrete.
fn districtFloor(region: i32) -> i32 {
  let floors = array<i32, 5>(${district['quay-stone']}, ${district['arcade-slate']}, ${district['court-pavers']}, ${district['lobby-terrazzo']}, ${district.apron});
  return floors[region];
}

// Distance from the camera, stored in the HDR alpha channel for depth of field.
fn depthA(wpos: vec3f) -> f32 { return clamp(distance(wpos, G.camPos.xyz) / 400.0, 0.0, 1.0); }

// Surface textures. Layers: 0 asphalt, 1 pavement, 2 brick, 3 plaster, 4 facade, 5 metal, 6 cobble.
// The mip level comes from distance, so sampling is legal inside branches.
fn tileSize(layer: i32) -> f32 {
  var t = array<f32, 7>(3.0, 3.0, 1.0, 2.0, 2.09, 2.0, 2.0);
  return t[layer];
}
fn texLod(wpos: vec3f, tile: f32) -> f32 {
  let d = distance(wpos, G.camPos.xyz);
  return clamp(log2(max(d * G.camFwd.w * 1024.0 / tile, 1.0)) + 0.4, 0.0, 9.0);
}
fn matCol(uv: vec2f, layer: i32, wpos: vec3f) -> vec3f {
  let ts = tileSize(layer);
  return textureSampleLevel(texCol, texSmp, uv / ts, layer, texLod(wpos, ts)).rgb;
}
fn matNR(uv: vec2f, layer: i32, wpos: vec3f) -> vec3f {
  let ts = tileSize(layer);
  let t = textureSampleLevel(texNrm, texSmp, uv / ts, layer, texLod(wpos, ts)).rgb;
  return vec3f(t.xy * 2.0 - 1.0, t.z);
}
// Compact detail array: colour is authored around neutral 0.5 (multiplicative),
// followed by signed normal XY and linear roughness. Each layer wraps independently.
fn detailSample(uv: vec2f, tile: f32, layer: i32, dist: f32) -> vec3f {
  let lod = log2(max(1.0, dist * G.camFwd.w * 256.0 / tile)) + 0.4;
  return textureSampleLevel(detailTex, texSmp, uv / tile, layer, lod).rgb;
}
fn skyDir(dir: vec3f, lod: f32) -> vec3f {
  return textureSampleLevel(skyTex, texSmp, panoUv(dir), lod).rgb;
}
// The sky as the scene sees it: the panorama graded down to night.
fn nightSky(dir: vec3f, lod: f32) -> vec3f {
  return skyDir(dir, lod) * G.skyGrade.rgb;
}

fn hash21(p: vec2f) -> f32 {
  var p3 = fract(vec3f(p.x, p.y, p.x) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
fn vnoise(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2f(1, 0)), u.x), mix(hash21(i + vec2f(0, 1)), hash21(i + vec2f(1, 1)), u.x), u.y);
}
fn fbm(p: vec2f) -> f32 {
  return vnoise(p) * 0.55 + vnoise(p * 2.13 + 7.1) * 0.3 + vnoise(p * 4.7 + 3.3) * 0.15;
}
fn neon(i: f32) -> vec3f {
  var pal = array<vec3f, 8>(
    vec3f(1.0, 0.15, 0.6), vec3f(0.1, 0.9, 1.0), vec3f(1.0, 0.65, 0.1), vec3f(0.55, 0.3, 1.0),
    vec3f(0.2, 1.0, 0.55), vec3f(1.0, 0.25, 0.2), vec3f(0.3, 0.5, 1.0), vec3f(1.0, 0.9, 0.5));
  return pal[u32(i) % 8u];
}
fn zoneColor(z: f32) -> vec3f {
  var pal = array<vec3f, 5>(
    vec3f(0.45, 0.75, 1.0), vec3f(0.3, 0.95, 0.5), vec3f(1.0, 0.9, 0.25), vec3f(1.0, 0.55, 0.15), vec3f(1.0, 0.2, 0.25));
  return pal[u32(clamp(z, 0.0, 4.0))];
}
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715)))); }
fn staticCutaway(wpos: vec3f, px: vec2f, radius: f32) -> bool {
  if (wpos.y > G.focus.y + 2.6 && G.focus.w > 0.0) {
    let rd = normalize(wpos - G.camPos.xyz);
    if (rd.y < -0.03) {
      let t = (G.focus.y + 1.0 - wpos.y) / rd.y;
      return distance(wpos.xz + rd.xz*t, G.focus.xz) < radius*(0.8+0.2*ign(px));
    }
  }
  return false;
}
// The ground itself is never cut away, but a terrace or quay edge between the tactical camera
// and the operator would hide them completely. True where raised ground should be thinned
// with a screen-door dither inside a small window round the line of sight to their chest:
// they stay visible through it and the ground still reads as ground.
fn groundSeeThrough(wpos: vec3f, px: vec2f) -> bool {
  if (G.focus.w < 3.0 || wpos.y < G.focus.y + 1.2) { return false; }
  let rd = normalize(wpos - G.camPos.xyz);
  if (rd.y > -0.03) { return false; }
  let g = wpos + rd * ((G.focus.y + 1.0 - wpos.y) / rd.y);
  let k = 1.0 - smoothstep(0.7, 1.3, distance(g.xz, G.focus.xz));
  return ign(px) < 0.7 * k;
}
// Integer hash for which shopfronts are open, mirrored exactly in impacts.js so a round
// finds the same glass or shutter the facade shows (float hashes round differently on
// the CPU).
fn shopHash(cell: vec2f, seed: f32, side: f32) -> f32 {
  var h = u32(i32(cell.x)) * 747796405u + u32(i32(cell.y)) * 2891336453u + u32(seed * 64.0) * 277803737u + u32(round(side) + 8.0) * 1442695041u;
  h = (h ^ (h >> 16u)) * 2246822519u;
  h = h ^ (h >> 13u);
  return f32(h >> 8u) / 16777216.0;
}

// How much a far caster (a roofline, a tower) darkens the Lantern: the same in the shadow map and
// in the baked canyon map past it, so the two meet without a seam.
const FAR_SHADOW = 0.4;
// Key light visibility from the shadow map (2x2 PCF).
fn shadow(wpos: vec3f, n: vec3f) -> f32 {
  let lp = G.lightVP * vec4f(wpos + n * 0.12, 1.0);
  let uv = lp.xy * vec2f(0.5, -0.5) + 0.5;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 || lp.z > 1.0) { return 1.0; }
  let ts = 1.0 / 2048.0;
  let d = lp.z - 0.0016;
  var s = textureSampleCompareLevel(shadowTex, shadowSmp, uv + vec2f(-ts, -ts) * 0.6, d);
  s += textureSampleCompareLevel(shadowTex, shadowSmp, uv + vec2f(ts, -ts) * 0.6, d);
  s += textureSampleCompareLevel(shadowTex, shadowSmp, uv + vec2f(-ts, ts) * 0.6, d);
  s += textureSampleCompareLevel(shadowTex, shadowSmp, uv + vec2f(ts, ts) * 0.6, d);
  // The Lantern is a wide light seen through rain haze: a caster close to the receiver
  // (a kerb, a crate, the foot of a wall) shadows it fully, but one more than about 5 m
  // up the light (a roofline, a lamp post's head, a wire) throws a faint, wide shadow.
  // Two wider taps against a depth 5 m nearer the light find only those far casters.
  let far = d - 0.012;
  let f = (textureSampleCompareLevel(shadowTex, shadowSmp, uv + vec2f(-ts, ts) * 2.5, far)
    + textureSampleCompareLevel(shadowTex, shadowSmp, uv + vec2f(ts, -ts) * 2.5, far)) * 0.5;
  let vis = 1.0 - max(f - s * 0.25, 0.0) - FAR_SHADOW * (1.0 - f);
  return mix(1.0, vis, G.lightDir.w);
}
// How far inside the shadow square wpos lies: 1 well inside, falling to 0 at its edge and beyond,
// and 0 when shadows are off.
fn shadowReach(wpos: vec3f) -> f32 {
  let lp = G.lightVP * vec4f(wpos, 1.0);
  let uv = lp.xy * vec2f(0.5, -0.5) + 0.5;
  let e = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  return smoothstep(0.0, 0.08, e) * step(0.001, G.lightDir.w);
}
// The baked canyon map (openness.js) at a point of height y in one cell: how open the sky is (a
// point up a wall sees more of it than the street below) and whether the Lantern clears the
// building masses toward it.
fn canyonCell(c: vec4f, y: f32) -> vec2f {
  let base = c.a * 255.0 - 16.0;
  let top = c.g * 255.0 - 16.0;
  return vec2f(mix(c.r, 1.0, smoothstep(0.0, max(c.b * 255.0, 1.0), y - base)), smoothstep(top - 1.5, top + 1.5, y));
}
// Sky openness and Lantern visibility at wpos, a little out from the surface along n: bilinear over
// the four nearest cells, each read at its own reference height. Off the map, open.
fn canyon(wpos: vec3f, n: vec3f) -> vec2f {
  let N = textureDimensions(canyonTex, 0);
  let p = wpos.xz + n.xz * 0.6;
  if (N.x <= 1u || p.x < 0.0 || p.y < 0.0 || p.x > G.world.x || p.y > G.world.x) { return vec2f(1.0); }
  let q = p / (G.world.x / f32(N.x)) - 0.5;
  let i = vec2i(floor(q));
  let f = q - floor(q);
  let m = vec2i(N) - 1;
  let a = canyonCell(textureLoad(canyonTex, clamp(i, vec2i(0), m), 0), wpos.y);
  let b = canyonCell(textureLoad(canyonTex, clamp(i + vec2i(1, 0), vec2i(0), m), 0), wpos.y);
  let c = canyonCell(textureLoad(canyonTex, clamp(i + vec2i(0, 1), vec2i(0), m), 0), wpos.y);
  let d = canyonCell(textureLoad(canyonTex, clamp(i + vec2i(1, 1), vec2i(0), m), 0), wpos.y);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// Shelter from the rain at a point: 0 in the open, 1 under an awning, a canopy, the
// viaduct or an upper floor, and only below the lowest cover over it (doc 43).
fn shelter(p: vec2f, y: f32) -> f32 {
  let c = textureSampleLevel(coverTex, texSmp, p / G.world.x, 0.0);
  // Height bytes over 240 count the 5 m storeys of a mall tower the cover runs through (cover.js).
  let g = c.g * 255.0;
  let top = select(c.g * 25.5, (g - 235.0) * 5.0 - 2.5, g > 240.5);
  return c.r * (1.0 - smoothstep(top - 0.1, top + 0.3, y));
}

// Microfacet specular for one light: GGX distribution, Smith-Schlick visibility and
// Schlick Fresnel, times N.L. Diffuse in this renderer is albedo * N.L (the light
// colours carry the 1/pi), so the lobe is scaled by pi to stay in the same units.
fn ggx(n: vec3f, V: vec3f, L: vec3f, a: f32, f0: vec3f) -> vec3f {
  return lampGGX(n,V,L,a,f0,vec3f(0));
}
var<private> channel: vec2f = vec2f(0);
fn lampGGX(n: vec3f, V: vec3f, L: vec3f, a: f32, f0: vec3f, side: vec3f) -> vec3f {
  let H = normalize(L + V);
  let nl = max(dot(n, L), 0.0);
  let nv = max(dot(n, V), 0.03);
  let nh = max(dot(n, H), 0.0);
  let a2 = a * a;
  var energy = a2;
  var dn = nh * nh * (a2 - 1.0) + 1.0;
  if (any(side!=vec3f(0))) {
    // Reciprocal widths preserve the area of the GGX distribution.
    let along=dot(H,cross(side,n));
    let across=dot(H,side);
    dn=nh*nh*a2+along*along/36.+across*across*36.;
    // Suppress the broad bloom skirt of bright, distant fixtures.
    energy*=.38;
  }
  let k = a * 0.5;
  let vis = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
  let F = f0 + (1.0 - f0) * pow(1.0 - max(dot(V, H), 0.0), 5.0);
  return F * (energy / (dn * dn) * vis * nl);
}

// Ambient, the shadowed key light, the nearest point lights and the sky reflection.
// rough is perceptual roughness, f0 the reflectance at normal incidence; envK scales
// the sky reflection (sheltered and enclosed surfaces see less of the sky).
// Extra visibility of the key light that the shadow map cannot see: a reveal or a sill drawn
// on a flat wall shading the glass and the wall below it. Set per fragment; 1 elsewhere.
var<private> keyVis: f32 = 1.0;
// Where the shadow map is read, lifted off the wall for those drawn parts (a jamb's own point
// lies on the wall's face, where the wall would shadow itself).
var<private> keyLift: vec3f = vec3f(0.0);
// The canyon's share of the mirrored sky that lightingK() last used, for mirrorK() (1 elsewhere).
var<private> canyonSky: f32 = 1.0;
fn lighting(wpos: vec3f, n: vec3f, albedo: vec3f, rough: f32, f0: vec3f, envK: f32) -> vec3f {
  return lightingK(wpos, n, albedo, rough, f0, envK, 0.0, 0.0);
}
// As lighting(), with a second, broad specular lobe of weight haze. Rain-beaten water is
// not a flat film: drops, rings and the aggregate under it tilt it every way, so wet
// paving keeps a sharp lobe and spreads part of each lamp into a wide, soft pool. The
// two lobes share the energy (a convex mix), so nothing is added that the light lacks.
fn lightingK(wpos: vec3f, n: vec3f, albedo: vec3f, rough: f32, f0: vec3f, envK: f32, haze: f32, wet: f32) -> vec3f {
  let V = normalize(G.camPos.xyz - wpos);
  let nv = max(dot(n, V), 0.0);
  // Ambient Fresnel: rough surfaces never reach a full mirror at grazing angles. What
  // is reflected is not also diffused.
  let Fa = f0 + (max(vec3f(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0);
  let kd = albedo * (1.0 - Fa);
  // Hemisphere ambient: cool sky above, dimmer bounce below; less of both at the bottom of a canyon.
  let cv = canyon(wpos, n);
  canyonSky = mix(0.45, 1.0, cv.x);
  var col = kd * G.ambient.rgb * mix(vec3f(0.5, 0.46, 0.44), vec3f(1.0), n.y * 0.5 + 0.5) * mix(0.7, 1.0, cv.x);
  // Lamps and the Lantern are not points: a floor on the lobe width keeps highlights
  // from collapsing to single aliased pixels.
  let a = max(rough * rough, 0.012);
  let aH = max(a, 0.3);
  let L0 = G.lightDir.xyz;
  let nl0 = max(dot(n, L0), 0.0);
  if (nl0 > 0.0) {
    // The shadow map inside its square; the baked building shadows past it (and where a tower
    // outside the square shades into it), at a far caster's strength.
    let baked = 1.0 - FAR_SHADOW * 0.92 * (1.0 - cv.y);
    let sh = min(baked, mix(1.0, shadow(wpos + keyLift, n), shadowReach(wpos)));
    // The Lantern is already a wide source, so less of it goes into the haze; the
    // street lamps' pools should stand out against its sheen.
    var sp = ggx(n, V, L0, a, f0);
    if (haze > 0.0) { sp = mix(sp, ggx(n, V, L0, aH, f0), haze * 0.5); }
    col += G.lightCol.rgb * sh * keyVis * (kd * nl0 + sp);
  }
  if (G.flash.w > 0.0 && wet > 0.0) {
    let L = normalize(G.flash.xyz);
    // A grazing GGX peak can otherwise wash out a scan against wet paving.
    // Roll off the highlight before the envelope, preserving its pulse shape.
    let glint = ggx(n,V,L,max(.14,a),f0);
    col += vec3f(.70,.82,1.) * (.018 * wet * G.flash.w) * glint / (1. + glint);
  }
  var lampNormal=n;
  var lampSide=vec3f(0);
  if (any(channel!=vec2f(0))) {
    // At grazing incidence a finite lamp covers several ripples. Integrate
    // their tilt into a long lobe in the view plane; overhead use the flow.
    let grazing=smoothstep(.6,.95,length(V.xz));
    let bearing=mix(channel*select(-1.,1.,dot(channel,V.xz)>=0.),V.xz,grazing);
    lampNormal=normalize(mix(n,vec3f(0,1,0),.86*grazing));
    lampSide=normalize(cross(lampNormal,vec3f(bearing.x,0.,bearing.y)));
  }
  let count = u32(G.misc.x);
  for (var i = 0u; i < count; i++) {
    let l = G.lights[i];
    let Lv = l.pos.xyz - wpos;
    let d = length(Lv);
    if (d < l.pos.w) {
      let L = Lv / d;
      var att = 1.0 - d / l.pos.w;
      att = att * att;
      // A lamp has size, and rain keeps shaking the water: its image in a puddle is a
      // soft disc, not a point. Widen the lobe by the angle a lamp of about 0.6 m
      // subtends and scale it down to keep its energy.
      let aL = min(a + 0.3 / d, 1.0);
      var sp = lampGGX(lampNormal, V, L, aL, f0, lampSide) * (a * a / (aL * aL));
      if (haze > 0.0) { sp = mix(sp, ggx(n, V, L, aH, f0), haze); }
      col += l.col.rgb * l.col.a * att * (kd * max(dot(n, L), 0.0) + sp);
    }
  }
  // Sky reflection: the graded panorama blurred by roughness through the mip chain. The
  // directional lobe loses some energy as it widens; below the horizon it sees the
  // dark street instead of the sky.
  let R = reflect(-V, n);
  var sky = hazeColor(R);
  if (G.misc.w > 0.5) { sky = mirroredSky(R, nightSky(R, 1.0 + rough * 6.0)); }
  else { sky = skyline(R, sky, false); }
  col += sky * Fa * (1.0 - 0.5 * rough) * mix(0.12, 1.0, smoothstep(-0.25, 0.15, R.y)) * envK * canyonSky;
  return col;
}
// The second colour target (the "surface" buffer) tells the screen-space passes what each
// pixel is: its normal (octahedral, y as the pole), its roughness and how strongly it
// mirrors its surroundings. That last weight is exactly the factor lightingK() put on the
// sky reflection, so a pass that finds something nearer than the sky along the mirror
// direction can swap the one for the other without adding energy.
struct FOut { @location(0) color: vec4f, @location(1) surf: vec4f }
fn octEnc(n: vec3f) -> vec2f {
  let m = n.xzy;
  var p = m.xy / (abs(m.x) + abs(m.y) + abs(m.z));
  if (m.z < 0.0) { p = (1.0 - abs(p.yx)) * vec2f(select(-1.0, 1.0, p.x >= 0.0), select(-1.0, 1.0, p.y >= 0.0)); }
  return p * 0.5 + 0.5;
}
fn mirrorK(wpos: vec3f, n: vec3f, rough: f32, f0: vec3f, envK: f32) -> f32 {
  let nv = max(dot(n, normalize(G.camPos.xyz - wpos)), 0.0);
  let Fa = f0 + (max(vec3f(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0);
  return dot(Fa, vec3f(0.2126, 0.7152, 0.0722)) * (1.0 - 0.5 * rough) * envK * canyonSky;
}
// A lit surface, and one that only glows (a sign, a screen): rough, mirroring nothing.
fn surfOut(wpos: vec3f, n: vec3f, rough: f32, f0: vec3f, envK: f32) -> vec4f { return vec4f(octEnc(n), rough, sqrt(clamp(mirrorK(wpos, n, rough, f0, envK), 0.0, 1.0))); }
fn glowOut(col: vec3f, wpos: vec3f, n: vec3f) -> FOut { return FOut(vec4f(applyFog(col, wpos), depthA(wpos)), vec4f(octEnc(n), 1.0, 0.0)); }
// Rain on a surface: water fills the pores of stone, cloth and wood and darkens them;
// on anything it leaves a smooth film (doc 43: wet where the rain reaches).
fn wetRough(rough: f32, wet: f32) -> f32 { return mix(rough, min(rough, 0.16), wet); }
fn wetAlbedo(albedo: vec3f, wet: f32, porous: f32) -> vec3f { return albedo * (1.0 - 0.45 * wet * porous); }
${mistPockets}
// How much air lies between the camera and wpos (optical depth). The near field stays crisp; haze
// builds up beyond it (doc 11: layered depth haze), thinning with the height of what it hides. The
// rain mist (G.night.w) lies in the streets and thins out above the shopfronts: its mean along the
// hazy part of the ray, from 22 m out to the point, has a closed form.
fn fogDepth(wpos: vec3f, mist: f32) -> f32 {
  let d = distance(wpos, G.camPos.xyz);
  let hazy = max(d - 22.0, 0.0);
  let base = hazy * G.fogColor.a * exp(-max(wpos.y, 0.0) * 0.006);
  if (hazy == 0.0 || mist == 0.0) { return base; }
  var height = MIST_HEIGHT;
  if (G.weather.x >= 1.0) {
    let ray = (wpos.xz - G.camPos.xz) / d;
    height = mistHeight(G.camPos.xz + ray * min(d, 30.0));
  }
  let y0 = max(mix(G.camPos.y, wpos.y, min(22.0 / max(d, 0.001), 1.0)), 0.0);
  let y1 = max(wpos.y, 0.0);
  let e0 = exp(-y0 / height);
  let e1 = exp(-y1 / height);
  let mean = select(0.5 * (e0 + e1), height * (e0 - e1) / (y1 - y0), abs(y1 - y0) > 0.05);
  return base + hazy * mist * mean;
}
fn applyFog(col: vec3f, wpos: vec3f) -> vec3f {
  let f = 1.0 - exp(-fogDepth(wpos, G.night.w));
  return mix(col, hazeColor(normalize(wpos - G.camPos.xyz)), clamp(f, 0.0, 1.0));
}
`;

// Instance layout shared by the lit pass, the x-ray pass and the shadow pass.
const instanceVs = /* wgsl */`
struct Inst {
  @location(2) i0: vec4f,  // position, material id (+16 = static cut-away)
  @location(3) i1: vec4f,  // scale, emissive
  @location(4) i2: vec4f,  // rotation quaternion
  @location(5) i3: vec4f,  // colour, unused
  @location(6) i4: vec4f,  // material parameters
}
fn qrot(q: vec4f, v: vec3f) -> vec3f { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;

// A texel contains a row of the joint matrix. Reuse the interpolated rows for
// position and normal, then apply the outdoor instance transform as for any mesh.
const personSkin = /* wgsl */`
@group(1) @binding(0) var poses: texture_2d<f32>;
struct PersonVertex {
  @location(0) pos: vec3f,
  @location(1) nrm: vec4f,
  @location(7) color: vec4f,
  @location(8) surface: vec4u,
  @location(9) joints: vec4u,
  @location(10) weights: vec4f,
}
struct PersonPose { p: vec3f, n: vec3f }
fn skinPerson(v: PersonVertex, frames: vec4f) -> PersonPose {
  var p = vec3f(0.0);
  var n = vec3f(0.0);
  let local = vec4f(v.pos, 1.0);
  for (var j = 0u; j < 4u; j++) {
    let weight = v.weights[j];
    if (weight <= 0.0) { continue; }
    let x = i32(v.joints[j]) * 3;
    for (var i = 0; i < 3; i++) {
      let a = textureLoad(poses, vec2i(x + i, i32(frames.x)), 0);
      let b = textureLoad(poses, vec2i(x + i, i32(frames.y)), 0);
      let row = mix(a, b, frames.z);
      p[i] += dot(row, local) * weight;
      n[i] += dot(row.xyz, v.nrm.xyz) * weight;
    }
  }
  return PersonPose(p, n);
}
`;

// ---- Instanced primitives: buildings, props, characters ----
export const boxShader = common + instanceVs + personSkin + /* wgsl */`
struct VOut {
  @builtin(position) pos: vec4f,
  @location(0) wpos: vec3f,
  @location(1) nrm: vec3f,
  @location(2) @interpolate(flat) color: vec4f,
  @location(3) @interpolate(flat) params: vec4f,
  @location(4) @interpolate(flat) matf: f32,
  @location(5) lpos: vec3f,
  @location(6) @interpolate(flat) emis: f32,
  @location(7) @interpolate(flat) size: vec3f,
  @location(8) @interpolate(flat) rotation: vec4f,
  @location(9) @interpolate(flat) shape: f32,       // 1 for the box mesh (rounded arrises), 2 the cylinder
}
fn meshVertex(p: vec3f, n: vec3f, inst: Inst) -> VOut {
  var lp = p * inst.i1.xyz;
  // Tapered limbs: bit 32 of the material id scales the cross-section along local Y.
  if ((u32(inst.i0.w + 0.5) & 32u) != 0u) { let k = mix(inst.i4.z, inst.i4.w, p.y + 0.5); lp.x *= k; lp.z *= k; }
  let wp = qrot(inst.i2, lp) + inst.i0.xyz;
  var o: VOut;
  o.pos = G.viewProj * vec4f(wp, 1.0);
  o.wpos = wp;
  // Normals of non-uniformly scaled shapes need the inverse scale.
  o.nrm = qrot(inst.i2, n / max(inst.i1.xyz, vec3f(0.0001)));
  o.color = inst.i3;
  o.params = inst.i4;
  o.matf = inst.i0.w;
  o.lpos = lp;
  o.emis = inst.i1.w;
  o.size = inst.i1.xyz;
  o.rotation = inst.i2;
  o.shape = 0.0;
  return o;
}

// The box is the first shape in the mesh buffer (36 vertices from 0) and the cylinder the third
// (see basicShapes in gpu.js): 1 marks the box, 2 the cylinder.
@vertex fn vs(@builtin(vertex_index) vi: u32, @location(0) p: vec3f, @location(1) n: vec3f, inst: Inst) -> VOut {
  var o = meshVertex(p, n, inst);
  o.shape = select(select(0.0, 2.0, vi >= ${CYL_RANGE[0]}u && vi < ${CYL_RANGE[0] + CYL_RANGE[1]}u), 1.0, vi < ${BOX_VERTS}u);
  return o;
}
@vertex fn vsPerson(v: PersonVertex, inst: Inst) -> VOut {
  let pose = skinPerson(v, inst.i4);
  var o = meshVertex(pose.p, pose.n, inst);
  let garment = select(inst.i3.rgb * 0.48 + vec3f(0.025), inst.i3.rgb, v.color.a < 0.25);
  let shade = 0.72 + dot(v.color.rgb, vec3f(0.23, 0.67, 0.10)) * 0.52;
  o.color = vec4f(select(v.color.rgb, garment * shade, v.color.a < 0.75), 1.0);
  o.params = vec4f(f32(v.surface.y), 0.0, 0.0, 0.0);
  return o;
}

// ---- Close-range relief on flat walls ----
// A facade is one box, so its openings, sills and courses are drawn rather than modelled.
// Each is placed in wall coordinates (u along the wall, v up, in metres) and found along
// the view ray, so depth reads as depth: a reveal shows its side when seen at an angle, a
// sill or a course stands proud and hides what lies behind it, and the Lantern throws their
// shadows onto the wall and the glass. into: the wall-plane offset per metre of depth into
// the wall along the view ray; lit: the same toward the Lantern, per metre out of the wall.
// part: 0 the wall, 1 a ledge's front, 2 its top, 3 its underside, 4 a jamb, 5 a head,
// 6 an inner sill, 7 the glass or shutter at the back of an opening. z: metres out of the
// wall (ledges) or into it (openings); at: the hit point on that part's own plane.
struct Relief { part: i32, z: f32, at: vec2f }
fn ledge(lp: vec2f, into: vec2f, u0: f32, u1: f32, y0: f32, y1: f32, proud: f32) -> Relief {
  let q = lp - into * proud;
  if (q.x >= u0 && q.x <= u1 && q.y >= y0 && q.y <= y1) { return Relief(1, proud, q); }
  if (abs(into.y) > 1.0e-4) {
    // From above the top shows, from below the underside.
    let yy = select(y0, y1, into.y < 0.0);
    let z = (lp.y - yy) / into.y;
    let x = lp.x - into.x * z;
    if (z > 0.0 && z < proud && x >= u0 && x <= u1) { return Relief(select(3, 2, into.y < 0.0), z, vec2f(x, yy)); }
  }
  return Relief(0, 0.0, lp);
}
// Key-light visibility on the wall under a ledge whose underside is at y0.
fn ledgeShade(lp: vec2f, lit: vec2f, u0: f32, u1: f32, y0: f32, proud: f32, soft: f32) -> f32 {
  if (lit.y <= 0.0 || lp.y >= y0 || proud <= 0.0) { return 1.0; }
  let z = (y0 - lp.y) / lit.y;
  let x = lp.x + lit.x * z;
  return 1.0 - smoothstep(proud + soft, proud - soft, z) * smoothstep(u0 - soft, u0 + soft, x) * smoothstep(u1 + soft, u1 - soft, x);
}
fn opening(lp: vec2f, into: vec2f, o0: vec2f, o1: vec2f, depth: f32) -> Relief {
  if (lp.x < o0.x || lp.y < o0.y || lp.x > o1.x || lp.y > o1.y) { return Relief(0, 0.0, lp); }
  let tx = select((o0.x - lp.x) / min(into.x, -1.0e-5), (o1.x - lp.x) / max(into.x, 1.0e-5), into.x > 0.0);
  let ty = select((o0.y - lp.y) / min(into.y, -1.0e-5), (o1.y - lp.y) / max(into.y, 1.0e-5), into.y > 0.0);
  let z = min(min(tx, ty), depth);
  let at = lp + into * z;
  if (z >= depth) { return Relief(7, depth, at); }
  if (tx < ty) { return Relief(4, z, at); }
  return Relief(select(6, 5, into.y > 0.0), z, at);
}
// Key-light visibility at depth z inside an opening: does the ray to the light leave by it?
fn openingShade(at: vec2f, z: f32, lit: vec2f, o0: vec2f, o1: vec2f, soft: f32) -> f32 {
  let p = at + lit * z;
  return smoothstep(-soft, soft, min(min(p.x - o0.x, o1.x - p.x), min(p.y - o0.y, o1.y - p.y)));
}
// Rounded arrises on a box: within r of an edge the normal leans toward it, up to 45 degrees
// at the arris, as on a quarter-round fillet. Returns the lean (world space, to add to the
// face normal) and the distance to the nearest edge. foot: leave the bottom edges sharp
// (a wall or a kerb standing on the ground).
fn boxBevel(lpos: vec3f, size: vec3f, rot: vec4f, nw: vec3f, r: f32, foot: bool) -> vec4f {
  var nl = abs(qrot(vec4f(-rot.xyz, rot.w), nw));
  var h = size * 0.5;
  var p = lpos;
  var bend = vec3f(0.0);
  var dmin = 1.0e3;
  for (var i = 0; i < 3; i++) {
    if (nl[i] > 0.7) { continue; }
    if (foot && i == 1 && p.y < 0.0) { continue; }
    let d = h[i] - abs(p[i]);
    dmin = min(dmin, d);
    var e = vec3f(0.0);
    e[i] = sign(p[i]) * tan(clamp(1.0 - d / r, 0.0, 1.0) * 0.785398);
    bend += e;
  }
  return vec4f(qrot(rot, bend), dmin);
}

// Procedural sign glyphs: a grid of cells, each with a few random strokes.
fn glyphs(uv: vec2f, seed: f32) -> f32 {
  let cell = floor(uv);
  let f = fract(uv);
  let g = floor(f * 5.0);
  let m = step(0.12, f.x) * step(f.x, 0.88) * step(0.1, f.y) * step(f.y, 0.9);
  let h = hash21(cell * 7.3 + g * 1.7 + seed * 13.1);
  let row = step(0.55, hash21(vec2f(cell.x * 3.1 + g.y, cell.y + seed)));
  let colm = step(0.6, hash21(vec2f(cell.y * 5.7 + g.x, cell.x + seed * 2.0)));
  return m * max(step(0.62, h), max(row * step(0.3, h), colm * step(0.35, h)));
}

@fragment fn fs(in: VOut) -> FOut {
  let mi = u32(in.matf + 0.5);
  let mat = mi & 15u;
  var n = normalize(in.nrm);
  let time = G.camPos.w;

  // Camera cut-away: static geometry that hides the ground around the operator is
  // dithered out above waist height (doc 04: buildings between camera and operator).
  // Heights are taken from the operator's floor (focus.y), so it follows them up a stair;
  // the ground itself (bit 64: terraces, stairs, retaining walls) is never cut.
  // Small lamps a storey up (lanterns over a market walk, lamp heads) stay lit: they hide
  // nothing and the street reads dark without them.
  let lamp = mat == 2u && max(in.size.x, max(in.size.y, in.size.z)) < 0.6 && in.wpos.y < G.focus.y + 6.0;
  let cut = select(G.focus.w, min(2.0, G.focus.w), mat == 0u && in.params.x == ${SUB.BARK}.0);
  if ((mi & 80u) == 16u && !lamp && staticCutaway(in.wpos, in.pos.xy, cut)) { discard; }
  if ((mi & 64u) != 0u && groundSeeThrough(in.wpos, in.pos.xy)) { discard; }

  var albedo = in.color.rgb;
  var emissive = vec3f(0.0);
  // Surface response: perceptual roughness, reflectance at normal incidence, how
  // metallic it is, and how much rain darkens it (porous stone, cloth and wood).
  var rough = 0.7;
  var f0 = 0.04;
  var metal = 0.0;
  var porous = 0.6;
  var runoff = 0.0;    // water running down a wall from a sill or ledge
  let dist = distance(in.wpos, G.camPos.xyz);

  let isStatic = (mi & 16u) != 0u;
  // Rounded arrises on every box (not on tapered limbs): edges catch a line of light and rain
  // like worked stone or pressed metal instead of meeting at a knife edge. Faded out where the
  // fillet is narrower than a pixel, so it never shimmers.
  var bevel = vec3f(0.0);
  var edgeD = 1.0e3;
  if (in.shape > 0.5 && in.shape < 1.5 && (mi & 32u) == 0u) {
    let minS = min(in.size.x, min(in.size.y, in.size.z));
    let stone = mat == 0u && in.params.x == ${SUB.STONE}.0;
    var r = min(0.02, 0.15 * minS);
    if (mat == 1u) { r = 0.04; } else if (mat == 7u || mat == 9u) { r = min(0.03, 0.12 * minS); } else if (stone) { r = min(0.035, 0.25 * minS); }
    let b = boxBevel(in.lpos, in.size, in.rotation, n, r, mat == 1u || stone);
    edgeD = b.w;
    bevel = b.xyz * smoothstep(0.6, 2.0, r / max(dist * G.camFwd.w, 1.0e-4));
  } else if (in.shape > 1.5) {
    // A cylinder's rims (posts, bollards, poles): for the paint chipped along them.
    let nc = qrot(vec4f(-in.rotation.xyz, in.rotation.w), n);
    edgeD = select(in.size.y * 0.5 - abs(in.lpos.y), in.size.x * 0.5 - length(in.lpos.xz), abs(nc.y) > 0.7);
  }
  var sceneLayer = -1;
  var surface = -1;
  var meters = 2.0;
  if (mat == 1u) {
    // Building facade: textured walls, framed windows with sills, and a room behind each
    // pane that shifts with the view angle, so the glass has depth.
    let grime = fbm(vec2f(in.wpos.x + in.wpos.z, in.wpos.y * 0.35) * 0.35 + in.params.x);
    if (n.y > 0.5) {
      // Roof: gravel with tar seams.
      let seam = min(step(0.97, fract(in.wpos.x / 3.0)) + step(0.97, fract(in.wpos.z / 3.0)), 1.0);
      albedo *= (0.42 + 0.25 * grime + 0.14 * vnoise(in.wpos.xz * 7.0)) * (1.0 - 0.3 * seam);
      rough = 0.78 - 0.2 * seam; porous = 0.8;
      // The parapet's coping runs round the roof's edge: washed stone, and inside it the shadow
      // line of the upstand. Kept a pixel wide at least, so it never shimmers from above.
      let hs = in.size.xz * 0.5;
      let rimD = min(hs.x - abs(in.lpos.x), hs.y - abs(in.lpos.z));
      let pxw = max(dist * G.camFwd.w, 0.002);
      let rim = 1.0 - smoothstep(0.26 - pxw, 0.26 + pxw, rimD);
      let lip = (1.0 - rim) * (1.0 - smoothstep(0.26, 0.26 + max(0.22, pxw * 2.0), rimD));
      albedo = mix(albedo * (1.0 - 0.55 * lip), vec3f(0.3, 0.29, 0.27) * (0.75 + 0.5 * grime), rim);
      rough = mix(rough, 0.6, rim); porous = mix(porous, 0.5, rim);
    } else if (n.y < -0.5) {
      albedo *= 0.3;
      rough = 0.9;
    } else {
      let alongX = abs(n.x) <= 0.5;
      let u = select(in.wpos.z, in.wpos.x, alongX);
      let v = in.wpos.y;
      let T = select(vec3f(0.0, 0.0, 1.0), vec3f(1.0, 0.0, 0.0), alongX);
      let Y = vec3f(0.0, 1.0, 0.0);
      let cw = max(in.params.z, 1.0);
      let ch = 3.3;
      let cell = vec2f(floor(u / cw), floor(v / ch));
      let f = vec2f(fract(u / cw), fract(v / ch));
      let lp = f * vec2f(cw, ch);          // metres into the bay: along the wall, up from its floor
      let side = abs(n.x) * 17.0 + n.z * 5.0 + n.x * 3.0;
      let h1 = hash21(cell + vec2f(in.params.x * 1.31 + side, in.params.x * 0.77));
      let h2 = hash21(cell * 1.7 + vec2f(in.params.x + 11.0, side));
      let style = fract(in.params.x * 0.37);
      let accent = neon(in.params.w);
      let Vw = normalize(G.camPos.xyz - in.wpos);
      let vn = max(dot(Vw, n), 0.14);
      let into = -vec2f(dot(Vw, T), Vw.y) / vn;      // where the view ray travels behind the wall, per metre of depth
      let detail = 1.0 - smoothstep(160.0, 420.0, dist);
      let texOn = G.misc.w > 0.5;
      // Relief (reveals, sills, courses, the fascia) is drawn at full depth up close and
      // flattens out where it would shrink under a pixel.
      let near = 1.0 - smoothstep(70.0, 150.0, dist);
      // The Lantern across this wall: plane offset per metre out of it toward the light.
      let L0 = G.lightDir.xyz;
      let ln = dot(L0, n);
      let lit = select(vec2f(0.0, -1.0e3), vec2f(dot(L0, T), L0.y) / max(ln, 0.08), ln > 0.0);
      // Per building: whether its floors are marked by courses that stand proud of the wall,
      // and the finish of its window frames (black, bronze, grey or pale anodised metal).
      let hb = fract(in.params.x * 0.731 + 0.17);
      let proud = select(0.0, mix(0.035, 0.07, hb), hb > 0.22) * near;
      let hf = fract(in.params.x * 0.513 + 0.41);
      var frameCol = vec3f(0.035, 0.037, 0.042);
      if (hf > 0.72) { frameCol = vec3f(0.36, 0.36, 0.35); } else if (hf > 0.45) { frameCol = vec3f(0.13, 0.135, 0.14); } else if (hf > 0.3) { frameCol = vec3f(0.07, 0.05, 0.035); }
      // Window shape varies per building: ribbon glazing, punched windows or tall bays.
      var w0 = vec2f(0.14, 0.24); var w1 = vec2f(0.86, 0.8);
      if (style < 0.33) { w0 = vec2f(0.03, 0.3); w1 = vec2f(0.97, 0.78); }
      else if (style > 0.7) { w0 = vec2f(0.24, 0.14); w1 = vec2f(0.76, 0.9); }
      var shop = 0.0;      // 1: the lit fascia board, 0.5: a rolled shutter
      var e = vec3f(0.0);
      var w = 0.0;         // glass
      var frame = 0.0;     // window or shopfront frame
      var trim = 0.0;      // stone: courses, sills and the fascia's cap
      var hollow = 1.0;    // ambient reaching into a reveal
      var sky = 1.0;       // Lantern reaching past ledges and reveals
      var nS = n;          // shading normal of the visible part
      let nWall = n;
      var at = lp;         // where on its own plane the visible part is hit
      var rel = Relief(0, 0.0, lp);
      var o0 = vec2f(0.0); var o1 = vec2f(0.0);
      var bars = vec2f(0.0, 0.0);     // glazing bars: x = mullions, y = transom height (fraction of the opening, 0 none)
      var sillY = -1.0e3;  // underside of the sill or fascia over the wall below
      var sillU = vec2f(-1.0e3, 1.0e3);
      let top = step(in.size.y * 0.5 - 0.75, in.lpos.y);   // parapet band at the top of the mass
      let yTop = in.wpos.y - in.lpos.y + in.size.y * 0.5;  // height of the roof line
      var sunk = false;    // a sunk panel of the parapet (an opening with no glass)
      var housing = 0.0;   // the box over a rolled shutter
      var guide = 0.0;     // a shutter's channels and bottom rail
      let litFrac = clamp(in.params.y * G.night.y, 0.0, 0.9);
      if (v < ch) {
        // Ground floor: shop windows set back between piers, over a granite plinth and under
        // a lettered fascia board that stands out from the wall; or a shutter.
        let open = step(0.35, shopHash(cell, in.params.x, side));
        o0 = vec2f(0.05, 0.08) * vec2f(cw, ch); o1 = vec2f(0.95, 0.72) * vec2f(cw, ch);
        bars = vec2f(select(0.0, 1.0, cw > 3.1), 0.78);
        let fascia = 0.09 * near;
        rel = ledge(lp, into, -1.0e3, 1.0e3, 0.76 * ch, 0.96 * ch, fascia);
        // (The cornice over the ground floor and the plinth under the windows are real
        // geometry, laid by the frontage dressing.)
        sky = ledgeShade(lp, lit, -1.0e3, 1.0e3, 0.76 * ch, fascia, 0.03);
        sillY = 0.76 * ch;
        if (open < 0.5) {
          // A rolled shutter hangs from a steel box over the opening, under the fascia, and runs
          // in channels down both jambs.
          let hp = 0.13 * near;
          let hb = ledge(lp, into, o0.x - 0.05, o1.x + 0.05, o1.y - 0.18, 0.755 * ch, hp);
          if (rel.part == 0 && hb.part != 0) { rel = hb; housing = 1.0; }
          sky *= ledgeShade(lp, lit, o0.x - 0.05, o1.x + 0.05, o1.y - 0.18, hp, 0.02);
          sillY = o1.y - 0.18; sillU = vec2f(o0.x - 0.05, o1.x + 0.05);
        }
        if (rel.part == 0) { rel = opening(lp, into, o0, o1, select(0.1, 0.22, open > 0.5) * near); }
        at = rel.at;
        let onFascia = housing < 0.5 && rel.part != 0 && rel.part < 4 && rel.at.y > 0.7 * ch && rel.at.y < ch - 0.01;
        if (onFascia && rel.part == 1) {
          // Fascia: each shop gets its own board from the sign atlas, read where the ray meets
          // the board's face, so the lettering stands out from the wall.
          let fy = at.y / ch;
          let uq = cell.x * cw + at.x;
          let bw = cw * 2.0;
          let bi = floor(hash21(vec2f(floor(uq / bw), in.params.x + side)) * 64.0);
          // Lettering reads left to right from the street, whichever way the wall faces.
          let mirror = (alongX && n.z < 0.0) || (!alongX && n.x > 0.0);
          let fu = select(fract(uq / bw), 1.0 - fract(uq / bw), mirror);
          let buv = (vec2f(bi % 4.0, floor(bi / 4.0)) + vec2f(fu, 1.0 - (fy - 0.76) / 0.2)) * vec2f(0.25, 0.03125);
          let tx = textureSampleLevel(signTex, texSmp, buv, clamp(log2(max(dist * 0.03, 1.0)), 0.0, 6.0)).r;
          let ink = select(glyphs(vec2f(uq * 0.9, fy * 4.0), in.params.x), tx, texOn);
          // A thin metal edge frames the board.
          let rim = (1.0 - smoothstep(0.02, 0.035, min(at.y - 0.76 * ch, 0.96 * ch - at.y))) * near;
          // The board is lit with the frontage's signs (lamps.js); unlit it is a dull painted board.
          let board = lampNow((in.wpos + T * (0.5 * cw - lp.x)).xz, 1).x;
          e = accent * (0.18 + 1.5 * ink * mix(0.1, 1.0, board)) * mix(0.25, 1.0, board) * (0.35 + 0.65 * open) * (1.0 - rim);
          w = 1.0; shop = 1.0; frame = rim;
        } else if (onFascia) {
          // The board's cap catches the light and the rain; its underside is in shade.
          trim = 1.0; frame = 1.0;
        } else if (rel.part == 7) {
          let sf = (at - o0) / (o1 - o0);
          if (open > 0.5) {
            // Shelves: rows of coloured stock on the back wall of the shop.
            let ri = sf + into * 0.5;
            let back = step(0.0, ri.x) * step(ri.x, 1.0) * step(0.0, ri.y) * step(ri.y, 1.0);
            let sc = floor(ri * vec2f(16.0, 5.0));
            let stock = mix(vec3f(0.6, 0.55, 0.48), neon(floor(hash21(sc + cell * 3.7) * 8.0)), 0.45) * step(0.3, fract(ri.y * 5.0)) * step(0.18, fract(ri.x * 16.0)) * step(0.3, hash21(sc * 1.3 + cell));
            let shopLight = mix(accent, vec3f(1.0, 0.9, 0.78), 0.6);
            // The shop's lights come on with the rooms above it.
            let on = mix(0.08, 1.0, lampNow(vec2f(u - lp.x + in.params.x * 7.0, in.params.x * 53.0 + side * 3.0 + 600.0), 2).x);
            e = (shopLight * mix(0.14, 0.3, back) + stock * back * 0.34) * on;
            w = 1.0;
          } else if (texOn) {
            albedo = detailSample(vec2f(cell.x * cw + at.x, -at.y), 2.5, ${detail.shutter}, dist) * 0.38; shop = 0.5;
          } else { albedo *= 0.4; shop = 0.5; }
          if (open < 0.5) {
            // The channels the shutter runs in down both jambs, and its bottom rail with a lock.
            let rail = 1.0 - smoothstep(0.045, 0.055, min(at.x - o0.x, o1.x - at.x));
            let foot = 1.0 - smoothstep(0.06, 0.07, at.y - o0.y);
            let lock = foot * (1.0 - smoothstep(0.05, 0.06, abs(at.x - 0.5 * (o0.x + o1.x))));
            guide = max(rail, foot) * near;
            albedo = mix(albedo, vec3f(0.07, 0.075, 0.08) * (0.8 + 0.4 * grime), guide) + vec3f(0.06, 0.055, 0.05) * lock * near;
          }
        } else if (rel.part != 0 && rel.part < 4 && housing < 0.5) {
          trim = 1.0;
        }
        // Rain gathers in the gutter of the fascia and drips down the piers.
        let trail = smoothstep(0.5, 0.78, vnoise(vec2f(u * 3.7 + cell.x * 5.0, v * 0.3)));
        runoff = trail * step(lp.y, 0.76 * ch) * (1.0 - smoothstep(0.0, 1.6, 0.76 * ch - lp.y)) * 0.6;
      } else if (top < 0.5) {
        o0 = w0 * vec2f(cw, ch); o1 = w1 * vec2f(cw, ch);
        bars = select(vec2f(select(0.0, 1.0, o1.x - o0.x > 1.1), select(0.0, 0.68, style > 0.7)), vec2f(max(floor((o1.x - o0.x) / 1.3), 1.0), 0.0), style < 0.33);
        let deep = select(select(0.15, 0.2, style > 0.7), 0.08, style < 0.33) * near;
        // The course of the floor above and of this one, then the sill: a stone sill under
        // each punched window, a sill course under ribbon glazing.
        rel = ledge(lp, into, -1.0e3, 1.0e3, ch, ch + 0.2, proud);
        let here = ledge(lp, into, -1.0e3, 1.0e3, 0.0, 0.2, select(0.0, proud, cell.y > 1.5));
        if (here.part != 0 && (rel.part == 0 || here.z > rel.z)) { rel = here; }
        let ribbon = style < 0.33;
        sillU = select(vec2f(o0.x - 0.06, o1.x + 0.06), vec2f(-1.0e3, 1.0e3), ribbon);
        let sh = select(0.075, 0.11, ribbon);
        let sp = select(0.055, 0.04, ribbon) * near;
        sillY = o0.y - sh;
        let sill = ledge(lp, into, sillU.x, sillU.y, sillY, o0.y, sp);
        if (sill.part != 0 && (rel.part == 0 || sill.z > rel.z)) { rel = sill; }
        sky = ledgeShade(lp, lit, -1.0e3, 1.0e3, ch, proud, 0.02) * ledgeShade(lp, lit, sillU.x, sillU.y, sillY, sp, 0.02)
          * ledgeShade(vec2f(lp.x, v), lit, -1.0e3, 1.0e3, yTop - 0.74, 0.12 * near, 0.02);
        if (rel.part == 0) { rel = opening(lp, into, o0, o1, deep); }
        at = rel.at;
        if (rel.part != 0 && rel.part < 4) { trim = 1.0; }
        if (rel.part == 7) {
          let wf = (at - o0) / (o1 - o0);
          // Each room switches on at its own time along the nightfall track, a floor of a building
          // in runs of a few windows (lamps.js).
          let roomKey = vec2f(u - lp.x + in.params.x * 7.0, in.params.x * 53.0 + cell.y * 12.0 + side * 3.0);
          let lit2 = step(1.0 - litFrac, h1) * lampNow(roomKey, 2).x;
          var wc = mix(vec3f(1.0, 0.74, 0.42), vec3f(0.55, 0.78, 1.0), step(0.55, h2));
          wc = mix(wc, accent, step(0.9, h2));
          // The room: back wall with furniture shapes and a ceiling lamp, darker side walls.
          let ri = wf + into * 0.42;
          let back = step(0.0, ri.x) * step(ri.x, 1.0) * step(0.0, ri.y) * step(ri.y, 1.0);
          let furn = 1.0 - 0.6 * step(ri.y, 0.2 + 0.28 * hash21(cell * 3.1 + floor(ri.x * 3.0)));
          let lamp = 1.0 + 1.6 * exp(-dot(ri - vec2f(0.5, 0.92), ri - vec2f(0.5, 0.92)) * 16.0);
          var room = wc * mix(0.28, 0.72 * furn * lamp, back);
          // A blind pulled part way down.
          let blind = step(1.0 - 0.55 * h2 * step(0.4, h1), wf.y);
          room = mix(room, wc * 0.5, blind);
          e = room * lit2 * (0.45 + 1.0 * h2);
          w = 1.0;
        }
        // Rain gathers on each sill and runs down the wall beneath it in uneven streaks.
        let under = step(sillU.x + 0.04, lp.x) * step(lp.x, sillU.y - 0.04) * step(lp.y, sillY);
        let trail = smoothstep(0.45, 0.75, vnoise(vec2f(u * 4.3 + cell.x * 7.0, v * 0.35)));
        runoff = under * trail * (1.0 - smoothstep(0.0, 1.3, sillY - lp.y));
      } else {
        // Parapet: a cornice at the roof line, a sunk panel over each bay, and a stone coping
        // over a drip that sheds the rain clear of the wall. Heights here are world metres.
        let lq = vec2f(lp.x, v);
        let cp = 0.12 * near;
        let kp = 0.075 * near;
        rel = ledge(lq, into, -1.0e3, 1.0e3, yTop - 0.2, yTop, kp);
        let cornice = ledge(lq, into, -1.0e3, 1.0e3, yTop - 0.74, yTop - 0.57, cp);
        if (cornice.part != 0 && (rel.part == 0 || cornice.z > rel.z)) { rel = cornice; }
        sky = ledgeShade(lq, lit, -1.0e3, 1.0e3, yTop - 0.2, kp, 0.02);
        sillY = yTop - 0.2;
        if (rel.part == 0) {
          o0 = vec2f(0.1 * cw, yTop - 0.5); o1 = vec2f(0.9 * cw, yTop - 0.28);
          rel = opening(lq, into, o0, o1, 0.05 * near);
          sunk = rel.part != 0;
        }
        at = rel.at;
        if (rel.part != 0 && rel.part < 4) { trim = 1.0; }
        // Drips from the coping's edge, and grime washed out of the panels' sills.
        let trail = smoothstep(0.5, 0.8, vnoise(vec2f(u * 4.1 + cell.x * 3.0, v * 0.4)));
        runoff = trail * step(lq.y, yTop - 0.2) * (1.0 - smoothstep(0.0, 0.5, yTop - 0.2 - lq.y)) * 0.7;
      }
      // Inside an opening the reveals take the wall's own finish and less of the sky; the
      // back plane holds a frame round the glass and its glazing bars.
      if (rel.part >= 4) {
        let ed0 = min(min(at.x - o0.x, o1.x - at.x), min(at.y - o0.y, o1.y - at.y));
        hollow = mix(0.68, 0.95, smoothstep(0.0, 0.2, ed0)) * select(1.0, mix(0.95, 0.78, rel.z / 0.22), rel.part < 7);
        sky *= openingShade(at, rel.z, lit, o0, o1, 0.012);
        if (rel.part == 4) { nS = -T * sign(into.x); }
        else if (rel.part == 5) { nS = -Y; }
        else if (rel.part == 6) { nS = Y; }
        else if (shop != 0.5 && !sunk) {
          let fw = select(0.055, 0.07, v < ch);
          let ex = min(at.x - o0.x, o1.x - at.x);
          let ey = min(at.y - o0.y, o1.y - at.y);
          let ed = min(ex, ey);
          let outward = select(Y * sign(at.y - 0.5 * (o0.y + o1.y)), T * sign(at.x - 0.5 * (o0.x + o1.x)), ex < ey);
          // Frame and bars: box sections with their arrises rounded, so each catches a line of light.
          var bar = 0.0;
          var across = vec3f(0.0);
          let bwid = select(0.026, 0.03, v < ch) * mix(1.6, 1.0, near);
          if (bars.x > 0.5) {
            let pitch = (o1.x - o0.x) / (bars.x + 1.0);
            let bu = at.x - o0.x;
            let k = clamp(round(bu / pitch), 1.0, bars.x);
            let dx = bu - k * pitch;
            if (abs(dx) < bwid) { bar = 1.0; across = T * (dx / bwid); }
          }
          if (bars.y > 0.0) {
            let dy = at.y - mix(o0.y, o1.y, bars.y);
            if (abs(dy) < bwid) { bar = 1.0; across = Y * (dy / bwid); }
          }
          if (ed < fw) {
            frame = 1.0;
            let inner = smoothstep(fw - 0.018, fw, ed);
            let outer = 1.0 - smoothstep(0.0, 0.012, ed);
            nS = normalize(n - outward * inner * 0.9 + outward * outer * 0.7);
            hollow = min(hollow, 0.75 + 0.25 * smoothstep(0.0, 0.03, ed));
          } else if (bar > 0.5) {
            frame = 1.0;
            nS = normalize(n + across * 0.9);
          } else {
            // Each pane sits a little out of true, so lamps and sky break from pane to pane.
            let paneId = floor((at - o0) / max((o1 - o0) / vec2f(bars.x + 1.0, select(1.0, 2.0, bars.y > 0.0)), vec2f(0.05)));
            let tilt = vec2f(hash21(paneId + cell * 3.3 + 0.7), hash21(paneId * 1.9 + cell + 5.1)) - 0.5;
            nS = normalize(n + (T * tilt.x + Y * tilt.y) * 0.035 * near);
          }
          w = w * (1.0 - frame);
        }
      }
      // Wall surface: brick, plaster or facade panels, chosen per building.
      var wl = 2 + i32(fract(in.params.x * 0.618) * 3.0);
      var wallN = vec2f(0.0);
      let pane = w > 0.5 || shop == 0.5;
      if (texOn) {
        // Anchor a whole facade to its block, including skybridges spanning a boundary.
        let region = districtAt((in.wpos - qrot(in.rotation, in.lpos)).xz);
        if (region == ${STYLE.OLDTOWN} && wl == 4) { wl = 2; }
        if (region == ${STYLE.DOCK} && wl == 4) { wl = 5; }
        if (region == ${STYLE.NEON} && v < ch && wl == 2) { wl = 3; }
        if (region == ${STYLE.CORPORATE} && wl == 2) { wl = 4; }
        if (shop == 0.5) {
          let shutter = detailSample(vec2f(cell.x * cw + at.x, -at.y), 2.5, ${detail.shutter + 1}, dist);
          wallN = (shutter.xy * 2.0 - 1.0) * vec2f(1.0, -1.0);
          rough = clamp(shutter.z, 0.25, 0.8); metal = 0.6; porous = 0.0;
        } else if (region == ${STYLE.ARCOLOGY} && hasSceneMaps() && !pane) {
          let tile = sceneMaps(vec2f(u, -v), ${district['ribbed-cladding']}, 2.0, dist);
          albedo *= tile.ink; wallN = tile.xy; rough = clamp(tile.rough, 0.2, 0.9); metal = 0.5; porous = 0.0;
        } else if (wl == 4 && v >= ch && f.y < 0.22 && !pane && trim == 0.0) {
          // Enamel service panels between glazed floors on metal-clad buildings.
          albedo *= detailSample(vec2f(u, -v), 2.0, ${detail.enamel}, dist) * 2.0;
          let nr = detailSample(vec2f(u, -v), 2.0, ${detail.enamel + 1}, dist);
          wallN = (nr.xy * 2.0 - 1.0) * vec2f(1.0, -1.0);
          rough = clamp(nr.z, 0.18, 0.7); f0 = 0.05; porous = 0.0;
        } else {
          // Two samples of the wall map at scales that never line up, blended by a broad
          // mottle, so no tile repeats across a frontage; a finer pass of its relief on top.
          let uv = vec2f(u, v);
          let c1 = matCol(uv, wl, in.wpos);
          let c2 = matCol(uv * 0.43 + vec2f(0.37, 0.71), wl, in.wpos);
          let mixK = smoothstep(0.3, 0.7, vnoise(uv * 0.23 + in.params.x));
          albedo *= mix(c1, c2, mixK * 0.6) * 3.4;
          let nr = matNR(uv, wl, in.wpos);
          let nf = matNR(uv * 2.7 + vec2f(0.53, 0.19), wl, in.wpos);
          wallN = nr.xy + nf.xy * 0.45 * (1.0 - smoothstep(4.0, 14.0, dist));
          rough = mix(0.5, 0.95, nr.z);
          porous = select(0.9, 0.35, wl == 4);
        }
      } else { rough = 0.8; }
      // Broad weathering at two scales and the parapet band.
      let mottle = vnoise(vec2f(u * 0.08 + in.params.x, v * 0.06));
      albedo = albedo * (0.75 + 0.5 * grime) * (0.88 + 0.24 * mottle) * (1.0 + 0.1 * top);
      if (trim > 0.5) {
        // Courses, sills and caps: a paler, finer stone than the wall. The top is washed to
        // shed the rain; the underside is in its own shade.
        albedo = mix(albedo, vec3f(0.3, 0.29, 0.27) * (0.7 + 0.6 * grime), select(0.6, 0.2, frame > 0.5));
        if (rel.part == 2) { nS = normalize(Y + n * 0.25); }
        else if (rel.part == 3) { nS = -Y; albedo *= 0.6; }
        rough = mix(rough, 0.62, 0.6); porous = 0.6;
      }
      if (top > 0.5 && v >= ch && trim > 0.5 && at.y > yTop - 0.2) {
        // The coping is washed paler than the cornice and the wall by the rain it sheds.
        albedo *= 1.3;
      }
      if (housing > 0.5) {
        // The shutter box: painted steel with a seam along it, its top shedding the rain and a
        // dark slot along its underside where the shutter comes out.
        let seam = 1.0 - smoothstep(0.006, 0.012, abs(at.y - (o1.y + 0.02)));
        albedo = vec3f(0.12, 0.125, 0.13) * (0.75 + 0.5 * grime) * (0.88 + 0.24 * vnoise(vec2f(u * 1.7, 4.0))) * (1.0 - 0.5 * seam * near);
        if (rel.part == 2) { nS = normalize(Y + n * 0.25); }
        else if (rel.part == 3) { nS = -Y; albedo *= 0.2; }
        wallN = vec2f(0.0); rough = 0.42; metal = 0.55; porous = 0.0;
      }
      if (guide > 0.5) { wallN = vec2f(0.0); rough = 0.38; metal = 0.7; }
      if (rel.part == 0 && trim == 0.0) {
        // Black crust gathers just beneath each projecting course and sill, and pale lime and
        // dark damp streaks run down from it.
        let dropC = select(1.0e3, ch - lp.y, proud > 0.0);
        let dropS = select(1.0e3, sillY - lp.y, lp.y < sillY && lp.x > sillU.x && lp.x < sillU.y);
        // and under the parapet's cornice, on the top floor.
        let dropP = select(select(1.0e3, yTop - 0.74 - v, v < yTop - 0.74), yTop - 0.2 - v, v < yTop - 0.2 && v > yTop - 0.57);
        let drop = min(min(dropC, dropS), dropP);
        let st = vnoise(vec2f(u * 5.3 + cell.x * 3.0, v * 0.22));
        albedo *= 1.0 - 0.38 * exp(-drop * 9.0) * near;
        albedo = mix(albedo, albedo * 0.62, smoothstep(0.55, 0.8, st) * exp(-drop * 0.9));
        albedo = mix(albedo, vec3f(0.33, 0.32, 0.3), smoothstep(0.7, 0.9, vnoise(vec2f(u * 2.1 + 9.0, v * 0.15))) * exp(-drop * 1.4) * 0.22);
        // The foot of the wall: rain splash and rising damp.
        let foot = 1.0 - smoothstep(0.0, 0.7 + 0.5 * mottle, v - floorCell(in.wpos.xz + n.xz * 0.35).x);
        albedo *= 1.0 - 0.3 * foot;
        // Arrises worn pale at the corners of the mass.
        let wear = (1.0 - smoothstep(0.0, 0.1 + 0.08 * st, edgeD)) * smoothstep(0.35, 0.7, vnoise(vec2f(u * 9.0, v * 4.0))) * near;
        albedo = mix(albedo, albedo * 1.35 + 0.015, wear * 0.7);
        rough = mix(rough, 0.95, wear * 0.5);
      }
      let avg = mix(vec3f(1.0, 0.74, 0.42), vec3f(0.55, 0.78, 1.0), 0.45) * litFrac * 0.3 * roomShare();
      emissive = mix(avg * step(ch, v), e * w, detail) * in.emis;
      albedo = mix(albedo, frameCol * (0.85 + 0.3 * grime), frame * detail * (1.0 - step(0.9, shop)));
      albedo = mix(albedo, vec3f(0.014, 0.018, 0.026), w * detail * (1.0 - step(0.9, shop)));
      albedo *= hollow;
      let inset = w > 0.5 || frame > 0.5 || rel.part >= 4 || housing > 0.5;
      n = normalize(nS + select((T * wallN.x + Y * wallN.y) * 0.7, vec3f(0.0), inset && shop != 0.5));
      keyVis = mix(1.0, sky, near);
      keyLift = select(vec3f(0.0), (L0 + nWall) * 0.06, inset);
      // Glass is smooth and dielectric; rain leaves faint runs and grime gathers at the foot
      // of each pane. Frames are painted or anodised metal.
      let glass = w * detail * (1.0 - step(0.9, shop));
      let runs = smoothstep(0.55, 0.85, vnoise(vec2f(at.x * 14.0 + cell.x * 3.0, at.y * 0.9)));
      let foul = 1.0 - smoothstep(0.0, 0.25, at.y - o0.y);
      rough = mix(mix(rough, 0.32, frame * detail), mix(0.04, 0.2, max(runs * 0.6, foul * 0.5) * near), glass);
      albedo = mix(albedo, albedo + vec3f(0.012, 0.011, 0.01), glass * foul * near);
      metal = max(metal, 0.55 * frame * detail) * (1.0 - glass);
      porous *= 1.0 - w;
      runoff *= 1.0 - w;
    }
  } else if (mat == 2u) {
    // Neon tube / light strip. p0 flicker seed, p1 = 2 blinks (aircraft warning light).
    var fl = 1.0;
    let ph = in.params.x * 40.0;
    fl = 0.86 + 0.14 * sin(time * 9.0 + ph) * step(0.82, fract(ph * 0.37));
    fl *= mix(1.0, 0.25, step(0.985, hash21(vec2f(floor(time * 14.0), ph))));
    if (in.params.y > 1.5) { fl = step(0.7, fract(time * 0.6 + ph)); }
    var glow = in.color.rgb;
    if (isStatic && in.params.y < 1.5) {
      // Lamp heads and neon switch on along the nightfall track with the light they throw
      // (lamps.js); unlit, they are dark glass. Status lights low on cabinets and doors stay on.
      let c0 = in.wpos - qrot(in.rotation, in.lpos);
      let small = max(in.size.x, max(in.size.y, in.size.z)) < 0.6;
      if (!(small && c0.y < 2.0)) {
        let s = lampNow(c0.xz, select(1, 0, small));
        fl *= mix(0.03, 1.0, s.x);
        glow = warmTint(glow, s.y);
      }
    }
    return glowOut(glow * in.emis * fl, in.wpos, n);
  } else if (mat == 3u) {
    // Holo panel: scanlines and a slow shimmer.
    let scan = 0.55 + 0.45 * sin(in.wpos.y * 9.0 - time * 3.0);
    let sweep = 0.7 + 0.3 * sin(time * 0.7 + in.params.x * 30.0 + (in.wpos.x + in.wpos.z) * 0.4);
    let blocky = step(0.35, hash21(floor(vec2f(in.wpos.x + in.wpos.z, in.wpos.y) * 0.8) + floor(time * 0.5 + in.params.x * 9.0)));
    let on = select(1.0, mix(0.05, 1.0, lampNow((in.wpos - qrot(in.rotation, in.lpos)).xz, 1).x), isStatic);
    return glowOut(in.color.rgb * in.emis * scan * sweep * (0.35 + 0.65 * blocky) * on, in.wpos, n);
  } else if (mat == 4u || mat == 8u) {
    surface = select(${detail.membrane}, ${detail.chitin}, mat == 8u); meters = 0.9;
    // Mimic biomass: wet, lumpy flesh with pulsing veins and a translucent rim.
    let q = in.lpos.xy * 3.1 + in.lpos.z * 2.3 + in.params.x * 31.0;
    let lump = vnoise(q * 2.6);
    let vein = smoothstep(0.5, 0.6, vnoise(q * 1.7)) * (1.0 - smoothstep(0.6, 0.72, vnoise(q * 1.7)));
    let pulse = 0.55 + 0.45 * sin(time * 3.2 + in.params.x * 20.0 + in.wpos.y * 2.0);
    // Bumpy normal from the noise gradient.
    let e2 = vec2f(0.03, 0.0);
    let gx = vnoise((q + e2.xy) * 2.6) - lump;
    let gy = vnoise((q + e2.yx) * 2.6) - lump;
    n = normalize(n + vec3f(gx, gy, gx - gy) * 5.0);
    let Vo = normalize(G.camPos.xyz - in.wpos);
    let fres = pow(1.0 - max(dot(n, Vo), 0.0), 2.2);
    albedo = in.color.rgb * (0.07 + 0.2 * lump);
    emissive = in.color.rgb * in.emis * (0.05 + vein * pulse * 2.6 + fres * 0.35);
    if (isStatic && mat==4u) {
      let crest=pow(.5+.5*cos(dot(in.wpos,vec3f(.37,1.1,.42))-time*.8),7.);
      emissive+=in.color.rgb*in.emis*vein*crest*.62;
    }
    // Membrane is slick with fluid; chitin is harder and a little duller.
    rough = select(0.3, 0.4, mat == 8u); f0 = 0.035; porous = 0.0;
  } else if (mat == 5u) {
    // Sign: lettering or a pictogram from the generated atlas. p1: 0 board, 1 blade, 2 pictogram.
    let wide = in.size.x >= in.size.z;
    var su = select(in.lpos.z / in.size.z, in.lpos.x / in.size.x, wide) + 0.5;
    // Keep the text readable from both sides.
    if ((wide && in.lpos.z < 0.0) || (!wide && in.lpos.x > 0.0)) { su = 1.0 - su; }
    let sv = 0.5 - in.lpos.y / in.size.y;
    let hsh = fract(in.params.x * 7.31 + 0.13);
    var auv: vec2f;
    if (in.params.y > 1.5) { let c = floor(hsh * 64.0); auv = (vec2f(c % 16.0, floor(c / 16.0)) + vec2f(su, sv)) * vec2f(0.0625, 0.0625) + vec2f(0.0, 0.75); }
    else if (in.params.y > 0.5) { let c = floor(hsh * 32.0); auv = vec2f((c + su) / 32.0, 0.5 + sv * 0.25); }
    else { let c = floor(hsh * 64.0); auv = (vec2f(c % 4.0, floor(c / 4.0)) + vec2f(su, sv)) * vec2f(0.25, 0.03125); }
    let tx = textureSampleLevel(signTex, texSmp, auv, clamp(log2(max(dist * 0.035, 1.0)), 0.0, 6.0));
    // Only outdoor static boards replace the legacy blink with the ranked fault.
    var fl = 1.0;
    if (!isStatic || G.world.z > 0.5) {
      fl = 0.92 + 0.08 * sin(time * 7.0 + in.params.x * 40.0);
      fl *= mix(1.0, 0.3, step(0.992, hash21(vec2f(floor(time * 12.0), in.params.x * 31.0))));
    }
    // The lit faces are the two broad ones, whichever way the board has been turned.
    let front = step(0.495, select(abs(in.lpos.x) / in.size.x, abs(in.lpos.z) / in.size.z, wide));
    var lit: vec3f;
    if (in.params.y > 1.5) { lit = tx.rgb * in.emis * 0.55; }
    else if (G.misc.w > 0.5) { lit = in.color.rgb * in.emis * (0.07 + tx.r * 1.1); }
    else { let gl = glyphs(vec2f(su * 6.0, sv * 2.0) + in.params.x * 9.0, in.params.x); lit = in.color.rgb * in.emis * (0.1 + gl); }
    // Signs switch on with their frontage (lamps.js).
    let centre = in.wpos - qrot(in.rotation, in.lpos);
    var on = select(1.0, lampNow(centre.xz, 1).x, isStatic);
    if (isStatic && in.params.w > 0.5 && G.lamps.x <= 1.0) {
      // Fade the fault out before the board can fill a large part of the view.
      let span = max(in.size.y, max(in.size.x, in.size.z));
      let projected = span / max(0.01, 2.0 * G.camUp.w * dot(centre - G.camPos.xyz, G.camFwd.xyz));
      let age = (G.lamps.x - (in.params.w - 1.0)) * ${RAID_SECONDS}.0;
      if (age >= 3.0) { on = mix(ignition(age, 1, in.params.z, true).x, 1.0, smoothstep(.06, .12, projected)); }
    }
    return glowOut(lit * fl * front * mix(0.04, 1.0, on) + in.color.rgb * 0.01, in.wpos, n);
  } else if (mat == 6u) {
    // Foliage: mottled and soft.
    let m = vnoise(in.lpos.xz * 6.0 + in.lpos.y * 5.0 + in.params.x * 9.0);
    albedo = in.color.rgb * (0.6 + 0.8 * m);
    n = normalize(n + (vec3f(m, vnoise(in.lpos.zy * 7.0), vnoise(in.lpos.xy * 7.0)) - 0.5) * 0.9);
    rough = 0.62; f0 = 0.03; porous = 0.3;
  } else if (mat == 7u || mat == 9u || mat == 10u) {
    if (mat == 7u && isStatic && in.params.x == 1.0) { sceneLayer = ${district['cab-glass']}; meters = 0.75; }
    if (mat == 9u) { surface = ${detail.enamel}; }
    if (mat == 10u) { surface = ${detail.freight}; meters = 1.3; }
    // Clear-coated paint and glass (vehicles, machines), enamel, and weathered freight
    // steel. The sky reflection comes from their Fresnel in lighting().
    rough = select(select(0.12, 0.24, mat == 9u), 0.42, mat == 10u);
    f0 = 0.05; porous = 0.0;
    if (mat == 10u) { metal = 0.3; }
    if (mat == 7u && isStatic && in.params.y > 0.5 && in.shape > 0.5 && in.shape < 1.5) {
      // A glazed door leaf (p1 1): aluminium stiles and head round the glass, a deep bottom
      // rail as a kick plate, each with a rounded arris toward the glass.
      let nd = qrot(vec4f(-in.rotation.xyz, in.rotation.w), normalize(in.nrm));
      if (abs(nd.z) > 0.7) {
        let q = in.lpos.xy;
        let hs = in.size.xy * 0.5;
        let up = q.y + hs.y;
        let es = min(hs.x - abs(q.x), 2.0 * hs.y - up);
        let eb = up - 0.22;
        let ef = min(es - 0.065, eb);
        let fr = 1.0 - smoothstep(-0.002, 0.002, ef);
        let Tw = qrot(in.rotation, vec3f(1.0, 0.0, 0.0));
        let toward = select(select(vec3f(0.0, -1.0, 0.0), -Tw * sign(q.x), hs.x - abs(q.x) < 2.0 * hs.y - up), vec3f(0.0, 1.0, 0.0), eb < es - 0.065);
        n = normalize(n + toward * smoothstep(-0.016, -0.002, ef) * fr * 0.8 * (1.0 - smoothstep(8.0, 25.0, dist)));
        albedo = mix(albedo, vec3f(0.2, 0.2, 0.21) * (0.9 + 0.2 * vnoise(vec2f(up * 40.0, q.x * 3.0))), fr);
        metal = fr * 0.8; rough = mix(rough, 0.32, fr);
      }
    }
    emissive = in.color.rgb * in.emis;
  } else {
    // Plain lit surface. The emissive value is a flat boost (hit flashes).
    emissive = in.color.rgb * in.emis;
    let px = in.params.x;
    if (px == ${SUB.FURN_WOOD}.0 || px == ${SUB.FURN_LEATHER}.0) {
      let wood = px == ${SUB.FURN_WOOD}.0;
      surface = select(${detail['furniture-leather']}, ${detail['furniture-wood']}, wood);
      meters = select(.32, .95, wood); rough = select(.68, .60, wood);
    } else if (px == ${SUB.BARK}.0) { sceneLayer = ${district['street-bark']}; meters = 0.9; }
    else if (px == ${SUB.STONE}.0) {
      // Dressed granite (kerbs, plinths, cornices): stones about a metre long laid with sunk
      // mortar joints, a fine grain of dark and pale crystals, each stone a shade apart, and
      // near the ground the face splashed dark from the gutter. The rounded arris is the box
      // bevel. The instance colour sets the stone's tone.
      let wide = in.size.x >= in.size.z;
      let along = select(in.wpos.z, in.wpos.x, wide);
      let A = select(vec3f(0.0, 0.0, 1.0), vec3f(1.0, 0.0, 0.0), wide);
      let s = along / 0.93;
      let block = floor(s);
      let jd = abs(fract(s) - 0.5) * 0.93;           // metres from the middle of the stone
      let fine = 1.0 - smoothstep(5.0, 18.0, dist);
      let grain = (vnoise(vec2f(along * 70.0, in.wpos.y * 70.0 + dot(in.wpos.xz, A.zx) * 70.0)) - 0.5) * fine * 0.7;
      let fleck = step(0.92, hash21(floor(vec2f(along * 140.0, (in.wpos.y + dot(in.wpos.xz, A.zx)) * 140.0)))) * fine;
      let tone = 0.85 + 0.3 * hash21(vec2f(block, 3.1));
      albedo = in.color.rgb * mix(vec3f(1.0), vec3f(1.12, 1.04, 0.95), hash21(vec2f(block, 7.7))) * tone * (1.0 + 0.6 * grain) * (1.0 - 0.3 * fleck);
      let joint = smoothstep(0.452, 0.46, jd);
      albedo = mix(albedo, vec3f(0.06, 0.06, 0.065), joint);
      let rise = in.wpos.y - floorCell(in.wpos.xz + n.xz * 0.35).x;
      if (abs(n.y) < 0.5) { albedo *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.12, rise)) * (0.6 + 0.4 * vnoise(vec2f(along * 3.0, in.wpos.y * 20.0))); }
      // the stones' ends are eased into the joint
      n = normalize(n + A * sign(fract(s) - 0.5) * smoothstep(0.43, 0.458, jd) * 0.8 * (1.0 - smoothstep(10.0, 30.0, dist)));
      rough = 0.5 + 0.15 * grain + 0.3 * joint; porous = 0.5;
    }
    else if (px == ${SUB.QUAY}.0) {
      sceneLayer = ${district['quay-stone']};
      let tide = (1.-smoothstep(-2.,-1.38,in.wpos.y))*f32(abs(n.y)<.4);
      let moss = tide*smoothstep(.4,.69,fbm(in.wpos.xz*1.2));
      albedo *= mix(vec3f(1),vec3f(.61,.78,.54),moss);
    }
    else if (px == ${SUB.APRON}.0) { sceneLayer = ${district.apron}; }
    else if (px == ${SUB.PLANTER}.0 && n.y > 0.5) {
      // Leave a narrow stone lip around the recessed bed. Potted plants have round rims.
      let halfSize = in.size.xz*.5;
      let edge = select(min(halfSize.x-abs(in.lpos.x),halfSize.y-abs(in.lpos.z)),
                        halfSize.x-length(in.lpos.xz), in.params.y > .5);
      if (edge > min(.047,halfSize.x*.16)) {
        sceneLayer = ${district['planting-soil']}; meters = 1.15;
        // Damp pockets hold moss on the outdoor bed. Keep the photograph as the surface.
        let moss = smoothstep(.47,.70,fbm(in.wpos.xz*2.4)) * f32(in.size.y <= .06);
        albedo = mix(vec3f(.116,.094,.067),vec3f(.071,.103,.049),moss); rough = .91-.17*moss; porous = 1.;
      }
    } else if ((px > 0.5 && px < 1.5) || px == ${SUB.PLANTER}.0) {
      // Wall: rendered plaster, weathered. Two samples of the plaster map at scales that never
      // line up and a finer pass of its relief; rain runs down from the top edge in dark
      // streaks, the foot is darkened by splash and damp, and the arrises are worn pale.
      let alongX = abs(n.x) <= 0.5;
      let wu = select(in.wpos.z, in.wpos.x, alongX);
      let st = vec2f(in.wpos.x + in.wpos.z, in.wpos.y);
      albedo *= 0.75 + 0.5 * fbm(st * 0.7);
      if (G.misc.w > 0.5 && abs(n.y) < 0.5) {
        let c1 = matCol(st, 3, in.wpos);
        let c2 = matCol(st * 0.41 + vec2f(0.29, 0.63), 3, in.wpos);
        albedo *= mix(c1, c2, smoothstep(0.3, 0.7, vnoise(st * 0.19)) * 0.6) * 3.0;
        let nr = matNR(st, 3, in.wpos);
        let nf = matNR(st * 2.9 + vec2f(0.61, 0.17), 3, in.wpos);
        let wn = nr.xy + nf.xy * 0.5 * (1.0 - smoothstep(4.0, 14.0, dist));
        let T = select(vec3f(0.0, 0.0, 1.0), vec3f(1.0, 0.0, 0.0), alongX);
        n = normalize(n + (T * wn.x + vec3f(0.0, wn.y, 0.0)) * 0.6);
        rough = mix(0.72, 0.95, nr.z);
        // Each wall of a storey or more is clad one of three ways: small glazed tiles, precast
        // panels with sealed joints, or the render alone. Joints are drawn no finer than a
        // pixel and fade into the average where the courses would shrink under a few pixels.
        let centre = in.wpos - qrot(in.rotation, in.lpos);
        let clad = hash21(floor(centre.xz * 0.5) + vec2f(0.37, 0.71));
        let pxm = dist * G.camFwd.w;
        if (in.shape > 0.5 && in.shape < 1.5 && in.size.y > 1.8 && min(in.size.x, in.size.z) < 0.5 * max(in.size.x, in.size.z) && clad < 0.72) {
          let tiles = clad < 0.42;
          let ts = select(vec2f(1.8, 1.2), vec2f(0.227, 0.075), tiles);
          let jw = select(0.016, 0.008, tiles);
          let g = vec2f(wu, in.wpos.y) / ts;
          let row = floor(g.y);
          let gx = g.x + select(0.0, row * 0.5, tiles);
          let id = vec2f(floor(gx), row);
          let q = vec2f(fract(gx), fract(g.y)) * ts;            // metres within the unit
          let e = min(q, ts - q);                               // metres to its edges
          let blur = max(pxm, 0.002);
          let jx = 1.0 - smoothstep(jw * 0.5 - blur * 0.5, jw * 0.5 + blur * 0.5, e.x);
          let jy = 1.0 - smoothstep(jw * 0.5 - blur * 0.5, jw * 0.5 + blur * 0.5, e.y);
          let seen = 1.0 - smoothstep(0.18, 0.45, pxm / ts.y);  // courses still a few pixels tall
          let joint = max(jx, jy) * seen;
          let h = hash21(id + floor(centre.xz));
          let h2 = hash21(id * 1.7 + 3.1);
          let tone = mix(1.0, 0.88 + 0.24 * h, seen) * select(1.0, mix(1.0, 0.94 + 0.12 * h2, seen), tiles);
          let jointFrac = jw / ts.x + jw / ts.y;
          albedo *= tone * mix(1.0 - 0.45 * jointFrac, 1.0, seen);
          albedo = mix(albedo, albedo * select(0.45, 0.55, tiles), joint);
          if (tiles) {
            // Glazed: smooth and each tile a little out of true, so lamps break into a mosaic.
            let tilt = (vec2f(h, h2) - 0.5) * 0.08 * seen;
            let T2 = select(vec3f(0.0, 0.0, 1.0), vec3f(1.0, 0.0, 0.0), alongX);
            n = normalize(n + (T2 * tilt.x + vec3f(0.0, tilt.y, 0.0)) * (1.0 - joint));
            rough = mix(mix(rough, 0.2 + 0.12 * h2, seen), 0.85, joint);
            f0 = mix(0.04, 0.05, seen);
          } else {
            rough = mix(rough, 0.9, joint);
          }
        }
        let fromTop = in.size.y * 0.5 - in.lpos.y;
        let run = smoothstep(0.5, 0.8, vnoise(vec2f(wu * 3.1 + in.params.y * 7.0, in.wpos.y * 0.25))) * exp(-fromTop * 0.45) * step(0.6, in.size.y);
        albedo *= 1.0 - 0.35 * run - 0.25 * exp(-fromTop * 10.0) * step(0.6, in.size.y);
        let foot = 1.0 - smoothstep(0.0, 0.6 + 0.4 * vnoise(vec2f(wu * 0.7, 3.0)), in.wpos.y - floorCell(in.wpos.xz + n.xz * 0.35).x);
        albedo *= 1.0 - 0.3 * foot;
        let wear = (1.0 - smoothstep(0.0, 0.09, edgeD)) * smoothstep(0.35, 0.7, vnoise(vec2f(wu * 9.0, in.wpos.y * 4.0))) * (1.0 - smoothstep(10.0, 40.0, dist));
        albedo = mix(albedo, albedo * 1.3 + 0.012, wear * 0.7);
        rough = mix(rough, 0.97, wear * 0.4);
      } else { rough = 0.86; }
      porous = select(1.0, 0.35, rough < 0.5);
    } else if (px > 1.5 && px < 2.5) {
      if (isStatic && G.world.z < 0.5 && hasSceneMaps()) {
        // A tile slab may name its own floor (params.y: 1 + the region), as a mall tower's do.
        let named = i32(round(in.params.y)) - 1;
        if (named >= 0 && named < 5) { sceneLayer = districtFloor(named); }
        else { sceneLayer = districtFloor(districtAt((in.wpos - qrot(in.rotation, in.lpos)).xz)); }
        rough = 0.35; porous = 0.3;
      } else {
        // Interior floor tiles.
        let t = fract(in.wpos.xz * 0.5);
        let joint = 1.0 - step(0.04, t.x) * step(0.04, t.y);
        albedo *= 0.75 + 0.25 * (1.0 - joint);
        rough = mix(0.24, 0.8, joint); porous = joint;
      }
    } else if (px > 3.5 && px < 4.5 && n.y > 0.5) {
      // Cut-away cap of a solid building: diagonal hatch so it reads as "not enterable".
      let hx = fract((in.wpos.x + in.wpos.z) / 1.6);
      albedo *= 0.6 + 0.9 * step(0.82, hx);
      rough = 0.9; porous = 0.0;
    } else if (px > 4.5 && px < 5.5) {
      surface = ${detail.weave}; meters = 0.55;
      // Fabric: weave, soft folds and a sheen at grazing angles.
      let wv = vnoise(in.lpos.xy * 42.0 + in.lpos.z * 23.0);
      let folds = sin(in.lpos.y * 24.0 + vnoise(in.lpos.xz * 9.0) * 5.0);
      albedo *= (0.84 + 0.26 * wv) * (0.93 + 0.07 * folds);
      let V = normalize(G.camPos.xyz - in.wpos);
      let rim = pow(1.0 - max(dot(n, V), 0.0), 2.5);
      emissive += albedo * rim * (0.14 + G.ambient.rgb * 1.2);
      rough = 0.92; f0 = 0.03; porous = 1.0;
    } else if (px > 5.5 && px < 6.5) {
      if (isStatic && hasSceneMaps()) {
        sceneLayer = ${district['plant-steel']}; meters = 1.3;
        rough = 0.45; metal = 0.7; porous = 0.0;
      } else {
        surface = ${detail.ceramic}; meters = 0.8;
        // Armour: panel seams, scuffed edges, hard highlights.
        let seam = min(step(0.955, fract(in.lpos.y * 7.0)) + step(0.965, fract(in.lpos.x * 9.0 + in.lpos.z * 9.0)), 1.0);
        let scuff = step(0.78, vnoise(in.lpos.xy * 34.0 + in.lpos.z * 19.0));
        albedo = albedo * (1.0 - 0.5 * seam) + vec3f(0.05) * scuff;
        let V = normalize(G.camPos.xyz - in.wpos);
        let rim = pow(1.0 - max(dot(n, V), 0.0), 3.0);
        emissive += vec3f(0.25, 0.4, 0.5) * rim * 0.3;
        // Painted plate and machined steel: scuffs are bare metal, seams collect grime.
        rough = mix(0.36, 0.6, seam); metal = 0.45 + 0.4 * scuff; porous = 0.0;
      }
      // Street metal is painted: along its arrises the paint is chipped back to bare steel,
      // which takes the light as a thin bright line.
      if (isStatic && edgeD < 0.05) {
        let chip = (1.0 - smoothstep(0.004, 0.03, edgeD)) * smoothstep(0.4, 0.62, vnoise(in.wpos.xz * 23.0 + in.wpos.y * 17.0)) * (1.0 - smoothstep(6.0, 20.0, dist));
        albedo = mix(albedo, vec3f(0.3, 0.29, 0.28), chip);
        metal = mix(metal, 0.85, chip); rough = mix(rough, 0.36, chip);
      }
      if (isStatic && in.params.y > 0.5 && in.shape > 0.5 && in.shape < 1.5) {
        // Doors (p1 1, the leaf; 2, its frame), drawn on their broad faces (local z is the
        // thickness). q: metres across and up from the middle of the face.
        let nd = qrot(vec4f(-in.rotation.xyz, in.rotation.w), normalize(in.nrm));
        let q = in.lpos.xy;
        let hs = in.size.xy * 0.5;
        let up = q.y + hs.y;
        let Tw = qrot(in.rotation, vec3f(1.0, 0.0, 0.0));
        let fineD = 1.0 - smoothstep(8.0, 25.0, dist);
        if (abs(nd.z) > 0.7 && in.params.y < 1.5) {
          // A pressed-steel leaf: two sunk panels between stiles and rails, beaded round their
          // edges; a brushed kick plate; three hinges on the side away from the handle (+x);
          // hands' grime round the handle and the paint worn through at its edge.
          let lower = up < 1.08;
          let pa = select(vec2f(-hs.x + 0.13, 1.18), vec2f(-hs.x + 0.13, 0.32), lower);
          let pb = select(vec2f(hs.x - 0.13, 2.0 * hs.y - 0.18), vec2f(hs.x - 0.13, 1.0), lower);
          let e4 = vec4f(q.x - pa.x, pb.x - q.x, up - pa.y, pb.y - up);
          let ed = min(min(e4.x, e4.y), min(e4.z, e4.w));
          let bead = smoothstep(-0.022, -0.004, ed) * (1.0 - smoothstep(0.004, 0.022, ed));
          var lean = vec3f(0.0, select(1.0, -1.0, e4.z == ed), 0.0);
          if (e4.x == ed) { lean = -Tw; } else if (e4.y == ed) { lean = Tw; } else if (e4.w == ed) { lean = vec3f(0.0, 1.0, 0.0); }
          n = normalize(n + lean * sign(ed) * bead * 0.7 * fineD);
          albedo *= mix(1.0, 0.9, smoothstep(0.0, 0.01, ed));
          let kick = 1.0 - smoothstep(0.24, 0.25, up);
          let brush = 0.85 + 0.3 * vnoise(vec2f(q.x * 3.0, up * 260.0));
          albedo = mix(albedo, vec3f(0.34, 0.33, 0.31) * brush, kick);
          metal = mix(metal, 0.9, kick); rough = mix(rough, 0.28, kick);
          let hy = min(min(abs(up - 0.26), abs(up - 1.1)), abs(up - 1.94));
          let hinge = (1.0 - smoothstep(0.025, 0.03, q.x + hs.x)) * (1.0 - smoothstep(0.06, 0.07, hy));
          albedo = mix(albedo, vec3f(0.05, 0.05, 0.055), hinge); metal = mix(metal, 0.7, hinge);
          let hand = exp(-dot(vec2f(q.x - (hs.x - 0.15), up - 1.05), vec2f(q.x - (hs.x - 0.15), up - 1.05)) * 22.0);
          albedo *= 1.0 - 0.45 * hand * fineD;
          let worn = (1.0 - smoothstep(0.0, 0.04, hs.x - q.x)) * smoothstep(0.75, 1.0, up) * (1.0 - smoothstep(1.3, 1.5, up)) * smoothstep(0.35, 0.6, vnoise(vec2f(up * 30.0, q.x * 9.0)));
          albedo = mix(albedo, vec3f(0.3, 0.29, 0.28), worn * fineD);
          metal = mix(metal, 0.85, worn * fineD);
        } else if (abs(nd.z) > 0.7) {
          // The frame: a steel section with a chamfered outer arris, a dark sealant joint
          // against the wall and the line of the stop the leaf closes on.
          let eside = hs.x - abs(q.x);
          let ehead = 2.0 * hs.y - up;
          let eo = min(eside, ehead);
          let seal = 1.0 - smoothstep(0.006, 0.012, eo);
          let chamfer = smoothstep(0.01, 0.018, eo) * (1.0 - smoothstep(0.03, 0.04, eo));
          let outw = select(vec3f(0.0, 1.0, 0.0), Tw * sign(q.x), eside < ehead);
          n = normalize(n + outw * chamfer * 0.8 * fineD);
          let stop = smoothstep(0.052, 0.058, eo) * (1.0 - smoothstep(0.066, 0.072, eo));
          albedo *= (1.0 - 0.75 * seal * fineD) * (1.0 - 0.45 * stop * fineD);
        }
      }
      if (isStatic && G.world.z < 0.5 && dist < 30.0) {
        // Street metal of every shape (posts, cabinets, lamps, bins and doors): a bloom of rust
        // and splashed dirt at its foot, rust runs down from the top, and scuffs at bumper
        // and bag height. Around a cylinder the pattern follows its circumference.
        let fineM = 1.0 - smoothstep(12.0, 30.0, dist);
        let rise = in.wpos.y - floorCell(in.wpos.xz + n.xz * 0.35).x;
        let around = select(in.wpos.x + in.wpos.z, atan2(in.lpos.z, in.lpos.x) * in.size.x * 0.5, in.shape > 1.5);
        let rn = vnoise(vec2f(around * 6.0, in.wpos.y * 3.0));
        let bloom = (1.0 - smoothstep(0.04, 0.3 + 0.2 * rn, rise)) * smoothstep(0.3, 0.6, rn) * fineM;
        albedo = mix(albedo, vec3f(0.15, 0.075, 0.035) * (0.75 + 0.5 * rn), bloom * 0.8);
        rough = mix(rough, 0.85, bloom); metal = mix(metal, 0.15, bloom);
        let runs = smoothstep(0.62, 0.86, vnoise(vec2f(around * 9.0, in.wpos.y * 0.35))) * smoothstep(0.15, 1.0, rise) * fineM;
        albedo *= mix(vec3f(1.0), vec3f(0.78, 0.64, 0.54), runs * 0.6);
        let scuff = step(0.35, rise) * step(rise, 1.15) * smoothstep(0.86, 0.95, vnoise(vec2f(around * 34.0, in.wpos.y * 70.0))) * (1.0 - smoothstep(5.0, 12.0, dist));
        albedo = mix(albedo, vec3f(0.3, 0.29, 0.28), scuff * 0.7);
        metal = mix(metal, 0.85, scuff); rough = mix(rough, 0.35, scuff);
      }
    } else if (px == ${SUB.FACE}.0 || (px > 6.5 && px < 7.5)) {
      if (px == ${SUB.FACE}.0 && G.misc.w > .5) {
        let head=in.lpos/in.size;
        let uv=clamp(vec2f(.5+head.x*1.14,.42-head.y*1.60),vec2f(.005),vec2f(.995));
        let lod=log2(max(1.,dist*G.camFwd.w*256./.19));
        let face=textureSampleLevel(detailTex,texSmp,uv,${FACE_LAYER},lod).rgb;
        // Retain the person's own skin tone. Feather the facial detail into the temples,
        // chin and hairline so the projected plate has no visible rectangular boundary.
        let mask=smoothstep(.08,.33,head.z)*(1.-smoothstep(.30,.49,abs(head.x)));
        albedo *= mix(vec3f(1.),pow(face/vec3f(.72,.49,.33),vec3f(1.65)),mask);
      }
      // Skin: light scatters under the surface, so shadows stay warm.
      let V = normalize(G.camPos.xyz - in.wpos);
      let rim = pow(1.0 - max(dot(n, V), 0.0), 2.0);
      emissive += albedo * vec3f(0.34, 0.12, 0.08) * 0.45 + albedo * rim * 0.4;
      rough = 0.5; f0 = 0.028; porous = 0.2;
    } else if (px > 7.5 && px < 8.5) {
      // Hair: strands along the scalp with a soft highlight band.
      let st = vnoise(vec2f((in.lpos.x + in.lpos.z) * 70.0, in.lpos.y * 5.0));
      albedo *= 0.65 + 0.7 * st;
      rough = 0.42; f0 = 0.046; porous = 0.5;
    } else if (px > 9.5 && px < 10.5) {
      // Corrugated steel: shipping containers and warehouse sheds.
      let cu = select(in.wpos.z, in.wpos.x, abs(n.x) <= 0.5);
      if (abs(n.y) < 0.5) {
        albedo *= 0.75 + 0.35 * sin(cu * 22.0);
        surface = ${detail.freight}; meters = 3.0;
        albedo *= 0.7 + 0.5 * fbm(vec2f(cu, in.wpos.y) * 0.6 + in.params.y * 9.0);
      } else { albedo *= 0.6; }
      rough = 0.46; metal = 0.5; porous = 0.0;
    } else if (px > 11.5 && px < 12.5) {
      // Fired roof tiles laid in courses.
      let course = fract(in.wpos.y * 3.2);
      let joint = step(0.9, fract((in.wpos.x + in.wpos.z) * 2.6 + floor(in.wpos.y * 3.2) * 0.5));
      albedo *= (0.65 + 0.5 * course) * (1.0 - 0.35 * joint) * (0.85 + 0.3 * vnoise(in.wpos.xz * 3.0));
      rough = 0.55; porous = 0.6;
    } else if (px > 12.5 && px < 13.5) {
      // Timber: boards with a grain.
      let cu = select(in.wpos.z, in.wpos.x, abs(n.x) <= 0.5);
      albedo *= (0.75 + 0.4 * vnoise(vec2f(cu * 1.5, in.wpos.y * 26.0))) * (1.0 - 0.3 * step(0.94, fract(cu * 1.6)));
      rough = 0.76; porous = 0.9;
    } else if (px > 10.5 && px < 11.5) {
      // Open metalwork cut out of a slab: p1 0 railing, 1 ladder, 2 chain-link, 3 grating.
      let wideX = in.size.x >= in.size.z;
      let u = select(in.lpos.z, in.lpos.x, wideX);
      let hu = select(in.size.z, in.size.x, wideX) * 0.5;
      let v = in.lpos.y;
      let hv = in.size.y * 0.5;
      let kind = in.params.y;
      if (kind > 2.5) { sceneLayer = ${district.checkerplate}; meters = 0.5; }
      var keep = 0.0;
      if (kind > 2.5) {
        let q = select(in.lpos.xz, in.lpos.xy, in.size.y > in.size.z);
        keep = max(step(fract(q.x * 7.0), 0.3), step(fract(q.y * 2.0), 0.12));
      } else if (kind > 1.5) {
        keep = max(step(fract((u + v) * 4.5), 0.09), step(fract((u - v) * 4.5), 0.09));
        keep = max(keep, max(step(hv - 0.06, abs(v)), step(fract(u / 2.6 + 0.5), 0.025)));
        keep = max(keep, step(hu - 0.05, abs(u)));
      } else if (kind > 0.5) {
        keep = max(step(fract(v * 3.3), 0.13), step(hu - 0.05, abs(u)));
      } else {
        keep = max(step(fract(u * 6.5), 0.14), max(step(hv - 0.07, v), step(v, -hv + 0.05)));
        keep = max(keep, step(hu - 0.05, abs(u)));
      }
      if (keep < 0.5 && dist < 150.0) { discard; }
      albedo *= mix(1.0, 0.55, step(150.0, dist));
      rough = 0.42; metal = 0.6; porous = 0.0;
    } else if (px > 13.5 && px < 14.5) {
      // Hazard paint: black chevrons over the base colour, chipped.
      let d = fract((in.lpos.x + in.lpos.z + in.lpos.y) * 1.8);
      albedo = mix(vec3f(0.02), albedo, step(0.5, d)) * (0.7 + 0.5 * vnoise(in.wpos.xz * 2.0 + in.wpos.y * 3.0));
      rough = 0.5; porous = 0.2;
    } else if (px > 8.5 && px < 9.5) {
      if (isStatic) { sceneLayer = ${district['wheel-rubber']}; meters = 0.7; }
      // Rubber and leather: matte with a dull sheen.
      albedo *= 0.85 + 0.2 * vnoise(in.lpos.xy * 26.0);
      rough = 0.62; porous = 0.1;
    }
  }

  // Object-space box projection keeps panels fixed to turning vehicles and posed limbs.
  let useScene = sceneLayer >= 0 && hasSceneMaps();
  if ((surface >= 0 || useScene) && G.misc.w > 0.5) {
    let local = abs(qrot(vec4f(-in.rotation.xyz, in.rotation.w), normalize(in.nrm)));
    let alongX = local.x >= local.z && local.x >= local.y;
    let top = local.y > local.x && local.y > local.z;
    let U = select(vec3f(1,0,0), vec3f(0,0,1), alongX);
    let V = select(vec3f(0,-1,0), vec3f(0,0,1), top);
    let uv = vec2f(dot(U, in.lpos), dot(V, in.lpos));
    var ink: vec3f;
    var normalXY: vec2f;
    var detailRough: f32;
    if (useScene) {
      let tile = sceneMaps(uv, sceneLayer, meters, dist);
      ink = tile.ink; normalXY = tile.xy * vec2f(1.0, -1.0); detailRough = tile.rough;
    } else {
      ink = detailSample(uv, meters, surface, dist) * 2.0;
      let nr = detailSample(uv, meters, surface + 1, dist);
      normalXY = nr.xy * 2.0 - 1.0; detailRough = nr.z;
    }
    // Enamel is paint on a body or a locker: its panel map should hint at seams, not turn
    // a van into armour plate.
    let dk = select(1.0, 0.35, mat == 9u && !useScene);
    albedo *= mix(vec3f(1.0), ink, dk);
    // Existing biomass pulses remain visible through the shell and membrane detail.
    if (mat == 4u || mat == 8u) { emissive *= clamp(dot(ink, vec3f(0.25, 0.5, 0.25)), 0.68, 1.18); }
    let slope = qrot(in.rotation, U * normalXY.x + V * normalXY.y);
    n = normalize(n + (slope - n * dot(n, slope)) * 0.45 * dk);
    // The detail roughness map breaks up the lobe: worn paint, polished edges.
    rough = clamp(rough * (0.6 + 0.8 * detailRough), 0.04, 1.0);
  }

  n = normalize(n + bevel);

  // Soft contact darkening at the base of static geometry.
  // Heights above the ground the fragment stands on (the floor in front of a face), so a
  // terrace's props and a pit's walls darken at their own foot (doc 64 Package 8).
  let gy = floorCell(in.wpos.xz + n.xz * 0.35).x;
  let ao = mix(0.5, 1.0, smoothstep(gy, gy + 2.4, in.wpos.y));
  // Characters darken toward their feet and pick up a back rim from the key light, but only
  // where the Lantern reaches them: under an awning or in a building's shadow the rim goes too.
  // The shadow is looked up 0.6 m toward the light, past the body's own shadow, which a grazing
  // rim would otherwise fall into, and still under a shopfront awning.
  let charAo = mix(0.7, 1.0, smoothstep(gy, gy + 0.5, in.wpos.y));
  if (!isStatic && (mat == 0u || mat == 4u || mat == 8u)) {
    let Vr = normalize(G.camPos.xyz - in.wpos);
    let back = pow(1.0 - max(dot(n, Vr), 0.0), 3.0) * clamp(dot(n, G.lightDir.xyz) * 0.5 + 0.5, 0.0, 1.0);
    emissive += G.lightCol.rgb * back * 0.7 * shadow(in.wpos + G.lightDir.xyz * 0.6, n);
  }
  // Rain (doc 43): what faces the sky is wet unless something overhangs it; walls are
  // wet where water runs off a sill, streaks down the face or splashes up from the
  // pavement. Sheltered and enclosed surfaces stay dry and see less of the sky.
  var envK = 1.0;
  var wet = 0.0;
  if (G.world.w > 0.0) {
    let cover = shelter(in.wpos.xz + n.xz * 0.35, in.wpos.y);
    let open = (1.0 - cover) * G.world.w;
    wet = open * smoothstep(0.2, 0.75, n.y);
    if (isStatic && abs(n.y) < 0.5) {
      let along = select(in.wpos.z, in.wpos.x, abs(n.x) <= 0.5);
      let streak = smoothstep(0.58, 0.82, vnoise(vec2f(along * 3.1, in.wpos.y * 0.09 + in.params.x * 3.0)));
      let splash = 1.0 - smoothstep(gy + 0.05, gy + 0.5, in.wpos.y);
      // Open plaster also absorbs rain between rivulets. The same film lowers
      // roughness for the grazing sky reflection; retain stronger runoff.
      let film = select(0.0, 0.48, mat == 0u && in.params.x == ${SUB.WALL}.0);
      wet = open * max(max(runoff, streak * 0.75), max(splash, film));
    } else if (!isStatic) {
      // People and creatures out in it are damp all over, but cloth, skin and membrane shed
      // water rather than pooling it: never a mirror, even lying flat under a lamp.
      wet = open * mix(0.3, 0.5, smoothstep(0.2, 0.75, n.y));
    }
    albedo = wetAlbedo(albedo, wet, porous);
    rough = wetRough(rough, wet);
    envK = 1.0 - 0.6 * cover;
  }
  let F0 = mix(vec3f(f0), min(albedo * 2.2 + 0.05, vec3f(1.0)), metal);
  var col = lightingK(in.wpos, n, albedo * (1.0 - metal), rough, F0, envK, 0., wet) * select(charAo, ao, isStatic) + emissive;
  if (G.scan.w > 0.0) {
    let sd = abs(distance(in.wpos.xz, G.scan.xy) - G.scan.z);
    col += vec3f(1.0, 0.2, 0.75) * exp(-sd * sd * 3.4) * G.scan.w * (.17+.19*smoothstep(.2,.9,cos(in.wpos.y*14.)));
  }
  return FOut(vec4f(applyFog(col, in.wpos), depthA(in.wpos)), surfOut(in.wpos, n, rough, F0, envK));
}

// X-ray overlay used for scanned Mimics: visible through walls (doc 11, readability).
@fragment fn fsXray(in: VOut) -> @location(0) vec4f {
  let n = normalize(in.nrm);
  let V = normalize(G.camPos.xyz - in.wpos);
  let rim = pow(1.0 - abs(dot(n, V)), 1.5);
  let pulse = 0.65 + 0.35 * sin(G.camPos.w * 7.0);
  return vec4f(in.color.rgb * in.emis * (0.2 + rim * 0.9) * pulse, 1.0);
}
`;

export const plantShader = common + foliageLit;
export const plantShadowShader = globals + foliageShadow;

// Depth-only pass from the key light.
export const shadowShader = globals + instanceVs + personSkin + /* wgsl */`
@vertex fn vs(@location(0) p: vec3f, @location(1) n: vec3f, inst: Inst) -> @builtin(position) vec4f {
  var lp = p * inst.i1.xyz;
  if ((u32(inst.i0.w + 0.5) & 32u) != 0u) { let k = mix(inst.i4.z, inst.i4.w, p.y + 0.5); lp.x *= k; lp.z *= k; }
  return G.lightVP * vec4f(qrot(inst.i2, lp) + inst.i0.xyz, 1.0);
}
@vertex fn vsPerson(v: PersonVertex, inst: Inst) -> @builtin(position) vec4f {
  let p = skinPerson(v, inst.i4).p * inst.i1.xyz;
  return G.lightVP * vec4f(qrot(inst.i2, p) + inst.i0.xyz, 1.0);
}
`;

// ---- Ground: surfaces come from the 1 m surface map written by the generator ----
// One quad per level (doc 64 Package 8): the street plane at 0 over the whole map, and a
// plane for each raised or sunken level over the rectangle its cells fill. Each fragment
// keeps only the cells whose floor is its plane's (the street plane only drops sunken cells;
// a raised level's slab hides it); a water plane also runs on under bridge decks.
export const groundShader = common + rainRings + /* wgsl */`
struct VOut { @builtin(position) pos: vec4f, @location(0) wpos: vec3f, @location(1) @interpolate(flat) kind: f32, @location(2) nrm: vec3f }
@vertex fn vs(@builtin(vertex_index) vi: u32, @location(0) rect: vec4f, @location(1) info: vec4f) -> VOut {
  var q = array<vec2f, 6>(vec2f(0, 0), vec2f(1, 0), vec2f(0, 1), vec2f(0, 1), vec2f(1, 0), vec2f(1, 1));
  let p = mix(rect.xy, rect.zw, q[vi]);
  var o: VOut;
  o.wpos = vec3f(p.x, info.x, p.y);
  o.pos = G.viewProj * vec4f(o.wpos, 1.0);
  o.kind = info.y;
  o.nrm = vec3f(0.0, 1.0, 0.0);
  return o;
}
// A landscape sheet's ground (render/terrain.js): one smooth mesh with its own normals, kind 3.
@vertex fn vsTerrain(@location(0) p: vec3f, @location(1) n: vec3f) -> VOut {
  var o: VOut;
  o.wpos = p;
  o.pos = G.viewProj * vec4f(p, 1.0);
  o.kind = 3.0;
  o.nrm = n;
  return o;
}
fn packedSurface(p: vec2f) -> u32 {
  let s = i32(G.world.x);
  let c = clamp(vec2i(floor(p)), vec2i(0), vec2i(s - 1));
  return u32(textureLoad(surfTex, c, 0).r * 255.0 + 0.5);
}
fn surf(p: vec2f) -> u32 { return packedSurface(p) & 127u; }
fn isRoad(id: u32) -> bool { return id == 1u || (id >= 7u && id <= 10u); }
// Trail or grass at a point near their meeting: the trail cells round the point, blended across
// their centres and pushed about by noise, so the edge frays and wanders instead of following
// cell lines.
fn trailOrGrass(p: vec2f, id: u32, nA: f32, nB: f32) -> u32 {
  let c = p - 0.5;
  let i = floor(c);
  let f = fract(c);
  let s = f * f * (3.0 - 2.0 * f);
  var t = array<f32, 4>(0.0, 0.0, 0.0, 0.0);
  var mixed = false;
  for (var k = 0; k < 4; k++) {
    let o = vec2f(f32(k % 2), f32(k / 2));
    t[k] = select(0.0, 1.0, surf(i + o + 0.5) == ${SURF.TRAIL}u);
    if ((t[k] > 0.5) != (id == ${SURF.TRAIL}u)) { mixed = true; }
  }
  if (!mixed) { return id; }
  let share = mix(mix(t[0], t[1], s.x), mix(t[2], t[3], s.x), s.y);
  return select(${SURF.GRASS}u, ${SURF.TRAIL}u, share + (vnoise(p * 1.1 + 7.0) - 0.5) * 0.55 + (nB - 0.5) * 0.25 > 0.5);
}

@fragment fn fs(in: VOut) -> FOut {
  let p = in.wpos.xz;
  let time = G.camPos.w;
  let size = G.world.x;
  let inside = p.x > 0.0 && p.y > 0.0 && p.x < size && p.y < size;
  // Which plane owns this cell: kind 1 is the street plane, 0 a level, 2 a water level. Kind 3,
  // a landscape's ground mesh, owns every cell it covers, on the sheet and off it.
  let terrain = in.kind > 2.5;
  if (terrain) {}
  else if (inside) {
    let fc = floorCell(p);
    if (in.kind > 0.5 && in.kind < 1.5) { if (fc.x < -0.01) { discard; } }
    else if (abs(fc.x - in.wpos.y) > 0.01 && !(in.kind > 1.5 && fc.y > 3.5)) { discard; }
  } else if (in.kind < 0.5 || in.kind > 1.5) { discard; }
  if (groundSeeThrough(in.wpos, in.pos.xy)) { discard; }
  var albedo = vec3f(0.012, 0.014, 0.018);
  var emissive = vec3f(0.0);
  var wet = 0.0;
  var planted = false;
  var water = 0.0;
  var pool = 0.0;      // standing water: puddle patches and the gutter along the kerb
  var shel = 0.0;      // shelter from the rain overhead
  var gutter = 1.0e3;  // metres from the kerb line, on the carriageway
  var gdir = vec2f(0.0);
  let nA = fbm(p * 0.13);
  let nB = vnoise(p * 1.9);
  let nC = vnoise(p * 9.0);

  if (inside) {
    if (G.world.z > 0.5) {
      // Training annex floor: matte panels with a faint guide grid.
      let g = abs(fract(p / 4.0) - 0.5);
      let line = 1.0 - smoothstep(0.0, 0.012, 0.5 - max(g.x, g.y));
      albedo = vec3f(0.06, 0.066, 0.075) * (0.85 + 0.3 * nB);
      emissive = vec3f(0.1, 0.5, 0.7) * line * 0.22;
      wet = 0.25;
    } else {
      // A water plane is water all through, under a bridge deck too.
      var id = select(surf(p), 6u, in.kind > 1.5 && in.kind < 2.5);
      // Where trodden earth meets grass on a landscape, the edge frays: the share of trail round
      // the point, broken by noise, decides which it is, so the line follows no cell.
      if (terrain && (id == ${SURF.TRAIL}u || id == ${SURF.GRASS}u)) { id = trailOrGrass(p, id, nA, nB); }
      let puddle = smoothstep(0.5, 0.72, nA);
      let f = fract(p);
      if (isRoad(id)) {
        // Asphalt with aggregate and repair patches; paint comes from the map.
        albedo = vec3f(0.03, 0.032, 0.037) * (0.8 + 0.25 * nB + 0.15 * nC);
        albedo *= 0.85 + 0.3 * step(0.62, vnoise(p * 0.21 + 40.0));
        wet = 0.55 + 0.45 * puddle;
        if (id == 7u) { albedo = mix(albedo, vec3f(0.24, 0.24, 0.25), step(0.5, fract(p.y / 1.1)) * 0.9); }
        if (id == 8u) { albedo = mix(albedo, vec3f(0.24, 0.24, 0.25), step(0.5, fract(p.x / 1.1)) * 0.9); }
        if (id == 9u) { albedo = mix(albedo, vec3f(0.32, 0.27, 0.1), (1.0 - smoothstep(0.08, 0.14, abs(f.y - 0.5))) * step(0.5, fract(p.x / 6.0))); }
        if (id == 10u) { albedo = mix(albedo, vec3f(0.32, 0.27, 0.1), (1.0 - smoothstep(0.08, 0.14, abs(f.x - 0.5))) * step(0.5, fract(p.y / 6.0))); }
        // How far to the kerb, for the gutter: the pavement cells round this one.
        if (in.wpos.y < 0.01) {
          let c = floor(p);
          if (surf(c + vec2f(1.5, 0.5)) == 2u) { gutter = c.x + 1.0 - p.x; gdir = vec2f(1.0, 0.0); }
          if (surf(c + vec2f(-0.5, 0.5)) == 2u && p.x - c.x < gutter) { gutter = p.x - c.x; gdir = vec2f(-1.0, 0.0); }
          if (surf(c + vec2f(0.5, 1.5)) == 2u && c.y + 1.0 - p.y < gutter) { gutter = c.y + 1.0 - p.y; gdir = vec2f(0.0, 1.0); }
          if (surf(c + vec2f(0.5, -0.5)) == 2u && p.y - c.y < gutter) { gutter = p.y - c.y; gdir = vec2f(0.0, -1.0); }
        }
      } else if (id == 2u) {
        // Sidewalk pavers with a kerb where they meet the road.
        albedo = vec3f(0.085, 0.086, 0.092) * (0.85 + 0.25 * nB) * (0.8 + 0.2 * step(0.04, f.x) * step(0.04, f.y));
        let kerb = f32(isRoad(surf(p + vec2f(0.35, 0.0))) || isRoad(surf(p - vec2f(0.35, 0.0))) || isRoad(surf(p + vec2f(0.0, 0.35))) || isRoad(surf(p - vec2f(0.0, 0.35))));
        albedo = mix(albedo, vec3f(0.17, 0.17, 0.18), kerb);
        wet = 0.5 + 0.4 * puddle;
      } else if (id == 3u) {
        // Alley: worn stone setts, darker and wetter.
        let off = step(0.5, fract(p.y / 0.8)) * 0.4;
        let j = vec2f(fract(p.x / 0.8 + off), fract(p.y / 0.4));
        albedo = vec3f(0.06, 0.057, 0.055) * (0.7 + 0.5 * hash21(floor(vec2f(p.x / 0.8 + off, p.y / 0.4)))) * (0.6 + 0.4 * step(0.07, j.x) * step(0.1, j.y));
        wet = 0.45 + 0.5 * puddle;
      } else if (id == 4u) {
        // Plaza: large polished tiles with inlay lines.
        let j = fract(p / 2.0);
        albedo = vec3f(0.07, 0.07, 0.078) * (0.85 + 0.2 * nB) * (0.75 + 0.25 * step(0.02, j.x) * step(0.02, j.y));
        let inlay = 1.0 - step(0.03, abs(fract(p.x / 8.0) - 0.5)) * step(0.03, abs(fract(p.y / 8.0) - 0.5));
        albedo = mix(albedo, vec3f(0.13, 0.12, 0.1), inlay * 0.5);
        wet = 0.5 + 0.4 * puddle;
      } else if (id == 6u) {
        // Canal water: dark, rippling, reflective.
        albedo = vec3f(0.006, 0.014, 0.02);
        wet = 1.0; water = 1.0;
      } else if (id == 11u) {
        planted = true;
        // Planted ground.
        albedo = mix(vec3f(.11,.088,.052),vec3f(.100,.165,.069),smoothstep(.30,.72,nA)) * (.92+.16*nB);
        wet = 0.1;
      } else if (id == ${SURF.TRAIL}u) {
        // Trodden earth (the prologue's trail and worn ground): dark, wet, gritty, with leaf litter
        // and the odd root, holding water where it dips.
        let grit = vnoise(p * 4.7);
        albedo = mix(vec3f(0.052, 0.04, 0.03), vec3f(0.075, 0.062, 0.046), smoothstep(0.35, 0.75, nA)) * (0.8 + 0.25 * nB + 0.15 * grit);
        let litter = smoothstep(0.62, 0.8, vnoise(p * 2.3 + 17.0)) * (0.6 + 0.4 * nC);
        albedo = mix(albedo, vec3f(0.07, 0.045, 0.022), litter * 0.7);
        let root = 1.0 - smoothstep(0.0, 0.045, abs(vnoise(vec2f(p.x * 0.35, p.y * 1.6) + 5.0) - 0.5));
        albedo = mix(albedo, vec3f(0.035, 0.026, 0.02), root * step(0.55, vnoise(p * 0.3 + 3.0)) * 0.8);
        wet = 0.6 + 0.35 * puddle;
      } else if (id == ${SURF.ROCK}u) {
        // Rock: grey, cracked, with lichen in patches.
        let crack = 1.0 - smoothstep(0.0, 0.035, abs(vnoise(p * 0.9 + 31.0) - 0.5));
        albedo = vec3f(0.075, 0.075, 0.08) * (0.7 + 0.35 * fbm(p * 0.7) + 0.15 * nC);
        albedo = mix(albedo, vec3f(0.085, 0.095, 0.06), smoothstep(0.6, 0.78, vnoise(p * 1.3 + 8.0)) * 0.7);
        albedo *= 1.0 - 0.6 * crack;
        wet = 0.3 + 0.2 * puddle;
      } else if (id == ${SURF.PAD}u) {
        // The old fire-watch pad: weathered concrete slabs, moss in the joints.
        let j = fract(p / 3.0);
        let joint = 1.0 - step(0.025, j.x) * step(0.025, j.y);
        albedo = vec3f(0.07, 0.07, 0.068) * (0.8 + 0.3 * nB) * (1.0 - 0.35 * smoothstep(0.62, 0.8, vnoise(p * 0.5 + 4.0)));
        albedo = mix(albedo, vec3f(0.05, 0.07, 0.035), joint * 0.8 + smoothstep(0.7, 0.85, nA) * 0.4);
        wet = 0.32 + 0.25 * puddle;
      } else {
        // Lot concrete: slabs and oil stains.
        let j = fract(p / 3.0);
        albedo = vec3f(0.055, 0.057, 0.062) * (0.8 + 0.3 * nB) * (0.85 + 0.15 * step(0.02, j.x) * step(0.02, j.y));
        albedo *= 1.0 - 0.4 * smoothstep(0.6, 0.75, vnoise(p * 0.4 + 9.0));
        wet = 0.5 + 0.4 * puddle;
      }
      // Manhole covers set into the carriageway.
      if (isRoad(id)) {
        let mc = floor(p / 23.0);
        let mp = (mc + vec2f(hash21(mc), hash21(mc + 7.7)) * 0.6 + 0.2) * 23.0;
        let md = distance(p, mp);
        if (md < 0.5 && isRoad(surf(mp))) {
          let ang = atan2(p.y - mp.y, p.x - mp.x);
          let pat = step(0.5, fract(md * 7.0)) * step(0.3, fract(ang * 1.9099));
          albedo = vec3f(0.045, 0.046, 0.05) * (0.6 + 0.7 * pat) + vec3f(0.03) * step(0.43, md);
          wet *= 0.6;
        }
      }
      // Tactile paving: a studded yellow strip on the pavement, set back from the kerb.
      if (id == 2u) {
        let near = isRoad(surf(p + vec2f(1.05, 0.0))) || isRoad(surf(p - vec2f(1.05, 0.0))) || isRoad(surf(p + vec2f(0.0, 1.05))) || isRoad(surf(p - vec2f(0.0, 1.05)));
        let close = isRoad(surf(p + vec2f(0.62, 0.0))) || isRoad(surf(p - vec2f(0.62, 0.0))) || isRoad(surf(p + vec2f(0.0, 0.62))) || isRoad(surf(p - vec2f(0.0, 0.62)));
        if (near && !close) {
          let stud = 1.0 - smoothstep(0.1, 0.2, distance(fract(p * 4.0), vec2f(0.5)));
          albedo = vec3f(0.34, 0.27, 0.05) * (0.55 + 0.6 * stud) * (0.7 + 0.4 * nB);
        }
      }
      // Standing water (doc 43): puddles where the paving dips, and a broken run of them
      // in the gutter along the kerb. None on planted ground; little on raised pavements.
      var poolK = 0.0;
      if (isRoad(id) || id == 3u) { poolK = 1.0; } else if (id == 4u || id == 0u) { poolK = 0.7; } else if (id == ${SURF.PAD}u) { poolK = 0.3; } else if (id == 2u) { poolK = 0.3; }
      else if (id == ${SURF.TRAIL}u) { poolK = 0.85; } else if (id == ${SURF.ROCK}u) { poolK = 0.1; }
      pool = puddle * poolK;
      if (isRoad(id) && G.misc.w > 0.5) {
        let kerbside = surf(p + vec2f(0.8, 0.0)) == 2u || surf(p - vec2f(0.8, 0.0)) == 2u || surf(p + vec2f(0.0, 0.8)) == 2u || surf(p - vec2f(0.0, 0.8)) == 2u;
        pool = max(pool, f32(kerbside) * smoothstep(0.3, 0.6, vnoise(p * 0.45 + 17.0)));
      }
      shel = shelter(p, in.wpos.y);
      // Zone boundary light strips in the colour of the more dangerous side (doc 17).
      let lp = fract(p / 100.0) * 100.0;
      let dx = min(lp.x, 100.0 - lp.x);
      let dz = min(lp.y, 100.0 - lp.y);
      let dEdge = min(dx, dz);
      if (dEdge < 4.0) {
        let along = select(lp.x, lp.y, dx < dz);
        let b = vec2i(floor(p / 100.0));
        var off = vec2i(0, 0);
        if (dx < dz) { off.x = select(1, -1, lp.x < 50.0); } else { off.y = select(1, -1, lp.y < 50.0); }
        let nb = clamp(b + off, vec2i(0), vec2i(i32(G.world.y) - 1));
        let z0 = textureLoad(zoneTex, b, 0).r * 255.0;
        let z1 = textureLoad(zoneTex, nb, 0).r * 255.0;
        if (abs(z0 - z1) > 0.5) {
          let zc = zoneColor(max(z0, z1));
          let core = 1.0 - smoothstep(0.1, 0.24, dEdge);
          let chase = 0.6 + 0.4 * step(0.5, fract(along / 4.0 - time * 0.6));
          emissive += zc * (core * 0.45 * chase + exp(-dEdge * 0.9) * 0.05);
        }
      }
    }
  }
  wet *= G.world.w;
  if (water < 0.5) {
    // Under an awning, a canopy or the viaduct the ground stays dry; the drip line along
    // the edge of the cover is the wettest strip of all.
    // Under a forest's broken canopy (a landscape sheet) the drip line is everywhere: keep it faint.
    let drip = shel * (1.0 - shel) * select(4.0, 1.0, terrain);
    wet = max(wet * (1.0 - 0.92 * shel), drip * 0.85 * G.world.w);
    pool *= (1.0 - shel) * G.world.w;
  }
  // Surface texture by class: asphalt on roads, setts in alleys, pavers elsewhere.
  var texN = vec2f(0.0);
  var rough = 0.6;
  var low = 0.5;       // how far down in the texture relief: dark joints and dips hold water
  if (G.misc.w > 0.5 && inside && G.world.z < 0.5 && water < 0.5) {
    let packed = packedSurface(p);
    var id2 = packed & 127u;
    if (terrain && (id2 == ${SURF.TRAIL}u || id2 == ${SURF.GRASS}u)) { id2 = trailOrGrass(p, id2, nA, nB); }
    var layer = 1;
    var gain = 3.0;
    if (isRoad(id2)) { layer = 0; gain = 3.6; } else if (id2 == 3u) { layer = 6; gain = 3.0; } else if (id2 == 11u || id2 >= ${SURF.TRAIL}u) { gain = 0.0; }
    var sceneLayer = -1;
    if ((packed & 128u) != 0u && hasSceneMaps()) { sceneLayer = ${district.apron}; }
    else if (!isRoad(id2) && hasSceneMaps()) {
      let region = districtAt(p);
      if (id2 == ${SURF.GRASS}u) { sceneLayer = ${district['vegetation/park-floor']}; }
      else if (id2 == ${SURF.TRAIL}u) { sceneLayer = ${district['planting-soil']}; }
      else if (id2 == ${SURF.PAD}u) { sceneLayer = ${district.apron}; }
      else if (id2 == ${SURF.WALK}u || id2 == ${SURF.PLAZA}u || id2 == ${SURF.FLOOR}u ||
               (region == ${STYLE.DOCK} && id2 == ${SURF.LOT}u) || (region == ${STYLE.NEON} && id2 == ${SURF.ALLEY}u)) {
        sceneLayer = districtFloor(region);
      }
    }
    if (sceneLayer >= 0) {
      let tile = sceneMaps(p, sceneLayer, select(2.0, 3.2, planted), distance(in.wpos, G.camPos.xyz));
      albedo *= tile.ink; texN = tile.xy; rough = tile.rough;
      if (id2 == ${SURF.PAD}u) { rough = max(rough, 0.62); texN *= 0.6; }
      if (planted) {
        let moss = smoothstep(.46,.70,fbm(p*.88+3.2));
        albedo *= mix(vec3f(1),vec3f(.66,.89,.61),moss); rough -= .15*moss; wet += .12*moss;
      }
      low = smoothstep(0.95, 0.45, dot(tile.ink, vec3f(0.3333)));
    } else if (gain > 0.0) {
      let tc = matCol(p, layer, in.wpos);
      albedo = albedo * tc * gain;
      low = smoothstep(0.95, 0.45, dot(tc, vec3f(0.3333)) * gain);
      let nr = matNR(p, layer, in.wpos);
      texN = nr.xy; rough = nr.z;
      if (layer == 0) {
        let dist = distance(in.wpos, G.camPos.xyz);
        let wetPatch = smoothstep(-0.65, 0.65, sin(p.x * 0.07) + cos(p.y * 0.09));
        let bed = detailSample(p, 4.0, ${detail.rainbed}, dist);
        let relief = detailSample(p, 4.0, ${detail.rainbed + 1}, dist);
        albedo *= mix(vec3f(1), bed * 2.0, wetPatch);
        texN = mix(texN, relief.xy * 2.0 - 1.0, wetPatch);
        rough = mix(rough, relief.z, wetPatch);
      }
    }
  }

  // The gutter: two rows of granite setts along the kerb, each crowned, laid falling toward
  // the kerb and wetter than the carriageway, so lamps break up along their joints.
  if (gutter < 0.3 && G.world.z < 0.5) {
    let fine = 1.0 - smoothstep(25.0, 70.0, distance(in.wpos, G.camPos.xyz));
    let A = vec2f(-gdir.y, gdir.x);
    let row = floor(gutter / 0.15);
    let s = vec2f(dot(p, A) / 0.21 + row * 0.5, gutter / 0.15);
    let q = fract(s);
    let jt = (1.0 - smoothstep(0.04, 0.1, min(min(q.x, 1.0 - q.x) * 1.4, min(q.y, 1.0 - q.y)))) * fine;
    let tone = 0.7 + 0.5 * hash21(floor(s) + 13.0);
    albedo = mix(vec3f(0.05, 0.05, 0.055) * tone * (0.85 + 0.3 * nC), vec3f(0.018, 0.018, 0.02), jt);
    let dome = (q - 0.5) * 2.0;
    let tilt = (A * dome.x + gdir * dome.y) * 0.18 * fine * (1.0 - jt) - gdir * 0.08;
    texN = vec2f(tilt.x, -tilt.y) / 0.45;
    rough = mix(0.42, 0.7, jt);
    low = max(low, jt);
    wet = max(wet, 0.85 * G.world.w * (1.0 - 0.92 * shel));
    pool = max(pool, 0.6 * (1.0 - smoothstep(0.08, 0.28, gutter)) * (1.0 - shel) * G.world.w);
  }

  // Contact shadows under characters. w packs strength + 4 x the floor in 0.25 m units, so a
  // body on a terrace darkens the terrace, not the street under it.
  var sh = 1.0;
  let bc = u32(G.misc.y);
  for (var i = 0u; i < bc; i++) {
    let bl = G.blobs[i];
    let lv = round(bl.w / 4.0);
    if (abs(lv * 0.25 - in.wpos.y) > 0.3) { continue; }
    let d = distance(p, bl.xy) / bl.z;
    sh *= 1.0 - (bl.w - lv * 4.0) * (1.0 - smoothstep(0.35, 1.0, d));
  }

  // Puddles spread from the low parts of the texture relief, so their edges follow joints.
  pool = smoothstep(0.45, 0.85, pool + (low - 0.5) * 0.35) * (1.0 - water);

  // Approximate signed distance to the pool's 0.3 contour in world metres.
  // Invert the screen-to-ground Jacobian so the damp lip has the same width
  // viewed from above and at grazing angles. A flat mask has no lip.
  let px = dpdx(p); let py = dpdy(p);
  let det = abs(px.x*py.y-px.y*py.x);
  let grad = length(dpdx(pool)*vec2f(py.y,-py.x) + dpdy(pool)*vec2f(-px.y,px.x));
  let outside = (.3-pool)*det/max(grad,.000001);
  let rim = select(0., smoothstep(0.,.009,outside)*(1.-smoothstep(.038,.05,outside)), grad>.000001 && water<.3 && pool>0.);

  // Rain ripples perturb the normal where the surface is wet; water moves more.
  let rs = mix(2.2, 0.9, water);
  var rip = vec2f(vnoise(p * rs + vec2f(0.0, time * 1.4)), vnoise(p * rs + vec2f(13.0, -time * 1.2))) - 0.5;
  let still = max(pool, water);
  var impact = vec2f(0.);
  let ringReach = 1. - smoothstep(15., 23., distance(p, G.camPos.xz));
  if (still > .3 && G.weather.x >= 1. && G.weather.y*G.weather.z > 0. && ringReach > 0.) {
    impact = rainRings(p,time,shel) * still * ringReach;
    rip *= 1. - ringReach;
  }
  ${canalWaves}
  let amp = mix(mix(0.05, 0.1, pool), 1.0, water) * wet;
  texN *= 1.0 - pool;
  var n = normalize(vec3f(impact.x + rip.x * amp + texN.x * 0.45, 1.0, impact.y + rip.y * amp - texN.y * 0.45));
  // On a landscape's ground the detail normal is laid on the slope.
  if (terrain) {
    let up = normalize(in.nrm);
    let tx = normalize(vec3f(up.y, -up.x, 0.0));
    n = normalize(tx * n.x + up * n.y + cross(tx, up) * n.z);
  }
  // Water darkens porous paving; a puddle is clear water over that wet stone, not ink.
  albedo *= mix(1.0, 0.7, wet) * mix(1.0, 0.92, pool) * (1.-.18*rim);
  // Wet paving is smoother; standing water is a near mirror (F0 of water) over the stone.
  rough = mix(mix(rough, min(rough, 0.24), smoothstep(0.0, 0.75, wet)), 0.035, still);
  rough = mix(rough,.32,rim) + canalBlur;
  // Part of each lamp spreads into a wide soft pool on damp paving, less on standing water.
  // It matters most from above, where the sharp lobe's Fresnel is weakest; toward grazing
  // the sharp reflections carry the wet look and keep their contrast.
  let nvg = max(dot(n, normalize(G.camPos.xyz - in.wpos)), 0.0);
  let above = smoothstep(0.2, 0.75, nvg);
  let haze = wet * mix(0.6, 0.3, still) * (1.0 - water) * above;
  // Keep the open sky and its SSR replacement at the same reduced
  // weight over dark water. Direct quay lights retain their own lobe.
  let env = (1.0 - 0.6 * shel) * select(1.0, .20, planted) * mix(1.,canalMirror,water);
  var col = lightingK(in.wpos, n, albedo, rough, vec3f(mix(0.04, 0.02, still)), env, haze, wet) * sh;
  // Rain sheen: a rippled water film reflects the whole hazy, city-lit sky dome (the
  // hemisphere-average Fresnel of water is about 0.066). Under cover there is no film
  // and less sky; at grazing angles the sky reflection above already covers it.
  col += (G.ambient.rgb * 1.6 + G.fogColor.rgb * 2.0) * 0.066 * wet * (1.0 - shel) * above * sh;
  if (water > 0.5 && G.misc.w > 0.5) {
    // The canal body itself takes a little of the sky's colour.
    col += nightSky(reflect(normalize(in.wpos - G.camPos.xyz), n), 3.0) * 0.08;
  }
  col += emissive;

  if (G.scan.w > 0.0) {
    let r = distance(p, G.scan.xy);
    let sd = r - G.scan.z;
    let ring = exp(-sd * sd * 5.8);
    let wake = smoothstep(-14.0, 0.0, sd) * step(sd, 0.0);
    let grid = 1.0 - smoothstep(0.0, 0.06, min(abs(fract(p.x / 2.0) - 0.5), abs(fract(p.y / 2.0) - 0.5)));
    col += vec3f(1.0, 0.2, 0.75) * (ring * .27 + wake * grid * .12) * G.scan.w;
  }
  return FOut(vec4f(applyFog(col, in.wpos), depthA(in.wpos)), surfOut(in.wpos, n, rough, vec3f(mix(0.04, 0.02, still)), env));
}
`;

// ---- Sky: gradient, cloud, stars and the Lantern (the alien vessel) ----
export const skyShader = common + /* wgsl */`
// Intersect the ray with the vertical plane through the strike. Bisect the
// channel four times, displacing each midpoint; only the segment at this
// height is needed. Both endpoints and all bends stay put between pulses.
fn stormSky(dir:vec3f, cloud:f32) -> vec3f {
  let axis=normalize(G.flash.xz);
  let facing=dot(dir.xz,axis);
  if (facing <= 0.) { return vec3f(0.); }
  let tint=vec3f(.66,.78,1.)*G.flash.w;
  let sky=tint*(.035+.08*cloud)*pow(max(0.,dot(normalize(G.flash.xyz),dir)),18.);
  if (G.weather.x < 1.) { return sky; }
  let t=length(G.flash.xz)/facing;
  let p=vec2f(t*dot(dir.xz,vec2f(-axis.y,axis.x)),G.camPos.y+t*dir.y);
  if (abs(p.x)>340. || p.y<0. || p.y>1650.) { return sky; }
  var lo=vec2f(0.,0.); var hi=vec2f(0.,1650.); var cell=1u;
  for (var j=0;j<4;j++) {
    let h=lampHash(i32(G.weather.w),i32(cell));
    let mid=(lo+hi)*.5+vec2f((h-.5)*.32*(hi.y-lo.y),0.);
    cell*=2u;
    if (p.y<mid.y) { hi=mid; } else { lo=mid; cell++; }
  }
  let line=hi-lo;
  let d=length(p-lo-line*clamp(dot(p-lo,line)/dot(line,line),0.,1.));
  let px=max(1.,t*G.camFwd.w);
  let core=1.-smoothstep(1.8,1.8+px,d);
  return sky+tint*(2.4*core+.26*exp(-d/13.))*(1.-smoothstep(1480.,1650.,p.y));
}
struct VOut { @builtin(position) pos: vec4f, @location(0) ndc: vec2f }
@vertex fn vs(@builtin(vertex_index) vi: u32) -> VOut {
  var q = array<vec2f, 3>(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  var o: VOut;
  o.pos = vec4f(q[vi], 1.0, 1.0);
  o.ndc = q[vi];
  return o;
}
@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let dir = normalize(G.camFwd.xyz + G.camRight.xyz * in.ndc.x * G.camRight.w + G.camUp.xyz * in.ndc.y * G.camUp.w);
  // The Command Hub is roofed: a coffered soffit 7 m up, drawn here instead of the sky so
  // the tactical camera never has a ceiling to cut away.
  if (G.world.z > 1.5) {
    var roof = vec3f(0.009, 0.011, 0.014);
    if (dir.y > 0.015) {
      let t = (7.0 - G.camPos.y) / dir.y;
      let p = G.camPos.xz + dir.xz * t;
      let c = abs(fract(p / 4.0) - 0.5);
      let beam = smoothstep(0.43, 0.46, max(c.x, c.y));
      let rib = smoothstep(0.46, 0.48, abs(fract(p.x) - 0.5)) * (1.0 - beam);
      roof = (mix(vec3f(0.034, 0.038, 0.045), vec3f(0.014, 0.016, 0.02), beam) - rib * 0.006) * exp(-t * 0.028) + vec3f(0.006, 0.007, 0.009);
    }
    return vec4f(roof, 1.0);
  }
  let up = max(dir.y, 0.0);
  // At the horizon the sky is the haze (hazeColor), afterglow and all.
  var col = mix(G.fogColor.rgb, G.zenith.rgb, pow(up, 0.45)) + duskGlow(dir) + lanternScatter(dir);
  if (G.misc.w > 0.5) { col = mix(hazeColor(dir), nightSky(dir, 0.0) + duskGlow(dir) + lanternScatter(dir), skyOpen(dir)); }
  // Low cloud lit from below by the city.
  let cp = dir.xz / (dir.y + 0.18) * 1.6 + G.camPos.w * 0.004;
  let cloud = smoothstep(0.45, 0.8, fbm(cp)) * smoothstep(0.02, 0.3, up);
  col = mix(col, G.fogColor.rgb * 1.6 + vec3f(0.02, 0.01, 0.03), cloud * 0.6 * (1.0 - step(0.5, G.misc.w)));
  let sp = dir.xz / (abs(dir.y) + 0.25) * 60.0;
  // Bound the luminous disc to less than one pixel across, even on a tilted sky.
  let dx = dpdx(sp); let dy = dpdy(sp); let offset = fract(sp) - 0.5;
  let pixel = vec2f(dot(offset,vec2f(dy.y,-dy.x)), dot(offset,vec2f(-dx.y,dx.x)));
  let radius = max(1e-8, .48 * abs(dx.x*dy.y - dx.y*dy.x));
  let point = 1.0 - smoothstep(0.0, radius, length(pixel));
  let st = point * step(0.997, hash21(floor(sp))) * smoothstep(0.1, 0.4, up) * G.night.x * (1.0 - cloud);
  col += vec3f(st) * 0.6;
  // The Lantern doubles as the key light: a bright core with a wide teal halo.
  let c = max(dot(dir, G.lightDir.xyz), 0.0);
  col += (vec3f(0.75, 1.0, 0.95) * pow(c, 1800.0) * 26.0 + vec3f(0.2, 0.8, 0.75) * pow(c, 60.0) * 0.18
    + vec3f(0.15, 0.4, 0.6) * pow(c, 6.0) * 0.05) * G.misc.z;
  // The city past the map (skyline() in the atmosphere block).
  if (G.flash.w>0.) { col += stormSky(dir,cloud); }
  col = skyline(dir, col, true);
  return vec4f(col, 1.0);
}
`;

// ---- Additive sprites: glows, ground rings and telegraphs, streaks ----
export const rainShader = common + rainStages;
export const spriteShader = common + vfxFragment + /* wgsl */`
struct VOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
  @location(1) @interpolate(flat) color: vec4f,
  @location(2) @interpolate(flat) extra: vec4f,
  @location(3) fog: f32,
  @location(4) @interpolate(flat) size: f32,
}
@vertex fn vs(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f) -> VOut {
  var q = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(-1, 1), vec2f(-1, 1), vec2f(1, -1), vec2f(1, 1));
  let uv = q[vi];
  let kind = b.w;
  var wp: vec3f;
  if (kind >= 5.) { ${vfxVertex} } else if (kind < 0.5) {
    wp = a.xyz + (G.camRight.xyz * uv.x + G.camUp.xyz * uv.y) * a.w;
  } else if (kind < 1.5) {
    wp = a.xyz + vec3f(uv.x, 0.0, uv.y) * a.w;
  } else if (kind < 2.5) {
    let mid = a.xyz + c.xyz * c.w * 0.5;
    let side = normalize(cross(c.xyz, G.camPos.xyz - mid) + vec3f(0.00001));
    wp = a.xyz + c.xyz * c.w * (uv.y * 0.5 + 0.5) + side * uv.x * a.w;
  } else if (kind < 3.5) {
    // Flat on a surface whose normal is c.xyz (impact marks on glass).
    let nn = normalize(c.xyz + vec3f(0.00001));
    var tu = cross(vec3f(0.0, 1.0, 0.0), nn);
    if (length(tu) < 0.05) { tu = vec3f(1.0, 0.0, 0.0); }
    tu = normalize(tu);
    wp = a.xyz + (tu * uv.x + cross(nn, tu) * uv.y) * a.w;
  } else {
    // Ground lane: a rectangle from a.xyz along c.xz for c.w metres, a.w either side.
    let u = normalize(vec3f(c.x, 0.0, c.z) + vec3f(0.00001, 0.0, 0.0));
    let side = vec3f(-u.z, 0.0, u.x);
    wp = a.xyz + u * c.w * (uv.y * 0.5 + 0.5) + side * uv.x * a.w;
  }
  var o: VOut;
  o.pos = G.viewProj * vec4f(wp, 1.0);
  o.uv = uv;
  o.color = b;
  o.size = a.w;
  o.extra = c;
  // The same haze as every surface, but not the street mist: telegraphs, rings and beacons on
  // the ground keep their reach (doc 11 section 6).
  o.fog = exp(-fogDepth(wp, 0.0) * 0.7);
  if (kind==${FX.smoke}.) { o.fog *= smoothstep(-.04,.23,wp.y-c.z); }
  return o;
}
@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let kind = in.color.w;
  let edgeAA=clamp(fwidth(length(in.uv)),.005,.03);
  let footprint = max(fwidth(in.uv.x), fwidth(in.uv.y));
  if (kind >= 5.) {
    let paint=fieldColor(kind,in.uv,in.extra,in.color.rgb,edgeAA,in.size,footprint);
    return vec4f(paint.rgb*in.fog,paint.a*in.fog);
  }
  var a = 0.0;
  if (kind < 0.5) {
    let r = length(in.uv);
    a = pow(max(1.0 - r, 0.0), 2.2);
  } else if (kind < 1.5) {
    // Ground ring. extra: inner radius fraction, fill alpha, half arc (0 = full), arc centre angle.
    let r = length(in.uv);
    let inner = in.extra.x;
    let edge = smoothstep(inner - 0.04, inner, r) * (1.0 - smoothstep(0.96, 1.0, r));
    a = edge + in.extra.y * (1.0 - step(1.0, r)) * (1.0 - edge);
    if (in.extra.z > 0.0) {
      let ang = atan2(in.uv.y, in.uv.x);
      var da = abs(ang - in.extra.w);
      da = min(da, 6.2831853 - da);
      a *= 1.0 - smoothstep(in.extra.z - 0.04, in.extra.z, da);
    }
  } else if (kind < 2.5) {
    let x = 1.0 - abs(in.uv.x);
    let y = 1.0 - abs(in.uv.y);
    a = x * x * smoothstep(0.0, 0.25, y);
  } else if (kind > 3.5) {
    // Ground lane: hard edges, a faint floor, and a fill swept up to extra.y of its length.
    let along = in.uv.y * 0.5 + 0.5;
    let back = min((1.-abs(in.uv.x))*in.size,min(along,1.-along)*in.extra.w);
    let edge = 1.-smoothstep(.12,.16+footprint*in.size*.5,back);
    let sweep = 1.0 - step(in.extra.y, along);
    let tread = smoothstep(.22,.78,cos((along*in.extra.w+abs(in.uv.x)*in.size*.65)*3.14));
    a = edge + (.045 + .28 * sweep * tread) * (1.0 - edge);
  } else {
    // Safety glass whitened around a hit (doc 31): a crushed white centre, cracks
    // running out from it at uneven angles and lengths, and broken rings between them.
    let r = length(in.uv);
    let ang = atan2(in.uv.y, in.uv.x);
    let seed = in.extra.w;
    let sector = floor((ang / 6.2831853 + 0.5) * 9.0);
    let mid = (sector + 0.5 + (hash21(vec2f(sector, seed)) - 0.5) * 0.7) / 9.0 * 6.2831853 - 3.14159265;
    var da = abs(ang - mid);
    da = min(da, 6.2831853 - da);
    let reach = 0.5 + 0.5 * hash21(vec2f(seed, sector + 3.0));
    let spoke = (1.0 - smoothstep(0.02, 0.06, da * r)) * (1.0 - smoothstep(reach * 0.75, reach, r));
    let ringR = 0.28 + 0.16 * hash21(vec2f(sector, seed + 9.0));
    let ring = (1.0 - smoothstep(0.015, 0.045, abs(r - ringR))) * step(0.4, hash21(vec2f(sector * 1.7, seed + 5.0)));
    let crush = 1.0 - smoothstep(0.04, 0.16, r);
    a = max(max(spoke, ring * 0.7), crush) * (1.0 - smoothstep(0.9, 1.0, r));
  }
  return vec4f(in.color.rgb * a * in.fog, 0.0);
}
`;

// ---- Post-processing: bloom chain and final composite ----
const fullscreenVs = /* wgsl */`
struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) vi: u32) -> VOut {
  var q = array<vec2f, 3>(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  var o: VOut;
  o.pos = vec4f(q[vi], 0.0, 1.0);
  o.uv = q[vi] * vec2f(0.5, -0.5) + 0.5;
  return o;
}
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
`;

export const bloomShader = fullscreenVs + /* wgsl */`
// The composite's settings; d.z is the bloom threshold the eye sets (eye.js).
struct PostT { a: vec4f, b: vec4f, c: vec4f, d: vec4f }
@group(0) @binding(2) var<uniform> PT: PostT;
fn box4(uv: vec2f, o: vec2f) -> vec3f {
  return (textureSampleLevel(src, smp, uv + vec2f(-o.x, -o.y), 0.0).rgb + textureSampleLevel(src, smp, uv + vec2f(o.x, -o.y), 0.0).rgb
    + textureSampleLevel(src, smp, uv + vec2f(-o.x, o.y), 0.0).rgb + textureSampleLevel(src, smp, uv + vec2f(o.x, o.y), 0.0).rgb) * 0.25;
}
fn karisTap(uv: vec2f) -> vec4f {
  let c = textureSampleLevel(src, smp, uv, 0.0).rgb;
  let w = 1.0 / (1.0 + dot(c, vec3f(0.2126, 0.7152, 0.0722)));
  return vec4f(c * w, w);
}
@fragment fn fsPrefilter(in: VOut) -> @location(0) vec4f {
  let ts = 1.0 / vec2f(textureDimensions(src));
  let sum = karisTap(in.uv - ts) + karisTap(in.uv + ts)
    + karisTap(in.uv + vec2f(-ts.x, ts.y)) + karisTap(in.uv + vec2f(ts.x, -ts.y));
  var c = min(sum.rgb / sum.a, vec3f(24.0));
  let br = max(c.r, max(c.g, c.b));
  // Restrained bloom (doc 43): only what is clearly brighter than a lit wall spills. The
  // threshold follows the eye: a little lower where it is open, higher where it is closed.
  let threshold = select(1.1, PT.d.z, PT.d.z > 0.0); let knee = 0.6;
  var soft = clamp(br - threshold + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 0.0001);
  c *= max(soft, br - threshold) / max(br, 0.0001);
  return vec4f(c, 1.0);
}
@fragment fn fsDown(in: VOut) -> @location(0) vec4f {
  let ts = 1.0 / vec2f(textureDimensions(src));
  return vec4f(box4(in.uv, ts), 1.0);
}
@fragment fn fsUp(in: VOut) -> @location(0) vec4f {
  let ts = 1.0 / vec2f(textureDimensions(src));
  var c = textureSampleLevel(src, smp, in.uv, 0.0).rgb * 4.0;
  c += (textureSampleLevel(src, smp, in.uv + vec2f(ts.x, 0), 0.0).rgb + textureSampleLevel(src, smp, in.uv - vec2f(ts.x, 0), 0.0).rgb
    + textureSampleLevel(src, smp, in.uv + vec2f(0, ts.y), 0.0).rgb + textureSampleLevel(src, smp, in.uv - vec2f(0, ts.y), 0.0).rgb) * 2.0;
  c += textureSampleLevel(src, smp, in.uv + ts, 0.0).rgb + textureSampleLevel(src, smp, in.uv - ts, 0.0).rgb
    + textureSampleLevel(src, smp, in.uv + vec2f(ts.x, -ts.y), 0.0).rgb + textureSampleLevel(src, smp, in.uv + vec2f(-ts.x, ts.y), 0.0).rgb;
  return vec4f(c / 16.0, 1.0);
}
`;

// ---- Screen-space passes: ambient occlusion, mirror reflections and lit haze ----
// They read the resolved frame (colour, with the distance from the camera in alpha) and the
// surface buffer, and are folded into the frame before bloom, so a reflected sign blooms and
// a hazy lamp blurs like the rest of the picture.
//   fsAO      half size   how much of the sky dome each pixel can see
//   fsAOBlur  half size   that, smoothed without crossing depth edges
//   fsSSR     half size   what a wet or glossy surface mirrors, as a change to the frame
//   fsHaze    quarter     light scattered toward the camera by rain haze round every lamp
//   fsApply   full size   the frame with all three applied
export const fxShader = globals + atmosphere + /* wgsl */`
struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) vi: u32) -> VOut {
  var q = array<vec2f, 3>(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  var o: VOut;
  o.pos = vec4f(q[vi], 0.0, 1.0);
  o.uv = q[vi] * vec2f(0.5, -0.5) + 0.5;
  return o;
}
struct Fx {
  a: vec4f,   // occlusion strength, reflection strength, haze strength, occlusion radius (m)
  b: vec4f,   // occlusion samples, reflection steps, sky maps ready, debug view
  c: vec4f,   // prologue mist gates G1 to G4: how far each bank has gone (render/mist-banks.js)
  d: vec4f,   // mist banks on, sheet size, unused, unused
  e: vec4f,   // where G3 burns back from (x, z); the line G4 lifts along (z from, z to)
}
@group(0) @binding(1) var frame: texture_2d<f32>;    // colour, distance / 400
@group(0) @binding(2) var surface: texture_2d<f32>;  // normal (oct), roughness, sqrt(mirror weight)
@group(0) @binding(3) var smp: sampler;              // linear, clamped
@group(0) @binding(4) var auxA: texture_2d<f32>;
@group(0) @binding(5) var auxB: texture_2d<f32>;
@group(0) @binding(6) var auxC: texture_2d<f32>;
@group(0) @binding(7) var skyTex: texture_2d<f32>;
@group(0) @binding(8) var skySmp: sampler;           // linear, repeating
@group(0) @binding(9) var<uniform> F: Fx;

const FAR = 400.0;
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715)))); }
fn octDec(e: vec2f) -> vec3f {
  let f = e * 2.0 - 1.0;
  var m = vec3f(f.x, f.y, 1.0 - abs(f.x) - abs(f.y));
  let t = max(-m.z, 0.0);
  m.x += select(t, -t, m.x >= 0.0);
  m.y += select(t, -t, m.y >= 0.0);
  return normalize(m.xzy);
}
fn rayDir(uv: vec2f) -> vec3f {
  let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  return normalize(G.camFwd.xyz + G.camRight.xyz * ndc.x * G.camRight.w + G.camUp.xyz * ndc.y * G.camUp.w);
}
fn distAt(uv: vec2f) -> f32 { return textureSampleLevel(frame, smp, uv, 0.0).a * FAR; }
fn posAt(uv: vec2f) -> vec3f { return G.camPos.xyz + rayDir(uv) * distAt(uv); }
fn toUv(p: vec3f) -> vec3f {
  let c = G.viewProj * vec4f(p, 1.0);
  return vec3f(c.xy / max(c.w, 0.0001) * vec2f(0.5, -0.5) + 0.5, c.w);
}
fn nightSky(dir: vec3f, lod: f32) -> vec3f {
  return textureSampleLevel(skyTex, skySmp, panoUv(dir), lod).rgb * G.skyGrade.rgb;
}

// Ambient occlusion: sample a disc of the surrounding surface and measure how much of it
// rises above this pixel's tangent plane (McGuire's scalable ambient obscurance estimator).
// The disc is a fixed size in the world, so a kerb and a doorway darken alike near and far.
@fragment fn fsAO(in: VOut) -> @location(0) vec4f {
  let d = distAt(in.uv);
  if (d > FAR * 0.6) { return vec4f(1.0); }
  let dir = rayDir(in.uv);
  let P = G.camPos.xyz + dir * d;
  let N = octDec(textureSampleLevel(surface, smp, in.uv, 0.0).rg);
  let vz = max(d * dot(dir, G.camFwd.xyz), 0.1);
  let R = F.a.w;
  // Disc radius on screen (in uv), never so small that every tap lands on this pixel.
  let ruv = clamp(R / (vz * 2.0 * G.camUp.w), 0.004, 0.18);
  let aspect = G.camUp.w / G.camRight.w;
  let n = i32(F.b.x);
  let phi = ign(in.pos.xy) * 6.2831853;
  var sum = 0.0;
  for (var i = 0; i < n; i++) {
    let k = (f32(i) + 0.5) / f32(n);
    let a = phi + k * 6.2831853 * 3.0;
    let o = vec2f(cos(a) * aspect, sin(a)) * ruv * sqrt(k);
    let v = posAt(in.uv + o) - P;
    let vv = dot(v, v);
    // Height above the tangent plane, with a bias that grows with distance (depth precision),
    // and a falloff so a wall across the street does not darken this one.
    let h = max(dot(v, N) - 0.03 - d * 0.0012, 0.0);
    sum += h / (vv + 0.02) * (1.0 - smoothstep(R * R * 0.6, R * R * 2.2, vv));
  }
  let ao = max(1.0 - 3.4 * sum / f32(n), 0.0);
  return vec4f(ao, d / FAR, 0.0, 1.0);
}
// Smooth the occlusion across its noise without letting it bleed over a depth edge.
@fragment fn fsAOBlur(in: VOut) -> @location(0) vec4f {
  let ts = 1.0 / vec2f(textureDimensions(auxA));
  let c = textureSampleLevel(auxA, smp, in.uv, 0.0);
  var sum = c.r; var w = 1.0;
  for (var y = -2; y <= 2; y++) {
    for (var x = -2; x <= 2; x++) {
      if (x == 0 && y == 0) { continue; }
      let t = textureSampleLevel(auxA, smp, in.uv + vec2f(f32(x), f32(y)) * ts, 0.0);
      // The tolerance grows with distance: on ground seen at a low angle neighbouring
      // texels are metres apart in depth and still the same surface.
      let k = exp(-abs(t.g - c.g) * FAR * 1.2 / (0.4 + c.g * FAR * 0.09));
      sum += t.r * k; w += k;
    }
  }
  return vec4f(sum / w, c.g, 0.0, 1.0);
}

// Radius in half-resolution texels. Rough asphalt spreads a sign further than glass;
// the strongest mirrors retain a legible core even as the reflection lengthens.
fn streakRadius(rough: f32, mirror: f32) -> f32 {
  return 2.0 + 18.0 * rough + 6.0 * sqrt(mirror);
}
fn capReflection(c: vec3f) -> vec3f {
  let luma = dot(abs(c), vec3f(0.2126, 0.7152, 0.0722));
  return c * min(1.0, 8.0 / max(luma, 0.0001));
}
fn streakWeight(mirror: f32, kernel: f32, depth: f32, tapDepth: f32) -> f32 {
  let tolerance = 0.18 + depth * 0.045;
  return mirror * kernel * (1.0 - smoothstep(0.0, tolerance, abs(tapDepth - depth)));
}

// Mirror reflections. March the mirror ray through the frame's own depth; where it meets
// something on screen, that is what the surface shows instead of the sky. The result is the
// change to make to the frame: the found colour minus the sky reflection the surface shader
// already added, weighted by the traced surface. Off screen, behind things or on rough
// surfaces it fades to no change at all.
@fragment fn fsSSR(in: VOut) -> @location(0) vec4f {
  // Use the half-pixel footprint on a continuous surface. At a silhouette keep a
  // single receiver instead of marching from an interpolated point in mid-air.
  let pixel = vec2i(in.uv * vec2f(textureDimensions(frame)));
  let centreDepth = textureLoad(frame, pixel, 0).a * FAR;
  let distances = textureGather(3, frame, smp, in.uv) * FAR;
  let sameSurface = all(abs(distances - centreDepth) < vec4f(0.04 + centreDepth * 0.005));
  let point = textureLoad(surface, pixel, 0);
  let filtered = textureSampleLevel(surface, smp, in.uv, 0.0);
  let compatibleFootprint = sameSurface && dot(octDec(filtered.rg), octDec(point.rg)) > 0.96;
  let s = select(point, filtered, compatibleFootprint);
  let k = s.a * s.a;
  let rough = s.b;
  let d = select(centreDepth, distAt(in.uv), compatibleFootprint);
  // The sign of the private SSR depth distinguishes upward receivers from walls.
  // Even a rough neighbour carries its depth: its zero light should survive filtering.
  let receiver = select(-d, d, octDec(s.rg).y >= 0.70);
  let miss = vec4f(0.0, 0.0, 0.0, receiver);
  if (k < 0.012 || rough > 0.5 || d > 160.0) { return miss; }
  let V = -rayDir(in.uv);
  let P = G.camPos.xyz - V * d;
  let N = octDec(s.rg);
  let R = reflect(-V, N);
  // A ray coming straight back at the camera would only find the surface itself.
  let toward = dot(R, V);
  if (toward > 0.85) { return miss; }
  let steps = i32(F.b.y);
  var stride = 0.12 + d * 0.012;
  var t = stride * (0.4 + ign(in.pos.xy));
  var prev = 0.0;
  var hit = -1.0;
  var huv = vec2f(0.0);
  for (var i = 0; i < steps; i++) {
    let Q = P + N * 0.04 + R * t;
    let q = toUv(Q);
    if (q.z <= 0.05 || q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) { break; }
    let sd = distAt(q.xy);
    let gap = distance(Q, G.camPos.xyz) - sd;
    if (gap > 0.0 && gap < stride * 1.6 + 0.4) {
      // Close in on the crossing between the last clear step and this one.
      var lo = prev; var hi = t;
      for (var j = 0; j < 5; j++) {
        let m = (lo + hi) * 0.5;
        let Qm = P + N * 0.04 + R * m;
        let qm = toUv(Qm);
        if (distance(Qm, G.camPos.xyz) > distAt(qm.xy)) { hi = m; } else { lo = m; }
      }
      hit = hi; huv = toUv(P + N * 0.04 + R * hi).xy;
      break;
    }
    prev = t;
    stride *= 1.14;
    t += stride;
  }
  if (hit < 0.0) { return miss; }
  let centre = textureSampleLevel(frame, smp, huv, 0.0);
  var sum = capReflection(centre.rgb) * k;
  var weights = k;
  let span = 2.0 * streakRadius(rough, k) * min(hit * 0.2, 2.5) / f32(textureDimensions(frame).y);
  let phase = (ign(in.pos.xy) - 0.5) * 0.35;
  for (var i = 0; i < 4 && receiver > 0.0; i++) {
    let t = (f32(i) - 1.5 + phase) * 0.5;
    let uv = huv + vec2f(0.0, span * t);
    let tap = textureSampleLevel(frame, smp, uv, 0.0);
    let w = streakWeight(k, 1.0 - 0.5 * abs(t), centre.a * FAR, tap.a * FAR);
    sum += capReflection(tap.rgb) * w;
    weights += w;
  }
  let c = sum / weights;
  // The sky this surface was shaded with, to take back.
  var sky = hazeColor(R);
  if (F.b.z > 0.5) { sky = mirroredSky(R, nightSky(R, 1.0 + rough * 6.0)); } else { sky = skyline(R, sky, false); }
  sky *= mix(0.12, 1.0, smoothstep(-0.25, 0.15, R.y));
  // Confidence: away from the screen edge, not grazing back at the camera, smooth enough.
  let e = min(min(huv.x, 1.0 - huv.x), min(huv.y, 1.0 - huv.y));
  let w = smoothstep(0.0, 0.08, e) * (1.0 - smoothstep(0.55, 0.85, toward)) * (1.0 - smoothstep(0.3, 0.5, rough)) * (1.0 - smoothstep(110.0, 160.0, d));
  return vec4f(capReflection((c - sky) * k * w), receiver);
}

// Lit haze. Rain hangs in the air and every lamp lights the air round it. Along this pixel's
// ray the light scattered toward the camera falls off with the square of the distance to the
// lamp, so it gathers into a halo where the ray passes close and is almost nothing elsewhere.
// With h the ray's nearest approach and c the lamp's own size, the integral of
// 1 / (h^2 + c^2 + s^2) along the ray has a closed form in atan; it is cut off at the lamp's
// reach and at whatever the ray hits, so a wall in front of a lamp hides its glow.
@fragment fn fsHaze(in: VOut) -> @location(0) vec4f {
  let dir = rayDir(in.uv);
  let tmax = min(distAt(in.uv), 160.0);
  let count = u32(G.misc.x);
  var col = vec3f(0.0);
  for (var i = 0u; i < count; i++) {
    let l = G.lights[i];
    let r = l.pos.w;
    let oc = l.pos.xyz - G.camPos.xyz;
    let tc = dot(oc, dir);
    let h2 = dot(oc, oc) - tc * tc;
    if (h2 >= r * r) { continue; }
    let half = sqrt(r * r - h2);
    let t0 = max(tc - half, 0.0);
    let t1 = min(tc + half, tmax);
    if (t1 <= t0) { continue; }
    let H = sqrt(h2 + 0.5);
    let fade = 1.0 - sqrt(h2) / r;
    col += l.col.rgb * l.col.a * fade * fade * (atan((t1 - tc) / H) - atan((t0 - tc) / H)) / H;
  }
  // How much the air scatters: more late at night as the rain thickens; none indoors.
  let sigma = 0.02 * G.night.z * F.a.z * step(G.world.z, 0.5);
  return vec4f(min(col * sigma, vec3f(3.0)), 1.0);
}

${mistWgsl}
fn glossyMirror(s: vec4f) -> f32 {
  if (octDec(s.rg).y < 0.70) { return 0.0; }
  return smoothstep(0.035, 0.10, s.a * s.a) * (1.0 - smoothstep(0.06, 0.18, s.b));
}
fn reflectionTap(rgb: vec3f) -> vec4f {
  let c = capReflection(rgb);
  return vec4f(c, 1.0) / (1.0 + dot(c, vec3f(0.2126, 0.7152, 0.0722)));
}
// At a glossy ripple the native highlight and the half-res reflection can
// alias against each other. Match the prelit receiver to the streak across
// one native pixel on either side. The continuity test below covers both.
fn crossStreak(p: vec2i, s: vec4f, centre: vec3f, resolved: vec3f, occ: f32) -> vec3f {
  let support = smoothstep(0.0, 0.002, length(resolved));
  let gloss = glossyMirror(s);
  // Ultra AO can extrapolate below zero. There is no lit receiver to
  // filter there, and the SSR multiplier can vanish in that range.
  if (occ <= 0.0 || support * gloss == 0.0) { return resolved; }
  if (p.x == 0 || p.x + 1 >= i32(textureDimensions(frame).x)) { return resolved; }
  let dx = vec2i(1, 0);
  let left = textureLoad(surface, p - dx, 0);
  let right = textureLoad(surface, p + dx, 0);
  let strength = support * min(gloss, min(glossyMirror(left), glossyMirror(right)));
  if (strength == 0.0) { return resolved; }
  let sum = reflectionTap(textureLoad(frame, p - dx, 0).rgb) + reflectionTap(centre)
          + reflectionTap(textureLoad(frame, p + dx, 0).rgb);
  // fsApply attenuates SSR less than the native receiver. Match the latter
  // for this delta so we never subtract more than the occluded highlight.
  let receiverScale = occ / mix(1.0, occ, 0.7);
  return resolved + receiverScale * strength * (sum.rgb / sum.a - capReflection(centre));
}

// Keep RGB and depth paired at edges. The nearest sample supplies the local mirror;
// each longer tap uses hardware interpolation only if all four contributing depths
// agree with this receiver. One lookup plus three (ultra: four) colour/depth pairs.
fn gatherReflection(uv: vec2f, pixel: vec2f, depth: f32, centre: vec3f, occ: f32) -> vec3f {
  if (F.a.y <= 0.0) { return vec3f(0.0); }
  let s = textureLoad(surface, vec2i(pixel), 0);
  let k = s.a * s.a;
  if (k == 0.0 || s.b > 0.5 || depth > 160.0) { return vec3f(0.0); }
  let size = vec2i(textureDimensions(auxB));
  let nearest = textureLoad(auxB, clamp(vec2i(uv * vec2f(size)), vec2i(0), size - 1), 0);
  let floorFacing = octDec(s.rg).y >= 0.70;
  let receiver = select(-depth, depth, floorFacing);
  let local = capReflection(nearest.rgb);
  // On an upright object do not project a street streak. Keep only a coincident
  // local hit; its mirror weight and confidence are already in the trace colour.
  let gate = smoothstep(0.0, 0.035, k) * (1.0 - smoothstep(0.35, 0.5, s.b));
  // Resolved MSAA pixels at a boot or kerb can contain some floor normal. Keep
  // the streak off that mixed contour: inspect both sides of the native pixel.
  let halfPixel = 0.5 / vec2f(textureDimensions(frame));
  let nearDepth = textureGather(3, frame, smp, uv - halfPixel) * FAR;
  let farDepth = textureGather(3, frame, smp, uv + halfPixel) * FAR;
  let edge = max(abs(nearDepth - depth), abs(farDepth - depth));
  let continuous = all(edge < vec4f(0.045 + depth * 0.012));
  if (!floorFacing || !continuous) {
    return local * gate * F.a.y * (1.0 - smoothstep(0.0, 0.04 + depth * 0.002, abs(nearest.a - receiver)));
  }
  let count = select(7, 9, F.a.y > 1.0);
  // Damp cloth and other weak mirrors retain a local reflection. Open the long
  // footprint continuously only once the receiver carries enough reflected light.
  let radius = 0.8 * streakRadius(s.b, k) * smoothstep(0.035, 0.10, k) / f32(size.y);
  // Let filtered taps carry the streak; a strong nearest sample or wide
  // phase jitter reintroduces the half-resolution lattice.
  let phase = (ign(pixel) - 0.5) * 0.04;
  let rayY = rayDir(uv).y;
  var weights = streakWeight(k, 0.04, depth, nearest.a);
  var sum = local * weights;
  for (var i = 0; i < count / 2; i++) {
    let t = 2.0 * (f32(i) + 0.5 + phase) / f32(count / 2) - 1.0;
    let q = uv + vec2f(0.0, t * radius);
    let depths = textureGather(3, auxB, smp, q);
    // On a level road, range naturally changes along the streak. Compare with
    // the range of the same horizontal plane at the tap, bounded near the horizon.
    let tapY = rayDir(q).y;
    var expected = depth;
    if (rayY * tapY > 0.00001) { expected *= clamp(rayY / tapY, 0.75, 1.25); }
    let errors = abs(depths - expected);
    let error = max(max(errors.x, errors.y), max(errors.z, errors.w));
    let w = streakWeight(k, 1.0 - 0.5 * abs(t), expected, expected + error);
    let tap = textureSampleLevel(auxB, smp, q, 0.0);
    sum += capReflection(tap.rgb) * w;
    weights += w;
  }
  let resolved = sum / max(weights, 0.000001) * gate * F.a.y;
  return crossStreak(vec2i(pixel), s, centre, resolved, occ);
}

// The frame with occlusion, reflections and haze folded in, then the prologue's mist banks over
// it. Distance stays in alpha.
@fragment fn fsApply(in: VOut) -> @location(0) vec4f {
  let c = textureSampleLevel(frame, smp, in.uv, 0.0);
  var col = c.rgb;
  let ao = textureSampleLevel(auxA, smp, in.uv, 0.0).r;
  // Occlusion belongs to the ambient and bounced light. A pixel that is itself a light
  // (a sign, a lamp, a muzzle flash) is not darkened by the corner it sits in.
  let lum = dot(col, vec3f(0.2126, 0.7152, 0.0722));
  let occ = mix(1.0, ao, F.a.x * (1.0 - smoothstep(0.9, 2.6, lum)));
  col *= occ;
  let refl = gatherReflection(in.uv, in.pos.xy, c.a * FAR, c.rgb, occ);
  col += refl * mix(1.0, occ, 0.7);
  col += textureSampleLevel(auxC, smp, in.uv, 0.0).rgb;
  col = mistBanks(in.uv, col);
  // Debug views (?fx=ao, ssr, haze): one pass on its own.
  if (F.b.w > 2.5) { col = textureSampleLevel(auxC, smp, in.uv, 0.0).rgb * 4.0; }
  else if (F.b.w > 1.5) { col = abs(refl) * 2.0; }
  else if (F.b.w > 0.5) { col = vec3f(ao * 0.6); }
  return vec4f(max(col, vec3f(0.0)), c.a);
}
`;

export const compositeShader = fullscreenVs + /* wgsl */`
@group(0) @binding(2) var bloomTex: texture_2d<f32>;
struct Post {
  a: vec4f,   // bloom, vignette, low-health indicator, time
  b: vec4f,   // exposure, static aberration, unused, unused
  c: vec4f,   // focus distance (m), depth of field strength, sharpen, unused
  d: vec4f,   // scored shake XY, bloom threshold, horizontal recovery offset
}
@group(0) @binding(3) var<uniform> P: Post;
@group(0) @binding(4) var blurTex: texture_2d<f32>;

fn aces(x: vec3f) -> vec3f {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0));
}
// Permute the packed pixel so the two uniform halves give triangular noise
// when subtracted. Keep it fixed on screen, independent of the animated grain.
fn displayDither(pixel: vec2u) -> f32 {
  var h = pixel.x | (pixel.y << 16u);
  h = (h ^ (h >> 16u)) * 0x7feb352du;
  h = (h ^ (h >> 15u)) * 0x846ca68bu;
  h = h ^ (h >> 16u);
  return (f32(h & 65535u) - f32(h >> 16u)) / (65536.0 * 255.0);
}
@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let uv = in.uv + P.d.xy + vec2f(P.d.w, 0.0);
  let c = uv - 0.5;
  let r2 = dot(c, c);
  let ab = c * r2 * P.b.y;
  let centre = textureSampleLevel(src, smp, uv, 0.0);
  var col = vec3f(textureSampleLevel(src, smp, uv + ab, 0.0).r, centre.g, textureSampleLevel(src, smp, uv - ab, 0.0).b);
  // Unsharp mask against the blurred copy, then depth of field toward it.
  let blur = textureSampleLevel(blurTex, smp, uv, 0.0).rgb;
  col += (col - blur) * P.c.z * 0.5;
  let depth = centre.a * 400.0;
  let coc = clamp(abs(depth - P.c.x) / max(P.c.x, 1.0) - 0.22, 0.0, 1.0) * P.c.y;
  col = mix(col, blur, clamp(coc, 0.0, 0.85));
  col += textureSampleLevel(bloomTex, smp, uv, 0.0).rgb * P.a.x;
  col *= P.b.x;
  // Teal shadows, warm highlights (doc 11, colour contrast).
  let lum = dot(col, vec3f(0.2126, 0.7152, 0.0722));
  col = mix(col, col * vec3f(0.86, 1.0, 1.12), 1.0 - smoothstep(0.0, 0.35, lum));
  col = mix(col, col * vec3f(1.06, 1.0, 0.94), smoothstep(0.5, 2.0, lum));
  col = aces(col);
  col = mix(vec3f(dot(col, vec3f(0.2126, 0.7152, 0.0722))), col, 1.08);
  col *= 1.0 - r2 * P.a.y;
  let edge = smoothstep(0.12, 0.5, r2);
  col = mix(col, vec3f(0.8, 0.04, 0.06), edge * min(P.a.z, 0.6));
  let g = fract(sin(dot(in.uv * vec2f(1920.0, 1080.0) + P.a.w * 61.0, vec2f(12.9898, 78.233))) * 43758.5453);
  // Fade below middle grey so the encode does not amplify grain near black.
  let grainLuma = dot(col, vec3f(0.2126, 0.7152, 0.0722));
  col += (g - 0.5) * 0.014 * smoothstep(0.0, 0.18, grainLuma);
  let encoded = pow(max(col, vec3f(0.0)), vec3f(1.0 / 2.2));
  return vec4f(encoded + displayDither(vec2u(in.pos.xy)), 1.0);
}
`;

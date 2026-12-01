// What the renderer draws a world with: the night level, the weather and the far view (contract
// H2; t390u PR-F2; DESIGN 7.4, 7.12). One place answers every branch the Annex flag used to
// decide alone, so a scripted outdoor world (w.look, sim/look-profile.js) is neither an interior
// nor a district:
//
//   nl       every nightfall channel (fog, sky, ambient, lamps, bloom, rain, wetness, mist) is
//            taken at this level. Without a look it is raid.nl; with one it is look.nl, and
//            raid.nl, which the simulation reads, is left alone.
//   dry      no rain, no wet ground, no street ambience: the Annex and the Hub. A look world is
//            outdoors and never dry.
//   indoor   the shaders' world flag (G.world.z): 0 outdoors, 1 the Annex, 2 the Hub. It also
//            fixes the fog at 0.002, switches every lamp on, turns the painted skyline and the
//            city's glow off and stops the street mist. A look world is 0.
//   rain     share of the track's rain (1 without a look)
//   mist     multiplier on the track's street mist (1 without a look)
//   skyline  G.lamps.w: 0, the rings all round; 1, the city to the north only, a ridge elsewhere
//   traffic  the city's patrol drones and aircraft overhead; a district's, not a hillside's
import { lookProfile } from '../sim/look-profile.js';

export const SKYLINE_ROUND = 0, SKYLINE_NORTH = 1;

export function sceneLook(w, nl, out = {}) {
  const L = lookProfile(w);   // a district's w.look is its parcel-style array, not a profile
  if (!L) {
    out.nl = nl; out.dry = !!(w.annex || w.hub); out.indoor = w.hub ? 2 : w.annex ? 1 : 0;
    out.rain = 1; out.mist = 1; out.skyline = SKYLINE_ROUND; out.traffic = true;
    return out;
  }
  out.nl = L.nl ?? nl; out.dry = false; out.indoor = 0;
  out.rain = L.rain ?? 1; out.mist = L.mistMul ?? 1;
  out.skyline = L.skyline === 'north' ? SKYLINE_NORTH : SKYLINE_ROUND; out.traffic = false;
  return out;
}

// The bearing mask of the far city (shared with the shaders below). n is the northward share of a
// horizontal unit bearing (-z, since north is toward smaller z): the towers fade in just north of
// due east and due west and stand full from about 15 degrees north; the ridge takes the rest.
export const SKYLINE_EDGE = [0.02, 0.26];
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
export function cityBearing(dx, dz, skyline) {
  const l = Math.hypot(dx, dz) || 1;
  return skyline === SKYLINE_NORTH ? smooth(SKYLINE_EDGE[0], SKYLINE_EDGE[1], -dz / l) : 1;
}
// Where a view ray from the camera meets a skyline ring of radius D round the sheet's middle,
// relative to that middle (the shaders' ring sum, in JS for the tests).
export function ringPoint(camX, camZ, size, dx, dz, D) {
  const l = Math.hypot(dx, dz), ox = camX - size / 2, oz = camZ - size / 2, ux = dx / l, uz = dz / l;
  const b = ox * ux + oz * uz, t = -b + Math.sqrt(Math.max(b * b - (ox * ox + oz * oz) + D * D, 0));
  return { x: ox + ux * t, z: oz + uz * t, t };
}
export const RIDGE_DIST = 900;

// WGSL: cityBearing() masks the tower rings and the city's glow; ridgeLine() paints the wooded
// ridge across the part of the horizon the city leaves. Both are no-ops where G.lamps.w is 0.
export const lookWgsl = /* wgsl */`
fn cityBearing(d: vec2f) -> f32 { return mix(1.0, smoothstep(${SKYLINE_EDGE[0].toFixed(2)}, ${SKYLINE_EDGE[1].toFixed(2)}, -d.y), G.lamps.w); }
// The ridge: a wooded crest ${RIDGE_DIST} m round the sheet's middle, rolling, its edge broken by crowns a
// few metres across, dark against the haze with mist at its foot. Drawn in front of the rings.
fn ridgeLine(dir: vec3f, o: vec2f, d: vec2f, rise: f32, over: vec3f) -> vec3f {
  if (G.lamps.w < 0.5) { return over; }
  let D = ${RIDGE_DIST.toFixed(1)};
  let b = dot(o, d);
  let t = -b + sqrt(max(b * b - dot(o, o) + D * D, 0.0));
  let p = o + d * t;
  let away = 1.0 - cityBearing(p / D);
  if (away <= 0.0) { return over; }
  let s = (atan2(p.y, p.x) + 3.14159265) * D;
  let y = G.camPos.y + rise * t;
  let px = t * G.camFwd.w;
  let k = s / 7.0;
  let q = fract(k) - 0.5;
  let crown = (2.0 + 3.0 * skyHash(vec2f(floor(k), 41.0))) * sqrt(max(1.0 - 4.0 * q * q, 0.0));
  let h = 42.0 + 10.0 * sin(s / 520.0) + 6.0 * sin(s / 190.0 + 1.3) + 3.0 * sin(s / 77.0 + 4.1) + crown;
  let cover = clamp((h - y) / max(px, 0.01) + 0.5, 0.0, 1.0) * away;
  if (cover <= 0.0) { return over; }
  let foot = exp(-max(rise * t, 0.0) / 22.0);
  let sil = mix(G.fogColor.rgb * 0.25, hazeColor(dir), 0.2 + 0.55 * foot);
  return mix(over, sil, cover);
}
`;

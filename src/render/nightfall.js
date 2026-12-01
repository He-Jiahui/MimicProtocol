// The nightfall track: every presentation value that follows the raid's night level, in one
// place (doc 17: dusk at 18:30 to deep night at 02:00 over the 30-minute raid).
//
// Render only. The sim keeps raid.nl linear, and monster health, spawns and loot read that;
// nothing here feeds back into them. The key light (the Lantern) never moves with the night:
// only its colour is on the track. District air (AIR in scene.js) tints fog and ambient on top.
//
// Keys sit at the doc 17 band edges (18:30, 20:30, 22:30, 00:30, 02:00). The middle keys are not
// on the straight line between dusk and deep night: the sky and the afterglow hold on through
// the Dusk band and fall through Nightfall, the air follows a little behind, and the windows,
// lamp haze and bloom come up early, as the shops switch on. Between two keys every channel is
// interpolated with the same eased position, so fog, sky, ambient, bloom and lamps cannot drift
// apart. The blend is written a(1 - t) + bt so that a key is reproduced exactly.
//
//   fog        fog colour, linear RGB           fogDensity  fog extinction per metre
//   ambient    hemisphere fill, linear RGB      lantern     key light colour
//   zenith     sky colour overhead without the panorama
//   grade      multiplier on the sky panorama   glow        dusk afterglow low in the west
//   stars      star brightness                  windows     share of lit windows (x0.7 to x1.3)
//   haze       lit rain haze round lamps        streaks     rain streaks under lamps
//   bloom      bloom strength                   exposure    exposure before tone mapping
//   rain       raindrops drawn (at rain 100 %)  wetness     how wet open ground is
//   mist       rain mist at street level, per metre, thinning above the shopfronts
export const NIGHT_KEYS = [
  // 18:30, dusk: the last light low in the west, lavender cloud, the shops not yet all lit.
  {
    at: 0,
    fog: [0.045, 0.032, 0.07], fogDensity: 0.0045, ambient: [0.15, 0.13, 0.22], lantern: [0.3, 0.24, 0.36],
    zenith: [0.05, 0.05, 0.13], grade: [0.34, 0.3, 0.42], glow: 0.55, stars: 0.3, windows: 0.7, haze: 0.7, streaks: 0.5,
    bloom: 0.34, exposure: 1.25, rain: 500, wetness: 0.75, mist: 0.003,
  },
  // 20:30, end of Dusk: the afterglow lingers; windows and lamp haze come up first.
  {
    at: 4 / 15,
    fog: [0.0398, 0.0309, 0.0664], fogDensity: 0.00486, ambient: [0.1356, 0.1246, 0.2128], lantern: [0.2712, 0.2454, 0.3564],
    zenith: [0.0434, 0.0437, 0.1135], grade: [0.2995, 0.2677, 0.378], glow: 0.4675, stars: 0.37, windows: 0.91, haze: 0.91, streaks: 0.675,
    bloom: 0.382, exposure: 1.25, rain: 740, wetness: 0.8167, mist: 0.0035,
  },
  // 22:30, end of Nightfall: blue hour has passed through; the sky and haze lean blue.
  {
    at: 8 / 15,
    fog: [0.025, 0.028, 0.06], fogDensity: 0.00574, ambient: [0.1004, 0.1114, 0.1952], lantern: [0.2008, 0.2586, 0.3476],
    zenith: [0.0236, 0.0248, 0.064], grade: [0.16, 0.165, 0.27], glow: 0.22, stars: 0.685, windows: 1.15, haze: 1.15, streaks: 0.875,
    bloom: 0.43, exposure: 1.25, rain: 980, wetness: 0.8833, mist: 0.0045,
  },
  // 00:30, end of Night: almost deep night; the glow is gone.
  {
    at: 12 / 15,
    fog: [0.0183, 0.0265, 0.0516], fogDensity: 0.00634, ambient: [0.0764, 0.1024, 0.1832], lantern: [0.1528, 0.2676, 0.3416],
    zenith: [0.0095, 0.0114, 0.0288], grade: [0.0916, 0.1022, 0.1624], glow: 0.044, stars: 0.93, windows: 1.27, haze: 1.27, streaks: 0.975,
    bloom: 0.454, exposure: 1.25, rain: 1220, wetness: 0.95, mist: 0.0055,
  },
  // 02:00, deep night: curfew.
  {
    at: 1,
    fog: [0.016, 0.026, 0.05], fogDensity: 0.0065, ambient: [0.07, 0.1, 0.18], lantern: [0.14, 0.27, 0.34],
    zenith: [0.006, 0.008, 0.02], grade: [0.07, 0.085, 0.14], glow: 0, stars: 1, windows: 1.3, haze: 1.3, streaks: 1,
    bloom: 0.46, exposure: 1.25, rain: 1400, wetness: 1, mist: 0.006,
  },
];
// Between keys: halfway between a straight blend and one that eases in and out of every key,
// so no channel stops dead at a key and none turns a visible corner either.
export const NIGHT_EASE = 0.5;

const CHANNELS = Object.keys(NIGHT_KEYS[0]).filter((k) => k !== 'at');

// The track at night level nl (0 to 1). out is reused when given.
export function nightfall(nl, out = {}, keys = NIGHT_KEYS, ease = NIGHT_EASE) {
  const x = nl < 0 ? 0 : nl > 1 ? 1 : nl;
  let i = 0;
  while (i < keys.length - 2 && x > keys[i + 1].at) i++;
  const a = keys[i], b = keys[i + 1];
  const u = (x - a.at) / (b.at - a.at);
  const t = u + (u * u * (3 - 2 * u) - u) * ease;
  for (const k of CHANNELS) {
    const va = a[k], vb = b[k];
    if (Array.isArray(va)) {
      const o = Array.isArray(out[k]) ? out[k] : (out[k] = [0, 0, 0]);
      for (let c = 0; c < va.length; c++) o[c] = va[c] * (1 - t) + vb[c] * t;
    } else out[k] = va * (1 - t) + vb * t;
  }
  return out;
}

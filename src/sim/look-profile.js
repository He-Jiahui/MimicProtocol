// Look profiles for scripted outdoor worlds (contract H2; t390u PR-F2; DESIGN 7.4 "Not the Annex's
// flag", "Night", "The far view" and "Weather", 7.12, 7.13). A district, the Command Hub and the
// Training Annex carry no look and draw exactly as before. A scripted outdoor world carries one in
// w.look. The renderer (render/look.js) and the ambient bed (ui/ambient-level.js) read it; the
// simulation never does, so monster health and spawns keep following raid.nl.
//
//   nl       the night level the renderer draws at, on the nightfall track (render/nightfall.js)
//   rain     the share of the track's rain drawn at that level: drops, splashes, lightning. The
//            ground stays as wet as the track has it at nl.
//   mistMul  multiplier on the track's street mist (the scene-wide mist, not a local bank)
//   ambient  the ambient bed: true follows look.nl, false is silent, a number is the level
//   skyline  'north': the painted city and its glow stand along the northern half of the horizon
//            and a dark wooded ridge across the rest. Anything else: the rings stand all round.

// The prologue's hill (7.4): deep night, about 0.9 on the track; light rain, about 40% of the
// deep-night amount, on wet ground; the street mist about twice its deep-night value; the ambient
// bed on; the city to the north only.
export const PROLOGUE_LOOK = Object.freeze({ nl: 0.9, rain: 0.4, mistMul: 2, ambient: true, skyline: 'north' });

export const prologueLook = () => ({ ...PROLOGUE_LOOK });

// The look profile a world carries, or null. A deployed district already keeps a per-block byte
// array under the same name, w.look (its parcel styles; sim/world.js, read by render/gpu.js), so
// only a plain profile object counts here.
export const lookProfile = (w) => (w?.look && typeof w.look === 'object' && !ArrayBuffer.isView(w.look) ? w.look : null);

// Context exposure: the eye (doc 11 section 6, acceptance 11-A-04). Render only.
//
// The nightfall track sets the exposure for an open street (N.exposure). On top of it the eye
// opens a little where the operator stands in less light (under an awning or the viaduct, on a
// tower storey) and closes a little where they stand in a pool of lamps, then holds there. It
// opens slowly and closes fast, as an eye does; it snaps to its target on a cut (deploying,
// a teleport, a storey jump) instead of drifting; and it is capped, so no context can make the
// frame blow out or sink. Over the tactical camera it barely moves and moves slowly, so
// crossing a lit plaza does not pump the frame.
//
// The bloom threshold follows the eye: where the eye is open a lamp spills a little sooner, as
// on a real sensor, and where it is closed later. The Lantern Pulse and lightning dazzle it
// briefly: a capped brightening and spill, then the eye closes on the flash and reopens. The
// steady setting turns the dazzle off. A dazzle never reaches past DAZZLE_CAP, and the Pulse's is
// smaller still, so a revealed Mimic's outline is never washed out (glare that hides a Mimic is
// a bug).
export const EYE = {
  // Multipliers on the track's exposure, by where the operator stands.
  target: { street: 1, cover: 1.12, storey: 1.18, hub: 1 },
  // A pool of lamps round the operator (lamp light summed at chest height over a wide falloff,
  // so walking from one lamp to the next does not pump) closes the eye by up to litClose; a
  // stretch no lamp reaches (an unlit street at dusk, a dark yard) opens it by up to darkOpen.
  litClose: 0.08, darkOpen: 0.06, litFrom: 1.5, litTo: 6,
  tauOpen: 1.6, tauClose: 0.45,       // seconds
  min: 0.85, max: 1.25,               // hard cap on the eye, dazzle included
  tactical: { damp: 0.3, slow: 3 },   // over the tactical camera: a third of the swing, three times slower
  threshold: 1.1,                     // the bloom threshold at an eye of 1 (scene-linear)
  thresholdMin: 0.95, thresholdMax: 1.3,
  dazzleCap: 0.1,                     // the most a flash adds to exposure (10 %)
  pulseDazzle: 0.06, lightningDazzle: 0.55,
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class Eye {
  constructor() { this.k = 1; this.dazzle = 0; this.started = false; }
  // Where the eye wants to settle. ctx: { context: 'street' | 'cover' | 'storey' | 'hub',
  // lit: lamp irradiance round the operator, tactical: bool }.
  target(ctx) {
    let k = EYE.target[ctx.context] ?? 1;
    const lit = ctx.lit || 0;
    k *= 1 + EYE.darkOpen * (1 - smooth(0, EYE.litFrom, lit)) - EYE.litClose * smooth(EYE.litFrom, EYE.litTo, lit);
    if (ctx.tactical) k = 1 + (k - 1) * EYE.tactical.damp;
    return clamp(k, EYE.min, EYE.max);
  }
  // Advance by dt seconds. ctx adds: cut (snap), steady, pulse (seconds since a Pulse, or
  // null), lightning (the storm flash, 0 to about 0.2). Returns this, with k (the eye),
  // flash (the dazzle's brightening, 0 to dazzleCap), exposure(base) and threshold().
  update(dt, ctx) {
    const want = this.target(ctx);
    // The flash the eye is looking at: the Pulse's short burst and the lightning.
    let flash = 0;
    if (!ctx.steady) {
      if (ctx.pulse != null && ctx.pulse >= 0 && ctx.pulse < 0.35) flash = Math.max(flash, EYE.pulseDazzle * (1 - ctx.pulse / 0.35));
      flash = Math.max(flash, (ctx.lightning || 0) * EYE.lightningDazzle);
    }
    this.dazzle = Math.min(flash, EYE.dazzleCap);
    if (ctx.cut || !this.started) { this.k = want; this.started = true; return this; }
    // The eye closes on a flash as it would on a brighter scene, then reopens slowly.
    const goal = want / (1 + this.dazzle * 2.5);
    const tau = (goal > this.k ? EYE.tauOpen : EYE.tauClose) * (ctx.tactical ? EYE.tactical.slow : 1);
    this.k += (goal - this.k) * (1 - Math.exp(-dt / tau));
    this.k = clamp(this.k, EYE.min, EYE.max);
    return this;
  }
  // The exposure to use, from the track's: the eye times the flash, inside the cap.
  exposure(base) { return base * clamp(this.k * (1 + this.dazzle), EYE.min, EYE.max); }
  // The bloom threshold (scene-linear) for this eye, and a little lower in a flash.
  threshold() { return clamp(EYE.threshold / (this.k * (1 + this.dazzle)), EYE.thresholdMin, EYE.thresholdMax); }
  // Bloom strength scale during a flash.
  bloom() { return 1 + this.dazzle * 2; }
}

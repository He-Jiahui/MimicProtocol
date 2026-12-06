import { AMBIENT_LOOPS } from './sound-assets.js';

// Scripted looks can set their own level. Level zero still leaves the recorded
// loop at its 20% floor; the Hub passes zero directly and selects a roof mix.
export function ambientLevel(world, nl) {
  const look = world?.look, a = look?.ambient;
  if (typeof a === 'number') return a;
  if (a === true) return 0.6 + 0.4 * (look.nl ?? nl);
  if (a === false) return 0;
  return world?.annex ? 0 : 0.6 + 0.4 * nl;
}

// Acoustic interiors: 1 keeps the Annex floor, 2 is the Hub or a tower storey.
// At zero cover the low-pass sits at Nyquist and the peaking EQ is flat.
export function rainMix(level, shelter, indoors, nyquist) {
  const base = AMBIENT_LOOPS.rain.gain;
  if (indoors === 1) return { gain: base * 0.2, cutoff: nyquist, canopyDb: 0 };
  if (indoors === 2) return { gain: base * (0.32 + 0.18 * level), cutoff: 720, canopyDb: 4 };
  const s = Math.max(0, Math.min(1, shelter));
  return {
    gain: base * (0.2 + 0.8 * level) * 10 ** (-6 * s / 20),
    cutoff: nyquist * (1800 / nyquist) ** s,
    canopyDb: 3 * s,
  };
}

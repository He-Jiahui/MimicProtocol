// Local task models. Keep these in sync with the domain's versioned persona cards.
// The bounds are design hypotheses; an E2 distance is not a participant response.
const models = [
  ['Mara', 'Longest recovery after a resolved incoming attack', 's', 2.8, null, s => s.longestRestS],
  ['Ivo', 'Shortest interval between incoming warnings', 's', 1.8, 2.4, s => s.shortestGapS],
  ['Tess', 'Danger events with concurrent sound and world telegraph', '%', 100, 100, s => 100 * s.pairedCues / s.dangerEvents],
  ['Ren', 'Additional incoming warnings with counterfire enabled', 'cues', 1, null, s => s.cueCount - s.controls.offCueCount],
];

export function projectPersonas(sheet) {
  if (!sheet?.scope || !sheet.trace?.cueTimesS?.length || !sheet.controls || !Number.isInteger(sheet.dangerEvents) || sheet.dangerEvents <= 0)
    throw new Error('Layer 2 needs a populated Layer 1 sheet and at least one observed danger event.');
  if (sheet.controls.onLiveTargets !== 1 || sheet.controls.offLiveTargets !== 1)
    throw new Error('Ren needs matched live targets in both trials.');
  return models.map(([name, task, unit, lower, upper, read]) => {
    const value = read(sheet);
    if (!Number.isFinite(value)) throw new Error(`Missing Layer 1 observation for ${name}`);
    const raw = value < lower ? value - lower : upper !== null && value > upper ? value - upper : 0;
    const deviation = Number(raw.toFixed(4));
    return { name, task, kind: 'hypothesis', grade: 'E2', unit, lower, upper, value, deviation, inBand: raw === 0 };
  });
}

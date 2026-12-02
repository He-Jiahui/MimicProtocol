// Local task models. The bounds are design hypotheses; E2 supports the arithmetic only.
import { verifiedSheetId } from './range-sheet.mjs';

const models = [
  ['Mara', 'Longest recovery after a resolved incoming attack', 'longestRestS', 's', 2.8, null,
    'Whether a first-time touch operator can notice and use the recovery.'],
  ['Ivo', 'Shortest interval between incoming warnings', 'shortestGapS', 's', 1.8, 2.4,
    'Whether a keyboard/mouse operator finds the follow-up useful.'],
  ['Tess', 'Danger events with concurrent sound and world telegraph', 'visualCuePct', '%', 100, 100,
    'Whether the floor ring is visible to a controller player with sound muted.'],
  ['Ren', 'Additional incoming warnings with counterfire enabled', 'additionalCues', 'cues', 1, null,
    'Whether a keyboard explorer discovers the setting or prefers either drill.'],
];

export function projectPersonas(sheet) {
  const sheetId = verifiedSheetId(sheet);
  if (!sheet.scope || !Array.isArray(sheet.trace?.cueTimesS) || !sheet.controls)
    throw new Error('Layer 2 needs a populated Layer 1 sheet.');
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const {cueCount, audibleCues, pairedCues, dangerEvents, trace, controls} = sheet;
  if (![cueCount, audibleCues, pairedCues, dangerEvents, controls.offCueCount].every(count) ||
      pairedCues > Math.min(cueCount,audibleCues) || dangerEvents !== cueCount + audibleCues - pairedCues)
    throw new Error('Tess needs a consistent union of observed sounds and rings with one-to-one pairing.');
  if (controls.onLiveTargets !== 1 || controls.offLiveTargets !== 1)
    throw new Error('Ren needs matched live targets in both trials.');
  const {cueTimesS, cueGapsS, postExpiryRestsS} = trace;
  const nGaps = Math.max(0, cueCount - 1);
  if (cueTimesS.length !== cueCount || !cueTimesS.every(Number.isFinite) || cueGapsS.length !== nGaps ||
      postExpiryRestsS.length !== nGaps || !postExpiryRestsS.every(v => v === null || Number.isFinite(v)) ||
      !cueGapsS.every((v,i) => Number.isFinite(v) && v === cueTimesS[i+1] - cueTimesS[i] && v > 0))
    throw new Error('The projection needs complete, chronological recovery and onset observations.');
  // Both frozen v1 sheets have zero sounds and rings OFF. Do not impute a pairing for a live trial.
  const offPairs = sheetId.startsWith('range-v1:') ? 0 : controls.offPairedCues;
  const offUnion = controls.offCueCount + controls.offAudibleCues - offPairs;
  if (![controls.offAudibleCues,offPairs].every(count) || offPairs > Math.min(controls.offCueCount,controls.offAudibleCues) ||
      (sheetId.startsWith('range-v2:') && controls.offDangerEvents !== offUnion))
    throw new Error('Ren needs comparable unions of interruptions in both drills.');
  const values = { longestRestS: nGaps && !postExpiryRestsS.includes(null) ? Math.max(...postExpiryRestsS) : null,
    shortestGapS: nGaps ? Math.min(...cueGapsS) : null,
    visualCuePct: dangerEvents ? 100 * pairedCues / dangerEvents : null, additionalCues: dangerEvents - offUnion };
  for (const key of ['longestRestS','shortestGapS','visualCuePct'])
    if (values[key] !== sheet[key]) throw new Error(`Layer 1 summary disagrees with observations: ${key}`);
  return models.map(([name, task, metric, unit, lower, upper, unobserved]) => {
    const value = values[metric];
    const raw = value === null ? null : value < lower ? value - lower : upper !== null && value > upper ? value - upper : 0;
    const deviation = raw === null ? null : Number(raw.toFixed(4));
    return { name, task, kind: 'hypothesis', grade: value === null ? 'E0' : 'E2', sheetId, profile: 'range-v1', metric,
      unit, lower, upper, value, deviation, deviationUnit: unit === '%' ? 'percentage points' : unit,
      inBand: raw === null ? null : raw === 0, unobserved,
      ...(value === null ? {status: 'PENDING', reason: metric === 'visualCuePct' ? 'No danger event in the sampled window.' :
        'No complete measured interval for this task.'} : {}) };
  });
}

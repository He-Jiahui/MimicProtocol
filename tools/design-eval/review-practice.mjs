import { observeRange } from './review-oracle.mjs';

export const REQUIRED_FINDINGS = Object.freeze(['R-RHYTHM', 'R-RATE', 'R-SIGNALS', 'R-REST', 'R-IMPORTANCE', 'R-CHOICE', 'R-MODELS', 'R-HUMAN']);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
// The third argument is only for replay of a retained observation (e.g. the launch tip).
// Without it, Review starts its own live raid. It never imports the cadence algorithm or
// the generator's metric/persona functions and does not trust their PASS flags.
export function evaluatePractice(sheet, personas, oracle = observeRange()) {
  const {low, high, off} = oracle, {trace, controls} = sheet;
  const gaps = low.cues.slice(1).map((cue, i) => cue - low.cues[i]);
  const rests = low.cues.slice(1).map((cue, i) => cue - low.impacts[i]?.at);
  // The oracle stops at 18 s. Independently derive the full 28 s pairs from the
  // recorded edges, including the tail that has no second observer.
  const sheetGaps = trace.cueTimesS.slice(1).map((t, i) => t - trace.cueTimesS[i]);
  const sheetRests = trace.cueTimesS.slice(1).map((t, i) => t - trace.expiryTimesS[i]);
  const results = [];
  function check(id, ok, observation, refs, kind = 'measurement') {
    results.push({id, severity: ok ? 'advisory' : 'blocking', status: ok ? 'PASS' : 'BLOCKED',
      grade: 'E2', claim: kind === 'simulation' ? 'hypothesis' : 'metric', observation,
      evidence: refs.map(ref => ({kind, ref}))});
  }
  // Check every complete pair: two isolated extremes can make a global spread look healthy.
  const alternating = (xs, a, b) => xs.length > 1 && xs.every((v, i) => v === (i % 2 ? b : a));
  check('R-RHYTHM', alternating(gaps, 2, 4) && alternating(rests, 1, 3) &&
    same(sheetGaps, trace.cueGapsS) && same(sheetRests, trace.postExpiryRestsS) &&
    alternating(sheetGaps, 2, 4) && alternating(sheetRests, 1, 3) && sheet.gapSpreadS === 2 && sheet.shortestGapS === 2 && sheet.shortestRestS === 1 && sheet.longestRestS === 3,
    `Three-target cue gaps ${gaps.join('/')} s, post-impact rests ${rests.join('/')} s; require alternating 2/4 and 1/3 at normal warning.`, ['oracle.low.cues+impacts', 'sheet.trace']);
  check('R-RATE', low.cues[0] === 2 && low.cues.length === 6 &&
    same(trace.cueTimesS.slice(0, 6), low.cues) && trace.cueTimesS.length === 9 && trace.expiryTimesS.length === 9 && trace.expiryTimesS.every((t,i) => t - trace.cueTimesS[i] === 1) && sheet.firstCueS === 2 && sheet.meanGapS === 3 && sheet.cueCount === 9 && sheet.expiryCount === 9,
    `First cue ${low.cues[0]} s; 18 s observed ${low.cues.length} cues; main sheet ${sheet.cueCount} cues, ${sheet.expiryCount} expiries in [0,28) s and mean gap ${sheet.meanGapS} s.`, ['oracle.low.cues', 'sheet.trace.cueTimesS+expiryTimesS']);
  check('R-SIGNALS', low.badCues === 0 && low.peakRings === 1 && low.impacts.length === 6 &&
    low.impacts.every((impact, i) => impact.at - low.cues[i] === 1) && sheet.maxConcurrent === 1 && sheet.audibleCues === 9 && sheet.visualCuePct === 100 && sheet.pairedCues === 9 && sheet.dangerEvents === 9 &&
    same(controls.warningDurationsS, [[1], [1.35], [1.8]]) && same(controls.warningMaxConcurrent, [1,1,1]),
    `Paired warning events ${sheet.pairedCues}/${sheet.dangerEvents}; misplaced/redundant rings ${low.badCues}; ${low.impacts.length} actual impacts. Telegraph lifetimes: ${controls.warningDurationsS.join('/')} s.`, ['oracle.low', 'sheet.controls.warningDurationsS+warningMaxConcurrent', 'sheet.pairedCues+dangerEvents']);
  check('R-REST', [low, high, off].every(run => run.signalsAfterDrain === 0) && low.hits.length === 6 && high.hits.length === 1,
    `After counterfire disabled and 1.5 s grace, sampled residual alert/impact/ring/hold frames: ${[low,high,off].map(run=>run.signalsAfterDrain).join('/')}; low/high hit counts ${low.hits.length}/${high.hits.length}. No pixel/audio-tail measurement.`, ['oracle.low+high+off.signalsAfterDrain', 'oracle.low+high.hits']);
  const light = low.hits[0], heavy = high.hits[0];
  check('R-IMPORTANCE', light?.damage === 8 && heavy?.damage === 40 && sheet.targetDamage === 8 && sheet.strongDamage === 40 && !light.heavy && heavy.heavy && light.hold === 0 && heavy.hold === 0.05,
    `Strength 1/5 hit ${light?.damage}/${heavy?.damage} HP; actual HitStop requests ${light?.hold}/${heavy?.hold} s. Equal blast radius warning need not amplify; landed consequence distinguishes the heavy hit.`, ['oracle.low.hits[0]', 'oracle.high.hits[0]']);
  const restored = controls.restoredSightCueTimesS;
  const noCatchup = controls.blockedUntilS === 7 && restored.length >= 2 && restored[0] >= 7 && restored[0] <= 9 && restored.slice(1).every((t,i) => t - restored[i] >= 2);
  check('R-CHOICE', noCatchup && sheet.effectiveChoices === 1 && !off.cues.length && !off.impacts.length && !off.hits.length && controls.offCueCount === 0 && controls.offAudibleCues === 0 && controls.offLiveTargets === 1 && controls.onLiveTargets === 1 && low.hits.length > 0,
    `Passive three-target control cues/impacts/hits: ${off.cues.length}/${off.impacts.length}/${off.hits.length}; active hits: ${low.hits.length}. Matched one-target runs retain ${controls.offLiveTargets}/${controls.onLiveTargets} live targets; sight blocked until 7 s, restored cues ${restored.join('/')} s (no backlog).`, ['oracle.off+low.hits', 'sheet.controls']);
  const expected = [ ['Mara', Math.max(...rests), 2.8, null], ['Ivo', Math.min(...gaps), 1.8, 2.4], ['Tess', 100 * sheet.pairedCues / sheet.dangerEvents, 100, 100], ['Ren', trace.cueTimesS.length - controls.offCueCount, 1, null] ];
  const valid = expected.every(([name, value, lo, hi]) => {
    const row = personas.find(p => p.name === name);
    const d = Number((value < lo ? value - lo : hi !== null && value > hi ? value - hi : 0).toFixed(4));
    return row && row.grade === 'E2' && row.kind === 'hypothesis' && row.value === value && row.lower === lo && row.upper === hi && row.deviation === d && row.inBand === (d === 0);
  });
  check('R-MODELS', personas.length === 4 && valid && personas.every(p => p.inBand),
    `Signed deviations: ${personas.map(p => `${p.name} ${p.deviation} ${p.unit}`).join('; ')}. Hypotheses only. Require all four in band and distances to agree with observations.`, ['personas[*]', 'oracle.low.cues+impacts', 'sheet.trace+controls+pairedCues+dangerEvents'], 'simulation');
  results.push({id:'R-HUMAN', severity:'advisory', status:'WAIVED', claim:'human', grade:'E0', observation:'Device readability, actual dodging and enjoyment have no recorded human observation in this review.', evidence:[{kind:'gap',ref:'Review session ledger: 0 human sessions'}], waiver:{ reason:'John t445u permits simulation-only package review; no participant session was available.', impact:'No evidence of real-player comfort or skill transfer; mechanical acceptance only.', reopen:'Owner: next human playtest lead. Record named touch, controller/muted and keyboard trials before making a player-facing effectiveness claim.' }});
  return results;
}

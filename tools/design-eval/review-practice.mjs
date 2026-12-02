import { verifiedSheetId } from './range-sheet.mjs';

export const REQUIRED_FINDINGS = Object.freeze(['R-RHYTHM','R-RATE','R-SIGNALS','R-REST','R-IMPORTANCE','R-CHOICE','R-DODGE','R-MODELS','R-HUMAN','T-GROWTH','T-EXPLORATION']);
export const EXEMPTIONS = Object.freeze({'R-HUMAN': {claim: 'human', scope: 'Local X-REV-EVAL-1 implementation handoff only', authority: 'John t445u as retained in t457u'}});
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const gaps = times => times.slice(1).map((t,i) => t - times[i]);
const alternating = (xs,a,b) => xs.length > 1 && xs.every((v,i) => v === (i % 2 ? b : a));
const evidenceAt = (kind, refs) => refs.map(ref => ({kind, ref}));

// Raw observations only. This pass does not call the scheduler, sampler or projection.
export function evaluatePractice({sheet, personas, oracle, transfers, humanSessions}) {
  const id = verifiedSheetId(sheet);
  const {trace, controls} = sheet, {cueTimesS: cues, expiryTimesS: expires} = trace;
  const {low, high, off, sidestep} = oracle;
  const primaryGaps = gaps(cues), primaryRests = cues.slice(1).map((t,i) => t - expires[i]);
  const oracleGaps = gaps(low.cues), rests = low.cues.slice(1).map((t,i) => t - low.impacts[i]?.at);
  const results = [];
  function check(id, ok, observation, refs, kind = 'measurement') {
    results.push({id, severity: ok ? 'advisory' : 'blocking', status: ok ? 'PASS' : 'FAIL', grade:'E2',
      claim: kind === 'simulation' ? 'hypothesis' : 'metric', observation, evidence: evidenceAt(kind, refs)});
  }
  function missing(id, observation, ref) {
    results.push({id, severity:'blocking', status:'PENDING', grade:'E0', claim:'metric', observation, evidence:evidenceAt('gap',[ref])});
  }
  check('R-RHYTHM', alternating(oracleGaps,2,4) && alternating(rests,1,3) && alternating(primaryGaps,2,4) && alternating(primaryRests,1,3) &&
    same(trace.cueGapsS,primaryGaps) && same(trace.postExpiryRestsS,primaryRests) && sheet.gapSpreadS === 2 && sheet.shortestGapS === 2 && sheet.shortestRestS === 1 && sheet.longestRestS === 3,
    `One-target gaps ${primaryGaps} s, post-expiry rests ${primaryRests} s; three-target gaps ${oracleGaps} s and post-blast rests ${rests} s. Require 2/4 and 1/3 throughout.`, ['/sheet/trace','/oracle/low/cues','/oracle/low/impacts']);
  const mean = primaryGaps.reduce((a,b) => a+b,0) / primaryGaps.length;
  check('R-RATE', oracle.tickSeconds === 1/32 && low.cues[0] === 2 && low.cues.length === 6 && same(cues.slice(0,6),low.cues) &&
    cues.length === 9 && expires.length === 9 && expires.every((t,i) => t-cues[i] === 1 && t < 28) &&
    mean === 3 && sheet.firstCueS === cues[0] && sheet.meanGapS === mean && sheet.cueCount === cues.length && sheet.expiryCount === expires.length,
    `First cue ${cues[0]} s, ${low.cues.length} cues in independent 18 s window, ${cues.length}/${expires.length} onsets/expiries before 28 s; mean ${mean} s.`, ['/oracle/tickSeconds','/oracle/low/cues','/sheet/trace']);
  if (trace.signalFrames && trace.rings && controls.warningRings) {
    const settings = [1,1.35,1.8];
    const measuredWidths = controls.warningRings.map(rings => rings.map(r => r.expiryS - r.onsetS));
    const matchLifetimes = controls.warningRings.length === settings.length && controls.warningRings.every((rings,k) =>
      rings.length === 9 && new Set(rings.map(r=>r.id)).size === 9 && rings.every((r,i) =>
        r.onsetS === cues[i] && measuredWidths[k][i] === Math.ceil(settings[k]*32)/32 &&
        (i === 8 || r.expiryS < rings[i+1].onsetS)));

    const pairs = trace.signalFrames.every((f,i) => f.at === cues[i] && f.sounds.length === 1 && same(f.sounds[0],f.source) && f.ringStarts.length === 1 &&
      same([f.ringStarts[0].x,f.ringStarts[0].z],f.target) && f.ringStarts[0].id === trace.rings[i]?.id && trace.rings[i]?.onsetS === cues[i] && trace.rings[i]?.expiryS === expires[i]);
    check('R-SIGNALS', matchLifetimes && pairs && trace.signalFrames.length === 9 && trace.rings.length === 9 && new Set(trace.rings.map(r=>r.id)).size === 9 &&
      [low,high,off].every(r=>r.badCues === 0) && low.peakRings === 1 && high.peakRings === 1 && off.peakRings === 0 && low.impacts.length === 6 && low.impacts.every((e,i)=>e.at-low.cues[i] === 1) &&
      sheet.maxConcurrent === 1 && sheet.audibleCues === 9 && sheet.visualCuePct === 100 && sheet.pairedCues === 9 && sheet.dangerEvents === 9 && same(controls.warningDurationsS,[[1],[1.35],[1.8]]) && same(controls.warningMaxConcurrent,[1,1,1]),
      `${sheet.pairedCues}/${sheet.dangerEvents} paired; check sound at emitter and new ring at target on every frame. Configured ${settings.join('/')} s; observed onset-to-expiry widths ${measuredWidths.map(xs=>[...new Set(xs)]).join('/')} s; peak rings ${controls.warningMaxConcurrent}.`, ['/sheet/trace','/sheet/controls','/oracle/low','/oracle/high','/oracle/off']);
  } else missing('R-SIGNALS','No per-event positions, identities and expiry traces across all settings.','/sheet/trace');
  const activeRuns = [low,high,off];
  const tail = oracle.visualTail;
  if (tail && activeRuns.every(r => Number.isInteger(r.drainFrames))) {
    check('R-REST', activeRuns.every(r => r.drainFrames === 16 && r.signalsAfterDrain === 0) && low.hits.length === 6 && high.hits.length === 1 &&
      tail.impactS === low.impacts[0]?.at && same(tail.initial,[1,1]) && tail.throughS === 10.5 &&
      Number.isFinite(tail.lastBlastS) && tail.lastBlastS >= 0 && tail.lastBlastS < 2.7+1/32 &&
      Number.isFinite(tail.lastMarkS) && tail.lastMarkS >= 0 && tail.lastMarkS < 10+1/32 && same(tail.final,[0,0]),
      `Residual ring, sound event, impact or hold frames: ${activeRuns.map(r=>r.signalsAfterDrain)} of ${activeRuns.map(r=>r.drainFrames)} after 1.5 s. First blast: last live field effect/mark ${tail.lastBlastS}/${tail.lastMarkS} s after impact; final counts ${tail.final} at 10.5 s. Headless consumer, not screen pixels.`, ['/oracle/low','/oracle/high','/oracle/off','/oracle/visualTail']);
  } else missing('R-REST','No complete sample counts and visual-consumer drain receipt.','/oracle');
  const light = low.hits[0], heavy = high.hits[0];
  check('R-IMPORTANCE', low.hits.length === 6 && low.hits.every((h,i)=>h.damage === 8 && h.heavy === false && h.hold === 0 && h.at === low.impacts[i]?.at) &&
    heavy?.damage === 40 && heavy.heavy === true && heavy.hold === 0.05 && heavy.at === high.impacts[0]?.at && high.impacts.length === 1 && sheet.targetDamage === 8 && sheet.strongDamage === 40,
    `Strength 1/5: first hit ${light?.damage}/${heavy?.damage} HP; hold ${light?.hold}/${heavy?.hold} s. Ordinary hits must remain ordinary on later impacts.`, ['/oracle/low','/oracle/high','/sheet/targetDamage','/sheet/strongDamage']);
  const restored = controls.restoredSightCueTimesS;
  check('R-CHOICE', controls.blockedUntilS === 7 && same(restored,[8,10]) && sheet.effectiveChoices === 1 && !off.cues.length && !off.impacts.length && !off.hits.length &&
    controls.offCueCount === 0 && controls.offAudibleCues === 0 && controls.offLiveTargets === 1 && controls.onLiveTargets === 1 && low.hits.length > 0,
    `Off/on viable targets ${controls.offLiveTargets}/${controls.onLiveTargets}; off cues/impacts/hits ${off.cues.length}/${off.impacts.length}/${off.hits.length}. Sight restored at 7 s: ${restored} s in [0,14).`, ['/sheet/controls','/oracle/off','/oracle/low/hits']);
  if (sidestep) check('R-DODGE', same(sidestep.cues,[2]) && sidestep.badCues === 0 && same(sidestep.impacts.map(e=>e.at),[3]) && !sidestep.hits.length && low.hits[0]?.at === 3,
    `First blast at ${sidestep.impacts[0]?.at} s; moving hits ${sidestep.hits.length}, stationary first hit at ${light?.at} s. Scripted movement, no participant.`, ['/oracle/sidestep','/oracle/low/hits']);
  else missing('R-DODGE','Missing sidestep trial.','/oracle');
  // Rerun the union from the per-step observations, independently of the declared totals.
  function eventUnion(frames) {
    let paired = 0, total = 0;
    for (const f of frames) {
      const sounds = f.sounds.filter(x => same(x,f.source)).length;
      const rings = f.ringStarts.filter(r => same([r.x,r.z],f.target)).length;
      paired += Math.min(sounds,rings); total += f.sounds.length + f.ringStarts.length;
    }
    return {paired, count:total-paired};
  }
  const on = trace.signalFrames ? eventUnion(trace.signalFrames) : {paired:sheet.pairedCues,count:sheet.dangerEvents};
  const offCount = controls.offSignalFrames ? eventUnion(controls.offSignalFrames).count : controls.offCueCount;
  const expected = [['Mara',Math.max(...rests),2.8,null,'s','longestRestS'],['Ivo',Math.min(...oracleGaps),1.8,2.4,'s','shortestGapS'],
    ['Tess',100*on.paired/on.count,100,100,'%','visualCuePct'],['Ren',on.count-offCount,1,null,'cues','additionalCues']];
  const valid = expected.every(([name,value,lo,hi,unit,metric]) => {
    const p = personas.find(r=>r.name === name);
    const deviation = Number((value < lo ? value-lo : hi !== null && value > hi ? value-hi : 0).toFixed(4));
    return p && p.sheetId === id && p.profile === 'range-v1' && p.metric === metric && p.unit === unit && p.deviationUnit === (unit === '%' ? 'percentage points' : unit) &&
      p.grade === 'E2' && p.kind === 'hypothesis' && p.value === value && p.lower === lo && p.upper === hi && p.deviation === deviation && p.inBand === (deviation === 0);
  });
  check('R-MODELS', personas.length === 4 && valid && personas.every(p=>p.inBand), `Hypotheses: ${personas.map(p=>`${p.name} ${p.value} ${p.unit} (deviation ${p.deviation} ${p.deviationUnit})`).join('; ')}.`, ['/personas'],'simulation');
  results.at(-1).evidence.push(...evidenceAt('measurement',['/oracle/low','/sheet/trace','/sheet/controls','/sheet/pairedCues','/sheet/dangerEvents']));
  if (!Array.isArray(humanSessions) || humanSessions.length) throw new Error('The local E0 waiver requires an explicitly empty participant ledger. Review actual sessions separately.');
  const {scope,authority} = EXEMPTIONS['R-HUMAN'];
  results.push({id:'R-HUMAN',severity:'advisory',status:'WAIVED',claim:'human',grade:'E0',observation:'No participant or device trial for readability, comfort, dodging or learning.', evidence:evidenceAt('gap',['/humanSessions']), waiver:{scope,authority,owner:'Next human playtest lead',reason:'The brief permits a simulation-only local review.',impact:'No player-effectiveness claim or release exemption.',reopen:'Before claiming effectiveness, record build, input, prompts and observed actions with first-time touch, muted controller and keyboard participants.'}});
  const {growth:g, exploration:x} = transfers;
  check('T-GROWTH', same(g.edgeDamage,[0,46]) && same(g.axisDamage,[46,46]),
    `Broad Aperture vs legal prerequisite alone: edge damage ${g.edgeDamage}, on-axis ${g.axisDamage} HP. One sampled node.`, ['/transfers/growth']);
  check('T-EXPLORATION', x.locked === true && x.seconds[1] > x.seconds[0] && x.noise[1] > x.noise[0] && x.awareDuring > x.awareBefore && x.inProgress && x.opened && !!x.prizeBeforeReopen && x.prizeBeforeReopen === x.prizeAfterReopen && x.searchCount === 1,
    `Transit case unlocked/locked ${x.seconds} s, noise ${x.noise}; 23-unit listener awareness ${x.awareBefore}→${x.awareDuring} before opening. Search count after reopen ${x.searchCount}. One detour.`, ['/transfers/exploration']);
  return results;
}

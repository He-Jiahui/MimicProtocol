// Count simulation events at a fixed clock. This measures the drill, not a renderer,
// audio device, input latency, player perception, or a human dodging the blast.
import { generateWorld } from '../../src/sim/world.js';
import { stepRaid } from '../../src/sim/raid.js';
import { PracticeSession, RANGE_DEFAULTS } from '../../src/sim/practice.js';

const HZ = 32, LIMIT = 28;

function observe(yard, { counter = true, warning = 1, strength = 1, limit = LIMIT, hideUntil = 0 } = {}) {
  // Only the sight-loss control substitutes a blocked sightline; once lifted,
  // distance and visibility use the same annex and starting position as the main run.
  const world = Object.create(yard);
  const session = new PracticeSession();
  const raid = session.build(world, { ...RANGE_DEFAULTS, count: 1, counter, strength }, warning);
  if (hideUntil) world.hasLos = (...args) => raid.time >= hideUntil && yard.hasLos(...args);
  const onsets = [], expiries = [], durations = [], hits = [];
  let previous = new Set(), audible = 0, paired = 0, maxConcurrent = 0;
  for (let frame = 1; frame < limit * HZ; frame++) {
    raid.events.length = 0;
    stepRaid(raid, 1 / HZ);
    const active = raid.areas.filter(a => a.kind === 'tele' && a.owner === 'enemy');
    const ids = new Set(active.map(a => a.id));
    const starts = active.filter(a => !previous.has(a.id));
    const warnings = raid.events.filter(e => e.t === 'sfx' && e.name === 'warn').length;
    audible += warnings;
    paired += Math.min(warnings, starts.length);
    maxConcurrent = Math.max(maxConcurrent, ids.size);
    for (const area of starts) { onsets.push(raid.time); durations.push(area.life); }
    for (const id of previous) if (!ids.has(id)) expiries.push(raid.time);
    for (const event of raid.events) if (event.t === 'hurt') hits.push(event.amount);
    previous = ids;
  }
  return { onsets, expiries, durations, hits, audible, paired, maxConcurrent,
    liveTargets: session.targets.filter(e => !e.dead).length };
}

// Source for the Layer 1 sheet. The half-open window ends before cue ten in the
// paired drill, but after cue nine resolves even at the longest warning setting.
export function measurePractice() {
  const yard = generateWorld(7, { annex: true });
  const t = observe(yard), off = observe(yard, { counter: false });
  const gaps = t.onsets.slice(1).map((time, i) => time - t.onsets[i]);
  const rests = t.onsets.slice(1, 1 + t.expiries.length).map((time, i) => time - t.expiries[i]);
  const firstHit = strength => observe(yard, { strength, limit: 3.5 }).hits[0] ?? null;
  const occluded = observe(yard, { hideUntil: 7, limit: 14 });
  const longest = observe(yard, { warning: 1.8 }), longer = observe(yard, { warning: 1.35 });
  const min = xs => xs.length ? Math.min(...xs) : null;
  const max = xs => xs.length ? Math.max(...xs) : null;
  // Use the union of the sound and area onset events. A missing sound OR ring
  // must not improve channel coverage by shrinking the denominator.
  const dangerEvents = t.onsets.length + t.audible - t.paired;
  return {
    scope: 'Stationary dummy; one target at annex 7, rifleman at the practice chest, no input, 32 Hz, [0,28)s.',
    firstCueS: t.onsets[0] ?? null, cueCount: t.onsets.length, expiryCount: t.expiries.length,
    gapSpreadS: gaps.length ? max(gaps) - min(gaps) : null, shortestGapS: min(gaps),
    meanGapS: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null,
    longestRestS: max(rests), shortestRestS: min(rests), maxConcurrent: t.maxConcurrent,
    pairedCues: t.paired, audibleCues: t.audible, dangerEvents,
    visualCuePct: dangerEvents ? 100 * t.paired / dangerEvents : 0,
    effectiveChoices: Number(t.onsets.length > 0 && !off.onsets.length && !off.audible && t.liveTargets === 1 && off.liveTargets === 1),
    targetDamage: firstHit(1), strongDamage: firstHit(5),
    trace: { cueTimesS: t.onsets, expiryTimesS: t.expiries, cueGapsS: gaps, postExpiryRestsS: rests },
    controls: { offCueCount: off.onsets.length, offAudibleCues: off.audible, offLiveTargets: off.liveTargets, onLiveTargets: t.liveTargets,
      blockedUntilS: 7, restoredSightCueTimesS: occluded.onsets,
      warningDurationsS: [t, longer, longest].map(o => [...new Set(o.durations)]),
      warningMaxConcurrent: [t, longer, longest].map(o => o.maxConcurrent) },
  };
}

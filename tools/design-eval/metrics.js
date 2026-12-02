// Count simulation events at a fixed clock. This measures the drill, not a renderer,
// audio device, input latency, player perception, or a human dodging the blast.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { sealRangeSheet } from './range-sheet.mjs';
import { generateWorld } from '../../src/sim/world.js';
import { stepRaid } from '../../src/sim/raid.js';
import { PracticeSession, RANGE_DEFAULTS } from '../../src/sim/practice.js';

const HZ = 32, LIMIT = 28;

// Identify the actual source bytes even in a dirty checkout. A subsequent report-only
// commit does not make a deterministic receipt describe a different simulation.
function sourceDigest() {
  const root = new URL('../../', import.meta.url);
  const hash = createHash('sha256');
  function add(path) {
    const bytes = readFileSync(new URL(path, root));
    hash.update(`${path}\0${bytes.length}\0`).update(bytes);
  }
  function walk(dir) {
    for (const entry of readdirSync(new URL(dir, root), { withFileTypes: true }).sort((a,b) => a.name < b.name ? -1 : 1)) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile() && entry.name.endsWith('.js')) add(path);
    }
  }
  walk('src');
  for (const path of ['package-lock.json', 'tools/design-eval/metrics.js', 'tools/design-eval/range-sheet.mjs']) add(path);
  return hash.digest('hex');
}

function observe(yard, { counter = true, warning = 1, strength = 1, limit = LIMIT, hideUntil = 0 } = {}) {
  // Only the sight-loss control substitutes a blocked sightline; once lifted,
  // distance and visibility use the same annex and starting position as the main run.
  const world = Object.create(yard);
  const session = new PracticeSession();
  const raid = session.build(world, { ...RANGE_DEFAULTS, count: 1, counter, strength }, warning);
  if (hideUntil) world.hasLos = (...args) => raid.time >= hideUntil && yard.hasLos(...args);
  const rings = new Map(), expiries = [], durations = [], hits = [], signalFrames = [];
  let previous = new Set(), audible = 0, paired = 0, maxConcurrent = 0;
  for (let frame = 1; frame < limit * HZ; frame++) {
    raid.events.length = 0;
    stepRaid(raid, 1 / HZ);
    const active = raid.areas.filter(a => a.kind === 'tele' && a.owner === 'enemy');
    const ids = new Set(active.map(a => a.id));
    const starts = active.filter(a => !previous.has(a.id));
    const sounds = raid.events.filter(e => e.t === 'sfx' && e.name === 'warn').map(e => [e.x, e.z]);
    if (sounds.length || starts.length) {
      const emitter = session.targets[0], player = raid.player;
      signalFrames.push({ at: raid.time, source: [emitter.x, emitter.z], target: [player.x, player.z],
        sounds, ringStarts: starts.map(({id,x,z}) => ({id,x,z})) });
      audible += sounds.length;
      paired += Math.min(sounds.filter(([x,z]) => x === emitter.x && z === emitter.z).length,
        starts.filter(a => a.x === player.x && a.z === player.z).length);
    }
    maxConcurrent = Math.max(maxConcurrent, ids.size);
    for (const a of starts) { rings.set(a.id, {id: a.id, onsetS: raid.time, expiryS: null}); durations.push(a.life); }
    for (const id of previous) if (!ids.has(id)) { rings.get(id).expiryS = raid.time; expiries.push(raid.time); }
    for (const event of raid.events) if (event.t === 'hurt') hits.push(event.amount);
    previous = ids;
  }
  return { rings: [...rings.values()], onsets: [...rings.values()].map(r => r.onsetS), expiries, durations, hits, audible, paired, maxConcurrent, signalFrames,
    liveTargets: session.targets.filter(e => !e.dead).length };
}

// Source for the Layer 1 sheet. The half-open window ends before cue ten in the
// paired drill, but after cue nine resolves even at the longest warning setting.
export function measurePractice() {
  const yard = generateWorld(7, { annex: true });
  const t = observe(yard), off = observe(yard, { counter: false });
  const gaps = t.onsets.slice(1).map((time, i) => time - t.onsets[i]);
  const rests = t.rings.slice(1).map((r, i) => t.rings[i].expiryS === null ? null : r.onsetS - t.rings[i].expiryS);
  const firstHit = strength => observe(yard, { strength, limit: 3.5 }).hits[0] ?? null;
  const occluded = observe(yard, { hideUntil: 7, limit: 14 });
  const longest = observe(yard, { warning: 1.8 }), longer = observe(yard, { warning: 1.35 });
  const min = xs => xs.length ? Math.min(...xs) : null;
  const max = xs => xs.length ? Math.max(...xs) : null;
  // Use the union of the sound and area onset events. A missing sound OR ring
  // must not improve channel coverage by shrinking the denominator.
  const dangerEvents = t.onsets.length + t.audible - t.paired;
  return sealRangeSheet({
    sourceDigest: sourceDigest(),
    scope: 'Stationary dummy; one target at annex 7, rifleman at the practice chest, no input, 32 Hz, [0,28)s.',
    firstCueS: t.onsets[0] ?? null, cueCount: t.onsets.length, expiryCount: t.expiries.length,
    gapSpreadS: gaps.length ? max(gaps) - min(gaps) : null, shortestGapS: min(gaps),
    meanGapS: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null,
    longestRestS: rests.includes(null) ? null : max(rests), shortestRestS: rests.includes(null) ? null : min(rests), maxConcurrent: t.maxConcurrent,
    pairedCues: t.paired, audibleCues: t.audible, dangerEvents,
    visualCuePct: dangerEvents ? 100 * t.paired / dangerEvents : null,
    effectiveChoices: Number(t.onsets.length > 0 && !off.onsets.length && !off.audible && t.liveTargets === 1 && off.liveTargets === 1),
    targetDamage: firstHit(1), strongDamage: firstHit(5),
    trace: { cueTimesS: t.onsets, expiryTimesS: t.expiries, cueGapsS: gaps, postExpiryRestsS: rests, rings: t.rings, signalFrames: t.signalFrames },
    controls: { offSignalFrames: off.signalFrames, offPairedCues: off.paired, offDangerEvents: off.onsets.length + off.audible - off.paired,
      offCueCount: off.onsets.length, offAudibleCues: off.audible, offLiveTargets: off.liveTargets, onLiveTargets: t.liveTargets,
      blockedUntilS: 7, restoredSightCueTimesS: occluded.onsets,
      warningRings: [t, longer, longest].map(o => o.rings),
      warningDurationsS: [t, longer, longest].map(o => [...new Set(o.durations)]),
      warningMaxConcurrent: [t, longer, longest].map(o => o.maxConcurrent) },
  });
}

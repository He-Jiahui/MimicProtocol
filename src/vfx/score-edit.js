// Editor commands take phase-local positions in whole frames. The saved offsets
// are marker-relative: Dissipation starts after Impact, not on the impact marker.
import { PHASES, startOf, validate } from './score.js';

const lane = (family, kind, ...allows) => Object.freeze({family, kind, allows: Object.freeze(allows)});
const marker = lane('Contact', 'Instant');
const curves = lane('Curves', 'Duration', 'keys', 'easing', 'trim', 'move', 'add', 'copy', 'remove');
const families = new Map(Object.entries({
  hit: marker, voice: marker, glint: lane('Contact', 'Instant', 'gain'),
  shake: lane('Camera', 'Duration, locked', 'peak'),
  body: lane('Body packets', 'Duration', 'move', 'trim', 'add', 'copy', 'repeat', 'remove', 'release shape', 'edges'),
  trail: lane('Emission', 'Duration with births', 'window', 'life', 'speed', 'axis', 'births'),
  dust: lane('Emission', 'Duration with births', 'window', 'life', 'wobble', 'drift', 'births'),
  movement: curves, animation: curves, orbit: curves, decal: curves, rumble: curves, tailTone: curves,
}));
export const family = channel => families.get(channel);

function need(ok, message) { if (!ok) throw new Error(message); }
function edit(score, change) {
  try {
    const draft = structuredClone(score);
    change(draft);
    return {score: validate(draft)};
  } catch (err) { return {error: err.message}; }
}
function item(items, i, name) {
  need(Number.isInteger(i) && i >= 0 && i < items.length, `unknown ${name} index`);
  return items[i];
}
const track = (score, i) => item(score.tracks, i, 'clip');
const locked = channel => ['Contact', 'Camera'].includes(family(channel)?.family);
function unlocked(channel) {
  need(family(channel), 'unknown channel');
  need(!locked(channel), `${channel} is locked`);
}
function canInsert(s, channel) {
  unlocked(channel);
  need(channel !== 'movement' || s.template !== 'B', 'enemies do not read movement');
}
function position(s, t, phase, offset) {
  need(PHASES.includes(phase), 'unknown phase');
  need(Number.isInteger(offset), 'offset must be a whole frame');
  t.phase = phase;
  t.trigger = phase === PHASES[0] ? 'open' : 'impact';
  t.offset = s.phases[phase][0] - s.markers[t.trigger] + offset;
}
export function moveClip(score, i, offset) {
  return edit(score, s => {
    const t = track(s, i);
    unlocked(t.channel);
    position(s, t, t.phase, offset);
  });
}

// Both handles take the resulting length; dragging the start keeps the end fixed.
export function trimClip(score, i, edge, length) {
  return edit(score, s => {
    const t = track(s, i);
    unlocked(t.channel);
    need(edge === 'start' || edge === 'end', 'trim the start or end');
    if (edge === 'start') t.offset += t.length - length;
    const last = t.keys.at(-1);
    last[0] = length;
    t.keys = [...t.keys.slice(0, -1).filter(([f]) => f < length), last];
    t.length = length;
  });
}
export function stretchClip(score, i, length) {
  return edit(score, s => {
    const t = track(s, i);
    unlocked(t.channel);
    for (const key of t.keys) key[0] = Math.round(key[0] * length / t.length);
    need(new Set(t.keys.map(([f]) => f)).size === t.keys.length, 'stretched keys collide');
    t.length = length;
  });
}
export function setKey(score, i, keyIndex, frame, value) {
  return edit(score, s => {
    const t = track(s, i);
    const key = item(t.keys, keyIndex, 'key');
    if (!(['shake', 'glint'].includes(t.channel) && keyIndex === 0 && frame === 0)) unlocked(t.channel);
    key[0] = frame; key[1] = value;
  });
}
export function setKeyEasing(score, i, keyIndex, easing) {
  return edit(score, s => {
    const t = track(s, i);
    unlocked(t.channel);
    const key = item(t.keys, keyIndex, 'key');
    if (easing === undefined) key.length = 2;
    else key[2] = easing;
  });
}
export function addKey(score, i, frame, value) {
  return edit(score, s => {
    const t = track(s, i);
    unlocked(t.channel);
    t.keys.push([frame, value]);
    t.keys.sort((a, b) => a[0] - b[0]);
  });
}
export function removeKey(score, i, keyIndex) {
  return edit(score, s => {
    const t = track(s, i);
    item(t.keys, keyIndex, 'key');
    need(keyIndex > 0 && keyIndex < t.keys.length - 1, 'cannot remove the first or last key');
    unlocked(t.channel);
    t.keys.splice(keyIndex, 1);
  });
}
export function makeConstant(score, i) {
  return edit(score, s => {
    const t = track(s, i);
    unlocked(t.channel);
    for (const key of t.keys) key[1] = t.keys[0][1];
  });
}

// These are the controls an author is offered, not new import constraints.
const shapes = 'shear airstrike ruptureFront cinder rupture rimeNova siphon drag wardBreak chain infection sparkNova downburst laser bolt thrust wake salvo fan frostBolt gate crown storm pool seal orb inkStamp sentryFoot sentryFan'.split(' ');
const numeric = (name, value, min, max, step = 'any') => ({name, value, min, max, step});
const choice = (name, clip, options) => ({name, value:clip[name], options});

// The lane shows the renderer's fractional defaults. Only explicit whole frames are saved.
export function emissionLimit(score, clip) {
  return clip.channel === 'trail' ? 10 : clip.channel === 'dust' ? (score.template === 'A' ? 8 : 4) : 0;
}
export function emissionFrames(score, clip) {
  const n = emissionLimit(score, clip);
  return clip.births ?? Array.from({length:n}, (_, j) => j * (clip.length - clip.life) / (n - 1));
}
export function setBirths(score, i, frames) {
  return edit(score, s => {
    const clip = track(s, i);
    need(emissionLimit(s, clip), 'births require a trail or dust clip');
    if (frames === undefined) delete clip.births;
    else clip.births = structuredClone(frames);
  });
}

export function inspectorFields(score, i) {
  const clip = track(score, i);
  switch (clip.channel) {
    case 'shake': {
      const peak = clip.keys[0][1], cap = score.template === 'A' ? 6 : 7;
      const [first, second] = score.tracks.filter(t => t.channel === 'shake');
      if (!second) return [numeric('peak', peak, .001, cap)];
      // Only the selected key moves. The continuation cannot exceed the first decay at the join.
      const decay = Math.exp(-first.length / first.tau);
      if (clip === second) return [numeric('peak', peak, Math.min(.001, peak), first.keys[0][1] * decay)];
      const tail = second.keys[0][1];
      let floor = tail / decay;
      // Division can round down far enough that validation rejects the product.
      if (floor * decay < tail) floor += floor * Number.EPSILON;
      return [numeric('peak', peak, Math.min(peak, Math.max(.001, floor)), cap)];
    }
    case 'glint': return clip.life === undefined ? [] :
      [{...numeric('life', clip.length, 1, 1, 1), lockedReason:'glintContactLife'}];
    case 'body': return clip.phase === 'Dissipation' ? [choice('shape', clip, shapes)] : [];
    case 'trail': case 'dust': {
      let min = 1, max = clip.length;
      // The hierarchy couples only the first release emitter of each kind.
      if (score.template === 'A') {
        const first = channel => score.tracks.find(t => t.channel === channel && t.phase === 'Dissipation');
        if (clip === first('trail')) { min = 2; max = Math.min(max, first('dust').life - 1); }
        if (clip === first('dust')) min = first('trail').life + 1;
      }
      const life = numeric('life', clip.life, min, max, 1);
      return clip.channel === 'trail'
        ? [life, numeric('moveRate', clip.moveRate, .001, 2), choice('axis', clip, ['bearing'])]
        : [life, numeric('noise.amp', clip.noise.amp, .001, 1), numeric('noise.hz', clip.noise.hz, .001, 4.999),
          choice('drift', clip, ['rise','fall','wake','inward','ground'])];
    }
    default: return [];
  }
}

// Only scalar authoring fields belong here; timing, keys and markers have their
// own commands. Never take a caller-supplied object path into the draft.
export function setField(score, i, field, value) {
  return edit(score, s => {
    const t = track(s, i);
    unlocked(t.channel);
    switch (field) {
      case 'moveRate':
        need(t.channel === 'trail' && Number.isFinite(value) && Number.isFinite(2 * value), 'trail speed must be finite');
        t.moveRate = value;
        t.scaleRate = 2 * value;
        break;
      case 'noise.amp': case 'noise.hz':
        need(t.channel === 'dust' && Number.isFinite(value), 'dust wobble must be finite');
        t.noise[field.slice(6)] = value;
        break;
      case 'life':
        need(['dust', 'trail'].includes(t.channel), 'life is editable on emitters');
        t.life = value;
        break;
      case 'drift': case 'axis': case 'shape':
        // No override means the renderer uses its normal score behaviour.
        if (value === undefined) {
          const owner = {axis:'trail', drift:'dust', shape:'body'}[field];
          need(t.channel === owner && (field !== 'shape' || t.phase === 'Dissipation'), `cannot clear ${field} on this clip`);
          delete t[field]; break;
        }
        // fall through
      case 'easing':
        need(typeof value === 'string', `${field} requires a name`);
        t[field] = value;
        break;
      default: throw new Error(`not an editable field: ${field}`);
    }
  });
}

// Initial values only, not channel limits. validate owns the ranges, required
// fields, phase windows, neighbours and emitter hierarchy for the whole score.
const seeds = {
  movement: [.1, 0], animation: [.25, 0], orbit: [.5, 0], decal: [.25, 0],
  rumble: [.1, 0], tailTone: [.1, 0], body: [1, 0],
  trail: [.5, 0, {life: 2, moveRate: .5, scaleRate: 1}],
  dust: [.25, 0, {life: 2, noise: {amp: .1, hz: 2}, drift: 'rise'}],
};
export function addClip(score, channel, phase, offset) {
  return edit(score, s => {
    canInsert(s, channel);
    const [from, to, extra] = seeds[channel];
    const length = 2;
    const t = {channel, length, keys: [[0, from], [length, to]],
      easing: phase === PHASES[0] ? 'easeIn' : 'easeOut', ...structuredClone(extra)};
    position(s, t, phase, offset);
    s.tracks.push(t);
  });
}

// The destination score validates the copied curve in its new phase.
function copyable(t) {
  need(!Object.hasOwn(t, 'births') || ['trail','dust'].includes(t.channel), 'cannot copy misplaced birth frames');
}
// Same-score copies default to directly after the original. Cross-score copies
// retain their phase-local onset unless given a target offset (and optionally phase).
export function copyClipFrom(score, source, i, offset, phase) {
  return edit(score, s => {
    const t = structuredClone(track(source, i));
    canInsert(s, t.channel);
    copyable(t);
    const localStart = startOf(source, t) - source.phases[t.phase][0];
    position(s, t, phase ?? t.phase, offset ?? localStart);
    s.tracks.push(t);
  });
}
export function copyClip(score, i, offset) {
  return edit(score, s => {
    const t = structuredClone(track(s, i));
    canInsert(s, t.channel);
    copyable(t);
    position(s, t, t.phase, offset ?? startOf(s, t) - s.phases[t.phase][0] + t.length);
    s.tracks.push(t);
  });
}
export function removeClip(score, i) {
  return edit(score, s => {
    const t = track(s, i);
    s.tracks.splice(i, 1);
    if (locked(t.channel)) {
      // Surface the score's own reason for a required marker or recovery. An
      // optional contact marker is still gain-only in the editor.
      validate(s);
      unlocked(t.channel);
    }
  });
}

// Gap is onset-to-onset: a gap shorter than the packet overlaps it. Validate
// only after appending the whole run, so callers can never apply a prefix.
export function repeatClip(score, i, copies, gap, gain) {
  return edit(score, s => {
    const t = track(s, i);
    need(t.channel === 'body', 'only body packets can repeat');
    need(Number.isInteger(copies) && copies >= 1 && copies <= 5, 'repeat needs 1 to 5 copies');
    need(Number.isInteger(gap) && gap >= 0, 'repeat gap must be a nonnegative whole frame count');
    need(Number.isFinite(gain) && gain >= .5 && gain <= 1, 'repeat gain must be 0.5 to 1');
    copyable(t);
    for (let n = 1; n <= copies; n++) {
      const copy = structuredClone(t);
      copy.offset += gap * n;
      for (const key of copy.keys) key[1] *= gain ** n;
      s.tracks.push(copy);
    }
  });
}
export function setEdge(score, i, edge, mode, frames) {
  return edit(score, s => {
    const t = track(s, i);
    need(t.channel === 'body', 'only body packets have edges');
    need(edge === 'appear' || edge === 'disappear', 'unknown packet edge');
    const appear = edge === 'appear';
    const held = t.keys.at(-2)[1];
    if (mode === 'cut') {
      t.keys[appear ? 0 : t.keys.length - 1][1] = appear ? 1 : held;
      return;
    }
    need(mode === (appear ? 'rise' : 'fade'), 'unknown mode for packet edge');
    need(Number.isInteger(frames) && frames > 0 && frames <= t.length, 'edge must fit within packet length');
    const edgeKey = (frame, value) => [frame, value, ...(t.keys.find(([f]) => f === frame)?.slice(2) ?? [])];
    if (appear) t.keys = [edgeKey(0, 0), edgeKey(frames, 1), ...t.keys.filter(([f]) => f > frames)];
    else {
      const at = t.length - frames;
      const gain = t.keys.findLast(([f]) => f <= at)[1];
      t.keys = [...t.keys.filter(([f]) => f < at), edgeKey(at, gain), edgeKey(t.length, 0)];
    }
  });
}

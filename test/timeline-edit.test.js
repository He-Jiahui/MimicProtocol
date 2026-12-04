import test from 'node:test';
import assert from 'node:assert/strict';
import {scores} from '../src/vfx/library.js';
import {startOf, validate} from '../src/vfx/score.js';
import {family, moveClip, trimClip, stretchClip, setKey, addKey, removeKey, makeConstant,
  setField, addClip, copyClip, copyClipFrom, removeClip, repeatClip, setEdge} from '../src/vfx/score-edit.js';

const b = scores.barrage, w = scores['walker.slash'];
const A = 'Anticipation', I = 'Impact', D = 'Dissipation';
const index = (s, channel, phase = D) => s.tracks.findIndex(t => t.channel === channel && t.phase === phase);
const last = b.tracks.findLastIndex(t => t.channel === 'body');
const tone = index(b, 'tailTone');

// Every invocation, including every round trip, checks both the shape of the
// result and that all input scores (including a foreign source) stayed intact.
function run(fn, ...args) {
  const before = structuredClone(args);
  const result = fn(...args);
  assert.deepEqual(args, before);
  if (Object.hasOwn(result, 'score')) {
    assert.deepEqual(Object.keys(result), ['score']);
    assert.notEqual(result.score, args[0]);
    validate(result.score);
  } else {
    assert.deepEqual(Object.keys(result), ['error']);
    assert.equal(typeof result.error, 'string');
  }
  return result;
}
function ok(...args) {
  const result = run(...args);
  assert.ok(result.score, result.error);
  return result.score;
}
function refuses(reason, ...args) { assert.match(run(...args).error, reason); }

test('families describe all editor lanes without adding score data', () => {
  for (const [name, kind, channels] of [
    ['Contact', 'Instant', ['hit', 'glint', 'voice']], ['Camera', 'Duration, locked', ['shake']],
    ['Body packets', 'Duration', ['body']], ['Emission', 'Duration with births', ['trail', 'dust']],
    ['Curves', 'Duration', ['movement', 'animation', 'orbit', 'decal', 'rumble', 'tailTone']],
  ]) for (const channel of channels) {
    const row = family(channel);
    assert.deepEqual([row.family, row.kind], [name, kind]);
    assert.ok(Array.isArray(row.allows));
  }
  assert.deepEqual(family('shake').allows, ['peak']);
  assert.deepEqual(family('glint').allows, ['gain']);
  assert.equal(family('flash'), undefined);
});

test('adding short clips covers unlocked lanes on Barrage and Walker', () => {
  const starts = [
    [b, {movement:[A,13], animation:[A,0], body:[D,20], orbit:[I,0], decal:[A,0], rumble:[A,0], tailTone:[A,0], trail:[D,0], dust:[D,0]}],
    [w, {animation:[D,5], body:[D,3], orbit:[A,0], decal:[A,0], rumble:[A,0], tailTone:[I,0], trail:[D,0], dust:[D,0]}],
  ];
  for (const [s, channels] of starts) for (const [channel, [phase, offset]] of Object.entries(channels)) {
    const t = ok(addClip, s, channel, phase, offset).tracks.at(-1);
    assert.equal(t.channel, channel);
    assert.equal(t.phase, phase);
    assert.equal(startOf(s, t), s.phases[phase][0] + offset);
    assert.deepEqual(t.keys.map(([f]) => f), [0, t.length]);
    assert.equal(Object.hasOwn(t, 'family'), false);
    if (channel === 'trail') assert.equal(t.scaleRate, 2 * t.moveRate);
    if (channel === 'dust') assert.ok(t.noise.amp > 0 && t.drift);
  }
  refuses(/^enemies do not read movement$/, addClip, w, 'movement', D, 0);
  for (const s of [b, w]) for (const ch of ['hit', 'glint', 'voice', 'shake']) {
    refuses(new RegExp(`^${ch} is locked$`), addClip, s, ch, D, 0);
  }
  refuses(/unknown channel/, addClip, w, 'flash', A, 0);
  refuses(/unknown phase/, addClip, w, 'orbit', 'wind', 0);
  refuses(/overlapping clips on body/, addClip, b, 'body', D, 0);
});

test('move uses phase-local frames and preserves the rest of the packet', () => {
  const t = ok(moveClip, b, last, 17).tracks[last];
  assert.deepEqual(t, {...b.tracks[last], offset: 20});
  refuses(/overlapping clips on body/, moveClip, b, last, 11);
  refuses(/clip outside its phase/, moveClip, b, last, b.tail-1);
});

test('trim keeps inner frames and the old last value on either handle', () => {
  const original = ok(setKey, b, tone, 5, 19, .35);
  const keys = original.tracks[tone].keys;
  for (const edge of ['start', 'end']) {
    const t = ok(trimClip, original, tone, edge, 10).tracks[tone];
    assert.deepEqual(t.keys, [...keys.slice(0, 3), [10, .35]]);
    assert.equal(t.offset, original.tracks[tone].offset + (edge === 'start' ? 9 : 0));
  }
  assert.deepEqual(ok(trimClip, original, tone, 'end', 23).tracks[tone].keys,
    [...keys.slice(0, -1), [23, .35]]);
  refuses(/outside its phase/, trimClip, original, tone, 'start', 20);
});

test('stretch rounds inner frames and refuses a collision', () => {
  const t = ok(stretchClip, b, tone, 12).tracks[tone];
  assert.deepEqual(t.keys, [[0,.36],[3,.12],[4,.28],[6,.11],[8,.2],[12,0]]);
  refuses(/keys collide/, stretchClip, b, tone, 3);
});

test('keys can be inserted, moved, removed or made constant without losing endpoints', () => {
  const withKey = ok(addKey, b, last, 1, .2);
  const moved = ok(setKey, withKey, last, 1, 2, .35);
  assert.deepEqual(moved.tracks[last].keys, [[0,.43],[2,.35],[3,0]]);
  assert.deepEqual(ok(makeConstant, moved, last).tracks[last].keys, [[0,.43],[2,.43],[3,.43]]);
  assert.deepEqual(ok(removeKey, moved, last, 1), b);
  for (const k of [0, 2]) refuses(/first or last key/, removeKey, moved, last, k);
  refuses(/invalid curve keys/, addKey, moved, last, 2, .1);
  refuses(/value outside channel range/, setKey, moved, last, 1, 2, -1);
  refuses(/invalid curve keys/, setKey, moved, last, 1, 1.5, .3);
});

test('locked contact and camera allow glint gain and shake peak only', () => {
  for (const ch of ['hit', 'glint', 'shake']) {
    const i = index(b, ch, ch === 'shake' ? D : I);
    refuses(/locked/, moveClip, b, i, 1);
    refuses(/locked/, trimClip, b, i, 'end', 2);
    refuses(/locked/, stretchClip, b, i, 6);
    refuses(/locked/, addKey, b, i, 1, .2);
    refuses(/locked/, setField, b, i, 'life', 2);
    refuses(/locked/, makeConstant, b, i);
    refuses(/locked/, copyClip, b, i, 14);
    if (ch === 'hit') refuses(/locked/, setKey, b, i, 0, 0, .4);
    else assert.equal(ok(setKey, b, i, 0, 0, .4).tracks[i].keys[0][1], .4);
  }
  refuses(/recovery shake/, setKey, b, index(b, 'shake'), 0, 0, 7);
});

test('named fields write paired trail rates and edit dust controls independently', () => {
  const trail = index(b, 'trail'), dust = index(b, 'dust');
  const t = ok(setField, b, trail, 'moveRate', .65).tracks[trail];
  assert.deepEqual([t.moveRate, t.scaleRate], [.65, 1.3]);
  for (const [i, field, value] of [[trail,'life',5],[trail,'axis','bearing'],[dust,'drift','inward'],[last,'shape','gate'],[last,'easing','easeIn']]) {
    assert.equal(ok(setField, b, i, field, value).tracks[i][field], value);
  }
  for (const [field, value] of [['amp',.22],['hz',3]]) {
    assert.deepEqual(ok(setField, b, dust, `noise.${field}`, value).tracks[dust].noise,
      {...b.tracks[dust].noise, [field]: value});
  }
  refuses(/slow wobble/, setField, b, dust, 'noise.hz', 5);
  refuses(/particle hierarchy/, setField, b, trail, 'life', 1);
  refuses(/unknown trail axis/, setField, b, last, 'axis', 'bearing');
  for (const field of ['scaleRate','channel','keys','births','cue','noise.__proto__']) {
    refuses(/not an editable field/, setField, b, trail, field, 2);
  }
});

test('copying across scores carries keys and rebuilds the offset for the target marker', () => {
  const seeded = ok(addClip, w, 'orbit', D, 1);
  const i = seeded.tracks.length - 1;
  const enriched = ok(addKey, seeded, i, 1, .7);
  const t = ok(copyClipFrom, b, enriched, i).tracks.at(-1);
  assert.deepEqual(t, {...enriched.tracks[i], offset: 4});
  assert.notEqual(t.keys[1], enriched.tracks[i].keys[1]);
  assert.equal(startOf(b, t), b.phases[D][0] + 1);
  const windup = ok(copyClipFrom, b, enriched, i, 0, A).tracks.at(-1);
  assert.deepEqual(windup, {...t, phase: A, trigger: 'open', offset: 0});
  refuses(/clip outside its phase/, copyClipFrom, b, enriched, i, b.tail + 1);
  refuses(/enemies do not read movement/, copyClipFrom, w, b, index(b, 'movement', A));
  refuses(/locked/, copyClipFrom, w, b, index(b, 'shake'), 12);
});

test('copy then remove round-trips or reports the validator refusal on all 97 scores', () => {
  assert.equal(Object.keys(scores).length, 97);
  let accepted = 0, refused = 0;
  for (const s of Object.values(scores)) {
    const i = index(s, 'body');
    const result = run(copyClip, s, i);
    if (result.score) {
      const copied = result.score.tracks.at(-1), t = s.tracks[i];
      assert.deepEqual(copied, {...t, offset: t.offset + t.length});
      assert.deepEqual(ok(removeClip, result.score, s.tracks.length), s);
      accepted++;
    } else {
      assert.match(result.error, /overlapping clips on body|clip outside its phase|final release must return to rest/);
      refused++;
    }
  }
  assert.ok(accepted > 0 && refused > 0);
});

test('removing the only shake, hit or dust returns the exact validator sentence', () => {
  for (const channel of ['shake', 'hit', 'dust']) {
    const i = index(w, channel, channel === 'hit' ? I : D);
    const missing = structuredClone(w);
    missing.tracks.splice(i, 1);
    const result = run(removeClip, w, i);
    assert.throws(() => validate(missing), {message: result.error});
    assert.equal(result.error, `${w.id}: ${channel === 'shake' ? 'recovery shake starts on release' : 'impact marker and residual'}`);
  }
});

test('repeat writes ordinary packets and compounds gain at successive onsets', () => {
  const out = ok(repeatClip, b, last, 5, 3, .5);
  assert.equal(out.tracks.length, b.tracks.length + 5);
  for (let n = 1; n <= 5; n++) {
    const t = out.tracks[b.tracks.length + n - 1], src = b.tracks[last];
    assert.deepEqual(t, {...src, offset: src.offset + n * 3, keys: [[0,.43 * .5 ** n],[3,0]]});
  }
});

test('Barrage repeat is atomic on overlap or when only a later copy crosses the phase', () => {
  refuses(/^barrage: overlapping clips on body$/, repeatClip, b, last, 3, 2, .8);
  const gap=Math.ceil(b.tail/2);
  ok(repeatClip, b, last, 1, gap, 1);
  refuses(/^barrage: clip outside its phase$/, repeatClip, b, last, 2, gap, 1);
  for (const n of [0, 6, 1.5]) refuses(/1 to 5/, repeatClip, b, last, n, 3, 1);
  for (const gain of [.49, 1.01]) refuses(/gain/, repeatClip, b, last, 1, 3, gain);
  refuses(/whole frame/, repeatClip, b, last, 1, 3.2, 1);
  refuses(/only body/, repeatClip, b, tone, 1, 1, 1);
});

test('cut, rise and fade are ordinary body keys that preserve the opposite edge', () => {
  const i = index(b, 'body');
  const cut = ok(setEdge, b, i, 'disappear', 'cut');
  assert.deepEqual(cut.tracks[i].keys, [[0,1],[4,1]]);
  const rise = ok(setEdge, cut, i, 'appear', 'rise', 1);
  assert.deepEqual(rise.tracks[i].keys, [[0,0],[1,1],[4,1]]);
  const fade = ok(setEdge, rise, i, 'disappear', 'fade', 2);
  assert.deepEqual(fade.tracks[i], {...b.tracks[i], keys: [[0,0],[1,1],[2,1],[4,0]]});
  assert.deepEqual(ok(setEdge, fade, i, 'appear', 'cut').tracks[i].keys, [[0,1],[1,1],[2,1],[4,0]]);
  refuses(/fit within/, setEdge, b, i, 'disappear', 'fade', 5);
  refuses(/unknown mode/, setEdge, b, i, 'appear', 'fade', 2);
  refuses(/only body/, setEdge, b, tone, 'appear', 'cut');
});

test('invalid clip and key indices cannot select another track by accident', () => {
  for (const i of [-1, .5, b.tracks.length]) refuses(/clip index/, removeClip, b, i);
  refuses(/key index/, removeKey, b, tone, -1);
});

test('optional hostile glint and recorded voice remain locked even when removal validates', () => {
  const hostile = scores['brute.wall'];
  const voiced = structuredClone(b);
  voiced.voice = 'recorded lead';
  voiced.tracks.push({phase: A, channel: 'voice', trigger: 'open', offset: voiced.wind - 3,
    length: 1, keys: [[0,1],[1,1]], easing: 'easeIn', cue: voiced.voice});
  for (const [s, ch, phase] of [[hostile,'glint',I],[voiced,'voice',A]]) {
    validate(s);
    const i = index(s, ch, phase), stripped = structuredClone(s);
    stripped.tracks.splice(i, 1);
    validate(stripped);
    refuses(new RegExp(`^${ch} is locked$`), removeClip, s, i);
  }
});

test('copy and repeat cannot propagate future format fields from a permissive import', () => {
  for (const extend of [t => { t.births = [0]; }, t => { t.keys[0].push('easeIn'); }]) {
    const imported = structuredClone(b);
    extend(imported.tracks[last]);
    validate(imported);
    refuses(/cannot copy/, copyClipFrom, w, imported, last, 4);
    refuses(/cannot copy/, copyClip, imported, last);
    refuses(/cannot copy/, repeatClip, imported, last, 1, 4, 1);
  }
});

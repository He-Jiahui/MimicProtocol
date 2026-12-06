import test from 'node:test';
import assert from 'node:assert/strict';
import { nightfall, NIGHT_KEYS } from '../src/render/nightfall.js';
import { AIR } from '../src/render/scene.js';
import { GO, GLOBALS_FLOATS, MAX_LIGHTS, MAX_BLOBS } from '../src/render/shaders.js';

// The values each NL-dependent setting had before the track owned them (dusk, deep night).
const BEFORE = {
  fog: [[0.045, 0.032, 0.07], [0.016, 0.026, 0.05]], fogDensity: [0.0045, 0.0065],
  ambient: [[0.15, 0.13, 0.22], [0.07, 0.1, 0.18]], lantern: [[0.3, 0.24, 0.36], [0.14, 0.27, 0.34]],
  zenith: [[0.05, 0.05, 0.13], [0.006, 0.008, 0.02]], grade: [[0.34, 0.3, 0.42], [0.07, 0.085, 0.14]],
  glow: [0.55, 0], stars: [0.3, 1], windows: [0.7, 1.3], haze: [0.7, 1.3], streaks: [0.5, 1],
  bloom: [0.34, 0.46], exposure: [1.25, 1.25], rain: [500, 1400], wetness: [0.75, 1],
};

test('the nightfall track reproduces the old dusk and deep-night values exactly', () => {
  for (const [end, nl] of [[0, 0], [1, 1]]) {
    const n = nightfall(nl);
    for (const [k, v] of Object.entries(BEFORE)) assert.deepEqual(n[k], v[end], `${k} at NL ${nl}`);
  }
});

test('the nightfall track holds its ends outside 0..1 and reuses its output', () => {
  assert.deepEqual(nightfall(-0.3), nightfall(0));
  assert.deepEqual(nightfall(1.7), nightfall(1));
  const out = {};
  const fog = nightfall(0.4, out).fog;
  assert.equal(nightfall(0.6, out).fog, fog);
});

test('the nightfall keys are ordered and every key carries every channel', () => {
  const names = Object.keys(NIGHT_KEYS[0]).sort();
  for (let i = 0; i < NIGHT_KEYS.length; i++) {
    assert.deepEqual(Object.keys(NIGHT_KEYS[i]).sort(), names);
    if (i) assert.ok(NIGHT_KEYS[i].at > NIGHT_KEYS[i - 1].at);
  }
  assert.equal(NIGHT_KEYS[0].at, 0);
  assert.equal(NIGHT_KEYS.at(-1).at, 1);
});

test('the night only darkens the fill and the sky as it deepens', () => {
  let prev = null;
  for (let i = 0; i <= 40; i++) {
    const n = nightfall(i / 40), amb = n.ambient[0] + n.ambient[1] + n.ambient[2], sky = n.grade[0] + n.grade[1] + n.grade[2];
    if (prev) { assert.ok(amb <= prev.amb + 1e-9, `ambient at ${i / 40}`); assert.ok(sky <= prev.sky + 1e-9, `sky at ${i / 40}`); }
    prev = { amb, sky };
  }
});

test('dusk lingers: the afterglow and the sky hold on through the Dusk band, then fall', () => {
  const dusk = nightfall(0), end = nightfall(4 / 15), mid = nightfall(8 / 15);
  assert.ok(end.glow > 0.8 * dusk.glow, 'afterglow at 20:30');
  assert.ok(end.grade[2] > 0.85 * dusk.grade[2], 'sky at 20:30');
  assert.ok(mid.glow < 0.5 * dusk.glow, 'afterglow at 22:30');
  // The shops come up before the sky goes: lit windows lead the darkening.
  const lead = (end.windows - dusk.windows) / (1.3 - 0.7), sky = 1 - end.grade[2] / dusk.grade[2];
  assert.ok(lead > sky);
});

test('the street mist thickens through the night', () => {
  let prev = -1;
  for (const k of [0, 0.25, 0.5, 0.75, 1]) { const m = nightfall(k).mist; assert.ok(m > prev && m < 0.01); prev = m; }
});

test('district air stays a gentle tint over the track', () => {
  for (const tint of Object.values(AIR)) for (const c of tint) assert.ok(c >= 0.85 && c <= 1.15);
});

test('the track globals sit before the light array and keep it aligned', () => {
  assert.ok(GO.night + 4 <= GO.lights);
  assert.equal(GO.lights % 4, 0);
  assert.equal(GLOBALS_FLOATS, GO.canalAxes + 16 * 4);
  assert.equal(GO.canalAxes, GO.lights + MAX_LIGHTS * 8 + MAX_BLOBS * 4);
});


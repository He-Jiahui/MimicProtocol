import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateDistrict } from '../src/sim/world.js';
import { KIND, RAID_SECONDS, SWITCH_FROM, SWITCH_TO, ignition, lampHash, lampState, lampWgsl, lightKind, switchAt } from '../src/render/lamps.js';
import { MAX_LIGHTS, boxShader } from '../src/render/shaders.js';

const w = generateDistrict(3, 0, {});
const lights = w.blocks.flatMap((b) => b.lights);

test('the lamp hash is an integer hash in [0, 1) that takes negative cells', () => {
  for (const [x, y] of [[0, 0], [1, 0], [-1, 5], [-90000, 123456], [2 ** 30, -(2 ** 30)]]) {
    const h = lampHash(x, y);
    assert.ok(h >= 0 && h < 1);
    assert.equal(h, lampHash(x, y));
  }
  // The WGSL copy uses the same constants.
  for (const k of ['747796405u', '2891336453u', '2246822519u']) assert.ok(lampWgsl.includes(k));
  assert.ok(boxShader.includes('fn lampNow('));
});

test('every light switches on between 18:30 and 20:30, and a street lamp circuit within seconds', () => {
  const kinds = [0, 0, 0];
  for (const L of lights) {
    const k = lightKind(L), at = switchAt(L[0], L[2], k);
    kinds[k]++;
    assert.ok(at <= SWITCH_TO, 'on by 20:30');
    if (k !== KIND.ROOM) assert.ok(at >= SWITCH_FROM, 'lamps and signs are off at 18:30');
  }
  assert.ok(kinds[KIND.LAMP] > 50 && kinds[KIND.SIGN] > 50 && kinds[KIND.ROOM] > 50, JSON.stringify(kinds));
  // Lamps of one 60 m circuit come on within 0.004 of the night (7 s); circuits are spread.
  const circuits = new Map();
  for (const L of lights.filter((L) => lightKind(L) === KIND.LAMP)) {
    const key = Math.floor(L[0] / 60) + ',' + Math.floor(L[2] / 60), at = switchAt(L[0], L[2], KIND.LAMP);
    const c = circuits.get(key) || [1, 0];
    circuits.set(key, [Math.min(c[0], at), Math.max(c[1], at)]);
  }
  const starts = [...circuits.values()].map((c) => c[0]);
  for (const [a, b] of circuits.values()) assert.ok(b - a <= 0.004 + 1e-9);
  assert.ok(Math.max(...starts) - Math.min(...starts) > (SWITCH_TO - SWITCH_FROM) * 0.3, 'circuits do not all strike at once');
});

test('a lamp strikes with a stutter and warms up; steady fades it up without flicker', () => {
  const lv = (age, kind, steady) => ignition(age, kind, 0.37, steady, [0, 0])[0];
  assert.equal(lv(-0.1, KIND.LAMP, false), 0);
  const strike = Array.from({ length: 16 }, (_, i) => lv(i * 0.1, KIND.LAMP, false));
  assert.ok(new Set(strike).size > 1, 'the strike stutters');
  assert.ok(Math.max(...strike) <= 0.6);
  assert.ok(lv(5, KIND.LAMP, false) < 0.6 && lv(31, KIND.LAMP, false) === 1, 'it warms up over half a minute');
  const sign = Array.from({ length: 12 }, (_, i) => lv(i * 0.1, KIND.SIGN, false));
  assert.ok(sign.includes(1) && sign.some((v) => v < 0.5));
  assert.equal(lv(1.3, KIND.SIGN, false), 1);
  // Steady: never drops once it has started to rise.
  for (const kind of [KIND.LAMP, KIND.SIGN, KIND.ROOM]) {
    let last = 0;
    for (let a = 0; a < 3; a += 0.05) { const v = lv(a, kind, true); assert.ok(v >= last); last = v; }
    assert.equal(lv(1.5, kind, true), 1);
  }
});

test('at deep night and indoors every light is as the sim stored it', () => {
  const out = [0, 0, 0, 0];
  for (const L of lights) {
    lampState(L, 1, false, false, out);
    assert.deepEqual(out, [L[4], L[5], L[6], 1]);
    lampState(L, 0, false, true, out);
    assert.equal(out[3], 1);
  }
  // At 18:30 the street lamps are dark; part of the rooms are already lit.
  const at0 = lights.map((L) => [lightKind(L), lampState(L, 0, false, false, [0, 0, 0, 0])[3]]);
  assert.ok(at0.filter(([k, v]) => k === KIND.LAMP && v > 0).length === 0);
  const rooms = at0.filter(([k]) => k === KIND.ROOM);
  const lit = rooms.filter(([, v]) => v > 0).length / rooms.length;
  assert.ok(lit > 0.1 && lit < 0.6, String(lit));
  assert.equal(MAX_LIGHTS, 40);
  assert.equal(RAID_SECONDS, 1800);
});

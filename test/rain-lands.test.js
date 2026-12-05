import test from 'node:test';
import assert from 'node:assert/strict';
import * as weather from '../src/render/weather.js';
import { groundShader, GO } from '../src/render/shaders.js';
import { nightfall } from '../src/render/nightfall.js';

const luma = ([r, g, b]) => .2126*r + .7152*g + .0722*b;

test('impact field repeats on the drop clock; density removes impacts and low uses no field', () => {
  for (const tier of [1, 2, 3]) {
    let active = 0, sparse = 0;
    for (let i = 0; i < 256; i++) {
      const sample = (t=.125, w=1, slider=1, shelter=0, quality=tier) =>
        weather.rainRingSlope(i*.041-4, 2-i*.073, t, quality, w, slider, shelter);
      const v = sample();
      assert.deepEqual(v, sample());
      assert.deepEqual(v, sample(.125, 1, 1.5));
      const repeat = sample(.125 + weather.DROP_PERIOD);
      assert.ok(Math.hypot(v[0]-repeat[0], v[1]-repeat[1]) < 1e-8);
      for (const off of [sample(.125,0), sample(.125,1,0), sample(.125,1,1,1), sample(.125,1,1,0,0)]) assert.deepEqual(off, [0,0]);
      if (Math.hypot(...v) > 1e-6) active++;
      if (Math.hypot(...sample(.125,.15)) > 1e-6) sparse++;
    }
    assert.ok(sparse > 0 && active > sparse*2, `tier ${tier}: ${sparse} sparse vs ${active} full`);
  }
});

test('world rain follows the night track, independent of the slider; custom preserves the named tier', () => {
  const presets = {low:{},medium:{},high:{},ultra:{}};
  for (const slider of [0,.3,1.5]) for (const nl of [0,.5,1]) {
    const n = nightfall(nl);
    assert.equal(weather.weatherShare({rain:.4}, n), .4*(n.rain/1400));
    assert.equal(weather.weatherShare({rain:1,dry:true}, n), 0);
    assert.equal(weather.weatherShare({rain:1}, n), n.rain/1400);
    for (const [tier,preset] of ['low','medium','high','ultra'].entries()) {
      const s = {preset, rain:slider}; s.tier = weather.weatherTier(s,presets);
      assert.equal(s.tier, tier); s.preset='custom'; s.rain=1.4;
      assert.equal(weather.weatherTier(s,presets), tier);
    }
  }
  assert.equal(weather.weatherTier({preset:'custom'},presets),2);
});

test('ground evaluates the impact field only on standing water; textures keep their own flag', () => {
  assert.ok(GO.weather >= GO.lamps + 4 && GO.lights >= GO.weather + 4);
  assert.match(groundShader, /if\s*\([^{}]*still\s*>\s*0?\.3[^{}]*\)\s*\{[^{}]*rainRings\(/);
});

test('even overlapping the whole droplet burst and ring cannot exceed the linear luma cap at any age', () => {
  assert.ok(weather.SPLASH_CAP > 0 && weather.SPLASH_CAP < luma([1,.35,.5])*.12);
  let peak = 0;
  for (const tint of [[.8,.6,.2],[.02,.1,1],[8,16,4]]) for (let i=0;i<=100;i++) {
    let sum = 0;
    const scene = { glow(x,y,z,size,c,k){ sum+=luma(c)*k; }, ring(x,z,r,c,k){ sum+=luma(c)*k; } };
    weather.drawRainImpact(scene, 0, 3, 0, i/100, .74, 1.13, tint, true, true);
    assert.ok(sum <= weather.SPLASH_CAP + 1e-9 && sum >= 0, `age ${i}: ${sum}`);
    peak=Math.max(peak,sum);
  }
  assert.ok(peak > .001);
});

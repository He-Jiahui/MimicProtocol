import test from 'node:test';
import assert from 'node:assert/strict';
import { ambientLevel, rainMix } from '../src/ui/ambient-level.js';
import { AudioSys } from '../src/ui/audio.js';

test('U8-1: exposed district and prologue keep their loop; every cover step darkens and attenuates it', () => {
  for (const world of [{}, { look: { ambient: true, nl: 0.9 } }, { look: { ambient: 0.75 } }]) {
    for (const nl of [0, 0.5, 1]) {
      const level = ambientLevel(world, nl), open = rainMix(level, 0, 0, 22050);
      assert.deepEqual(open, { gain: 0.16 * (0.2 + 0.8 * level), cutoff: 22050, canopyDb: 0 });
      let prev = open;
      for (let i = 1; i <= 255; i++) {
        const mix = rainMix(level, i / 255, 0, 22050);
        assert.ok(mix.gain < prev.gain && mix.cutoff < prev.cutoff && mix.canopyDb > prev.canopyDb);
        prev = mix;
      }
      assert.ok(Math.abs(20 * Math.log10(prev.gain / open.gain) + 6) < 0.05);
      assert.ok(prev.cutoff > 0 && prev.cutoff < 3000);
    }
  }
});

test('U8-1: Annex keeps the bare floor; Hub and tower storeys hear a muffled roof', () => {
  for (const s of [0, 0.5, 1]) {
    assert.deepEqual(rainMix(0, s, 1, 24000), { gain: 0.032, cutoff: 24000, canopyDb: 0 });
    const hub = rainMix(0, s, 2, 24000), tower = rainMix(1, s, 2, 24000);
    assert.ok(hub.gain > 0 && hub.gain !== 0.032 && hub.canopyDb > 0);
    assert.ok(hub.cutoff < rainMix(1, 1, 0, 24000).cutoff && hub.cutoff > 0);
    assert.equal(tower.cutoff, hub.cutoff);
    assert.ok(tower.gain > hub.gain);
  }
});

test('U8-1: thunder uses partial shelter at arrival, once, for both voices', () => {
  const audio = new AudioSys(), raid = { time: 1 }, strike = { env: 1, thunderAt: 2, dist: 5400 };
  audio.ctx = { state: 'running' };
  const calls = [];
  audio.noise = audio.tone = (...args) => calls.push(args);
  audio.stormFrame(raid, strike, 0);
  assert.equal(calls.length, 0);
  raid.time = 2;
  audio.stormFrame(raid, strike, 0.5);
  audio.stormFrame(raid, strike, 1);
  const gain = 0.12 * (3600 / 5400) * (1 - 0.65 * 0.5);
  assert.deepEqual(calls, [[2.8, gain, 240, 'lowpass'], [58, 2.2, 'sine', gain * 0.45, 26]]);
});

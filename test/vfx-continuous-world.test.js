import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveScores } from '../src/ui/live-scores.js';

// Two presentations on the same tick, every 100 ms. Stagger their pickups as
// in a raid: a native rifle, a combo, two ultimates and two hostile releases.
const sequence = ['burstRifle', 'threeStrike', 'threeStrike.finisher', 'barrage', 'shearwake', 'regent.draft', 'matron.frenzy'];
for (const hz of [30, 60, 120]) test(`${hz} Hz: overlapping fire and finishers render every world update, then drain to silence`, () => {
  const live = new LiveScores();
  const actor = {x: 2, z: 4, fy: 0};
  const raid = {player: actor, world: {floorAt: () => 0}, areas: [], enemies: []};
  live.bind(raid);
  const dt = 1 / hz;
  let tick = 0, event = 0, draws = 0, cues = 0;
  const scene = {build(_raid, _input, seconds) {
    assert.equal(seconds, dt, 'an impact must not consume world time');
    return tick;
  }};
  const renderer = {render(frame) { assert.equal(frame, ++draws, 'a fresh world frame per draw'); }};
  const audio = {play() { ++cues; }};
  for (tick = 1; tick <= hz * 5; ++tick) {
    if (tick <= 4 * hz && (tick - 1) % (hz / 10) === 0) {
      for (let n = 0; n < 2; n++) raid.onPresentation(sequence[event++ % sequence.length], actor);
    }
    live.draw(scene, renderer, raid, {}, dt, 1, audio, {hitStop: true});
  }
  assert.equal(event, 80);
  assert.equal(cues, event, 'every nearby impact sounds once');
  assert.equal(draws, 5 * hz);
  assert.equal(scene.scoreView.casts.length, 0);
  assert.equal(scene.scoreView.focus, null);
  assert.equal(scene.scoreView.poses.size, 0);
});

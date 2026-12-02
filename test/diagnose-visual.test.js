import test from 'node:test';
import assert from 'node:assert/strict';
import { Hud } from '../src/ui/hud.js';
import { settleCoveredFeedback } from '../src/ui/play-states.js';
import { Scene } from '../src/render/scene.js';

function viewer() { const hud = Object.create(Hud.prototype); hud.resetHitMark(); return hud; }
const hit = { t: 'hitmark' }, crit = { ...hit, crit: true }, kill = { ...hit, kill: true };
// Record the lines the canvas receives, deliberately ignoring all colors and stroke widths.
function silhouette(hud, now = 0) {
  if (!hud.sampleHitMark(now)) return '';
  const path = [], g = {};
  for (const op of ['beginPath', 'moveTo', 'lineTo', 'closePath', 'stroke']) g[op] = (...args) => path.push([op, ...args]);
  hud.drawHitMark(g, 0, 0);
  return JSON.stringify(path);
}
function glyph(...events) { const hud = viewer(); hud.handleEvents(events, 0); return silhouette(hud); }

test('overlapping contacts keep the strongest visible result in either order, even without color', () => {
  const glyphs = [glyph(hit), glyph(crit), glyph(kill)];
  assert.equal(new Set(glyphs).size, 3);
  for (const [weaker, stronger] of [[hit, crit], [hit, kill], [crit, kill]]) {
    assert.equal(glyph(weaker, stronger), glyph(stronger));
    assert.equal(glyph(stronger, weaker), glyph(stronger));
  }
});

test('lesser contacts do not extend a finisher and a new encounter starts at rest', () => {
  const hud = viewer();
  hud.handleEvents([kill], 0);
  for (let t = 19; t <= 133; t += 19) {
    hud.handleEvents([hit], t);
    assert.equal(silhouette(hud, t), glyph(kill));
  }
  assert.equal(silhouette(hud, 141), '', 'only 8 ms since the weaker hit');
  hud.handleEvents([crit], 141); assert.equal(silhouette(hud, 141), glyph(crit));
  hud.resetHitMark(); assert.equal(silhouette(hud, 141), ''); assert.equal(hud.spread, 0);
  hud.handleEvents([hit], 142); assert.equal(silhouette(hud, 142), glyph(hit));
});

test('a slow frame cannot shorten a fresh result or reject the next one at expiry', () => {
  const hud = viewer();
  assert.equal(silhouette(hud, 0), '');
  hud.handleEvents([kill], 100); // no frame drawn for the preceding 100 ms
  assert.equal(silhouette(hud, 100), glyph(kill));
  hud.handleEvents([hit], 200);
  assert.equal(silhouette(hud, 239.999), glyph(kill));
  hud.handleEvents([hit], 240); // dispatch happens before this frame's draw
  assert.equal(silhouette(hud, 240), glyph(hit));
  assert.equal(silhouette(hud, 380), '');
  hud.handleEvents([kill], 400);
  hud.handleEvents([hit], 1400); // gap exceeds the simulation's 100 ms frame cap
  assert.equal(silhouette(hud, 1400), glyph(hit));
  assert.equal(hud.spread, .25, 'only the fresh contact opens the spread');
});

test('opening a modal cancels existing camera trauma on its first frame and it stays gone on resume', () => {
  const scene = new Scene({}), hud = viewer();
  const raid = { player: { x: 10, z: 10 }, world: { raycast: () => 1 } }, input = { aimX: 10, aimZ: 9 };
  const step = (dt, frozen) => { settleCoveredFeedback(frozen, scene, hud); scene.updateCamera(raid, input, dt, 16 / 9); };
  const pos = () => [scene.cam.ex, scene.cam.ey, scene.cam.ez];
  const steady = () => [scene.cam.steady.ex, scene.cam.steady.ey, scene.cam.steady.ez];
  step(1 / 60, false); scene.kick(0.22); step(1 / 60, false);
  assert.ok(scene.cam.shake > 0 && scene.cam.shake < 0.22, 'the same impulse decays in play');
  hud.handleEvents([kill], 0);
  const anchor = steady();
  for (let i = 0; i < 120; i++) { step(0, true); assert.deepEqual(pos(), anchor); assert.equal(silhouette(hud), ''); assert.equal(hud.spread, 0); }
  step(1 / 60, false); assert.deepEqual(pos(), steady(), 'no delayed kick');
  assert.equal(silhouette(hud), '', 'no stale kill on resume');
  scene.kick(0.22);
  for (let i = 0; i < 9; i++) step(1 / 60, false);
  assert.equal(scene.cam.shake, 0, 'fresh impulses still expire under the active decay');
});

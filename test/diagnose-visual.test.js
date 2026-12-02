import test from 'node:test';
import assert from 'node:assert/strict';
import { Hud } from '../src/ui/hud.js';
import { settleCoveredFeedback } from '../src/ui/play-states.js';
import { Scene } from '../src/render/scene.js';

function viewer() { const hud = Object.create(Hud.prototype); hud.resetHitMark(); return hud; }
const hit = { t: 'hitmark' }, crit = { ...hit, crit: true }, kill = { ...hit, kill: true };
// Record the lines the canvas receives, deliberately ignoring all colors and stroke widths.
function silhouette(hud) {
  if (!hud.hitT) return '';
  const path = [], g = {};
  for (const op of ['beginPath', 'moveTo', 'lineTo', 'closePath', 'stroke']) g[op] = (...args) => path.push([op, ...args]);
  hud.drawHitMark(g, 0, 0);
  return JSON.stringify(path);
}
function glyph(...events) { const hud = viewer(); hud.handleEvents(events); return silhouette(hud); }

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
  hud.handleEvents([kill]);
  for (let i = 0; i < 7; i++) {
    hud.ageHitMark(0.019); hud.handleEvents([hit]);
    assert.equal(silhouette(hud), glyph(kill));
  }
  hud.ageHitMark(0.008); // 141 ms from the kill; only 8 ms from the last lesser contact.
  assert.equal(silhouette(hud), '');
  hud.handleEvents([crit]); assert.equal(silhouette(hud), glyph(crit));
  hud.resetHitMark(); assert.equal(silhouette(hud), ''); assert.equal(hud.spread, 0);
  hud.handleEvents([hit]); assert.equal(silhouette(hud), glyph(hit));
});

test('opening a modal cancels existing camera trauma on its first frame and it stays gone on resume', () => {
  const scene = new Scene({}), hud = viewer();
  const raid = { player: { x: 10, z: 10 }, world: { raycast: () => 1 } }, input = { aimX: 10, aimZ: 9 };
  const step = (dt, frozen) => { settleCoveredFeedback(frozen, scene, hud); scene.updateCamera(raid, input, dt, 16 / 9); };
  const pos = () => [scene.cam.ex, scene.cam.ey, scene.cam.ez];
  const steady = () => [scene.cam.steady.ex, scene.cam.steady.ey, scene.cam.steady.ez];
  step(1 / 60, false); scene.kick(0.22); step(1 / 60, false);
  assert.ok(scene.cam.shake > 0 && scene.cam.shake < 0.22, 'the same impulse decays in play');
  hud.handleEvents([kill]);
  const anchor = steady();
  for (let i = 0; i < 120; i++) { step(0, true); assert.deepEqual(pos(), anchor); assert.equal(silhouette(hud), ''); assert.equal(hud.spread, 0); }
  step(1 / 60, false); assert.deepEqual(pos(), steady(), 'no delayed kick');
  assert.equal(silhouette(hud), '', 'no stale kill on resume');
  scene.kick(0.22);
  for (let i = 0; i < 9; i++) step(1 / 60, false);
  assert.equal(scene.cam.shake, 0, 'fresh impulses still expire under the active decay');
});

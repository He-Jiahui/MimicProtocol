import test from 'node:test';
import assert from 'node:assert/strict';
import { Hud } from '../src/ui/hud.js';
import { settleCoveredFeedback } from '../src/ui/play-states.js';
import { Scene } from '../src/render/scene.js';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { INST_FLOATS } from '../src/sim/emit.js';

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

// Read the instance stream consumed by the GPU, including emissions and transforms.
const walker = { id: 17, kind: 'walker', state: 'hunt', face: 0, x: 0, z: 0, animT: 0, look: 1 };
const contact = { t: 'hit', id: walker.id, x: 0, z: 0, dx: 0, dz: 1, col: [1, .3, .6] };
function bodyTrace(scene, e = walker, fall = 0, time = 1) {
  scene.advanceHits(0); scene.counts.fill(0); scene.ns = 0;
  scene.drawEnemy(e, time, fall);
  return scene.counts.flatMap((n, shape) => Array.from({ length: n }, (_, i) => scene.dyn[shape].slice(i * INST_FLOATS, (i + 1) * INST_FLOATS)));
}
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} vs ${b}`);
function checkMix(before, after, level) {
  assert.ok(before.length > 1); assert.equal(after.length, before.length);
  before.forEach((row, i) => [.92, .9, .86].forEach((warm, j) => close(after[i][12 + j], row[12 + j] + level * (warm - row[12 + j]))));
}

test('a DoT tick with simulation hitFlash leaves the whole hostile draw at rest', () => {
  const s = new Scene({}), rest = bodyTrace(s);
  s.handleEvents([{ t: 'dmg', amount: 2, dot: true, x: 0, z: 0 }]);
  assert.deepEqual(bodyTrace(s, { ...walker, hitFlash: .12 }), rest);
});

test('body contact mixes every material at .55 or .70, preserves emission, and expires by 180 ms', () => {
  for (const [fields, level] of [[{}, .55], [{ type: 'skill' }, .7], [{ m2: true }, .7], [{ big: true }, .7],
    [{ proc: true, type: 'skill', big: true }, .55], [{ type: 'summon', m2: true, big: true }, .55]]) {
    const s = new Scene({}), rest = bodyTrace(s);
    s.handleEvents([{ ...contact, ...fields }]);
    const lit = bodyTrace(s);
    checkMix(rest, lit, level);
    lit.forEach((row, i) => assert.equal(row[7], rest[i][7])); // tint itself adds no emission
    assert.deepEqual(bodyTrace(s, { ...walker, id: 18 }), bodyTrace(new Scene({}), { ...walker, id: 18 }));
    s.advanceHits(.179); assert.ok(s.hits.has(walker.id));
    s.advanceHits(.001); assert.equal(s.hits.size, 0); assert.deepEqual(bodyTrace(s), rest);
  }
});

test('civilians, disguises, revealing flicker and fallen bodies keep their drawing trace', () => {
  const before = new Scene({}), after = new Scene({}); after.handleEvents([contact]);
  for (const state of ['civ', 'disguised', 'suspicious', 'flee', 'patient', 'revealing']) {
    const e = { ...walker, isMimic: true, state, wasDisguised: true, hitFlash: .12 };
    for (const t of [0, .12, .24, .36]) assert.deepEqual(bodyTrace(after, e, 0, t), bodyTrace(before, e, 0, t));
  }
  assert.deepEqual(bodyTrace(after, walker, .3), bodyTrace(before, walker, .3));
});

test('contacts at 0, 70 and 140 ms sustain one glow without raising its starting rank', () => {
  const s = new Scene({}), rest = bodyTrace(s);
  for (let ms = 0; ms <= 210; ms++) {
    if (ms) s.advanceHits(.001);
    if (ms === 0 || ms === 70 || ms === 140) s.handleEvents([{ ...contact, big: ms === 70 }]);
    const mix = (bodyTrace(s)[0][12] - rest[0][12]) / (.92 - rest[0][12]);
    assert.ok(mix >= .55 / 2 && mix <= .550001, `mix ${mix} at ${ms} ms`);
  }
  s.advanceHits(.11); assert.deepEqual(bodyTrace(s), rest);
});

test('contact rolls away from either flank within the mass cap; steady halves tint and removes roll', () => {
  for (const [heavy, cap] of [[false, .2], [true, .07]]) for (const dz of [-1, 1]) for (const steady of [false, true]) {
    const s = new Scene({}); s.opts.steady = steady;
    const rest = bodyTrace(s); s.handleEvents([{ ...contact, dz, heavy }]); checkMix(rest, bodyTrace(s, { ...walker, hitFlash: .12 }), steady ? .275 : .55);
    const pitch = Math.atan2(s.U[0], s.U[1]), roll = Math.asin(s.U[2]);
    assert.ok(pitch < 0); assert.ok(Math.hypot(pitch, roll) <= cap + 1e-8);
    close(roll, steady ? 0 : dz * -pitch);
  }
});


test('live draw ages earlier hits before presenting a fresh contact, even across a 100 ms frame', () => {
  const r = new Raid({ world: generateWorld(515, { annex: true }), mode: 'sandbox' }), p = r.player;
  const e = r.spawnEnemy('walker', p.x + 3, p.z, { state: 'hunt' }); e.face = 0;
  const s = new Scene({ globals: new Float32Array(8192), post: new Float32Array(16), opts: {}, height: 720 });
  const draw = dt => s.build(r, { aimX: e.x, aimZ: e.z }, dt, 16 / 9);
  draw(0);
  let observed;
  s.drawEnemy = (body, time, ...args) => {
    const start = s.counts.slice(); Scene.prototype.drawEnemy.call(s, body, time, ...args);
    if (body.id === e.id) observed = s.counts.flatMap((n, shape) => Array.from({ length: n - start[shape] }, (_, i) =>
      s.dyn[shape].slice((start[shape] + i) * INST_FLOATS, (start[shape] + i + 1) * INST_FLOATS)));
  };
  r.playerHit(e, 1, 'ballistic', { noCrit: true }); s.handleEvents(r.events); draw(.1);
  const immediate = new Scene({}); immediate.handleEvents(r.events);
  const expected = bodyTrace(immediate, e, 0, s.time);
  assert.deepEqual(observed.map(row => row[7]), expected.map(row => row[7]), 'native emission on the first visible frame');
  assert.equal(s.hits.get(e.id).t, 0);
  draw(.08);
  r.events.length = 0; r.playerHit(e, 1, 'skill', { noCrit: true }); s.handleEvents(r.events); draw(.06);
  assert.equal(s.hits.get(e.id).level, .70, 'a stronger contact 140 ms later starts a new burst');
  draw(.1); draw(.08); assert.equal(s.hits.has(e.id), false);
});

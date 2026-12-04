import test from 'node:test';
import assert from 'node:assert/strict';
import { Hud } from '../src/ui/hud.js';
import { settleCoveredFeedback } from '../src/ui/play-states.js';

// Exercise the event consumer and canvas together. Clock jumps become a single overlay dt.
function fixture(t) {
  const previous = globalThis.window;
  globalThis.window = { devicePixelRatio: 1 };
  t.after(() => { if (previous === undefined) delete globalThis.window; else globalThis.window = previous; });
  let now = 0, last = 0;
  t.mock.method(performance, 'now', () => now);
  const state = { covered: false, project: true };
  const hud = Object.assign(Object.create(Hud.prototype), { nums: [], arcs: [], scr: [], reducedMotion: { matches: false },
    root: { classList: { contains: () => state.covered } }, overlay: { width: 800, height: 600, clientWidth: 800, clientHeight: 600 } });
  hud.resetHitMark();
  const scene = { cam: {}, gy: () => 0, settleCamera() {}, toScreen(x, y, z, w, h, out) { out[0] = x; out[1] = y; return state.project; } };
  const raid = { mode: 'tutorial', time: 0, pickups: [], acc: { scans: new Map() }, player: { classId: 'rifleman', x: 0, z: 0 }, summons: [], enemies: [] };
  function paint() {
    const paths = [], labels = [], ink = []; let path = [], alpha = 1, font, color;
    hud.ctx = new Proxy({}, { get: (_, key) => (...v) => {
      if (key === 'beginPath') path = [];
      if (['moveTo','lineTo','arc','closePath'].includes(key)) path.push([key,...v]);
      if (key === 'stroke') paths.push(path);
      if (key === 'fillText') { labels.push([...v, alpha]); ink.push({ text: v[0], font, color }); }
    }, set: (_, key, val) => { if (key === 'globalAlpha') alpha = val;
      if (key === 'font') font = val;
      if (key === 'fillStyle') color = val; return true; } });
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    settleCoveredFeedback(state.covered, scene, hud);
    hud.drawOverlay(raid, scene, state.covered ? 0 : dt, { ndcX: 0, ndcY: 0, sim: {} }, false);
    return { paths, labels, ink, radius: paths.find(p => p[0]?.[0] === 'arc' && p[0][1] === 400)?.[0][3] };
  }
  return { hud, state, scene, raid, paint, clock: (v, seek = false) => { now = v; if (seek) last = v; }, emit: (...events) => hud.handleEvents(events) };
}

const hit = { t:'hitmark' }, crit = { ...hit, crit:true }, kill = { ...hit, kill:true };

test('confirmed contact, critical and kill retain one distinct highest-priority shape for 140 ms', t => {
  const { scene, hud, paint, emit, clock } = fixture(t);
  for (const shoulder of [false, true]) {
    const start = shoulder ? 1000 : 0; clock(start, true);
    scene.cam.shoulder = shoulder;
    function shape(...events) { hud.resetHitMark(); emit(...events); return paint().paths.at(-1); }
    const ordinary = shape(hit), critical = shape(crit), finisher = shape(kill);
    assert.equal(new Set([ordinary, critical, finisher].map(p => JSON.stringify(p))).size, 3);
    for (const [low, high, expected] of [[hit, crit, critical], [crit, kill, finisher], [hit, kill, finisher]]) {
      assert.deepEqual(shape(low, high), expected); assert.deepEqual(shape(high, low), expected);
    }
    shape(kill);
    for (let i = 1; i <= 7; i++) { clock(start + i * 19); emit(hit); assert.deepEqual(paint().paths.at(-1), finisher); }
    clock(start + 140); assert.notDeepEqual(paint().paths.at(-1), finisher, 'weaker hits did not prolong the kill');
    emit(hit); assert.deepEqual(paint().paths.at(-1), ordinary);
  }
});

test('a burst settles in 220 ms; covering it cancels the mark and kick without changing movement stance', t => {
  const { state, hud, raid, paint, emit, clock } = fixture(t);
  const base = paint().radius; assert.equal(base, 9);
  emit(hit, hit, hit, hit); assert.equal(paint().radius, base + 9);
  clock(110); assert.ok(Math.abs(paint().radius - (base + (1 - 0.11 * 2.2) * 9)) < 1e-9);
  clock(110 + 1000 / 2.2); assert.equal(paint().radius, base);
  emit(kill); const mark = paint().paths.at(-1);
  state.covered = true; const covered = paint(); assert.equal(covered.radius, base); assert.notDeepEqual(covered.paths.at(-1), mark);
  state.covered = false; assert.deepEqual(paint(), covered, 'uncovering cannot resume the old cue');
  raid.player.moving = true; hud.reducedMotion.matches = true; emit(kill);
  assert.equal(paint().radius, base + 3, 'movement state is retained without decorative opening');
  assert.deepEqual(paint().paths.at(-1), mark, 'the kill remains legible without motion');
});

test('damage text rests by 200 ms, fades only on exit, and a nonprojectable bearing still expires', t => {
  const { hud, state, paint, emit, clock } = fixture(t);
  const damage = { t: 'dmg', x: 10, z: 0, h: 2, amount: 7 };
  emit(damage, { t: 'hurt', angle: 0 });
  const label = () => paint().labels.find(([v]) => v === '7');
  assert.ok(paint().paths.some(p => p[0]?.[3] === 62), 'a fresh hurt event shows its bearing');
  assert.deepEqual(label().slice(2), [2, 1]); clock(100); assert.deepEqual(label().slice(2), [2.25, 1]);
  clock(200); assert.deepEqual(label().slice(2), [2.5, 1]); clock(630); assert.deepEqual(label().slice(2), [2.5, 1]);
  clock(690); { const got = label().slice(2); assert.equal(got[0], 2.5); assert.ok(Math.abs(got[1] - 0.5) < 1e-9); } clock(750); assert.equal(label(), undefined);
  state.project = false; clock(900); paint(); assert.equal(hud.arcs.length, 0);
  state.project = true; assert.ok(!paint().paths.some(p => p[0]?.[3] === 62), 'no old bearing reappears');
  hud.reducedMotion.matches = true; emit(damage); clock(1590); assert.deepEqual(label().slice(2), [2, 1]);
  clock(1650); assert.equal(label(), undefined);
});

const round = (id, amount, extra) => ({ t: 'dmg', x: 5, z: 0, h: 2, id, amount, ...extra });
const fontPx = mark => Number(mark.font.match(/([\d.]+)px/)[1]);

test('three rounds sum on their body and retain the middle critical at the canvas', t => {
  const { emit, paint, clock } = fixture(t);
  emit(round(0, 4.4)); clock(45); paint(); emit(round(7, 6), round(0, 5.4, { crit: true }));
  clock(110); paint(); emit(round(0, 3.4));
  const { ink } = paint();
  assert.deepEqual(ink.map(m => [m.text, m.color]), [['6', '#ffffff'], ['13', '#ffd76a']]);
  assert.equal(fontPx(ink[1]), 17, 'round once after adding; a merge does not restart the pop');
});

test('the same body joins at a 120 ms gap but splits after it; absent IDs never join', t => {
  const { emit, paint, clock, hud } = fixture(t);
  emit(round(1, 3)); clock(120); paint(); emit(round(1, 5));
  clock(241); paint(); emit(round(1, 7), round(undefined, 1), round(undefined, 1));
  assert.deepEqual(hud.nums.map(n => n.amount), [8, 7, 1, 1]);
});

test('damage type eases to its resting size at 90 ms; reduced motion holds size, position and opacity', t => {
  const { emit, paint, clock, hud } = fixture(t);
  for (const still of [false, true]) {
    const start = still ? 1000 : 0;
    hud.reducedMotion.matches = still; clock(start, true); emit(round(1, 9));
    const samples = [0, 45, 90, 200, 690, 750].map(ms => {
      clock(start + ms); const { ink, labels } = paint();
      const mark = ink.find(m => m.text === '9');
      return mark && [fontPx(mark) / 13, ...labels.find(([v]) => v === '9').slice(2)];
    });
    assert.equal(samples[5], undefined);
    if (still) for (const at of samples.slice(0, 5)) assert.deepEqual(at, [1, 2, 1]);
    else {
      assert.ok(Math.abs(samples[0][0] - 1.2) < 1e-9);
      assert.ok(samples[1][0] > 1 && samples[1][0] < 1.2);
      assert.deepEqual(samples[2].slice(0, 1), [1]); assert.equal(samples[4][0], 1);
    }
  }
});

test('dots, credits and item pairs keep their own grouping and ink beside ordinary rounds', t => {
  const { emit, paint, clock } = fixture(t);
  const dot = { dot: true }, item = { itemPair: 0, targetId: 1 };
  const credit = { t: 'credits', id: 1, x: 5, z: 0, amount: 2 };
  emit(round(1, 20), round(1, 3, dot), round(1, 4, dot), round(1, 1, { ...dot, x: 10 }),
    credit, credit, round(1, 8, item), round(1, 3), round(1, 2, item), round(2, 5, {guard:true}));
  clock(150);
  const { ink } = paint();
  assert.deepEqual(ink.map(m => [m.text, m.color, fontPx(m)]), [
    ['5', '#9eaabd', 13], ['10', '#ffffff', 13], ['+2', '#7fe9ff', 11], ['+2', '#7fe9ff', 11],
    ['1', '#a8ff7a', 11], ['7', '#a8ff7a', 11], ['23', '#ffffff', 13],
  ]);
});

test('the shared floating-label pool retains only its newest 60 entries', t => {
  const { emit, hud } = fixture(t);
  for (let id = 1; id <= 60; id++) emit(round(id, id));
  emit({ t: 'credits', x: 0, z: 0, amount: 8 }, { t: 'dodged' }, round(61, 61));
  assert.equal(hud.nums.length, 60); assert.equal(hud.nums[0].amount, 4);
  assert.equal(hud.nums.at(-1).amount, 61);
});

test('a newly delivered number gets the full 90 ms pop after a long preceding frame', t => {
  const { clock, emit, paint } = fixture(t);
  paint(); clock(100); emit(round(1, 9));
  const size = () => fontPx(paint().ink.find(m => m.text === '9'));
  assert.ok(Math.abs(size() - 15.6) < 1e-9);
  clock(145); assert.ok(Math.abs(size() - 14.3) < 1e-9);
  clock(190); assert.equal(size(), 13);
});

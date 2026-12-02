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
    const paths = [], labels = []; let path = [], alpha = 1;
    hud.ctx = new Proxy({}, { get: (_, key) => (...v) => {
      if (key === 'beginPath') path = [];
      if (['moveTo','lineTo','arc','closePath'].includes(key)) path.push([key,...v]);
      if (key === 'stroke') paths.push(path);
      if (key === 'fillText') labels.push([...v, alpha]);
    }, set: (_, key, val) => { if (key === 'globalAlpha') alpha = val; return true; } });
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    settleCoveredFeedback(state.covered, scene, hud);
    hud.drawOverlay(raid, scene, state.covered ? 0 : dt, { ndcX: 0, ndcY: 0, sim: {} }, false);
    return { paths, labels, radius: paths.find(p => p[0]?.[0] === 'arc' && p[0][1] === 400)?.[0][3] };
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

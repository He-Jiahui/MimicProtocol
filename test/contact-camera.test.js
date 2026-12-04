import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../src/render/scene.js';
import { settleCoveredFeedback } from '../src/ui/play-states.js';

// A fixed world landmark measures what is drawn, independently of how the spring is stored.
function rig(mode = 'top', width = 960, height = 540) {
  const raid = { player: { x: 0, z: 0 }, enemies: [], projectiles: [], world: { size: 64, raycast: () => 1 } };
  const scene = new Scene({ canvas: { clientWidth: width, clientHeight: height }, width: width * 2, height: height * 2 });
  scene.bindRaid(raid);
  Object.assign(scene.cam, { mode, blend: +(mode === 'shoulder'), yaw: .53 });
  const frame = dt => scene.updateCamera(raid, {}, dt, width / height);
  const point = () => { const p = []; assert.ok(scene.toScreen(0, 1, -2, width, height, p)); return p; };
  frame(0);
  const origin = point();
  // Camera motion points opposite to the apparent motion of the stationary landmark.
  const offset = () => { const p = point(); return [origin[0] - p[0], origin[1] - p[1]]; };
  const sample = dt => { frame(dt); return Math.hypot(...offset()); };
  const feed = events => scene.handleEvents(events);
  return { scene, raid, feed, offset, sample };
}
const close = (value, expected) => assert.ok(Math.abs(value - expected) < .001, `${value} vs ${expected}`);
function contact(fields = {}, { id = 17, dx = 1, dz = 0, kill, kind = 'walker' } = {}) {
  const hit = { t: 'hit', id, x: 3, z: -2, dx, dz, big: !!fields.crit, type: 'melee' };
  return [hit, ...(kill === undefined ? [] : [{ t: 'kill', x: 3, z: -2, big: true, elite: kill, body: { id, kind } }]),
    { t: 'hitmark', id, type: 'melee', source: 'Three-Strike Combo', kill: kill !== undefined, ...fields }];
}

test('the drawn kick follows the projected attacker-to-body bearing within one degree in both views', () => {
  for (const [mode, w, h] of [['top', 960, 540], ['shoulder', 390, 844]]) {
    const r = rig(mode, w, h), { right, up } = r.scene.cam.steady;
    const dx = -.6, dz = .8, x = right[0] * dx + right[2] * dz, y = -(up[0] * dx + up[2] * dz);
    const [hit, mark] = contact({ m2: true }, { dx, dz });
    r.feed([hit, { ...hit, id: 18, dx: 1, dz: 0 }, mark]);
    const peak = r.sample(0), [ox, oy] = r.offset();
    assert.ok(peak > 0 && peak <= 2.001);
    const error = Math.abs(Math.atan2(ox * y - oy * x, ox * x + oy * y));
    assert.ok(error <= Math.PI / 180, `${mode}: ${error * 180 / Math.PI} degrees`);
  }
});

test('a miss and ordinary, proc and summon contacts are quiet; the confirmed Blade finisher earns 1.2 CSS px', () => {
  const r = rig();
  for (const events of [[], contact(), contact({ type: 'summon', crit: true }), contact({ type: 'skill', proc: true, m2: true, crit: true }),
    contact({ finisher: true }).slice(0, 1), contact({}, { kill: false })]) {
    r.feed(events); close(r.sample(0), 0); assert.equal(r.scene.cam.shake, 0);
  }
  r.feed(contact({ finisher: true })); close(r.sample(.016), 1.2);
});

test('a crit, M2 and skill each peak at 2 CSS px and return monotonically to exact rest at 90 ms', () => {
  for (const fields of [{ crit: true }, { m2: true }, { type: 'skill' }]) {
    const r = rig(); r.scene.opts.shake = 1.5;
    r.feed(contact(fields)); close(r.sample(0), 2);
    let last = 2;
    for (let i = 1; i < 9; i++) { const px = r.sample(.010); assert.ok(px > 0 && px < last); last = px; }
    assert.equal(r.sample(.010), 0);
  }
});

test('four simultaneous elite kills have the direction and strength of just the first body', () => {
  const r = rig(), one = rig();
  const victims = [0, 1, 2, 3].map(i => contact({ crit: true }, { id: 10 + i, dx: i ? -1 : 1, kill: true }));
  one.feed(victims[0]); r.feed(victims.flat());
  close(r.sample(0), 4); close(one.sample(0), 4);
  for (const dt of [0, .016, .033, .041]) { r.sample(dt); one.sample(dt); assert.deepEqual(r.offset(), one.offset()); }
  assert.equal(r.sample(0), 0);
});

test('an elite death without a hitmark uses its own kill position; a boss defeat stays inside rank 4', () => {
  for (const [kind, px] of [['walker', 4], ['matron', 7]]) {
    const r = rig(); r.feed([{ t: 'kill', x: -5, z: 0, elite: true, big: true, body: { id: 6, kind } }]);
    close(r.sample(0), px); close(r.offset()[0], -px); close(r.sample(.09), 0);
  }
});

test('inside 100 ms the maximum wins without restarting the spring; the next window is independent', () => {
  const r = rig(), control = rig(); control.feed(contact({}, { kill: true })); control.sample(0);
  r.feed(contact({ m2: true })); r.sample(0);
  r.feed(contact({ source: 'stronger' }, { kill: true })); close(r.sample(.04), control.sample(.04));
  r.feed(contact({ m2: true, source: 'weaker' })); close(r.sample(.059), 0);
  r.feed(contact({ m2: true, source: 'new window' })); close(r.sample(.001), 2);
});

test('Barrage rounds and Shearwake pulses share one kick per source per 500 ms, including lethal rounds', () => {
  const r = rig();
  const cast = (source, lethal = false) => contact({ source, crit: true }, lethal ? { kill: true } : {});
  r.feed(cast('Suppressive Barrage')); close(r.sample(0), 2);
  r.feed(cast('Suppressive Barrage', true)); close(r.sample(.15), 0);
  r.feed(cast('Shearwake')); close(r.sample(0), 2);
  r.feed(cast('Shearwake')); close(r.sample(.349), 0);
  r.feed(cast('Suppressive Barrage')); close(r.sample(0), 0);
  r.feed(cast('Suppressive Barrage')); close(r.sample(.001), 2);
});

test('aimPoint and its steady frame are identical throughout a directed kick in top and shoulder view', () => {
  for (const mode of ['top', 'shoulder']) {
    const r = rig(mode), still = rig(mode); r.feed(contact({ crit: true }));
    for (const dt of [0, .025, .065]) {
      const px = r.sample(dt); still.sample(dt); if (!dt) assert.ok(px > .1);
      assert.deepEqual(r.scene.cam.steady, still.scene.cam.steady);
      for (const [x, y] of [[0, 0], [.4, -.3], [-.8, .6]]) assert.deepEqual(r.scene.aimPoint(x, y, r.raid), still.scene.aimPoint(x, y, still.raid));
    }
  }
});

test('cover and zero shake discard both drawn and queued contact; neither replays on resume', () => {
  for (const cover of [true, false]) {
    const r = rig(); r.scene.opts.shake = .5; r.feed(contact({ m2: true })); close(r.sample(.016), 1);
    r.feed(contact({}, { kill: true }));
    if (cover) settleCoveredFeedback(true, r.scene, { resetHitMark() {} });
    else { r.scene.opts.shake = 0; r.feed(contact({ crit: true })); }
    close(r.sample(0), 0); r.scene.opts.shake = 1; close(r.sample(.016), 0);
  }
});

test('a confirmed mark without a C1 hit still locates an apparent body by id, including a removed casualty', () => {
  const r = rig(); r.raid.enemies.push({ id: 31, x: -4, z: 0 }, { id: 32, x: 4, z: 0 });
  const mark = { t: 'hitmark', id: 31, crit: true, source: 'Burst Rifle' };
  r.feed([mark]); r.sample(0); close(r.offset()[0], -2);
  r.raid.enemies.length = 0;
  r.feed([{ t: 'kill', x: 5, z: 0, body: { id: 31, kind: 'civ' } }, { ...mark, kill: true }]);
  r.sample(.5); close(r.offset()[0], 2);
  r.feed([mark]); close(r.sample(.5), 0);
});

test('settling a kick cannot give its source another onset before 500 ms', () => {
  const r = rig(); r.feed(contact({ m2: true })); close(r.sample(0), 2);
  r.scene.settleCamera(); r.feed(contact({ m2: true })); close(r.sample(.25), 0);
  r.feed(contact({ m2: true })); close(r.sample(.25), 2);
});

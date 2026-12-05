import test from 'node:test';
import assert from 'node:assert/strict';
import { gateState, orientationController } from '../src/ui/orientation.js';

const phone = { coarse: true, portrait: true, platform: 'android' };

for (const state of ['title', 'hub', 'raid', 'range', 'tutorial', 'prologue', 'debrief', 'endCard', 'settings', 'cutscene']) {
  test(`portrait touch owns the screen in ${state}`, () => {
    const gate = gateState({ ...phone, state });
    assert.equal(gate.visible, true);
    assert.equal(gate.pause, ['raid', 'range'].includes(state));
    assert.equal(gate.retry, true);
  });
}

test('the loader, fatal plate, landscape and fine-pointer desktop keep their own screens', () => {
  for (const override of [{ state: 'boot' }, { state: 'fatal' }, { portrait: false }, { coarse: false }]) {
    assert.deepEqual(gateState({ ...phone, state: 'raid', ...override }), { visible: false, pause: false, retry: false, iphoneHint: false });
  }
});

test('iPhone gets the orientation lock hint; iPad and generic touch devices still get the plate', () => {
  for (const platform of ['iphone', 'ipad', 'other']) {
    const g = gateState({ ...phone, state: 'title', platform });
    assert.equal(g.visible, true);
    assert.equal(g.iphoneHint, platform === 'iphone');
    assert.equal(g.retry, false);
  }
});

const tap = { isTrusted: true, pointerType: 'touch', detail: 1, target: { closest: () => null } };

function fixture(overrides = {}) {
  const state = { ...phone, state: 'title', paused: false, ...overrides }, calls = [];
  const root = { async requestFullscreen() { calls.push('fullscreen'); doc.fullscreenElement = root; } };
  const doc = { documentElement: root, fullscreenElement: null, async exitFullscreen() { calls.push('exit'); this.fullscreenElement = null; } };
  const orientation = { async lock(value) { calls.push(value); } };
  const controller = orientationController({ read: () => state, doc, orientation, setPaused(on) { calls.push(on); state.paused = on; } });
  return { controller, state, calls, root, doc, orientation };
}

test('moving from a gated title into a raid or range pauses once; rotating never resumes', () => {
  for (const mode of ['raid', 'range']) {
    const { controller, state, calls } = fixture();
    controller.sync(); state.state = mode; controller.sync(); controller.sync();
    state.portrait = false; controller.sync();
    assert.deepEqual(calls, [true]);
    assert.equal(state.paused, true);
  }
});

test('first touch tap requests fullscreen in the gesture, then landscape; no second automatic request', async () => {
  const { controller, calls } = fixture({ portrait: false });
  const first = controller.onTap(tap);
  assert.deepEqual(calls, ['fullscreen']);
  await first; await controller.onTap(tap);
  assert.deepEqual(calls, ['fullscreen', 'landscape']);
});

test('a refused lock leaves portrait gated; an explicit retry in fullscreen retries only the lock', async () => {
  const { controller, orientation, calls } = fixture();
  orientation.lock = async value => { calls.push(value); throw Error('not allowed'); };
  await controller.onTap(tap);
  assert.equal(controller.sync().visible, true);
  await controller.enterFullscreen();
  assert.deepEqual(calls, ['fullscreen', 'landscape', 'landscape']);
  assert.equal(controller.sync().visible, true);
});

test('fullscreen refusal does not lock prematurely or strand a later Settings retry', async () => {
  const { controller, root, calls } = fixture();
  const accept = root.requestFullscreen;
  root.requestFullscreen = () => { calls.push('denied'); throw Error('denied'); };
  await controller.onTap(tap); assert.equal(controller.sync().visible, true);
  root.requestFullscreen = accept;
  await controller.onTap(tap); assert.deepEqual(calls, ['denied']);
  await controller.enterFullscreen(); await controller.exitFullscreen();
  assert.deepEqual(calls, ['denied', 'fullscreen', 'landscape', 'exit']);
});

test('unsupported fullscreen, iPhone, unverified iPad and desktop never request fullscreen or lock', async () => {
  for (const options of [{ platform: 'iphone' }, { platform: 'ipad' }, { coarse: false }, { unsupported: true }]) {
    const { controller, calls, root } = fixture(options);
    if (options.unsupported) delete root.requestFullscreen;
    assert.equal(controller.canFullscreen(), false);
    await controller.onTap(tap); await controller.enterFullscreen();
    assert.deepEqual(calls, []);
  }
});

test('the first eligible tap works in navigation, direct raid and range; other inputs leave the attempt available', async () => {
  for (const mode of ['title', 'hub', 'raid', 'range']) {
    const { controller, state, calls, doc } = fixture({ state: 'boot' });
    for (const screen of ['boot', 'fatal']) { state.state = screen; await controller.onTap(tap); }
    state.state = mode;
    doc.defaultView = { navigator: { userActivation: { isActive: false } } };
    await controller.onTap(tap);
    doc.defaultView.navigator.userActivation.isActive = true;
    for (const override of [{ isTrusted: false }, { detail: 0 }, { pointerType: 'mouse' },
      { pointerType: '', sourceCapabilities: { firesTouchEvents: false } }, { target: { closest: () => ({}) } }]) {
      await controller.onTap({ ...tap, ...override });
    }
    assert.deepEqual(calls, []);
    await controller.onTap({ ...tap, pointerType: undefined, sourceCapabilities: { firesTouchEvents: true } });
    assert.deepEqual(calls, ['fullscreen', 'landscape']);
  }
});

test('manual fullscreen followed by exit is respected; policy denial leaves the ordinary viewport usable', async () => {
  const { controller, calls, doc } = fixture({ portrait: false });
  doc.fullscreenEnabled = false;
  await controller.onTap(tap);
  assert.equal(controller.sync().visible, false);
  assert.deepEqual(calls, []);
  doc.fullscreenEnabled = true;
  await controller.enterFullscreen(); await controller.exitFullscreen(); await controller.onTap(tap);
  assert.deepEqual(calls, ['fullscreen', 'landscape', 'exit']);
});

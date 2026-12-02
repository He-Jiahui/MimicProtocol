import test from 'node:test';
import assert from 'node:assert/strict';
import { UI_RECIPES, uiMotionProfile, playUiMotion, cancelUiAccents, cancelUiMotion } from '../src/ui/choreography.js';

const validate = uiMotionProfile.validate;
const score = (...tracks) => ({ profile: 'ui', frequency: 'occasional', tracks });
const root = (channel, ms) => ({ target: 'surface', channel, ms });
const children = (stepMs, limit, channel = 'ink') => ({ target: 'accents', channel, ms: 200, stepMs, limit });

test('UI editor slot admits shipped scores and exact timing boundaries; rejects timing, ownership and input violations', () => {
  for (const s of [...Object.values(UI_RECIPES), score(root('enter', 200)), score(root('exit', 150)),
    score(root('ink', 200)), score(root('ink', 300)), score(children(20, 6)), score(children(40, 3))])
    assert.deepEqual(validate(s), []);
  for (const s of [score(root('enter', 201)), score(root('exit', 151)), score(root('ink', 199)), score(root('ink', 301)),
    score(root('ink', NaN)), score(children(19, 2)), score(children(41, 2)), score(children(20, 17)), score(children(20, 7)),
    score(root('enter', 120), root('enter', 160)), score(children(20, 2, 'enter')), score(root('inert', 100)),
    { ...score(children(20, 2)), frequency: 'frequent' }, { ...score(), profile: 'quest' },
    score({ ...root('enter', 100), iterations: Infinity }), { ...score(), inputAtMs: 100 }])
    assert.ok(validate(s).length > 0, JSON.stringify(s));
});

// A deliberately unfinished animation clock: control ownership must never depend on finish.
function rig() {
  const events = new EventTarget(), calls = [], accents = [];
  const view = { matchMedia: () => events };
  function animate(frames, timing) {
    const record = { frames, ...timing, target: this, cancelled: false };
    calls.push(record);
    return { finished: new Promise(() => {}), cancel() { record.cancelled = true; } };
  }
  const plate = { animate, contains: el => accents.includes(el), ownerDocument: { defaultView: view } };
  for (let i = 0; i < 20; i++) accents.push({ animate });
  return { events, calls, accents, plate };
}

test('reward clock keeps one readable plate; extra glyphs stay at rest and cancellation is synchronous', () => {
  const { plate, calls, accents } = rig();
  playUiMotion(plate, 'reward', { accents });
  assert.equal(calls.filter(c => c.target === plate).length, 1);
  assert.deepEqual(calls.map(c => [c.delay, c.duration]), [[0, 160], [0, 200], [24, 200], [48, 200], [72, 200]]);
  assert.ok(calls.every(c => c.fill === 'none' && c.iterations === 1));
  cancelUiAccents(plate);
  assert.deepEqual(calls.map(c => c.cancelled), [false, true, true, true, true], 'changing the choice keeps the original plate only');
  cancelUiMotion(plate);
  assert.ok(calls.every(c => c.cancelled));
});

test('changing reduced motion during a reveal drops all tracks; subsequent surfaces start in the resting state', () => {
  const { plate, calls, accents, events } = rig();
  playUiMotion(plate, 'reward', { accents });
  events.matches = true;
  events.dispatchEvent(new Event('change'));
  assert.ok(calls.every(c => c.cancelled));
  const n = calls.length;
  playUiMotion(plate, 'reward', { accents });
  assert.equal(calls.length, n);
  assert.doesNotThrow(() => playUiMotion({}, 'panel'));
});

test('an exit cannot leave child ink running after the 150 ms close budget, even with zero stagger', () => {
  const { plate, calls, accents } = rig();
  for (const draft of [score(root('exit', 150), children(24, 4)), score(children(0, 1), root('exit', 0))])
    assert.ok(uiMotionProfile.preview(plate, draft, { accents }).length);
  assert.equal(calls.length, 0);
  assert.deepEqual(uiMotionProfile.preview(plate, score(root('exit', 150))), []);
  assert.deepEqual(calls.map(c => [c.delay, c.duration]), [[0, 150]]);
});

test('editor can preview a valid draft; an invalid edit leaves the last preview intact', () => {
  const { plate, calls } = rig();
  assert.deepEqual(uiMotionProfile.preview(plate, score(root('enter', 190))), []);
  assert.ok(uiMotionProfile.preview(plate, score(root('enter', 201))).length);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].duration, 190);
  assert.equal(calls[0].cancelled, false);
});

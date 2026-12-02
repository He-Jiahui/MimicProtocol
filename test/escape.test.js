// Escape takes away the layer on top (ui/escape.js). main.js asks this one function in the
// hall and in a raid, so the order below is the order the key works in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escapeAction } from '../src/ui/escape.js';

test('Escape in a raid: pause sheet, then the Margin Clerk counter, then the map, then the bag, else pause', () => {
  const raid = (s) => escapeAction({ state: 'raid', paused: false, stall: false, map: false, bag: false, ...s });
  assert.equal(raid({}), 'pause');
  assert.equal(raid({ map: true }), 'closeMap', 'the full map closes instead of pausing over it');
  assert.equal(raid({ bag: true, selected:true }), 'cancelBag');
  assert.equal(raid({ bag: true }), 'closeBag');
  assert.equal(raid({ map: true, bag: true }), 'closeMap', 'the map lies over the bag');
  // The counter keeps its own close: it is left first, whatever else is up.
  assert.equal(raid({ stall: true }), 'closeStall');
  assert.equal(raid({ stall: true, map: true, bag: true }), 'closeStall');
  // The pause sheet is on top of everything, and Escape resumes from it.
  for (const s of [{}, { stall: true }, { map: true }, { bag: true }]) assert.equal(raid({ paused: true, ...s }), 'resume');
  assert.equal(escapeAction({ state: 'tutorial', map: true }), 'closeMap', 'the training annex has the same map');
});

test('Escape in the hall: settings, the Barracks tree, a station panel; the drone-recovery lift stays', () => {
  assert.equal(escapeAction({ state: 'title', settings: true }), 'closeSettings');
  assert.equal(escapeAction({ state: 'title', settings: false }), 'none');
  const hub = (s) => escapeAction({ state: 'hub', settings: false, panel: null, view: 'station', ...s });
  assert.equal(hub({}), 'openSettings');
  for (const panel of ['liaison', 'dispatch', 'elevator', 'armory', 'lab', 'quartermaster', 'barracks']) assert.equal(hub({ panel }), 'closeStation', panel);
  assert.equal(hub({ panel: 'barracks', view: 'barracks' }), 'barracksTree', 'the tree steps back to the Barracks first');
  assert.equal(hub({ panel: 'lift' }), 'none', 'an unanswered drone lift is not dismissed');
  assert.equal(hub({ panel: 'lift', view: 'barracks' }), 'none');
  assert.equal(hub({ settings: true, panel: 'dispatch' }), 'closeSettings', 'the settings sheet lies over a panel');
  assert.equal(hub({ settings: true, panel: 'lift' }), 'closeSettings');
});

test('Escape closes title settings and leaves the title alone otherwise', () => {
  assert.equal(escapeAction({ state: 'title', settings: true }), 'closeSettings');
  assert.equal(escapeAction({ state: 'title', settings: false }), 'none');
});

test('the game loop asks escapeAction for every Escape and has no other Escape branch', () => {
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const takes = src.match(/input\.take\('Escape'\)[^\n]*/g);
  assert.equal(takes.length, 3, 'one in the hall, one in a raid, one at the title');
  for (const line of takes) assert.match(line, /switch \(escapeAction\(/);
  for (const act of ['closeMap', 'closeBag', 'closeStall', 'resume', 'closeStation', 'barracksTree', 'closeSettings', 'openSettings']) assert.ok(src.includes(`case '${act}'`), act);
});

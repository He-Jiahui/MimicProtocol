// E is pressed, never held (John t298u item 10; src/sim/interact.js). Instant offers fire on
// the press, waits run on while the operator stays in reach and run back out of it, and
// anything that spends or starts a fight takes a second press.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { EXTRACT_TIME } from '../src/sim/data.js';
import { jobOf } from '../src/sim/jobs.js';
import { INTERACT, interactMode } from '../src/sim/interact.js';
import { t } from '../src/i18n/index.js';

const city = generateWorld(20261125), DT = 1 / 60;
const idle = { mx: 0, mz: 0, aimX: 0, aimZ: 0, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false };
const hold = { ...idle, interact: true };
const run = (raid, s, input = idle) => { for (let i = 0; i < Math.round(s / DT) && !raid.over; i++) stepRaid(raid, DT, input); };
const press = (raid) => { stepRaid(raid, DT, hold); stepRaid(raid, DT, idle); };
const quiet = (seed = 3) => { const r = new Raid({ world: city, seed }); r.player.invuln = true; r.noLethal = true; r.waveT = r.surgeT = r.eliteT = r.titanT = 1e9; return r; };
const at = (raid, x, z) => { Object.assign(raid.player, { x, z }); raid.world.place(raid.player); };
function inRing() {
  const raid = quiet(14);
  raid.unlockExtraction(); raid.jobs.cleared = true;
  const ex = city.extractions[0];
  at(raid, ex.x + 1, ex.z);
  return { raid, ex };
}

test('modes: talking, doors, cars and lifts are instant; searches and exits wait; spending and fights confirm', () => {
  for (const type of ['take', 'swap', 'door', 'car', 'cabin', 'station', 'lift', 'deploy', 'clerk']) assert.equal(interactMode({ type, need: 1 }), 'instant', type);
  for (const type of ['container', 'terminal', 'extract', 'window', 'fitting', 'order', 'comm']) assert.equal(interactMode({ type, need: 1 }), 'wait', type);
  for (const type of ['cache', 'shrine', 'broker', 'passage', 'boss', 'roost', 'flare']) assert.equal(interactMode({ type, need: 1 }), 'confirm', type);
  assert.equal(interactMode({ type: 'door', need: 3, mode: 'wait' }), 'wait', 'a jammed shutter is forced over a wait');
  assert.equal(interactMode({ type: 'unknown', need: INTERACT.INSTANT_MAX }), 'instant');
  assert.equal(interactMode({ type: 'unknown', need: 2 }), 'wait');
});

test('instant: a driver answers on the press, and E held down never repeats it', () => {
  const raid = quiet(9), j = jobOf(raid, 'van');
  at(raid, j.x - j.dz * 2.6, j.z + j.dx * 2.6); run(raid, 0.3);
  assert.equal(raid.findInteract().act, 'start');
  assert.equal(raid.prompt.mode, 'instant');
  stepRaid(raid, DT, hold);
  assert.equal(j.state, 'active', 'one frame of E is enough');
  run(raid, 2, hold);
  assert.equal(raid.prompt.ok, false, 'the next offer (hand over the radio) waits for its radio');
  assert.equal(raid.interactHold, true, 'the press was spent');
});

test('extract wait: one press, then the exit counts while the operator stays in the ring', () => {
  const { raid } = inRing();
  raid.waveT = 30;
  press(raid);
  assert.equal(raid.prompt.type, 'extract'); assert.equal(raid.prompt.waiting, true);
  const wave = raid.waveT;
  run(raid, EXTRACT_TIME - 1);
  assert.ok(!raid.over && raid.prompt.progress > 0.8, `progress ${raid.prompt.progress}`);
  assert.equal(raid.waveT, wave, 'reinforcements pause while the operator waits');
  run(raid, 1.2);
  assert.equal(raid.result.outcome, 'extracted');
});

test('extract wait: out of the ring the wait runs backward to its full length, and back in it carries on', () => {
  const { raid, ex } = inRing(), p = raid.player;
  press(raid); run(raid, 3);
  const T = raid.interactT;
  assert.ok(T > 2.9 && T < 3.1);
  at(raid, ex.x + ex.r + 4, ex.z);
  run(raid, 1);
  assert.ok(Math.abs(raid.interactT - (T - 1)) < 0.05, 'one second away gives back one second');
  assert.equal(raid.prompt.reverse, true);
  assert.match(t(raid.prompt.label), /^Return to resume: Extract/);
  at(raid, ex.x + 1, ex.z);
  run(raid, 0.5);
  assert.ok(raid.interactT > T - 1, 'back in the ring the wait goes on with no new press');
  assert.equal(raid.prompt.waiting, true);
  // Away long enough, it refills to the full six seconds and is dropped.
  at(raid, ex.x + ex.r + 4, ex.z);
  run(raid, 4);
  assert.equal(raid.interactKey, null); assert.equal(raid.interactT, 0); assert.equal(raid.poi[ex.id].progress, 0);
  at(raid, ex.x + 1, ex.z);
  run(raid, EXTRACT_TIME + 1);
  assert.equal(raid.over, false, 'a dropped wait takes a new press');
  press(raid); run(raid, EXTRACT_TIME + 0.1);
  assert.equal(raid.result.outcome, 'extracted');
  assert.ok(p.hp > 0);
});

test('container wait: one press searches; letting go of E or casting does not stop it', () => {
  const raid = quiet(10), c = city.containers.find((k) => !k.indoor && k.zone >= 1 && !raid.cont[k.id].locked);
  for (const [dx, dz] of [[0, 1.1], [1.1, 0], [0, -1.1], [-1.1, 0]]) { at(raid, c.x + dx, c.z + dz); if (raid.findInteract()?.c === c) break; }
  const it = raid.findInteract(); assert.equal(it.c, c);
  press(raid);
  for (let i = 0; i < Math.ceil(it.need / DT) + 2 && !raid.cont[c.id].opened; i++) stepRaid(raid, DT, { ...idle, m1: true, aimX: c.x + 5, aimZ: c.z });
  assert.ok(raid.cont[c.id].opened, 'firing while the search runs does not interrupt it');
});

test('confirm: a Signal Shrine takes two presses, and the second must come inside the window', () => {
  const raid = quiet(5), p = raid.player, poi = city.pois.find((q) => q.type === 'shrine');
  at(raid, poi.x + 0.8, poi.z); run(raid, 0.1);
  assert.equal(raid.findInteract().type, 'shrine');
  const hp = p.hp;
  run(raid, 2, hold);
  assert.equal(p.hp, hp, 'one press, however long it is held, spends nothing');
  assert.equal(raid.prompt.armed, true);
  assert.match(t(raid.prompt.label), /^Press again to confirm: Signal Shrine/);
  run(raid, INTERACT.CONFIRM_WINDOW);
  assert.equal(raid.prompt.armed, false, 'an unanswered confirmation lapses');
  press(raid);
  assert.equal(p.hp, hp, 'after it lapses the next press only arms it again');
  press(raid);
  assert.ok(Math.abs(p.hp - hp * 0.75) < 1e-6, 'the second press pays');
  assert.equal(raid.poi[poi.id].used, true);
});

test('confirm: walking to another offer disarms; extraction itself never asks twice', () => {
  const raid = quiet(5), poi = city.pois.find((q) => q.type === 'shrine');
  at(raid, poi.x + 0.8, poi.z); run(raid, 0.1); press(raid);
  assert.equal(raid.confirmKey, 'shrine' + poi.id);
  at(raid, poi.x + 40, poi.z); run(raid, 0.1);
  assert.equal(raid.confirmKey, null);
  const { raid: r2 } = inRing();
  press(r2);
  assert.equal(r2.confirmKey, null); assert.equal(r2.prompt.armed, false); assert.ok(r2.interactT > 0);
});

test('a press outside reach cannot open the next offer, and a tap between steps still counts', () => {
  const {raid, ex} = inRing();
  at(raid, ex.x + 20, ex.z); stepRaid(raid, DT, hold);
  at(raid, ex.x + 1, ex.z); run(raid, 1, hold);
  assert.equal(raid.interactT, 0);
  stepRaid(raid, DT, { ...idle, interactPressed: true }); run(raid, 1);
  assert.ok(raid.prompt.waiting && raid.interactT >= 1);
});

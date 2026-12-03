// The prologue script's seam to the packages it calls (t390u PR-O4; ALLOC 3 and 4.1). PR-O4 was
// written "1b against stubs"; at X-INT-1 the stand-ins were replaced by re-exports of the producers'
// own modules, as PR-O4's "For integration" asked. The script (sim/prologue.js) did not change.
//
//   H3  PR-O2   raid.say(text, { speaker, key, valid, kind })           sayLine (relay() fallback kept)
//   H6  PR-A1   sim/prologue-combat.js: spawnProloguePack, unlockPrologueLine, startPrologueHorde
//               (its kill path spawns wave B and the three fixed drops; pollPrologueHorde is a no-op)
//   H7  PR-A2   sim/prologue-items.js: prologueCaseInteractables, grantPrologueCase,
//               placePrologueSignal, scanPrologueSignal, prologueHordeDrop
//
// Nothing here is a story beat: these helpers do not advance the prologue.

// ---- H3 (PR-O2): a speaker line. ----
// With raid.say on the raid, the line goes through it as written. The relay() fallback stays for a
// raid stand-in without say(): key 'prologue' is a teaching key in the prologue HUD (TEACH_KEYS), so a
// lesson keeps the teaching hold; other lines take an untaught key and the ordinary hold.
export function sayLine(raid, text, { speaker = 'relay', kind = 'moment', key = null, valid = null } = {}) {
  if (typeof raid.say === 'function') return raid.say(text, { speaker, kind, key, valid });
  if (speaker === 'effect') return undefined;
  return raid.relay(text, kind === 'lesson' ? 'prologue' : 'prologue-line', valid);
}

// ---- H6 (PR-A1): the boulder pack and the horde. ----
export { spawnProloguePack, unlockPrologueLine, startPrologueHorde } from './prologue-combat.js';

// PR-A1's kill path (prologueHordeKill, called from killEnemy) spawns wave B on the fourth wave-A
// death and places the three fixed drops on wave-B kills four to six. Nothing is left to poll.
export function pollPrologueHorde() {}

// ---- H7 (PR-A2): the case, the signal point and the drop items. ----
export { prologueCaseInteractables, grantPrologueCase, placePrologueSignal, prologueSignalSubject, scanPrologueSignal, prologueHordeDrop, ensureFirstAidKit } from './prologue-items.js';
export const CASE_UIDS = ['prologue-communicator', 'prologue-signal', 'prologue-medkit', 'prologue-blackbox'];

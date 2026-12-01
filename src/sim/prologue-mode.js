// The prologue's raid mode (t390u PR-O1; DESIGN 2.2, 2.6, 2.10 decision 3). The prologue is its
// own raid mode, 'prologue', on the fixed crash-site sheet (sim/prologue-world.js). This module
// holds what is particular to the mode, so the hot files keep thin hooks:
//   - the raid options a prologue raid is built with (main.js startPrologue, and the tests);
//   - the start: the Rifleman in starter gear, 15% health, no issued medkits;
//   - a stub script with the makeTutorial interface, which only shows a banner, until the
//     prologue script (PR-O4, sim/prologue.js) replaces it.
// The operator cannot die here: Raid sets noLethal for this mode, so every hit is floored at 1 HP.
import { gearStats, starterItem } from './loot.js';
import { SLOTS } from './data.js';

export const PROLOGUE_MODE = 'prologue';
// "Barely any" health at the start (DESIGN 2.2): a tuning guess, 15% of max (Rifleman: 16 of 110).
export const PROLOGUE_START_HEALTH = 0.15;
// No issued medkits: the case's medkit is the only one (DESIGN 2.2, Class and kit).
export const PROLOGUE_ISSUED_MEDS = 0;

// Starter gear in every slot, as startTutorial builds it.
export function prologueGear() {
  const eq = {};
  for (const s of SLOTS) eq[s] = starterItem(s);
  return eq;
}

// The options of a prologue raid. A prologue raid also gets the start health and the empty pockets
// when a caller leaves them out (Raid reads the mode), so they are spelled out here for the reader.
export function prologueRaidOptions({ world, script = null, warning = 1 } = {}) {
  return {
    world, seed: 1, classId: 'rifleman', tier: 1, gear: gearStats(prologueGear()), mode: PROLOGUE_MODE, script, warning,
    issuedMeds: PROLOGUE_ISSUED_MEDS, startHealth: PROLOGUE_START_HEALTH,
  };
}

// The stub script: the makeTutorial interface (start, update, objective, onContainer, note,
// blockExtract) with no beats. It shows the banner and nothing else. `checkpoint(stage)` is held
// for the real script, which saves one at the start of each task (DESIGN 2.6); the stub never
// calls it, so running the stub writes nothing to the profile.
export function makePrologueStub({ stage = 0, checkpoint = null } = {}) {
  return {
    stub: true, stage, checkpoint,
    start(raid) { raid.banner('PROLOGUE', '', '#7ac4ff'); },
    update() {},
    objective() { return null; },
    onContainer() { return false; },
    note() {},
    // The prologue sheet has no ordinary exit (w.extractions is empty); the landing zone is PR-A3's.
    blockExtract: false,
  };
}

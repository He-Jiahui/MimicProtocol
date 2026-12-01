// The prologue script's seam to the packages it calls (t390u PR-O4; ALLOC 3 and 4.1). PR-O4 starts
// "1b against stubs": the producers of these hooks are other packages, and their code is not on this
// branch. Each export here keeps the name, the arguments and the observable result its producer's
// report gives, so the script (sim/prologue.js) is written against the real API. At integration
// (X-INT-1) each block is replaced by a re-export of the producer's module and the stand-in below it
// is deleted; the script does not change.
//
//   H3  PR-O2   raid.say(text, { speaker, key, valid, kind })           sayLine falls back to relay()
//   H6  PR-A1   sim/prologue-combat.js: spawnProloguePack, unlockPrologueLine, startPrologueHorde
//               (its kill path spawns wave B and the three fixed drops; pollPrologueHorde stands in
//               for that and becomes a no-op)
//   H7  PR-A2   sim/prologue-items.js: prologueCaseInteractables, grantPrologueCase,
//               placePrologueSignal, scanPrologueSignal, prologueHordeDrop
//
// Nothing here is a story beat: these helpers do not advance the prologue. The stand-ins are only as
// rich as a headless run of the script needs; the floor clamp, the harmless flag, the wedge, the
// roll-through tree, revive and the landing zone are not built here (PR-A1, PR-A3).
import { dist } from '../core/math.js';
import { message } from '../i18n/index.js';

// ---- H3 (PR-O2): a speaker line. ----
// With raid.say on the raid, the line goes through it as written. Without it (this branch), the line
// goes through raid.relay(), the surface PR-O1 prepared: key 'prologue' is a teaching key in the
// prologue HUD (TEACH_KEYS), so a lesson keeps the teaching hold; other lines take an untaught key and
// the ordinary hold. The 2.0 s static has no text and nothing to show without PR-O2's box.
export function sayLine(raid, text, { speaker = 'relay', kind = 'moment', key = null, valid = null } = {}) {
  if (typeof raid.say === 'function') return raid.say(text, { speaker, kind, key, valid });
  if (speaker === 'effect') return undefined;
  return raid.relay(text, kind === 'lesson' ? 'prologue' : 'prologue-line', valid);
}

// ---- H6 (PR-A1): the boulder pack and the horde. ----
const LINE_SOURCES = ['piercingLine', 'piercingLineBurst'];
function prologueEnemy(e) {
  e.noDrop = true;
  e.xp = e.credits = 0;
  e.displayName = message('Unidentified');
}

// The five, at packSpawns: open hunting Husks with a floor of half their health that nothing passes
// yet (P-T4), harmless until P-T5 ends. The same five on every call.
export function spawnProloguePack(raid) {
  if (raid.prologuePack) return raid.prologuePack;
  return (raid.prologuePack = raid.world.prologueData.packSpawns.map(({ x, z }, i) => {
    const e = raid.spawnEnemy('walker', x, z, { state: 'hunt' });
    prologueEnemy(e);
    e.packSlot = i; e.hpFloor = e.maxHp / 2; e.floorExcept = new Set(); e.harmless = true;
    return e;
  }));
}

// P-T5: Piercing Line and its mark bursts pass the floor.
export function unlockPrologueLine(pack) {
  for (const e of pack) for (const s of LINE_SOURCES) e.floorExcept?.add(s);
}

function spawnWave(raid, wave) {
  const anchors = raid.world.prologueData.hordeSpawns[wave], count = wave === 'a' ? 8 : 6;
  return Array.from({ length: count }, (_, i) => {
    const a = anchors[i % anchors.length], row = Math.floor(i / anchors.length);
    const e = raid.spawnEnemy(wave === 'b' && i >= 4 ? 'skitter' : 'walker', a.x + row * 1.2, a.z, { state: 'hunt' });
    prologueEnemy(e);
    e.hordeWave = wave;
    return e;
  });
}

// Wave A at its spawns; { a, b, drops } is the same object on every call.
export function startPrologueHorde(raid) {
  return (raid.prologueHorde ??= { a: spawnWave(raid, 'a'), b: [], drops: [] });
}

// Stand-in for PR-A1's kill path: wave B when half of wave A is dead, and the three fixed drops
// where the last three of wave B fall (death order: the Medkit, then the two samples). PR-A1 does
// this inside killEnemy; at integration this becomes a no-op.
export function pollPrologueHorde(raid) {
  const h = raid.prologueHorde;
  if (!h) return;
  // Bodies are taken in the order the poll first sees them dead.
  for (const e of [...h.a, ...h.b]) {
    if (!(e.killed || e.dead) || e.hordeSeen) continue;
    e.hordeSeen = true;
    const seen = h[e.hordeWave].filter((b) => b.hordeSeen).length;
    if (e.hordeWave === 'a') { if (seen >= h.a.length / 2 && !h.b.length) h.b = spawnWave(raid, 'b'); }
    else if (seen > h.b.length - 3) {
      const item = prologueHordeDrop(seen - (h.b.length - 2)), med = item.kind === 'med';
      h.drops.push(raid.dropPickup(med ? 'med' : 'loot', e.x, e.z, { item }));
    }
  }
}

// ---- H7 (PR-A2): the case, the signal point and the drop items. ----
const COMMUNICATOR = 'prologue-communicator', SIGNAL = 'prologue-signal', KIT = 'prologue-medkit', BLACKBOX = 'prologue-blackbox';
export const CASE_UIDS = [COMMUNICATOR, SIGNAL, KIT, BLACKBOX];
const questLoot = (uid, key, name) => ({ uid, kind: 'loot', key, name, value: 0, noDrop: true });

export function prologueHordeDrop(index) {
  return index === 0 ? { uid: 'prologue-horde-medkit', kind: 'med', quality: 'standard', name: 'Medkit' }
    : questLoot(`prologue-sample-${index}`, 'organism-sample', 'Organism Sample');
}

// The four, once each, keyed by uid in raid.prologueGrants; silent on a resume.
export function grantPrologueCase(raid, { silent = false } = {}) {
  const got = (raid.prologueGrants ??= {}), p = raid.player;
  if (CASE_UIDS.every((u) => got[u])) return false;
  const quiet = silent ? raid.events.length : -1;
  if (!got[SIGNAL] && !raid.findCargo(SIGNAL)) raid.addInv(questLoot(SIGNAL, SIGNAL, 'Temporary Signal Point'));
  if (!got[BLACKBOX] && !raid.findCargo(BLACKBOX)) raid.addInv(questLoot(BLACKBOX, BLACKBOX, 'Black Box (quest item)'));
  if (!got[KIT] && !raid.findCargo(KIT)) {
    const slot = p.pockets.indexOf(null);
    const kit = { uid: KIT, kind: 'med', name: 'Medkit', quality: 'prologue', noDrop: true };
    if (slot >= 0) p.pockets[slot] = kit; else p.pockets.push(kit);
    raid.reweigh();
  }
  if (quiet >= 0) raid.events.length = quiet;   // no cargo notice on a resume
  for (const u of CASE_UIDS) got[u] = true;
  if (!silent) {
    raid.toast('Communicator');
    raid.toast('Temporary Signal Point');
    raid.toast('Medkit');
    raid.toast('Black Box (quest item)');
  }
  return true;
}

export function prologueCaseInteractables(raid) {
  if (CASE_UIDS.every((u) => raid.prologueGrants?.[u])) return [];
  const { x, z } = raid.world.prologueData.box;
  return [{ key: 'box', type: 'take', x, z, r: 1.8, mode: 'instant', need: 0, label: message('TAKE'), onDone: (r) => grantPrologueCase(r) }];
}

// First contact sets the device down at the signal anchor (1.2 s on the device; movement is free).
export function placePrologueSignal(raid) {
  if (raid.signalPlaced || !raid.findCargo(SIGNAL)) return false;
  raid.signalPlaced = true;
  raid.emit({ t: 'prologue', what: 'signalPlaced', ...raid.world.prologueData.signal, duration: 1.2 });
  return true;
}

// C within 4 m lights it, whatever the Scan cooldown; the item is spent and the pulse comes from the
// device. Out of range: a hint. true = the press was the device's.
export function scanPrologueSignal(raid) {
  if (!raid.signalPlaced) return false;
  if (raid.signalActive) return true;
  const { x, z, y } = raid.world.prologueData.signal, p = raid.player;
  if (dist(p.x, p.z, x, z) > 4) { raid.toast('Move closer to the signal point'); return true; }
  const device = raid.findCargo(SIGNAL);
  if (!device || device.where !== 'inv') return false;
  p.inv.splice(device.i, 1);
  raid.reweigh();
  raid.signalActive = true;
  raid.scanFx = { x, z, t: 0 };
  raid.sfx('scan', x, z);
  raid.emit({ t: 'prologue', what: 'signalLit', x, z, y });
  return true;
}

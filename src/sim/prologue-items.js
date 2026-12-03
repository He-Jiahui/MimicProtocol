// Case cargo and the signal device. The beat script decides when to offer the case
// and when first contact starts placement; these helpers do not advance the story.
import { message } from '../i18n/index.js';
import { dist } from '../core/math.js';
import { planFit } from './pack.js';

const communicator = 'prologue-communicator', signal = 'prologue-signal';
const contents = [
  { uid: communicator, label: message('Communicator') },
  { uid: signal, label: message('Temporary Signal Point'), kind: 'loot' },
  { uid: 'prologue-medkit', label: message('Medkit'), kind: 'med' },
  { uid: 'prologue-blackbox', label: message('Black Box (quest item)'), kind: 'loot' },
];
const prologueMedkit = () => ({ uid: 'prologue-medkit', kind: 'med', name: 'Medkit', quality: 'prologue', noDrop: true });
const questLoot = (uid, key, name) => ({ uid, kind: 'loot', key, name, value: 0, noDrop: true });

// Ready an existing spare before issuing a replacement. A free pocket works
// even when the pack grid is full.
export function ensureFirstAidKit(raid) {
  if (raid.player.medkits) return;
  raid.reweigh();
  if (!raid.player.medkits) raid.stowMedkit(prologueMedkit());
}

export function prologueHordeDrop(index) {
  return index === 0 ? { uid: 'prologue-horde-medkit', kind: 'med', quality: 'standard', name: 'Medkit' }
    : questLoot(`prologue-sample-${index}`, 'organism-sample', 'Organism Sample');
}

// P-T2 reconstruction on a fresh raid passes { silent: true }. The receipts stay
// with this raid even after a kit is used or the signal is consumed.
export function grantPrologueCase(raid, { silent = false } = {}) {
  const receipts = raid.prologueGrants ??= {}, p = raid.player;
  const missing = contents.filter(c => !receipts[c.uid]);
  if (!missing.length) return false;
  const cargo = [], pocket = p.pockets.indexOf(null);
  let kit;
  for (const { uid, kind, label } of missing) {
    if (raid.findCargo(uid)) continue;
    if (kind === 'loot') cargo.push(questLoot(uid, uid, label.source));
    if (kind === 'med') kit = prologueMedkit();
  }
  const { plan, moves } = planFit(p.pack, p.inv, cargo);
  if ((kit && pocket < 0) || plan.some(entry => !entry.at)) return false;
  // Fit atomically, without the ordinary pickup toasts (including on resume).
  for (const { item, at } of moves) item.at = at;
  for (const { item, at } of plan) { item.at = at; p.inv.push(item); }
  if (kit) p.pockets[pocket] = kit;
  raid.reweigh();
  for (const { uid, label, kind } of missing) {
    receipts[uid] = true;
    if (!silent) raid.toast(label, undefined, kind === 'med' ? 'med_prologue' : '');
  }
  return true;
}

export function prologueCaseInteractables(raid) {
  if (contents.every(c => raid.prologueGrants?.[c.uid])) return [];
  const { x, z } = raid.world.prologueData.box;
  // Same reach as an ordinary hand-taken floor item.
  return [{ key: 'box', type: 'take', x, z, r: 1.8, mode: 'instant', need: 0,
    label: message('TAKE'), onDone: grantPrologueCase }];
}

export function placePrologueSignal(raid) {
  if (raid.signalPlaced || !raid.findCargo(signal)) return false;
  raid.signalPlaced = true;
  raid.emit({ t: 'prologue', what: 'signalPlaced', ...raid.world.prologueData.signal, duration: 1.2 });
  return true;
}

const inSignalReach = raid => {
  const { x, z } = raid.world.prologueData.signal;
  return dist(raid.player.x, raid.player.z, x, z) <= 4;
};
export function prologueSignalSubject(raid) {
  return raid.signalPlaced && !raid.signalActive && inSignalReach(raid) && raid.findCargo(signal)?.where === 'inv'
    ? 'Temporary Signal Point' : null;
}

export function scanPrologueSignal(raid) {
  if (!raid.signalPlaced) return false;
  // While the beat still delegates C to the device, a second press cannot trace.
  if (raid.signalActive) return true;
  const { x, z, y } = raid.world.prologueData.signal, p = raid.player;
  if (!inSignalReach(raid)) {
    raid.toast('Move closer to the signal point');
    return true;
  }
  const device = raid.findCargo(signal);
  if (!device || device.where !== 'inv') return false;
  p.inv.splice(device.i, 1);
  raid.reweigh();
  raid.signalActive = true;
  raid.scanFx = { x, z, t: 0 };
  raid.sfx('scan', x, z);
  raid.emit({ t: 'prologue', what: 'signalLit', x, z, y });
  return true;
}

// Command's burst channel belongs to the raid, independent of jobs and events.
import { message } from '../i18n/index.js';
import { commTarget, findRoute } from './route.js';

export const COMM_COLOR = '#ff5ad6';
// Tuning guesses: seconds on air, time between calls, and short walks on public pavement.
const CONFIRM = { duration: 75, labels: ['Confirm the signal'] };
const RECOVER = { duration: 90, labels: ['Recover the packet', 'Deliver the packet'] };
const FIRST = [30, 60], NEXT = [45, 90];
const MIN_LEG = 25, MAX_LEG = 100, MAX_WALK = 135, USE_REACH = 2, USE_TIME = 1;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function initComms(raid, rng) {
  raid.comms = raid.mode === 'raid' ? { rng, wait: null, serial: 0, active: null, guide: null } : null;
}

function streetPoint(raid, from) {
  const w = raid.world, candidates = [];
  // The same baked pedestrian samples used by field jobs. Avoid boarding/gate prompts
  // that own their whole radius. Check the actual walk so a canal cannot consume the clock.
  for (const block of w.blocks) for (const q of block.ped) {
    const d = distance(from, q);
    if (d < MIN_LEG || d > MAX_LEG || w.zoneAt(q.x, q.z) === 0 || distance(w.insertion, q) < MIN_LEG || !w.circleFree(q.x, q.z, raid.player.r)) continue;
    if (w.pois.some(p => (p.type === 'extract' || p.type === 'boss') && distance(p, q) <= p.r + USE_REACH)) continue;
    candidates.push(q);
  }
  for (const q of raid.comms.rng.shuffle(candidates)) {
    const walk = findRoute(raid, from.x, from.z, { ...q, kind: 'comm', reach: USE_REACH });
    if (walk.ok && walk.length <= MAX_WALK) return q;
  }
  return null;
}

function announceStep(raid) {
  const m = raid.comms.active, s = commTarget(raid);
  const line = m.steps.length === 1 ? 'Command burst: confirm the marked signal in {ref}.'
    : m.step === 0 ? 'Command burst: recover the packet in {ref}, then deliver it.' : 'Command: packet recovered. Hand it off at the mark in {ref}.';
  const text = message(line, { ref: raid.world.refAt(s.x, s.z) });
  if (m.step === 0) raid.banner('BURST COMM', text, COMM_COLOR);
  else raid.toast(text, COMM_COLOR);
}

export function updateComms(raid, dt) {
  const c = raid.comms;
  if (!c || raid.over) return;
  if (c.active) {
    c.active.left = Math.max(0, c.active.left - dt);
    if (!c.active.left) endCall(raid, false);
    return;
  }
  if (c.wait === null) {
    if (!raid.world.zoneAt(raid.player.x, raid.player.z)) return;
    c.wait = c.rng.range(...FIRST);
    return;
  }
  c.wait -= dt;
  if (c.wait > 0) return;
  const first = streetPoint(raid, raid.player);
  if (!first) { c.wait = 1; return; } // Retry in a simulated second if there is no short legal walk here.
  const second = c.rng.chance(0.5) && streetPoint(raid, first);
  const task = second ? RECOVER : CONFIRM, id = ++c.serial;
  const steps = task.labels.map((label, i) => ({ ...(i ? second : first), kind: 'comm', id, key: `comm:${id}:${i}`, reach: USE_REACH, label }));
  c.active = { id, district: raid.districtStep, steps, step: 0, duration: task.duration, left: task.duration };
  announceStep(raid);
}

function endCall(raid, complete) {
  const c = raid.comms;
  c.active = c.guide = null;
  c.wait = c.rng.range(...NEXT);
  raid.toast(complete ? 'Command: burst complete. Copy received.' : 'Command: burst timed out. No penalty.', COMM_COLOR);
}

export function commInteract(raid) {
  const s = commTarget(raid);
  if (!s || distance(raid.player, s) > s.reach || !raid.cargoReachable(s)) return null;
  return { key: s.key, type: 'comm', st: s, label: s.label, need: USE_TIME };
}

export function completeCommStep(raid, it) {
  if (it.st !== commTarget(raid)) return;
  const m = raid.comms.active;
  raid.prompt = null;
  if (++m.step === m.steps.length) endCall(raid, true);
  else announceStep(raid);
}

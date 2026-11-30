// Command's burst channel belongs to the raid, independent of jobs and events.
import { message } from '../i18n/index.js';
import { commTarget, findRoute } from './route.js';
import { recastVersion } from './recast-path.js';

export const COMM_COLOR = '#ff5ad6';
// Tuning guesses: seconds on air, time between calls, and short walks on public pavement.
const CONFIRM = { duration: 75, labels: ['Confirm the signal'] };
const RECOVER = { duration: 90, labels: ['Recover the packet', 'Deliver the packet'] };
const FIRST = [30, 60], NEXT = [45, 90];
const MIN_LEG = 25, MAX_LEG = 100, MAX_WALK = 135, USE_REACH = 2, USE_TIME = 1;
// Tuning guess: allow 2 ms per animation frame to start work. A synchronous route can overrun.
const SEARCH_MS = 2;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function initComms(raid, rng) {
  raid.comms = raid.mode === 'raid' ? { rng, wait: null, serial: 0, active: null, guide: null } : null;
}

function streetCandidates(raid, from) {
  const w = raid.world, candidates = [];
  // The same baked pedestrian samples used by field jobs. Avoid boarding/gate prompts
  // that own their whole radius. Check the actual walk so a canal cannot consume the clock.
  for (const block of w.blocks) for (const q of block.ped) {
    const d = distance(from, q);
    if (d < MIN_LEG || d > MAX_LEG || w.zoneAt(q.x, q.z) === 0 || distance(w.insertion, q) < MIN_LEG || !w.circleFree(q.x, q.z, raid.player.r)) continue;
    if (w.pois.some(p => (p.type === 'extract' || p.type === 'boss') && distance(p, q) <= p.r + USE_REACH)) continue;
    candidates.push(q);
  }
  return raid.comms.rng.shuffle(candidates);
}

function frameDeadline(c) {
  // Headless simulation has no frames; keep seeded replays synchronous there.
  if (typeof requestAnimationFrame === 'undefined') return Infinity;
  if (c.deadline == null) {
    c.deadline = performance.now() + SEARCH_MS;
    // The game schedules its next frame after tick returns. No catch-up step in
    // this tick can renew the deadline, even if one route takes the entire frame.
    requestAnimationFrame(() => { c.deadline = null; });
  }
  return c.deadline;
}

function routeMisses(raid, search, from) {
  const c = raid.comms, w = raid.world, car = raid.driving, a = raid.bossArena;
  // Keep only the current world's route state and attempt origin. For that state,
  // a pickup and each possible delivery origin have their own target coordinates.
  // These grid writes have no shared version: a fallen crate/core, the van
  // departing, the nest gate opening, and the driven car's occupied cells.
  const landed = raid.evts?.list.filter(e => e.state === 'landed').map(e => e.id).join(',');
  const vanGone = raid.jobs?.list.find(j => j.kind === 'van')?.gone;
  const key = [search.origin.x, search.origin.z, w.meshVer, raid.doorVer, w.trafficVer,
    landed, !!vanGone, !!raid.nest?.opened, raid.player.r, car?.cells.join(','), a?.sealed ? [a.x, a.z, a.r, a.hx, a.hz].join(',') : ''].join('|');
  if (c.misses?.world !== w || c.misses.key !== key) c.misses = { world: w, key, origins: new Map() };
  const seat = !!car && car.x === from.x && car.z === from.z;
  const origin = `${from.x},${from.z},${seat}`;
  if (!c.misses.origins.has(origin)) c.misses.origins.set(origin, new Map());
  return c.misses.origins.get(origin);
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
  if (c.misses && c.misses.world !== raid.world) c.misses = null;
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
  if (!c.pending) {
    c.wait -= dt;
    if (c.wait > 0) return;
    const { x, z } = raid.player;
    c.pending = { world: raid.world, origin: { x, z }, first: null, candidates: null, next: 0 };
  }
  const s = c.pending;
  if (s.world !== raid.world) { // A one-way passage discarded this district's pavement.
    c.pending = null; c.wait = 1; return;
  }
  const deadline = frameDeadline(c);
  while (performance.now() < deadline) {
    const from = s.first || s.origin;
    s.candidates ??= streetCandidates(raid, from);
    const misses = routeMisses(raid, s, from);
    let point = null;
    while (s.next < s.candidates.length) {
      if (performance.now() >= deadline) return;
      const q = s.candidates[s.next++], key = `${q.x},${q.z}`;
      if (misses.get(key) === recastVersion) continue;
      const walk = findRoute(raid, from.x, from.z, { ...q, kind: 'comm', reach: USE_REACH });
      if (walk.ok && walk.length <= MAX_WALK) { point = q; break; }
      // In headless runs the first query can install the mesh synchronously.
      misses.set(key, recastVersion);
    }
    if (!s.first && point && c.rng.chance(0.5)) {
      s.first = point; s.candidates = null; s.next = 0;
      continue;
    }
    c.pending = null;
    if (!s.first && !point) { c.wait = 1; return; }
    startCall(raid, s.first || point, s.first && point);
    return;
  }
}

function startCall(raid, first, second) {
  const c = raid.comms;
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

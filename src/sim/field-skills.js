// Field trial kits. All start values are tuning guesses. Device pulses and delayed
// shots never count as deliberate contact with a human-looking figure.
import { dist } from '../core/math.js';
import { CHEST, CLASSES, ENEMIES } from './data.js';
import { CLASS_RESOURCE } from './skill-data.js';
import { aimDir, clampAim, landing, dodge } from './skill-movement.js';

const seam = CLASSES.seamwright.color, ink = CLASSES.surveyor.color;
const slow = (e, seconds) => { e.st.slowT = Math.max(e.st.slowT || 0, seconds); };
const point = (raid, p) => ({ x: p.x, z: p.z, fy: raid.bodyY(p) });
const inside = (raid, a, p, r) => raid.sameLevel(a, p) && dist(a.x, a.z, p.x, p.z) <= r;

function pinStitch(raid, x, z, share = 1, heel = false) {
  const m = raid.skillBuild.slots.m2.params, p = raid.player;
  const a = raid.addArea({ kind: 'stitch', x, z, r: m.radius, life: m.life, col: seam,
    salvage: share === 1, armed: !heel, onPulse: (a) => { if (!inside(raid, a, p, a.r)) a.armed = true; },
    onTick: () => {
      if (!a.armed || a.spent) return;
      a.spent = true; a.life = a.t;
      raid.forRadius(x, z, a.r, (e) => {
        if (!raid.isTarget(e)) return;
        slow(e, m.slow); raid.playerHit(e, share * m.damage, 'skill', { m2: true, fx: x, fz: z });
      });
      raid.emit({ t: 'explode', x, z, r: a.r, col: seam, shake: 0.04 });
      raid.sfx('pop', x, z); raid.payoff('stitch');
    },
  });
  raid.sfx('deploy', x, z);
}

function ferruleDriver(raid, p, _input, m) {
  const [dx, dz] = aimDir(p); p.cd.m1 = m.interval;
  raid.fireBullet(p.x, p.z, dx, dz, { kind: 'pin', dmg: m.damage, range: m.range, speed: m.speed, col: seam,
    onHit: (e, valid) => {
      if (!valid) return;
      if (raid.skillBuild.rules.spillSpool && p.ferrules >= CLASS_RESOURCE.seamwright.max) { p.ferrules--; pinStitch(raid, e.x, e.z); }
      else raid.resourceTick(1);
    } });
  raid.sfx('shot'); raid.noise(p.x, p.z, 9);
}
function treadStitch(raid, p, input, m) {
  if (!raid.copying && !p.ferrules) return false;
  const heel = raid.skillBuild.rules.heelPlate;
  const [x, z] = heel ? [p.x, p.z] : landing(raid, p, ...clampAim(p, input, m.range));
  if (!raid.world.circleFree(x, z, 0.25)) return false;
  if (!raid.copying) p.ferrules--;
  pinStitch(raid, x, z, raid.powerMul, heel); raid.setCd('m2', m.cd);
}
const stitches = (raid) => raid.areas.filter((a) => a.kind === 'stitch' && !a.spent && a.t < a.life);
const fold = (a) => { a.spent = true; a.life = a.t; };
function heelFold(raid, p, input, m) {
  const trail = raid.skillBuild.rules.trailSeam;
  if (trail && p.ferrules) { p.ferrules--; pinStitch(raid, p.x, p.z); }
  dodge(raid, input, m, () => {
    if (trail || p.ferrules >= CLASS_RESOURCE.seamwright.max) return;
    const found = stitches(raid).find((a) => a.salvage && inside(raid, a, p, m.pickup));
    if (found) { fold(found); p.ferrules++; raid.sfx('pickup'); }
  });
}
function shelterHem(raid, p, _input, m) {
  const shelter = (x, z, follow) => raid.addArea({ kind: 'shelter', x, z, follow, r: m.radius, life: m.life, col: seam,
    onPulse: (a) => { if (!p.dead && inside(raid, a, p, a.r)) raid.grantShield(m.shield, m.shieldTime); },
    onTick: (e) => slow(e, m.slow) });
  const walking = raid.skillBuild.rules.walkingHem;
  shelter(p.x, p.z, walking ? p : null);
  if (!walking) for (const a of stitches(raid)) { fold(a); shelter(a.x, a.z, null); }
  raid.sfx('ult'); raid.setCd('r', m.cd);
}

// ---- Offset Reader: mark, break, stake ----
// A mark is the reader's own field (st.offsetMark), never Suppression or a Summoner Mark.
// Only valid targets are marked, broken, tethered or thrown: a human-looking body never is.
const BREAK = [0.86, 0.72, 1];
const marked = (p) => (p.readerMarks = (p.readerMarks || []).filter((e) => !e.dead && e.st.offsetMark));
// Heavy bodies are tethered and burned but do not slide (start: bosses and Titans).
const anchored = (e) => !!ENEMIES[e.kind]?.boss || e.kind === 'titan';
function markBody(raid, p, e) {
  if (e.st.offsetMark || !raid.isTarget(e)) return;
  const list = marked(p), cap = raid.skillBuild.slots.m1.params.marks;
  e.st.offsetMark = true; list.push(e);
  while (list.length > cap) list.shift().st.offsetMark = false;
  raid.emit({ t: 'ring', x: e.x, z: e.z, r: 1.1, col: ink, k: 3 });
}
// A break: stun and slow every valid target around (x, z). A death inside its window pays.
function breakAt(raid, x, z, around = null) {
  const m = raid.skillBuild.slots.m2.params, until = raid.time + m.window;
  raid.forRadius(x, z, m.radius, (e) => {
    if (!raid.isTarget(e)) return;
    e.stunT = Math.max(e.stunT || 0, m.stun); slow(e, m.slow);
    e.st.breakUntil = Math.max(e.st.breakUntil || 0, until);
    if (m.pop > 0) raid.playerHit(e, m.pop, 'skill', { m2: true, noProc: true, fx: x, fz: z });
  }, around);
  raid.emit({ t: 'explode', x, z, r: m.radius, col: BREAK, shake: 0.05 });
  raid.sfx('pop', x, z); raid.payoff('break');
}
const gainDeathMark = (p) => { p.deathMarks = Math.min(CLASS_RESOURCE.surveyor.max, p.deathMarks + 1); };
// Called from killEnemy for every death while the reader is in the field. A tethered death
// refunds its mark; otherwise a death inside a break pays one. Either way a body pays at most
// one mark. A death inside a break also cuts the R clock, never under the ten-second floor.
export function offsetDeath(raid, e) {
  const p = raid.player;
  if (p.classId !== 'surveyor') return;
  const stake = e.readerTether && !e.readerTether.done ? e.readerTether : null, inBreak = e.st.breakUntil > 0 && e.st.breakUntil >= raid.time - 1e-9, wasMarked = !!e.st.offsetMark;
  e.st.offsetMark = false; e.readerTether = null;
  if (stake) stake.tethers = stake.tethers.filter((o) => o !== e);
  if (stake || inBreak) gainDeathMark(p);
  if (inBreak) {
    const floor = Math.max(0, (p.ultFloorUntil || 0) - raid.time);
    if (p.cd.r > floor) p.cd.r = Math.max(floor, p.cd.r - raid.skillBuild.slots.m2.params.ultCut);
  }
  if (wasMarked || stake) breakAt(raid, e.x, e.z, raid.around(e));
}

function tracerIndex(raid, p, input, m) {
  const [dx, dz] = aimDir(p); p.cd.m1 = m.interval;
  const ax = Number.isFinite(input?.aimX) ? input.aimX : p.x + dx * 8, az = Number.isFinite(input?.aimZ) ? input.aimZ : p.z + dz * 8;
  const lock = raid.nearestTarget(ax, az, m.lock, (e) => raid.sameLevel(e, p) && dist(e.x, e.z, p.x, p.z) <= m.range && raid.world.hasLos(p.x, p.z, e.x, e.z));
  raid.fireBullet(p.x, p.z, dx, dz, { kind: 'readerDart', col: ink, dmg: m.damage, range: m.range, speed: m.speed, at: lock, home: lock, turn: m.turn,
    onHit: (e, valid) => { if (valid && !e.dead) markBody(raid, p, e); } });
  raid.sfx('shot'); raid.noise(p.x, p.z, 12);
}
function offsetBreak(raid, p, _input, m) {
  const list = marked(p);
  if (!list.length) return false;
  p.readerMarks = [];
  for (const e of list) { e.st.offsetMark = false; breakAt(raid, e.x, e.z, raid.around(e)); }
  raid.noise(p.x, p.z, 14); raid.setCd('m2', m.cd);
}
function chainStep(raid, p, input, m) {
  const [dx, dz] = aimDir(p);
  dodge(raid, raid.skillBuild.rules.backsight ? { mx: -dx, mz: -dz } : input, m);
}
// Pull a tether in toward the stake through the knockback slide (it travels about v / 9).
function tug(e, a, m) {
  if (anchored(e)) return;
  const dx = a.x - e.x, dz = a.z - e.z, d = Math.hypot(dx, dz);
  if (d <= m.leash) return;
  const v = 9 * (d - m.leash * 0.6);
  e.kx = dx / d * v; e.kz = dz / d * v;
}
function datumStake(raid, p, _input, m) {
  if (!(p.deathMarks > 0)) return false;
  const near = [];
  raid.forRadius(p.x, p.z, m.seek, (e) => { if (raid.isTarget(e) && !e.readerTether && raid.sameLevel(e, p)) near.push(e); });
  if (!near.length) return false;
  near.sort((a, b) => dist(a.x, a.z, p.x, p.z) - dist(b.x, b.z, p.x, p.z));
  const pulled = near.slice(0, p.deathMarks);
  p.deathMarks -= pulled.length;
  const stake = raid.addArea({ kind: 'stake', ...point(raid, p), r: m.leash, life: m.life, col: ink, tethers: pulled,
    onPulse: (a) => {
      for (const e of [...a.tethers]) {
        if (e.dead) continue;
        raid.playerHit(e, m.dps * 0.25, 'dot');
        if (!e.dead) tug(e, a, m);
      }
    },
    // On expiry the stake lets go first, so the burst is not a tethered death.
    end: () => {
      stake.done = true;
      const held = stake.tethers; stake.tethers = [];
      for (const e of held) {
        if (e.readerTether === stake) e.readerTether = null;
        if (e.dead) continue;
        raid.playerHit(e, m.burst, 'skill', { noProc: true, fx: stake.x, fz: stake.z });
        if (e.dead || anchored(e)) continue;
        const dx = e.x - stake.x, dz = e.z - stake.z, l = Math.hypot(dx, dz);
        const [ux, uz] = l > 1e-3 ? [dx / l, dz / l] : [Math.cos(p.face), Math.sin(p.face)];
        e.kx = ux * 9 * m.throw; e.kz = uz * 9 * m.throw;
      }
      raid.emit({ t: 'explode', x: stake.x, z: stake.z, r: m.leash * 2, col: ink, shake: 0.12 });
      raid.sfx('pop', stake.x, stake.z);
    } });
  for (const e of pulled) {
    e.readerTether = stake; tug(e, stake, m);
    raid.emit({ t: 'beam', cast: 'chain', x: stake.x, y: stake.fy + CHEST, z: stake.z, x2: e.x, y2: raid.aimHeightOf(e), z2: e.z, col: ink, life: 0.25, w: 0.12, k: 5 });
  }
  raid.sfx('ult'); raid.setCd('r', m.cd);
}
export const fieldSkills = { ferruleDriver, treadStitch, heelFold, shelterHem, tracerIndex, offsetBreak, chainStep, datumStake };

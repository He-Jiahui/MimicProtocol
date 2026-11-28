// Street contacts use the same human silhouette until an aimed finish. All distances,
// times, damage shares and roll weights here are starting guesses for playtests.
import { dist } from '../core/math.js';
import { ENEMIES, HOSTILE_CAP } from './data.js';

export const PLAYS = { direct: 'Knuckle Wire', assimilate: 'Choir Thread', aura: 'Silt Field', ambush: 'Folded Palm', heelprint: 'Heelprint', thief: 'Radio Thief' };
const kinds = Object.keys(PLAYS);
export const LURK = { sprint: 7.5, flee: 5, approach: 18, pace: 2.8, aura: 9, gather: 14, take: 16, stamp: 4, traffic: 6 };

export function alertLurker(raid, e) {
  e.lurker = e.lurker || raid.rAi.pick(kinds);
  e.radio = e.lurker === 'thief';
  e.alertAt = raid.time;
}

const sight = (r, a, b) => Math.abs(r.bodyY(a) - r.bodyY(b)) < 2.5 && r.world.hasLos(a.x, a.z, b.x, b.z);
const walk = (r, e, at, speed, dt, stop = 0) => {
  const dx = at.x - e.x, dz = at.z - e.z, d = Math.hypot(dx, dz);
  if (d > stop + 0.05) r.moveEnemy(e, dx / d, dz / d, Math.min(speed, (d - stop) / dt), dt);
};

// Pick a reachable endpoint once per sprint. Prefer a cluster or a corner that cuts
// the operator's sight; if the pavement is blocked, take a shorter clear segment.
export function breakAway(r, e) {
  if (e.state !== 'flee' || !e.refuge) {
    const p = r.player, w = r.world, away = Math.atan2(e.z - p.z, e.x - p.x);
    let best = -Infinity;
    e.refuge = { x: e.x, z: e.z };
    for (const len of [LURK.sprint, LURK.sprint / 2]) for (const turn of [0, 0.65, -0.65, 1.3, -1.3, 2.1, -2.1, Math.PI]) {
      const x = e.x + len * Math.cos(away + turn), z = e.z + len * Math.sin(away + turn);
      if (!w.circleFree(x, z, e.r) || w.walkDrop(e.x, e.z, x, z) !== 0 || (w.zoneAt(x, z) === 0 && w.zoneAt(e.x, e.z) !== 0)) continue;
      const crowd = r.enemies.some(c => !c.dead && c.state === 'civ' && dist(x, z, c.x, c.z) < 4);
      const score = len + 2 * Math.cos(turn) + (crowd ? 4 : 0) + (w.hasLos(p.x, p.z, x, z) ? 0 : 7);
      if (score > best) { best = score; e.refuge = { x, z }; }
    }
  }
  e.state = 'flee'; e.fleeT = LURK.flee; e.tellT = 0;
  if (e.stamp) { e.stamp = null; e.spent = true; }
}

export function fleeDisguised(r, e, dt) {
  walk(r, e, e.refuge, 3.8, dt);
  if ((e.fleeT -= dt) > 0) return;
  e.state = 'disguised'; e.aware = 0; e.tx = e.x; e.tz = e.z; e.refuge = null;
  if (r.mode === 'raid' && e.outlineT <= 0 && !r.world.hasLos(r.player.x, r.player.z, e.x, e.z)) {
    e.escaped = e.dead = true; // out of sight; no corpse, kill credit, or drops
  }
}

export function frighten(r, c, scatter = true) {
  if (c.state !== 'civ' || c.helpUntil > r.time) return;
  if (!c.soughtHelp && dist(c.x, c.z, r.player.x, r.player.z) <= LURK.approach && r.rAi.chance(1 / 3)) {
    c.helpUntil = r.time + 6; c.soughtHelp = true;
  } else if (scatter) { c.state = 'flee'; c.fleeT = 5; }
}

export function helpRun(r, c, dt) {
  if (!(c.helpUntil > r.time)) return false;
  walk(r, c, r.player, LURK.pace, dt, 1.4);
  return true;
}

function gather(r, e) {
  if (e.taken || e.nextCall > r.time) return;
  e.nextCall = r.time + 0.2;
  // Two beckoned pedestrians at most. Only free, ordinary civilians on this street
  // answer; a clinic patient, a runner or another disguise never changes sides.
  let n = 0;
  for (const c of r.enemies) {
    if (c.dead || c.isMimic || c.patient || c.state !== 'civ' || c.helpUntil > r.time || dist(e.x, e.z, c.x, c.z) > LURK.gather || !sight(r, e, c) || !r.world.walkLine(e.x, e.z, c.x, c.z)) continue;
    if (c.caller && !c.caller.dead && c.caller !== e) continue;
    c.caller = e;
    if (r.time - e.alertAt >= LURK.take && dist(e.x, e.z, c.x, c.z) <= 2 && r.hostileCount() < HOSTILE_CAP) {
      const { hpMul, dmgMul } = r.scaleAt('walker', c.x, c.z), b = ENEMIES.walker;
      Object.assign(c, { kind: 'walker', isMimic: true, state: 'hunt', hp: b.hp * hpMul, maxHp: b.hp * hpMul, dmg: b.dmg * dmgMul, xp: b.xp, credits: b.credits, humanT: 0, atkCd: 1, caller: null });
      e.taken = true;
      r.emit({ t: 'beam', x: e.x, z: e.z, x2: c.x, z2: c.z, col: [0.7, 0.3, 1], life: 0.45, k: 3 });
      r.emit({ t: 'reveal', x: c.x, z: c.z }); r.sfx('reveal', c.x, c.z);
      break;
    }
    if (++n === 2) break;
  }
}

export function followCaller(r, c, dt) {
  const e = c.caller;
  if (!e) return false;
  if (e.dead || e.taken || e.state === 'flee' || dist(c.x, c.z, e.x, e.z) > LURK.gather || !sight(r, c, e)) { c.caller = null; return false; }
  walk(r, c, e, 1.8, dt, 1.3);
  return true;
}

export function lurkerTick(r, e, dt, d) {
  const p = r.player;
  if (p.dead || (r.mode === 'raid' && r.world.zoneAt(p.x, p.z) === 0)) return false;
  switch (e.lurker) {
    case 'aura':
      if (d < LURK.aura && sight(r, e, p)) p.sapT = Math.max(p.sapT || 0, 0.25);
      return true;
    case 'assimilate': gather(r, e); return true;
    case 'direct': case 'ambush': {
      const direct = e.lurker === 'direct', reach = direct ? 2 : 2.5;
      if (e.tellT > 0) {
        if ((e.tellT -= dt) <= 0) {
          if (d < reach + 0.6 && sight(r, e, p) && r.damagePlayer(e.dmg * (direct ? 1 : 2.5), e.x, e.z)) r.leech(e, e.dmg);
          if (!direct) { e.spent = true; breakAway(r, e); }
          e.nextSwing = r.time + 1.8;
        }
      } else if (!e.spent && d <= LURK.approach && sight(r, e, p)) {
        if (direct) { r.armLurker(e); r.updateAffixes(e, dt, d); }
        if (d > reach) walk(r, e, p, direct ? 3.4 : LURK.pace, dt, reach - 0.1);
        else if (!(e.nextSwing > r.time)) {
          e.face = Math.atan2(p.z - e.z, p.x - e.x); e.tellT = r.warn(direct ? 0.8 : 0.55);
          if (direct) r.emit({ t: 'slash', x: e.x, z: e.z, angle: e.face, r: reach, half: 0.7, col: [1, 0.48, 0.25] });
          r.sfx(direct ? 'clank' : 'warn', e.x, e.z);
        }
      } else return false;
      return true;
    }
    case 'heelprint': {
      if (e.stamp) {
        if (r.time >= e.stamp.until) {
          if (dist(p.x, p.z, e.stamp.x, e.stamp.z) > LURK.stamp) r.damagePlayer(e.dmg * 1.8, e.x, e.z);
          e.stamp = null; e.spent = true;
        }
      } else if (!e.spent && d < 14 && sight(r, e, p)) {
        e.stamp = { x: p.x, z: p.z, until: r.time + r.warn(3) };
        r.emit({ t: 'beam', x: e.x, z: e.z, x2: p.x, z2: p.z, life: 0.35, col: [0.9, 0.65, 0.26] });
      }
      return !e.spent;
    }
    case 'thief':
      if (d > 110 && r.mode === 'raid') { e.escaped = e.dead = true; r.toast('The radio thief got away', '#ff8a80', 'warning'); return true; }
      if (d < 0.1 || d > 25) return false;
      r.moveEnemy(e, (e.x - p.x) / d, (e.z - p.z) / d, 2.6, dt); return true;
    default: return false;
  }
}

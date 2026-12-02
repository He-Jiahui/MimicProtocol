import { soundAtRelease } from './presentation-cues.js';
// Street contacts use the same human silhouette until an aimed finish. All distances,
// times, damage shares and roll weights here are starting guesses for playtests.
import { dist } from '../core/math.js';
import { ENEMIES, HOSTILE_CAP, SCAN_TIME } from './data.js';
import { pickKind } from './horde.js';

export const PLAYS = { direct: 'Knuckle Wire', assimilate: 'Choir Thread', aura: 'Silt Field', ambush: 'Folded Palm', heelprint: 'Heelprint', thief: 'Radio Thief' };
const kinds = Object.keys(PLAYS);
export const LURK = { sprint: 7.5, flee: 5, approach: 18, pace: 2.8, aura: 9, gather: 14, take: 16, stamp: 4, traffic: 6,
  // t218u start guesses (tuning, not Caps). body: the apparent human body (a civilian's 40 HP)
  // an aimed finish must break before the creature inside stands up. wave: hostiles raised where
  // a wounded disguise got away. group / takeEvery: the knot round a hidden one that lingering
  // near can assimilate, and the gap between conversions after the first. hint: seconds between
  // Scan suggestions, and lastPulse: how stale a pulse must be before one is offered.
  body: 40, wave: 10, group: 6, takeEvery: 4, hint: 45, lastPulse: 30,
  // Street habits: a curious walk-up, a wide berth, and a knot of two to four people.
  curious: 14, curiousFor: 6, berth: 7, knot: 4,
  // Soldiers: share of the crowd, impostor share relative to the street's own, apparent and real
  // health, escort length, rifle range, damage and cadence, the reach that starts an escort, the
  // range at which small monsters go for one, and the longer Scan trace (2 x SCAN_TIME).
  soldier: 0.12, impostor: 0.75, soldierHp: 60, escort: 16, rifle: 11, rifleDmg: 9, rifleCd: 0.9,
  muster: 12, aggro: 9, trace: 2 * SCAN_TIME };

// Light street hostiles that go for a real soldier; they leave an impostor in uniform alone.
export const SMALL = new Set(['mite', 'walker', 'skitter']);
export const SOLDIER_COAT = [0.24, 0.29, 0.17];
// Street habits and their start shares (tuning guesses). Disguises roll from the same table, so
// a walk-up, a runner or a knot is a reason to look closer, never a verdict.
export const HABITS = [['stroll', 0.33], ['approach', 0.22], ['wary', 0.2], ['gather', 0.25]];
export function rollHabit(rng) { return HABITS[rng.weighted(HABITS.map(h => h[1]))][0]; }

// A pedestrian in uniform. The real one carries a soldier's health; an impostor's apparent body
// is the same size, so the shots it takes before anything changes are no tell either.
export function makeSoldier(e) {
  e.soldier = true; e.habit = 'stroll'; e.uniform = SOLDIER_COAT;
  e.outfit = (e.look >> 1) % 2 === 0 ? 'woman_worker' : 'man_worker';
  if (e.isMimic) e.cover = e.coverMax = LURK.soldierHp;
  else e.hp = e.maxHp = LURK.soldierHp;
}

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
  if (r.mode === 'raid' && e.outlineT <= 0 && !r.world.hasLos(r.player.x, r.player.z, e.x, e.z)) escapeLurker(r, e);
}

// Gone: no corpse, kill credit or drops. A hidden monster the operator wounded and then let go
// answers with a wave where it hid, and says so; one that slipped away untouched stays quiet.
export function escapeLurker(r, e) {
  e.escaped = e.dead = true;
  if (!e.wounded) return 0;
  r.escapes = (r.escapes || 0) + 1;
  const n = escapeWave(r, e.x, e.z);
  r.banner('HIDDEN MONSTER ESCAPED', 'Its wave rises where it hid.', '#ff6a6a');
  r.toast('A hidden monster was allowed to escape', '#ff6a6a', 'warning');
  const sound=r.sfx('wave');
  if(n)r.onPresentation?.('lurker.escape',null,e,null,[sound]);
  return n;
}

// LURK.wave hostiles from the local roster at the refuge, under the hostile cap.
export function escapeWave(r, x, z) {
  const w = r.world, zone = Math.max(1, w.zoneAt(x, z)), heat = r.threat?.heat || 0;
  const room = Math.min(LURK.wave, HOSTILE_CAP - r.hostileCount());
  let n = 0;
  for (let tries = 0; n < room && tries < room * 4; tries++) {
    const s = w.randomFree(r.rSpawn, x, z, 0.6, 4.5, 0.5);
    // Never spilled into the Shelter from a street outside it.
    if (!s || (w.zoneAt(s.x, s.z) === 0 && w.zoneAt(x, z) !== 0)) continue;
    const m = r.spawnEnemy(pickKind(r, heat, zone), s.x, s.z, { state: 'hunt' });
    m.fromWave = true; m.escapeWave = true;
    r.emit({ t: 'spawnfx', x: s.x, z: s.z });
    n++;
  }
  r.aliveHostile = (r.aliveHostile || 0) + n;
  if (n) r.emit({ t: 'shake', amount: 0.25 });
  return n;
}

// A fright sends the walk-up kind to the operator for help and scatters the rest. A soldier
// holds its ground. Pedestrians spawned without a habit keep the older one-in-three roll.
export function frighten(r, c, scatter = true) {
  if (c.state !== 'civ' || c.helpUntil > r.time || c.soldier) return;
  // The roll is still drawn so a fright never shifts the AI stream other bodies share.
  const roll = r.rAi.chance(1 / 3), seek = c.habit ? c.habit === 'approach' : roll;
  if (!c.soughtHelp && dist(c.x, c.z, r.player.x, r.player.z) <= LURK.approach && seek) {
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
    if (c.dead || c.isMimic || c.patient || c.soldier || c.state !== 'civ' || c.helpUntil > r.time || dist(e.x, e.z, c.x, c.z) > LURK.gather || !sight(r, e, c) || !r.world.walkLine(e.x, e.z, c.x, c.z)) continue;
    if (c.caller && !c.caller.dead && c.caller !== e) continue;
    c.caller = e;
    if (r.time - e.alertAt >= LURK.take && dist(e.x, e.z, c.x, c.z) <= 2 && r.hostileCount() < HOSTILE_CAP) {
      const { hpMul, dmgMul } = r.scaleAt('walker', c.x, c.z), b = ENEMIES.walker;
      Object.assign(c, { kind: 'walker', isMimic: true, state: 'hunt', hp: b.hp * hpMul, maxHp: b.hp * hpMul, dmg: b.dmg * dmgMul, xp: b.xp, credits: b.credits, humanT: 0, atkCd: 1, caller: null });
      e.taken = true;
      r.emit({ t: 'beam', x: e.x, z: e.z, x2: c.x, z2: c.z, col: [0.7, 0.3, 1], life: 0.45, k: 3 });
      r.emit({ t: 'reveal', x: c.x, z: c.z }); soundAtRelease(r,'lurker.assimilate',e,c,'reveal',c.x,c.z);
      break;
    }
    if (++n === 2) break;
  }
}

export function followCaller(r, c, dt) {
  const e = c.caller;
  if (!e) return false;
  if (e.dead || e.taken || e.state === 'flee' || !r.humanLooking(e) || dist(c.x, c.z, e.x, e.z) > LURK.gather || !sight(r, c, e)) { c.caller = null; return false; }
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
          r.onPresentation?.(direct?'lurker.direct':'lurker.ambush',e);
          if (d < reach + 0.6 && sight(r, e, p) && r.damagePlayer(e.dmg * (direct ? 1 : 2.5), e.x, e.z, { src: e, hitKind:'direct', source: direct ? 'Lurker slash' : 'Ambush' })) r.leech(e, e.dmg);
          if (!direct) { e.spent = true; breakAway(r, e); }
          e.nextSwing = r.time + 1.8;
        }
      } else if (!e.spent && d <= LURK.approach && sight(r, e, p)) {
        if (direct) { r.armLurker(e); r.updateAffixes(e, dt, d); }
        if (d > reach) walk(r, e, p, direct ? 3.4 : LURK.pace, dt, reach - 0.1);
        else if (!(e.nextSwing > r.time)) {
          e.face = Math.atan2(p.z - e.z, p.x - e.x); e.tellT = r.warn(direct ? 0.8 : 0.55);
          r.onVfxWarning?.(direct?'lurker.direct':'lurker.ambush',e,e,e,()=>e.dead?0:e.tellT);
          if (direct) r.emit({ t: 'slash', x: e.x, z: e.z, angle: e.face, r: reach, half: 0.7, col: [1, 0.48, 0.25] });
          r.sfx(direct ? 'clank' : 'warn', e.x, e.z);
        }
      } else return false;
      return true;
    }
    case 'heelprint': {
      if (e.stamp) {
        if (r.time >= e.stamp.until) {
          r.onPresentation?.('lurker.heelprint',e,e.stamp);
          if (dist(p.x, p.z, e.stamp.x, e.stamp.z) > LURK.stamp) r.damagePlayer(e.dmg * 1.8, e.x, e.z, { src: e, source: 'Heelprint' });
          e.stamp = null; e.spent = true;
        }
      } else if (!e.spent && d < 14 && sight(r, e, p)) {
        const mark=e.stamp = { x: p.x, z: p.z, until: r.time + r.warn(3) };
        r.onVfxWarning?.('lurker.heelprint',e,mark,mark,()=>!e.dead && e.stamp===mark ? mark.until-r.time : 0);
        r.emit({ t: 'beam', x: e.x, z: e.z, x2: p.x, z2: p.z, life: 0.35, col: [0.9, 0.65, 0.26] });
      }
      return !e.spent;
    }
    case 'thief':
      if (d > 110 && r.mode === 'raid') { r.toast('The radio thief got away', '#ff8a80', 'warning'); escapeLurker(r, e); return true; }
      if (d < 0.1 || d > 25) return false;
      r.moveEnemy(e, (e.x - p.x) / d, (e.z - p.z) / d, 2.6, dt); return true;
    default: return false;
  }
}

// ---- street habits (t218u) ----
// What an unhurried pedestrian does when nothing else is asking: stroll (the caller's own walk
// between pedestrian points), walk up to the operator for a while, keep a wide berth, or stand in
// a knot of two to four. Returns true when the habit moved the body this frame.
export function streetHabit(r, e, dt, d) {
  const p = r.player;
  if (p.dead) return false;
  switch (e.habit) {
    case 'approach':
      if (e.curiousUntil > r.time) { walk(r, e, p, 2, dt, 1.6); return true; }
      if (d < LURK.curious && d > 3 && !(e.curiousNext > r.time)) {
        e.curiousNext = r.time + 1;
        if (!sight(r, e, p)) return false;
        e.curiousUntil = r.time + LURK.curiousFor; e.curiousNext = e.curiousUntil + 20;
        return true;
      }
      return false;
    case 'wary':
      if (d < LURK.berth && d > 0.1) {
        r.moveEnemy(e, (e.x - p.x) / d, (e.z - p.z) / d, 2.4, dt);
        e.tx = e.x; e.tz = e.z; e.waitT = 0;
        return true;
      }
      return false;
    case 'gather': return knotTick(r, e, dt);
    default: return false;
  }
}

function joinKnot(r, e) {
  const knots = r.knots || (r.knots = []);
  for (let i = knots.length - 1; i >= 0; i--) if (knots[i].until <= r.time) knots.splice(i, 1);
  let best = null, bd = LURK.gather;
  for (const k of knots) {
    const d = dist(e.x, e.z, k.x, k.z);
    if (k.n < LURK.knot && d < bd && r.world.walkLine(e.x, e.z, k.x, k.z)) { best = k; bd = d; }
  }
  if (!best) {
    if (r.world.zoneAt(e.x, e.z) === 0 && e.isMimic) return;
    best = { x: e.x, z: e.z, n: 0, until: r.time + r.rStreet.range(25, 45) };
    knots.push(best);
  }
  e.knot = best; e.knotSlot = best.n++;
}

function knotTick(r, e, dt) {
  if (e.knot && e.knot.until <= r.time) { e.knot = null; e.knotNext = r.time + 12; e.tx = e.x; e.tz = e.z; return false; }
  if (!e.knot) {
    if (e.knotNext > r.time) return false;
    e.knotNext = r.time + 3;
    joinKnot(r, e);
    if (!e.knot) return false;
  }
  const k = e.knot, a = e.knotSlot * 2.2 + k.x, at = { x: k.x + Math.cos(a) * 1.1, z: k.z + Math.sin(a) * 1.1 };
  if (dist(e.x, e.z, at.x, at.z) > 0.3) walk(r, e, at, 1.45, dt);
  else e.face = Math.atan2(k.z - e.z, k.x - e.x);
  return true;
}

// ---- linger assimilation (t218u) ----
// An unrevealed hidden one standing in a knot (two or more other people within LURK.group) works
// on it while the operator stays within LURK.gather. After LURK.take seconds the nearest ordinary
// pedestrian turns into a small monster, then another every LURK.takeEvery seconds. Patients,
// soldiers and other disguises are never taken; the hostile cap holds. Any hidden one can do it,
// whatever play it rolled; a Choir Thread still beckoning uses its own conversion first.
export function lingerTick(r, e, dt, d) {
  if ((e.lurker === 'assimilate' && !e.taken) || r.mode === 'tutorial' || r.mode === 'hub') return;
  if ((e.groupT = (e.groupT ?? 0) - dt) <= 0) {
    e.groupT = 0.25;
    let n = 0;
    for (const c of r.enemies) if (c !== e && !c.dead && r.humanLooking(c) && dist(e.x, e.z, c.x, c.z) <= LURK.group) n++;
    e.groupN = n;
  }
  const near = !r.player.dead && d <= LURK.gather && e.groupN >= 2;
  e.lingerT = near ? (e.lingerT || 0) + dt : Math.max(0, (e.lingerT || 0) - 2 * dt);
  if (e.lingerT < LURK.take || e.nextTake > r.time || r.hostileCount() >= HOSTILE_CAP) return;
  let victim = null, bd = LURK.group;
  for (const c of r.enemies) {
    if (c.dead || c.isMimic || c.patient || c.soldier || c.state !== 'civ') continue;
    const dc = dist(e.x, e.z, c.x, c.z);
    if (dc <= bd) { bd = dc; victim = c; }
  }
  if (!victim) return;
  e.nextTake = r.time + LURK.takeEvery;
  assimilate(r, victim, r.rStreet.chance(0.5) ? 'mite' : 'walker');
  if (!(r.assimHintAt > r.time - 20)) { r.assimHintAt = r.time; r.toast('Pedestrians are being assimilated. Find the hidden one.', '#ff8ac6', 'warning'); }
}

// The pedestrian is gone; a small monster stands where they were. No kill, no civilian count.
export function assimilate(r, c, kind) {
  c.dead = true; c.assimilated = true;
  const m = r.spawnEnemy(kind, c.x, c.z, { state: 'hunt' });
  m.face = c.face; m.assimilated = true; m.atkCd = 1;
  r.emit({ t: 'reveal', x: c.x, z: c.z }); soundAtRelease(r,'lurker.crowd',m,m,'reveal',c.x,c.z);
  return m;
}

// ---- soldiers (t218u) ----
// A soldier on the street falls in with an operator who comes within LURK.muster in sight,
// follows and fires on hostiles for LURK.escort seconds, then goes back to patrol. A real one's
// rounds land for LURK.rifleDmg; an impostor fires the same tracer and nothing lands, which is
// the only tell. Returns true while the escort drives the body.
export function soldierTick(r, e, dt, d) {
  const p = r.player;
  if (!(e.escortUntil > 0)) {
    if (e.escortDone || p.dead || d > LURK.muster || (r.mode === 'raid' && r.world.zoneAt(p.x, p.z) === 0)) return false;
    if ((e.musterT = (e.musterT ?? 0) - dt) > 0) return false;
    e.musterT = 0.3;
    if (!sight(r, e, p)) return false;
    e.escortUntil = r.time + LURK.escort; e.shotT = 0.6;
    r.toast('A soldier falls in with you', '#9fd3a8', 'link');
  }
  if (r.time >= e.escortUntil || p.dead) {
    e.escortUntil = 0; e.escortDone = true; e.target = null; e.tx = e.x; e.tz = e.z;
    r.toast('The soldier returns to patrol', '#9fd3a8', 'link');
    return false;
  }
  let t = e.target;
  if (!t || !r.isTarget(t) || dist(e.x, e.z, t.x, t.z) > LURK.rifle * 1.3) {
    t = null; let bd = LURK.rifle;
    for (const o of r.enemies) {
      if (!r.isTarget(o) || o.decoyT !== undefined) continue;
      const od = dist(e.x, e.z, o.x, o.z);
      if (od < bd) { bd = od; t = o; }
    }
    e.target = t;
  }
  e.shotT = (e.shotT ?? 0) - dt;
  if (t) {
    const td = dist(e.x, e.z, t.x, t.z);
    if (td > LURK.rifle * 0.75) walk(r, e, t, 3.2, dt, LURK.rifle * 0.7);
    e.face = Math.atan2(t.z - e.z, t.x - e.x);
    if (e.shotT <= 0) {
      e.shotT = LURK.rifleCd;
      if (td <= LURK.rifle && r.world.hasLos(e.x, e.z, t.x, t.z)) soldierShot(r, e, t);
    }
  } else if (d > 2.8) walk(r, e, p, 3.4, dt, 2.4);
  return true;
}

export function soldierShot(r, e, t) {
  // The apparent shot must look the same from an escort and an impostor.
  r.emit({ t: 'beam', x: e.x, y: r.bodyY(e) + 1.3, z: e.z, x2: t.x, y2: r.aimHeightOf(t), z2: t.z, col: [1, 0.86, 0.5], life: 0.08, w: 0.05, k: 4 });
  soundAtRelease(r,'lurker.rifle',e,e,'sentry',e.x,e.z);
  if (e.isMimic) { e.blanks = (e.blanks || 0) + 1; return 0; }
  return r.damageEnemy(t, LURK.rifleDmg, { ally: true, fx: e.x, fz: e.z });
}

// ---- what hangs over a body that still looks human ----
// Only a completed Scan names anything: the kind, its awareness, the lurker's play and the elite
// pip. A wound, an engagement or a play never does. An innocent and a disguise wounded alike get
// the same plain bar on the same apparent body, and a soldier's longer trace reads the same for
// the real one and an impostor until it completes.
export function apparentShare(e) {
  return e.isMimic ? (e.coverMax ? e.cover / e.coverMax : 1) : e.maxHp ? e.hp / e.maxHp : 1;
}
export function overhead(r, e) {
  if (e.dead || e.untargetable || !r.humanLooking(e)) return null;
  const share = apparentShare(e), hurt = share < 1 ? share : null;
  if (e.traceT > 0) return { tag: 'trace', s: Math.ceil(e.traceT), share: 1 - e.traceT / LURK.trace, hurt };
  if (e.isMimic && e.scanned && (e.outlineT > 0 || e.linkT > 0)) {
    const named = e.outlineT > 0;
    return { tag: 'traced', aware: e.aware, kind: named ? (e.displayName ?? ENEMIES[e.kind].name) : null, pct: named ? Math.round(e.aware * 100) : null,
      play: named && PLAYS[e.lurker] ? PLAYS[e.lurker] : null, elite: named && !!e.elite, hurt };
  }
  if (e.humanT > 0) return { tag: 'human', hurt };
  return hurt === null ? null : { tag: 'hurt', hurt };
}

// ---- Scan suggestion ----
// Among three or more pedestrians within LURK.approach, with Scan ready and no pulse for
// LURK.lastPulse seconds, suggest a pulse at most once per LURK.hint seconds. It never scans.
export function scanHint(r) {
  const p = r.player;
  if (r.mode !== 'raid' || p.dead || p.cd.scan > 0 || r.driving) return false;
  if (r.time - (r.lastPulse ?? -1e9) < LURK.lastPulse || r.time - (r.hintAt ?? -1e9) < LURK.hint) return false;
  if (r.world.zoneAt(p.x, p.z) === 0) return false;
  let n = 0;
  for (const e of r.enemies) if (!e.dead && (e.state === 'civ' || e.state === 'disguised' || e.state === 'suspicious') && dist(e.x, e.z, p.x, p.z) <= LURK.approach) n++;
  if (n < 3) return false;
  r.hintAt = r.time;
  r.toast('Hidden ones may walk among these pedestrians. Scan can reveal them.', '#ff8ac6', 'scan');
  return true;
}

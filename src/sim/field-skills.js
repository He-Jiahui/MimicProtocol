import { soundAtRelease } from './presentation-cues.js';
import { contact, areaContact } from './accessory-combat.js';
// Field trial kits. All start values are tuning guesses. Device pulses and delayed
// shots never count as deliberate contact with a human-looking figure.
import { launchSpark, advanceSpark } from './seam-sparks.js';
import { angleDiff, dist, TAU } from '../core/math.js';
import { CHEST, CLASSES, ENEMIES, MELEE_UP } from './data.js';
import { CLASS_RESOURCE } from './skill-data.js';
import { atShelter } from './shelter.js';
import { launchBurst, advanceBurst } from './planar-motion.js';
import { aimDir, clampAim, landing, dodge, clearRoute } from './skill-movement.js';

const seam = CLASSES.seamwright.color, ink = CLASSES.surveyor.color, SEAM = CLASS_RESOURCE.seamwright;
const slow = (e, seconds) => { e.st.slowT = Math.max(e.st.slowT || 0, seconds); };
const point = (raid, p) => ({ x: p.x, z: p.z, fy: raid.bodyY(p) });
// A thrust reaches 2.2 m over its own floor, like any blade.
const REACH = { up: MELEE_UP };

// ---- Seamwright: thrust for combo, pulsing magnetic traps, wreckage for a double ----
// Three combo points load one trap charge. At full charges the third point waits for room.
function settleCombo(raid, p) {
  while (p.comboPoints >= SEAM.combo - 1e-9 && p.charges < SEAM.max) {
    p.comboPoints = Math.max(0, p.comboPoints - SEAM.combo); p.charges++;
    raid.emit({ t: 'ring', x: p.x, z: p.z, r: 1.2, col: seam, life: 0.3, k: 3 });
    raid.sfx('pickup');
  }
  p.comboPoints = Math.min(SEAM.combo, p.comboPoints);
}
function addCombo(raid, p, n) {
  p.comboPoints = (p.comboPoints || 0) + n * p.cgain;
  settleCombo(raid, p);
}

// One thrust from `from` (the operator or the double) along angle a; every body in the cone is
// shoved on along the thrust. Only the operator's thrust is deliberate, and then only the body
// nearest the aim line can wound a figure that looks human. Returns the hostiles struck.
function thrust(raid, from, a, m, deliberate,ticket) {
  const dx = Math.cos(a), dz = Math.sin(a);
  const inCone = (e) => {
    const ex = e.x - from.x, ez = e.z - from.z, d = Math.hypot(ex, ez);
    if (d > e.r + from.r && Math.abs(angleDiff(a, Math.atan2(ez, ex))) > m.halfArc) return false;
    return raid.world.hasLos(from.x, from.z, e.x, e.z);
  };
  const candidates=[];let aimed = null, best = Infinity, struck = 0;
  if (deliberate) raid.forRadius(from.x, from.z, m.range, (e) => {
    if (!inCone(e)) return;
    const ex = e.x - from.x, ez = e.z - from.z, off = Math.abs(ex * dz - ez * dx);
    if (raid.humanLooking(e) && (ex * dx + ez * dz <= 0 || off > e.r)) return;
    candidates.push(e);
    if (off + Math.hypot(ex, ez) * 0.01 < best) { best = off + Math.hypot(ex, ez) * 0.01; aimed = e; }
  }, REACH);
  const spend=contact(raid,ticket,from,candidates,e=>Math.abs((e.x-from.x)*dz-(e.z-from.z)*dx));
  raid.forRadius(from.x, from.z, m.range, (e) => {
    if (!inCone(e)) return;
    // Judge the body before the hit can reveal it: a disguise pays no combo.
    const valid = raid.isTarget(e);
    if (!valid && e !== aimed) return;
    raid.playerHit(e, m.damage, deliberate ? 'melee' : 'summon', { direct:deliberate, source: deliberate ? 'Seam Thrust' : 'Pattern Double thrust', melee: true, aimed: e === aimed, knock: m.knock, fx: from.x - dx * 2, fz: from.z - dz * 2 });
    if (valid) struck++;
  }, REACH);
  raid.emit({ t: 'slash', x: from.x, z: from.z, r: m.range, half: 0.3, angle: a, col: seam });
  raid.emit({ t: 'beam', x: from.x + dx * 0.5, z: from.z + dz * 0.5, x2: from.x + dx * m.range, z2: from.z + dz * m.range, col: seam, life: 0.12, w: 0.16, k: 4 });
  spend?.();return struck;
}
function rejoinOperator(raid, s) {
  if (!s?.rejoin) return;
  Object.assign(s, point(raid, raid.player), { rejoin: false, dash: null });
  raid.world.place(s);
}
function activeDouble(raid) {
  const s = raid.summons.find(s => s.kind === 'double');
  rejoinOperator(raid, s);
  return s;
}
function doubleThrust(raid, s, angle, m) {
  s.face = angle; s.swingT = 0.2; s.cd = raid.skillBuild.slots.r.params.interval;
  thrust(raid, s, angle, m, false); raid.sfx('slash', s.x, s.z);
}
// Commit to a direction on cast. The approach has at most one attack interval of travel;
// a body that moves away before landing can still evade the cone.
function thrustApproach(raid, from, target, m) {
  const dx = target.x - from.x, dz = target.z - from.z, d = Math.hypot(dx, dz);
  if (d <= m.range + target.r) return null;
  const step = raid.skillBuild.slots.s.params, speed = step.distance / step.duration;
  const distance = Math.min(d - m.range, speed * m.interval);
  if (!clearRoute(raid.world, from, from.x + dx / d * distance, from.z + dz / d * distance, from.r)) return null;
  return { dx, dz, t: distance / speed, distance };
}
function seamThrust(raid, p, input, m) {
  p.cd.m1 = m.interval;
  // Live controls supply the sight pick (zero means empty). Coordinate-only inputs must
  // actually overlap a body; aiming into open ground never selects a nearby hostile.
  const target = !p.webT && raid.nearestTarget(p.x, p.z, Infinity, e =>
    (input.aimPick != null ? input.aimPick === e.id : dist(e.x, e.z, input.aimX, input.aimZ) <= e.r) &&
    raid.inReachY(e, raid.bodyY(p), REACH.up) && raid.world.hasLos(p.x, p.z, e.x, e.z));
  const angle = target ? Math.atan2(target.z - p.z, target.x - p.x) : p.face;
  const dash = target && thrustApproach(raid, p, target, m);
  const ticket=raid.ticket;
  let approach;
  const strike = () => {
    p.face = angle; p.swingT = 0.2;
    const struck = thrust(raid, p, angle, m, true,ticket);
    if (struck) addCombo(raid, p, m.combo * (raid.skillBuild.rules.crowdSeam ? Math.min(SEAM.combo, struck) : 1));
    const sound=raid.sfx('slash'); raid.noise(p.x, p.z, m.noise);
    raid.onPresentation?.('seamThrust',p,p,null,[sound],approach);
  };
  if (dash) {
    raid.startDash(dash.dx, dash.dz, dash.distance, dash.t, 0, strike);
    approach=p.dash; raid.onVfxWarning?.('seamThrust',p,approach,p,()=>p.dash===approach ? approach.t : 0);
  }
  else strike();
  const s = activeDouble(raid);
  if (!s) return;
  s.mimicked = true;
  const copy = dash && thrustApproach(raid, s, target, m);
  const bearing = dash ? Math.atan2(target.z - s.z, target.x - s.x) : angle;
  if (copy) {
    s.face = bearing;
    s.dash = launchBurst(copy.dx, copy.dz, copy.distance, copy.t);
    s.dash.onEnd = () => doubleThrust(raid, s, bearing, m);
  } else doubleThrust(raid, s, bearing, m);
}

const traps = (raid) => raid.areas.filter(a => a.kind === 'trap' && a.t < a.life);
const poleDistance = (a, b) => Math.hypot(b.x - a.x, b.z - a.z, (b.fy ?? 0) - (a.fy ?? 0));

// Sweep the actual substep. Overlapping streams share the same per-hostile damage clock.
function hitAlongSpark(raid, m, spark, x, fy, z) {
  const dx = spark.x - x, dy = spark.fy - fy, dz = spark.z - z;
  for (const e of raid.enemies) {
    if (!raid.isTarget(e) || raid.time + 1e-9 < (e.fieldHitUntil ?? -Infinity)) continue;
    const along = Math.max(0, Math.min(1, ((e.x - x) * dx + (e.z - z) * dz) / (dx * dx + dz * dz || 1)));
    const cx = x + dx * along, cz = z + dz * along;
    if (dist(e.x, e.z, cx, cz) > e.r + spark.r || !raid.inReachY(e, fy + dy * along)) continue;
    e.fieldHitUntil = raid.time + m.linkCd;
    raid.playerHit(e, m.linkDamage * spark.share, 'skill', { source: 'Fuse Tack link', m2: true, fx: cx, fz: cz });
  }
}

export function updateTrapFields(raid, dt) {
  const m = raid.skillBuild.slots.m2.params, live = traps(raid), areas = raid.areas;
  const newest = live.reduce((a, b) => !a || a.id < b.id ? b : a, null);
  const double = newest && raid.skillBuild.rules.wireWalker && raid.summons.find(s => s.kind === 'double' && !s.rejoin && s.t > 0);
  const walkerField = double && raid.sameLevel(newest, double) && poleDistance(newest, double) <= m.linkRange &&
    raid.world.raycast(newest.x, newest.z, double.x, double.z) >= 1 ? [...live, double] : null;
  const sweep = (s, x, fy, z) => hitAlongSpark(raid, m, s, x, fy, z);
  const field = s => walkerField && s.emitterId === newest.id ? walkerField : live;
  // Sparks belong to the loaded floor. Removing an emitter changes the field but does
  // not erase the velocity, remaining flight time, or damage share of its last pulse.
  for (let i = areas.length - 1; i >= 0; i--) {
    const s = areas[i];
    if (s.kind === 'seamSpark' && !advanceSpark(s, dt, field(s), sweep)) areas.splice(i, 1);
    if (areas !== raid.areas) return;
  }
  for (const a of live) {
    while (a.fieldDue <= a.t + 1e-9) {
      const age = Math.max(0, a.t - a.fieldDue);
      a.fieldDue += m.linkCd;
      for (let i = 0; i < a.fieldCharges; i++) {
        const s = launchSpark(a, TAU * raid.rSpark.float(), m.linkWidth);
        const flying = advanceSpark(s, age, field(s), sweep);
        if (areas !== raid.areas) return; // A lethal contact can close the chapter and clear all hazards.
        if (flying) raid.addArea(s);
      }
    }
  }
}
// Spend each remnant immediately on a live double, including those carried into the cast.
function spendWreck(raid, s) {
  const extra = raid.skillBuild.slots.r.params.perWreck * raid.player.summonDur;
  s.t += extra; s.life += extra;
  // Fan consecutive placements around the double; its feet remain a legal fallback in tight spaces.
  const k = raid.skillBuild.slots.r.params, a = s.face + s.wreck++ * Math.PI / 3;
  doubleTrap(raid, s, Math.cos(a) * k.wreckRadius, Math.sin(a) * k.wreckRadius);
}
function collectWreck(raid, p) {
  const s = activeDouble(raid);
  if (s) spendWreck(raid, s);
  else if (p.wreckage < SEAM.wreckMax) p.wreckage++;
  else return false;
  return true;
}
function dropWreck(raid, x, z) {
  const m = raid.skillBuild.slots.m2.params, p = raid.player;
  const w = raid.addArea({ kind: 'wreck', x, z, r: 0.6, life: m.wreckLife, col: seam,
    step: () => {
      if (p.dead || p.classId !== 'seamwright' || dist(x, z, p.x, p.z) > m.pickup || !raid.sameLevel(w, p)) return;
      if (!collectWreck(raid, p)) return;
      w.life = w.t;
      raid.emit({ t: 'pickup', x, z, col: seam }); raid.sfx('pickup'); raid.payoff('wreck');
    } });
  return w;
}
// Only the first blast needs a trigger. Its fixed expiry also bounds catch-up on slow frames.
function setTrap(raid, x, z, share = 1, by = 'operator', ticket=null) {
  const m = raid.skillBuild.slots.m2.params, short = raid.skillBuild.rules.shortFuse;
  const linger = short ? m.quickLinger : m.linger;
  // Keep the budget across loaded and dormant floors. Expire in place: wreckage pickups can
  // deploy traps while updateAreas is iterating, and must not shift its current index.
  const budget = raid.seamTraps ??= new Set();
  if (budget.size >= m.maxTraps) {
    const oldest = budget.values().next().value;
    oldest.kind = 'spentTrap'; oldest.life = oldest.t; budget.delete(oldest);
  }
  const fire = (first=false) => {
    const spend=first && areaContact(raid,ticket,a,a.r);
    raid.forRadius(x, z, a.r, (e) => {
      if (!raid.isTarget(e)) return;
      raid.playerHit(e, share * m.damage, 'skill', { direct:!!(first && ticket), source: by === 'operator' ? 'Fuse Tack' : 'Pattern Double trap', m2: true, fx: x, fz: z, impactMul: 2 });
      if (e.dead) return;
      slow(e, m.slow);
      if (!ENEMIES[e.kind].boss && e.kind !== 'titan') e.stunT = Math.max(e.stunT || 0, m.stun);
    });
    if(spend)spend();
    raid.emit({ t: 'explode', x, z, r: a.r, col: seam, shake: 0.04 });
    raid.emit({ t: 'ring', cast: 'sparkNova', x, z, fy: a.fy, r: a.r, col: seam });
    raid.sfx('pop', x, z);
  };
  // Every placement makes one charged device, including a copy or a wreckage-funded trap.
  const a = raid.addArea({ kind: 'trap', x, z, r: ticket?m.radius:(m.radiusBase??m.radius), life: m.life, col: seam, delay: short ? m.quickDelay : m.delay, fired: false, links: [], fieldCharges: 1, fieldDue: m.linkCd, by, share,
    step: () => {
      if (a.fired) {
        while (a.nextBlast <= a.t + 1e-9 && a.nextBlast < a.life - 1e-9) {
          a.nextBlast += m.blastInterval; fire();
        }
      } else if (a.t < a.life && a.t >= a.delay - 1e-9) {
        let hostile = false;
        raid.forRadius(x, z, a.r, (e) => { hostile ||= raid.isTarget(e); });
        if (hostile) {
          a.fired = true; a.life = a.t + linger; a.nextBlast = a.t + m.blastInterval; fire(true); raid.payoff('trap');
        }
      }
    },
    end: () => { budget.delete(a); if (by === 'operator') dropWreck(raid, x, z); },
  });
  budget.add(a);
  const sound=raid.sfx('deploy', x, z);
  if (by==='operator') raid.onPresentation?.('fuseTack',raid.player,a,null,[sound]);
  return a;
}
function doubleTrap(raid, s, dx, dz) {
  const aim = { aimX: s.x + dx, aimZ: s.z + dz };
  const [x, z] = landing(raid, s, ...clampAim(s, aim, raid.skillBuild.slots.m2.params.range));
  if (raid.world.circleFree(x, z, 0.25)) setTrap(raid, x, z, 1, 'double');
  else setTrap(raid, s.x, s.z, 1, 'double');
}
function fuseTack(raid, p, input, m) {
  if (!raid.copying && !(p.charges > 0)) return false;
  const [x, z] = landing(raid, p, ...clampAim(p, input, m.range));
  if (!raid.world.circleFree(x, z, 0.25)) return false;
  if (!raid.copying) { p.charges--; settleCombo(raid, p); }
  setTrap(raid, x, z, raid.powerMul,'operator',raid.ticket);
  const s = !raid.copying && activeDouble(raid);
  if (s) { s.mimicked = true; doubleTrap(raid, s, input.aimX - p.x, input.aimZ - p.z); }
  raid.setCd('m2', m.cd);
}
// A plain dash. Scrap Step (tree) turns one charge into banked wreckage as it goes.
function slipStep(raid, p, input, m) {
  if (raid.skillBuild.rules.scrapStep && p.charges > 0 && collectWreck(raid, p)) {
    p.charges--; settleCombo(raid, p);
    raid.emit({ t: 'pickup', x: p.x, z: p.z, col: seam });
  }
  dodge(raid, input, m);
  const s = activeDouble(raid);
  if (s) {
    const [dx, dz] = raid.dodgeDir(input);
    s.mimicked = true; s.dash = launchBurst(dx, dz, m.distance, m.duration); s.face = Math.atan2(dz, dx);
  }
}

// The double draws attacks like a post, but only its timer or a recast can retire it.
// One at a time; a new cast replaces it and spends the banked wreckage on its time.
function patternDouble(raid, p, _input, m) {
  for (const s of raid.summons.filter((s) => s.kind === 'double')) raid.removeSummon(s);
  const wreck = Math.min(SEAM.wreckMax, p.wreckage || 0), life = m.life * p.summonDur;
  p.wreckage = 0;
  const side = p.face + Math.PI / 2, ox = p.x + Math.cos(side) * 0.9, oz = p.z + Math.sin(side) * 0.9;
  const open = raid.world.circleFree(ox, oz, 0.45) && raid.world.raycast(p.x, p.z, ox, oz) >= 1;
  const s = { id: raid.nextId++, kind: 'double', x: open ? ox : p.x, z: open ? oz : p.z, r: 0.5, face: p.face, t: life, life, wreck: 0, post: true, fired: raid.time, cd: 0.2, trapCd: m.trapWait, traps: m.traps, swingT: 0, animT: 0, moving: false, buffT: 0 };
  if (raid.world.hasHeight) s.fy = raid.bodyY(p);
  raid.summons.push(s);
  for (let i = 0; i < wreck; i++) spendWreck(raid, s);
  raid.emit({ t: 'ring', x: s.x, z: s.z, r: 1.4, col: seam, life: 0.35, k: 4 });
  soundAtRelease(raid,'patternDouble',p,s,'ult'); raid.setCd('r', m.cd);
  return true;
}
function stepToward(raid, s, x, z, speed, dt) {
  const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
  if (d < 1e-9) { s.moving = false; return; }
  const k = Math.min(d, speed * dt) / d;
  moveDouble(raid, s, dx * k, dz * k, speed * dt);
}
function moveDouble(raid, s, dx, dz, stride) {
  const w = raid.world, nx = s.x + dx, nz = s.z + dz;
  s.moving = false;
  if (w.hasHeight && w.walkDrop(s.x, s.z, nx, nz) !== 0) return;
  s.x = nx; s.z = nz; w.resolveCircle(s, s.r * 0.8);
  if (s.fy !== undefined) s.fy = w.floorAt(s.x, s.z);
  s.moving = true; s.animT += stride * 2.2;
}
// The double fights on its own: it closes on the nearest hostile it can see, thrusts on its own
// clock, sets its private traps under a hostile within trap range, and returns when it strays
// past the leash. Its thrusts are never deliberate and pay the operator no combo.
export function tickDouble(raid, s, dt) {
  const p = raid.player, B = raid.skillBuild, m1 = B.slots.m1.params, m2 = B.slots.m2.params, k = B.slots.r.params;
  rejoinOperator(raid, s);
  s.fired = raid.time; // it keeps drawing fire for as long as it stands
  s.cd -= dt; s.trapCd -= dt; if (s.swingT > 0) s.swingT -= dt;
  const mimic = s.mimicked || !!s.dash;
  s.mimicked = false;
  if (s.dash) {
    const dash = s.dash;
    advanceBurst(dash, dt, (dx, dz) => {
      // Sweep the integrated displacement through the same ground resolver as pursuit.
      const travel = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(travel / 0.25));
      for (let i = 0; i < n; i++) moveDouble(raid, s, dx / n, dz / n, travel / n);
    });
    if (!dash.t) { s.dash = null; dash.onEnd?.(); }
  }
  const away = dist(s.x, s.z, p.x, p.z), stray = away > k.leash;
  const tgt = mimic || stray ? null : raid.nearestTarget(s.x, s.z, k.seek, (e) => raid.sameLevel(e, s), true);
  if (tgt) {
    const d = dist(s.x, s.z, tgt.x, tgt.z);
    s.face = Math.atan2(tgt.z - s.z, tgt.x - s.x);
    if (d > m1.range * 0.6 + tgt.r) stepToward(raid, s, tgt.x, tgt.z, k.speed, dt); else s.moving = false;
    if (s.cd <= 0 && d <= m1.range + tgt.r) {
      doubleThrust(raid, s, s.face, m1);
    }
    if (!B.rules.wireWalker && s.traps > 0 && s.trapCd <= 0 && d <= m2.range && raid.world.circleFree(tgt.x, tgt.z, 0.25)) { s.traps--; setTrap(raid, tgt.x, tgt.z, 1, 'double'); }
  } else if (!mimic && away > 2.2) { s.face = Math.atan2(p.z - s.z, p.x - s.x); stepToward(raid, s, p.x, p.z, k.speed * (stray ? 1.4 : 1), dt); }
  else if (!s.dash) s.moving = false;
}

// ---- Offset Reader: mark, break, stake ----
// A mark is the reader's own field (st.offsetMark), never Suppression or a Summoner Mark.
// Only valid targets are marked, broken, tethered: a human-looking body never is.
const BREAK = [0.86, 0.72, 1];
const marked = (p) => (p.readerMarks = (p.readerMarks || []).filter((e) => !e.dead && e.st.offsetMark));
function markBody(raid, p, e) {
  if (e.st.offsetMark || !raid.isTarget(e)) return;
  const list = marked(p), cap = raid.skillBuild.slots.m1.params.marks;
  e.st.offsetMark = true; list.push(e);
  while (list.length > cap) list.shift().st.offsetMark = false;
  raid.emit({ t: 'ring', x: e.x, z: e.z, r: 1.1, col: ink, k: 3 });
}
const gainDeathMark = (p) => { p.deathMarks = Math.min(CLASS_RESOURCE.surveyor.max, p.deathMarks + 1); };
// Lock the position and height when armed. Moving out before the fuse ends dodges the blast.
function armBreak(raid, e, { m2 = true, share = 1, age = 0, ticket=null, manual=false, scored=false } = {}) {
  const m = raid.skillBuild.slots.m2.params, { x, z } = e;
  const radius = m2 ? (manual?m.radius:(m.radiusBase??m.radius)) : raid.skillBuild.slots.r.params.pulseRadius;
  const fy = raid.aloft(e) ? e.ay : raid.bodyY(e);
  let fuse;
  const detonate = () => {
    const spend=areaContact(raid,ticket,{x,z,fy},radius);
    if (m2) gainDeathMark(raid.player);
    raid.forRadius(x, z, radius, (body) => {
      if (!raid.isTarget(body)) return;
      body.stunT = Math.max(body.stunT || 0, m.stun); slow(body, m.slow);
      // Open the M2 cooldown-cut window before damage, including a lethal first hit.
      if (m2) body.st.breakUntil = Math.max(body.st.breakUntil || 0, raid.time + m.window);
      raid.playerHit(body, share * m.pop, 'skill', { source: 'Offset Break', direct:!!ticket, m2, noProc: true, fx: x, fz: z });
    }, { y: fy });
    spend?.();
    raid.emit({ t: 'explode', x, z, y: fy + 0.8, r: radius, col: BREAK, shake: 0.05 });
    raid.sfx('pop', x, z); raid.payoff('break');
    if(scored) raid.onPresentation?.('offsetBreak',raid.player,fuse??{x,z,fy});
  };
  if (age >= m.delay) detonate();
  else {
    fuse=raid.addArea({ kind: 'readerFuse', x, z, fy, r: radius, t: age, life: m.delay, col: BREAK, end: detonate });
    if(scored) raid.onVfxWarning?.('offsetBreak',raid.player,fuse);
  }
}
export function offsetDeath(raid, e) {
  const p = raid.player;
  if (p.classId !== 'surveyor') return;
  const stake = e.readerTether, inBreak = e.st.breakUntil > 0 && e.st.breakUntil >= raid.time - 1e-9, wasMarked = !!e.st.offsetMark;
  e.st.offsetMark = false; e.readerTether = null;
  if (stake) stake.tethers.delete(e);
  if (inBreak) {
    const floor = Math.max(0, (p.ultFloorUntil || 0) - raid.time);
    if (p.cd.r > floor) p.cd.r = Math.max(floor, p.cd.r - raid.skillBuild.slots.m2.params.ultCut);
  }
  if (wasMarked) {
    gainDeathMark(p);
    armBreak(raid, e);
  }
}

function tracerIndex(raid, p, input, m) {
  const [dx, dz] = aimDir(p); p.cd.m1 = m.interval;
  const ax = Number.isFinite(input?.aimX) ? input.aimX : p.x + dx * 8, az = Number.isFinite(input?.aimZ) ? input.aimZ : p.z + dz * 8;
  const lock = raid.nearestTarget(ax, az, m.lock, (e) => raid.sameLevel(e, p) && dist(e.x, e.z, p.x, p.z) <= m.range && raid.world.hasLos(p.x, p.z, e.x, e.z));
  raid.fireBullet(p.x, p.z, dx, dz, { ticket:raid.ticket, kind: 'readerDart', source: 'Tracer Index', col: ink, dmg: m.damage, range: m.range, speed: m.speed, at: lock, home: lock, turn: m.turn,
    onHit: (e, valid) => { if (valid && !e.dead) markBody(raid, p, e); } });
  raid.sfx('shot'); raid.noise(p.x, p.z, 12);
}
function offsetBreak(raid, p, _input, m) {
  const list = marked(p);
  if (!list.length) return false;
  p.readerMarks = [];
  for (const e of list) { e.st.offsetMark = false; armBreak(raid, e, { share: raid.powerMul,ticket:raid.ticket,manual:true,scored:e===list[0] }); }
  raid.noise(p.x, p.z, 14); raid.setCd('m2', m.cd);
}
function chainStep(raid, p, input, m) {
  const [dx, dz] = aimDir(p);
  dodge(raid, raid.skillBuild.rules.backsight ? { mx: -dx, mz: -dz } : input, m);
}
// Reserve marks until there is a distinct target for each. Re-scan from the planted stake,
// so unspent marks can catch later arrivals and new marks can join an ongoing pull.
function recruit(raid, p, stake, m) {
  if (!p.deathMarks) return;
  const near = [];
  raid.forRadius(stake.x, stake.z, m.seek, (e) => {
    if (raid.isTarget(e) && !e.readerTether && raid.sameLevel(e, stake)) near.push(e);
  }, { y: stake.fy });
  const range = (e) => dist(e.x, e.z, stake.x, stake.z);
  near.sort((a, b) => range(a) - range(b) || a.id - b.id);
  for (const e of near.slice(0, p.deathMarks)) {
    // A standard Husk gets full acceleration; even a boss has a nonzero response.
    const strength = 2 / (1 + Math.sqrt(e.maxHp / m.referenceHp));
    stake.tethers.set(e, { strength, speed: 0, burn: 0 });
    p.deathMarks--; e.readerTether = stake;
    raid.emit({ t: 'beam', cast: 'chain', x: stake.x, y: stake.fy + CHEST, z: stake.z, x2: e.x, y2: raid.aimHeightOf(e), z2: e.z, col: ink, life: 0.25, w: 0.12, k: 5 });
  }
}
function pull(raid, stake, e, line, m, dt) {
  const dx = stake.x - e.x, dz = stake.z - e.z, d = Math.hypot(dx, dz);
  // Shelter owns approach/wait movement. Revealing bodies get their ground movement
  // on becoming hunters, when stepEnemy applies the same boundary as pursuit.
  if (d <= m.leash || atShelter(e) || (raid.mode === 'raid' && e.state !== 'hunt' && e.state !== 'boss')) {
    line.speed = 0; return;
  }
  const accel = m.accel * line.strength, top = m.maxSpeed * line.strength;
  const ramp = Math.min(dt, (top - line.speed) / accel);
  const travel = Math.min(d - m.leash, line.speed * ramp + 0.5 * accel * ramp * ramp + top * (dt - ramp));
  line.speed = Math.min(top, line.speed + accel * dt);
  if (raid.aloft(e)) raid.moveFlier(e, dx / d, dz / d, travel / dt, dt);
  else raid.stepEnemy(e, dx / d * travel, dz / d * travel);
}
function datumStake(raid, p, _input, m) {
  if (raid.areas.some((a) => a.kind === 'stake')) return false;
  let nextPulse = m.pulseInterval;
  const stake = raid.addArea({ kind: 'stake', ...point(raid, p), r: m.leash, life: m.life, col: ink, tethers: new Map(),
    step: (a, dt) => {
      const active = Math.min(dt, a.life - (a.t - dt));
      if (active <= 0) return;
      // Carry time past the arm point into the fuse when a step crosses it.
      while (nextPulse < a.life && nextPulse <= a.t) {
        armBreak(raid, a, { m2: false, age: a.t - nextPulse });
        nextPulse += m.pulseInterval;
      }
      recruit(raid, p, a, m);
      for (const [e, line] of a.tethers) {
        if (!raid.isTarget(e)) { e.readerTether = null; a.tethers.delete(e); continue; }
        pull(raid, a, e, line, m, active);
        line.burn += active;
        if (line.burn >= m.tick - 1e-9 || a.t >= a.life) {
          raid.playerHit(e, m.dps * line.burn, 'dot', { source: 'Datum Stake burn' }); line.burn = 0;
        }
      }
    },
    end: () => {
      for (const e of stake.tethers.keys()) e.readerTether = null;
      stake.tethers.clear();
    } });
  recruit(raid, p, stake, m);contact(raid,raid.ticket,stake,[...stake.tethers.keys()])?.();
  raid.sfx('ult'); raid.setCd('r', m.cd);
}
export const fieldSkills = { seamThrust, fuseTack, slipStep, patternDouble, tracerIndex, offsetBreak, chainStep, datumStake };

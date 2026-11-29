// Field trial kits. All start values are tuning guesses. Device pulses and delayed
// shots never count as deliberate contact with a human-looking figure.
import { angleDiff, dist } from '../core/math.js';
import { CHEST, CLASSES, ENEMIES, MELEE_UP } from './data.js';
import { CLASS_RESOURCE } from './skill-data.js';
import { aimDir, clampAim, landing, dodge } from './skill-movement.js';

const seam = CLASSES.seamwright.color, ink = CLASSES.surveyor.color, SEAM = CLASS_RESOURCE.seamwright;
const slow = (e, seconds) => { e.st.slowT = Math.max(e.st.slowT || 0, seconds); };
const point = (raid, p) => ({ x: p.x, z: p.z, fy: raid.bodyY(p) });
// A thrust reaches 2.2 m over its own floor, like any blade.
const REACH = { up: MELEE_UP };

// ---- Seamwright: thrust for combo, delayed traps that link, wreckage for a double ----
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
function thrust(raid, from, a, m, deliberate) {
  const dx = Math.cos(a), dz = Math.sin(a);
  const inCone = (e) => {
    const ex = e.x - from.x, ez = e.z - from.z, d = Math.hypot(ex, ez);
    if (d > e.r + from.r && Math.abs(angleDiff(a, Math.atan2(ez, ex))) > m.halfArc) return false;
    return raid.world.hasLos(from.x, from.z, e.x, e.z);
  };
  let aimed = null, best = Infinity, struck = 0;
  if (deliberate) raid.forRadius(from.x, from.z, m.range, (e) => {
    if (!inCone(e)) return;
    const ex = e.x - from.x, ez = e.z - from.z, off = Math.abs(ex * dz - ez * dx);
    if (raid.humanLooking(e) && (ex * dx + ez * dz <= 0 || off > e.r)) return;
    if (off + Math.hypot(ex, ez) * 0.01 < best) { best = off + Math.hypot(ex, ez) * 0.01; aimed = e; }
  }, REACH);
  raid.forRadius(from.x, from.z, m.range, (e) => {
    if (!inCone(e)) return;
    // Judge the body before the hit can reveal it: a disguise pays no combo.
    const valid = raid.isTarget(e);
    if (!valid && e !== aimed) return;
    raid.playerHit(e, m.damage, deliberate ? 'melee' : 'summon', { melee: true, aimed: e === aimed, knock: m.knock, fx: from.x - dx * 2, fz: from.z - dz * 2 });
    if (valid) struck++;
  }, REACH);
  raid.emit({ t: 'slash', x: from.x, z: from.z, r: m.range, half: 0.3, angle: a, col: seam });
  raid.emit({ t: 'beam', x: from.x + dx * 0.5, z: from.z + dz * 0.5, x2: from.x + dx * m.range, z2: from.z + dz * m.range, col: seam, life: 0.12, w: 0.16, k: 4 });
  return struck;
}
function seamThrust(raid, p, _input, m) {
  p.cd.m1 = m.interval;
  const struck = thrust(raid, p, p.face, m, true);
  if (struck) addCombo(raid, p, m.combo * (raid.skillBuild.rules.crowdSeam ? Math.min(SEAM.combo, struck) : 1));
  p.swingT = 0.2;
  raid.sfx('slash'); raid.noise(p.x, p.z, m.noise);
}

// Traps still on the floor, oldest first. Each links to the one set just before it when both
// stand on one level within linkRange with nothing solid between them.
const traps = (raid) => raid.areas.filter((a) => a.kind === 'trap' && a.t < a.life);
const linkable = (raid, a, b, m) => !!b && raid.sameLevel(a, b) && dist(a.x, a.z, b.x, b.z) <= m.linkRange && raid.world.raycast(a.x, a.z, b.x, b.z) >= 1;
// A hostile whose body touches a live line takes a cut, at most once every linkCd.
function cutLine(raid, a, b, m, share) {
  const sx = b.x - a.x, sz = b.z - a.z, l2 = sx * sx + sz * sz || 1e-6, fy = a.fy;
  for (const e of raid.enemies) {
    if (!raid.isTarget(e) || raid.time < (e.seamCutT ?? -Infinity)) continue;
    if (fy !== undefined && !raid.inReachY(e, fy)) continue;
    const t = Math.max(0, Math.min(1, ((e.x - a.x) * sx + (e.z - a.z) * sz) / l2)), cx = a.x + sx * t, cz = a.z + sz * t;
    if (Math.hypot(e.x - cx, e.z - cz) > e.r + m.linkWidth) continue;
    e.seamCutT = raid.time + m.linkCd;
    raid.playerHit(e, m.linkDamage * share, 'skill', { m2: true, fx: cx, fz: cz });
  }
}
// Wreckage: walk over it to bank it for the double (up to wreckMax).
function dropWreck(raid, x, z) {
  const m = raid.skillBuild.slots.m2.params, p = raid.player;
  const w = raid.addArea({ kind: 'wreck', x, z, r: 0.6, life: m.wreckLife, col: seam,
    step: () => {
      if (p.dead || p.classId !== 'seamwright' || p.wreckage >= SEAM.wreckMax || dist(x, z, p.x, p.z) > m.pickup || !raid.sameLevel(w, p)) return;
      p.wreckage++; w.life = w.t;
      raid.emit({ t: 'pickup', x, z, col: seam }); raid.sfx('pickup'); raid.payoff('wreck');
    } });
  return w;
}
// The trap arms after its delay, then fires once on the first pulse with a hostile inside: damage,
// paralysis (never on a boss or titan) and a slow. It holds for linger, then breaks into wreckage;
// one that never fires breaks when its life runs out. Its blast and lines skip human-looking figures.
function setTrap(raid, x, z, share = 1, by = 'operator') {
  const m = raid.skillBuild.slots.m2.params, short = raid.skillBuild.rules.shortFuse;
  const linger = short ? m.quickLinger : m.linger;
  const fire = () => {
    a.fired = true; a.life = a.t + linger;
    raid.forRadius(x, z, a.r, (e) => {
      if (!raid.isTarget(e)) return;
      raid.playerHit(e, share * m.damage, 'skill', { m2: true, fx: x, fz: z });
      if (e.dead) return;
      slow(e, m.slow);
      if (!ENEMIES[e.kind].boss && e.kind !== 'titan') e.stunT = Math.max(e.stunT || 0, m.stun);
    });
    raid.emit({ t: 'explode', x, z, r: a.r, col: seam, shake: 0.04 });
    raid.sfx('pop', x, z); raid.payoff('trap');
  };
  const a = raid.addArea({ kind: 'trap', x, z, r: m.radius, life: m.life, col: seam, delay: short ? m.quickDelay : m.delay, fired: false, link: null, by,
    step: () => {
      if (!a.fired && a.t >= a.delay - 1e-9) {
        let hostile = false;
        raid.forRadius(x, z, a.r, (e) => { hostile ||= raid.isTarget(e); });
        if (hostile) fire();
      }
      const list = traps(raid), i = list.indexOf(a);
      a.link = i > 0 && linkable(raid, a, list[i - 1], m) ? list[i - 1] : null;
      if (a.link) cutLine(raid, a, a.link, m, share);
    },
    end: () => dropWreck(raid, x, z),
  });
  raid.sfx('deploy', x, z);
  return a;
}
function fuseTack(raid, p, input, m) {
  if (!raid.copying && !(p.charges > 0)) return false;
  const [x, z] = landing(raid, p, ...clampAim(p, input, m.range));
  if (!raid.world.circleFree(x, z, 0.25)) return false;
  if (!raid.copying) { p.charges--; settleCombo(raid, p); }
  setTrap(raid, x, z, raid.powerMul);
  raid.setCd('m2', m.cd);
}
// A plain dash. Scrap Step (tree) turns one charge into banked wreckage as it goes.
function slipStep(raid, p, input, m) {
  if (raid.skillBuild.rules.scrapStep && p.charges > 0 && p.wreckage < SEAM.wreckMax) {
    p.charges--; p.wreckage++; settleCombo(raid, p);
    raid.emit({ t: 'pickup', x: p.x, z: p.z, col: seam });
  }
  dodge(raid, input, m);
}

// The double is a posted body: hostiles may choose it as a target and their blows land on it.
// One at a time; a new cast replaces it and spends the banked wreckage on its time.
function patternDouble(raid, p, _input, m) {
  for (const s of raid.summons.filter((s) => s.kind === 'double')) raid.removeSummon(s);
  const wreck = Math.min(SEAM.wreckMax, p.wreckage || 0), life = (m.life + m.perWreck * wreck) * p.summonDur;
  p.wreckage = 0;
  const side = p.face + Math.PI / 2, ox = p.x + Math.cos(side) * 0.9, oz = p.z + Math.sin(side) * 0.9;
  const open = raid.world.circleFree(ox, oz, 0.45) && raid.world.raycast(p.x, p.z, ox, oz) >= 1;
  const s = { id: raid.nextId++, kind: 'double', x: open ? ox : p.x, z: open ? oz : p.z, r: 0.5, face: p.face, t: life, life, wreck,
    hp: m.hp, maxHp: m.hp, post: true, fired: raid.time, cd: 0.2, trapCd: m.trapWait, traps: m.traps, swingT: 0, animT: 0, moving: false, buffT: 0, link: null };
  if (raid.world.hasHeight) s.fy = raid.bodyY(p);
  raid.summons.push(s);
  raid.emit({ t: 'ring', x: s.x, z: s.z, r: 1.4, col: seam, life: 0.35, k: 4 });
  raid.sfx('ult'); raid.setCd('r', m.cd);
  return true;
}
function stepToward(raid, s, x, z, speed, dt) {
  const w = raid.world, dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
  s.moving = false;
  if (d < 0.05) return;
  const k = Math.min(d, speed * dt) / d, nx = s.x + dx * k, nz = s.z + dz * k;
  if (w.hasHeight && w.walkDrop(s.x, s.z, nx, nz) !== 0) return;
  s.x = nx; s.z = nz; w.resolveCircle(s, s.r * 0.8);
  if (s.fy !== undefined) s.fy = w.floorAt(s.x, s.z);
  s.moving = true; s.animT += dt * speed * 2.2;
}
// The double fights on its own: it closes on the nearest hostile it can see, thrusts on its own
// clock, sets its private traps under a hostile within trap range, and returns when it strays
// past the leash. Its thrusts are never deliberate and pay the operator no combo.
export function tickDouble(raid, s, dt) {
  const p = raid.player, B = raid.skillBuild, m1 = B.slots.m1.params, m2 = B.slots.m2.params, k = B.slots.r.params;
  s.fired = raid.time; // it keeps drawing fire for as long as it stands
  s.cd -= dt; s.trapCd -= dt; if (s.swingT > 0) s.swingT -= dt;
  const away = dist(s.x, s.z, p.x, p.z), stray = away > k.leash;
  const tgt = stray ? null : raid.nearestTarget(s.x, s.z, k.seek, (e) => raid.sameLevel(e, s), true);
  if (tgt) {
    const d = dist(s.x, s.z, tgt.x, tgt.z);
    s.face = Math.atan2(tgt.z - s.z, tgt.x - s.x);
    if (d > m1.range * 0.6 + tgt.r) stepToward(raid, s, tgt.x, tgt.z, k.speed, dt); else s.moving = false;
    if (s.cd <= 0 && d <= m1.range + tgt.r) {
      s.cd = k.interval; s.swingT = 0.2;
      thrust(raid, s, s.face, m1, false); raid.sfx('slash', s.x, s.z);
    }
    if (!B.rules.wireWalker && s.traps > 0 && s.trapCd <= 0 && d <= m2.range && raid.world.circleFree(tgt.x, tgt.z, 0.25)) { s.traps--; setTrap(raid, tgt.x, tgt.z, 1, 'double'); }
  } else if (away > 2.2) { s.face = Math.atan2(p.z - s.z, p.x - s.x); stepToward(raid, s, p.x, p.z, k.speed * (stray ? 1.4 : 1), dt); }
  else s.moving = false;
  // Wire Walker (tree): a live line from the newest trap to the double, wherever it walks.
  if (B.rules.wireWalker) {
    const last = traps(raid).at(-1);
    s.link = linkable(raid, s, last, m2) ? last : null;
    if (s.link) cutLine(raid, s.link, s, m2, 1);
  }
}

// Log the firing position, not where the player stood when the dart landed.
function indexStylus(raid, p, input, m) {
  const from = point(raid, p), [dx, dz] = aimDir(p), y = from.fy + CHEST;
  const line = raid.lineOfFire(from.x, from.z, y);
  const dart = { kind: 'stylus', col: ink, range: m.range, speed: m.speed, dmg: m.damage };
  p.cd.m1 = m.interval;
  raid.fireBullet(from.x, from.z, dx, dz, { ...dart, y, line, onHit: (e, valid) => {
    if (!valid || p.bearings >= CLASS_RESOURCE.surveyor.max) return;
    const last = p.lastReading;
    if (!last || (raid.skillBuild.rules.subjectLedger ? last.id !== e.id : dist(last.x, last.z, from.x, from.z) >= m.baseline)) {
      p.lastReading = { ...from, id: e.id }; raid.resourceTick(1);
    }
  } });
  const post = p.sightPost;
  if (post && post.t < post.life) {
    const converging = raid.skillBuild.rules.converge, a = converging ? Math.atan2(input.aimZ - post.z, input.aimX - post.x) : p.face;
    raid.fireBullet(post.x, post.z, Math.cos(a), Math.sin(a), { ...dart, y: post.fy + CHEST, line: converging ? undefined : line,
      aimed: false, dmg: m.damage * raid.skillBuild.slots.r.params.echo });
  }
  raid.sfx('shot'); raid.noise(p.x, p.z, 12);
}
function offsetTrain(raid, p, _input, m) {
  const from = point(raid, p), [dx, dz] = aimDir(p), fixed = raid.skillBuild.rules.fixedIndex;
  const copy = raid.copying, share = raid.powerMul, line = raid.lineOfFire(from.x, from.z, from.fy + CHEST);
  const count = copy ? (p.lastTrain || 0) : p.bearings;
  if (!copy) { p.lastTrain = count; p.bearings = 0; }
  const fire = (first) => {
    if (p.dead || p.hidden || raid.over) return;
    const origin = fixed ? from : p;
    raid.fireBullet(origin.x, origin.z, dx, dz, { kind: 'indexRound', y: raid.bodyY(origin) + CHEST, line, type: 'skill', m2: true,
      col: ink, dmg: share * m.damage, range: m.range, speed: m.speed, aimed: first && !copy });
    raid.sfx('rail', origin.x, origin.z);
  };
  fire(true);
  for (let i = 1; i <= count; i++) raid.after(i * m.spacing, () => fire(false));
  raid.noise(p.x, p.z, 16); raid.setCd('m2', m.cd);
}
function tripodStep(raid, p, input, m) {
  const [dx, dz] = aimDir(p);
  dodge(raid, raid.skillBuild.rules.reverseScale ? { mx: -dx, mz: -dz } : input, m);
}
function splitBaseline(raid, p, _input, m) {
  p.sightPost = raid.addArea({ kind: 'sightpost', ...point(raid, p), r: 0.9, life: m.life, col: ink });
  raid.sfx('deploy'); raid.setCd('r', m.cd);
}
export const fieldSkills = { seamThrust, fuseTack, slipStep, patternDouble, indexStylus, offsetTrain, tripodStep, splitBaseline };

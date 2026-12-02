// Pack attacks and flight patterns for the Meridian street roster. Attack marks are fixed
// when the warning begins. All offensive effects target the operator, never bystanders.
import { angleDiff, clamp, dist } from '../core/math.js';
import { ENEMIES, SHOT_BUDGET } from './data.js';

const ARC = [0.72, 0.53, 1], RIME = [0.35, 0.85, 1], AMBER = [1, 0.6, 0.18];
const JUMP = 8, ARC_RADIUS = 1.5, DROP_RADIUS = 2.8, DROP_TIME = 0.8;

function spark(raid, from, to, life, w, cast) {
  raid.emit({ t: 'beam', cast, x: from.x, z: from.z, y: raid.aimHeightOf(from), x2: to.x, z2: to.z, y2: raid.aimHeightOf(to), col: ARC, life, w });
}
const clearArc = (raid, a, b, reach) => Math.hypot(a.x - b.x, a.z - b.z, raid.aimHeightOf(a) - raid.aimHeightOf(b)) <= reach && raid.seesBody(a.x, a.z, raid.aimHeightOf(a), b);

// One live packmate can carry the chain around cover. Break the link or sidestep the mark.
export function coilBrain(raid, e, dt, d) {
  const p = raid.player, base = ENEMIES.coilwick;
  let from = null;
  if (d <= base.range + JUMP) {
    from = raid.nearestTarget(p.x, p.z, JUMP, (v) => v !== e && v.state === 'hunt' && v.decoyT === undefined && clearArc(raid, e, v, base.range) && clearArc(raid, v, p, JUMP));
    if (!from && clearArc(raid, e, p, base.range)) from = e;
  }
  if (!from) { raid.chaseDir(e); raid.moveEnemy(e, raid.dirX, raid.dirZ, e.speed, dt); return; }
  e.face = Math.atan2(p.z - e.z, p.x - e.x);
  if (e.decoyT !== undefined || e.atkCd > 0 || raid.enemyShots >= SHOT_BUDGET) return;
  raid.enemyShots++;
  e.arcVia = from === e ? null : from;
  e.arcMark = { x: p.x, z: p.z, fy: raid.bodyY(p) };
  e.windupT = e.windupMax = raid.warn(base.windup);
  if (e.arcVia) spark(raid, e, from, e.windupMax, 0.045);
  raid.addArea({ kind: 'tele', owner: 'enemy', ...e.arcMark, r: ARC_RADIUS, life: e.windupT, col: ARC, src: e });
  raid.sfx('charge', e.x, e.z);
}

export function rosterStrike(raid, e) {
  const p = raid.player;
  if (e.kind === 'coilwick') {
    const via = e.arcVia, target = e.arcMark, from = via || e;
    e.arcMark = e.arcVia = null;
    if (!target || (via && (!raid.isHostile(via) || !clearArc(raid, e, via, ENEMIES.coilwick.range)))) return;
    if (!clearArc(raid, from, target, via ? JUMP : ENEMIES.coilwick.range)) return;
    raid.onPresentation?.('coilwick.arc',e,target);
    if (via) spark(raid, e, via, 0.22, 0.16, 'chain');
    spark(raid, from, target, 0.22, 0.16, 'chain');
    raid.sfx('rail', from.x, from.z);
    if (dist(p.x, p.z, target.x, target.z) < ARC_RADIUS + p.r * 0.5 && raid.sameLevel(target, p) && raid.damagePlayer(e.dmg, from.x, from.z, { src: e, source: 'Chain arc' })) raid.leech(e, e.dmg);
    return;
  }
  if (e.kind === 'rimepump') {
    if (e.decoyT !== undefined) return;
    raid.onPresentation?.('rimepump.shot',e);
    const y = raid.bodyY(e) + 1.3, a = e.atkAngle;
    raid.projectiles.push({ id: raid.nextId++, kind: 'spit', owner: 'enemy', x: e.x, z: e.z, y,
      vx: Math.cos(a) * 10, vz: Math.sin(a) * 10, vy: e.aimVy, life: 1.7, r: 0.35, size: 0.8, dmg: e.dmg, slow: 1.2, source: 'Rime shot', src: e, col: RIME });
    raid.sfx('spit', e.x, e.z);
    return;
  }
}

// The Ray releases its sac in the upper pass; the Kite brakes low to pulse its drag field.
// Both make a low pass on a clock even when cover, range or the shot budget denies an attack.
export function flightPass(raid, e, dt, d) {
  const p = raid.player, w = raid.world, base = ENEMIES[e.kind], ray = e.kind === 'bellows';
  const high = e.mode !== 'skim', radius = high ? (ray ? 6 : 5) : (ray ? 3.2 : 1.8);
  const a = e.orbitA ?? Math.atan2(e.z - p.z, e.x - p.x);
  e.orbitA = a + e.orbit * (high ? 0.65 : 0.43) * dt;
  const dx = p.x + Math.cos(a) * radius - e.x, dz = p.z + Math.sin(a) * radius - e.z, n = Math.hypot(dx, dz);
  const ux = dx / (n || 1), uz = dz / (n || 1);
  const floor = Math.max(raid.bodyY(p), w.floorAt(e.x, e.z), w.floorAt(e.x + ux * 2, e.z + uz * 2));
  const alt = high ? (ray ? 10.6 : 6.4) + 0.7 * Math.sin(raid.time + e.id) : 1.25;
  e.ay += clamp(floor + alt - e.ay, -4 * dt, 4 * dt);
  if (n > 0.1 && !(e.windupT > 0)) {
    e.face += angleDiff(e.face, Math.atan2(dz, dx)) * Math.min(1, dt * 7);
    raid.moveFlier(e, ux, uz, Math.min(e.speed, n / dt) * (e.st.slowT > 0 ? 0.6 : 1), dt);
    if (e.blocked > 0.45) { e.orbit *= -1; e.blocked = 0; }
  }
  const settled = Math.abs(e.ay - floor - alt) < 0.75;
  if (e.windupT > 0) {
    e.windupT -= dt;
    if (e.windupT <= 0) {
      const m = e.dropMark;
      if (ray) {
        raid.onPresentation?.('bellows.drop',e);
        // The sac is independent of its parent once released. Its ring lasts exactly its flight.
        raid.projectiles.push({ id: raid.nextId++, owner: 'enemy', kind: 'lob', cast: 'bladder', x: e.x, z: e.z, y: e.ay,
          x0: e.x, z0: e.z, x1: m.x, z1: m.z, ya: e.ay, yb: m.fy + 0.1, T: DROP_TIME, life: DROP_TIME, h: 0.5,
          size: 0.85, col: AMBER, vx: 0, vz: 0, onLand() {} });
        raid.enemyBlast(m.x, m.z, DROP_RADIUS, DROP_TIME, e.dmg, AMBER, { src: e, source: 'Dropped sac', onHit: () => raid.leech(e, e.dmg) });
        raid.sfx('thump', e.x, e.z);
      } else {
        raid.onPresentation?.('spindle.field',e,m);
        raid.emit({ t: 'ring', cast: 'drag', fy: m.fy, x: m.x, z: m.z, r: base.range, col: RIME, life: 0.35, k: 3 });
        if (dist(m.x, m.z, p.x, p.z) <= base.range + p.r * 0.5 && raid.sameLevel(m, p) && raid.damagePlayer(e.dmg, e.x, e.z, { src: e, source: 'Drag field' })) {
          p.sapT = Math.max(p.sapT || 0, 1.4); raid.leech(e, e.dmg);
        }
      }
      e.atkCd = base.cd; e.dropMark = null;
      if (ray) { raid.onPresentation?.('bellows.skim',e); e.mode = 'skim'; e.modeT = 0; }
    }
    return;
  }
  if (settled) e.modeT += dt;
  if (!p.dead && e.decoyT === undefined && e.atkCd <= 0 && settled && (ray ? high : !high) && d <= base.range && raid.enemyShots < SHOT_BUDGET &&
      (raid.mode !== 'raid' || w.zoneAt(p.x, p.z) !== 0) && w.hasLos(e.x, e.z, p.x, p.z, e.ay + 0.5, raid.bodyY(p) + 1.3)) {
    raid.enemyShots++;
    e.windupT = e.windupMax = raid.warn(base.windup);
    e.dropMark = ray ? { x: p.x, z: p.z, fy: raid.bodyY(p) } : { x: e.x, z: e.z, fy: w.floorAt(e.x, e.z) };
    raid.addArea({ kind: 'tele', owner: 'enemy', ...e.dropMark, src: e, r: ray ? DROP_RADIUS : base.range, life: e.windupT, col: ray ? AMBER : RIME });
    raid.sfx('warn', e.x, e.z);
  } else if (e.modeT >= (high ? 2.4 : base.recover)) {
    if (ray && high) raid.onPresentation?.('bellows.skim',e);
    e.mode = high ? 'skim' : 'circle'; e.modeT = 0;
  }
}

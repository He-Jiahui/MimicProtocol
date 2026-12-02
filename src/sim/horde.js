// Horde director and the pressure it applies (sustained, rising, never idle).
// The longer the operator stays outside the Shelter the more arrives: a steady
// trickle from every side, a Surge every minute, a hunting elite pack, and a
// Titan every five minutes. Also home to the horde monsters and auto-firing items.

import { dist, angleDiff, clamp } from '../core/math.js';
import { ZONES, ENEMIES, ELITE_KINDS, AUTO_CAP, MIMIC_SHARE, ITEMS, ITEM_IDS, stackStat, MELEE_UP } from './data.js';
import { rollRunItem } from './loot.js';
import { stackSpot } from './stacks.js';
import { LURK } from './lurkers.js';

// Playtest starts: opening two minutes retain their old slope; extra growth begins after that.
const NIGHT_PRESSURE = 0.52, WAVE_GROWTH = 1.95;
const ZONE_RATE = [0, 1.0, 1.2, 1.45, 1.75];
// [kind, weight, minutes of pressure before it appears, minimum zone, minutes of pressure it
// needs in any zone]. The Shrike flies in waves only from the Hot zone on and never in the first
// minutes of a raid (doc 64 Package 9, start values).
const ROSTER = [
  ['mite', 46, 0, 1], ['walker', 30, 0, 1], ['spitter', 8, 1.0, 1], ['skitter', 9, 1.5, 1], ['mote', 7, 2.0, 1],
  ['coilwick', 7, 0.8, 1], ['slabback', 5, 1.7, 1], ['buffer', 5, 1.1, 2], ['rimepump', 5, 1.8, 2],
  ['spindle', 5, 2, 2], ['bellows', 5, 3, 3],
  ['lobber', 5, 3.0, 1], ['hollow', 6, 3.5, 1], ['brute', 3, 4.0, 1], ['shrike', 6, 4.5, 3, 3],
];
// Roosts: every ROOST_GAP seconds of pressure in the Hot zone or worse, once three minutes have passed.
export const ROOST_GAP = 35, ROOST_AFTER = 3;

export function pickKind(raid, heat, zone) {
  const w = ROSTER.map(([, wt, at, z, after = 0]) => (heat + (zone - 1) * 1.2 >= at && zone >= z && heat >= after ? wt : 0));
  return ROSTER[raid.rSpawn.weighted(w)][0];
}

// A walkable point on a ring around the operator, outside the Shelter.
function ringSpot(raid, angle, rmin, rmax) {
  const p = raid.player, w = raid.world, S = w.size;
  for (let i = 0; i < 10; i++) {
    const a = angle + (i ? raid.rSpawn.range(-0.5, 0.5) * (1 + i * 0.25) : 0), d = raid.rSpawn.range(rmin, rmax);
    const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
    if (x < 5 || z < 5 || x > S - 5 || z > S - 5) continue;
    if (!w.reach[Math.floor(z) * S + Math.floor(x)] || !w.circleFree(x, z, 0.6) || w.zoneAt(x, z) === 0) continue;
    // With height, only where a hunter could walk to the operator from.
    if (!raid.reachesPlayer(x, z)) continue;
    return { x, z };
  }
  // Inside a tower the ring is mostly wall: they come up its stair or from the far end of the floor.
  return stackSpot(raid);
}

function spawnGroup(raid, kinds, angle, rmin, rmax, o = {}) {
  let n = 0;
  for (const k of kinds) {
    const s = ringSpot(raid, angle + raid.rSpawn.range(-0.25, 0.25), rmin, rmax);
    if (!s) continue;
    const share = raid.eliteShare(raid.world.zoneAt(s.x, s.z), s) * 0.35;
    const elite = o.wanted && n === 0 ? raid.rollAffixes(true, s) : (!o.noElite && ELITE_KINDS.has(k) && raid.rSpawn.chance(share) ? raid.rollAffixes(false, s) : null);
    const e = raid.spawnEnemy(k, s.x, s.z, { state: 'revealing', elite });
    // They claw up out of the street: a short rise, then the hunt.
    e.fromWave = true;
    e.revealT = 0.6 + raid.rSpawn.float() * 0.3;
    if (o.wanted && n === 0) e.wanted = true;
    raid.emit({ t: 'spawnfx', x: s.x, z: s.z });
    n++;
  }
  return n;
}

export const FIRST_WAVE = 8, WAVE_GAP = 14, SURGE_MAX = 12;

export function updateHorde(raid, dt) {
  const p = raid.player, w = raid.world, zone = raid.zone, bossOn = raid.boss && raid.boss.active;
  // Holding a relay ring is its own pressure: the horde's clock stands still for it, so
  // nothing falls overdue and lands all at once the second the broadcast ends.
  // Start guesses: the insertion crew covers the first 68 m for up to a minute.
  // Moving beyond it, firing on contacts or taking a job still carries the usual risks.
  const approach = !!w.pocket && raid.districtStep === 0 && raid.time < 60 && dist(p.x, p.z, w.insertion.x, w.insertion.z) <= 68;
  // A mainline lesson's first attempt (mainline.js) stands the horde's clock still, too.
  const lesson = raid.mainline?.step === 'lesson';
  if (zone > 0 && !raid.relayHold && !approach && !lesson) raid.pressT += dt;
  const heat = raid.pressT / 60; // minutes under pressure
  raid.dirT -= dt;
  let ambient = 0, hostile = 0;
  if (raid.dirT <= 0) {
    for (const e of raid.enemies) {
      if (e.dead) continue;
      if (e.state === 'civ' || e.state === 'disguised' || e.state === 'suspicious' || e.state === 'flee') ambient++;
      else if (e.state === 'hunt' || e.state === 'revealing') hostile++;
    }
    raid.aliveHostile = hostile; raid.aliveAmbient = ambient;
  } else { hostile = raid.aliveHostile; ambient = raid.aliveAmbient; }

  // Waves, not a trickle: the first arrives eight seconds after leaving the Shelter,
  // later ones at least fourteen seconds apart. Holding E on an interaction pauses them,
  // and nothing more is sent while 32 hostiles are already active.
  const scale = ZONE_RATE[zone] * (1 + NIGHT_PRESSURE * raid.nl) * (1 + 0.15 * (raid.tier - 1));
  const active = zone > 0 && !bossOn, paused = raid.holding || !!raid.relayHold || approach || lesson;
  if (zone === 0) raid.waveT = Math.max(raid.waveT, FIRST_WAVE);
  else if (active && !paused) raid.waveT -= dt;
  raid.threat = { heat, alive: hostile, target: AUTO_CAP, nextWave: Math.max(0, raid.waveT), surgeIn: Math.max(0, raid.surgeT - raid.pressT), zone, paused, approach, lesson, wave: raid.waveN };

  if (active && !paused) {
    if (raid.waveT <= 0) {
      raid.waveT = Math.max(WAVE_GAP, 18 - heat * 0.8);
      const room = AUTO_CAP - hostile;
      if (room > 0) {
        raid.waveN++;
        const size = Math.min(room, 14, Math.round((4 + 1.6 * Math.min(2, heat) + WAVE_GROWTH * Math.max(0, heat - 2)) * Math.sqrt(scale)));
        // One or two approach directions, favouring the direction of travel.
        const ahead = Math.atan2(p.lastMz || 0, p.lastMx || 0);
        const a0 = p.moving && raid.rSpawn.chance(0.45) ? ahead + raid.rSpawn.range(-0.8, 0.8) : raid.rSpawn.range(0, 6.283);
        const split = size >= 6 && raid.rSpawn.chance(0.5) ? Math.floor(size / 2) : 0;
        const kinds = [];
        for (let i = 0; i < size; i++) kinds.push(pickKind(raid, heat, zone));
        let made = spawnGroup(raid, kinds.slice(split), a0, 24, 31);
        if (split) made += spawnGroup(raid, kinds.slice(0, split), a0 + raid.rSpawn.range(1.8, 4.4), 24, 31);
        raid.aliveHostile += made;
        raid.emit({ t: 'wave', n: raid.waveN, size: made, angle: a0 });
        raid.sfx('wave');
      }
    }
    // Surge: every minute a ring closes in, up to twelve strong.
    if (raid.pressT >= raid.surgeT) {
      raid.surgeT += 60;
      const count = Math.min(SURGE_MAX, Math.max(0, AUTO_CAP - raid.aliveHostile), Math.round(6 + 1.5 * heat));
      if (count > 0) {
        raid.banner('SURGE', 'They are coming from every side.', '#ff4d9a');
        raid.sfx('boss');
        for (let i = 0; i < count; i++) raid.aliveHostile += spawnGroup(raid, [heat > 3 && i % 4 === 0 ? 'walker' : 'mite'], (i / count) * 6.283, 21, 25, { noElite: true });
      }
    }
    // A hunting pack led by a two-affix elite.
    if (raid.pressT >= raid.eliteT) {
      raid.eliteT += 150;
      if (raid.aliveHostile < AUTO_CAP) {
        raid.banner('ALPHA HUNT', 'A marked elite has your scent.', '#ffd76a');
        raid.sfx('banner');
        raid.aliveHostile += spawnGroup(raid, [heat > 5 ? 'brute' : 'walker', 'skitter', 'walker'].slice(0, AUTO_CAP - raid.aliveHostile), raid.rSpawn.range(0, 6.283), 26, 30, { wanted: true });
      }
    }
    // Roosts: a Shrike or two settles on roosts out of the way, to take wing when the operator comes.
    if (zone >= 3 && heat >= ROOST_AFTER) {
      raid.roostT = (raid.roostT ?? 0) - dt;
      if (raid.roostT <= 0) { raid.roostT = ROOST_GAP; if (raid.aliveHostile < AUTO_CAP) raid.aliveHostile += raid.roost(AUTO_CAP - raid.aliveHostile); }
    }
    // Titan: a walking wall every five minutes.
    if (raid.pressT >= raid.titanT) {
      raid.titanT += 300;
      const s = ringSpot(raid, raid.rSpawn.range(0, 6.283), 26, 30);
      if (s && raid.hostileCount() < AUTO_CAP) {
        const e = raid.spawnEnemy('titan', s.x, s.z, { state: 'revealing' });
        e.revealT = 1.2; e.scale = 1; e.affT = 4;
        raid.banner('TITAN', 'Stay out of its shockwave.', '#ff5a3a');
        raid.sfx('boss');
        raid.emit({ t: 'shake', amount: 0.6 });
      }
    }
  }

  if (raid.dirT > 0) return;
  raid.dirT = 0.35;
  // Ambient crowd: pedestrians, some of them disguised Mimics.
  const want = zone === 0 ? 12 : 16;
  if (ambient < want && !bossOn) {
    for (let tries = 0; tries < 3; tries++) {
      const pos = w.pedNear(raid.rSpawn, p.x, p.z, 1);
      if (!pos) continue;
      const d = dist(pos.x, pos.z, p.x, p.z);
      if (d < 36 || d > 120) continue;
      // About one in eight walks in uniform (LURK.soldier, rolled on the street stream). A uniform
      // hides an impostor at three quarters of the street's own share (LURK.impostor), so the
      // soldiers are not all traps.
      const soldier = raid.rStreet.chance(LURK.soldier);
      const z = w.zoneAt(pos.x, pos.z), mimic = raid.rSpawn.chance(MIMIC_SHARE[z] * (soldier ? LURK.impostor : 1));
      let kind = 'walker', elite = null;
      if (mimic) {
        // A disguise walks the street: never a flier (none is listed, and none would be taken).
        kind = raid.rSpawn.pick(ZONES[z].mimics);
        if (ENEMIES[kind].flier) kind = 'walker';
        if (ELITE_KINDS.has(kind) && raid.rSpawn.chance(raid.eliteShare(z, pos))) elite = raid.rollAffixes(false, pos);
      }
      const e = raid.spawnEnemy(kind, pos.x, pos.z, { state: mimic ? 'disguised' : 'civ', isMimic: mimic, elite, soldier, street: true });
      // Some natural elites sap the street quietly even before anyone alerts them.
      if (elite && raid.rSpawn.chance(1 / 6)) e.lurker = 'aura';
      e.tx = pos.x; e.tz = pos.z;
      break;
    }
  }
}

export function hordeStrike(raid, e) {
  const p = e.postTarget || raid.player;
  if (e.kind === 'mote') {
    // Beam along the line locked at the start of the charge: sidestep it.
    const ax = e.aimX - e.x, az = e.aimZ - e.z, l2 = ax * ax + az * az;
    const w = raid.world, y0 = raid.bodyY(e) + 2.3, y1 = w.floorAt(e.aimX,e.aimZ) + 1.2;
    const cut = w.hasHeight ? w.raycast(e.x,e.z,e.aimX,e.aimZ,y0,y1,false) : 1;
    const hit = body => {
      const t = clamp(((body.x-e.x)*ax + (body.z-e.z)*az) / l2, 0, 1);
      const y = y0 + (y1-y0)*t, floor = raid.bodyY(body);
      return t <= cut && Math.hypot(e.x+ax*t-body.x,e.z+az*t-body.z) < 0.9
        && (!w.hasHeight || (y >= floor-0.4 && y <= floor+2.4));
    };
    raid.emit({ t: 'beam', cast: 'laser', x: e.x, y: y0, z: e.z, x2: e.x + ax*cut, y2: y0 + (y1-y0)*cut, z2: e.z + az*cut, col: [0.4, 0.9, 1], life: 0.25, w: 0.3, k: 7 });
    raid.sfx('rail', e.x, e.z);
    if (hit(raid.player)) raid.damagePlayer(e.dmg, e.x, e.z, { src: e, source: 'Beam' });
    for (let i = raid.summons.length - 1; i >= 0; i--) {
      const gun = raid.summons[i];
      if (gun.post && hit(gun)) raid.damagePost(gun,e.dmg);
    }
    return true;
  }
  if (e.kind === 'lobber') {
    const tx = p.x + (p.lastMx || 0) * 2, tz = p.z + (p.lastMz || 0) * 2;
    const shell = { id: raid.nextId++, kind: 'lob', cast: 'cinder', owner: 'enemy', x: e.x, z: e.z, y: 2, x0: e.x, z0: e.z, x1: tx, z1: tz, T: 1.6, life: 1.6, h: 7, col: [1, 0.8, 0.2], size: 1.0, onLand: () => {}, vx: 0, vz: 0 };
    if (raid.world.hasHeight) { shell.ya = raid.bodyY(e) + 2; shell.yb = raid.world.floorAt(tx, tz) + 0.1; }
    raid.projectiles.push(shell);
    raid.enemyBlast(tx, tz, 3.4, 1.6, e.dmg, [1, 0.7, 0.15], { src: e, source: 'Cinder shell', cast: 'cinder', shake: 0.2 }); // the shell's flight: never stretched
    raid.sfx('thump', e.x, e.z);
    return true;
  }
  return false;
}

// Titan specials: a ground shockwave and a litter of Mites.
export function titanTick(raid, e, dt, d) {
  e.affT -= dt;
  if (e.affT > 0 || d > 22) return;
  e.affT = 7.5;
  raid.sfx('charge', e.x, e.z);
  raid.enemyBlast(e.x, e.z, 9.5, raid.warn(1.5), e.dmg * 0.8, [1, 0.3, 0.1], { src: e, source: 'Shockwave', cast: 'ruptureFront', shake: 0.6, cancel: () => e.dead });
  for (let k = 0; k < 4; k++) {
    const s = raid.world.randomFree(raid.rSpawn, e.x, e.z, 2, 5, 0.5);
    if (s) { const m = raid.spawnEnemy('mite', s.x, s.z, { state: 'revealing' }); m.revealT = 0.5; }
  }
}

// Run items that keep working for a while, the way a horde needs. Under doc 59's limits they run
// only for 3 s (start) after a deliberate aimed hit on a revealed hostile (Raid.itemsOnHit sets
// aimedT); with no such hit the blades fold away and the emitter and core stay quiet. They skip
// anyone who looks human and their own hits start nothing.
export const TOOL_PRIME = 3;
export function updateRunItems(raid, dt) {
  const p = raid.player, it = p.items;
  if (p.dead) return;
  p.toolsLive = raid.time - (p.aimedT ?? -1e9) <= TOOL_PRIME;
  const arc = it.arc_emitter || 0;
  if (arc) {
    p.arcT = Math.max(0, (p.arcT || 0) - dt);
    if (p.arcT <= 0 && p.toolsLive) {
      p.arcT = Math.max(0.7, 2.4 * Math.pow(0.92, arc - 1));
      // Chain lightning: jumps between the nearest enemies.
      let from = p, hits = 2 + arc;
      const done = new Set();
      while (hits-- > 0) {
        const t = raid.nearestTarget(from.x, from.z, from === p ? 14 : 8, (e) => !done.has(e.id));
        if (!t) break;
        done.add(t.id);
        raid.emit({ t: 'beam', cast: 'chain', x: from.x, y: raid.aimHeightOf(from), z: from.z, x2: t.x, y2: raid.aimHeightOf(t), z2: t.z, col: [0.6, 0.9, 1], life: 0.16, w: 0.14, k: 6 });
        raid.playerHit(t, 22, 'skill', { source: 'Arc Emitter', noProc: true });
        from = t;
      }
      if (done.size) raid.sfx('sentry');
    }
  }
  const blades = p.toolsLive ? it.orbit_blades || 0 : 0;
  if (blades) {
    p.bladeT = (p.bladeT || 0) - dt;
    if (p.bladeT <= 0) {
      p.bladeT = 0.25;
      const n = Math.min(6, blades + 1);
      for (let k = 0; k < n; k++) {
        const an = raid.time * 3.2 + k * (6.283 / n), bx = p.x + Math.cos(an) * 2.6, bz = p.z + Math.sin(an) * 2.6;
        raid.forRadius(bx, bz, 1.0, (e) => { if (raid.isTarget(e)) raid.playerHit(e, 9 + 3 * blades, 'melee', { source: 'Orbit Blades', noProc: true }); }, { up: MELEE_UP });
      }
    }
  }
  const nova = it.nova_core || 0;
  if (nova) {
    p.novaT = Math.max(0, (p.novaT ?? 5) - dt);
    if (p.novaT <= 0 && p.toolsLive) {
      p.novaT = Math.max(2.5, 6 * Math.pow(0.9, nova - 1));
      const r = 6 + stackStat(1, nova);
      let any = false;
      raid.forRadius(p.x, p.z, r, (e) => { if (raid.isTarget(e)) { raid.playerHit(e, 34, 'skill', { source: 'Nova Core', noProc: true }); e.st.slowT = 1.2; any = true; } });
      raid.emit({ t: 'ring', cast: 'rimeNova', fy: raid.bodyY(p), x: p.x, z: p.z, r, col: [0.5, 0.8, 1], life: 0.4, k: any ? 4 : 1.5 });
      if (any) raid.sfx('pop');
    }
  }
}

// Three distinct run items offered on a level-up.
export function levelChoices(raid) {
  const out = [], Q = raid.quality();
  for (let guard = 0; guard < 40 && out.length < 3; guard++) {
    const id = rollRunItem(raid.rLoot, Q);
    if (!out.includes(id)) out.push(id);
  }
  while (out.length < 3) { const id = raid.rLoot.pick(ITEM_IDS); if (!out.includes(id)) out.push(id); }
  void ITEMS; void ENEMIES; void angleDiff;
  return out;
}

import { soundAtRelease } from './presentation-cues.js';
// Playtest starts for the cable works. Floor silk remembers its placement even while hidden.
import { clamp, dist } from '../core/math.js';
import { launchBurst, advanceBurst, sweepPlanar } from './planar-motion.js';
import { AUTO_CAP, SCAN_RANGE, enemyMass } from './data.js';

const SILK = [0.63, 0.84, 1], ICHOR = [0.62, 0.9, 0.23], AMBER = [1, 0.47, 0.12];
export const BROOD = { webR: 2.3, arm: 1.4, hide: 3.5, life: 24, scan: 4, root: 0.9, linkR: 9, incubation: 9, pool: 16 };
export function broodCast(raid, B, x, z, r, delay, dmg, col, o = {}) {
  return raid.enemyBlast(x, z, r, delay, dmg, col, { src: B.e, ...o, encounter: B });
}
function lob(raid, B, from, to, time, col, cast) {
  raid.projectiles.push({ id: raid.nextId++, kind: 'lob', cast, owner: 'enemy', encounter: B, x: from.x, z: from.z, x0: from.x, z0: from.z, x1: to.x, z1: to.z, y: raid.bodyY(from) + 2.8, ya: raid.bodyY(from) + 2.8, yb: raid.world.floorAt(to.x, to.z) + 0.1, h: 2.6, T: time, life: time, col, size: 0.8, onLand() {} });
}
export function throwWeb(raid, B) {
  const p = raid.player, arm = raid.warn(BROOD.arm);
  const w = { x: p.x, z: p.z, age: 0, arm, hide: arm + BROOD.hide, seen: 0 };
  B.webs.push(w); lob(raid, B, B.e, w, arm, SILK, 'silk');
  soundAtRelease(raid,'matron.web',B.e,B.e,'spit',B.e.x,B.e.z);
}
export const webVisible = (w) => w.age < w.hide || w.seen > 0;
export function scanWebs(raid) {
  const bosses = raid.practice?.bosses || (raid.boss ? [raid.boss] : []);
  for (const B of bosses) for (const w of B.webs || []) if (dist(w.x, w.z, raid.player.x, raid.player.z) <= SCAN_RANGE) w.seen = BROOD.scan;
}
export function layEgg(raid, B) {
  // Near the current fight, with room for a body; never inside a wall or on the street.
  const A = B.arena, q = raid.world.randomFree(raid.rAi, (B.e.x + A.x) / 2, (B.e.z + A.z) / 2, 2, Math.min(A.hz || A.r, 10) * 0.6, 1);
  if (!q) return;
  const s = raid.spawnEnemy('sac', q.x, q.z, { state: 'static' });
  raid.onPresentation?.('matron.egg',B.e,s);
  s.encounter = B; s.silk = 'egg'; s.noDrop = true; s.hatch = BROOD.incubation; B.eggs.push(s);
  raid.emit({ t: 'ring', x: s.x, z: s.z, r: 2.2, col: ICHOR, k: 3 });
}
function link(e, sac) {
  if (e.broodLink === sac) return;
  if (e.broodLink) { e.speed /= 1.22; e.dmg /= 1.2; }
  e.broodLink = sac;
  if (sac) { e.speed *= 1.22; e.dmg *= 1.2; }
}
export function clearLoom(raid, B) {
  for (const e of raid.enemies) {
    if (e.silk && e.encounter === B) e.dead = true;
    if (e.broodLink?.encounter === B) link(e, null);
  }
  B.webs = [];
  raid.areas = raid.areas.filter((a) => a.encounter !== B);
  raid.projectiles = raid.projectiles.filter((pr) => pr.encounter !== B);
}
export function brokenBrood(raid, s) {
  const B = s.encounter || raid.boss;
  if (!B?.active) return;
  if (s.silk === 'egg') {
    for (const e of raid.enemies) if (e.broodLink === s) link(e, null);
  } else if (s.silk === 'hanger' && B.swing && B.token === s.token) {
    B.token++; B.busy = 0;
    Object.assign(B.e, { staggerT: 3.2, stagger: 1.5, windupT: 0, hangY: 0, strand: null, untargetable: false });
    raid.toast('Load sac cut: the shell is open', '#ffd76a', 'warning'); soundAtRelease(raid,'matron.crush',B.e,B.e,'break',s.x,s.z);
  } else if (s.kind === 'cyst') {
    broodCast(raid, B, s.x, s.z, 8, raid.warn(1.6), B.e.dmg * 0.8, AMBER, { src: s, source: 'Cyst burst', onHit: origin => raid.envenom(true, origin) });
  }
}
export function spitFan(raid, B) {
  const p = raid.player, e = B.e, a = Math.atan2(p.z - e.z, p.x - e.x), A = B.arena;
  e.face = a; const lead = raid.warn(1.2); B.busy = lead + 0.4;
  raid.sfx('spit', e.x, e.z);
  for (const k of [0, -1, 1]) {
    const x = clamp(p.x - Math.sin(a) * k * 3.8, A.x - (A.hx || A.r) + 2, A.x + (A.hx || A.r) - 2);
    const z = clamp(p.z + Math.cos(a) * k * 3.8, A.z - (A.hz || A.r) + 2, A.z + (A.hz || A.r) - 2);
    const t = lead + Math.abs(k) * 0.16;
    lob(raid, B, e, { x, z }, t, ICHOR, 'ichor');
    broodCast(raid, B, x, z, 2.25, t, e.dmg * 0.48 * B.rage, ICHOR, { source: 'Spit fan', venom: true, pool: BROOD.pool, onHit: origin => raid.envenom(true, origin) });
  }
}
export function castRush(raid, B) {
  const e = B.e, p = raid.player, A = B.arena;
  const a = Math.atan2(p.z - e.z, p.x - e.x), ux = Math.cos(a), uz = Math.sin(a);
  let len = 0;
  for (let i = 0.4; i <= 18; i += 0.4) {
    const x = e.x + ux * i, z = e.z + uz * i;
    if (Math.abs(x - A.x) > (A.hx || A.r) - e.r || Math.abs(z - A.z) > (A.hz || A.r) - e.r || !raid.world.circleFree(x, z, 1.2)) break;
    len = i;
  }
  if (len < 2) return false;
  const token = B.token, lead = raid.warn(1.2), lane = { x: e.x, z: e.z, ux, uz, len, hw: 1.8 };
  B.rush = { lane, lead, t: 0, token, hit: false }; B.busy = lead + len / 18 + 0.6;
  const rush=B.rush;
  raid.onVfxWarning?.('matron.rush',e,rush,e,()=>B.active && !e.dead && B.rush===rush && B.token===token ? lead-rush.t : 0);
  e.face = a; e.windupT = e.windupMax = lead;
  raid.addArea({ kind: 'tele', owner: 'enemy', x: e.x, z: e.z, r: len, life: lead, col: AMBER, lane, encounter: B, cancel: () => B.token !== token }); raid.sfx('charge', e.x, e.z);
  return true;
}
function rushTick(raid, B, dt) {
  const R = B.rush;
  if (!R) return;
  if (R.token !== B.token) { B.rush = null; return; }
  const before = R.t; R.t += dt;
  if (R.t <= R.lead) return;
  const L = R.lane, e = B.e, p = raid.player;
  if (!R.motion) {
    R.motion = launchBurst(L.ux, L.uz, L.len, L.len / 18, enemyMass(e));
    raid.onPresentation?.('matron.rush', e, e, null, null, R);
  }
  // Charge only for the part of this tick after the tell. Sweep the actual body
  // through the same 1.2 m clearance used to author the lane and to walk the boss.
  const clear = advanceBurst(R.motion, R.t - Math.max(R.lead, before), (dx, dz, dt) =>
    sweepPlanar(dx, dz, dt, 0.4, (sx, sz) => {
      const x0 = e.x, z0 = e.z;
      if (!raid.stepEnemy(e, sx, sz, 1.2)) return false;
      const mx = e.x - x0, mz = e.z - z0;
      const x = p.x - x0, z = p.z - z0, along = x * L.ux + z * L.uz;
      if (!R.hit && along >= -p.r && along <= mx * L.ux + mz * L.uz + p.r &&
          Math.abs(x * L.uz - z * L.ux) <= L.hw + p.r && raid.sameLevel(p, e)) {
        R.hit = true; raid.damagePlayer(e.dmg * 0.9 * B.rage, e.x, e.z, { src: e, hitKind:'direct', source: 'Rush' });
      }
      return Math.hypot(mx - sx, mz - sz) <= 1e-6;
    }));
  if (!clear || !R.motion.t) B.rush = null;
}
export function tickBrood(raid, B, dt) {
  const p = raid.player;
  rushTick(raid, B, dt);
  for (let i = B.webs.length - 1; i >= 0; i--) {
    const w = B.webs[i]; w.age += dt; w.seen = Math.max(0, w.seen - dt);
    if (w.age >= BROOD.life) B.webs.splice(i, 1);
    else if (w.age >= w.arm && !p.dash && p.iframes <= 0 && dist(p.x, p.z, w.x, w.z) < BROOD.webR && raid.sameLevel(p, w)) {
      p.webT = BROOD.root; B.webs.splice(i, 1); soundAtRelease(raid,'matron.snare',B.e,w,'break',w.x,w.z);
    }
  }
  for (const s of B.eggs) {
    if (s.dead || (s.hatch -= dt) > 0) continue;
    s.dead = true;
    const room = Math.min(8 - raid.groups[B.group].alive, AUTO_CAP - raid.enemies.filter((e) => raid.isHostile(e)).length);
    if (room>0) raid.onPresentation?.('matron.hatch',B.e,s);
    for (let i = 0; i < Math.min(2, room); i++) {
      const q = raid.world.randomFree(raid.rAi, s.x, s.z, 0, 2, 0.6) || s;
      const m = raid.spawnEnemy('skitter', q.x, q.z, { state: 'revealing', group: B.group }); m.encounter = B; m.revealT = 0.65; m.noDrop = true;
    }
  }
  B.eggs = B.eggs.filter((s) => !s.dead);
  for (const e of raid.enemies) if (e.broodLink || (!e.dead && e.state === 'hunt')) {
    // Another Matron's egg owns its link until it breaks; do not strip or stack that buff.
    if (e.broodLink && e.broodLink.encounter !== B) continue;
    const sac = raid.isHostile(e) && B.eggs.find((s) => dist(e.x, e.z, s.x, s.z) <= BROOD.linkR && raid.sameLevel(e, s));
    if (sac || e.broodLink) link(e, sac || null);
  }
  // The silk clock keeps running under the attack rotation; late broods can overlap the next cast.
  if ((B.loomT -= dt) <= 0) {
    const n = B.loomN++; B.loomT = B.phase === 3 || B.t >= 75 ? 5.5 : 8;
    if (n % 2 === 0 || B.phase === 3) throwWeb(raid, B);
    if (n % 2 === 1 || B.t >= 75) layEgg(raid, B);
  }
}

import { fallFromRest } from './drop-motion.js';
import { slowFactor } from './accessory-combat.js';
import { soundAtRelease } from './presentation-cues.js';
// B1 Matron of Hollows (doc 22, section 3): three phases, each adding a mechanic.
// Shared framework: intro, notched health, poise stagger, commit rule, enrage.

import { BROOD, broodCast, castRush, spitFan, clearLoom, tickBrood } from './brood.js';
import { atShelter, shelterPursuit } from './shelter.js';
import { ENCOUNTERS } from './encounters.js';
import { dist, angleDiff, clamp, lerp } from '../core/math.js';
import { SIGNATURE, AUTO_CAP, ENEMIES } from './data.js';
import { rollGear, rollSignature, rollSellable, floorGrade } from './loot.js';
import { message } from '../i18n/index.js';

export const BOSS_NOTCHES = [0.7, 0.35];
export const BOSS_INTRO = 2.6, BOSS_TRANSITION = 3;
const MATRON_RELEASES = 3; // Damaging casts per original rotation beat.
// A phase turn is a beat to answer, not a pause (X-MATRON-EPIC-1): as the phase changes she
// convulses where she stands and the floor ruptures once around her. It is marked from the
// turn, follows the warning setting, and lands inside the 3 s transition at the default
// warning, before she nests or frenzies. Answer: out. Start values, tuning guesses.
export const PHASE_QUAKE = { R: 9, LEAD: 2.4, DMG: 0.8 };
const COL = [1, 0.2, 0.45];

// Her floor is the winding hall of the Reliquary works (doc 45): a rectangle with half-extents
// hx and hz. A world without the works (or a test's bare arena) is doc 22's circle of radius r.
// A place in it is given as a bearing and a share of the way to the wall.
const ax = (A) => A.hx || A.r, az = (A) => A.hz || A.r;
export const arenaSpot = (A, an, f) => ({ x: A.x + Math.cos(an) * f * ax(A), z: A.z + Math.sin(an) * f * az(A) });
export const arenaOutside = (A, x, z, m = 0) => (A.hx ? Math.abs(x - A.x) > A.hx + m || Math.abs(z - A.z) > A.hz + m : dist(x, z, A.x, A.z) > A.r + m);
// Bring a point inside, m metres clear of the wall (or of the sealed ring).
export function arenaClamp(A, q, m) {
  if (A.hx) { q.x = clamp(q.x, A.x - A.hx + m, A.x + A.hx - m); q.z = clamp(q.z, A.z - A.hz + m, A.z + A.hz - m); return q; }
  const d = dist(q.x, q.z, A.x, A.z);
  if (d > A.r - m) { q.x = A.x + (q.x - A.x) / d * (A.r - m); q.z = A.z + (q.z - A.z) / d * (A.r - m); }
  return q;
}
// The swing (doc 45): seconds on the strand, the landing's reach, and how high she hangs.
const SAC_HEIGHT = 3.6;
export const SWING = { LEAD: 0.9, HANG: 1.3, REACH: 4.6, MIN: 9, HEIGHT: 5.4, SAC: 2.6 };

// site: the floor the encounter is fought on, when it is not the works (a tower roof: its
// rectangle and the height y it stands at).
export function startBoss(raid, encounterId = 'works', site = null) {
  const encounter = ENCOUNTERS[encounterId];
  const A = site || raid.world.boss;
  if (!encounter?.body || raid.boss?.active || !A) return;
  // Clear bystanders so the arena only holds the fight: on a roof, only those up on it.
  for (const o of raid.enemies) if (!o.dead && !raid.humanLooking(o) && !arenaOutside(A, o.x, o.z, 15) && (A.y === undefined || Math.abs(raid.bodyY(o) - A.y) < 3)) {
    o.dead = true; if (raid.groups[o.group]) raid.groups[o.group].alive--;
  }
  const e = raid.spawnEnemy(encounter.body, A.x, A.z - az(A) * 0.5, { state: 'boss' });
  const B = equipBoss(raid, e, encounter, A, 'boss');
  raid.boss = B;
  raid.bossArena = B.arena;
  if (raid.mode === 'chapter' && encounterId === 'works') {
    raid.boss.unfinished = true;
    e.hp = e.maxHp = Math.round(ENEMIES.matron.hp * 0.6);
  }
  if (encounter.roof) {
    // No web, no sacs, no rail to swing from: the roof fight is the shared frame and its own moves.
    raid.banner(encounter.name.toUpperCase(), encounter.title, '#ff9230');
    raid.relay('Relay: Large signature on the roof. You can still take the stair down until it seals the deck.');
    soundAtRelease(raid,'regent.intro',e,e,'boss');
    raid.emit({ t: 'shake', amount: 0.5 });
    return;
  }
  raid.banner('MATRON OF HOLLOWS', raid.boss.unfinished ? 'Unfinished' : 'Brood mother of the Reliquary Quarter', '#ff4d9a');
  raid.relay('Relay: Progenitor signature. You can still walk away until it nests.');
  soundAtRelease(raid,'matron.intro',e,e,'boss');
  raid.emit({ t: 'shake', amount: 0.5 });
}

// Equip an existing body. Site activation, arena commitment and the payout belong to
// the field; the firing line can run this same combat state once per selected body.
export function equipBoss(raid, e, encounter, site, group) {
  const arena = { ...site, landings: site.landings || [], railY: site.railY || 8, sealed: false };
  raid.groups[group] = { alive: 0 };
  e.invuln = true;
  e.face = Math.PI / 2;
  const B = {
    e, active: true, phase: 1, t: 0, intro: BOSS_INTRO, transT: 0, busy: 0, atkT: 2.0, atkN: 0, addT: 12, rainT: 7,
    cysts: [], cystsAlive: 0, hatchT: 6, hatchIdx: 0, torn: false, poise: 0, poiseCd: 0, token: 0, lastBrood: false, rage: 1,
    hint: encounter.opening, webs: [], eggs: [], loomT: 4, loomN: 0, enc: encounter, roof: !!encounter.roof,
    arena, group, sacs: [],
  };
  e.encounter = B;
  if (!B.roof) {
    if (!arena.landings.length) arena.landings = Array.from({ length: 8 }, (_, k) => arenaSpot(arena, k * Math.PI / 4, 0.66)).filter(q => raid.world.circleFree(q.x, q.z, 1.2));
    laySacs(raid, B, SACS);
  }
  return B;
}

// Brood sacs on the floor (doc 64, Package 3; doc 35): shot, one warns and bursts into a venom
// pool; crushed under her slam, it bursts at once and the recoil lifts her shell for a stagger.
// Four at the start, topped up to four for phase 3 (start).
const SACS = 4, SAC_COL = [0.55, 1, 0.25];
function laySacs(raid, B, n) {
  const A = B.arena;
  B.sacs = B.sacs.filter((s) => !s.dead);
  for (let k = B.sacs.length; k < n; k++) {
    const q = arenaSpot(A, k * Math.PI / 2 + Math.PI / 4 + raid.rAi.range(-0.35, 0.35), raid.rAi.range(0.4, 0.62));
    const sac = raid.spawnEnemy('sac', q.x, q.z, { state: 'static' });
    sac.encounter = B; B.sacs.push(sac);
  }
}
export function sacBurst(raid, s, crushed = false) {
  const B = s.encounter || raid.boss;
  broodCast(raid, B, s.x, s.z, 2.6, crushed ? 0.05 : raid.warn(0.9), s.dmg, SAC_COL, { src: s, source: 'Sac burst', shake: 0.15, pool: BROOD.pool, venom: true });
  raid.sfx(crushed ? 'blast' : 'fuse', s.x, s.z);
}
// Heavy footprints (X-MATRON-EPIC-1): the slam's cone and each chain-roar stamp burst any floor
// sac under them. A sac a heavy cast will reach is ringed in the stagger gold for the whole lead,
// so the opening is read during the wind-up rather than discovered at the impact.
const SLAM = { R: 11, HALF: 1.05 }, STAMP_R = 5.6, BAIT_COL = [1, 0.85, 0.3];
const inSlam = (e, a) => (s) => dist(s.x, s.z, e.x, e.z) <= SLAM.R + s.r && Math.abs(angleDiff(a, Math.atan2(s.z - e.z, s.x - e.x))) <= SLAM.HALF;
const inStamp = (x, z) => (s) => dist(s.x, s.z, x, z) <= STAMP_R + s.r;
const sacsUnder = (B, inside) => B.sacs.filter((s) => !s.dead && inside(s));
// The boss readout names the opening while a marked sac still waits under a live heavy cast.
function markBait(raid, B, s, life) {
  raid.emit({ t: 'ring', x: s.x, z: s.z, r: s.r + 1.4, col: BAIT_COL, k: 3, life });
  if (B.bait?.token !== B.token) B.bait = { token: B.token, sacs: [] };
  B.bait.sacs.push(s);
}
export const baitLive = (B) => B.bait?.token === B.token && B.bait.sacs.some((s) => !s.dead);
function crushSacs(raid, B, inside) {
  const e = B.e;
  let n = 0;
  for (const s of sacsUnder(B, inside)) { s.dead = true; sacBurst(raid, s, true); n++; }
  if (!n || e.burrowed || e.dead) return;
  B.token++; B.busy = 0; e.windupT = 0; e.staggerT = 3; e.stagger = 1.5;
  raid.onPresentation?.('matron.crush',e);
  raid.toast('Her slam burst a sac: she staggers', '#ffd76a', 'warning');
  raid.emit({ t: 'poise', x: e.x, z: e.z });
  raid.emit({ t: 'ring', x: e.x, z: e.z, r: 6, col: [1, 0.85, 0.3], k: 4 });
}

function resetBoss(raid) {
  const B = raid.boss;
  B.active = false;
  B.e.dead = true; // A return lift can park the Regent on the roof before this reset.
  for (const o of raid.enemies) if (o.group === 'boss' || o === B.e || o.kind === 'cyst' || o.kind === 'sac') o.dead = true;
  for (const poi of raid.world.pois) if (poi.type === 'boss' || poi.type === 'roost') raid.poi[poi.id].used = false;
  clearLoom(raid, B);
  raid.boss = null; raid.bossArena = null;
  raid.banner('BOSS RESET', B.roof ? 'The Regent settles back onto its roost.' : 'The Matron returns to its lair.', '#aab');
}

function castToken(B) { const tk = B.token; return () => !B.active || B.token !== tk || B.e.dead; }

export function slam(raid, B) {
  const e = B.e, p = raid.player;
  const a = Math.atan2(p.z - e.z, p.x - e.x);
  e.face = a;
  const wind = raid.warn(B.phase === 3 ? 1.15 : 1.4); // the busy time stretches with it
  e.windupT = e.windupMax = wind; B.busy = wind + 0.5;
  raid.sfx('charge', e.x, e.z);
  // Brood Slam: heavy 120 degree cone, about 30% of max health. A sac under it bursts and staggers her.
  for (const s of sacsUnder(B, inSlam(e, a))) markBait(raid, B, s, wind);
  broodCast(raid, B, e.x, e.z, SLAM.R, wind, e.dmg * 1.1 * B.rage, [1, 0.15, 0.1], { source: 'Slam', cast: 'ruptureFront', half: SLAM.HALF, angle: a, shake: 0.5, cancel: castToken(B), after: () => crushSacs(raid, B, inSlam(e, a)) });
}
function swipe(raid, B) {
  const e = B.e, p = raid.player;
  const a = Math.atan2(p.z - e.z, p.x - e.x);
  e.face = a;
  const wind = raid.warn(0.7);
  e.windupT = e.windupMax = wind; B.busy = wind + 0.3;
  broodCast(raid, B, e.x, e.z, 6.5, wind, e.dmg * 0.45 * B.rage, [1, 0.6, 0.15], { source: 'Swipe', cast: 'ruptureFront', half: 0.85, angle: a, shake: 0.2, cancel: castToken(B) });
}
function sporeRain(raid, B, count, pools, venom = true, col = [0.6, 1, 0.2]) {
  const p = raid.player, A = B.arena;
  raid.sfx('spit', p.x, p.z);
  for (let i = 0; i < count; i++) {
    let x = p.x, z = p.z;
    if (i > 0) { const an = raid.rAi.range(0, 6.283), d = raid.rAi.range(4, 13); x += Math.cos(an) * d; z += Math.sin(an) * d; }
    const q = arenaClamp(A, { x, z }, 3); x = q.x; z = q.z;
    broodCast(raid, B, x, z, 4, raid.warn(1.5) + i * 0.08, B.e.dmg * 0.6 * B.rage, col, { source: venom ? 'Spore rain' : 'Downdraft', cast: venom ? 'sporeFall' : 'downburst', shake: 0.1, pool: pools ? BROOD.pool : 0, venom });
  }
}
export function chainRoar(raid, B) {
  const e = B.e, p = raid.player;
  const a = Math.atan2(p.z - e.z, p.x - e.x);
  e.face = a;
  // Only the lead-in to the first slam stretches with the warning length; the 0.9 s beat is authored.
  const lead = raid.warn(1.0);
  e.windupT = e.windupMax = lead; B.busy = lead + 2.2;
  raid.sfx('charge', e.x, e.z);
  // Three slams in a line, 0.9 s apart: dodge on the rhythm. A stamp that lands on a sac
  // bursts it and staggers her, which calls off the stamps still to come.
  const marked = new Set();
  for (let i = 0; i < 3; i++) {
    const d = 6 + i * 7.5, x = e.x + Math.cos(a) * d, z = e.z + Math.sin(a) * d, t = lead + i * 0.9;
    for (const s of sacsUnder(B, inStamp(x, z))) if (!marked.has(s)) { marked.add(s); markBait(raid, B, s, t); }
    broodCast(raid, B, x, z, STAMP_R, t, e.dmg * 0.9 * B.rage, [1, 0.15, 0.1], { source: 'Chain roar', cast: 'ruptureFront', shake: 0.4, cancel: castToken(B), after: () => crushSacs(raid, B, inStamp(x, z)) });
  }
}
// The swing (doc 45): a strand draws taut to the crane rail over a landing, she leaves the
// floor and crosses the open span on it. She is out of reach while she hangs. Where she comes
// down is marked on the floor from the moment the strand loads, and so is every sac the
// crossing shakes loose: one in the first phase, two in the frenzy.
export function swing(raid, B) {
  const e = B.e, p = raid.player, A = B.arena;
  let L = null, best = Infinity;
  for (const q of A.landings) {
    if (dist(q.x, q.z, e.x, e.z) < SWING.MIN) continue;        // a real crossing, not a hop
    const d = dist(q.x, q.z, p.x, p.z);
    if (d < best) { best = d; L = q; }
  }
  if (!L) return false;
  const lead = raid.warn(SWING.LEAD), total = lead + SWING.HANG, cancel = castToken(B);
  e.face = Math.atan2(L.z - e.z, L.x - e.x);
  e.windupT = e.windupMax = lead; B.busy = total + 0.7;         // she lands heavy: a beat to answer in
  B.swing = { x0: e.x, z0: e.z, x1: L.x, z1: L.z, lead, t: 0, token: B.token };
  // The strand runs to the rail above the middle of the crossing.
  e.strand = { x: (e.x + L.x) / 2, y: A.railY, z: (e.z + L.z) / 2 };
  raid.emit({ t: 'strand', x: e.x, z: e.z, x1: L.x, z1: L.z, ax: e.strand.x, ay: e.strand.y, az: e.strand.z, lead, hang: SWING.HANG });
  raid.sfx('charge', e.x, e.z);
  broodCast(raid, B, L.x, L.z, SWING.REACH, total, e.dmg * 0.8 * B.rage, [1, 0.3, 0.55], { source: 'Swing landing', shake: 0.45, cancel });
  const n = B.phase === 3 ? 2 : 1, ux = L.x - e.x, uz = L.z - e.z, len = Math.hypot(ux, uz) || 1;
  for (let i = 0; i < n; i++) {
    const f = (i + 1) / (n + 1), side = (i % 2 ? -1 : 1) * raid.rAi.range(1.5, 3.5);
    const q = arenaClamp(A, { x: e.x + ux * f - uz / len * side, z: e.z + uz * f + ux / len * side }, 2);
    const sac = raid.spawnEnemy('sac', q.x, q.z, { state: 'static' });
    sac.encounter = B; sac.silk = 'hanger'; sac.noDrop = true; sac.token = B.token; sac.hp = sac.maxHp = 22;
    sac.ay = raid.bodyY(sac) + SAC_HEIGHT;
    (B.swing.loads ||= []).push(sac);
    broodCast(raid, B, q.x, q.z, SWING.SAC, total, e.dmg * 0.4 * B.rage, SAC_COL, { src: sac, source: 'Falling sac', shake: 0.1, pool: BROOD.pool, venom: true, cancel: () => cancel() || sac.dead, after: () => { sac.dead = true; } });
  }
  return true;
}
// Carry her along the strand. A stagger or a phase change cuts it: she drops where she is.
function swingTick(raid, B, dt) {
  const S = B.swing, e = B.e;
  if (S.token !== B.token || e.burrowed) { for (const s of S.loads || []) s.dead = true; B.swing = null; e.hangY = 0; e.strand = null; e.untargetable = !!e.burrowed; return; }
  S.t += dt;
  const k = clamp((S.t - S.lead) / SWING.HANG, 0, 1);
  if (k <= 0) return;
  const s = k * k * (3 - 2 * k);
  e.x = lerp(S.x0, S.x1, s); e.z = lerp(S.z0, S.z1, s);
  e.hangY = Math.sin(Math.PI * k) * SWING.HEIGHT;
  const fallTime = SWING.HANG / 3;
  const height = fallFromRest(SAC_HEIGHT, S.t - S.lead - (SWING.HANG - fallTime), fallTime);
  for (const sac of S.loads || []) sac.ay = raid.bodyY(sac) + height;
  e.untargetable = k < 1;
  e.moving = false;
  if (k >= 1) { B.swing = null; e.hangY = 0; e.strand = null; raid.emit({ t: 'ring', x: e.x, z: e.z, r: SWING.REACH, col: [1, 0.3, 0.55], k: 3 }); }
}

const portalScore=B=>B.roof?'regent.portal':B.phase===3?'matron.lastBrood':'matron.portal';

function summon(raid, B, kinds, around) {
  const A = B.arena;
  // One mouth per wave. Its visible centre is also the only place it can release a body.
  const fy = A.y ?? raid.bodyY(around || B.e), w = raid.world;
  const start = raid.rAi.range(0, Math.PI * 2);
  for (let i = 0; i < 12; i++) {
    const a = start + i * Math.PI / 6;
    const q = around ? { x: around.x + 3 * Math.cos(a), z: around.z + 3 * Math.sin(a) } : arenaSpot(A, a, .8);
    if (arenaOutside(A, q.x, q.z, -1) || !w.circleFree(q.x, q.z, .9, fy)) continue;
    const lead = raid.warn(.85), beat = .3;
    B.portal = { ...q, fy, face: Math.atan2(A.z - q.z, A.x - q.x), around, kinds, lead, beat,
      t: 0, next: 0, life: lead + (kinds.length - 1) * beat + .5 };
    const g=B.portal;
    raid.onVfxWarning?.(portalScore(B),B.e,g,g,()=>B.active && !B.e.dead && B.portal===g && !g.around?.dead && g.next<g.kinds.length ? g.lead+g.next*g.beat-g.t : 0);
    return;
  }
}

function tickPortal(raid, B, dt) {
  const g = B.portal;
  if (!g) return;
  if (g.around?.dead) { B.portal = null; return; }
  g.t += dt;
  while (g.next < g.kinds.length && g.t >= g.lead + g.next * g.beat) {
    const kind = g.kinds[g.next++];
    if (raid.groups[B.group].alive >= (B.roof ? 4 : 8) || raid.hostileCount() >= AUTO_CAP || !raid.world.circleFree(g.x, g.z, .9, g.fy)) continue;
    const m = raid.spawnEnemy(kind, g.x, g.z, { state: 'revealing', group: B.group });
    m.encounter = B; m.revealT = .5; m.xp = 3; m.credits = 2;
    if (raid.onPresentation && !g.presented) { raid.onPresentation(portalScore(B),B.e,g); g.presented=true; }
  }
  if (g.t >= g.life) B.portal = null;
}

function phaseQuake(raid, B) {
  const e = B.e;
  broodCast(raid, B, e.x, e.z, PHASE_QUAKE.R, raid.warn(PHASE_QUAKE.LEAD), e.dmg * PHASE_QUAKE.DMG * B.rage, COL, { source: 'Slam', cast: 'ruptureFront', shake: 0.6, cancel: castToken(B) });
}

function toPhase(raid, B, phase) {
  const e = B.e, A = B.arena, p = raid.player;
  raid.onPresentation?.(B.roof
    ? (phase === 2 ? 'regent.transition' : 'regent.gale')
    : (phase === 2 ? 'matron.transition' : 'matron.frenzy'), e);
  B.portal = null; B.phase = phase; B.transT = BOSS_TRANSITION; B.token++; B.busy = 0;
  e.invuln = true; e.windupT = 0; e.staggerT = 0;
  // Transition: adds despawn and all player cooldowns drop by 30%.
  for (const o of raid.enemies) if (o.group === B.group && o.kind !== 'cyst') o.dead = true;
  raid.groups[B.group].alive = 0;
  for (const k of ['m2', 's', 'r']) p.cd[k] *= 0.7;
  p.cd.r = Math.max(p.cd.r, (p.ultFloorUntil || 0) - raid.time);
  raid.emit({ t: 'explode', x: e.x, z: e.z, r: 8, col: COL, shake: 0.6 });
  raid.sfx('boss');
  if (B.roof) {
    A.sealed = !raid.practice;
    if (phase === 2) {
      B.hint = 'Shrikes dive where their shadow grows. Keep moving between its slams.';
      raid.banner('PHASE 2: UPDRAFT', raid.practice ? B.hint : 'The deck is sealed. Shrikes answer its call.', '#ff9230');
    }
    else { raid.banner('PHASE 3: GALE', 'Three slams in a line: dodge on the rhythm.', '#ff5a3a'); B.hint = 'Three slams in a line. The downdraft rings come faster.'; }
  } else if (phase === 2) {
    A.sealed = !raid.practice;
    B.hint = 'She is immune while burrowed. Each cyst killed forces her up, staggered.';
    raid.banner('PHASE 2: NEST', raid.practice ? B.hint : 'The arena is sealed. Destroy the Brood Cysts.', '#ff4d9a');
  } else {
    raid.banner('PHASE 3: FRENZY', 'Chain Roar: dodge on the rhythm.', '#ff5a3a');
    B.hint = 'Three slams in a line. Acid pools shrink the safe ground.';
    for (const c of B.cysts) c.dead = true;
    B.cystsAlive = 0;
    laySacs(raid, B, SACS);
  }
  if (!B.roof) phaseQuake(raid, B);
}

function endTransition(raid, B) {
  const e = B.e, A = B.arena;
  e.invuln = false;
  if (B.roof) {
    // It stays on the deck through every phase: quicker in the last, with wings called in.
    if (B.phase === 3) e.speed *= 1.25;
    e.stagger = 1; B.atkT = 1.2; B.addT = 2;
  } else if (B.phase === 2) {
    e.x = A.x; e.z = A.z;
    e.burrowed = true; e.untargetable = true;
    B.cysts = [];
    for (let k = 0; k < 4; k++) {
      const q = arenaSpot(A, k * Math.PI / 2 + 0.2, 0.72);
      const c = raid.spawnEnemy('cyst', q.x, q.z, { state: 'static' });
      c.encounter = B;
      c.hp = c.maxHp = c.maxHp * raid.T.hp;
      B.cysts.push(c);
    }
    B.cystsAlive = 4; B.hatchT = 5; B.rainT = 4;
  } else {
    e.burrowed = false; e.untargetable = false;
    e.speed *= 1.25;
    e.stagger = 1; e.vuln = B.torn ? 0.15 : 0;
    B.atkT = 1.2;
  }
}

// Called for every hit on the Matron. Returns the damage that goes through.
export function bossDamaged(raid, e, amount) {
  const B = e.encounter || raid.boss;
  if (!B || e.burrowed || e.untargetable) return 0;
  // Poise: heavy damage fills the bar; when full she staggers for 4 s (+50% damage taken).
  if (B.poiseCd <= 0 && !(e.staggerT > 0) && B.transT <= 0) {
    B.poise += amount;
    if (B.poise >= e.maxHp * 0.07) {
      B.poise = 0; B.poiseCd = 14; B.token++; B.busy = 0;
      e.staggerT = 4; e.windupT = 0; e.stagger = 1.5;
      raid.toast('STAGGERED: +50% damage', '#ffd76a', 'warning');
      raid.emit({ t: 'poise', x: e.x, z: e.z });
      raid.emit({ t: 'ring', x: e.x, z: e.z, r: 6, col: [1, 0.85, 0.3], k: 4 });
      soundAtRelease(raid,B.roof?'regent.stagger':'matron.stagger',e,e,'break',e.x,e.z);
    }
  }
  return amount;
}

export function updateBoss(raid, dt, B = raid.boss) {
  if (!B || !B.active) return;
  const e = B.e, p = raid.player, A = B.arena;
  if (e.dead || p.dead) return;
  B.t += dt;
  // Before anything that can return early: a stagger or a phase change must cut the strand.
  if (B.swing) swingTick(raid, B, dt);
  // Commit rule: leaving before Phase 2 resets the boss to full health.
  if (!raid.practice && B.phase === 1 && (arenaOutside(A, p.x, p.z, 12) || (A.y !== undefined && raid.bodyY(p) < A.y - 1))) { resetBoss(raid); return; }
  // Arena commitment still takes precedence. Only an out-of-arena pursuit can wait.
  if (raid.mode === 'raid' && raid.world.zoneAt(A.x, A.z) !== 0 &&
      (arenaOutside(A, p.x, p.z) || atShelter(e)) &&
      shelterPursuit(raid, e, dt, dist(e.x, e.z, p.x, p.z))) return;
  if (B.intro > 0) { B.intro -= dt; if (B.intro <= 0) e.invuln = false; return; }
  // Enrage after 5:00: +10% damage every 10 s.
  B.rage = B.t > 300 ? 1 + 0.1 * Math.floor((B.t - 300) / 10 + 1) : 1;
  if (B.transT > 0) { B.transT -= dt; if (B.transT <= 0) endTransition(raid, B); return; }
  if (B.poiseCd > 0) B.poiseCd -= dt;
  B.poise = Math.max(0, B.poise - e.maxHp * 0.004 * dt);
  const f = e.hp / e.maxHp;
  if (B.phase === 1 && f <= BOSS_NOTCHES[0]) { toPhase(raid, B, 2); return; }
  if (B.phase === 2 && !B.unfinished && f <= BOSS_NOTCHES[1]) { toPhase(raid, B, 3); return; }

  tickPortal(raid, B, dt);
  if (B.roof) { roofTick(raid, B, dt); return; }
  tickBrood(raid, B, dt);
  if (B.phase === 2 && B.cystsAlive > 0) {
    // Cysts glow in sequence and hatch Skitters.
    const alive = B.cysts.filter((c) => !c.dead);
    if (alive.length < B.cystsAlive) {
      B.cystsAlive = alive.length;
      // A cyst died: the Matron surfaces and staggers.
      e.burrowed = false; e.untargetable = false; e.staggerT = 3.2; e.stagger = 1.5;
      raid.onPresentation?.('matron.surface',e);
      raid.toast('The Matron surfaces: strike now', '#ffd76a', 'warning');
      raid.emit({ t: 'explode', x: e.x, z: e.z, r: 6, col: COL, shake: 0.4 });
      if (B.cystsAlive === 0) { B.torn = true; e.vuln = 0.15; B.hint = 'Torn Carapace: she takes +15% damage.'; }
    }
    for (const c of alive) c.glow = 0;
    if (alive.length) {
      const next = alive[B.hatchIdx % alive.length];
      B.hatchT -= dt;
      next.glow = Math.max(0, 1 - B.hatchT / 2.5);
      if (B.hatchT <= 0) { B.hatchT = 9; B.hatchIdx++; if (raid.groups[B.group].alive < 8) summon(raid, B, ['skitter', 'skitter'], next); }
    }
    B.rainT -= dt;
    if (B.rainT <= 0) { B.rainT = 5.5 / MATRON_RELEASES; sporeRain(raid, B, 3, false); }
  }

  if (e.staggerT > 0) {
    e.staggerT -= dt;
    if (e.staggerT <= 0) {
      e.stagger = 1;
      if (B.phase === 2 && B.cystsAlive > 0) { e.burrowed = true; e.untargetable = true; }
      B.atkT = 1.0;
    }
    return;
  }
  if (e.burrowed) return;

  // ---- fighting: movement and attack rotation ----
  const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz);
  if (e.windupT > 0) e.windupT -= dt;
  // The body still finishes its move. Between moves the Matron aims fresh spore falls
  // at equal intervals across the full wind-up, recovery and cooldown. A broken cast
  // loses its remaining beats; an already thrown spore lands like ordinary rain.
  const spores = B.followupSpores;
  if (spores?.left && spores.token === B.token && B.busy + B.atkT <= spores.left * spores.gap) {
    sporeRain(raid, B, 1, false);
    spores.left--;
  }
  if (B.busy > 0) { B.busy -= dt; return; }
  e.face += angleDiff(e.face, Math.atan2(dz, dx)) * Math.min(1, dt * 3);
  if (d > 5.5) {
    const travel = e.speed * dt * slowFactor(raid,e);
    raid.stepEnemy(e, dx / d * travel, dz / d * travel, 1.2);
    e.moving = true; e.animT += dt * 6;
  }
  B.atkT -= dt;
  if (B.atkT <= 0) {
    const n = B.atkN++;
    // From far off, and every fourth move, she takes to the web and comes down beside the operator.
    const far = n % 4 === 3 || (d > 15 && n % 4 === 0);
    if (far && A.landings.length && swing(raid, B)) B.atkT = B.phase === 3 ? 1.2 : 1.8;
    else if (n % 4 === 2 && castRush(raid, B)) B.atkT = 1.8;
    else if (n % 4 === 1) { spitFan(raid, B); B.atkT = 2; }
    else if (B.phase === 3) {
      if (n % 3 === 0) chainRoar(raid, B);
      else if (n % 3 === 1) { sporeRain(raid, B, 5, true); B.busy = 0.8; }
      else if (d < 10) slam(raid, B); else chainRoar(raid, B);
      B.atkT = 1.5;
    } else {
      // A brood sac in the cone toward the operator draws the heavy slam in place of the long
      // rain: the operator can bait the stagger by where they stand. The opener is unchanged.
      // Aim from where she stands now, after this tick's step, exactly as slam() will.
      const bait = d <= 12 && sacsUnder(B, inSlam(e, Math.atan2(p.z - e.z, p.x - e.x))).length > 0;
      if ((n % 3 === 1 && !bait) || d > 12) { sporeRain(raid, B, 6, false); B.busy = 0.8; }
      else if (n % 3 === 0 && d < 7) swipe(raid, B);
      else slam(raid, B);
      B.atkT = 2.3;
    }
    B.followupSpores = { token: B.token, left: MATRON_RELEASES - 1, gap: (B.busy + B.atkT) / MATRON_RELEASES };
  }
  if (B.phase === 1) {
    B.addT -= dt;
    if (B.addT <= 0) { B.addT = 15; summon(raid, B, ['walker', 'walker'], null); }
  }
  // Last Brood at 15%.
  if (B.phase === 3 && !B.lastBrood && f <= 0.15) {
    B.lastBrood = true;
    raid.banner('LAST BROOD', 'Hollows incoming: kill them before they reach you.', '#ff9a3a');
    summon(raid, B, ['hollow', 'hollow', 'hollow', 'hollow', 'hollow', 'hollow'], null);
  }
}

// The Finial Regent's fight on a tower roof: the shared frame above (intro, notches, poise,
// commit, enrage) with its own rotation. Slams and swipes up close, downdraft rings at range,
// the three-slam line from the second phase, and Shrikes called to the deck.
function roofTick(raid, B, dt) {
  const e = B.e, p = raid.player;
  if (e.staggerT > 0) { e.staggerT -= dt; if (e.staggerT <= 0) { e.stagger = 1; B.atkT = 1.0; } return; }
  const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz);
  if (e.windupT > 0) e.windupT -= dt;
  if (B.busy > 0) { B.busy -= dt; return; }
  e.face += angleDiff(e.face, Math.atan2(dz, dx)) * Math.min(1, dt * 3);
  if (d > 5.5) {
    const travel = e.speed * dt * slowFactor(raid,e);
    raid.stepEnemy(e, dx / d * travel, dz / d * travel, 1.2);
    e.moving = true; e.animT += dt * 6;
  }
  B.atkT -= dt;
  if (B.atkT <= 0) {
    const n = B.atkN++;
    if (n % 3 === 1 || d > 12) { sporeRain(raid, B, 3 + B.phase, false, false, [0.55, 0.86, 1]); B.busy = 0.8; }
    else if (n % 3 === 2 && B.phase >= 2) chainRoar(raid, B);
    else if (d < 7 && n % 2 === 0) swipe(raid, B);
    else slam(raid, B);
    B.atkT = B.phase === 3 ? 1.5 : 2.3;
  }
  // Wings on the deck from the second phase: on the Matron's add clock (15 s), never more
  // than four at once (start, a tuning guess).
  if (B.phase >= 2) {
    B.addT -= dt;
    if (B.addT <= 0) { B.addT = 15; if (raid.groups[B.group].alive < 4) summon(raid, B, B.phase === 3 ? ['shrike', 'shrike'] : ['shrike'], null); }
  }
}

// What the Regent leaves on the roof (start values, tuning guesses): each roll lands at a high
// chance, the gear from the boss table at the roof's own floor grade and never under Rare,
// the supplies as medkits and a find from the usual sellables. The Matron's package (cores,
// samples, bounty, signature, Prototype choice) is hers alone.
export const ROOF_DROP = { chance: 0.85, gear: 2, medkits: 2 };
function roofKilled(raid, e) {
  const B = raid.boss, A = raid.bossArena, rl = raid.rLoot, T = raid.tier, zone = Math.max(1, raid.world.zoneAt(e.x, e.z));
  B.active = false; A.sealed = false;
  for (const o of raid.enemies) if (o.group === 'boss') o.dead = true;
  raid.roofKills = (raid.roofKills || 0) + 1;
  raid.emit({ t: 'explode', x: e.x, z: e.z, r: 14, col: [1, 0.6, 0.2], shake: 0.9 });
  raid.banner('REGENT DOWN', 'Take what it was hoarding, then get down.', '#ffd76a');
  raid.sfx('win');
  const grade = floorGrade(A.y || 0, { span: A.y });
  const roll = (o = {}) => rollGear(rl, { tier: T, zone, nl: raid.nl, source: 'boss', boss: true, grade, ...o });
  for (let i = 0; i < ROOF_DROP.gear; i++) {
    if (!rl.chance(ROOF_DROP.chance)) continue;
    let g = roll();
    if (g.rarity < 2) g = roll({ rarity: 2 });
    raid.dropPickup('gear', e.x + Math.cos(i * 2.1) * 3, e.z + Math.sin(i * 2.1) * 3, { item: g });
  }
  for (let i = 0; i < ROOF_DROP.medkits; i++) if (rl.chance(ROOF_DROP.chance)) raid.dropPickup('med', e.x + Math.cos(i * 2.1 + 1) * 4.5, e.z + Math.sin(i * 2.1 + 1) * 4.5);
  if (rl.chance(ROOF_DROP.chance)) raid.dropPickup('loot', e.x, e.z + 4.5, { item: rollSellable(rl, zone, 1.2, null, grade) });
  raid.relay('Relay: Roof signature gone. Whatever it kept up there is yours to carry down.');
}

// Boss drop package (doc 23, section 4).
export function bossKilled(raid, e) {
  const B = e.encounter || raid.boss;
  if (!B) return;
  if (raid.practice) {
    // Cancel this target's casts and dependants without paying or clearing its neighbours.
    B.active = false;
    clearLoom(raid, B);
    for (const o of raid.enemies) if (o.encounter === B) o.dead = true;
    delete raid.groups[B.group];
    return;
  }
  const A = raid.bossArena;
  if (B.roof) { roofKilled(raid, e); return; }
  clearLoom(raid, B);
  B.active = false;
  A.sealed = false;
  for (const o of raid.enemies) if (o.group === 'boss' || o.kind === 'cyst' || o.kind === 'sac') o.dead = true;
  raid.bossKilled = true;
  raid.emit({ t: 'explode', x: e.x, z: e.z, r: 14, col: COL, shake: 0.9 });
  raid.banner('MATRON SLAIN', 'Collect the drop package, then extract.', '#ffd76a');
  raid.sfx('win');
  const T = raid.tier;
  for (let i = 0; i < 2 + T; i++) {
    const an = i * 2.1, d = 3 + i * 0.6;
    raid.dropPickup('gear', e.x + Math.cos(an) * d, e.z + Math.sin(an) * d, { item: rollGear(raid.rLoot, { tier: T, zone: 3, nl: raid.nl, source: 'boss', boss: true }) });
  }
  // Her signature Legendary (doc 23): certain until one has been banked, then by chance with pity.
  // It drops sealed like everything else and still has to be carried out.
  const S = raid.signature;
  if (S && (S.sure || raid.rLoot.chance(Math.min(1, SIGNATURE.chance + SIGNATURE.pity * (S.pity || 0))))) {
    raid.dropPickup('gear', e.x, e.z - 4, { item: rollSignature(raid.rLoot, { tier: T, zone: 3, nl: raid.nl }) });
    raid.signatureDropped = true;
  }
  for (let i = 0; i < 4; i++) raid.dropPickup('sample', e.x + Math.cos(i * 1.6 + 1) * 5, e.z + Math.sin(i * 1.6 + 1) * 5);
  const cores = raid.firstBossKill ? 2 : 1;
  for (let i = 0; i < cores; i++) raid.dropPickup('core', e.x + i * 1.5 - 0.7, e.z + 6);
  raid.bossCash = Math.round(500 * (1 + 0.15 * (T - 1)));
  // Boss Cache: choose 1 of 3 Prototype run items.
  raid.draft('Boss Cache',3,3,raid.quality());
  raid.relay(message('Relay: Confirmed kill. You earned the {cash} Cash bounty.', { cash: raid.bossCash }));
}

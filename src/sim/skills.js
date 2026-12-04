import { soundAtRelease } from './presentation-cues.js';
import { skillOrigin, delivery, withDelivery } from './skill-origin.js';
// Combat behaviors for the four-slot kits. Each class has its own resource (doc 64, Package 2):
// Rifleman cells, Blade momentum, Summoner hardware and radio, Venom on the Handler's hosts.
// Every new payoff skips figures that are not valid targets and pays nothing for them.

import { PIERCING_LINE, LINE_BURST } from './enemy-rules.js';
import { shotWindow } from './doors.js';
import { angleDiff, dist } from '../core/math.js';
import { VENOM_DPS } from './skill-data.js';
import { MELEE_UP, CHEST } from './data.js';

import { launchBurst } from './planar-motion.js';
import { aimDir, clampAim, landing, dodge } from './skill-movement.js';
import { latchcut, shearwake } from './blade.js';
import { markerGrenade, deploySentry, tacticalHop, switchyardFlight } from './switchyard.js';
import { fieldSkills } from './field-skills.js';

const TOX = [0.55, 1.0, 0.35], SUPP = [0.5, 0.9, 1];
// A blade reaches 2.2 m over the operator's floor: a body aloft above that is out of its reach.
const REACH = { up: MELEE_UP };

// The Rifleman's mark burst: a follow-up with its own base, 20 x (1 + 0.25 x Suppression), on every
// other valid body within 2.5 m of the Suppressed one.
function markBurst(raid, e, stacks, params, share = 1, m2 = false) {
  raid.payoff('burst');
  raid.emit({ t: 'explode', x: e.x, z: e.z, r: params.burstRadius, col: SUPP, shake: 0.05 });
  raid.forRadius(e.x, e.z, params.burstRadius, (o) => {
    if (o !== e && raid.isTarget(o)) raid.playerHit(o, params.burstDamage * (1 + params.burstPerStack * stacks) * share, 'skill', { noProc: true, m2, source: m2 ? LINE_BURST : undefined, playerSource: 'Suppression burst' });
  }, raid.around(e));
}

function burstRifle(raid, p, _input, params) {
  p.cd.m1 = params.interval;
  const contacts = new Map();
  let fired=false;
  for (let i = 0; i < params.shots; i++) {
    raid.after(i * params.spacing, () => {
      if (p.dead || p.hidden || raid.driving) return;
      const a = p.face + raid.rCombat.range(-params.spread, params.spread);
      const dx = Math.cos(a), dz = Math.sin(a);
      let landed = false; // a round counts once toward a cell, however many bodies it passes through
      raid.fireBullet(p.x, p.z, dx, dz, {
        barrel: 0.9, flash: true,
        source: 'Burst Rifle', dmg: params.damage, range: params.range,
        onHit: (e, valid) => {
          if (valid && raid.isTarget(e) && raid.skillBuild.rules.staple && i === params.shots - 1 && e.st.supp > 0) e.st.slowT = Math.max(e.st.slowT || 0, 1.5);
          else if (raid.isTarget(e)) { e.st.supp = Math.min(params.brandCap, e.st.supp + 1); e.st.suppT = params.brandTime; }
          if (valid && !landed) {
            landed = true; const count = (contacts.get(e.id) || 0) + 1; contacts.set(e.id,count);
            raid.cellRounds(1 + (count === params.shots ? params.focusRounds : 0));
          }
        },
      });
      const sound=raid.sfx('shot');
      if(!fired) { raid.onPresentation?.('burstRifle',p,p,null,[sound]); fired=true; }
    });
  }
  raid.noise(p.x, p.z, params.noise);
}

// Line Discharge (tree): one discharge runs on down the line from the last Suppressed body, sized by
// that body's stacks, striking every valid body within dischargeWidth of the line. A follow-up with its
// own base, like the round burst it replaces. It runs on level at the height the beam had there
// (tr, the traced line of fire): a body aloft above or below that is not in it.
function lineDischarge(raid, p, dx, dz, from, at, stacks, params, share, tr) {
  const sx = p.x + dx * at, sz = p.z + dz * at, len = params.dischargeLength, y = raid.fireY(tr, at);
  const L = len * raid.world.raycast(sx, sz, sx + dx * len, sz + dz * len, y, y);
  let n = 0;
  for (const e of raid.enemies) {
    if (e === from || !raid.isTarget(e)) continue;
    const t = (e.x - sx) * dx + (e.z - sz) * dz;
    if (t < 0 || t > L || Math.abs((e.x - sx) * dz - (e.z - sz) * dx) > e.r + params.dischargeWidth) continue;
    const sp = raid.bodySpan(e);
    if (y < sp[0] - params.dischargeWidth || y > sp[1] + params.dischargeWidth) continue;
    raid.playerHit(e, params.burstDamage * (1 + params.burstPerStack * stacks) * share, 'skill', { source: 'Line Discharge', noProc: true, m2: true });
    n++; raid.payoff('burst');
  }
  raid.emit({ t: 'beam', cast: 'laser', x: sx, y, z: sz, x2: sx + dx * L, y2: y, z2: sz + dz * L, col: SUPP, life: 0.3, w: 0.5, k: 5 });
  return n;
}

export function piercingContacts(raid, p, dx, dz, params, sight) {
  const range = params.range;
  // The beam keeps the line of fire the aim holds (doc 64 Package 9): it meets only what is at
  // its height along the bearing, and the first wall, floor or low obstacle in its way ends it.
  const tr = raid.traceFire(p.x, p.z, raid.bodyY(p) + CHEST, dx, dz, range, null, sight);
  let L = tr.L;
  const hits = [];
  for (const e of raid.enemies) {
    if (e.dead || e.untargetable) continue;
    const proj = (e.x - p.x) * dx + (e.z - p.z) * dz;
    if (proj < 0 || proj > L) continue;
    const width = raid.humanLooking(e) ? e.r : e.r + params.width;
    if (Math.abs((e.x - p.x) * dz - (e.z - p.z) * dx) > width) continue;
    const y = raid.fireY(tr, proj), sp = raid.bodySpan(e);
    if (y >= sp[0] - params.width / 2 && y <= sp[1] + params.width / 2) hits.push(e);
  }
  // Nearest first. It is a piercing round: it stops in the first body that looks human.
  const along = (e) => (e.x - p.x) * dx + (e.z - p.z) * dz;
  hits.sort((a, b) => along(a) - along(b) || a.id-b.id);
  const stop = hits.findIndex((e) => raid.humanLooking(e));
  if (stop >= 0) { hits.length = stop + 1; L = Math.min(L, along(hits[stop])); }
  return { tr, hits, L, stop };
}
function piercingLine(raid, p, _input, params) {
  const [dx, dz] = aimDir(p), range = params.range;
  const { tr, hits, L, stop } = piercingContacts(raid,p,dx,dz,params);
  if (stop < 0 && L < range && !raid.copying) shotWindow(raid, p.x + dx * L, p.z + dz * L, tr.ys.at(-1), dx, dz);
  const share = raid.powerMul, line = raid.skillBuild.rules.m2Burst === 'line';
  let bursts = 0, last = null, lastAt = -1, lastStacks = 0, confirmed = false;
  for (const e of hits) {
    // Suppression read at contact is the base term and sizes the burst; the Brand goes once the hit
    // resolves, then each Suppressed body bursts (this replaces the old ricochet).
    const stacks = e.st.supp;
    // Snapshot the identity before damage: a revealing contact must not expose a civilian or copy.
    const eligible = !raid.copying && raid.isTarget(e) && !raid.humanLooking(e);
    const dealt = raid.playerHit(e, params.damage * (1 + params.perStack * stacks) * share, 'skill', { source: PIERCING_LINE, playerSource: 'Piercing Line', m2: true, aimed: true, spend: stacks > 0 ? 'supp' : null });
    if (eligible && dealt > 0) confirmed = true;
    if (stacks <= 0) continue;
    e.st.supp = 0; raid.consume(e); bursts++;
    if (!line) { markBurst(raid, e, stacks, params, share, true); continue; }
    const at = (e.x - p.x) * dx + (e.z - p.z) * dz;
    if (at > lastAt) { last = e; lastAt = at; lastStacks = stacks; }
  }
  if (bursts >= 2 && raid.skillBuild.rules.railRelay && !raid.copying) p.cd.s = 0;
  const discharged = last ? lineDischarge(raid, p, dx, dz, last, lastAt, lastStacks, params, share, tr) : 0;
  // Drawn along its own heights: one straight piece, or a few where it settles onto lower ground.
  const piece = (a, b) => raid.emit({ t: 'beam', cast: 'laser', x: p.x + dx * a, y: raid.fireY(tr, a), z: p.z + dz * a, x2: p.x + dx * b, y2: raid.fireY(tr, b), z2: p.z + dz * b, col: SUPP, life: 0.22, w: 0.22, k: 7 });
  let a = Math.min(1, L), prev = a, ka = null;
  for (let s = a + 1; prev < L; s += 1) {
    const b = Math.min(L, s), k = (raid.fireY(tr, b) - raid.fireY(tr, prev)) / (b - prev || 1);
    if (ka !== null && Math.abs(k - ka) > 0.02) { piece(a, prev); a = prev; ka = k; } else if (ka === null) ka = k;
    prev = b;
  }
  piece(a, L);
  if (confirmed) raid.emit({ t: 'railContact' }); // one visual receipt for this entire cast
  raid.emit({ t: 'muzzle', x: p.x + dx, z: p.z + dz, col: SUPP });
  raid.sfx('rail');
  raid.noise(p.x, p.z, params.noise);
  raid.setCd('m2', params.cd);
  raid.lastM2 = { hits: hits.length, bursts, discharged };
}

function tacticalRoll(raid, p, input, params) {
  const [rx, rz] = raid.dodgeDir(input);
  dodge(raid, input, params);
  const near = raid.nearestTarget(p.x, p.z, params.refundRange, (e) => e.st.supp > 0);
  if (!near) return;
  // Refund 30% of M2 if a suppressed enemy is within 10 m; rolling at it may give back more (tree).
  if (p.cd.m2 > 0) {
    const d = dist(near.x, near.z, p.x, p.z) || 1, toward = ((near.x - p.x) * rx + (near.z - p.z) * rz) / d >= Math.cos(params.towardArc);
    p.cd.m2 *= toward ? params.towardMul : params.remainingMul;
  }
  // Covering Roll (tree): every Suppressed body in reach is restored to the full time.
  if (raid.skillBuild.rules.roll === 'cover') {
    const full = raid.skillBuild.slots.m1.params.brandTime;
    for (const e of raid.enemies) if (raid.isTarget(e) && e.st.supp > 0 && dist(e.x, e.z, p.x, p.z) <= params.refundRange) e.st.suppT = full;
  }
}

function barrage(raid, p, input, params) {
  // Snapshot the bank: later resource income belongs to the next cast.
  p.channel = { kind: 'barrage', ...delivery(raid), t: params.duration, moveMul: params.moveMul, params: params, acc: 0, cells: p.cells };
  // The release step opens the channel; its first round runs on a later step.
  // Retain just the launch bearing, then let the live sight steer every later round.
  if (input.skillBarrageBearing != null) p.channel.launchBearing = input.skillBarrageBearing;
  p.cells = 0;
  raid.setCd('r', params.cd);
  raid.sfx('ult');
}

export function tickBarrage(raid, p, dt) {
  const c = p.channel;
  if (!c || c.kind !== 'barrage') return;
  const params = c.params;
  const paint = raid.skillBuild.rules.barragePaint, m1 = raid.skillBuild.slots.m1.params;
  const suppress = e => { e.st.supp = Math.min(m1.brandCap, e.st.supp + 1); e.st.suppT = m1.brandTime; };
  c.acc -= Math.min(dt,c.t); c.t -= dt;
  while (c.acc < -1e-9) {
    c.acc += params.interval;
    const bearing = c.launchBearing ?? p.face;
    if (c.launchBearing != null) delete c.launchBearing;
    // Nearest enemy inside the cone, re-targeting after each kill.
    const tgt = raid.nearestTarget(p.x, p.z, params.seekRange, (e) => Math.abs(angleDiff(bearing, Math.atan2(e.z - p.z, e.x - p.x))) < params.halfArc, true);
    const a = tgt ? Math.atan2(tgt.z - p.z, tgt.x - p.x) : bearing + raid.rCombat.range(-params.spread, params.spread);
    const dx = Math.cos(a), dz = Math.sin(a);
    // Barrage rounds never load cells; while cells were spent on it, they burst on Suppressed bodies.
    // Barrage aims itself, so its rounds pass by anyone who looks human. Painting Barrage (tree)
    // also has them paint Suppression, after the burst check.
    const paint = !!raid.skillBuild.rules.barragePaint, m1 = raid.skillBuild.slots.m1.params;
    raid.fireBullet(p.x, p.z, dx, dz, {
      barrel: 0.9, flash: true,
      origin:c.origin, copy:c.copy, source: 'Suppressive Barrage', dmg: params.damage * (1 + (params.perCell || 0) * c.cells), range: params.range, col: [1, 0.7, 0.35], aimed: false, pierce: params.pierce, at: tgt,
      onHit: c.bursts > 0 || paint ? (e, valid) => {
        if (c.bursts > 0 && valid && e.st.supp > 0) { c.bursts--; markBurst(raid, e, e.st.supp, params); }
        if (paint && valid && raid.isTarget(e)) { e.st.supp = Math.min(m1.brandCap, e.st.supp + 1); e.st.suppT = m1.brandTime; }
      } : null,
    });
    raid.sfx('shot');
  }
  raid.noise(p.x, p.z, params.noise);
  if (c.t <= 1e-9) {
    if (!paint && c.cells === 6) for (const e of raid.enemies) {
      if (raid.isTarget(e) && dist(p.x,p.z,e.x,e.z) <= params.seekRange && Math.abs(angleDiff(p.face,Math.atan2(e.z-p.z,e.x-p.x))) <= params.halfArc && raid.seesBody(p.x,p.z,raid.bodyY(p)+CHEST,e)) suppress(e);
    }
    p.channel = null;
  }
}

function threeStrike(raid, p, _input, params) {
  const step = p.combo, dmg = step === 2 ? params.finisherDamage : params.damage, a = p.face, range = params.range;
  const frag = raid.skillBuild.rules.fragment;
  let built = 0, struck = 0, behind = false; // momentum counts at most two enemies a swing
  const inSwing = (e, d) => d <= params.closeRange || Math.abs(angleDiff(a, Math.atan2(e.z - p.z, e.x - p.x))) <= params.halfArc;
  // The deliberate cut lands on the one body nearest the aim line; only it can wound someone who looks human.
  let aimed = null, best = Infinity;
  raid.forRadius(p.x, p.z, range, (e) => {
    const d = dist(e.x, e.z, p.x, p.z), off = Math.abs(angleDiff(a, Math.atan2(e.z - p.z, e.x - p.x))) + d * 0.01;
    if (raid.humanLooking(e)) {
      const ex = e.x - p.x, ez = e.z - p.z;
      if (ex * Math.cos(a) + ez * Math.sin(a) <= 0 || Math.abs(ex * Math.sin(a) - ez * Math.cos(a)) > e.r || !raid.world.hasLos(p.x, p.z, e.x, e.z)) return;
    }
    if (inSwing(e, d) && off < best) { best = off; aimed = e; }
  }, REACH);
  raid.forRadius(p.x, p.z, range, (e) => {
    const d = dist(e.x, e.z, p.x, p.z);
    if (!inSwing(e, d)) return;
    // Judge the body before the cut can reveal it: a disguise pays no momentum and drops no fragment.
    const valid = raid.isTarget(e), fresh = e.st.exposedT <= 0;
    raid.playerHit(e, dmg, 'melee', { source: 'Three-Strike Combo', direct:true, aimed: e === aimed, finisher: step === 2 });
    if (valid) struck++;
    if (valid && built++ < params.builderTargets) raid.addMomentum(params.gain);
    // The third strike applies Exposed for 6 s; a fresh opening knocks a plate fragment beyond the body.
    // Forward Guard leaves it to Latchcut; Exit Guard sets one down behind the operator each swing.
    // A plate knocked loose is loose whether or not the cut also felled the body: against
    // ordinary Husks the third cut usually kills, and the fragment must still appear (doc 58).
    if (step === 2 && valid) {
      e.st.exposedT = params.brandTime;
      if (!valid || !fresh || frag === 'ahead') return;
      if (frag === 'behind') { if (!behind && raid.dropFragment(e, -Math.cos(a), -Math.sin(a), p, params.fragBehind)) behind = true; }
      else raid.dropFragment(e, d > 0.05 ? e.x - p.x : Math.cos(a), d > 0.05 ? e.z - p.z : Math.sin(a));
    }
  }, REACH);
  // Duelist (tree): a swing that struck exactly one enemy pays more.
  if (params.soloGain > 0 && struck === 1) raid.addMomentum(params.soloGain);
  raid.emit({ t: 'slash', x: p.x, z: p.z, r: range, half: params.halfArc, angle: a, col: step === 2 ? [1, 0.8, 0.9] : [1, 0.35, 0.5] });
  raid.sfx(step === 2 ? 'slash3' : 'slash');
  p.swingT = 0.2;
  p.combo = (step + 1) % 3; p.comboT = params.comboTime;
  p.cd.m1 = step === 2 ? params.finisherInterval : params.interval;
  if (!p.dash && !p.chain) p.dash = Object.assign(launchBurst(Math.cos(a), Math.sin(a), params.stepSpeed * params.stepTime, params.stepTime), delivery(raid));
  raid.noise(p.x, p.z, params.noise);
}

function lunge(raid, p, input, params) {
  p.chain = null;
  const [dx, dz] = raid.skillBuild.rules.crossStep ? raid.dodgeDir(input) : aimDir(p);
  const hit = new Set();
  let opened = false, humanContact = false;
  // Clean Exit (tree): a Lunge that struck no body is ready again after missMul of its cooldown.
  const onEnd = params.missMul < 1 ? () => { if (!hit.size) p.cd.s = Math.max(0, p.cd.s - params.cd * (1 - params.missMul)); } : null;
  raid.startDash(dx, dz, params.distance, params.duration, params.iframes, onEnd, () => {
    raid.forRadius(p.x, p.z, params.radius, (e) => {
      if (hit.has(e.id) || (raid.skillBuild.rules.crossStep && !raid.isTarget(e))) return;
      if (raid.humanLooking(e)) {
        const ex = e.x - p.x, ez = e.z - p.z;
        if (humanContact || ex * dx + ez * dz < 0 || Math.abs(ex * dz - ez * dx) > e.r || !raid.world.hasLos(p.x, p.z, e.x, e.z)) return;
        humanContact = true;
      }
      hit.add(e.id);
      const valid = raid.isTarget(e);
      if (valid) p.momT = raid.time; // a landed hit holds momentum
      raid.playerHit(e, params.damage, 'melee', { source: 'Lunge Dash', direct:true, aimed: !raid.skillBuild.rules.crossStep }); // only the aim-directed lunge is deliberate contact
      // Opening Lunge (tree): the first valid body struck is Exposed, with no fragment of its own.
      if (valid && params.exposeTime > 0 && !opened && raid.isTarget(e)) { opened = true; e.st.exposedT = Math.max(e.st.exposedT, params.exposeTime); }
      // A hit makes the next M1 start at strike 2.
      p.combo = 1; p.comboT = params.comboTime;
    }, REACH);
  });
  raid.emit({ t: 'beam', x: p.x, z: p.z, x2: p.x + dx * params.distance, z2: p.z + dz * params.distance, col: [1, 0.35, 0.5], life: 0.25, w: 0.3, k: 3 });
  raid.setCd('s', params.cd);
}

// o.share is the power the cloud was cast with (a copy lands after the cast has reset it). o.m2
// marks a Wither Cloud cast: its ticks take the skill and M2 lines and it ruptures Venom; the small
// cloud a plague death leaves does neither.
// Inside one of the operator's acid pools (enemy pools belong to the enemy).
const inPool = (raid, e) => raid.areas.some((a) => a.kind === 'pool' && a.owner === 'player' && (e.x - a.x) ** 2 + (e.z - a.z) ** 2 <= (a.r + e.r) ** 2);

export function witherCloudArea(raid, x, z, r, life, dps, params, o = {}) {
  const share = o.share ?? 1, ruptured = new Set();
  return raid.addArea({
    kind: 'cloud', ...(o.delivery || delivery(raid)), x, z, r, life, col: [0.6, 0.9, 0.3],
    // Wither: lethal ticks, +20% per Venom stack read at contact.
    onTick: (e) => {
      const stacks = e.st.venom, left = e.st.venomT, rule = raid.skillBuild.rules.cloud;
      let rupture = !!o.m2 && stacks > 0 && !ruptured.has(e.id);
      // Cultivate (tree): over the operator's pool the cloud keeps the infection instead of
      // releasing it; the host ruptures on a later tick, once it has left the pool.
      const keep = rupture && rule === 'cultivate' && inPool(raid, e);
      if (keep) rupture = false;
      raid.playerHit(e, dps * 0.25 * (1 + params.perStack * stacks) * share, 'dot', { source: o.m2 ? 'Wither Cloud' : 'Plague death cloud', m2: o.m2, skill: o.m2, spend: rupture ? 'venom' : null });
      if (keep && !e.dead) { e.st.venomT = Math.max(e.st.venomT, raid.venomTime(raid.skillBuild.slots.m1.params)); return; }
      if (!rupture) return;
      // Rupture, once per host per cloud: the Brand goes, then the Venom still to come bursts at
      // once, 0.7 x stacks x 3 a second x seconds left (13 from a fresh stack, 63 from five).
      ruptured.add(e.id);
      raid.payoff('rupture');
      if (raid.skillBuild.rules.residue) raid.addArea({ kind: 'residue', x: e.x, z: e.z, r: 2, life: 3, col: TOX,
        onTick: (host) => { host.st.slowT = Math.max(host.st.slowT || 0, 0.6); } });
      e.st.venom = 0; e.st.venomT = 0;
      raid.consume(e);
      raid.emit({ t: 'explode', cast: 'rupture', x: e.x, y: raid.aimHeightOf(e), z: e.z, r: 1.8, col: [0.6, 1, 0.3], shake: 0.05 });
      if (!e.dead) raid.playerHit(e, params.ruptureMul * stacks * VENOM_DPS * left * share, 'skill', { source: 'Venom rupture', noProc: true, m2: true });
      // Spreading Rupture (tree): the release seeds one stack on each valid neighbour, which can
      // rupture in turn if this cloud reaches it (each host still ruptures once per cloud).
      if (rule === 'spread') {
        const m1 = raid.skillBuild.slots.m1.params;
        raid.forRadius(e.x, e.z, params.spreadRadius, (n) => { if (n !== e && raid.isTarget(n)) raid.addVenom(n, 1, m1); }, raid.around(e));
      }
    },
  });
}

function toxicSpit(raid, p, _input, params) {
  p.cd.m1 = params.interval;
  const a = p.face + raid.rCombat.range(-params.spread, params.spread), dx = Math.cos(a), dz = Math.sin(a);
  raid.fireBullet(p.x, p.z, dx, dz, {
    barrel: 0.8,
    kind: 'tox', source: 'Toxic Spit', speed: params.speed, range: params.range, dmg: params.damage, r: params.radius, col: TOX, size: 0.55,
    onHit: (e) => {
      if (!raid.isTarget(e)) return;
      if (raid.skillBuild.rules.rinse && e.st.venom > 0) e.st.slowT = Math.max(e.st.slowT || 0, 2);
      else raid.addVenom(e, params.dose, params);
      // Splatter (tree): the nearest other hostile within reach takes a stack too.
      const o = params.splash > 0 && raid.nearestTarget(e.x, e.z, params.splash, (t) => t !== e);
      if (o) raid.addVenom(o, 1, params);
    },
  });
  raid.sfx('spit');
  raid.noise(p.x, p.z, params.noise);
}

function witherCloud(raid, p, input, params) {
  const [ax, az] = clampAim(p, input, params.range);
  const [tx, tz] = landing(raid, p, ax, az);
  const share = raid.powerMul;
  const lob=raid.lob(p.x, p.z, tx, tz, params.flight, TOX, (x, z) => {
    const cloud=witherCloudArea(raid, x, z, params.radius, params.duration, params.dps, params, { share, m2: true });
    const sound=raid.sfx('hiss', x, z);
    raid.onPresentation?.('witherCloud',p,cloud,null,[sound],lob);
  }, undefined, 'ichor');
  raid.onVfxWarning?.('witherCloud',p,lob,{x:tx,z:tz},()=>raid.projectiles.includes(lob)?lob.life:0);
  raid.sfx('thump');
  raid.setCd('m2', params.cd);
}

function acidSlide(raid, p, input, params) {
  const sx = p.x, sz = p.z;
  dodge(raid, input, params, () => {
    // Acid pool along the slide: slows and applies Venom.
    raid.addArea({
      kind: 'pool', x: (sx + p.x) / 2, z: (sz + p.z) / 2, r: params.radius, life: params.poolTime, col: TOX, tick: 0,
      onTick: (e) => { e.st.slowT = params.slowTime; if ((e.poolT = (e.poolT || 0) + 1) % params.ticksPerStack === 0) raid.addVenom(e, 1, params); },
    });
    // Dosing Slide (tree): the landing Venoms every valid body within reach.
    if (params.landRadius > 0) raid.forRadius(p.x, p.z, params.landRadius, (e) => { if (raid.isTarget(e)) raid.addVenom(e, 1, params); });
  });
}

function plagueBurst(raid, p, input, params) {
  const first = raid.nearestTarget(input.aimX, input.aimZ, params.aimRadius, e => dist(input.aimX,input.aimZ,e.x,e.z) <= e.r && raid.seesBody(p.x,p.z,raid.bodyY(p)+CHEST,e));
  if (!first || dist(first.x, first.z, p.x, p.z) > params.range) return false;
  const infected = new Set();
  const infect = (e, from, hops) => {
    if (e.dead) return;
    infected.add(e.id);
    // Each hop moves one of the leader's Venom stacks (Heavy Hops: two), with the time it had left,
    // to the new host; harm that moves is harm the leader no longer holds.
    if (e !== first && first.st.venom > 0 && !first.dead) {
      const left = first.st.venomT, moved = Math.min(params.moveStacks, first.st.venom);
      if ((first.st.venom -= moved) <= 0) first.st.venomT = 0;
      e.st.venomDelivery = delivery(raid); e.st.venom = Math.min(params.venomStacks, e.st.venom + moved); e.st.venomT = Math.max(e.st.venomT, left);
    }
    e.st.plagueT = params.duration; e.st.plagueDps = params.dps;
    e.st.plagueParams = params; e.st.plagueDelivery = delivery(raid);
    raid.emit({ t: 'beam', cast: 'infection', x: from.x, y: raid.aimHeightOf(from), z: from.z, x2: e.x, y2: raid.aimHeightOf(e), z2: e.z, col: [0.7, 1, 0.3], life: 0.3, w: 0.14, k: 5 });
    raid.emit({ t: 'ring', x: e.x, z: e.z, r: 2, col: TOX, k: 3 });
    raid.sfx('hiss', e.x, e.z);
    if (hops <= 0) return;
    raid.after(params.hopTime, () => {
      const next = raid.nearestTarget(e.x, e.z, params.hopRange, (t) => !infected.has(t.id));
      if (next) infect(next, e, hops - 1);
    });
  };
  infect(first, p, params.hops);
  soundAtRelease(raid,'plagueBurst',p,first,'ult');
  raid.setCd('r', params.cd);
  return true;
}

// These have an authoritative release callback or placement inside the behavior.
const boundAtRelease = new Set(['markerGrenade','latchcut','burstRifle','witherCloud','offsetBreak','seamThrust','fuseTack','plagueBurst','patternDouble']);
const behaviors = {
  ...fieldSkills,
  burstRifle, piercingLine, tacticalRoll, barrage,
  threeStrike, latchcut, lunge, shearwake,
  markerGrenade, deploySentry, tacticalHop, switchyardFlight,
  toxicSpit, witherCloud, acidSlide, plagueBurst,
};

export function castSkill(raid, slot, input, inherited = null) {
  const { behavior, params } = raid.skillBuild.slots[slot];
  const p=raid.player, finisher=behavior==='threeStrike' && p.combo===2;
  const firstEvent=raid.events?.length || 0;
  const origin=inherited || skillOrigin(raid,slot,behavior);
  return withDelivery(raid,{origin,copy:!!inherited},() => {
    const result=behaviors[behavior](raid,raid.player,input,params);
    if(result!==false) {
      if (!inherited) {
        raid.lastSkillOrigin = origin;
        if (slot==='s') raid.lastDodgeOrigin=origin;
        raid.runeEvent('cast',{slot, origin, point:{x:p.x,z:p.z,fy:raid.bodyY(p)},angle:p.face});
      }
      if (raid.onPresentation && !boundAtRelease.has(behavior)) {
        let at=p;
        if(behavior==='deploySentry') at=result;
        if(behavior==='switchyardFlight') at=raid.wing || p;
        if(behavior==='datumStake') at=raid.areas.at(-1) || p;
        const events=raid.events.slice(firstEvent);
        const segments=behavior==='piercingLine' ? events.filter(e=>e.t==='beam' && e.cast==='laser') : null;
        raid.onPresentation(finisher?'threeStrike.finisher':behavior,p,at,segments,events);
      }
    }
    return result;
  });
}

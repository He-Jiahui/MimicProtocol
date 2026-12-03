import { ITEMS, UNIONS, value, wireTargets } from './accessory-data.js';
import { ENEMIES } from './data.js';
import { atShelter } from './shelter.js';
import { advanceContact, contactMotion } from './contact-motion.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const pos = (r, e) => ({ x: e.x, z: e.z, fy: e.ay ?? r.bodyY(e) });
const has = (r, k) => r.player.links.includes(k);
const v = (r, k, extra = false) => value(r.player.items, k, extra);
const sight = (r, a, b) => r.sameLevel(a, b) && r.world.hasLos(a.x, a.z, b.x, b.z, r.bodyY(a) + 1, r.aimHeightOf(b));
const active = (r) => !r.over && !r.player.dead && !r.driving;
export const movable = (e) =>
  !e.readerTether && !atShelter(e) && e.kind !== 'titan' && !ENEMIES[e.kind]?.boss && !ENEMIES[e.kind]?.structure;
const bodies = (r, at, rad) =>
  r.enemies
    .filter((e) => r.inReachY(e, r.bodyY(at)) && r.isTarget(e) && distance(e, at) <= rad + e.r && sight(r, at, e))
    .sort((a, b) => distance(a, at) - distance(b, at) || a.id - b.id);
const slow = (e, t) => {
  e.st.slowT = Math.max(e.st.slowT || 0, t);
};
const ring = (r, at, rad, col) => r.emit({ t: 'ring', ...pos(r, at), r: rad, col, life: 0.3, k: 3 });
const gold = [1, 0.72, 0.28],
  ice = [0.45, 0.84, 1];
const hit = (r, e, id, base, at, dot = false) => {
  if (active(r) && r.isTarget(e))
    r.playerHit(e, base, dot ? 'dot' : 'skill', {
      source: (ITEMS[id] || UNIONS[id]).name,
      noProc: true,
      accessory: true,
      fx: at.x,
      fz: at.z,
    });
};
function shift(r, e, at, length) {
  if (!r.isTarget(e) || !movable(e)) return;
  const d = distance(at, e);
  if (!d) return;
  const pull = length > 0, sign = pull ? 1 : -1;
  const motion = contactMotion(sign * (at.x - e.x) / d, sign * (at.z - e.z) / d,
    pull ? Math.min(d, length) : -length, pull);
  // A tug acts along the line of contact, and cannot push a moving body past
  // that contact plane. Taking a step or losing eligibility never banks travel.
  if (pull) motion.focus = { x: at.x, z: at.z };
  (e.contactMotions ??= []).push(motion);
}
export function stepContacts(r, e, dt) {
  if (!r.isTarget(e) || !movable(e)) { delete e.contactMotions; return; }
  for (const m of e.contactMotions) {
    let travel = advanceContact(m, dt);
    if (m.focus) {
      const room = (m.focus.x - e.x) * m.ux + (m.focus.z - e.z) * m.uz;
      if (travel >= room) { travel = Math.max(0, room); m.left = 0; }
    }
    const steps = Math.ceil(travel / 0.25), dx = m.ux * travel, dz = m.uz * travel;
    for (let i = 0; i < steps; i++) {
      if (!sight(r, e, { x: e.x + dx / steps, z: e.z + dz / steps }) ||
          !r.stepEnemy(e, dx / steps, dz / steps)) { m.left = 0; break; }
    }
  }
  if (e.contactMotions.some(m => !m.left)) {
    e.contactMotions = e.contactMotions.filter(m => m.left);
    if (!e.contactMotions.length) delete e.contactMotions;
  }
}
export function combatState() {
  return { seq: 0, epoch: 0, clock: {}, charges: {}, deferred: {}, scans: new Map(), patches: [], fields: [], lastHurt: 0, burnAt: 0 };
}
export function part(r, id, link) {
  const s = r.acc;
  delete s.clock[id];
  delete s.charges[id];
  if (id === 'aftershock_lattice') s.aftershockLifetime = null;
  if (id === 'thermite_thread') s.patches = [];
  if (id === 'slip_ward') s.ward = 0;
  if (id === 'scoring_bit') for (const e of r.enemies) delete e.scoreUntil;
  if (link) {
    delete s.charges[link];
    if (link === 'open_interval') s.dodgeScores=null;
    if (link === 'residual_grid') s.fields = [];
    if (link === 'clear_band') for (const c of s.scans.values()) c.extended = false;
  }
}
export function leaveFootCombat(r) {
  const s = r.acc;
  s.deferred = {};
  s.prime = 0;
  s.last = null;
  s.epoch++;
  delete s.charges.tow_line;
}
export function beginCast(r, slot) {
  if (r.copying || slot === 's' || !active(r)) return null;
  const ticket = { slot, seq: ++r.acc.seq, epoch: r.acc.epoch, spent: false };
  if (slot === 'm1') {
    // A miss spends the opportunity: a later M1 cannot inherit a missed delivery.
    for (const d of Object.values(r.acc.deferred)) d.forCast ??= ticket.seq;
    const bank = r.acc.charges.open_interval;
    if (bank) bank.forCast ??= ticket.seq;
  }
  return ticket;
}
export function success(r, t) {
  if (!t) return;
  const p = r.player,
    s = r.acc,
    c = s.charges;
  if ((p.classId === 'summoner' && t.slot === 'm2') || (p.classId === 'seamwright' && t.slot === 'r'))
    s.deferred[t.slot] = { ticket: t, until: r.time + 5 };
  if (t.slot === 'm2' && has(r, 'second_cycle') && c.second_cycle > r.time) {
    s.ward = r.time + 2;
    delete c.second_cycle;
  }
}
// Select before the original delivery can kill or reveal a body. Resolve only after that delivery.
export function contact(r, t, at, candidates, rank = (e) => distance(at, e)) {
  if (!t || t.spent || t.epoch !== r.acc.epoch || !active(r)) return;
  const e = candidates.filter((e) => r.isTarget(e) && sight(r, at, e)).sort((a, b) => rank(a) - rank(b) || a.id - b.id)[0];
  if (!e) return;
  const anchor = pos(r, e);
  return () => {
    if (t.spent || !active(r) || t.epoch !== r.acc.epoch) return;
    t.spent = true;
    r.acc.prime = r.time + 3;
    r.acc.last = e;
    dispatch(r, t.slot, e, anchor, t.seq);
    if (t.slot === 'm1')
      for (const [slot, d] of Object.entries(r.acc.deferred)) {
        if (d.forCast !== t.seq || d.until < r.time) continue;
        delete r.acc.deferred[slot];
        d.ticket.spent = true;
        dispatch(r, slot, e, anchor);
      }
  };
}
export function areaContact(r, t, at, rad) {
  return t && contact(r, t, at, bodies(r, at, rad));
}
function dispatch(r, slot, e, at, seq) {
  const p = r.player,
    s = r.acc,
    c = s.charges;
  s.starts ??= {};
  s.starts[slot] = (s.starts[slot] || 0) + 1;
  const use = (id, cd) => p.items[id] && r.itemReady(id, cd);
  if (slot === 'm1') {
    const open = c.open_interval?.forCast === seq ? c.open_interval : null;
    if (open) {
      delete c.open_interval;
      if (open.until >= r.time && open.ids.has(e.id)) {
        s.dodgeScores?.delete(e.id);
        ring(r, at, 2.5, gold);
        for (const b of bodies(r, at, 2.5)) hit(r, b, 'open_interval', open.damage, at);
      }
    }
    if (use('split_filament', 0.6)) {
      const redirect = c.cage_current > r.time,
        seen = new Set([e]);
      let from = redirect ? p : at;
      const base = wireTargets(p.items.split_filament);
      const hops = has(r, 'cage_current') ? Math.min(3, base + Number(redirect)) : base;
      for (let i = 0; i < hops; i++) {
        const b = bodies(r, from, 7).find((b) => !seen.has(b));
        if (!b) break;
        seen.add(b);
        r.emit({ t: 'beam', cast: 'chain', x: from.x, z: from.z, x2: b.x, z2: b.z, col: ice, life: 0.16, w: 0.14, k: 5 });
        hit(r, b, 'split_filament', v(r, 'split_filament'), from);
        from = b;
      }
    }
    if (use('return_draw', 2)) {
      const amount = (p.maxHp * v(r, 'return_draw')) / 100,
        overflow = Math.max(0, amount * r.healingFactor() - (p.maxHp - p.hp));
      r.heal(amount, 'Return Draw');
      if (has(r, 'banked_pulse')) c.banked_pulse = Math.min(p.maxHp * 0.08, (c.banked_pulse || 0) + overflow);
    }
    if (use('scoring_bit', 0.5) && r.isTarget(e) && !(open?.until >= r.time && open.ids.has(e.id))) e.scoreUntil = r.time + 4;
    if (c.stall_pin && r.isTarget(e)) {
      delete c.stall_pin;
      const time = v(r, 'stall_pin', true);
      if (ENEMIES[e.kind].boss || e.kind === 'titan') slow(e, time);
      else e.stunT = Math.max(e.stunT || 0, time);
    }
    if (use('thermite_thread', 1.5)) {
      s.patches.push({ ...at, end: r.time + v(r, 'thermite_thread') });
      if (s.patches.length > 3) s.patches.shift();
      ring(r, at, 1.6, gold);
    }
  }
  if (slot === 'm2') {
    if (use('follow_charge', 1)) {
      const wide = c.shatter_veil;
      delete c.shatter_veil;
      const rad = wide ? 4 : 2.5;
      ring(r, at, rad, gold);
      for (const b of bodies(r, at, rad)) {
        hit(r, b, 'follow_charge', v(r, 'follow_charge'), at);
        if (wide && b !== e) shift(r, b, at, -2);
      }
    }
    if (use('drag_hook', 2))
      for (const b of bodies(r, at, 5)
        .filter((b) => b !== e && movable(b))
        .slice(0, v(r, 'drag_hook')))
        shift(r, b, at, 2);
  }
  if (slot === 'r' && p.items.aftershock_lattice) {
    const sites = bodies(r, at, 10)
      .slice(0, v(r, 'aftershock_lattice', true))
      .map((b) => pos(r, b));
    if (e.dead && sites.length < Math.floor(v(r, 'aftershock_lattice', true))) sites.unshift(at);
    const damage = v(r, 'aftershock_lattice'),
      revision = s.charges.residual_grid,
      lifetime = (s.aftershockLifetime ??= {});
    r.after(0.6, () => {
      if (!active(r) || lifetime !== s.aftershockLifetime) return;
      const seen = new Set();
      for (const site of sites) {
        ring(r, site, 1.6, gold);
        for (const b of bodies(r, site, 1.6))
          if (!seen.has(b)) {
            seen.add(b);
            hit(r, b, 'aftershock_lattice', damage, site);
          }
        if (revision && revision === c.residual_grid) s.fields.push({ ...site, end: r.time + 4 });
      }
    });
  }
  if (slot !== 'm1' && has(r, 'clear_band'))
    for (const scan of s.scans.values()) {
      if (scan.end >= r.time && r.sameLevel(at, scan) && distance(scan, at) <= 5 * (1 + v(r, 'reach_collar') / 100)) scan.extended = true;
    }
}
export function cleanDodge(r) {
  const s = r.acc,
    c = s.charges,
    p = r.player;
  if (p.items.slip_ward) {
    if (has(r, 'second_cycle')) c.second_cycle = r.time + 5;
    else s.ward = r.time + 2;
  }
  if (!p.items.echo_step || !r.itemReady('echo_step', 1)) return;
  const bank = has(r, 'open_interval');
  if (bank) {
    const scored = bodies(r, p, 3);
    s.dodgeScores = new Map(scored.map(b => [b.id,r.time+4]));
    c.open_interval = { until: r.time + 4, damage: v(r, 'echo_step'), ids: new Set(scored.map((b) => b.id)) };
  }
  ring(r, p, 2.5, gold);
  for (const b of bodies(r, p, 2.5)) {
    if (!bank) hit(r, b, 'echo_step', v(r, 'echo_step'), p);
    shift(r, b, p, -1.5);
  }
}
const inside = (r, b, patch, rad) => distance(b, patch) <= rad && sight(r, patch, b) && patch.end > r.time;
export const inKiln = (r) => has(r, 'kiln_shell') && r.acc.patches.some((q) => inside(r, r.player, q, 1.6));
export function mitigation(r, direct, src) {
  const s = r.acc,
    c = s.charges;
  let dr = r.player.dr;
  if (s.ward > r.time) dr += v(r, 'slip_ward') / 100;
  if (direct && c.stride_capacitor) {
    delete c.stride_capacitor;
    dr += v(r, 'stride_capacitor', true) / 100;
  }
  if (src && r.isTarget(src) && inKiln(r) && s.patches.some((q) => inside(r, src, q, 2.6+src.r))) dr += 0.1;
  return Math.min(0.75, dr);
}
export function survived(r, broke) {
  const p = r.player,
    c = r.acc.charges;
  if (broke && has(r, 'shatter_veil') && r.itemReady('shatter_veil', 15)) c.shatter_veil = true;
  if (p.items.thorn_mesh && r.itemReady('thorn_mesh', 2)) {
    ring(r, p, 3, gold);
    for (const b of bodies(r, p, 3)) hit(r, b, 'thorn_mesh', v(r, 'thorn_mesh'), p);
    if (has(r, 'cage_current') && r.itemReady('cage_current', 10)) c.cage_current = r.time + 3;
  }
  if (p.items.second_skin && r.itemReady('second_skin', 8)) {
    const grant = p.maxHp * v(r, 'second_skin') / 100;
    if (p.shield < grant * r.healingFactor()) r.grantShield(grant, 4, grant);
  }
  if (c.banked_pulse && p.hp < p.maxHp * 0.35 && r.itemReady('banked_pulse', 45)) {
    r.heal(c.banked_pulse / r.healingFactor(), 'Banked Pulse');
    delete c.banked_pulse;
  }
}
export function dashStart(r, d) {
  if (!d) return;
  d.operatorDodge = true;
  if (has(r, 'tow_line') && r.acc.charges.stride_capacitor) {
    delete r.acc.charges.stride_capacitor;
    r.acc.charges.tow_line = new Set();
  }
}
export function walked(r, from, dash) {
  const p = r.player,
    c = r.acc.charges,
    tow = c.tow_line;
  if (!p.items.stride_capacitor || (dash && !dash.operatorDodge)) return;
  const len = distance(from, p);
  if (!c.stride_capacitor) {
    const n = (r.acc.clock.stride_capacitor || 0) + len;
    c.stride_capacitor = n >= v(r, 'stride_capacitor');
    r.acc.clock.stride_capacitor = c.stride_capacitor ? 0 : n;
  }
  if (dash && tow) {
    for (const e of bodies(r, p, len + 2)) {
      const f = Math.max(0, Math.min(1, ((e.x - from.x) * (p.x - from.x) + (e.z - from.z) * (p.z - from.z)) / (len * len || 1)));
      if (movable(e) && distance(e, { x: from.x + f * (p.x - from.x), z: from.z + f * (p.z - from.z) }) <= 2) tow.add(e);
    }
    if (!p.dash) {
      for (const b of [...tow].filter((b) => sight(r, p, b)).slice(0, 4)) shift(r, b, p, 3);
      delete c.tow_line;
    }
  }
}
export function updateAccessories(r, dt) {
  const p = r.player,
    s = r.acc,
    c = s.charges;
  if (!active(r)) return;
  for (const [slot, d] of Object.entries(s.deferred)) if (d.until < r.time) delete s.deferred[slot];
  if (c.open_interval?.until < r.time) delete c.open_interval;
  for (const [id, q] of s.scans) if (q.end + (q.extended ? 3 : 0) < r.time) s.scans.delete(id);
  const live = Math.max(0, Math.min(dt, (s.prime ?? -Infinity) - (r.time - dt)));
  for (const id of ['meridian_pulse', 'rime_plate', 'stall_pin'])
    if (live && p.items[id] && !c[id]) {
      const timer = v(r, id, id === 'meridian_pulse');
      s.clock[id] = (s.clock[id] || 0) + live;
      if (s.clock[id] + 1e-9 < timer) continue;
      s.clock[id] = Math.max(0, s.clock[id] - timer) % timer;
      if (id === 'stall_pin') {
        c[id] = true;
        continue;
      }
      const at =
        has(r, 'cold_bus') && s.last && r.enemies.includes(s.last) && r.isTarget(s.last) && distance(p, s.last) <= 15 && sight(r, p, s.last)
          ? s.last
          : p;
      const rad = id === 'rime_plate' ? 4.5 : 5;
      ring(r, at, rad, ice);
      for (const b of bodies(r, at, rad)) {
        if (id === 'rime_plate') slow(b, 1.2);
        else hit(r, b, id, v(r, id), at);
      }
    }
  s.fields = s.fields.filter((q) => q.end > r.time);
  for (const q of s.fields) for (const b of bodies(r, q, 1.6)) slow(b, 0.3);
  s.patches = s.patches.filter((q) => q.end > r.time);
  if (s.patches.length && r.time >= s.burnAt) {
    s.burnAt = r.time + 0.25;
    const seen = new Set(),
      rad = inKiln(r) ? 2.6 : 1.6;
    for (const q of s.patches)
      for (const b of bodies(r, q, rad))
        if (!seen.has(b)) {
          seen.add(b);
          hit(r, b, 'thermite_thread', 3, q, true);
        }
  }
  if (p.items.quiet_suture && r.time - s.lastHurt >= 10 && p.hp < p.maxHp * 0.7)
    r.heal(Math.min(p.maxHp * 0.7 - p.hp, ((p.maxHp * v(r, 'quiet_suture')) / 100) * dt), 'Quiet Suture');
}

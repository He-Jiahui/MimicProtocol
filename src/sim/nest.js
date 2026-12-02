import { angleDiff, dist } from '../core/math.js';
import { message } from '../i18n/index.js';

// The old return wires carry three different harmonics. A fitting remembers one;
// a Null Spindle can listen through the casing without taking the fitting out.
const STATIONS = [
  ['Saltglass Exchange', 'Saltglass Tongue', -125, 45],
  ['Loomstep Yard', 'Drawn Copper Eye', 110, 60],
  ['Silt Ledger', 'Ceramic Witness', 5, 185],
];
const HALF = Math.PI / 14, TURN = Math.PI, TAU = 2 * Math.PI;
export const NEST_BRIEF = 'The brood masks its return current. Take three fittings to the works, or Scan at three Null Spindles for a fix.';
export function initNest(raid, { chapter = false } = {}) {
  const w = raid.world, gate = w.pois.find((p) => p.type === 'boss');
  if (!(raid.mode === 'raid' || (chapter && raid.mode === 'chapter')) || !gate) return null;
  const sites = [], reserved = [...w.pois, ...w.containers, ...raid.jobs.list, ...raid.evts.list, ...raid.ops.marks];
  const spots = w.blocks.flatMap((b) => b.ped).filter((q) => w.zoneAt(q.x, q.z) && w.reach[Math.floor(q.z) * w.size + Math.floor(q.x)] && w.floorAt(q.x, q.z) === 0 && w.circleFree(q.x, q.z, 1.5) && !reserved.some((v) => dist(v.x, v.z, q.x, q.z) < 5));
  for (const [name, item, dx, dz] of STATIONS) {
    let best = null, score = Infinity;
    for (const q of spots) {
      const bearing = Math.atan2(gate.z - q.z, gate.x - q.x);
      if (sites.some((s) => dist(s.x, s.z, q.x, q.z) < 45 || Math.abs(Math.sin(bearing - Math.atan2(gate.z - s.z, gate.x - s.x))) < 0.25)) continue;
      const d = dist(q.x, q.z, gate.x + dx, gate.z + dz);
      if (d < score) { score = d; best = q; }
    }
    if (best) sites.push({ id: sites.length, x: best.x, z: best.z, name, item, bearing: null, taken: false, sweep: null });
  }
  const G = w.boss.gate;
  if (G) w.fillRect(G.x - G.w, G.z, G.x + G.w, G.z + 1, 1);
  return { sites, threshold: G ? { x: G.x, z: G.z + 1.5 } : gate, gate, opened: null, fix: null, fittings: new Set() };
}
export function nestTargets(raid) {
  const N = raid.nest;
  return !N || N.opened ? [] : N.sites.filter((s) => !s.taken || s.bearing === null).map((s) => ({ kind: 'spindle', id: s.id, x: s.x, z: s.z, reach: 2, los: false, label: message('{site} · fitting {items}/3 · bearings {rays}/3', { site: message(s.name), items: N.fittings.size, rays: N.sites.filter((v) => v.bearing !== null).length }) }));
}
const nearby = (raid) => raid.nest && !raid.nest.opened && raid.nest.sites.find((s) => (!s.taken || s.bearing === null) && dist(raid.player.x, raid.player.z, s.x, s.z) <= 3 && raid.sameLevel(s, raid.player));
export function nestInteract(raid) {
  const s = nearby(raid);
  if (!s) return null;
  return { key: 'fitting' + s.id, type: 'fitting', site: s, st: s, need: 1.2, ok: !s.taken, dist: dist(s.x, s.z, raid.player.x, raid.player.z), label: s.taken ? 'Fitting removed. Scan here to run the spindle.' : message('Lift {item}, or Scan for a bearing', { item: message(s.item) }) };
}
export function takeFitting(raid, s) {
  if (s !== nearby(raid) || s.taken) return;
  s.taken = true; raid.nest.fittings.add(s.item);
  raid.toast(message('{item} secured · {n}/3 fittings', { item: message(s.item), n: raid.nest.fittings.size }), '#9fe8ff');
  if (raid.nest.fittings.size === 3) raid.relay('Relay: Bring the fittings to the works. Seat them in the Threefold Return.', 'fittings', () => !raid.nest.opened);
}
export function startSweep(raid) {
  const s = nearby(raid);
  if (s && s.bearing === null && !s.sweep) s.sweep = { start: raid.player.face, angle: raid.player.face, travel: 0 };
}
// Intersect forward rays, then check that the crossing lies inside the third cone.
export function spindleFix(sites) {
  if (sites.length !== 3 || sites.some((s) => s.bearing === null)) return null;
  const [a, b, c] = sites, den = Math.sin(b.bearing - a.bearing);
  if (Math.abs(den) < 0.2) return null;
  const cross = (q) => ((b.x - a.x) * Math.sin(q) - (b.z - a.z) * Math.cos(q)) / den;
  const len = cross(b.bearing);
  if (len <= 0 || cross(a.bearing) <= 0) return null;
  const x = a.x + Math.cos(a.bearing) * len, z = a.z + Math.sin(a.bearing) * len;
  return Math.abs(angleDiff(c.bearing, Math.atan2(z - c.z, x - c.x))) <= HALF ? { x, z } : null;
}
export function updateSpindles(raid, dt) {
  const N = raid.nest;
  if (!N || N.opened) return;
  for (const s of N.sites) {
    const sw = s.sweep;
    if (!sw) continue;
    sw.travel += TURN * dt; sw.angle = sw.start + sw.travel;
    const bearing = Math.atan2(N.gate.z - s.z, N.gate.x - s.x);
    const travel = (bearing - sw.start + TAU) % TAU;
    if (sw.travel < Math.max(0, travel - HALF)) continue;
    s.bearing = bearing; s.sweep = null;
    const deg = (Math.round(bearing * 180 / Math.PI) + 450) % 360;
    raid.relay(message('{site}: bearing {deg} degrees. {n}/3 lines received.', { site: message(s.name), deg, n: N.sites.filter((q) => q.bearing !== null).length }));
    N.fix = spindleFix(N.sites);
    if (N.fix) { openNest(raid, 'fix'); raid.banner('RETURN LOCATED', 'The inner entrance answers at the cable works.', '#9fe8ff'); }
  }
}
export function gateOffer(raid) {
  const N = raid.nest;
  if (!N || N.opened) return { ok: true, need: 3, label: 'Awaken: Matron of Hollows' };
  if (N.fittings.size === 3) return { ok: true, need: raid.lair ? 1 : 3, label: 'Seat the fittings: Threefold Return' };
  return { ok: false, need: 3, label: NEST_BRIEF };
}

export function openNest(raid, method) {
  raid.nest.opened = method;
  const G = raid.world.boss.gate;
  if (G) raid.world.fillRect(G.x - G.w, G.z, G.x + G.w, G.z + 1, 0);
}
export const gatePoint = (raid, poi) => raid.nest && !raid.nest.opened && poi.type === 'boss' ? raid.nest.threshold : poi;

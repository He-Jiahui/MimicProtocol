// Minimap and full map, drawn from the generator's surface map so streets, alleys,
// the canal and building footprints are all visible. The zone field is known from
// the start (Command satellite data) and tints the map (doc 17).

import { message, t } from '../i18n/index.js';
import { K } from './pending-keys.js';
import { drawScope } from './scan-display.js';
import { COMM_COLOR } from '../sim/comms.js';
import { MapView } from './map-view.js';
import { defaultHiddenMarkers, markerVisible, siteVisible } from './map-filters.js';
import { drawSites, drawLandmarks } from './map-sites.js';
import { CLASSES, ZONES } from '../sim/data.js';
import { clamp } from '../core/math.js';

const CUE_MS = 1600;   // the Margin Clerk's one radar pulse
const stillMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// Door ticks follow the state lights in the world (scene.js DOOR_COL), and each state also has
// its own shape, so the map never relies on colour alone (G6; hud-layout): a closed door is a
// solid bar, an open one a gap between two stubs, a locked one a bar with a cross, a locked door
// whose key is in hand a bar with a ring, a jammed shutter a bar with a block, and a dead lift
// door a dotted bar.
export const DOOR_MARKS = {
  closed: { col: '#5ad8ff', mark: 'bar', label: K.doorClosed },
  open: { col: '#3f9f62', mark: 'gap', label: K.doorOpen },
  locked: { col: '#ff3d33', mark: 'cross', label: 'Locked door' },
  keyed: { col: '#ffd040', mark: 'ring', label: K.doorKeyed },
  jammed: { col: '#ff8c1a', mark: 'block', label: K.doorJammed },
  dead: { col: '#9a6a64', mark: 'dots', label: K.doorDead },
};
const DOOR_CSS = Object.fromEntries(Object.entries(DOOR_MARKS).map(([k, v]) => [k, v.col]));
export const doorStateOf = (raid, d, st) => (st.state === 'locked' && raid.keys?.has(d.id) ? 'keyed' : st.state);

// One door mark at (a, b) across a doorway running along (ux, uz), half its length long.
// Drawn twice: a dark halo, then the state's colour.
export function drawDoorMark(ctx, a, b, ux, uz, half, state) {
  const mark = DOOR_MARKS[state]?.mark || 'bar', nx = -uz, nz = ux, r = half * 0.6;
  const line = (x0, z0, x1, z1) => { ctx.moveTo(a + x0, b + z0); ctx.lineTo(a + x1, b + z1); };
  for (const [w, col] of [[4, '#000'], [2, DOOR_CSS[state] || DOOR_CSS.closed]]) {
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = w; ctx.beginPath();
    if (mark === 'gap') { line(-ux * half, -uz * half, -ux * half * 0.35, -uz * half * 0.35); line(ux * half * 0.35, uz * half * 0.35, ux * half, uz * half); }
    else if (mark === 'dots') ctx.setLineDash([Math.max(1, half * 0.3), Math.max(1.5, half * 0.35)]);
    if (mark !== 'gap') line(-ux * half, -uz * half, ux * half, uz * half);
    if (mark === 'cross') { line((-ux - nx) * r, (-uz - nz) * r, (ux + nx) * r, (uz + nz) * r); line((-ux + nx) * r, (-uz + nz) * r, (ux - nx) * r, (uz - nz) * r); }
    ctx.stroke(); ctx.setLineDash([]);
    if (mark === 'ring') { ctx.beginPath(); ctx.arc(a, b, r * 0.85, 0, 6.283); ctx.stroke(); }
    if (mark === 'block') { const s = half * 0.9 + (w > 2 ? 2 : 0); ctx.fillRect(a - s / 2, b - s / 2, s, s); }
  }
}
// The map legend's door entries: one per state, drawn with the same shape as on the map.
export function doorLegendHTML() {
  const svg = (mark, col) => {
    const halo = (el) => el.replace('/>', ' stroke="#000" stroke-width="4"/>') + el.replace('/>', ` stroke="${col}" stroke-width="2"/>`);
    const bar = '<line x1="2" y1="7" x2="16" y2="7"/>';
    const body = {
      bar: halo(bar),
      gap: halo('<line x1="2" y1="7" x2="6" y2="7"/>') + halo('<line x1="12" y1="7" x2="16" y2="7"/>'),
      cross: halo(bar) + halo('<line x1="5" y1="3" x2="13" y2="11"/>') + halo('<line x1="5" y1="11" x2="13" y2="3"/>'),
      ring: halo(bar) + `<circle cx="9" cy="7" r="3.2" fill="none" stroke="#000" stroke-width="4"/><circle cx="9" cy="7" r="3.2" fill="none" stroke="${col}" stroke-width="2"/>`,
      block: halo(bar) + `<rect x="6" y="4" width="6" height="6" fill="#000"/><rect x="7" y="5" width="4" height="4" fill="${col}"/>`,
      dots: `<line x1="2" y1="7" x2="16" y2="7" stroke="#000" stroke-width="4"/><line x1="2" y1="7" x2="16" y2="7" stroke="${col}" stroke-width="2" stroke-dasharray="2 2.5"/>`,
    }[mark];
    return `<svg class="doorMark" viewBox="0 0 18 14" width="18" height="14" aria-hidden="true">${body}</svg>`;
  };
  return Object.values(DOOR_MARKS).map(({ mark, col, label }) => `<span data-door="${mark}">${svg(mark, col)}${t(label)}</span>`).join('');
}

function hex(css) { const n = parseInt(css.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

export class Minimap {
  constructor(world) {
    this.world = world;
    this.hiddenMarkers = defaultHiddenMarkers();
    this.view = new MapView(world.size);
    this.fullSites = []; this.miniSites = [];
    const RES = world.size <= 800 ? 1 : 4;
    this.res = RES;
    const S = world.size, N = Math.ceil(S / RES), c = this.img = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d'), im = g.createImageData(N, N), d = im.data;
    const zc = ZONES.map((z) => hex(z.css));
    this.layers = (world.stacks || []).map((st) => st.layer);
    // Paint map pixels [x0, x1) x [y0, y1) from the district's cells as they stand now.
    this.paint = (x0, y0, x1, y1) => {
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        // Majority of the 4 x 4 m cell: building, road, alley, water or open ground.
        let wall = 0, road = 0, alley = 0, water = 0;
        for (let j = 0; j < RES; j += RES > 1 ? 2 : 1) for (let i = 0; i < RES; i += RES > 1 ? 2 : 1) {
          const k = Math.min(S - 1, y * RES + j) * S + Math.min(S - 1, x * RES + i), s = world.surface[k];
          if (world.grid[k] === 1) wall++; else if (s === 6) water++; else if (s === 1 || (s >= 7 && s <= 10)) road++; else if (s === 3 || s === 2 || s === 4) alley++;
        }
        const z = zc[world.zoneAt(x * RES, y * RES)];
        let r, gg, b;
        const need = RES > 1 ? 2 : 1;
        if (world.annex) { const f = wall >= need ? 0.12 : 0.3; r = 60 * f * 3; gg = 90 * f * 3; b = 120 * f * 3; }
        else if (wall >= need) { r = 12 + z[0] * 0.07; gg = 24 + z[1] * 0.09; b = 30 + z[2] * 0.09; }
        else if (water >= need) { r = 10; gg = 34; b = 52; }
        else if (road >= need) { r = 44 + z[0] * 0.08; gg = 69 + z[1] * 0.10; b = 77 + z[2] * 0.10; }
        else if (alley >= 1) { r = 50 + z[0] * 0.1; gg = 48 + z[1] * 0.1; b = 46 + z[2] * 0.1; }
        else { r = 34 + z[0] * 0.1; gg = 33 + z[1] * 0.1; b = 32 + z[2] * 0.1; }
        // Levels (doc 64 Package 8): raised ground reads lighter, sunken ground darker and cooler.
        if (world.hasHeight && wall < need) {
          const lv = world.floorAt(x * RES + RES / 2, y * RES + RES / 2);
          if (lv) { const k = clamp(1 + lv * 0.08, 0.5, 1.9); r *= k; gg *= k; b *= k * (lv < 0 ? 1.25 : 1); }
        }
        const o = (y * N + x) * 4;
        d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = 255;
      }
    }
    // Only the repainted pixels go back, so the zone borders drawn over the rest stay.
    g.putImageData(im, 0, 0, x0, y0, x1 - x0, y1 - y0);
    };
    this.paint(0, 0, N, N);
    // Stairs and ramps (a tread mark across the way up) and drop cells (an amber point toward
    // the fall), gathered once in 3 m bins so the map stays light.
    this.stairs = []; this.drops = [];
    if (world.hasHeight && world.hmark) {
      const bins = new Map(), M = world.hmark, F = world.floor;
      for (let i = 0; i < S * S; i++) {
        const xi = i % S, zi = (i / S) | 0;
        if (world.drop[i]) {
          // Point at the lowest neighbour: that is where the drop lands.
          let best = null, bf = F[i] - 2;
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (zi + dz) * S + xi + dx; if (j >= 0 && j < S * S && F[j] < bf) { bf = F[j]; best = [dx, dz]; } }
          if (best) this.drops.push({ x: xi + 0.5, z: zi + 0.5, dx: best[0], dz: best[1] });
        }
        if (M[i] !== 1 && M[i] !== 2) continue;
        const key = ((zi / 3) | 0) * 1000 + ((xi / 3) | 0);
        let s = bins.get(key);
        if (!s) bins.set(key, s = { x: 0, z: 0, n: 0, gx: 0, gz: 0 });
        s.x += xi + 0.5; s.z += zi + 0.5; s.n++;
        s.gx += world.fl(xi + 1, zi) - world.fl(xi - 1, zi); s.gz += world.fl(xi, zi + 1) - world.fl(xi, zi - 1);
      }
      for (const s of bins.values()) { const l = Math.hypot(s.gx, s.gz) || 1; this.stairs.push({ x: s.x / s.n, z: s.z / s.n, dx: s.gx / l, dz: s.gz / l }); }
    }
    // Zone borders on the 100 m block lattice.
    if (!world.annex) {
      const n = world.n, px = 100 / RES;
      g.lineWidth = 1.5;
      for (let bz = 0; bz < n; bz++) for (let bx = 0; bx < n; bx++) {
        const z = world.zone[bz * n + bx];
        const edge = (z2, x0, y0, x1, y1) => { if (z2 === z) return; g.strokeStyle = ZONES[Math.max(z, z2)].css; g.globalAlpha = 0.8; g.beginPath(); g.moveTo(x0 * px, y0 * px); g.lineTo(x1 * px, y1 * px); g.stroke(); };
        if (bx < n - 1) edge(world.zone[bz * n + bx + 1], bx + 1, bz, bx + 1, bz + 1);
        if (bz < n - 1) edge(world.zone[(bz + 1) * n + bx], bx, bz + 1, bx + 1, bz + 1);
      }
      g.globalAlpha = 1;
    }
  }

  // A mall tower shows the storey it has loaded (sim/towers.js): repaint its footprint when
  // the operator's climb changes it, so the plan on the map is the floor they stand on.
  syncStoreys() {
    const w = this.world, stacks = w.stacks || [];
    for (let i = 0; i < stacks.length; i++) {
      if (stacks[i].layer === this.layers[i]) continue;
      this.layers[i] = stacks[i].layer;
      const [x0, z0, x1, z1] = w.towers[i].foot, R = this.res;
      this.paint(Math.floor(x0 / R), Math.floor(z0 / R), Math.ceil(x1 / R), Math.ceil(z1 / R));
    }
  }

  // scale: canvas pixels per metre; (ox, oz): world point at the canvas origin.
  marks(ctx, raid, scale, ox, oz, size, full) {
    const w = this.world, p = raid.player;
    const X = (x) => (x - ox) * scale, Z = (z) => (z - oz) * scale;
    const dot = (x, z, r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(x), Z(z), r, 0, 6.283); ctx.fill(); };
    // Stairs: three short treads across the way up; drops: an amber wedge toward the fall.
    const inView = (x, z) => (Math.abs(X(x) - size / 2) <= size / 2 && Math.abs(Z(z) - size / 2) <= size / 2);
    const tread = Math.max(1.6, scale * 1.3);
    ctx.strokeStyle = '#d8f0ff'; ctx.lineWidth = 1;
    const terrain = markerVisible('terrain', this.hiddenMarkers);
    if (terrain) for (const st of this.stairs) {
      if (!inView(st.x, st.z)) continue;
      const a = X(st.x), b = Z(st.z), px = -st.dz * tread, pz = st.dx * tread;
      ctx.beginPath();
      for (const k of [-1, 0, 1]) { const ox = st.dx * k * tread * 0.8, oz = st.dz * k * tread * 0.8; ctx.moveTo(a + ox - px, b + oz - pz); ctx.lineTo(a + ox + px, b + oz + pz); }
      ctx.stroke();
    }
    // A window broken in this raid is a drop too (doc 32): its sill points out of the wall.
    const broken = terrain && raid.windows ? (w.windows || []).filter((win, i) => raid.windows[i] && raid.windows[i].broken).map((win) => ({ x: win.x, z: win.z, dx: win.nx, dz: win.nz })) : [];
    if (terrain) for (const dr of broken.length ? this.drops.concat(broken) : this.drops) {
      if (!inView(dr.x, dr.z)) continue;
      const a = X(dr.x), b = Z(dr.z), r = Math.max(2.2, scale * 1.4);
      ctx.fillStyle = '#ffa030'; ctx.beginPath();
      ctx.moveTo(a + dr.dx * r * 1.4, b + dr.dz * r * 1.4); ctx.lineTo(a - dr.dz * r, b + dr.dx * r); ctx.lineTo(a + dr.dz * r, b - dr.dx * r); ctx.fill();
    }
    // Doors the operator has seen: a mark across the doorway in the colour and shape of its
    // state, large enough for the shape to read on either map.
    if (raid.doors && markerVisible('door', this.hiddenMarkers)) {
      const half = Math.max((full ? 5 : 4) * Math.max(1, size / (ctx.canvas?.clientWidth || size)), scale * 1.2);
      for (const d of w.doors) {
        const st = raid.doors[d.id];
        if (!st.seen) continue;
        if (!inView(d.x, d.z)) continue;
        drawDoorMark(ctx, X(d.x), Z(d.z), d.horiz ? 1 : 0, d.horiz ? 0 : 1, half, doorStateOf(raid, d, st));
      }
    }
    // Landmarks remain part of the base map; actionable pins are drawn above the route.
    // Named places, ways underground, lifts and tower storey counts (sim/landmarks.js).
    const pixelScale = size / (ctx.canvas?.clientWidth || size);
    const s = Math.max(full ? 7 : 6, pixelScale * (full ? 5.5 : 4.5));
    const base = drawLandmarks(ctx, raid, X, Z, size, full, pixelScale, this.hiddenMarkers, s);
    if (!full) {
      if (markerVisible('contacts', this.hiddenMarkers)) for (const e of raid.enemies) {
        if (e.dead) continue;
        const hostile = e.state === 'hunt' || e.state === 'revealing' || e.state === 'boss';
        // A Shrike on the wing or on its roost is a ring: over the street, not in it.
        if (hostile && e.flier && e.mode !== 'grounded') { ctx.strokeStyle = e.elite ? '#ffd76a' : '#d77bff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(X(e.x), Z(e.z), e.elite ? 3.6 : 2.6, 0, 6.283); ctx.stroke(); }
        else if (hostile) dot(e.x, e.z, e.elite || e.kind === 'titan' ? 3.6 : e.kind === 'mite' ? 1.5 : 2.2, e.elite || e.kind === 'titan' ? '#ffd76a' : '#ff4d5a');
        else if (e.outlineT > 0 && e.isMimic) dot(e.x, e.z, 2.4, '#ff2e9a');
        else if (e.humanT > 0) dot(e.x, e.z, 1.8, '#9fb2c2');
      }
      if (markerVisible('pickups', this.hiddenMarkers)) for (const k of raid.pickups) if (k.kind !== 'xp') dot(k.x, k.z, 2, '#fff');
    }
    const sites = drawSites(ctx, raid, X, Z, size, full, pixelScale, s, base, this.hiddenMarkers,
      () => this.drawRoutes(ctx, raid, X, Z, full), full && this.focusLinks && raid.route?.target?.key);
    // Everything a pointer can land on, for the hover label and the click.
    this[full ? 'fullSites' : 'miniSites'] = sites.concat(base);
    ctx.save();
    ctx.translate(X(p.x), Z(p.z));
    ctx.rotate(p.face + Math.PI / 2);
    ctx.fillStyle = CLASSES[p.classId].css; ctx.strokeStyle = '#061015'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, s * 0.8); ctx.lineTo(0, s * 0.35); ctx.lineTo(-s * 0.7, s * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  drawRoutes(ctx, raid, X, Z, full) {
    // White dots beside the walking line. Each pin gets a different slot when their
    // streets coincide. Tuning guesses: lateral separation and dotted-line spacing in pixels.
    const pins = [...(raid.route?.pinGuides?.values() || [])].filter(g =>
      g.target.key !== raid.route.target?.key && g.result?.path.length > 1 && !g.result.arrived);
    if (markerVisible('pin', this.hiddenMarkers)) pins.forEach(({ result }, index) => {
      ctx.save(); ctx.strokeStyle = '#e2ebef'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.setLineDash([2, 4 * pins.length + 1]); ctx.lineDashOffset = index * 4;
      ctx.beginPath();
      result.path.forEach((p, i, path) => {
        const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
        const dx = b.x - a.x, dz = b.z - a.z, k = 4 / (Math.hypot(dx, dz) || 1);
        const x = X(p.x) - dz * k, y = Z(p.z) + dx * k;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.stroke(); ctx.restore();
    });
    // The followed route, whole: teal on the way, amber with a cross where it stops at a blocker.
    const drawWalk = (rr, target) => {
      if (!rr || rr.path.length < 2) return;
      if (target && !siteVisible(target, this.hiddenMarkers, raid)) return;
      ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      const col = rr.ok ? '#4ff2d8' : '#ffa040', end = rr.path[rr.path.length - 1];
      for (const [lw, c] of [[full ? 5 : 4, 'rgba(0,0,0,0.7)'], [full ? 2.5 : 2, col]]) {
        ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath();
        rr.path.forEach((q, k) => (k ? ctx.lineTo(X(q.x), Z(q.z)) : ctx.moveTo(X(q.x), Z(q.z))));
        if (rr.blocked) { const a = X(end.x), b = Z(end.z), s = full ? 5 : 4; ctx.moveTo(a - s, b - s); ctx.lineTo(a + s, b + s); ctx.moveTo(a + s, b - s); ctx.lineTo(a - s, b + s); }
        ctx.stroke();
      }
      ctx.restore();
    };
    for (const guide of raid.route?.orders?.values() || []) drawWalk(guide.result, guide.target);
    drawWalk(raid.route?.result, raid.route?.target);
    // Dashes leave both colors visible where the Command walk shares the followed route.
    const comm = raid.comms?.guide?.result;
    if (markerVisible('comm', this.hiddenMarkers) && comm?.ok && !comm.parked && !comm.arrived) {
      ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = COMM_COLOR; ctx.lineWidth = 3;
      ctx.beginPath();
      comm.path.forEach((q, i) => i ? ctx.lineTo(X(q.x), Z(q.z)) : ctx.moveTo(X(q.x), Z(q.z)));
      ctx.stroke(); ctx.restore();
    }
  }

  draw(ctx, size, raid, radius = 110, signalFx = false) {
    const p = raid.player, scale = size / (radius * 2), ox = p.x - radius, oz = p.z - radius;
    ctx.fillStyle = '#05070a';
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.img, ox / this.res, oz / this.res, radius * 2 / this.res, radius * 2 / this.res, 0, 0, size, size);
    if (signalFx) drawScope(ctx, size, raid, scale);
    this.marks(ctx, raid, scale, ox, oz, size, false);
    this.drawCue(ctx, size, raid, radius, scale, ox, oz);
  }
  // One radar cue when a Margin Clerk goes on air: in range, a pulse on its triangle; out of
  // range, one flash of the rim on its bearing toward the site. Nothing stays behind.
  drawCue(ctx, size, raid, radius, scale, ox, oz) {
    const c = this.cue;
    if (!c) return;
    const e = raid.evts && raid.evts.list[c.id], k = (performance.now() - c.at) / CUE_MS;
    if (k >= 1 || !e || e.state !== 'open') { this.cue = null; return; }
    if (!markerVisible('event', this.hiddenMarkers)) return;
    const p = raid.player, still = stillMotion(), col = '#e9c46a';
    const inside = Math.hypot(c.x - p.x, c.z - p.z) <= radius;
    ctx.save();
    ctx.strokeStyle = col; ctx.globalAlpha = still ? 0.9 : 1 - k;
    if (inside) {
      ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc((c.x - ox) * scale, (c.z - oz) * scale, still ? 14 : 8 + k * 26, 0, 6.283); ctx.stroke();
    } else {
      const ang = Math.atan2(c.z - p.z, c.x - p.x), R = size / 2 - 3;
      ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(size / 2, size / 2, R, ang - 0.32, ang + 0.32); ctx.stroke();
      this.miniSites.push({ key: `bearing:${c.id}`, base: true, px: size / 2 + Math.cos(ang) * R,
        py: size / 2 + Math.sin(ang) * R, radius: 9, label: message('{name}, {ref}', { name: message(e.name), ref: c.ref }) });
    }
    ctx.restore();
  }

  drawFull(ctx, size, raid) {
    const { x, z, span } = this.view, scale = size / span;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.img, x / this.res, z / this.res, span / this.res, span / this.res, 0, 0, size, size);
    // Survey corners provide scale; the block reference is in the ground hover readout.
    ctx.fillStyle = '#91bbc2';
    for (let j = Math.ceil(z / 100); j * 100 < z + span; j++) for (let i = Math.ceil(x / 100); i * 100 < x + span; i++) {
      const left = (i * 100 - x) * scale, top = (j * 100 - z) * scale;
      ctx.fillRect(left, top, 5, 1); ctx.fillRect(left, top, 1, 5);
    }
    this.marks(ctx, raid, scale, x, z, size, true);
  }
}

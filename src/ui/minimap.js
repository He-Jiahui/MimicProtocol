// Minimap and full map, drawn from the generator's surface map so streets, alleys,
// the canal and building footprints are all visible. The zone field is known from
// the start (Command satellite data) and tints the map (doc 17).

import { drawScope } from './scan-display.js';
import { COMM_COLOR } from '../sim/comms.js';
import { markerVisible } from './map-filters.js';
import { drawSites, drawLandmarks } from './map-sites.js';
import { CLASSES, ZONES } from '../sim/data.js';
import { clamp } from '../core/math.js';

let RES = 4; // metres per map pixel (1 on a small map)
const CUE_MS = 1600;   // the Margin Clerk's one radar pulse
const stillMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// Door ticks follow the state lights in the world (scene.js DOOR_COL).
const DOOR_CSS = { closed: '#5ad8ff', open: '#3f9f62', locked: '#ff3d33', keyed: '#ffd040', jammed: '#ff8c1a', dead: '#9a6a64' };

function hex(css) { const n = parseInt(css.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

export class Minimap {
  constructor(world) {
    this.world = world;
    this.hiddenMarkers = new Set();
    this.fullSites = []; this.miniSites = []; this.hover = {};
    RES = world.size <= 800 ? 1 : 4;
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
    const inView = (x, z) => full || (Math.abs(X(x) - size / 2) <= size / 2 && Math.abs(Z(z) - size / 2) <= size / 2);
    const tread = Math.max(1.6, scale * 1.3);
    ctx.strokeStyle = '#d8f0ff'; ctx.lineWidth = 1;
    for (const st of this.stairs) {
      if (!inView(st.x, st.z)) continue;
      const a = X(st.x), b = Z(st.z), px = -st.dz * tread, pz = st.dx * tread;
      ctx.beginPath();
      for (const k of [-1, 0, 1]) { const ox = st.dx * k * tread * 0.8, oz = st.dz * k * tread * 0.8; ctx.moveTo(a + ox - px, b + oz - pz); ctx.lineTo(a + ox + px, b + oz + pz); }
      ctx.stroke();
    }
    // A window broken in this raid is a drop too (doc 32): its sill points out of the wall.
    const broken = raid.windows ? (w.windows || []).filter((win, i) => raid.windows[i] && raid.windows[i].broken).map((win) => ({ x: win.x, z: win.z, dx: win.nx, dz: win.nz })) : [];
    for (const dr of broken.length ? this.drops.concat(broken) : this.drops) {
      if (!inView(dr.x, dr.z)) continue;
      const a = X(dr.x), b = Z(dr.z), r = Math.max(2.2, scale * 1.4);
      ctx.fillStyle = '#ffa030'; ctx.beginPath();
      ctx.moveTo(a + dr.dx * r * 1.4, b + dr.dz * r * 1.4); ctx.lineTo(a - dr.dz * r, b + dr.dx * r); ctx.lineTo(a + dr.dz * r, b - dr.dx * r); ctx.fill();
    }
    // Doors the operator has seen: a tick across the doorway in the colour of its state.
    if (raid.doors) {
      const half = Math.max(1.6, scale * 1.2);
      for (const d of w.doors) {
        const st = raid.doors[d.id];
        if (!st.seen || (st.state === 'locked' && !markerVisible('door', this.hiddenMarkers))) continue;
        const a = X(d.x), b = Z(d.z);
        if (!full && (Math.abs(a - size / 2) > size / 2 || Math.abs(b - size / 2) > size / 2)) continue;
        const ex = d.horiz ? half : 0, ez = d.horiz ? 0 : half;
        for (const [lw, col] of [[4, '#000'], [2, DOOR_CSS[st.state === 'locked' && raid.keys.has(d.id) ? 'keyed' : st.state]]]) {
          ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(a - ex, b - ez); ctx.lineTo(a + ex, b + ez); ctx.stroke();
        }
      }
    }
    // Landmarks remain part of the base map; actionable pins are drawn above the route.
    // Named places, ways underground, lifts and tower storey counts (sim/landmarks.js).
    const pixelScale = size / (ctx.canvas?.clientWidth || size);
    const base = drawLandmarks(ctx, raid, X, Z, size, full, pixelScale, this.hiddenMarkers);
    if (markerVisible('boss', this.hiddenMarkers) && raid.boss?.active && w.boss && inView(w.boss.x, w.boss.z)) dot(w.boss.x, w.boss.z, 7, '#ff2e9a');
    if (!full) {
      for (const e of raid.enemies) {
        if (e.dead) continue;
        const hostile = e.state === 'hunt' || e.state === 'revealing' || e.state === 'boss';
        // A Shrike on the wing or on its roost is a ring: over the street, not in it.
        if (hostile && e.flier && e.mode !== 'grounded') { ctx.strokeStyle = e.elite ? '#ffd76a' : '#d77bff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(X(e.x), Z(e.z), e.elite ? 3.6 : 2.6, 0, 6.283); ctx.stroke(); }
        else if (hostile) dot(e.x, e.z, e.elite || e.kind === 'titan' ? 3.6 : e.kind === 'mite' ? 1.5 : 2.2, e.elite || e.kind === 'titan' ? '#ffd76a' : '#ff4d5a');
        else if (e.outlineT > 0 && e.isMimic) dot(e.x, e.z, 2.4, '#ff2e9a');
        else if (e.humanT > 0) dot(e.x, e.z, 1.8, '#9fb2c2');
      }
      for (const k of raid.pickups) if (k.kind !== 'xp') dot(k.x, k.z, 2, '#fff');
    }
    const s = Math.max(full ? 7 : 6, pixelScale * (full ? 5.5 : 4.5));
    const sites = drawSites(ctx, raid, X, Z, size, full, pixelScale, s, base.filter((m) => m.kind === 'tower'), this.hiddenMarkers,
      () => this.drawRoutes(ctx, raid, X, Z, full));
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
    const drawWalk = (rr, kind) => {
      if (!rr || rr.path.length < 2) return;
      if (kind && !markerVisible(kind, this.hiddenMarkers)) return;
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
    for (const guide of raid.route?.orders?.values() || []) drawWalk(guide.result, guide.target?.kind);
    drawWalk(raid.route?.result, raid.route?.target?.kind);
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
    ctx.drawImage(this.img, ox / RES, oz / RES, radius * 2 / RES, radius * 2 / RES, 0, 0, size, size);
    if (signalFx) drawScope(ctx, size, raid, scale);
    this.marks(ctx, raid, scale, ox, oz, size, false);
    this.drawCue(ctx, size, raid, radius, scale, ox, oz);
  }
  // One radar cue when a Margin Clerk goes on air: in range, a pulse on its triangle; out of
  // range, one flash of the rim on its bearing with the block reference. Nothing stays behind.
  drawCue(ctx, size, raid, radius, scale, ox, oz) {
    const c = this.cue;
    if (!c) return;
    const e = raid.evts && raid.evts.list[c.id], k = (performance.now() - c.at) / CUE_MS;
    if (k >= 1 || !e || e.state !== 'open') { this.cue = null; return; }
    const p = raid.player, still = stillMotion(), col = '#e9c46a';
    const inside = Math.abs(c.x - p.x) <= radius && Math.abs(c.z - p.z) <= radius;
    ctx.save();
    ctx.strokeStyle = col; ctx.globalAlpha = still ? 0.9 : 1 - k;
    if (inside) {
      ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc((c.x - ox) * scale, (c.z - oz) * scale, still ? 14 : 8 + k * 26, 0, 6.283); ctx.stroke();
    } else {
      const ang = Math.atan2(c.z - p.z, c.x - p.x), R = size / 2 - 3;
      ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(size / 2, size / 2, R, ang - 0.32, ang + 0.32); ctx.stroke();
      ctx.globalAlpha = 1; ctx.font = '700 11px ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tx = size / 2 + Math.cos(ang) * (R - 16), tz = size / 2 + Math.sin(ang) * (R - 16);
      ctx.fillStyle = '#05070acc'; ctx.fillRect(tx - 14, tz - 8, 28, 16); ctx.fillStyle = col; ctx.fillText(c.ref, tx, tz);
    }
    ctx.restore();
  }

  drawFull(ctx, size, raid) {
    const scale = size / this.world.size;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.img, 0, 0, size, size);
    // Survey coordinates are static world references; danger colours and POIs stay live.
    ctx.save(); ctx.font = '10px ui-monospace, monospace'; ctx.fillStyle = '#b1d0d6';
    const spacing = 100 * scale;
    for (let z = 0; z < this.world.n; z++) for (let x = 0; x < this.world.n; x++) {
      const left = x * spacing, top = z * spacing;
      ctx.fillStyle = '#91bbc2'; ctx.fillRect(left, top, 5, 1); ctx.fillRect(left, top, 1, 5);
      ctx.fillStyle = '#071116bd'; ctx.fillRect(left + 4, top + 4, 19, 13);
      ctx.fillStyle = '#b1d0d6'; ctx.fillText(`${String.fromCharCode(65 + x)}${z + 1}`, left + 7, top + 14);
    }
    ctx.restore();
    this.marks(ctx, raid, scale, 0, 0, size, true);
  }
}

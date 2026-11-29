import { commTarget, routeTargets, setRoute, placePin } from '../sim/route.js';
import { landmarkTargets } from '../sim/landmarks.js';
import { markerVisible } from './map-filters.js';
import { markerStyle, drawSymbol } from './map-symbols.js';
import { siteTimers } from './site-timers.js';
import { visibleLinks, linkColors } from './map-links.js';
export { visibleLinks } from './map-links.js';
import { t } from '../i18n/index.js';

// Followed routes and the current Command broadcast are known. No link lookup may manufacture
// its missing endpoint. A recovered key can still identify its door until unlocked.
export function knownSites(raid) {
  const sites = routeTargets(raid), comm = commTarget(raid);
  if (comm) sites.push(comm);
  if (comm && raid.comms.active.step > 0) {
    const pickup = raid.comms.active.steps[0]; // disclosed during the previous step
    sites.push({ ...pickup, kind: 'packet', key: `packet:${pickup.id}`, label: 'Packet recovered', linkTo: comm.key });
  }
  // A fully worked spindle no longer offers an interaction, but its recovered fitting
  // still belongs at the gate. Keep its disclosed origin until the gate opens.
  if (raid.nest && !raid.nest.opened) for (const station of raid.nest.sites) {
    if (station.taken && !station.carriedIn && station.bearing !== null) sites.push({ key: `fitting:${station.id}`, kind: 'fitting', id: station.id,
      x: station.x, z: station.z, label: station.item, linkTo: `boss:${raid.nest.gate.id}` });
  }
  for (const o of sites.slice()) {
    if (o.kind !== 'door' || !raid.keys.has(o.id) || raid.keySource.get(o.id) === 'bought') continue;
    const c = raid.world.containers[raid.world.doors[o.id].key];
    if (c && raid.cont[c.id].opened) sites.push({ key: `foundkey:${o.id}`, kind: 'foundkey', id: o.id, x: c.x, z: c.z, label: 'Key recovered', linkTo: o.key });
  }
  // The surveyed base map: named places, ways underground, lifts and tower storey counts.
  // Every marker either map draws is in this list, so each has a label to show on hover.
  sites.push(...landmarkTargets(raid));
  return sites;
}
// Shift a crowded symbol just far enough to clear the player and nearby pins. A fine
// stem preserves its real location. Use the rendered centers for both hits and links.
function place(m, placed, size, full) {
  const fits = (x, y) => placed.every((p) => Math.hypot(x - p.px, y - p.py) >= m.radius + p.radius + 1);
  if (fits(m.px, m.py)) return;
  for (let step = 1; step <= 4; step++) for (let i = 0; i < 12; i++) {
    const angle = (i / 6 - 0.5) * Math.PI, d = step * (m.radius + 3);
    const x = m.x0 + Math.cos(angle) * d, y = m.y0 + Math.sin(angle) * d;
    if (x < m.radius || y < m.radius || x > size - m.radius || y > size - m.radius) continue;
    if (!full && Math.hypot(x - size / 2, y - size / 2) > size / 2 - m.radius) continue;
    if (fits(x, y)) { m.px = x; m.py = y; return; }
  }
}
const segment = (ctx, x, y, a, b) => { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(a, b); ctx.stroke(); };
const siteUnit = (full, scale) => (full ? Math.max(1, scale * 0.87) : Math.max(0.8, scale * 0.62));
// The base-map markers, drawn where they stand under the route line and the actionable pins.
// A named place keeps its name beside it on the full map; a tower's storey count is written
// under its mark on both maps, and follows the climb while the operator is inside.
export function drawLandmarks(ctx, raid, X, Z, size, full, scale, hidden) {
  const unit = siteUnit(full, scale), out = [];
  ctx.save();
  for (const site of landmarkTargets(raid)) {
    if (!markerVisible(site.kind, hidden)) continue;
    const px = X(site.mx ?? site.x), py = Z(site.mz ?? site.z), tower = site.kind === 'tower', k = tower ? 0.8 : site.kind === 'lift' ? 0.72 : 0.95;
    const m = { ...site, ...markerStyle(raid, site), unit: unit * k, radius: unit * (tower ? 9 : site.kind === 'lift' ? 5 : 6.5), px, py, x0: px, y0: py };
    if (!full && Math.hypot(px - size / 2, py - size / 2) > size / 2 + m.radius) continue;
    if (tower) m.py = py - 4 * unit;
    drawSymbol(ctx, m);
    m.py = py;
    if (tower) {
      const text = t(site.count);
      ctx.font = `700 ${Math.round(10 * unit)}px ui-monospace, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(text).width + 6 * unit, ty = py + 7 * unit;
      ctx.fillStyle = '#071116d9'; ctx.fillRect(px - tw / 2, ty - 6 * unit, tw, 12 * unit);
      ctx.fillStyle = m.color; ctx.fillText(text, px, ty + 0.5);
    }
    out.push(m);
  }
  if (full) nameLandmarks(ctx, out, size);
  ctx.restore();
  return out;
}
// Names on the full map: each place once, beside its mark on the first side with room. A
// name that would run over another mark or name is left to the hover label.
function nameLandmarks(ctx, marks, size) {
  const taken = marks.map((m) => [m.px - m.radius, m.py - m.radius, m.px + m.radius, m.py + m.radius]), named = new Set(), h = 12;
  ctx.font = '11px ui-monospace, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const m of marks) {
    // A tower is named at its street door, a station at one of its mouths.
    if (!m.name || m.kind === 'tower' || named.has(m.name)) continue;
    const text = t(m.name), w = ctx.measureText(text).width, r = m.radius;
    const spot = [[m.px + r + 2, m.py - h / 2], [m.px - r - 2 - w, m.py - h / 2], [m.px - w / 2, m.py + r + 1], [m.px - w / 2, m.py - r - 1 - h]]
      .find(([x, y]) => x >= 1 && y >= 1 && x + w <= size - 1 && y + h <= size - 1 && taken.every((q) => x + w <= q[0] || x >= q[2] || y + h <= q[1] || y >= q[3]));
    if (!spot) continue;
    named.add(m.name); taken.push([spot[0], spot[1], spot[0] + w, spot[1] + h]);
    ctx.strokeStyle = '#081219'; ctx.lineWidth = 3; ctx.strokeText(text, spot[0], spot[1] + h / 2);
    ctx.fillStyle = '#e6d6ff'; ctx.fillText(text, spot[0], spot[1] + h / 2);
  }
}
// Place each caption on its dash, trying other points along the segment before
// accepting a collision. Clip the candidate interval to the radar as well: a
// link entering the scope can be read even when its midpoint is off screen.
function drawLinkLines(ctx, links, unit, size, full, placed) {
  const labels = [], taken = placed.map(m => [m.px, m.py, m.radius, m.radius]);
  const overlaps = (x, y, w, h) => taken.reduce((n, [cx, cy, cw, ch]) =>
    n + Math.max(0, Math.min(w, cw, (w + cw - Math.abs(x - cx)) / 2)) * Math.max(0, Math.min(h, ch, (h + ch - Math.abs(y - cy)) / 2)), 0);
  ctx.font = `600 ${Math.max(9, Math.round(10 * unit))}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [a, b, label, kind] of links) {
    const dx = b.px - a.px, dy = b.py - a.py, len = Math.hypot(dx, dy);
    if (!len) continue;
    const k = Math.min(5 * unit / len, 0.2), color = linkColors[kind];
    // Offset from the walk so the two lines can share a destination.
    const x = a.px + dy * k, y = a.py - dx * k;
    ctx.setLineDash([4.5 * unit, 3 * unit]);
    for (const [width, ink] of [[3.2, '#142026'], [1.7, color]]) {
      ctx.lineWidth = width * unit; ctx.strokeStyle = ink;
      ctx.beginPath(); ctx.moveTo(a.px, a.py); ctx.lineTo(x + dx * k, y + dy * k);
      ctx.lineTo(x + dx * (1 - k), y + dy * (1 - k)); ctx.lineTo(b.px, b.py); ctx.stroke();
    }
    const text = t(label), w = ctx.measureText(text).width + 6 * unit, h = 13 * unit;
    let lo = k, hi = 1 - k;
    for (const [start, d, inset] of [[x, dx, w / 2], [y, dy, h / 2]]) {
      if (!d) { if (start < inset || start > size - inset) hi = -1; continue; }
      const l = (inset - start) / d, r = (size - inset - start) / d;
      lo = Math.max(lo, Math.min(l, r)); hi = Math.min(hi, Math.max(l, r));
    }
    // Short edge beside a border: anchor the caption to that edge inside the frame.
    if (full && lo > hi) lo = hi = 0.5;
    let best, score = Infinity;
    if (lo <= hi) for (const f of [0.5, 0.35, 0.65, 0.2, 0.8, 0.05, 0.95]) {
      const at = lo + f * (hi - lo), cx = Math.max(w / 2, Math.min(size - w / 2, x + dx * at)), cy = Math.max(h / 2, Math.min(size - h / 2, y + dy * at));
      if (!full && Math.hypot(Math.abs(cx - size / 2) + w / 2, Math.abs(cy - size / 2) + h / 2) > size / 2) continue;
      const cost = overlaps(cx, cy, w / 2, h / 2);
      if (cost < score) { best = { text, x: cx, y: cy, w, h, color }; score = cost; }
      if (!cost) break;
    }
    if (best) { labels.push(best); taken.push([best.x, best.y, w / 2, h / 2]); }
  }
  ctx.setLineDash([]);
  return labels;
}
// reserved: base-map marks a pin should not cover (a tower's storey count).
export function drawSites(ctx, raid, X, Z, size, full, scale, playerSize, reserved = [], hidden, drawRoutes, focusKey) {
  const unit = siteUnit(full, scale);
  const marks = knownSites(raid).filter((site) => !site.base && markerVisible(site.kind, hidden)).map((site) => {
    const clocks = siteTimers(raid, site.kind, site.id), x0 = X(site.x), y0 = Z(site.z);
    return { ...site, ...markerStyle(raid, site), clocks, unit, radius: unit * (clocks.length ? 10 + (clocks.length - 1) * 4 + 1.5 : 8), px: x0, py: y0, x0, y0 };
  });
  const visible = marks.filter((m) => full || Math.hypot(m.px - size / 2, m.py - size / 2) < size / 2 + m.radius);
  const placed = [{ px: X(raid.player.x), py: Z(raid.player.z), radius: playerSize }, ...reserved];
  // Give time-critical sites first choice of space; reserve the operator's arrow throughout.
  visible.sort((a, b) => b.clocks.length - a.clocks.length);
  for (const m of visible) { place(m, placed, size, full); placed.push(m); }
  ctx.save();
  ctx.strokeStyle = '#b8c7cd'; ctx.lineWidth = unit;
  for (const m of visible) if (m.x0 !== m.px || m.y0 !== m.py) segment(ctx, m.x0, m.y0, m.px, m.py);
  const links = hidden?.has('links') ? [] : visibleLinks(raid, marks, placed[0]);
  const labels = drawLinkLines(ctx, focusKey ? links.filter(([a, b]) => a.key === focusKey || b.key === focusKey) : links, unit, size, full, placed);
  drawRoutes?.();
  for (const { text, x, y, w, h, color } of labels) {
    ctx.fillStyle = '#09151def'; ctx.fillRect(x - w / 2, y - h / 2, w, h);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  }
  for (const m of visible) m.clocks.forEach((clock, i) => {
    const radius = (10 + i * 4) * unit;
    for (const [fraction, width, color] of [[1, 3.7, '#0c1a22'], [1, 1.6, '#51646c'], [clock.fraction, 2.3, clock.color]]) {
      if (!fraction) continue;
      ctx.beginPath(); ctx.arc(m.px, m.py, radius, -Math.PI / 2, -Math.PI / 2 + fraction * 2 * Math.PI);
      ctx.lineWidth = width * unit; ctx.strokeStyle = color; ctx.stroke();
    }
  });
  for (let i = visible.length - 1; i >= 0; i--) drawSymbol(ctx, visible[i]);
  ctx.restore();
  return visible;
}
// The marker under a point of the canvas. An actionable pin wins over the base map under it.
export function hitSite(marks, x, y, padding) {
  let best = null, distance = Infinity;
  for (const m of marks) {
    const d = Math.hypot(x - m.px, y - m.py);
    if (d > m.radius + padding) continue;
    if (!best || (!m.base && best.base) || (!m.base === !best.base && d < distance)) { distance = d; best = m; }
  }
  return best;
}
// A click on the full map. On a marker: follow it (a recovered key leads to its door). On
// open ground: drop a pin there and follow that. (x, y) are canvas pixels; world maps them to
// metres. Returns what happened, for the map screen to show.
export function pickSite(raid, marks, x, y, padding, world) {
  const hit = hitSite(marks, x, y, padding);
  if (hit) return { target: setRoute(raid, { key: ['packet', 'foundkey', 'fitting'].includes(hit.kind) ? hit.linkTo : hit.key }) };
  const at = world(x, y), pin = placePin(raid, at.x, at.z);
  return pin.refused ? { refused: pin.refused } : { pin, target: raid.route.target };
}

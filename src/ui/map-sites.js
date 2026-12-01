import { commTarget, routeTargets, setRoute, placePin } from '../sim/route.js';
import { landmarkTargets } from '../sim/landmarks.js';
import { siteVisible } from './map-filters.js';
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
// Landmarks at the same entrance get separate hits, with stems back to their world positions.
export function drawLandmarks(ctx, raid, X, Z, size, full, scale, hidden, playerSize) {
  const unit = siteUnit(full, scale), out = [];
  const placed = [{ px: X(raid.player.x), py: Z(raid.player.z), radius: playerSize }];
  ctx.save();
  for (const site of landmarkTargets(raid)) {
    if (!siteVisible(site, hidden, raid)) continue;
    const px = X(site.mx ?? site.x), py = Z(site.mz ?? site.z), tower = site.kind === 'tower', k = tower ? 0.8 : site.kind === 'lift' ? 0.72 : 0.95;
    const m = { ...site, ...markerStyle(raid, site), unit: unit * k, radius: unit * (tower ? 9 : site.kind === 'lift' ? 5 : 6.5), px, py, x0: px, y0: py };
    if (!onMap(m, size, full)) continue;
    place(m, placed, size, full); placed.push(m);
    if (m.px !== px || m.py !== py) {
      ctx.strokeStyle = '#b8c7cd'; ctx.lineWidth = unit;
      segment(ctx, px, py, m.px, m.py);
    }
    drawSymbol(ctx, m); out.push(m);
  }
  ctx.restore();
  return out;
}
function onMap(m, size, full) {
  return full ? m.px >= 0 && m.py >= 0 && m.px <= size && m.py <= size
    : Math.hypot(m.px - size / 2, m.py - size / 2) < size / 2 + m.radius;
}

// Keep the meaning of a dash with its endpoints for inspection on either map.
function drawLinkLines(ctx, links, unit) {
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
    for (const end of [a, b]) (end.linkLabels ??= new Set()).add(label);
  }
  ctx.setLineDash([]);
}

export function markerText(site) {
  return site ? [t(site.label), ...Array.from(site.linkLabels || [], label => t(label))].join(' · ') : '';
}
// Reserve space around the player and visible landmarks.
export function drawSites(ctx, raid, X, Z, size, full, scale, playerSize, reserved = [], hidden, drawRoutes, focusKey) {
  const unit = siteUnit(full, scale);
  const marks = knownSites(raid).filter((site) => !site.base && siteVisible(site, hidden, raid)).map((site) => {
    const clocks = siteTimers(raid, site.kind, site.id), x0 = X(site.x), y0 = Z(site.z);
    return { ...site, ...markerStyle(raid, site), clocks, unit, radius: unit * (clocks.length ? 10 + (clocks.length - 1) * 4 + 1.5 : 8), px: x0, py: y0, x0, y0 };
  });
  const visible = marks.filter((m) => onMap(m, size, full));
  const placed = [{ px: X(raid.player.x), py: Z(raid.player.z), radius: playerSize }, ...reserved];
  // Give time-critical sites first choice of space; reserve the operator's arrow throughout.
  visible.sort((a, b) => b.clocks.length - a.clocks.length);
  for (const m of visible) { place(m, placed, size, full); placed.push(m); }
  ctx.save();
  ctx.strokeStyle = '#b8c7cd'; ctx.lineWidth = unit;
  for (const m of visible) if (m.x0 !== m.px || m.y0 !== m.py) segment(ctx, m.x0, m.y0, m.px, m.py);
  const links = hidden?.has('links') ? [] : visibleLinks(raid, marks, placed[0]);
  drawLinkLines(ctx, focusKey ? links.filter(([a, b]) => a.key === focusKey || b.key === focusKey) : links, unit);
  drawRoutes?.();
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

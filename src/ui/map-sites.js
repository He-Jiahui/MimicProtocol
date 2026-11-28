import { commTarget, routeTargets } from '../sim/route.js';
import { markerStyle, drawSymbol } from './map-symbols.js';
import { siteTimers } from './site-timers.js';

// Followed routes and the current Command broadcast are known. No link lookup may manufacture
// its missing endpoint. A recovered key can still identify its door until unlocked.
export function knownSites(raid) {
  const sites = routeTargets(raid), comm = commTarget(raid);
  if (comm) sites.push(comm);
  for (const o of sites.slice()) {
    if (o.kind !== 'door' || !raid.keys.has(o.id) || raid.keySource.get(o.id) === 'bought') continue;
    const c = raid.world.containers[raid.world.doors[o.id].key];
    if (c && raid.cont[c.id].opened) sites.push({ key: `foundkey:${o.id}`, kind: 'foundkey', id: o.id, x: c.x, z: c.z, label: 'Key recovered', linkTo: o.key });
  }
  return sites;
}
export function visibleLinks(sites, tracked, hovered) {
  const byKey = new Map(sites.map((s) => [s.key, s]));
  return sites.flatMap((s) => {
    const other = byKey.get(s.linkTo);
    return other && (s.key === tracked || other.key === tracked || s.key === hovered || other.key === hovered) ? [[s, other]] : [];
  });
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
export function drawSites(ctx, raid, X, Z, size, full, hover, scale, playerSize) {
  const unit = full ? Math.max(1, scale * 0.87) : Math.max(0.8, scale * 0.62);
  const marks = knownSites(raid).map((site) => {
    const clocks = siteTimers(raid, site.kind, site.id), x0 = X(site.x), y0 = Z(site.z);
    return { ...site, ...markerStyle(raid, site), clocks, unit, radius: unit * (clocks.length ? 10 + (clocks.length - 1) * 4 + 1.5 : 8), px: x0, py: y0, x0, y0 };
  });
  const visible = marks.filter((m) => full || Math.hypot(m.px - size / 2, m.py - size / 2) < size / 2 + m.radius);
  const placed = [{ px: X(raid.player.x), py: Z(raid.player.z), radius: playerSize }];
  // Give time-critical sites first choice of space; reserve the operator's arrow throughout.
  visible.sort((a, b) => b.clocks.length - a.clocks.length);
  for (const m of visible) { place(m, placed, size, full); placed.push(m); }
  const hovered = hover && hitSite(visible, hover.x, hover.y, 0)?.key;
  ctx.save();
  ctx.strokeStyle = '#b8c7cd'; ctx.lineWidth = unit;
  for (const m of visible) if (m.x0 !== m.px || m.y0 !== m.py) segment(ctx, m.x0, m.y0, m.px, m.py);
  ctx.setLineDash([4.5 * unit, 3 * unit]);
  for (const [a, b] of visibleLinks(marks, raid.route?.target?.key, hovered)) {
    for (const [width, color] of [[3.2, '#142026'], [1.7, '#fff1b6']]) {
      ctx.lineWidth = width * unit; ctx.strokeStyle = color; segment(ctx, a.px, a.py, b.px, b.py);
    }
  }
  ctx.setLineDash([]);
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
export function hitSite(marks, x, y, padding) {
  let best = null, distance = Infinity;
  for (const m of marks) {
    const d = Math.hypot(x - m.px, y - m.py);
    if (d <= m.radius + padding && d < distance) { distance = d; best = m; }
  }
  return best;
}

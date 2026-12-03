// The cosmetic scan echo belongs to the map, clear of the world view.
import { SCAN_RANGE } from '../sim/data.js';

const TURN = 2 * Math.PI;
// The 35 m simulation pulse keeps its own clock. Paint only its first 240 ms. Also cap
// wall time from first sight so a paused/slow simulation cannot hold a cosmetic frame.
export const SCAN_PAINT_MS = 240;
const visualStart = new WeakMap();
export function scanPaintProgress(raid) {
  const fx = raid.scanFx;
  if (!fx || fx.t * 1000 >= SCAN_PAINT_MS) return 1;
  const now = performance.now();
  if (!visualStart.has(fx)) visualStart.set(fx, now - fx.t * 1000);
  const ageMs = Math.max(fx.t * 1000, now - visualStart.get(fx));
  return Math.min(1, ageMs / SCAN_PAINT_MS);
}

// Only an actual scan draws a ring. Paint below contacts and routes; an idle map stays still.
export function drawScope(ctx, size, raid, scale) {
  const u = scanPaintProgress(raid);
  if (u >= 1) return;
  const half = size / 2, reach = SCAN_RANGE * scale * (1 - (1 - u) ** 3);
  const x = half + (raid.scanFx.x - raid.player.x) * scale, y = half + (raid.scanFx.z - raid.player.z) * scale;
  ctx.save(); ctx.globalAlpha = 1 - u; ctx.strokeStyle = '#bcfff1'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, reach, 0, TURN); ctx.stroke(); ctx.restore();
}

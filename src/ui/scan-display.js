// Cosmetic signal returns. All motion uses the raid clock; grit never samples the sim RNG.
import { SCAN_RANGE } from '../sim/data.js';

const TURN = 2 * Math.PI;
const PULSE_SECONDS = 1.2;
const progress = raid => Math.min(1, (raid.scanFx?.t ?? PULSE_SECONDS) / PULSE_SECONDS);

// Draw on the terrain, before contacts and routes, so marks stay sharp. The faint
// rotating antenna is decoration; only an actual Scan Pulse draws the 35 m echo.
export function drawScope(ctx, size, raid, scale) {
  const half = size / 2, a = raid.time * TURN / 7, r = half - 1;
  ctx.save();
  ctx.fillStyle = 'rgba(82, 228, 210, .09)'; ctx.strokeStyle = 'rgba(121, 245, 222, .35)';
  ctx.beginPath(); ctx.moveTo(half, half); ctx.arc(half, half, r, a - .45, a); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(half, half);
  ctx.lineTo(half + Math.cos(a) * r, half + Math.sin(a) * r); ctx.stroke();
  const u = progress(raid);
  if (u < 1) {
    const reach = SCAN_RANGE * scale * (1 - (1 - u) ** 3);
    const x = half + (raid.scanFx.x - raid.player.x) * scale, y = half + (raid.scanFx.z - raid.player.z) * scale;
    ctx.globalAlpha = 1 - u; ctx.strokeStyle = '#bcfff1'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, reach, 0, TURN); ctx.stroke();
  }
  ctx.restore();
}

// Short horizontal tears just inside the visor edges. Returns strengthen the
// interference; nothing moves the view, distorts text or crosses the reticle.
export function drawScanEdges(ctx, width, height, raid) {
  const u = progress(raid);
  if (u >= 1) return;
  const span = Math.min(width * .12, 112), y = height * (.15 + .7 * u);
  const level = (1 - u) * (.65 + .35 * Math.min(1, raid.links / 3));
  // Hold each pattern for 100 ms; no per-frame noise allocation or canvas readback.
  let bits = 1 + Math.floor(raid.time * 10);
  const noise = () => { bits = (Math.imul(bits, 1664525) + 1013904223) >>> 0; return bits / 4294967296; };
  ctx.save();
  for (let side = 0; side < 2; side++) {
    ctx.fillStyle = '#77f0d9'; ctx.globalAlpha = level * .65;
    ctx.fillRect(side ? width - span : 0, y, span, 1);
    for (let i = 0; i < 16; i++) {
      const x = noise() * span * .74, dy = (noise() - .5) * 38, w = 1 + noise() ** 2 * span * .26;
      ctx.globalAlpha = level * (.12 + noise() * .42); ctx.fillStyle = i % 4 ? '#82dfde' : '#eb75ad';
      ctx.fillRect(side ? width - x - w : x, Math.round(y + dy), w, i % 5 ? 1 : 2);
    }
  }
  ctx.restore();
}

import { itemName, t } from '../i18n/index.js';
import { RARITY, packCells } from '../sim/data.js';
import { itemColour } from '../sim/items.js';
import { publicView } from '../sim/loot.js';
import { drawArt, itemArt } from './icons.js';
import { raidBonusArt } from './raid-bonus-art.js';

export function focusedGroundPickup(raid) {
  // Container takes and just-collected drops must not highlight a neighbour.
  const pr = raid.prompt;
  return (pr?.type === 'take' || pr?.type === 'swap') && pr.ref?.item && raid.pickups.includes(pr.ref) ? pr.ref : null;
}

function caption(k) {
  if (k.item) {
    const v = publicView(k.item), name = itemName(v);
    const text = v.kind === 'gear' ? `${name} · ${t('Item Power {power}', { power: v.ilvl })}`
      : v.kind === 'pack' ? t('{pack} · {cells} cells', { pack: name, cells: packCells(v) }) : name;
    return { text, colour: itemColour(v), art: raidBonusArt(itemArt(v)) };
  }
  return { text:t('{grade} Accessory Case',{grade:t(RARITY[k.rarity].name)}), colour:RARITY[k.rarity].css, art: raidBonusArt('accessory_case') };
}

const RANGE = 12, MAX_LABELS = 8, HEIGHT = 22, GAP = 3;
const FONT = '600 13px ui-sans-serif, system-ui';

export function groundLootLabels(raid, scene, W, H, touch, measure, hudBounds) {
  if (W < 32 || H < HEIGHT + 4) return [];
  const focus = focusedGroundPickup(raid), p = raid.player, candidates = [], point = [];
  for (const k of raid.pickups) {
    if (!k.item && k.kind !== 'case') continue;
    const d2 = (k.x - p.x) ** 2 + (k.z - p.z) ** 2;
    if (d2 > RANGE * RANGE || !scene.toScreen(k.x, raid.bodyY(k) + 0.9, k.z, W, H, point)) continue;
    const [x, y] = point;
    if (x < 0 || x > W || y < 0 || y > H) continue;
    candidates.push({ k, x, y, d2, focused: k === focus });
  }
  // Reserve space for the real E target before its neighbours. Distance only
  // determines which passive labels get the remaining space, never the target.
  candidates.sort((a, b) => b.focused - a.focused || a.d2 - b.d2);
  const labels = [];
  const occupied = candidates.length && hudBounds ? hudBounds() : [];
  for (const { k, x, y, focused } of candidates) {
    if (!raid.cargoReachable(k)) continue;
    const { text, colour, art } = caption(k);
    // The field prompt owns the input legend. The leader identifies the exact
    // drop even among identical names, and preserves refusal and spill terms.
    const cue = focused && (!raid.prompt.ok ? t('Stays here') : raid.prompt.confirmSpill ? t('Confirm spill') : '');
    const label = cue ? `${cue}  ·  ${text}` : text;
    const w = Math.min(W - 4, measure(label) + 16 + (art ? HEIGHT : 0)), left = Math.max(2, Math.min(W - w - 2, x - w / 2));
    const base = Math.max(2, Math.min(H - HEIGHT - 2, y - HEIGHT - GAP));
    for (const lane of [0, -1, 1, -2, 2, -3, 3]) {
      const top = base + lane * (HEIGHT + GAP);
      if (top < 2 || top + HEIGHT > H - 2) continue;
      if (occupied.some(r => left < r.right + GAP && left + w + GAP > r.left && top < r.bottom + GAP && top + HEIGHT + GAP > r.top)) continue;
      occupied.push({ left, top, right: left + w, bottom: top + HEIGHT });
      labels.push({ x, y, left, top, w, label, colour, art, focused });
      break;
    }
    if (labels.length === MAX_LABELS) break;
  }
  return labels;
}

export function drawGroundLoot(g, raid, scene, W, H, touch, hudBounds) {
  g.save(); g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
  const labels = groundLootLabels(raid, scene, W, H, touch, text => g.measureText(text).width, hudBounds);
  // Draw leaders under every plate so a displaced neighbour never crosses a name.
  g.lineWidth = 1;
  for (const r of labels) {
    g.strokeStyle = r.colour; g.beginPath(); g.moveTo(r.x, r.y);
    g.lineTo(r.left + r.w / 2, r.top + HEIGHT / 2); g.stroke();
  }
  for (const r of labels) {
    g.fillStyle = r.focused ? '#101f29' : 'rgba(8,14,18,0.90)'; g.fillRect(r.left, r.top, r.w, HEIGHT);
    g.fillStyle = r.colour; g.fillRect(r.left, r.top, 3, HEIGHT);
    const inset = r.art ? HEIGHT : 0;
    if (r.art) drawArt(g, r.art, r.left + 4 + HEIGHT / 2, r.top + HEIGHT / 2, HEIGHT - 2);
    g.fillText(r.label, r.left + (r.w + inset) / 2, r.top + HEIGHT / 2, Math.max(1, r.w - 12 - inset));
    if (r.focused) {
      g.strokeStyle = '#fff'; g.strokeRect(r.left, r.top, r.w, HEIGHT);
    }
  }
  g.restore();
}

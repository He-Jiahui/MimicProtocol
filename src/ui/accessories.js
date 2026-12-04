import { t } from '../i18n/index.js';
import { PIECES, ADVANCED, STOCK, pairCost } from '../sim/accessory-data.js';
import { loss } from '../sim/accessory-draft.js';
import { icon } from './icons.js';
import { K } from './pending-keys.js';

const spare = { s: 'stock_trickle', e: 'stock_needle' };
const catalog = { ...STOCK, ...PIECES, ...ADVANCED };
const name = id => t(catalog[id]?.name);
export function unionIngredients(id) {
  const recipe = ADVANCED[id];
  return recipe ? [recipe.sensor, recipe.effector].map(name).join(' + ') : '';
}

// Highest original cost wins the single strip highlight; a rejected flash is never queued.
export function highlightPair(events, clock, previous = -Infinity) {
  if (clock < previous + .5) return null;
  return events.reduce((best, event) => event.t === 'itemFire' && (!best || event.cost > best.cost) ? event : best, null)?.pair ?? null;
}
export function chargeStrip(p, now, highlight = -1) {
  const rows = p.pairs || [];
  if (!rows.some(row => row.s || row.e)) return '';
  return rows.map((row,i) => {
    const live = !!(row.s || row.e), s = row.s?.id || spare.s, e = row.e?.id || spare.e;
    const pct = Math.max(0, Math.min(100, Math.floor(row.percent || 0)));
    const bright = row.lastFires > 0 && now - row.lastFireAt < 1.2;
    const locked = (row.lockUntil || 0) > now;
    const count = live ? `×${row.lastFires || 0}` : '·';
    return `<div class="chargeCell${live ? '' : ' vacant'}${row.adv ? ' advanced' : ''}${row.saturated ? ' saturated' : ''}${highlight === i ? ' highlight' : ''}${bright ? ' recent' : ''}" aria-label="${t(K.bindingRow,{n:i+1})}: ${live ? `${name(s)} → ${name(e)}, ${count}, ${pct}%${row.saturated ? ' · '+t(K.saturatedPool) : ''}` : t(K.emptyBinding)}"><span class="pairGlyphs">${live ? icon(s) + icon(e) : ''}</span><span class="chargeTrack"><i style="width:${pct}%"></i>${locked ? `<b>${Math.ceil(row.lockUntil-now)}s</b>` : row.saturated ? '<b aria-hidden="true">▥</b>' : ''}</span><span class="pairCount">${count}</span><span class="pairPct">${live ? `${pct}%` : '·'}</span></div>`;
  }).join('');
}

const rowName = i => t(K.bindingRow, {n:i+1});
const stats = row => t(K.bindingStats, {rate:(row.pointsPerSecond || 0).toFixed(1), cost:Math.round(pairCost(row)), fires:Math.round(row.firesPerMinute || 0)});
const opposite = side => side === 's' ? 'e' : 's';
const emptyLabel = side => t(side === 's' ? K.emptySensor : K.emptyEffector);

export function rigStatus(p, selection, range, notice = '') {
  if (!selection) return notice || t(K.rigLift);
  const {side, row, target} = selection, source = p.pairs[row];
  const piece = source[side], current = `${rowName(row)} · ${name(piece.id)} · ${t('Lv {level}',{level:piece.n})}`;
  const dst = p.pairs[target];
  if (!dst || notice) return `${notice || t(K.placeBinding)}<br>${current}: ${stats(source)}<br>${t(PIECES[piece.id].desc)}`;
  const mate = name(dst[opposite(side)]?.id || spare[opposite(side)]);
  return `${t(K.rigPartner,{name:mate,n:target+1})} ${t(range ? K.rigPractice : K.rigPause,{from:row+1,to:target+1})}<br>${current}: ${stats(source)}<br>${rowName(target)}: ${stats(dst)}`;
}

export function rigLinks(p, bag, selection = null) {
  return (p.pairs || []).map((row, i) => {
    const occupied = !!(row.s || row.e), open = !!row.s !== !!row.e;
    const socket = side => {
      const piece = row[side], displayed = piece?.id || (occupied && spare[side]);
      const legal = selection?.side === side && selection.row !== i && !row.adv;
      const selected = selection?.side === side && selection.row === i;
      const detail = piece ? `${name(piece.id)} · ${t('Lv {level}',{level:piece.n})}` : displayed ? name(displayed) : emptyLabel(side);
      const label = `${rowName(i)} · ${t(side === 's' ? K.sensors : K.effectors)} · ${detail}${row.adv ? ` · ${name(row.adv)} · ${t(K.bindingLocked)}` : ''}`;
      const content = `${displayed ? icon(displayed) : '<i class="emptySocket" aria-hidden="true"></i>'}${displayed ? `<span>${name(displayed)}</span>` : ''}`;
      if (!bag) return `<span class="pieceLabel" aria-label="${label}" title="${label}">${content}${piece ? `<small>${t('Lv {level}',{level:piece.n})}</small>` : ''}</span>`;
      return `<button type="button" data-bind="${side}" data-row="${i}" class="bindPiece${legal ? ' destination' : ''}" aria-pressed="${selected}" aria-disabled="${!!row.adv || (!piece && !legal) || (!!selection && selection.side !== side)}" title="${label}" aria-label="${label}">${content}${row.adv ? `<small>${t('Lv {level}',{level:piece.n})}</small>` : ''}</button>`;
    };
    const recipe = row.adv ? `<span class="rigLock" aria-label="${name(row.adv)}" title="${name(row.adv)} · ${t(K.bindingLocked)}">${icon(row.adv)}<span aria-hidden="true">🔒</span></span>` : '';
    return `<div class="binding${row.adv ? ' locked' : open ? ' open' : ''}" role="group" aria-label="${rowName(i)}"><b class="rigNumber">${i+1}${recipe}</b>${socket('s')}<i class="wire" aria-hidden="true"></i>${socket('e')}</div>`;
  }).join('');
}

export function accessoryGrid(p, mode = 'bag', selection = null, range = false, notice = '') {
  const bag = mode === 'bag', title = bag && !range ? K.backpackRig : K.signalRig;
  const recipes = bag ? `<details data-ui-mode="Read"><summary>${t(K.advancedRecipes)}</summary><div class="readScroll" tabindex="0">${Object.entries(ADVANCED).map(([id,r]) => `<p>${icon(id)} <b>${name(id)}</b><br>${[r.sensor,r.effector].map(piece=>`${icon(piece)} ${name(piece)} · ${p.items?.[piece] || 0}/4`).join(' + ')}<br>${t(r.desc)}</p>`).join('')}</div></details>` : '';
  return `<div class="accGrid ${mode}"><div class="rigHeading"><strong>${t(title)}</strong><span>${t(K.rigSides)}</span></div><div class="rigLinks">${rigLinks(p,bag,selection)}</div>${bag ? `<div class="rigStatus" role="status">${rigStatus(p,selection,range,notice)}</div>` : ''}${recipes}</div>`;
}
export function discardControls(p, ids) {
  const entries = ids.filter(id => PIECES[id]);
  return entries.length ? `<details class="discard" data-ui-mode="Operate"><summary>${t('Discard an accessory')}</summary>${entries.map(id => `<details><summary>${icon(id)} ${name(id)} · ${p.items[id]}</summary><p>${t(loss(p,id))}</p><button data-part="${id}">${t('Confirm discard')}</button><button data-cancel>${t('Cancel')}</button></details>`).join('')}</details>` : '';
}

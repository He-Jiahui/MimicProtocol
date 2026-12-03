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

export function accessoryGrid(p, mode = 'bag', selection = null, range = false) {
  const bag = mode === 'bag';
  const rows = (p.pairs || []).map((row, i) => {
    const occupied = !!(row.s || row.e);
    const piece = side => {
      const id = row[side]?.id, supplied = !!id, displayed = id || (occupied ? spare[side] : null);
      const legal = selection && !row.adv && selection.side === side && selection.row !== i;
      const selected = selection?.side === side && selection.row === i;
      const detail = supplied ? `${name(id)} · ${t('Lv {level}',{level:row[side].n})}` : displayed ? name(displayed) : t(side === 's' ? K.emptySensor : K.emptyEffector);
      const content = `${displayed ? icon(displayed) : '<i class="emptySocket" aria-hidden="true"></i>'}<span>${detail}</span>`;
      if (!bag) return `<span class="pieceLabel">${content}</span>`;
      return `<button type="button" data-bind="${side}" data-row="${i}" class="bindPiece${legal ? ' destination' : ''}" aria-pressed="${selected}" aria-disabled="${!!row.adv || (!supplied && !legal) || (!!selection && selection.side !== side)}" aria-label="${t(K.bindingRow,{n:i+1})} · ${detail}">${content}</button>`;
    };
    const info = row.adv ? `${icon(row.adv)} <b>${name(row.adv)}</b> · ${t(K.bindingLocked)}` : '';
    const stats = t(K.bindingStats,{rate:(row.pointsPerSecond || 0).toFixed(1), cost:Math.round(pairCost(row)), fires:Math.round(row.firesPerMinute || 0)});
    return `<div class="binding${row.adv?' locked':''}">${piece('s')}<i class="wire" aria-hidden="true"></i>${piece('e')}${bag && occupied ? `<small>${info ? info+'<br>' : ''}${stats}</small>` : ''}</div>`;
  }).join('');
  const recipes = bag ? `<details data-ui-mode="Read"><summary>${t(K.advancedRecipes)}</summary><div class="readScroll" tabindex="0">${Object.entries(ADVANCED).map(([id,r]) => `<p>${icon(id)} <b>${name(id)}</b><br>${[r.sensor,r.effector].map(piece=>`${icon(piece)} ${name(piece)} · ${p.items?.[piece] || 0}/4`).join(' + ')}<br>${t(r.desc)}</p>`).join('')}</div></details>` : '';
  const description = bag ? `<p>${t(range ? K.practiceBinding : K.combatBinding)}</p>` : '';
  const inspect = bag && selection ? `<p role="status"><b>${name(p.pairs[selection.row][selection.side].id)}</b> · ${t(PIECES[p.pairs[selection.row][selection.side].id].desc)}<br>${t(K.placeBinding)}</p>` : '';
  return `<div class="accGrid ${mode}"><div class="bindingTitles"><strong>${t(K.sensors)}</strong><strong>${t(K.effectors)}</strong></div>${description}${inspect}${rows}${recipes}</div>`;
}
export function discardControls(p, ids) {
  const entries = ids.filter(id => PIECES[id]);
  return entries.length ? `<details class="discard" data-ui-mode="Operate"><summary>${t('Discard an accessory')}</summary>${entries.map(id => `<details><summary>${icon(id)} ${name(id)} · ${p.items[id]}</summary><p>${t(loss(p,id))}</p><button data-part="${id}">${t('Confirm discard')}</button><button data-cancel>${t('Cancel')}</button></details>`).join('')}</details>` : '';
}

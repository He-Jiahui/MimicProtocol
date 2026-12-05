import { t } from '../i18n/index.js';
import { PIECES, ADVANCED, STOCK, WEIGHTS, pairCost } from '../sim/accessory-data.js';
import { owned, removal, ROW_SIZE } from '../sim/accessory-draft.js';
import { icon } from './icons.js';
import { K, skillWeight } from './pending-keys.js';
import { SKILL_KITS } from '../sim/skill-data.js';

const spare = { s: 'stock_trickle', e: 'stock_needle' };
const catalog = { ...STOCK, ...PIECES, ...ADVANCED };
const name = id => t(catalog[id]?.name);
// The two deployed ultimates report the hit source rather than the cast name.
const hitSource = { patternDouble: 'Pattern Double thrust', datumStake: 'Stake pulse' };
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
    return `<div ${live ? `data-inspect="${row.adv || row.s?.id || e}" data-row="${i}" tabindex="0"` : ''} class="chargeCell${live ? '' : ' vacant'}${row.adv ? ' advanced' : ''}${row.saturated ? ' saturated' : ''}${highlight === i ? ' highlight' : ''}${bright ? ' recent' : ''}" aria-label="${t(K.bindingRow,{n:i+1})}: ${live ? `${name(s)} → ${name(e)}, ${count}, ${pct}%${row.saturated ? ' · '+t(K.saturatedPool) : ''}` : t(K.emptyBinding)}"><span class="pairGlyphs">${live ? icon(s) + icon(e) : ''}</span><span class="chargeTrack"><i style="width:${pct}%"></i>${locked ? `<b>${Math.ceil(row.lockUntil-now)}s</b>` : row.saturated ? '<b aria-hidden="true">▥</b>' : ''}</span><span class="pairCount">${count}</span><span class="pairPct">${live ? `${pct}%` : '·'}</span></div>`;
  }).join('');
}

const rowName = i => t(K.bindingRow, {n:i+1});
const stats = row => t(K.bindingStats, {rate:(row.pointsPerSecond || 0).toFixed(1), cost:Math.round(pairCost(row)), fires:Math.round(row.firesPerMinute || 0)});
const opposite = side => side === 's' ? 'e' : 's';
const emptyLabel = side => t(side === 's' ? K.emptySensor : K.emptyEffector);

export function rigStatus(p, selection, range, notice = '', phone = false) {
  if (phone) {
    if (notice) return notice;
    if (selection?.target != null) return t(K.bagSwapPause, {from:selection.row+1, to:selection.target+1});
    return t(selection ? K.bagChooseSocket : K.bagLiftSocket);
  }
  if (!selection) return notice || t(K.rigLift);
  const {side, row, target} = selection, source = p.pairs[row];
  const piece = source[side], current = `${rowName(row)} · ${name(piece.id)} · ${t('Lv {level}',{level:piece.n})}`;
  const dst = p.pairs[target];
  if (!dst || notice) return `${notice || t(K.placeBinding)}<br>${current}: ${stats(source)}<br>${accessoryDescription(PIECES[piece.id], p.classId)}`;
  const mate = name(dst[opposite(side)]?.id || spare[opposite(side)]);
  return `${t(K.rigPartner,{name:mate,n:target+1})} ${t(range ? K.rigPractice : K.rigPause,{from:row+1,to:target+1})}<br>${current}: ${stats(source)}<br>${rowName(target)}: ${stats(dst)}`;
}

export function rigLinks(p, selection = null) {
  return (p.pairs || []).map((row, i) => {
    const occupied = !!(row.s || row.e), open = !!row.s !== !!row.e;
    const locked = row.adv ? `${name(row.adv)} · ${t(K.bindingLocked)} ${t(K.synthSummary)}` : '';
    const socket = side => {
      const piece = row[side], displayed = piece?.id || (occupied && spare[side]);
      const legal = selection?.side === side && selection.row !== i && !row.adv;
      const selected = selection?.side === side && selection.row === i;
      const detail = piece ? `${name(piece.id)} · ${t('Lv {level}',{level:piece.n})}` : displayed ? name(displayed) : emptyLabel(side);
      const label = `${rowName(i)} · ${t(side === 's' ? K.sensors : K.effectors)} · ${detail}${locked ? ` · ${locked}` : ''}`;
      const content = `${displayed ? icon(displayed) : '<i class="emptySocket" aria-hidden="true"></i>'}${displayed ? `<span>${name(displayed)}</span>` : ''}`;
      return `<button type="button" data-bind="${side}" data-row="${i}" class="bindPiece${legal ? ' destination' : ''}" ${displayed ? `data-inspect="${displayed}"` : ''} aria-pressed="${selected}" aria-disabled="${!!row.adv || (!piece && !legal) || (!!selection && selection.side !== side)}" aria-label="${label}">${content}${row.adv ? `<small>${t('Lv {level}',{level:piece.n})}</small>` : ''}</button>`;
    };
    const recipe = row.adv ? `<span class="rigLock" data-inspect="${row.adv}" data-row="${i}" tabindex="0" aria-label="${locked}" title="${locked}">${icon(row.adv)}<span aria-hidden="true">🔒</span></span>` : '';
    return `<div class="binding${row.adv ? ' locked' : open ? ' open' : ''}" role="group" aria-label="${rowName(i)}"><b class="rigNumber">${i+1}${recipe}</b>${socket('s')}<i class="wire" aria-hidden="true"></i>${socket('e')}</div>`;
  }).join('');
}

function typeCounts(p) {
  return { s: owned(p, 'sensor').length, e: owned(p, 'effector').length };
}
function capLines({s, e}) {
  const line = key => `<div class="rigCap">${t(key)}</div>`;
  return (s === ROW_SIZE ? line(K.sensorsCapped) : '') + (e === ROW_SIZE ? line(K.effectorsCapped) : '');
}
export function draftCapLines(p) { return capLines(typeCounts(p)); }

function recipeLedger(p, struck, phone, history) {
  const items = p.items || {};
  const rows = Object.entries(ADVANCED).map(([id, recipe]) => {
    const halves = [recipe.sensor, recipe.effector];
    const missing = struck.find(piece => halves.includes(piece));
    const ingredients = halves.map(piece => `${icon(piece)} ${name(piece)} · ${items[piece] || 0}/4`).join(' + ');
    const blocked = missing ? `<br><strong class="recipeStruck">${t(K.recipeStruck,{name:name(missing)})}</strong>` : '';
    return `<p><button type="button" class="recipeRow" data-inspect="${id}">${icon(id)} <b>${name(id)}</b><br>${ingredients}${blocked}</button></p>`;
  });
  return `<button type="button" data-recipes aria-expanded="false" aria-controls="rigRecipePanel">${t(phone ? K.bagRecipes : K.advancedRecipes)}</button><div id="rigRecipePanel" class="accessoryPanel" data-ui-mode="Read" hidden><button type="button" data-close-recipes>${t('Close')}</button><div class="readScroll" tabindex="0"><p>${t(K.synthSummary)}</p>${phone ? history : ''}${rows.join('')}</div></div>`;
}
export function accessoryGrid(p, mode = 'bag', selection = null, range = false, notice = '', phone = false) {
  const bag = mode === 'bag', title = bag && !range ? K.backpackRig : K.signalRig;
  if (!bag) return `<div class="draftRig" aria-label="${t(K.signalRig)}">${(p.pairs || []).map((row,i) => {
    if (!row.s && !row.e) return '';
    return `<span class="draftLink">${[row.s?.id || spare.s, row.e?.id || spare.e, row.adv].filter(Boolean).map(id=>`<span tabindex="0" role="button" aria-label="${rowName(i)} · ${name(id)}" data-inspect="${id}" data-row="${i}">${icon(id)}</span>`).join('')}</span>`;
  }).join('')}</div>`;
  const counts = typeCounts(p), struck = p.struck || [];
  const header = `<div class="rigHeading"><strong>${t(title)}</strong><span>${t(K.rigSides)}</span><span class="rigTypeCount">${t(K.typeCount,counts)}</span></div>`;
  const history = struck.length ? `<div class="rigStruck">${t(K.struckList,{names:struck.map(name).join(', ')})}</div>` : '';
  const visibleHistory = phone && struck.length > 1 ? `<div class="rigStruck">${t(K.bagStruck,{count:struck.length})}</div>` : history;
  const feedback = `<div class="rigStatus" role="status">${rigStatus(p,selection,range,notice,phone)}</div>${visibleHistory}`;
  return `<div class="accGrid ${mode}">${header}${capLines(counts)}<div class="rigLinks">${rigLinks(p,selection)}</div>${phone ? `<div class="rigFeedback">${feedback}</div>` : feedback}${recipeLedger(p,struck,phone,history)}</div>`;
}
export function removableIds(p) {
  return p.pairs.flatMap(row => (row.adv ? [row.s] : [row.s,row.e])
    .filter(piece => piece && removal(p,piece.id).eligible).map(piece => piece.id));
}
export function discardControls(p, ids, draft = false, phone = false) {
  const entries = ids.filter(id => PIECES[id]).map(id => {
    const info = removal(p,id), {pair,level,ready,reserved} = info;
    const title = pair ? name(pair) : `${name(id)} · ${level}`;
    const lines = pair ? [t(K.removePair,{name:name(pair),sensor:name(info.ids[0]),effector:name(info.ids[1])})] :
      [t(K.removeEntry,{name:name(id),level}),t(K.struckNotice,{name:name(id)})];
    if (ready) lines.push(t(K.removeEndsReady,{recipe:name(ready)}));
    if (reserved) lines.push(t(K.reservedEnds,{recipe:name(reserved)}));
    if (draft) lines.push(`${t(K.removeRedraw)}: ${info.ids.map(k => t(PIECES[k].category==='sensor' ? K.sensors : K.effectors)).join(' + ')}`);
    return `<details><summary>${icon(pair || id)} ${title}</summary><div class="accessoryPanel confirmRemoval"><strong>${title}</strong><p>${lines.join('<br>')}</p><button data-part="${id}">${t(K.confirmRemove)}</button><button data-cancel>${t('Cancel')}</button></div></details>`;
  });
  const list = `<p>${t(K.removeLimit)}</p>${entries.join('')}`;
  return entries.length ? `<details class="discard" data-ui-mode="Operate"><summary>${t(draft ? K.removeRedraw : phone ? 'Remove' : K.removeAccessory)}</summary>${phone ? `<div class="accessoryPanel removalList"><button data-close-remove>${t('Close')}</button>${list}</div>` : list}</details>` : '';
}

export function accessoryDescription(piece, classId) {
  if (!piece.weightBase) return t(piece.desc);
  const skill = SKILL_KITS[classId]?.find(skill => skill.key.toLowerCase() === piece.slot);
  if (!skill) return t(piece.desc, {n:t(skillWeight, {base:piece.weightBase})});
  const weight = WEIGHTS[hitSource[skill.behavior] ?? skill.name];
  // Acid Slide has no direct hit; its Venom pool is a secondary source.
  if (weight == null && piece.castOnly) return t(piece.castOnly);
  return t(piece.desc, {n:Number((piece.weightBase * (weight ?? 1)).toFixed(2))});
}

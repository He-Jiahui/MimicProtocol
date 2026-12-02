// The Deployment Lift (John t299u item 14 with t298u item 7): every deployment step happens
// on the lift in the north wall, as four steps on tabs instead of one long column. ROUTE picks the
// threat tier, the districts (each a drawn sheet with its marks) and the class. LOADOUT fits the
// bag, the worn kit and the insurance drone from the warehouse beside it, with the counter's
// own wares underneath for a quick buy. MISSIONS takes contracts. SUMMARY draws what leaves on
// the lift and marks what is missing, then DEPLOY. The Threat Console only keeps the record.
// Everything here uses the item-8 warehouse: stash items, the bag bar and the drone bay.

import { icon, itemArt } from './icons.js';
import { CLASSES, CLASS_IDS, DRONES, SLOTS, SLOT_LABEL, TIERS, packCells, tierNumeral } from '../sim/data.js';
import { MEDS, ISSUED_MEDS } from '../sim/meds.js';
import { DISTRICTS, PASSAGE, cleanItinerary } from '../sim/districts.js';
import { itemColour } from '../sim/items.js';
import { condition, wearMul, repairCost } from '../sim/loot.js';
import { hubReady, hubTutorialActive, medCapacity, raidLoadout, deployedDrone, totalRating } from '../sim/profile.js';
import { MAINLINE_TOTAL, currentBeat, deployMode, stageNote } from '../sim/mainline-track.js';
import { ensureOps, heldCount, OPS } from '../sim/contracts.js';
import { classLevel } from '../sim/progress.js';
import { t, upper, itemName } from '../i18n/index.js';
import { K } from './pending-keys.js';
import { departureBag, loadoutSummary, itineraryLabel, packWares, medWares, droneWares, medOrderRows } from './loadout.js';
import { departureBagHtml } from './bag.js';
import { districtSvg, mapLegend } from './district-map.js';
import { cell, detail, operationsBoard, sectorList, stashView, STASH_PAGE, levelText, wearNote } from './hub.js';

export const LIFT_TABS = {
  route: { n: 1, title: 'ROUTE' },
  loadout: { n: 2, title: 'LOADOUT' },
  missions: { n: 3, title: 'MISSIONS' },
  summary: { n: 4, title: 'SUMMARY' },
};
const TAB_IDS = Object.keys(LIFT_TABS);
// Each loadout step lists only the warehouse items it deals in.
export const LIFT_SUBS = {
  pack: { title: 'BACKPACK', art: 'pack', lists: (it) => it.kind === 'pack' || it.kind === 'med' },
  gear: { title: 'EQUIPMENT', art: 'slot_body', lists: (it) => it.kind === 'gear' && !it.unid },
  drone: { title: 'DRONE', art: 'drone_courier', lists: (it) => it.kind === 'drone' && !it.unid },
};
const classArt = (id) => icon(CLASSES[id].skills[0].behavior);
const col = (title, html, cls = '') => `<div class="stCol ${cls}"><h3>${t(title)}</h3><div class="box">${html}</div></div>`;
// A flat segmented bar: n plates, the first k lit.
const segs = (k, n, cls = '') => `<span class="seg ${cls}" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="${i < k ? 'on' : ''}"></i>`).join('')}</span>`;

// What the lift would leave without, each with the step that fixes it. 'block' keeps DEPLOY shut;
// advisories name optional gear risks. Issue supplies are a complete loadout.
export function liftGaps(p) {
  const out = [];
  if (!hubReady(p)) out.push({ id: 'tier', tab: 'route', level: 'block' });
  if (!p.equipped.waist) out.push({ id: 'waist', tab: 'loadout', sub: 'gear', level: 'advisory' });
  for (const s of SLOTS) {
    const it = p.equipped[s];
    if (it && !it.starter && wearMul(it) < 1) out.push({ id: `wear-${s}`, slot: s, tab: 'loadout', sub: 'gear', level: 'advisory' });
  }
  return out;
}
const tabState = (gaps, id) => {
  const g = id === 'summary' ? gaps : gaps.filter((x) => x.tab === id);
  return g.some((x) => x.level === 'block') ? 'block' : g.length ? 'gap' : 'ok';
};

// Each step's state carries a mark as well as a colour (G6; hud-layout: never colour alone):
// a tick when nothing is missing, an exclamation for an advisory, a cross for a blocker. The
// same words are given to assistive technology and as a tooltip.
export const STEP_STATE = {
  ok: { glyph: '✓', say: 'Nothing missing' },
  gap: { glyph: '!', say: K.stepAdvisory },
  block: { glyph: '✕', say: 'Needed before deployment' },
};
function stepStrip(game, gaps) {
  return `<div class="liftSteps" role="tablist">${TAB_IDS.map((id) => {
    const T = LIFT_TABS[id], on = game.liftTab === id, st = tabState(gaps, id), S = STEP_STATE[st], say = t(S.say);
    return `<button type="button" class="liftStep st-${st}${on ? ' on' : ''}" role="tab" aria-selected="${on}" data-act="liftTab" data-id="${id}" data-state="${st}" title="${say}"><span class="no">${T.n}</span>${t(T.title)}<i class="dot" aria-hidden="true">${S.glyph}</i><span class="vh">${say}</span></button>`;
  }).join('<span class="stepRule" aria-hidden="true"></span>')}</div>`;
}
function stepNav(tab) {
  const i = TAB_IDS.indexOf(tab), prev = TAB_IDS[i - 1], next = TAB_IDS[i + 1];
  return `<div class="liftNav">${prev ? `<button type="button" data-act="liftTab" data-id="${prev}">‹ ${t('BACK')}<span class="keyDesktop"> · Esc</span></button>` : '<span></span>'}${next ? `<button type="button" class="primary" data-act="liftTab" data-id="${next}">${t('NEXT')} · ${t(LIFT_TABS[next].title)} ›</button>` : ''}</div>`;
}

// ---- 1 ROUTE: threat tier, departure sheets, class ----
function tierCards(p) {
  const picked = p.tutorial.tierPicked || p.tutorial.done;
  return [1, 2, 3].map((tier) => {
    const T = TIERS[tier], locked = tier > p.tierUnlocked, sel = picked && p.tier === tier;
    // Each multiplier as plates: one per 0.1 over x1.0, out of six.
    const bar = (v) => segs(1 + Math.round((v - 1) * 10), 6, 'tierSeg');
    return `<button type="button" class="tierCard${sel ? ' sel' : ''}${locked ? ' locked' : ''}" data-act="tier" data-id="${tier}" aria-pressed="${sel}"${locked ? ' aria-disabled="true"' : ''}>
      <b>${t('TIER {tier}', { tier: tierNumeral(tier) })}${locked ? ' 🔒' : ''}</b>
      <span class="tierBars">${bar(T.hp)}${bar(T.dmg)}${bar(T.rare)}</span>
      <small>${t('hp x{hp} · dmg x{damage} · rare x{rare}', { hp: T.hp.toFixed(2), damage: T.dmg.toFixed(2), rare: T.rare.toFixed(2) })}</small></button>`;
  }).join('');
}
function departure(p) {
  const it = cleanItinerary(p.itinerary), name = (id) => t(id ? DISTRICTS[id].name : "Command's draw");
  const sheet = (leg, title) => `<figure class="routeSheet">${districtSvg(it[leg], leg)}<figcaption><b>${t(title)}</b> · ${name(it[leg])}</figcaption>${mapLegend(it[leg], leg)}</figure>`;
  const scene = `<div class="routeScene">${sheet('first', 'FIRST DISTRICT')}<div class="crossing" aria-hidden="true"><i></i><span>${t(PASSAGE)}</span><i></i></div>${sheet('far', 'FAR BANK')}</div>`;
  // Optional: name the district the raid starts in, and the far bank. Unnamed legs stay
  // Command's seeded draw; the district already named for the other leg is not offered.
  const legs = [['first', 'FIRST DISTRICT'], ['far', 'FAR BANK']].map(([leg, title]) => {
    const other = it[leg === 'first' ? 'far' : 'first'];
    const card = (id, nm) => {
      const sel = it[leg] === id, taken = id && id === other;
      return `<button type="button" class="mapCard${sel ? ' sel' : ''}${taken ? ' locked' : ''}" data-act="leg" data-id="${leg}" data-i="${id || ''}" aria-pressed="${sel}">${districtSvg(id, leg, { small: true })}<span>${upper(nm)}</span><small>${taken ? t('other bank') : id ? '' : t('seeded')}</small></button>`;
    };
    return `<h3 class="sub">${t(title)}</h3><div class="mapCards">${card(null, "Command's draw")}${Object.entries(DISTRICTS).map(([id, d]) => card(id, d.name)).join('')}</div>`;
  }).join('');
  return `${scene}<div class="empty">${t('Optional. A raid is two districts, 500 m each, joined by the one-way Ledger Crossing. Name either one, or leave it to the draw.')} ${t('Each sheet is a schematic: streets are laid out fresh every raid; the named places are always there.')}</div>${legs}`;
}
function classPicks(p) {
  return `<div class="clsPicks">${CLASS_IDS.map((cid) => {
    const c = CLASSES[cid], sel = p.classId === cid, L = classLevel(p.classes[cid].xp);
    return `<button type="button" class="clsPick${sel ? ' sel' : ''}" style="--cls:${c.css}" data-act="class" data-id="${cid}" aria-pressed="${sel}"><span class="sig">${classArt(cid)}</span><b>${upper(c.name)}</b><small>${levelText(L)}</small></button>`;
  }).join('')}</div>`;
}
function routeTab(game) {
  const p = game.profile;
  return col('THREAT TIER', `<div class="tierCards">${tierCards(p)}</div><div class="empty" style="margin-top:6px">${t('Each tier opens after an extraction on the one before.')}</div>
      ${p.packNotice ? `<div class="empty" style="color:var(--amber);margin-top:4px">${t(p.packNotice)}</div>` : ''}
      <h3 class="sub">${t('CLASS')}</h3>${classPicks(p)}`, 'narrow')
    + col('DEPARTURE', departure(p), 'liftRoute');
}

// ---- 2 LOADOUT: warehouse on the left, BACKPACK / EQUIPMENT / DRONE on the right ----
function liftShelf(game, sub) {
  const p = game.profile, mine = p.stash.filter(LIFT_SUBS[sub].lists);
  const V = stashView(mine, { sort: 'type' }, game.hubPage || 0);
  game.hubPage = V.page;
  const arrow = (delta, label, disabled) => `<button type="button" data-act="page" data-id="${delta}" aria-label="${t(label)}" title="${t(label)}" ${disabled ? 'disabled' : ''}>${delta < 0 ? '‹' : '›'}</button>`;
  const count = V.total ? t('{first}–{last} of {count} items', { first: V.page * STASH_PAGE + 1, last: V.page * STASH_PAGE + V.items.length, count: V.total }) : t('{count} items', { count: 0 });
  const pager = `<div class="pager"><span class="shelfCount">${count}</span>${V.pages > 1 ? `${arrow(-1, 'Previous page', V.page === 0)}<span aria-live="polite">${t('Page {page} of {pages}', { page: V.page + 1, pages: V.pages })}</span>${arrow(1, 'Next page', V.page === V.pages - 1)}` : ''}</div>`;
  const none = { pack: 'No field pack or medkit in the warehouse. Buy them below.', gear: 'Nothing identified on the shelf. The Lab processes sealed pieces.', drone: 'No insurance drone in stock. Buy one below.' }[sub];
  return `${pager}<div class="grid shelfGrid" data-filter-kind="${sub}">${V.items.map((i) => cell(game, i)).join('') || `<div class="empty" style="grid-column:1/-1">${t(none)}</div>`}</div>`;
}
const carrySlot = (game, it, art, label) => `<div class="carrySlot">${it ? cell(game, it, { equipped: true, carry: true }) : `<div class="cell empty">${icon(art)}</div>`}<span class="slotName">${upper(label)}</span></div>`;
function shop(p, rows) {
  return `<h3 class="sub">${t('QUICK BUY')}</h3>${hubTutorialActive(p) ? `<p>${t('Purchases open after the training checklist.')}</p>` : ''}<div class="liftShop">${rows}</div>
    <div class="empty">${t('Every purchase goes to the warehouse as an item, the same as at the COUNTER.')}</div>`;
}
function packSub(game) {
  const p = game.profile, sum = loadoutSummary(p);
  return `<h3 class="sub">${t('BAG BAR')}</h3><div class="bagBar">${p.bags.map((it) => carrySlot(game, it, 'pack', 'Bag')).join('')}</div>
    <div class="statline"><span>${t('Field pack')}</span><span>${sum.pack}</span></div>
    ${p.bags.some(Boolean) ? '' : `<div class="empty">${t('An empty bag slot deploys the Issue Field Pack.')}</div>`}${p.packNotice ? `<p>${t(p.packNotice)}</p>` : ''}
    <div class="deployKit">${departureBagHtml(departureBag(p), game.hud.tips)}</div>
    <h3 class="sub">${t('Medical stock')}</h3><p>${sum.meds}</p>${medOrderRows(p)}
    ${shop(p, packWares(p) + medWares(p))}`;
}
function gearSub(game) {
  const p = game.profile;
  const rows = SLOTS.map((s) => {
    const it = p.equipped[s];
    if (!it) return `<div class="kitRow miss"><div class="cell empty">${icon('slot_' + s)}</div><div class="kitFacts"><b>${t(SLOT_LABEL[s])}</b>${segs(0, 10, 'cond low')}</div></div>`;
    const c = it.starter ? 100 : condition(it), low = !it.starter && wearMul(it) < 1, cost = it.starter ? 0 : repairCost(it), note = it.starter ? '' : wearNote(it);
    return `<div class="kitRow${low ? ' low' : ''}">${cell(game, it, { equipped: true, carry: true })}<div class="kitFacts"><b style="color:${itemColour(it)}">${itemName(it)}</b>
      <small>${t(SLOT_LABEL[s])} · ${t('Condition {cond}/100', { cond: c })}${note ? ` · ${note}` : ''}</small>${segs(Math.round(c / 10), 10, `cond${low ? ' low' : ''}`)}</div>
      ${cost ? `<button class="small" data-act="repair" data-uid="${it.uid}" ${p.cash >= cost ? '' : 'disabled'}>${t('REPAIR')} · ${cost}¤</button>` : ''}</div>`;
  }).join('');
  return `<h3 class="sub">${t('KIT CONDITION')}</h3>${rows}<div class="statline"><span>${t('Gear Rating')}</span><span>${totalRating(p)}</span></div>
    <div class="empty" style="margin-top:4px">${t('Each deployment wears worn pieces; dying wears them more. Repair here or at the Armory.')}</div>`;
}
function droneSub(game) {
  const p = game.profile, on = deployedDrone(p), D = on && DRONES[on];
  const bay = D ? `<div class="bayGrid"><div class="packGrid" style="--w:${D.w};--h:${D.h}">${'<div class="slot"></div>'.repeat(D.w * D.h)}</div><small>${t('Bay {w}x{h} · returns up to {credits} Credits', { w: D.w, h: D.h, credits: D.credits })}</small></div>` : '';
  return `<h3 class="sub">${t('Insurance drone')}</h3><div class="bagBar">${carrySlot(game, p.bay, 'drone_case', 'Drone bay')}</div>${bay}
    <div class="empty" style="margin-top:6px">${t('One drone per deployment. If you die it lifts what fits its bay and is spent; after an extraction it comes back unused.')}</div>
    ${shop(p, droneWares(p))}`;
}
function loadoutTab(game) {
  if (!LIFT_SUBS[game.liftSub]) game.liftSub = 'pack';
  const sub = game.liftSub;
  const tabs = Object.entries(LIFT_SUBS).map(([id, S]) => `<button type="button" class="small tab${id === sub ? ' on' : ''}" role="tab" aria-selected="${id === sub}" data-act="liftSub" data-id="${id}">${icon(S.art)}${t(S.title)}</button>`).join('');
  const body = sub === 'pack' ? packSub(game) : sub === 'gear' ? gearSub(game) : droneSub(game);
  return col('WAREHOUSE', `${liftShelf(game, sub)}<div class="stashDetail">${detail(game, 'elevator')}</div>`, 'liftStore')
    + `<div class="stCol liftKit"><div class="tabs" role="tablist">${tabs}</div><div class="box" role="tabpanel">${body}</div></div>`;
}

// ---- 3 MISSIONS ----
function missionsTab(game) {
  const p = game.profile, O = ensureOps(p);
  const board = hubTutorialActive(p) ? `<div class="empty">${t("Command's contract board opens when the checklist is done.")}</div>` : operationsBoard(p);
  return col('OPERATIONS', board)
    + col('SECTOR INTEL', `${sectorList(p)}${O.lair ? '' : `<div class="empty" style="margin-top:6px">${t('Survey Old Town and collect three Power Cells to speed the Threefold Return. The inner seal still needs fittings or a spindle fix.')}</div>`}`, 'narrow');
}

// The deployment's mode (t361u; copy paced in t367u): the next mainline beat, or free
// exploration. Two flat cards, the chosen one lit. The lines under them say, in this order:
// what the next lesson is, what it asks, what it pays, how guided it is, and what stays quiet.
// An older save that has never chosen gets a one-time notice above the cards.
function modePick(p) {
  const mode = deployMode(p), cur = currentBeat(p), first = mode === 'first';
  const card = (id, title, sub, sel, locked) => `<button type="button" class="tierCard${sel ? ' sel' : ''}${locked ? ' locked' : ''}" data-act="mode" data-id="${id}" aria-pressed="${sel}"${locked ? ' aria-disabled="true"' : ''}><b>${t(title)}</b><small>${sub}</small></button>`;
  const beat = cur ? t('Beat {n}/{total} · {name}', { n: cur.n, total: MAINLINE_TOTAL, name: t(cur.beat.name) }) : t('All lessons done');
  const lines = mode === 'explore'
    ? [cur ? t('Everything in the district is live from the start: no lesson, no markers. The mainline waits at the {name} whenever you want it.', { name: t(cur.beat.name) })
      : t('You have finished the mainline. Everything in the district is live from the start.')]
    : [`<b>${first ? t('First deployment') : t('Next lesson: {name}', { name: t(cur.beat.name) })}</b>`, t(cur.beat.action), t('You earn: {payoff}', { payoff: t(cur.beat.payoff) }),
      ...(first ? [] : [t(stageNote(p)), t('The rest of the district stays quiet until you have the lesson.')])];
  const intro = p.mainline?.intro && !first
    ? `<div class="modeNote"><b>${t('NEW · MAINLINE')}</b> ${t('Your save carries over. The mainline is a short run of lessons, one district event per deployment, starting with the Supply Drop. Know the district already? Pick Free exploration; you can switch back here any time.')}</div>` : '';
  return `<h3 class="sub">${t('MODE')}</h3>${intro}<div class="tierCards modeCards" role="group" aria-label="${t('MODE')}">${card('mainline', 'MAINLINE', beat, mode !== 'explore', !cur)}${card('explore', 'FREE EXPLORATION', first ? t('Opens after the first deployment') : t('Everything live, no lessons'), mode === 'explore', first)}</div><div class="empty modeLines">${lines.join('<br>')}</div>`;
}

// ---- 4 SUMMARY: the manifest drawn as plates; a missing piece is drawn struck through ----
function summaryTab(game) {
  const p = game.profile, gaps = liftGaps(p), find = (id) => gaps.find((g) => g.id === id);
  const { pack, paidMeds, drone } = raidLoadout(p), bag = departureBag(p), cap = medCapacity(p), ready = ISSUED_MEDS + paidMeds.length;
  const it = cleanItinerary(p.itinerary), c = CLASSES[p.classId], O = ensureOps(p);
  const tile = (id, title, art, value, miss, tab, sub = '') => `<button type="button" class="manTile${miss ? (miss.level === 'block' ? ' miss block' : ' advisory') : ''}" data-act="liftTab" data-id="${tab}" data-i="${sub}" data-tile="${id}"${miss ? ` data-miss="${miss.id}"` : ''} aria-label="${t(title)}${value ? `: ${value}` : ''}">
      <span class="manHead">${upper(title)}</span><span class="manArt">${art}</span><span class="manVal">${value}</span></button>`;
  const tier = `<span class="tierBadge">${tierNumeral(p.tier)}</span>`;
  const route = `<span class="manMaps">${districtSvg(it.first, 'first', { small: true })}${districtSvg(it.far, 'far', { small: true })}</span>`;
  const pk = bag.pack, grid = `<span class="manPack" style="--w:${pk.w};--h:${pk.h}">${icon(itemArt(pk))}</span>`;
  const pips = `<span class="manPips">${bag.pockets.map((m) => m ? `<i style="--rar:${itemColour(m)}"></i>` : '<i class="none"></i>').join('')}</span>`;
  const bay = drone ? icon('drone_' + drone) : icon('drone_case');
  const worn = `<span class="manKit">${SLOTS.map((s) => {
    const g = p.equipped[s], low = g && !g.starter && wearMul(g) < 1;
    return `<span class="${!g ? 'none' : low ? 'low' : ''}" style="--c:${g ? (g.starter ? 100 : condition(g)) : 0}%">${icon('slot_' + s)}</span>`;
  }).join('')}</span>`;
  const kitMiss = gaps.find((g) => g.id === 'waist' || g.id.startsWith('wear-'));
  const ops = `<span class="manOps">${Array.from({ length: OPS.HOLD }, (_, i) => `<i class="${i < heldCount(p) ? 'on' : ''}"></i>`).join('')}</span>`;
  const tiles = [
    tile('tier', 'THREAT TIER', tier, '', find('tier'), 'route'),
    tile('route', 'DEPARTURE', route, '', null, 'route'),
    tile('class', 'CLASS', `<span class="sig" style="color:${c.css}">${classArt(p.classId)}</span>`, upper(c.name), null, 'route'),
    tile('pack', 'Field pack', grid, t('{pack} · {cells} cells', {pack:itemName(pk), cells:packCells(pk)}), find('pack'), 'loadout', 'pack'),
    tile('meds', 'Medkits', pips, `${t('{count} issued', {count:ISSUED_MEDS})} · ${ready}/${cap}`, find('meds'), 'loadout', 'pack'),
    tile('kit', 'KIT CONDITION', worn, `${totalRating(p)}`, kitMiss, 'loadout', 'gear'),
    tile('drone', 'Insurance drone', bay, drone ? `${DRONES[drone].w}×${DRONES[drone].h}` : t('Uninsured'), null, 'loadout', 'drone'),
    tile('ops', 'OPERATIONS', ops, `${heldCount(p)}/${OPS.HOLD}`, null, 'missions'),
  ].join('');
  // The gaps again, as their pictures alone, so the eye finds them first.
  const art = { tier, pack: icon('pack'), meds: icon('medkit'), waist: icon('slot_waist'), drone: icon('drone_case') };
  const strip = gaps.length ? gaps.map((g) => `<button type="button" class="gapMark ${g.level}" data-act="liftTab" data-id="${g.tab}" data-i="${g.sub || ''}" data-gap="${g.id}" aria-label="${t(g.level === 'block' ? 'Needed before deployment' : g.id === 'waist' ? 'No belt equipped' : 'Worn equipment')}">${g.level === 'advisory' ? t(g.slot ? 'Worn equipment' : 'No belt equipped') : ''}${g.slot ? icon('slot_' + g.slot) : art[g.id]}</button>`).join('')
    : `<span class="gapMark ok" aria-label="${t('Nothing missing')}">✓</span>`;
  const go = hubReady(p);
  return `<div class="stCol liftSummary"><h3>${t('DEPLOYMENT')} · ${itineraryLabel(p)}</h3><div class="box">
      ${modePick(p)}
      <div class="gapStrip">${strip}</div>
      <div class="manifest">${tiles}</div>
      <div class="acts"><button class="primary deploy${go ? ' pulse' : ''}" data-act="deploy" ${go ? '' : 'disabled'}>${t('DEPLOY')}</button></div>
    </div></div>`;
}

// The lift's panel body: the step strip, the open step and its back / next controls.
export function elevatorBody(game) {
  if (!LIFT_TABS[game.liftTab]) game.liftTab = 'route';
  const tab = game.liftTab, gaps = liftGaps(game.profile);
  const body = tab === 'route' ? routeTab(game) : tab === 'loadout' ? loadoutTab(game) : tab === 'missions' ? missionsTab(game) : summaryTab(game);
  return `${stepStrip(game, gaps)}${body}${stepNav(tab)}`;
}

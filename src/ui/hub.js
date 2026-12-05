// Title, hub station panels and debrief screens (docs 16 and 19). The hub is a hall walked
// in 3D (sim/hubworld.js); each member of staff opens one panel: equipment slots, a paged
// shelf with filters, item tooltips, and a detail panel for the selected item that repeats
// the comparison, so touch users get it without hover. Panels that spend a resource show
// its stock (doc 12).

import { icon, itemArt } from './icons.js';
import { playUiMotion, cancelUiMotion } from './choreography.js';
import {
  CLASSES, CLASS_IDS, RARITY, SLOTS, SLOT_LABEL, SLOT_BASE, GEAR_AFFIXES, packAllowed, ZONES, enhanceCost, REROLL_CASH, REROLL_SAMPLES,
  PROCESS_SAMPLES, gearRating, ASPECTS, DRONES, CREDIT_CASH, CARRY_FREE_KG, LATENTS,
} from '../sim/data.js';
import { pocketCapacity, MEDS } from '../sim/meds.js';
import { itemColour, itemQty, itemQuality } from '../sim/items.js';
import { packAll, dims } from '../sim/pack.js';
import { loadoutSummary, counterWares } from './loadout.js';
import { pieceFacts } from './bag.js';
import { installShortLift, refocusLiftEntry } from './elevator-short.js';
import { elevatorBody, LIFT_TABS, LIFT_SUBS } from './elevator.js';
import { isShortTouch, watchShortTouch, inspectSheet, stationEntry } from './short-sheet.js';
import { historyBody, historyDetail } from './history.js';
import { affixRange, slotBaseValue, gearStats, sealedBid, sealedView, issuePack, worth, condition, wearMul, repairCost } from '../sim/loot.js';
import { compareGear } from '../sim/compare.js';
import { itemName, message, t, upper } from '../i18n/index.js';
import { askOnce, confirmPress, disarmConfirm } from './confirm.js';
import { prologueResumeLabel } from './prologue-flow.js';
import { K } from './pending-keys.js';
import {
  totalRating, saveLoadout, useLoadout, sellItem, processItem, equipItem, unequipItem, removeWaist, enhanceItem, eligibleAffixes, rerollAffix, setClass, setTier, setItinerary, buyItem, orderMed,
  resolveLift, salePrice, repairItem,
  hubChecklist, canStartHubTraining, startHubTraining, endHubTraining, hubTutorialActive, syncHubTutorial, setTree, trainingState, trainPoint, resetTraining, deployment, prologueFinished,
} from '../sim/profile.js';
import { wardReturnHTML } from './ward-return.js';
import { chapterMode, chooseChapterMode } from '../sim/chapter-track.js';
import { mainlineDebrief } from '../sim/mainline-track.js';
import {
  classLevel, operatorLevel, TREE_NODES, treeLastLevel, treeTake, treeRefund, treeSpent, branchSpent, treeBudget,
  APTITUDES, PRIMARY, TRAIN_LEVELS, trainingBase, trainingStats,
} from '../sim/progress.js';
import { CLASS_TREES, FIELD_PATTERNS, branchGate } from '../sim/skill-data.js';
import { OPS, ensureOps, acceptContract, abandonContract, sectorEffects, contractTitle, contractTask, rewardParts, heldCount, securedCount, SECTORS } from '../sim/contracts.js';
import { describeNode } from '../sim/skill-build.js';
import { counterForCause } from '../sim/bestiary.js';

const screen = () => document.getElementById('screen');
// Focus on the panels (G7; hud-layout: one control focused on open, and kept across a redraw).
// focusKey names the focused control by its data attributes; refocus finds it in new markup.
const focusedHere = () => { const el = globalThis.document?.activeElement; return el && screen()?.contains?.(el) ? el : null; };
export function focusKey(el) {
  const d = el?.dataset;
  if (!d) return null;
  if (d.filter) return `[data-filter="${d.filter}"]`;
  if (!d.act) return null;
  return `[data-act="${d.act}"]${['id', 'uid', 'i'].map((k) => (d[k] ? `[data-${k}="${d[k]}"]` : '')).join('')}`;
}
function focusFirst(...selectors) {
  for (const s of selectors) {
    const el = s && screen()?.querySelector?.(s);
    if (el && !el.disabled) { el.focus?.({ preventScroll: true }); return el; }
  }
  return null;
}
// What a panel focuses when it opens: its first enabled control, else its way out.
// A destructive control (abandon a contract, reset the profile) is never the default.
const FIRST_CONTROL = '.stCols button:not(:disabled):not(.danger):not([data-act="abandon"]), .stCols select, .stCols [tabindex="0"]';
const slotArt = (slot) => icon('slot_' + slot);
// A class is signed with the art of its M1.
const classArt = (id) => icon(CLASSES[id].skills[0].behavior);
const fmtAffix = (a) => `+${a.v}${GEAR_AFFIXES[a.k].unit} ${t(GEAR_AFFIXES[a.k].label)}`;
const fmtNum = (v, unit) => v.toFixed(unit === '/s' ? 2 : 1);
const fmtBase = (it, v = slotBaseValue(it)) => v === null ? '' : `+${fmtNum(v, SLOT_BASE[it.slot].unit)}${SLOT_BASE[it.slot].unit} ${t(SLOT_BASE[it.slot].label)}`;
const fmtClock = (h) => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const fmtRow = (v, unit) => unit === '%' ? `${v.toFixed(1)}%` : unit === 's' ? `${v.toFixed(2)} s` : unit ? `${v.toFixed(2)} ${unit}` : `${Math.round(v)}`;
// Starting layout: four rows of five at the counter.
export const STASH_PAGE = 20;
// Class level and its progress (doc 64, Package 7).
export const levelText = (L) => (L.max ? t('Level {level} (max)', { level: L.level }) : t('Level {level} · {xp}/{need} XP', { level: L.level, xp: L.xp, need: L.need }));

// Condition and what it costs in play (doc 63): shown on the doll, in the detail panel, before
// deployment and at debrief.
export function wearNote(it) {
  const m = wearMul(it);
  return m < 1 ? t('base stat x{mul}', { mul: m }) : '';
}
function wearLine(it) {
  if (it.kind !== 'gear' || it.starter || it.unid) return '';
  const c = condition(it), note = wearNote(it);
  return `<div class="aff"><span class="${note ? 'down' : ''}">${t('Condition {cond}/100', { cond: c })}${note ? ` · ${note}` : ''}</span></div>`;
}
// Before deployment: every worn piece below full repair, and what it will cost in the raid.
export function kitCondition(p) {
  const rows = SLOTS.map((s) => p.equipped[s]).filter((it) => it && !it.starter && condition(it) < 100);
  if (!rows.length) return `<div class="empty">${t('Worn kit in full repair.')}</div>`;
  return rows.map((it) => `<div class="statline"><span>${t(SLOT_LABEL[it.slot])} · ${itemName(it)}</span><span class="${wearNote(it) ? 'down' : ''}">${condition(it)}/100${wearNote(it) ? ` · ${wearNote(it)}` : ''}</span></div>`).join('')
    + `<div class="empty" style="margin-top:4px">${t('Each deployment wears worn pieces; dying wears them more. Repair at the Armory.')}</div>`;
}

// The stash as shown (doc 38): filters apply across every page, then the page is sliced. A sealed
// piece's slot is unknown, so a slot filter never lists it, and sorting reads visible facts only.
export function stashView(stash, f = {}, page = 0) {
  const { slot = 'all', state = 'all', quality = 'all' } = f;
  const list = stash.filter((it) => {
    const gear = it.kind === 'gear', sealed = (gear || it.kind === 'drone') && it.unid;
    const kindFilter = { salvage: 'loot', packs: 'pack', drones: 'drone', meds: 'med' }[slot];
    if (kindFilter ? it.kind !== kindFilter : slot !== 'all' && (!gear || sealed || it.slot !== slot)) return false;
    if (state === 'sealed' ? !sealed : state === 'identified' && (!gear || sealed)) return false;
    return quality === 'all' || itemQuality(it) === Number(quality);
  });
  const rank = (it) => (it.kind === 'gear' ? (it.unid ? 1 : 0) : ({ pack: 2, drone: 3, med: 4 })[it.kind] ?? 5);
  // Stash entries are appended on return; newest means most recently shelved.
  if (f.sort === 'newest') list.reverse();
  else list.sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) : 0)
    || (b.rarity ?? 0) - (a.rarity ?? 0) || (b.ilvl ?? 0) - (a.ilvl ?? 0) || salePrice(b) - salePrice(a));
  const pages = Math.max(1, Math.ceil(list.length / STASH_PAGE)), pg = Math.max(0, Math.min(pages - 1, page));
  return { items: list.slice(pg * STASH_PAGE, (pg + 1) * STASH_PAGE), all: list, page: pg, pages, total: list.length };
}

// An identified piece against the worn one in its slot, same class, no raid buffs: the rows
// that change, with units, then the rules gained and lost. Never one score (docs 26, 63).
export function compareHtml(p, it) {
  const C = it.kind === 'gear' && !it.unid ? compareGear(p.classId, p.equipped, it, deployment(p)) : null;
  if (!C || (C.worn && C.worn.uid === it.uid)) return '';
  const head = t('If worn instead of {item} · {class} as trained, no raid buffs', { item: C.worn ? itemName(C.worn) : t('nothing'), class: t(CLASSES[p.classId].name) });
  const rows = C.rows.map((r) => {
    const better = r.low ? r.to < r.from : r.to > r.from;
    return `<div class="tipStat"><span>${t(r.label)}</span><span>${fmtRow(r.from, r.unit)} → <b class="${better ? 'up' : 'down'}">${fmtRow(r.to, r.unit)}</b></span></div>`;
  }).join('');
  const rule = (id, sign) => `<div class="cmpRule ${sign === '+' ? 'up' : 'down'}">${sign} ✦ ${t(ASPECTS[id].name)}: ${t(ASPECTS[id].desc)}</div>`;
  const power = (id, sign) => `<div class="cmpRule ${sign === '+' ? 'up' : 'down'}">${sign} ❖ ${t(LATENTS[id].name)}: ${t(LATENTS[id].desc)}. ${t(LATENTS[id].cost)}.</div>`;
  const rules = C.gained.map((id) => rule(id, '+')).join('') + C.lost.map((id) => rule(id, '−')).join('') + C.latentGained.map((id) => power(id, '+')).join('') + C.latentLost.map((id) => power(id, '−')).join('');
  return `<div class="tipCmp cmp">${head}${rows || rules ? `${rows}${rules}` : `<div class="tipBody">${t('No stat or rule changes')}</div>`}</div>`;
}

// Replacing markup detaches a plate; it does not cancel its Web Animation. Cancel the
// old sheet and any nested sale offer before a redraw or a handoff to another screen.
const screenMotion = new Set();
function enterPlate(plate, recipe = 'panel', options) {
  if (!plate) return;
  screenMotion.add(plate);
  playUiMotion(plate, recipe, options);
}
function replaceScreen(html) {
  for (const plate of screenMotion) cancelUiMotion(plate);
  screenMotion.clear();
  screen().innerHTML = html;
}
export function clearScreen() { replaceScreen(''); screen().oncontextmenu = null; }

// Deploy with the selected mode and kit, or visit the hall without consuming a prologue
// checkpoint. A player who explicitly skips the prologue still confirms that permanent choice.
const prologueAction = p => p.tutorial.prologue == null ? t('BEGIN PROLOGUE') : t('CONTINUE PROLOGUE');
export const focusTitleAction = () => focusFirst('[data-act="deploy"]', '[data-act="hub"]');
export function showTitle(game) {
  const p = game.profile, fresh = !prologueFinished(p), saved = fresh && p.tutorial.prologue != null;
  const resumeAt = saved ? prologueResumeLabel(p) : '';
  const opening = !screen().querySelector?.('.title');
  replaceScreen(`
  <div class="title" data-ui-mode="Persuade">
    <div class="titleIntro"><h1>${t('MIMIC PROTOCOL')}</h1>
    <div class="tag">${t('EXTRACTION · SURVIVAL · ROGUELITE')}</div>
    <div class="rule"></div>
    <details class="titleBrief" data-ui-mode="Read"><summary>${t('Field notes')}</summary><p>${t('An alien vessel hangs in high orbit. Mimics walk among the crowd and only your sense rig can see them. The link works both ways: when you see them, they see you. Search the city, outlast the horde, and extract alive.')}</p></details></div>
    <div class="titleActions">
      ${p.pendingLift ? '' : `<button class="primary" data-act="deploy">${t('DEPLOY')} · ${t(chapterMode(p) === 'explore' ? 'FREE EXPLORATION' : 'MAINLINE')}</button>`}
      <button data-act="hub">${t('COMMAND HUB')}</button>
      ${fresh ? `<button data-act="begin">${prologueAction(p)}</button>` : ''}
      ${fresh ? `<button data-act="skip">${t('SKIP PROLOGUE')}</button>` : `<button data-act="replay">${t('REPLAY PROLOGUE')}</button>`}
      ${saved ? `<button data-act="restart">${t('RESTART PROLOGUE')}</button>` : ''}
      <button data-act="range">${t('Practice range')}</button>
      <button data-act="settings">${t('SETTINGS')}</button>
    </div>
    ${resumeAt ? `<div class="resumeAt">${resumeAt}</div>` : ''}
    <div class="foot"><span class="touchOnly">${t(K.touchTitleHelp)}</span><span class="keyDesktop">${t('WASD move · mouse aim · LMB / RMB / Shift / R skills · C scan · E interact · V camera')}</span></div>
  </div>`);
  if (opening) enterPlate(screen().firstElementChild);
  focusTitleAction();
  // SKIP PROLOGUE asks once more (mode-shell, ui/confirm.js): the first press relabels it.
  const skip = screen().querySelector?.('[data-act="skip"]');
  if (skip) askOnce(skip, {
    label: () => t('SKIP PROLOGUE'),
    armed: () => t('Press again to confirm: {action}', { action: message('SKIP PROLOGUE') }),
    fire: () => { game.audio.start(); game.skipPrologue(); },
  });
  screen().onclick = (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act || act === 'skip') return;
    game.audio.start();
    if (act === 'deploy') game.startRaid();
    if (act === 'hub') game.openHub();
    if (act === 'begin') game.startPrologue();
    if (act === 'restart') game.restartPrologue();
    if (act === 'replay') game.startPrologue({ replay: true });
    if (act === 'range') game.configureRange();
    if (act === 'settings') game.openSettings();
  };
}

// A stripped public view has no recoverable slot or roll. Show only known facts;
// the same inspection is available on hover and in the selected item's detail.
function unknownSlotTip(it) {
  return `<div class="tipName">${itemName(it)}</div><div class="tipType">${t('Unknown equipment slot')}</div>
    <div class="tipBody">${t('Item Power {power}', { power: it.ilvl })} · ${t('Sells to the Quartermaster.')}</div>
    <div class="tipFoot"><span>${t('Sell value')}</span><span>${salePrice(it)}¤</span></div>`;
}

// Tooltip body for any item, with the comparison against the worn piece for identified gear.
export function itemTip(p, it, equipped = false) {
  if (it.kind === 'loot') {
    return `<div class="tipName">${itemName(it)}</div><div class="tipType">${t('Salvage')}</div><div class="tipBody">${t('Sells to the Quartermaster.')}</div><div class="tipFoot"><span>${t('Sell value')}</span><span>${it.value}¤</span></div>`;
  }
  if (it.kind === 'med') return `<div class="tipName" style="color:${itemColour(it)}">${itemName(it)} ×${itemQty(it)}</div><div class="tipType">${medInfo(it)}</div><div class="tipBody">${t('Two Standards are issued each raid. Bought doses stay here until deployed. All deployed kits expire at raid end, even on extraction; no resale, refund or drone recovery.')}</div>`;
  if (it.kind === 'drone' && !it.unid) return `<div class="tipName">${itemName(it)}</div><div class="tipType">${droneInfo(it)}</div><div class="tipBody">${t('One drone per deployment. If you die it lifts what fits its bay and is spent; after an extraction it comes back unused.')}</div><div class="tipFoot"><span>${t('Sell value')}</span><span>${it.value || 0}¤</span></div>`;
  if (it.kind === 'drone') return `<div class="tipName">${itemName(it)}</div><div class="tipType">${t('Sealed cargo · 2x2')}</div><div class="tipBody">${t('An insurance drone in its case. The Lab opens it for a later deployment; it never insures the trip it was found on.')}</div><div class="tipFoot"><span>${t('Process')} ${PROCESS_SAMPLES}⬢</span><span>${it.value}¤</span></div>`;
  if (it.kind === 'pack') return `<div class="tipName">${itemName(it)}</div><div class="tipType">${packInfo(it)}</div><div class="tipBody">${t('A field pack is carried, not worn. It drops on death.')}</div><div class="tipFoot"><span>${t('Sell value')}</span><span>${it.value || 0}¤</span></div>`;
  const col = RARITY[it.rarity].css;
  // Sealed: quality, Item Power, footprint, weight and the public bid. No slot, name, Prime,
  // Aspect, affix, stored value or comparison until Process (doc 63).
  if (it.unid) {
    return `<div class="tipName" style="color:${col}">${itemName(it)}</div><div class="tipType">${sealedInfo(it)}</div>
      <div class="tipBody">${t('Tainted Mimic gear. The Containment Lab must process it before it can be worn.')}</div><div class="tipFoot"><span>${t('Process')} ${PROCESS_SAMPLES}⬢</span><span>${t('Sealed bid')} ${sealedBid(it)}¤</span></div>`;
  }
  if (!SLOTS.includes(it.slot)) return unknownSlotTip(it);
  const cmp = equipped ? '' : compareHtml(p, it);
  return `<div class="tipName" style="color:${col}">${itemName(it)}${it.enh ? ` +${it.enh}` : ''}</div>
    <div class="tipType">${it.prime ? `<span style="color:#ffc23d">${t('Prime')}</span> ` : ''}${gearInfo(it)}</div>
    <div class="tipBase">${fmtBase(it)}</div>
    ${it.affixes.map((a) => `<div class="tipAff">${fmtAffix(a)}</div>`).join('') || `<div class="tipBody" style="color:#71868e">${t('No affixes')}</div>`}
    ${it.aspect ? `<div class="tipCmp"><b style="color:#ffb347">✦ ${t(ASPECTS[it.aspect].name)}</b><br>${t(ASPECTS[it.aspect].desc)}</div>` : ''}
    ${it.latent ? `<div class="tipCmp"><b style="color:#ff7a5c">❖ ${t('Latent Power')}: ${t(LATENTS[it.latent].name)}</b><br>${t(LATENTS[it.latent].desc)}<br><span style="color:#c98a7a">${t(LATENTS[it.latent].cost)}</span></div>` : ''}
    ${cmp}
    <div class="tipFoot"><span>${t('Gear Rating')} ${gearRating(it).toFixed(1)}</span><span>${salePrice(it)}¤</span></div>`;
}

function sealedInfo(it) {
  const v = sealedView(it);
  return t('Item Power {power} · {w}x{h} cells · {kg} kg', { power: v.ilvl, w: v.w, h: v.h, kg: v.kg });
}

function medInfo(it) {
  const M = MEDS[it.quality];
  return `${t(RARITY[M.rarity].name)} · ${t('{count} in stock', { count: itemQty(it) })} · +${Math.round(M.heal * 100)}% · ${t('{seconds}s', { seconds: M.time })}`;
}
function droneInfo(it) {
  const D = DRONES[it.drone];
  return t('Bay {w}x{h} · returns up to {credits} Credits', { w: D.w, h: D.h, credits: D.credits });
}

function packInfo(it) {
  return t('Field pack · {w}x{h} cells · {kg} kg empty', { w: it.w, h: it.h, kg: it.kg });
}

function gearInfo(it) {
  const info = t('{rarity} {slot} · Item Power {power}', { rarity: t(RARITY[it.rarity].name), slot: t(SLOT_LABEL[it.slot]), power: it.ilvl });
  return it.slot === 'waist' ? `${info} · ${t('{count} quick pockets', { count: pocketCapacity(it.rarity) })}` : info;
}

export function cell(game, it, opts = {}) {
  const p = game.profile, tips = game.hud.tips;
  // An empty worn slot is its own faded picture over its slot name.
  if (!it) return `<div class="cell empty"${opts.slot ? ` title="${t(SLOT_LABEL[opts.slot])}"` : ''}>${opts.slot ? `${slotArt(opts.slot)}<span class="slotName">${upper(SLOT_LABEL[opts.slot])}</span>` : ''}</div>`;
  if (opts.row) {
    const value = opts.slot ? t(SLOT_LABEL[opts.slot]) : it.kind === 'med' ? `×${itemQty(it)}` : `${salePrice(it)}¤`;
    return `<button type="button" class="stationItem" data-act="select" data-uid="${it.uid}" aria-haspopup="dialog" style="--rar:${itemColour(it)}"><b>${itemName(it)}</b><span>${value}</span></button>`;
  }
  tips[`it-${it.uid}`] = itemTip(p, it, opts.equipped);
  // No upgrade arrow: a single score hides what would change (doc 26).
  const gear = it.kind === 'gear', col = itemColour(it);
  // A sealed piece shows its own picture under a hazard corner; its label still says Sealed.
  const sealed = (gear || it.kind === 'drone') && it.unid;
  const label = gear ? t(it.unid ? 'Sealed' : SLOTS.includes(it.slot) ? SLOT_LABEL[it.slot] : 'Unknown equipment slot') : it.kind === 'drone' && it.unid ? t('Drone case')
    : it.kind === 'med' ? `${t(MEDS[it.quality].label)} ×${itemQty(it)}`
    : it.name === 'Black-Market Chips' ? t('Chips') : itemName(it);
  return `<button type="button" class="cell${game.hubSel === it.uid ? ' sel' : ''}${sealed ? ' sealed' : ''}" data-act="select" data-uid="${it.uid}" data-tip="it-${it.uid}" aria-label="${itemName(it)}${gear ? ` · ${t('Item Power {power}', { power: it.ilvl })}` : ''}" aria-pressed="${game.hubSel === it.uid}" style="--rar:${col}">
    ${icon(itemArt(it))}${it.enh && !it.unid ? `<span class="lv">+${it.enh}</span>` : ''}${it.prime && !it.unid ? '<span class="tag">P</span>' : ''}
    ${opts.equipped && !opts.carry && !it.starter ? `<span class="cond${wearMul(it) < 1 ? ' low' : ''}" style="--c:${condition(it)}%"></span>` : ''}
    ${opts.slot ? `<span class="slotName">${upper(SLOT_LABEL[opts.slot])}</span>` : `<span class="cellLabel">${label}</span>`}</button>`;
}

// The selected piece and what this station can do with it. A verb another station owns is
// named, not offered: the Lab does not sell and the Quartermaster does not enhance.
export function detail(game, station = null) {
  const p = game.profile, uid = game.hubSel, verbs = station ? PANEL[station].verbs || [] : ['equip', 'enhance', 'reroll', 'repair', 'process', 'sell'];
  const can = (v) => verbs.includes(v);
  const elsewhere = (text) => `<div class="empty" style="margin-top:8px">${t(text)}</div>`;
  const free = hubTutorialActive(p), fee = (cost) => free ? t('FREE') : cost;
  let it = p.stash.find((i) => i.uid === uid), equipped = false;
  if (!it) { it = [...SLOTS.map((s) => p.equipped[s]), ...p.bags, p.bay].find((i) => i && i.uid === uid); equipped = !!it; }
  if (!it) {
    const instruction = station === 'armory' ? 'Select a piece to wear, enhance, reroll or repair it.' : station === 'lab' ? 'Select a sealed piece to process it.' : station === 'elevator' ? 'Select a warehouse item to fit it for this deployment.' : 'Select an item to inspect it.';
    const shortcut = station === 'armory' || station === 'elevator' ? 'Right-click a shelf piece to wear it.' : station === 'lab' ? 'Right-click to process it.' : 'Right-click gear to review an offer.';
    return `<div class="empty">${t(instruction)} <span class="keyDesktop">${t(shortcut)}</span></div>`;
  }
  if (it.kind === 'loot') return `<div class="detail"><div class="nm">${itemName(it)}</div><div class="meta">${t('Salvage')}</div><div class="acts">${can('sell') ? `<button data-act="sell" data-uid="${it.uid}">${t('SELL')} ${it.value}¤</button>` : ''}</div></div>`;
  // A fitted bag or drone comes off at the Armory; one on the shelf is fitted there or sold.
  const fitButtons = (fit, allowed = true) => `${!can('equip') ? '' : fit ? `<button data-act="unequip" data-uid="${it.uid}">${t('REMOVE')}</button>`
    : `<button class="primary" data-act="equip" data-uid="${it.uid}" ${allowed ? '' : 'disabled'}>${t('EQUIP')}</button>`}${fit || !can('sell') ? '' : `<button data-act="sell" data-uid="${it.uid}">${t('SELL')} ${it.value || 0}¤</button>`}`;
  const fitNote = can('equip') ? '' : elsewhere('Fit packs and drones at the Armory.');
  if (it.kind === 'med') return `<div class="detail"><div class="nm" style="color:${itemColour(it)}">${itemName(it)} ×${itemQty(it)}</div><div class="meta">${medInfo(it)}</div>
    <div class="tipBody" style="margin:6px 0">${t('Two Standards are issued each raid. Bought doses stay here until deployed. All deployed kits expire at raid end, even on extraction; no resale, refund or drone recovery.')}</div></div>`;
  if (it.kind === 'drone' && !it.unid) return `<div class="detail"><div class="nm">${itemName(it)}</div><div class="meta">${droneInfo(it)}${equipped ? ` · ${t('equipped')}` : ''}</div>
    <div class="acts">${fitButtons(equipped)}</div>${fitNote}</div>`;
  if (it.kind === 'drone') return `<div class="detail"><div class="nm">${itemName(it)}</div><div class="meta">${t('Sealed cargo · 2x2')}</div>
    <div class="tipBody" style="margin:6px 0">${t('Sell the case as it is, or have the Lab open it: the drone joins your stock for a later deployment.')}</div>
    <div class="acts">${can('process') ? `<button class="primary" data-act="process" data-uid="${it.uid}" ${free || p.samples >= PROCESS_SAMPLES ? '' : 'disabled'}>${t('PROCESS')} · ${fee(`${PROCESS_SAMPLES}⬢`)}</button>` : ''}${can('sell') ? `<button data-act="sell" data-uid="${it.uid}">${t('SELL')} ${it.value}¤</button>` : ''}</div>
    ${can('process') ? '' : elsewhere('The Containment Lab opens cases.')}</div>`;
  if (it.kind === 'pack') {
    const allowed = packAllowed(it.pack, p.tier);
    return `<div class="detail"><div class="nm">${itemName(it)}</div><div class="meta">${packInfo(it)}${equipped ? ` · ${t('deploying')}` : ''}</div>
      ${equipped || allowed ? '' : `<div class="meta">${t('Not allowed at the selected tier')}</div>`}
      <div class="acts">${fitButtons(equipped, allowed)}</div>${fitNote}</div>`;
  }
  const col = RARITY[it.rarity].css;
  if (it.unid) {
    return `<div class="detail"><div class="nm" style="color:${col}">${itemName(it)}</div><div class="meta">${sealedInfo(it)} · ${t('Sealed bid')} ${sealedBid(it)}¤</div>
      <div class="tipBody" style="margin:6px 0">${t('Sell it as-is for the bid, or process it to learn what is inside.')}</div>
      <div class="acts">${can('process') ? `<button class="primary" data-act="process" data-uid="${it.uid}" ${free || p.samples >= PROCESS_SAMPLES ? '' : 'disabled'}>${upper('Process')} · ${fee(`${PROCESS_SAMPLES}⬢`)}</button>` : ''}
      ${can('sell') ? `<button data-act="sell" data-uid="${it.uid}">${t('SELL SEALED')} ${sealedBid(it)}¤</button>` : ''}</div>
      ${can('process') ? '' : elsewhere('The Containment Lab processes sealed pieces.')}</div>`;
  }
  if (!SLOTS.includes(it.slot)) return `<div class="detail">${unknownSlotTip(it)}
    ${can('sell') && !equipped ? `<div class="acts"><button data-act="sell" data-uid="${it.uid}">${t('SELL')} ${salePrice(it)}¤</button></div>` : ''}</div>`;
  const lvl = it.enh || 0, cost = enhanceCost(lvl), needCore = lvl >= 5;
  const canEnh = lvl < 8 && (free || (p.cash >= cost && (!needCore || p.cores > 0)));
  const canRe = free || (p.cash >= REROLL_CASH && p.samples >= REROLL_SAMPLES);
  const rerollPrice = fee(`${REROLL_CASH} ${t('Cash')} + ${REROLL_SAMPLES} ${t('Lab Sample')}`);
  const alternatives = can('reroll') ? eligibleAffixes(it).map(k => {
    const [lo, hi] = affixRange(k, it.ilvl), floor = it.prime ? lo + (hi-lo)*0.9 : lo;
    return `${t(GEAR_AFFIXES[k].label)} ${floor.toFixed(1)}–${hi.toFixed(1)}${GEAR_AFFIXES[k].unit}`;
  }).join(' · ') : '';
  const reroll = (a,i) => `<details class="rerollPreview"><summary>${t('REROLL')} · ${rerollPrice}</summary>
    <p>${t('Replace this line only. Possible replacements:')}</p>${alternatives}<p>${fmtAffix(a)} → ?</p>
    <button class="small" data-act="reroll" data-uid="${it.uid}" data-i="${i}" ${canRe ? '' : 'disabled'}>${t('REROLL')} · ${rerollPrice}</button></details>`;
  return `<div class="detail">
    <div class="nm" style="color:${col}">${itemName(it)}${lvl ? ` +${lvl}` : ''}</div>
    <div class="meta">${gearInfo(it)} · ${t('Gear Rating')} ${gearRating(it).toFixed(1)}${equipped ? ` · ${t('equipped')}` : ''}</div>
    ${!equipped && !can('sell') ? `<div class="meta">${t('Appraised price: {cash} Cash', { cash: salePrice(it) })}</div>` : ''}
    ${wearLine(it)}
    <div class="aff"><span style="color:#fff">${fmtBase(it)}</span></div>
    ${it.aspect ? `<div class="aff"><span style="color:#ffb347">✦ ${t(ASPECTS[it.aspect].name)}: ${t(ASPECTS[it.aspect].desc)}</span></div>` : ''}
    ${it.latent ? `<div class="aff"><span style="color:#ff7a5c">❖ ${t('Latent Power')} · ${t(LATENTS[it.latent].name)}: ${t(LATENTS[it.latent].desc)}. ${t(LATENTS[it.latent].cost)}.</span></div>` : ''}
    ${it.affixes.map((a, i) => `<div class="aff"><span>◆ ${fmtAffix(a)}</span>${can('reroll') ? reroll(a,i) : ''}</div>`).join('')}
    ${equipped ? '' : compareHtml(p, it)}
    <div class="acts">
      ${equipped && it.slot === 'waist' && can('equip') ? `<button data-act="unbelt" data-uid="${it.uid}">${t('REMOVE BELT')}</button>` : ''}
      ${equipped || !can('equip') ? '' : `<button class="primary" data-act="equip" data-uid="${it.uid}">${t('EQUIP')}</button>`}
      ${can('enhance') ? `<button data-act="enhance" data-uid="${it.uid}" ${canEnh ? '' : 'disabled'}>${lvl >= 8 ? t('MAX LEVEL') : `${t('ENHANCE')} +${lvl + 1} · ${fee(`${cost}¤${needCore ? ' ◆' : ''}`)}`}</button>` : ''}
      ${can('repair') && !it.starter && condition(it) < 100 ? `<button data-act="repair" data-uid="${it.uid}" ${p.cash >= repairCost(it) ? '' : 'disabled'}>${t('REPAIR')} · ${repairCost(it)}¤</button>` : ''}
      ${equipped || !can('sell') ? '' : `<button data-act="sell" data-uid="${it.uid}">${t('SELL')} ${salePrice(it)}¤</button>`}
    </div>
    ${station === 'lab' ? elsewhere('Identified. The Armory will fit it; the Quartermaster will buy it.') : station === 'quartermaster' ? elsewhere('The Armory fits, enhances and repairs gear.') : ''}</div>`;
}

// The Quartermaster: the stash stands on the left; the right is a tab strip. COUNTER is the
// one tab today; a later tab adds an entry here and the strip shows it.
const QM_TABS = { counter: { title: 'COUNTER', body: (game) => counterWares(game.profile) } };
function quartermasterTabs(game) {
  if (!QM_TABS[game.qmTab]) game.qmTab = 'counter';
  const tabs = Object.entries(QM_TABS).map(([tab, T]) => `<button class="small tab${tab === game.qmTab ? ' on' : ''}" role="tab" aria-selected="${tab === game.qmTab}" data-act="qmtab" data-id="${tab}">${t(T.title)}</button>`).join('');
  return `<div class="stCol narrow qmTabs"><div class="tabs" role="tablist">${tabs}</div><div class="box" role="tabpanel">${QM_TABS[game.qmTab].body(game)}</div></div>`;
}

// After a death with a drone: pack whole pieces into its bay, seeing only what a sealed piece
// discloses. Cards keep the carried order, never a ranking by hidden rolls (doc 62).
// The cards are buttons (G3; inventory-interaction): a click, a tap, Enter or Space on a focused
// card and the pad's A all reach the same lift. The screen cannot be dismissed, so it opens with
// a card focused, and the drone never leaves with room in its bay unasked: while an unselected
// piece would still fit, CONFIRM asks once more.
export function liftRoomLeft(D, cargo, selUids) {
  const sel = cargo.filter((it) => selUids.includes(it.uid));
  return cargo.filter((it) => !selUids.includes(it.uid) && packAll(D.w, D.h, [...sel, it]));
}
export function showLift(game, note = '') {
  const p = game.profile, L = p.pendingLift;
  if (!L) { clearScreen(); return; }
  const D = DRONES[L.drone], keep = focusKey(focusedHere()), opening = !screen()?.querySelector?.('.liftList');
  game.liftSel = (game.liftSel || []).filter((uid) => L.cargo.some((i) => i.uid === uid));
  game.liftAsk ||= { armedAt: null };
  const sel = L.cargo.filter((i) => game.liftSel.includes(i.uid)), places = packAll(D.w, D.h, sel) || [];
  const room = liftRoomLeft(D, L.cargo, game.liftSel), armed = game.liftAsk.armedAt != null && room.length > 0;
  const cells = Array.from({ length: D.w * D.h }, () => '<div class="slot"></div>').join('');
  const pieces = sel.map((it, k) => {
    const F = pieceFacts(it), at = places[k], [w, h] = dims(it, at.r);
    return `<div class="piece" style="--rar:${F.col};--x:${at.x};--y:${at.y};--pw:${w};--ph:${h}"><span>${F.name}</span></div>`;
  }).join('');
  const cards = L.cargo.map((it) => {
    const F = pieceFacts(it), on = game.liftSel.includes(it.uid);
    return `<button type="button" class="near${on ? ' sel' : ''}" data-act="lift" data-uid="${it.uid}" aria-pressed="${on}" style="--rar:${F.col}"><span>${F.name}<small>${F.facts} · ${F.value}</small></span><b class="${on ? 'up' : 'down'}">${t(on ? 'LIFT' : 'Not in bay')}</b></button>`;
  }).join('');
  const go = message('CONFIRM · LIFT {count}', { count: sel.length });
  game.liftDrawing = true;   // a redraw is not the player moving focus away
  replaceScreen(`<div class="debrief" data-ui-mode="Operate"><div class="modalBox" role="dialog" aria-modal="true" aria-labelledby="liftTitle">
    <h1 class="lose" id="liftTitle">${t('DRONE RECOVERY')}</h1>
    <div class="sub">${t(D.name)} · ${t('Bay {w}x{h} · returns up to {credits} Credits', { w: D.w, h: D.h, credits: D.credits })}</div>
    ${resultCause(p.lastDebrief?.cause)}
    <p>${t('Choose whole pieces for the bay. Confirm to recover your selection. The remaining cargo is lost and the drone is spent.')}</p>
    <div class="lift"><div class="packGrid" style="--w:${D.w};--h:${D.h}">${cells}${pieces}</div><div class="liftList">${cards}</div></div>
    ${note ? `<div class="note" style="margin-top:10px">${t(note)}</div>` : ''}
    ${armed ? `<div class="note liftAsk" role="status" style="margin-top:10px">${t(K.liftRoom, { count: room.length })}</div>` : ''}
    <div class="row"><button class="primary${armed ? ' armed' : ''}" data-act="confirm">${armed ? t('Press again to confirm: {action}', { action: go }) : t(go)}</button></div>
  </div></div>`);
  game.liftDrawing = false;
  if (opening) enterPlate(screen().querySelector?.('.modalBox'));
  const confirm = screen()?.querySelector?.('[data-act="confirm"]');
  // Moving focus away from an armed CONFIRM disarms it (the label returns in place).
  confirm?.addEventListener?.('blur', () => {
    if (game.liftDrawing || !disarmConfirm(game.liftAsk)) return;
    confirm.textContent = t(go); confirm.classList.remove('armed');
    screen().querySelector('.liftAsk')?.remove();
  });
  if (opening) focusFirst('[data-act="lift"]', '[data-act="confirm"]');
  else focusFirst(keep, '[data-act="confirm"]');
  screen().onclick = (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    if (el.dataset.act === 'lift') {
      disarmConfirm(game.liftAsk);
      const uid = el.dataset.uid, i = game.liftSel.indexOf(uid);
      if (i >= 0) { game.liftSel.splice(i, 1); showLift(game); return; }
      const next = L.cargo.filter((it) => game.liftSel.includes(it.uid) || it.uid === uid);
      if (!packAll(D.w, D.h, next)) { showLift(game, 'That piece does not fit the bay with the others'); return; }
      game.liftSel.push(uid);
      showLift(game);
    } else if (el.dataset.act === 'confirm') {
      if (liftRoomLeft(D, L.cargo, game.liftSel).length) {
        const step = confirmPress(game.liftAsk, performance.now());
        if (step !== 'fire') { if (step === 'arm') showLift(game); return; }
      }
      disarmConfirm(game.liftAsk);
      const res = resolveLift(p, game.liftSel);
      if (!res.ok) { showLift(game, res.why); return; }
      game.liftSel = [];
      game.save();
      showDebrief(game, p.lastDebrief);
    }
  };
}

// ---- Command Hub stations (hubworld.js) ----
// The hub is a hall the operator walks; each member of staff opens one plain panel with that
// station's own verbs. The Armory wears, enhances, rerolls and repairs; the Lab processes
// what is sealed; the Quartermaster buys from the stash and sells packs, doses and drones at
// the COUNTER; the Barracks picks the class; the Threat Console keeps the record of every
// deployment; Relay keeps the checklist. The Deployment Lift (ui/elevator.js) is not staffed:
// walking onto it opens every deployment step, from the tier to DEPLOY.
const PANEL = {
  liaison: { title: 'RELAY', steps: [] },
  dispatch: { title: 'THREAT CONSOLE', steps: [] },
  // The lift fits from the warehouse as the Armory does, and repairs in place; it sells nothing.
  elevator: { title: 'DEPLOYMENT LIFT', steps: ['tier'], verbs: ['equip', 'repair'], quick: 'equip', lists: (it) => it.kind !== 'loot' },
  // The Armory fits everything that is fitted: worn gear, bags on the bag bar, a drone in its bay.
  armory: { title: 'ARMORY', steps: ['equip', 'enhance', 'reroll'], verbs: ['equip', 'enhance', 'reroll', 'repair'], quick: 'equip', lists: (it) => ['gear', 'pack', 'drone'].includes(it.kind) && !it.unid },
  lab: { title: 'CONTAINMENT LAB', steps: ['process'], verbs: ['process'], quick: 'process', lists: (it) => (it.kind === 'gear' || it.kind === 'drone') && it.unid },
  quartermaster: { title: 'QUARTERMASTER', steps: ['sell'], verbs: ['sell'], quick: 'sell', lists: () => true },
  barracks: { title: 'BARRACKS', steps: ['class'] },
};
// The station the first-visit checklist sends the operator to next, or null.
export function nextStation(p) {
  if (!hubTutorialActive(p)) return null;
  const next = hubChecklist(p).find((s) => !s.done);
  return next ? Object.keys(PANEL).find((id) => PANEL[id].steps.includes(next.id)) || null : null;
}
const balances = (p) => {
  const guided = hubTutorialActive(p);
  // Each balance is its picture and its number; the name is for hover and screen readers.
  const stock = (key, label, value) => `<span class="res stock" title="${t(label)}" aria-label="${t(label)} ${guided ? '∞' : value}">${icon(key)} <b>${guided ? '∞' : value}</b></span>`;
  const owed = p.cashOwed > 0 ? `<span class="res stock" style="color:#ff9a8f">${t('Cash owed')} <b>${p.cashOwed}</b></span>` : '';
  return stock('cash', 'Cash', p.cash) + owed + stock('sample_vial', 'Lab Samples', p.samples) + stock('boss_core', 'Boss Cores', p.cores);
};
// The strip shown while walking the hall: stock, the operator, and where the checklist points.
export function hubBar(game) {
  const p = game.profile, next = hubTutorialActive(p) ? hubChecklist(p).find((s) => !s.done) : null;
  return `<div class="frameTitle">${t('COMMAND HUB')}</div><div class="hubRes">${balances(p)}</div>
    <div class="hubWho">${t('Operator Lv {level}', operatorLevel(p))} · ${upper(CLASSES[p.classId].name)} · ${t('Tier {tier}', { tier: p.tier })} · ${t('Gear Rating')} ${totalRating(p)}</div>
    <div class="hubNext">${next ? `▶ ${t(next.label)}` : t('Ready. The Deployment Lift is in the north wall.')}</div>
    ${!next && chapterMode(p) === 'explore' ? `<div class="hubOp">${pinnedLine(p)}</div>` : ''}${p.wardNotice ? `<div class="hubOp">${t('Evacuation fine')}: ${t(p.wardNotice)}</div>` : ''}${p.loanNotice ? `<div class="hubOp" style="color:#ff9a8f">${t(p.loanNotice)}</div>` : ''}`;
}

const statLine = (a, b) => `<div class="statline"><span>${t(a)}</span><span>${b}</span></div>`;

// ---- operations: contracts and sector Intel (doc 21; sim/contracts.js) ----
// The story contract Command keeps pinned, as one line for the hall's strip.
function pinnedLine(p) {
  const c = ensureOps(p).active.find((k) => k.pinned) || ensureOps(p).active[0];
  return c ? `${t('Contract')}: ${t(contractTitle(c))} · ${c.have}/${c.need}` : t('Relay has contracts on the board.');
}
function contractRow(p, c, held, compact = false) {
  if (compact) return `<button type="button" class="stationItem opRow" data-act="contractTerms" data-id="${c.id}" aria-haspopup="dialog"><b>${t(contractTitle(c))}</b><span>${held ? `${c.have}/${c.need}` : t(rewardParts(c, p.tier)[0])}</span></button>`;
  return `<div class="opRow${c.pinned ? ' pinned' : held ? ' held' : ''}"><div class="ot"><b>${t(contractTitle(c))}</b><small>${t(contractTask(c))} ${t('Finished contracts pay even if you die. Extract to keep partial progress.')}</small>
      ${held ? `<div class="jm"><i style="width:${Math.round(100 * c.have / c.need)}%"></i></div>` : ''}</div>
    <div class="op">${held ? `${c.have}/${c.need}` : ''}<small>${rewardParts(c, p.tier).map((x) => t(x)).join(' · ')}</small>
      ${c.pinned ? `<small>${t('pinned by Command')}</small>` : held ? `<button class="small" data-act="abandon" data-id="${c.id}">${t('ABANDON')}</button>` : `<button class="small primary" data-act="accept" data-id="${c.id}" ${heldCount(p) >= OPS.HOLD ? 'disabled' : ''}>${t('ACCEPT')}</button>`}</div></div>`;
}
export function operationsBoard(p, compact = false) {
  const O = ensureOps(p);
  return `${O.active.map((c) => contractRow(p, c, true, compact)).join('') || `<div class="empty">${t('No contract held.')}</div>`}
    <h3 class="sub">${t('OFFERED')} <small style="letter-spacing:0;color:var(--dim)">${t('{held} of {max} held · redrawn after each raid', { held: heldCount(p), max: OPS.HOLD })}</small></h3>
    ${O.board.map((c) => contractRow(p, c, false, compact)).join('') || `<div class="empty">${t('Nothing more to offer until the next raid.')}</div>`}`;
}
export function sectorList(p, compact = false) {
  const O = ensureOps(p);
  return `${sectorEffects(p).map((S, i) => compact ? stationEntry(t(S.name), t(S.intel), (S.effects.length ? S.effects : ['Zone colours only. A Survey contract starts here.']).map(e => `<p>${t(e)}</p>`).join(''), `sector-${i}`) : `<div class="sector l${S.level}"><div class="sh"><b><span class="pips">${[1, 2, 3].map((k) => `<i class="${S.level >= k ? 'on' : ''}"></i>`).join('')}</span>${t(S.name)}</b><span class="lv">${t(S.intel)}</span></div>
      ${S.effects.map((e) => `<small>${t(e)}</small>`).join('') || `<small>${t('Zone colours only. A Survey contract starts here.')}</small>`}</div>`).join('')}
    <div class="statline" style="margin-top:8px"><span>${t('Reliquary gate')}</span><span class="${O.lair ? 'up' : 'down'}">${t(O.lair ? 'powered' : 'dark')}</span></div>
    <div class="statline"><span>${t('Sectors secured')}</span><span>${securedCount(p)}/${SECTORS.length}</span></div>`;
}
// The bag bar, beside the worn slots: dedicated bag slots for pack items and the drone bay.
// An empty bag slot deploys the Issue Field Pack; an empty bay deploys without insurance.
function bagBar(game) {
  const p = game.profile;
  const slot = (it, art, label) => `<div class="carrySlot">${it ? cell(game, it, { equipped: true, carry: true }) : `<div class="cell empty">${icon(art)}</div>`}<span class="slotName">${upper(label)}</span></div>`;
  return `<div class="bagBar">${p.bags.map((it) => slot(it, 'pack', 'Bag')).join('')}${slot(p.bay, 'drone_case', 'Drone bay')}</div>
    ${p.bags.some(Boolean) ? '' : `<div class="empty" style="margin-top:4px">${t('An empty bag slot deploys the Issue Field Pack.')}</div>`}`;
}
function operatorSheet(game) {
  const p = game.profile, cls = CLASSES[p.classId];
  return `<div class="doll" style="--cls:${cls.css}">
      ${cell(game, p.equipped.weapon, { equipped: true, slot: 'weapon' })}
      <div class="emblem"><div><div class="sig">${classArt(p.classId)}</div><div class="nm">${upper(cls.name)}</div><div class="gr">${t('Gear Rating')} ${totalRating(p)}</div></div></div>
      ${SLOTS.slice(1).map((s) => cell(game, p.equipped[s], { equipped: true, slot: s })).join('')}
    </div>
    ${bagBar(game)}
    <div style="margin-top:26px">${operatorStats(p)}</div>`;
}
function operatorStats(p) {
  const cls = CLASSES[p.classId], st = gearStats(p.equipped);
  return `${statLine('Health', Math.round((cls.hp + trainingStats(p.classId, p.classes[p.classId].train).direct.hp) * (1 + st.hp / 100)))}${statLine('Damage', `+${st.dmg.toFixed(1)}%`)}${statLine('Skill damage', `+${st.skill.toFixed(1)}%`)}
      ${statLine('Attack speed', `+${st.aspd.toFixed(1)}%`)}${statLine('Critical chance', `${(5 + st.crit).toFixed(1)}%`)}${statLine('Damage reduction', `${(cls.dr * 100 + st.dr).toFixed(1)}%`)}
      ${statLine('Cooldown reduction', `${st.cdr.toFixed(1)}%`)}${statLine('Move speed', `+${st.move.toFixed(1)}%`)}${statLine('Health regen', `${st.regen.toFixed(2)}/s`)}${statLine('Credits', `+${st.credits.toFixed(1)}%`)}`;
}
// A station's shelf: the part of the stash it deals in, paged, with the filters that apply.
function shelf(game, id, compact = false) {
  const p = game.profile, S = PANEL[id], mine = p.stash.filter(S.lists);
  game.hubFilter ||= { slot: 'all', state: 'all', quality: 'all' };
  const f = id === 'lab' ? { sort: game.hubFilter.sort, slot: 'all', state: 'all', quality: 'all' } : id === 'armory' ? { ...game.hubFilter, state: 'all', slot: ['salvage', 'meds'].includes(game.hubFilter.slot) ? 'all' : game.hubFilter.slot } : game.hubFilter;
  const V = stashView(mine, f, game.hubPage || 0);
  game.hubPage = V.page;
  const opt = (k, v, label) => `<option value="${v}" ${f[k] === v ? 'selected' : ''}>${t(label)}</option>`;
  const sort = `<select data-filter="sort" aria-label="${t('Sort order')}">${opt('sort', 'type', 'By type')}${opt('sort', 'newest', 'Newest first')}</select>`;
  const filters = !mine.length ? '' : `<div class="filters">${id === 'lab' ? '' : `
    <select data-filter="slot" aria-label="${t('Slot')}">${opt('slot', 'all', 'All slots')}${SLOTS.map((s) => opt('slot', s, SLOT_LABEL[s])).join('')}${opt('slot', 'packs', 'Packs') + opt('slot', 'drones', 'Drones')}${id === 'armory' ? '' : opt('slot', 'meds', 'Medkits') + opt('slot', 'salvage', 'Salvage')}</select>
    ${id === 'armory' ? '' : `<select data-filter="state" aria-label="${t('State')}">${opt('state', 'all', 'All states')}${opt('state', 'sealed', 'Sealed')}${opt('state', 'identified', 'Identified')}</select>`}
    <select data-filter="quality" aria-label="${t('Quality')}">${opt('quality', 'all', 'Any quality')}${RARITY.map((r, i) => opt('quality', String(i), r.name)).join('')}</select>`}${sort}</div>`;
  const arrow = (delta, label, disabled) => `<button type="button" data-act="page" data-id="${delta}" aria-label="${t(label)}" title="${t(label)}" ${disabled ? 'disabled' : ''}>${delta < 0 ? '‹' : '›'}</button>`;
  const pages = t('Page {page} of {pages}', { page: V.page + 1, pages: V.pages });
  const count = V.total ? t('{first}–{last} of {count} items', {
    first: V.page * STASH_PAGE + 1, last: V.page * STASH_PAGE + V.items.length, count: V.total,
  }) : t('{count} items', { count: 0 });
  const stock = V.total === mine.length ? '' : `<small>${t('{total} on shelf', { total: mine.length })}</small>`;
  const pager = `<div class="pager"><span class="shelfCount">${count}${stock}</span>${V.pages > 1 ? `${arrow(-1, 'Previous page', V.page === 0)}<span aria-live="polite">${pages}</span>${arrow(1, 'Next page', V.page === V.pages - 1)}` : ''}</div>`;
  const none = id === 'armory' ? 'Nothing identified on the shelf. The Lab processes sealed pieces.' : id === 'lab' ? 'Nothing sealed to process. Extract with Mimic gear.' : 'The stash is empty. Extract with loot to fill it.';
  const loot = p.stash.filter((i) => i.kind === 'loot'), lootValue = loot.reduce((a, i) => a + i.value, 0);
  return `${compact && filters ? stationEntry(t('Slot'), t('Sort order'), filters, 'filters') : filters}${pager}<div class="grid shelfGrid">${V.items.map((i) => cell(game, i, { row: compact })).join('')}${mine.length ? (V.total ? '' : `<div class="empty" style="grid-column:1/-1">${t('Nothing matches these filters.')}</div>`) : `<div class="empty" style="grid-column:1/-1">${t(none)}</div>`}</div>
    ${id === 'quartermaster' && loot.length > 1 ? `<div style="text-align:right;margin-top:8px"><button class="small" data-act="sellall">${t('SELL ALL SALVAGE')} · ${lootValue}¤</button></div>` : ''}`;
}

function stationColumns(game, id, compact, col) {
  const p = game.profile, guided = hubTutorialActive(p), checklist = hubChecklist(p), next = checklist.find((s) => !s.done);
  switch (id) {
    case 'armory': if (compact) {
      col('IDENTIFIED GEAR', shelf(game, id, true));
      const kit = SLOTS.filter(s => p.equipped[s]).map(s => cell(game, p.equipped[s], { row: true, slot: s }));
      col('OPERATOR', [...kit, ...[...p.bags, p.bay].filter(Boolean).map(it => cell(game, it, { row: true })),
        stationEntry(t('OPERATOR'), t('Gear Rating') + ' ' + totalRating(p), operatorStats(p), 'operator')].join(''));
      return '';
    } return col('OPERATOR', operatorSheet(game), 'narrow') + col('IDENTIFIED GEAR', shelf(game, id), 'gearShelf') + col('WORKBENCH', detail(game, id), 'narrow');
    case 'lab': return col('SEALED', shelf(game, id)) + col('ANALYSIS', detail(game, id), 'narrow');
    // Keep the sale detail with its shelf; the other tabs belong to the shop.
    case 'quartermaster': if (compact) return col('STASH', shelf(game, id, true)) + col('COUNTER', counterWares(p, true));
      return col('STASH', `<div class="qmBrowse">${shelf(game, id)}</div><div class="stashDetail">${detail(game, id)}</div>`, 'qmStash') + quartermasterTabs(game);
    case 'barracks': {
      game.hud.tips = game.hud.tips || {};
      const classes = CLASS_IDS.map((cid) => {
        const c = CLASSES[cid], L = classLevel(p.classes[cid].xp);
        game.hud.tips[`cls-${cid}`] = `<div class="tipName" style="color:${c.css}">${t(c.name)}</div><div class="tipType">${t(c.role)} · ${t('{hp} health', { hp: c.hp })}</div><div class="tipBody">${t(c.blurb)}</div>${c.skills.map((s) => `<div class="tipCmp"><b style="color:#a9d3dc">${s.key}</b> ${t(s.name)}${s.params.cd ? ` · ${t('{seconds}s', { seconds: s.params.cd })}` : ''}<br><span style="color:#98adb3">${t(s.desc)}</span></div>`).join('')}`;
        if (compact) return stationEntry(t(c.name), (p.classId === cid ? '◆ ' : '') + levelText(L), `${game.hud.tips[`cls-${cid}`]}<div class="acts"><button class="primary" data-act="class" data-id="${cid}" aria-pressed="${p.classId === cid}">${t('CLASS')} · ${t(c.name)}</button></div>`, cid);
        return `<button type="button" class="cls${p.classId === cid ? ' sel' : ''}" style="color:${c.css}" data-act="class" data-id="${cid}" data-tip="cls-${cid}" aria-pressed="${p.classId === cid}"><span class="sig">${classArt(cid)}</span><span><span class="nm">${upper(c.name)}</span><span class="rl">${t(c.role)}</span></span>
          <span class="lvl">${levelText(L)}<span class="xpbar"><i style="width:${L.max ? 100 : Math.round(100 * L.xp / L.need)}%"></i></span></span></button>`;
      }).join('');
      const c = CLASSES[p.classId];
      const classActions = `<div class="acts"><button data-act="bestiary">${t('Monster bestiary')}</button><button data-act="range">${t('Practice range')}</button><button data-act="${prologueFinished(p) ? 'replay' : 'prologue'}">${prologueFinished(p) ? t('REPLAY PROLOGUE') : prologueAction(p)}</button></div>`;
      if (compact) return col('CLASS', classes) + col('SELECTED', barracksSummary(p, true) + classActions)
        + col('SERVICE RECORD', stationEntry(t('SERVICE RECORD'), t('Operator Lv {level}', operatorLevel(p)), servicePanel(p), 'service'));
      return col('CLASS', classes) + col('SELECTED', `<div class="tipName" style="color:${c.css}">${upper(c.name)}</div><div class="tipType">${t(c.role)} · ${t('{hp} health', { hp: c.hp })}</div><div class="tipBody">${t(c.blurb)}</div>
        ${c.skills.map((s) => `<div class="statline"><span><b>${s.key}</b> ${t(s.name)}</span><span>${s.params.cd ? t('{seconds}s', { seconds: s.params.cd }) : ''}</span></div>`).join('')}
        ${barracksSummary(p)}${classActions}`) + col('SERVICE RECORD', servicePanel(p), 'narrow');
    }
    // The Threat Console is the deployment record only; the lift holds every deployment step.
    case 'dispatch': return historyBody(game, compact ? col : null);
    case 'elevator': return elevatorBody(game);
    default: {
      const d = p.lastDebrief;
      const record = col('RECORD', `${statLine('Raids', p.stats.raids)}${statLine('Extractions', p.stats.extractions)}${statLine('Mimics killed', p.stats.kills)}${statLine('Elites killed', p.stats.elites)}
        ${statLine('Matron kills', p.stats.bossKills)}${statLine('Best haul', p.stats.bestValue)}
        ${d && d.mode !== 'tutorial' ? statLine('Last raid', t('{outcome} at {time}', { outcome: t(d.outcome), time: fmtClock(d.clock) })) : ''}
        <div class="acts">${canStartHubTraining(p) ? `<button data-act="startTraining">${t('Start training checklist')}</button>` : ''}<button data-act="settings">${t('SETTINGS')}</button><button class="danger" data-act="reset">${t('RESET PROFILE')}</button></div>`, 'narrow');
      const services = !guided || p.tutorial.workshopEntry ? col('OPERATIONS', operationsBoard(p, compact)) + col('SECTOR INTEL', sectorList(p, compact), 'narrow') : '';
      if (!guided) return services + record;
      const list = checklist.map((s) => `<div class="check${s.done ? ' done' : s === next ? ' next' : ''}">${s.done ? '◆' : s === next ? '▶' : '◇'} ${t(s.label)}</div>`).join('');
      const terms = `<p>${p.tutorial.workshopEntry ? t('Leave or deploy to restore your original kit and funds. Finishing keeps fitted training gear and returns the funds you brought in. Training sales expire. If you finish, sales of your own items are kept.') : t('Training credit ends when you leave training or deploy.')}</p>`;
      const training = compact ? stationEntry(t('FIRST VISIT'), `${checklist.filter(s => s.done).length}/${checklist.length}`, terms + list, 'checklist') : terms + list;
      return col('FIRST VISIT', `${training}<div class="acts"><button data-act="endTraining">${t('Leave training checklist')}</button></div>`) + services + record;
    }
  }
}

// Desktop renders the columns together; a short station renders only the selected list.
function stationBody(game, id, compact = false) {
  const panes = [];
  const full = stationColumns(game, id, compact, (title, html, cls = '') => {
    if (!compact) return `<div class="stCol ${cls}"><h3>${t(title)}</h3><div class="box">${html}</div></div>`;
    panes.push({ title, html }); return '';
  });
  if (!compact) return full;
  const keys = { 'IDENTIFIED GEAR': 'shelf', OPERATOR: 'worn', STASH: 'shelf', COUNTER: 'counter', CLASS: 'classes', SELECTED: 'tree', 'SERVICE RECORD': 'service', RECORD: 'record', 'ALL DEPLOYMENTS': 'history', OPERATIONS: 'contracts', 'SECTOR INTEL': 'sectors', 'FIRST VISIT': 'training' };
  const chosen = panes.find(x => keys[x.title] === game.stationPane) || panes.find(x => x.title === 'FIRST VISIT') || panes.find(x => x.title === 'OPERATIONS') || panes[0];
  game.stationPane = keys[chosen.title];
  return `<nav class="stationPanes" aria-label="${t(PANEL[id].title)}">${panes.map(x => `<button type="button" data-act="stationPane" data-id="${keys[x.title]}" aria-pressed="${x === chosen}">${t(x.title)}</button>`).join('')}</nav><section class="stationList" aria-label="${t(chosen.title)}">${chosen.html}</section>`;
}

export function closeStation(game) {
  clearScreen();
  document.getElementById('tooltip').classList.add('hidden');
  game.hubPanel = null;
  if (game.onHubChange) game.onHubChange();
}

export function showStation(game, id, note = '', initialSelection = null) {
  const p = game.profile, S = PANEL[id] || PANEL.liaison, guided = hubTutorialActive(p), next = guided ? hubChecklist(p).find((s) => !s.done) : null;
  if (!PANEL[id]) id = 'liaison';
  const opening = game.hubPanel !== id, find = (selector) => screen().querySelector?.(selector);
  // A panel shown fresh (or again from the Barracks tree) focuses its first control; a redraw
  // keeps the focused control.
  const fresh = opening || game.hubView !== 'station', keep = fresh ? null : focusKey(focusedHere());
  const responsive = ['liaison', 'quartermaster', 'armory', 'barracks', 'dispatch', 'elevator'].includes(id);
  const compact = responsive && id !== 'elevator' && isShortTouch();
  if (fresh) game.stationPane = initialSelection && Object.values(p.equipped).some(it => it?.uid === initialSelection) ? 'worn' : null;
  const scroll = fresh ? 0 : find('.stationBox')?.scrollTop || 0;
  if (opening) { game.hubPage = 0; game.hubSel = initialSelection; }
  game.hubPanel = id; game.hubView = 'station';
  // Past the lift's first step, Escape steps back (escape.js liftBack), so BACK carries the Esc hint.
  const liftStepped = id === 'elevator' && !!game.liftTab && game.liftTab !== 'route';
  game.hud.tips = {};
  replaceScreen(`
  <div class="station" data-ui-mode="${id === 'dispatch' ? 'Read' : 'Operate'}"><div class="modalBox stationBox${next && S.steps.includes(next.id) ? ' guide' : ''}" data-station="${id}"${compact ? ' data-short-station' : ''}>
    <h2><span>${t(S.title)}</span><small>${balances(p)}</small></h2>
    ${note ? `<div class="note">${t(note)}</div>` : ''}
    ${next && S.steps.includes(next.id) ? `<div class="check next">▶ ${t(next.label)}</div>` : ''}
    <div class="stCols">${stationBody(game, id, compact)}</div>
    <div class="row"><button data-act="leave">${t('LEAVE')}${liftStepped ? '' : ' <span class="keyDesktop">· Esc</span>'}</button></div>
    ${id !== 'quartermaster' ? '' : `<dialog class="saleOffer box" data-ui-mode="Operate" aria-labelledby="offerTitle" aria-describedby="offerItem offerPower offerPrice">
      <h3 id="offerTitle"></h3><p id="offerItem"></p><p id="offerPower"></p><p id="offerPrice"></p>
      <div class="acts"><button data-act="cancelOffer">${t('CANCEL')}</button><button class="primary" data-act="acceptOffer">${t('CONFIRM SALE')}</button></div></dialog>`}
  </div></div>`);

  const panel = find('.stationBox'), offer = find('.saleOffer');
  if (id === 'elevator') installShortLift(panel, game, fresh, sub => act('liftSub', null, sub));
  if (responsive) watchShortTouch(panel, () => showStation(game, id));
  if (fresh) enterPlate(panel);
  if (panel) panel.scrollTop = scroll;
  const focus = (selector) => find(selector)?.focus({ preventScroll: true });
  if (compact) focusFirst(keep, '[data-act="stationPane"][aria-pressed="true"]');
  else if (fresh && id === 'elevator') focusFirst('[data-act="deploy"]', '[data-act="leave"]');
  else if (fresh && S.lists) focus('[data-act="page"]:enabled, [data-filter], [data-act="leave"]');
  else if (fresh) focus(`${FIRST_CONTROL}, [data-act="leave"]`);
  else focusFirst(keep, FIRST_CONTROL, '[data-act="leave"]');
  let quote = null;
  if (offer) {
    // Escape dismisses the quote without also leaving the station through the game's input handler.
    offer.onkeydown = (e) => { if (!compact || e.key === 'Escape') e.stopPropagation(); };
    offer.onclose = () => { if (!offer.open) cancelUiMotion(offer); };
  }
  const act = (name, uid, id2, i, from) => {
    const snapshotLesson = !p.tutorial.done && (p.tutorial.workshopEntry || name === 'startTraining');
    let res = null;
    switch (name) {
      case 'stationPane':
        game.stationPane = id2; showStation(game, id); return;
      case 'readStation':
        inspectSheet(panel, from, from.querySelector('b').textContent, from.nextElementSibling.innerHTML); return;
      case 'contractTerms': {
        const o = ensureOps(p), held = o.active.find(c => c.id === id2), c = held || o.board.find(c => c.id === id2);
        if (c) inspectSheet(panel, from, t(contractTitle(c)), contractRow(p, c, !!held));
        return;
      }
      case 'select':
        game.hubSel = uid;
        document.getElementById('tooltip').classList.add('hidden');
        if (compact) {
          const item = [...p.stash, ...Object.values(p.equipped), ...p.bags, p.bay].find(it => it?.uid === uid);
          if (item) inspectSheet(panel, from, itemName(item), detail(game, id));
          return;
        }
        showStation(game, id);
        focus('.cell.sel');
        if (globalThis.matchMedia?.('(max-width: 740px)').matches) find('.detail')?.scrollIntoView({ block: 'nearest' });
        return;
      case 'page':
        game.hubPage += Number(id2); game.hubSel = null;
        document.getElementById('tooltip').classList.add('hidden');
        showStation(game, id);
        (find(`[data-act="page"][data-id="${id2}"]:enabled`) || find('[data-act="page"]:enabled'))?.focus({ preventScroll: true });
        return;
      case 'startTraining': if (!startHubTraining(p)) return; res = { ok: true }; break;
      case 'endTraining': if (!endHubTraining(p)) return; res = { ok: true }; break;
      case 'storeLoadout': res = saveLoadout(p, Number(i)); break;
      case 'useLoadout': res = useLoadout(p, Number(i)); break;
      case 'class': res = setClass(p, id2); break;
      case 'qmtab': game.qmTab = id2; showStation(game, id); return;
      // The lift's steps and its loadout sub-steps; a summary plate may name the sub-step it fixes.
      case 'liftTab':
        if (!LIFT_TABS[id2]) return;
        game.liftTab = id2; if (LIFT_SUBS[i]) game.liftSub = i;
        game.hubSel = null; game.hubPage = 0;
        document.getElementById('tooltip').classList.add('hidden');
        showStation(game, id); find('.stationBox')?.scrollTo?.(0, 0);
        // BACK and NEXT keep the focus on the step controls, so a pad or keyboard walks to DEPLOY.
        if (from?.closest?.('.liftNav')) focusFirst('.liftNav .primary', '[data-act="deploy"]:not(:disabled)', '.liftNav button');
        return;
      case 'liftSub':
        if (!LIFT_SUBS[id2]) return;
        game.liftSub = id2; game.hubSel = null; game.hubPage = 0;
        document.getElementById('tooltip').classList.add('hidden');
        showStation(game, id); focus('[data-lift-sub]'); return;
      case 'hist': game.histSel = Number(id2);
        if (compact) { const h = p.history.find(h => h.n === game.histSel); if (h) inspectSheet(panel, from, t('DEPLOYMENT #{n}', h), historyDetail(h)); }
        else showStation(game, id);
        return;
      // One purchase flow: every ware becomes a stash item.
      case 'buypack': case 'buymed': case 'buydrone':
        res = buyItem(p, { buypack: 'pack', buymed: 'med', buydrone: 'drone' }[name], id2); if (res.ok) game.audio.play('coin'); break;
      case 'order': res = orderMed(p, id2, Number(i)); break;
      case 'unequip': res = unequipItem(p, uid); if (res.ok) game.audio.play('item'); break;
      case 'tier':
        if (chapterMode(p) === 'mainline' && (!hubTutorialActive(p) || p.tutorial.tierPicked || id2 !== '1')) return;
        res = setTier(p, Number(id2)); break;
      case 'mode': res = chooseChapterMode(p, id2); break;
      case 'leg': res = setItinerary(p, id2, i || null); break;
      case 'accept': res = acceptContract(p, id2); if (res.ok) game.audio.play('item'); break;
      case 'abandon': res = abandonContract(p, id2); break;
      case 'sell': {
        const it = p.stash.find((item) => item.uid === uid);
        if (it?.kind === 'gear') {
          quote = { uid, cash: salePrice(it), sealed: !!it.unid };
          find('#offerTitle').textContent = t(quote.sealed ? 'Sell unidentified gear?' : 'Sell identified gear?');
          find('#offerItem').textContent = itemName(it);
          find('#offerPower').textContent = t('Item Power {power}', { power: it.ilvl });
          find('#offerPrice').textContent = t(quote.sealed ? 'Unappraised price: {cash} Cash' : 'Appraised price: {cash} Cash', quote);
          document.getElementById('tooltip').classList.add('hidden');
          offer.showModal();
          enterPlate(offer);
          return;
        }
        res = sellItem(p, uid);
        if (res.ok) game.audio.play('coin');
        break;
      }
      case 'cancelOffer': offer.close(); return;
      case 'acceptOffer':
        if (!quote || !offer.open) return;
        res = sellItem(p, quote.uid, quote);
        offer.close();
        if (res.ok) { game.hubSel = null; game.audio.play('coin'); }
        break;
      case 'sellall': for (const it of p.stash.filter((s) => s.kind === 'loot')) sellItem(p, it.uid); game.audio.play('coin'); res = { ok: true }; break;
      // Process keeps the piece selected: the Lab shows what it turned out to be (doc 63).
      case 'process': res = processItem(p, uid); if (res.ok) { game.audio.play('scan'); game.hubSel = uid; } break;
      case 'equip':
        res = equipItem(p, uid);
        if (res.ok) {
          game.audio.play('deploy');
          if (p.equipped.waist?.uid === uid) game.raid?.setGear(gearStats(p.equipped));
        }
        break;
      case 'unbelt': res = removeWaist(p, uid); if (res.ok) game.raid?.setGear(gearStats(p.equipped)); break;
      case 'enhance': res = enhanceItem(p, uid); if (res.ok) game.audio.play('level'); break;
      case 'reroll': res = rerollAffix(p, uid, Number(i)); if (res.ok) game.audio.play('item'); break;
      case 'repair': res = repairItem(p, uid); if (res.ok) game.audio.play('level'); break;
      case 'deploy': closeStation(game); game.startRaid(); return;
      case 'barracks': game.barracksClass = p.classId; game.treeDrafts = {}; showBarracks(game); return;
      case 'bestiary': game.openBestiary(); return;
      case 'range': game.configureRange(); return;
      case 'prologue': closeStation(game); game.startPrologue(); return;
      case 'replay': closeStation(game); game.startPrologue({ replay: true }); return;   // writes nothing (DESIGN 2.2)
      case 'settings': game.openSettings(); return;
      case 'reset': if (confirm(t('Erase this profile and start over?'))) { closeStation(game); game.resetProfile(); } return;
      case 'leave': closeStation(game); return;
      default: return;
    }
    document.getElementById('tooltip').classList.add('hidden');
    if (res.ok) syncHubTutorial(p);
    const saved = game.save();
    const receipt = snapshotLesson && p.tutorial.done && (saved
      ? message('Training finished. Cash {cash} · Samples {samples}', { cash: p.cash, samples: p.samples })
      : message('Training finished, but the profile could not be saved.'));
    const scroll = (id === 'quartermaster' || id === 'elevator') && screen().querySelector?.('.stationBox')?.scrollTop;
    const trimmed = res.trimmed && t('Waist capacity changed. Excess doses stay in stock. {order}', { order: loadoutSummary(p).meds });
    showStation(game, id, !res.ok ? res.reason || res.why : receipt || trimmed || (name === 'acceptOffer' ? { source: 'Sold for {cash} Cash.', values: res } : ''));
    if (receipt && find('.stationBox')) find('.stationBox').scrollTop = 0;
    else if (scroll && !trimmed && res.ok) screen().querySelector('.stationBox').scrollTop = scroll;
    if (name === 'mode') focusFirst('[data-act="deploy"]');
    else if (id === 'elevator' && find('.shortLift')) refocusLiftEntry(find('.shortLift'), game);
    else if (!compact && S.lists) focus('[data-act="page"]:enabled, [data-filter], [data-act="leave"]');
  };
  if (S.lists && panel) panel.onkeydown = (e) => {
    if (offer?.open || e.altKey || e.ctrlKey || e.metaKey || !['PageUp', 'PageDown'].includes(e.key)) return;
    const delta = e.key === 'PageDown' ? '1' : '-1';
    if (!find(`[data-act="page"][data-id="${delta}"]:enabled`)) return;
    e.preventDefault(); e.stopPropagation();
    act('page', null, delta);
  };
  screen().onclick = (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    act(el.dataset.act, el.dataset.uid, el.dataset.id, el.dataset.i, el);
  };
  screen().onchange = (e) => {
    const k = e.target.dataset?.filter;
    if (!k) return;
    game.hubFilter[k] = e.target.value;
    game.hubPage = 0; game.hubSel = null;
    showStation(game, id);
    focus(compact ? '[data-act="readStation"][data-id="filters"]' : `[data-filter="${k}"]`);
  };
  // Right-click is the station's own quick action: wear at the Armory, process at the Lab,
  // sell at the Quartermaster.
  screen().oncontextmenu = (e) => {
    const el = e.target.closest('.grid [data-uid]');
    if (!el || !S.quick) return;
    const it = p.stash.find((i) => i.uid === el.dataset.uid);
    if (!it) return;
    e.preventDefault();
    if (S.quick !== 'sell') game.hubSel = it.uid;
    act(S.quick, it.uid);
  };
  if (compact && initialSelection) find(`[data-act="select"][data-uid="${initialSelection}"]`)?.click();
}

// ---- Barracks: the class tree (doc 64, Package 7) ----
// The hub's summary for the selected class; the tree itself opens on its own screen.
function servicePanel(p) {
  const L = operatorLevel(p);
  return `<div class="tipName">${t('Operator Lv {level}', L)}</div><div class="tipBody">${t(L.max ? 'Service record complete.' : '{xp}/{need} XP · 100 XP per successful extract.', L)}</div>
    <h3 class="sub">${t('SAVED LOADOUTS')}</h3><div class="empty">${t('Every even operator level opens a slot for a class and its applied tree.')}</div>` +
    Array.from({ length: L.slots }, (_, i) => {
      const s = p.loadouts[i], saved = s && CLASS_IDS.includes(s.classId);
      const nodes = saved && Object.keys(s.tree || {}).filter((id) => TREE_NODES[id]).map((id) => t(TREE_NODES[id].name));
      return `<div class="loadout"><b>${i + 1} · ${saved ? t(CLASSES[s.classId].name) : t('Empty slot')}</b>${saved ? `<small>${nodes.join(' · ') || t('Base kit')}</small>` : ''}
        <div class="acts"><button class="small" data-act="storeLoadout" data-i="${i}">${t(saved ? 'REPLACE' : 'SAVE KIT')}</button>
        ${saved ? `<button class="small" data-act="useLoadout" data-i="${i}">${t('EQUIP KIT')}</button>` : ''}</div></div>`;
    }).join('');
}
function barracksSummary(p, compact = false) {
  const B = treeBudget(p.classes[p.classId], p.classId), S = trainingState(p);
  const facts = `<div class="statline" style="margin-top:6px"><span>${t('Class tree · {class}', { class: t(CLASSES[p.classId].name) })}</span><span>${t('{spent}/{earned} points · {left} unspent', B)}</span></div>
    <div class="statline"><span>${t('Training')}</span><span>${APTITUDES.map((a) => `${t(APT[a].name)} ${S.points[a]}`).join(' · ')}${S.left ? ` · ${t('{count} free', { count: S.left })}` : ''}</span></div>`;
  return (compact ? stationEntry(t(CLASSES[p.classId].name), t('{count} free', {count:B.left}), facts, 'points') : facts) + `
    <div style="text-align:right;margin-top:6px"><button class="small${B.left > 0 || S.left > 0 ? ' pulse' : ''}" data-act="barracks">${t('OPEN CLASS TREE')}</button></div>`;
}
// Numbers on the cards come from the same compile the raid runs: worn gear and training included.
const treeInputs = (p, cid) => ({ gear: gearStats(p.equipped), direct: trainingStats(cid, p.classes[cid].train).direct });

// ---- Barracks: training (docs 52, 54; doc 64 Package 7) ----
// Trained points, what they convert to at deployment, and what worn gear adds to the same line,
// kept apart: a better rifle is not better Handling.
const APT = {
  handling: { name: 'Handling', desc: 'Recovery between aimed basic attacks, and time to search a container by hand.' },
  conditioning: { name: 'Conditioning', desc: 'Health on the class base, and the load carried before it slows you.' },
  systems: { name: 'Systems', desc: 'Time on station for summons, how long Venom lasts, and time to work a terminal.' },
};
const pctOf = (v) => `+${(v * 100).toFixed(1)}%`;
function trainingPanel(p, cid) {
  const S = trainingState(p, cid), base = trainingBase(cid), g = gearStats(p.equipped), D = S.direct, none = t('none');
  // [aptitude, label, from training, from gear]
  const rows = {
    handling: [['Basic attack rate', pctOf(D.m1Rate), `${pctOf(g.aspd / 100)} ${t('attack speed')}`], ['Container search rate', pctOf(D.searchRate), none]],
    conditioning: [['Health', `+${D.hp.toFixed(1)} ${t('on the class base of {hp}', { hp: CLASSES[cid].hp })}`, `${pctOf(g.hp / 100)} ${t('max health')}`],
      ['Free carry', `+${D.freeKg.toFixed(2)} kg (${(CARRY_FREE_KG + D.freeKg).toFixed(2)} kg)`, none]],
    systems: [['Summon duration', pctOf(D.summonDur), none], ['Venom duration', pctOf(D.venomDur), (g.cgain || 0) ? `${pctOf((g.cgain || 0) / 100)} ${t('class resource gain')}` : none],
      ['Terminal hack rate', pctOf(D.terminalRate), none]],
  };
  const apts = APTITUDES.map((a) => `<div class="apt">
      <div class="nh apt">${icon(a)}<b>${t(APT[a].name)}</b>${a === PRIMARY[cid] ? `<span class="kind">${t('primary')}</span>` : ''}<span class="rk">${S.points[a]}</span></div>
      <div class="nd">${t(APT[a].desc)}</div>
      <div class="ns">${t('{base} starting + {assigned} assigned', { base: base[a], assigned: S.train[a] })}</div>
      <div class="na"><button class="small" data-act="train" data-id="${a}" data-i="-1" ${S.train[a] > 0 ? '' : 'disabled'}>−</button><button class="small${S.left > 0 ? ' primary' : ''}" data-act="train" data-id="${a}" data-i="1" ${S.left > 0 ? '' : 'disabled'}>+</button></div>
      <div class="trows"><div class="trow head"><span></span><span>${t('Training')}</span><span>${t('Worn gear')}</span></div>
        ${rows[a].map(([label, from, gear]) => `<div class="trow"><span>${t(label)}</span><span>${from}</span><span>${gear}</span></div>`).join('')}</div>
    </div>`).join('');
  return `<h3 class="trainHead">${t('TRAINING')}</h3>
    <div class="box">
      <div class="treeBar"><span class="res">${t('Free points')} <b>${S.free}</b> ${t('earned')} · <b>${S.assigned}</b> ${t('assigned')} · <b>${S.left}</b> ${t('left')}</span>
        <span>${t('One free point at class levels {levels}; re-assign them here at no cost.', { levels: TRAIN_LEVELS.join(', ') })}</span><span class="sp"></span>
        <button class="danger" data-act="trainReset" ${S.assigned ? '' : 'disabled'}>${t('RESET TRAINING')}</button></div>
      <div class="apts">${apts}</div>
      <div class="empty" style="margin-top:8px">${t('Converted once at deployment: a point is worth less the more an aptitude has, e x n / (1 + 0.1 x (n - 1)). Nothing found in a raid changes training.')}</div>
    </div>`;
}
const sameTree = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);
const KIND = { enh: 'Enhancement', pair: 'Choose one', passive: 'Passive', tactic: 'Field modification' };

// One node: name, what it changes in plain words with compiled numbers, its state (owned,
// available, locked and why) and, for one side of a pair, what taking it gives up.
function nodeCard(cid, draft, id, inputs, points) {
  const n = TREE_NODES[id], rank = draft[id] || 0, take = treeTake(cid, draft, id, points);
  const top = rank >= n.ranks;
  let state, cls;
  if (top) { state = t('Owned'); cls = 'owned'; }
  else if (take.ok && take.swapped) { state = t('Swap: the point moves from {node}', { node: t(TREE_NODES[take.swapped].name) }); cls = 'open'; }
  else if (take.ok) { state = rank ? t('Rank {rank} of {ranks} · next rank costs 1 point', { rank, ranks: n.ranks }) : t('Available · 1 point'); cls = rank ? 'owned part' : 'open'; }
  else { state = `${rank ? `${t('Rank {rank} of {ranks}', { rank, ranks: n.ranks })} · ` : `${t('Locked')}: `}${t(take.why)}`; cls = rank ? 'owned part' : 'locked'; }
  const sib = n.sibling && TREE_NODES[n.sibling];
  const gives = sib ? `<div class="gives">${t('Gives up')} <b>${t(sib.name)}</b>: ${t(describeNode(cid, draft, sib.id, inputs))}</div>` : '';
  const label = take.swapped ? 'SWAP' : rank ? 'NEXT RANK' : 'LEARN';
  return `<div class="node ${cls}">
    <div class="nh"><span class="kind">${t(KIND[n.kind])}</span><b>${t(n.name)}</b>${n.ranks > 1 ? `<span class="rk">${rank}/${n.ranks}</span>` : ''}</div>
    <div class="nd">${t(describeNode(cid, draft, id, inputs))}</div>${gives}
    <div class="ns">${state}</div>
    <div class="na">${top ? '' : `<button class="small${take.ok ? ' primary' : ''}" data-act="take" data-id="${id}" ${take.ok ? '' : 'disabled'}>${t(label)}</button>`}${rank ? `<button class="small" data-act="refund" data-id="${id}">${t('REFUND')}</button>` : ''}</div>
  </div>`;
}

// The whole tree for one class, as a draft: taking, refunding, swapping and resetting change the
// preview only; APPLY validates the draft and saves it, CANCEL drops it. Click or tap.
export function showBarracks(game, note = '') {
  const p = game.profile, fresh = game.hubView !== 'barracks', keep = fresh ? null : focusKey(focusedHere());
  game.hubView = 'barracks';
  game.hud.tips = {};
  const cid = CLASS_IDS.includes(game.barracksClass) ? game.barracksClass : p.classId;
  game.barracksClass = cid;
  game.treeDrafts ||= {};
  const rec = p.classes[cid], saved = rec.tree, draft = (game.treeDrafts[cid] ||= { ...saved });
  const B = treeBudget(rec, cid), spent = treeSpent(draft), inputs = treeInputs(p, cid), changed = !sameTree(saved, draft);
  const L = classLevel(rec.xp), bs = branchSpent(draft);
  const pattern = FIELD_PATTERNS[cid], cost = treeSpent(pattern.tree);
  const diff = [...new Set([...Object.keys(saved), ...Object.keys(draft)])].filter((id) => (saved[id] || 0) !== (draft[id] || 0))
    .map((id) => `${(draft[id] || 0) > (saved[id] || 0) ? '+' : '−'} ${t(TREE_NODES[id].name)}`).join(', ');
  const tabs = CLASS_IDS.map((id) => `<button class="small tab${id === cid ? ' on' : ''}" style="color:${CLASSES[id].css}" data-act="bclass" data-id="${id}">${upper(CLASSES[id].name)} · ${t('Lv {level}', { level: classLevel(p.classes[id].xp).level })}</button>`).join('');
  let earlier = 0;
  const branches = CLASS_TREES[cid].map((b, i) => {
    const gate = branchGate(cid, i), open = earlier >= gate, skill = CLASSES[cid].skills[i];
    const title = `<span class="slot">${icon(skill.behavior)} ${skill.key} · ${t(skill.name)}</span><b>${upper(b.name)}</b>`;
    if (!b.enh && !b.passive && !b.pair?.length && !b.tactics?.length) {
      return `<div class="branch box"><div class="bh">${title}<small>${t('Base kit')}</small></div><p>${t(skill.desc)}</p></div>`;
    }
    const head = `<div class="bh">${title}
      <small>${gate ? t(open ? 'Open: {have} of {need} points spent in earlier branches' : 'Opens at {need} points in earlier branches ({have} spent)', { need: gate, have: earlier }) : t('Open from the start')} · ${t('{count} spent here', { count: bs[i] })}</small></div>`;
    earlier += bs[i];
    const card = (id) => nodeCard(cid, draft, id, inputs, B.earned);
    return `<div class="branch box${open ? '' : ' shut'}">${head}${(b.tactics || []).map((n) => card(n.id)).join('')}${b.enh ? card(b.enh.id) : ''}${b.pair ? `<div class="pair">${card(b.pair[0].id)}<div class="or">${t('or')}</div>${card(b.pair[1].id)}</div>` : ''}${b.passive ? card(b.passive.id) : ''}</div>`;
  }).join('');
  replaceScreen(`
  <div class="hub barracks" data-ui-mode="Operate">
    <div class="hubHead">
      <h1>${t('BARRACKS')}</h1>
      <span class="res" style="color:${CLASSES[cid].css}">${upper(CLASSES[cid].name)}</span><span class="res">${levelText(L)}</span><span class="sp"></span>
      <button class="small" data-act="back">${t('BACK TO HUB')}</button>
    </div>
    <div class="tabs">${tabs}</div>
    ${note ? `<div class="note">${t(note)}</div>` : ''}
    <div class="treeBar box">
      <span class="res">${t('Points')} <b>${B.earned}</b> ${t('earned')} · <b>${spent}</b> ${t('spent')} · <b>${B.earned - spent}</b> ${t('unspent')}</span>
      <span class="${changed ? 'changed' : ''}">${changed ? t('Preview, not applied: {changes}', { changes: diff }) : t('One point per level gained up to level {level}. Changes stay a preview until you apply them; refunds are free.', { level: treeLastLevel(cid) })}</span>
      <span class="sp"></span>
      <button class="primary" data-act="apply" ${changed ? '' : 'disabled'}>${t('APPLY')}</button>
      <button data-act="cancel" ${changed ? '' : 'disabled'}>${t('CANCEL')}</button>
      <button class="danger" data-act="treeReset" ${spent ? '' : 'disabled'}>${t('RESET · {count} POINTS BACK', { count: spent })}</button>
    </div>
    <div class="pattern box"><div><b>${t(pattern.name)}</b> · ${t('{count} tree points', { count: cost })}<small>${t(pattern.desc)}</small></div>
      <button class="small" data-act="pattern" ${B.earned < cost ? 'disabled' : ''}>${t('PREVIEW PATTERN')}</button></div>
    <div class="tree">${branches}</div>
    ${trainingPanel(p, cid)}
  </div>`);
  screen().onchange = null;
  screen().oncontextmenu = null;
  if (fresh) enterPlate(screen().firstElementChild);
  if (fresh) focusFirst('.tabs .tab.on', '[data-act="back"]');
  else focusFirst(keep, '[data-act="back"]');
  screen().onclick = (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const { act, id, i } = el.dataset, drafts = game.treeDrafts;
    let res = { ok: true };
    switch (act) {
      case 'bclass': game.barracksClass = id; break;
      // Training re-assigns at once: it costs nothing and changes no tree.
      case 'train': res = trainPoint(p, cid, id, Number(i)); if (res.ok) game.save(); break;
      case 'trainReset': res = resetTraining(p, cid); if (res.ok) game.save(); break;
      case 'take': res = treeTake(cid, draft, id, B.earned); if (res.ok) { drafts[cid] = res.alloc; game.audio.play('item'); } break;
      case 'refund': res = treeRefund(cid, draft, id, B.earned); if (res.ok) drafts[cid] = res.alloc; break;
      case 'pattern': if (B.earned >= cost) drafts[cid] = { ...pattern.tree }; break;
      case 'treeReset': drafts[cid] = {}; break;
      case 'cancel': drafts[cid] = { ...saved }; break;
      case 'apply':
        res = setTree(p, cid, draft);
        if (res.ok) { drafts[cid] = { ...p.classes[cid].tree }; game.save(); game.audio.play('level'); }
        break;
      case 'back': game.treeDrafts = {}; showStation(game, 'barracks'); return;
      default: return;
    }
    showBarracks(game, res.ok ? '' : res.why);
  };
}

export function keepInView(game, uid) {
  const p = game.profile, f = game.hubFilter;
  if (!stashView(p.stash, f).all.some((i) => i.uid === uid)) f.state = 'all';
  if (!stashView(p.stash, f).all.some((i) => i.uid === uid)) Object.assign(f, { slot: 'all', quality: 'all' });
  const i = stashView(p.stash, f).all.findIndex((x) => x.uid === uid);
  if (i >= 0) game.hubPage = Math.floor(i / STASH_PAGE);
}

// The saved source is a label, never markup. Translate its constituent names where available.
function resultCause(cause) {
  if (typeof cause?.source !== 'string' || !cause.source) return '';
  const label = cause.source.split(/( · | \+ | \(|\))/).map(part => t(part)).join('');
  return `<p class="resultCause">${label.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</p>`;
}

// Only what settlement actually counted. In particular, the lift already reduced lost by
// the chosen pieces. Gross carry value includes things that cannot be lifted or sold.
function resultCargo(d, line) {
  const rows = [];
  const cargo = (count, value) => Number.isFinite(value) ? t('{count} · value {value}', { count, value }) : count;
  if (Number.isFinite(d.lost)) rows.push(line('Cargo lost', cargo(d.lost, d.lostCargoValue)));
  if (Number.isFinite(d.kept)) rows.push(line('Cargo kept', cargo(d.kept, d.keptCargoValue)));
  const win = d.outcome === 'extracted';
  for (const [label, count] of [['Lab Samples', win ? d.samples : d.lostSamples], ['Boss Cores', win ? d.cores : d.lostCores]]) {
    if (count > 0) rows.push(line(label, `${count} ${t(win ? 'kept' : 'lost')}`));
  }
  if (d.expiredMeds > 0) rows.push(line(t('Unused medkits expired'), d.expiredMeds));
  if (d.spentDrone && DRONES[d.spentDrone]) rows.push(line(t('Drone spent'), t(DRONES[d.spentDrone].name)));
  if (d.outcome !== 'extracted') rows.push(line('Worn kit', t('kept')));
  if (d.packStatus && d.packName) rows.push(line(d.packStatus, itemName({ kind: 'pack', name: d.packName })));
  if (d.abandonedPack) rows.push(line('Starting pack left behind', itemName({ kind: 'pack', name: d.abandonedPack })));
  if (d.outcome !== 'extracted' && Number.isFinite(d.credits)) {
    const saved = d.droneCredits || 0;
    rows.push(line('Credits', t('{credits} raid Credits lost', { credits: d.credits - saved })));
    if (saved) rows.push(line('Credits recovered by the drone', `${saved} → +${Math.floor(saved * CREDIT_CASH)}¤`));
  }
  return `<div class="resultCargo">${rows.join('')}</div>`;
}

function nextDebriefAction(p) {
  for (const slot of SLOTS) {
    const it = p.equipped[slot];
    if (!it || it.starter || condition(it) > 25) continue;
    const cost = repairCost(it);
    if (p.cash >= cost) return { uid: it.uid, label: t('Review repair: {slot} · {cost} Cash', { slot: t(SLOT_LABEL[slot]), cost }) };
  }
  // The dummy is always available; monster targets require a filed encounter.
  return { label: `${t('Practice range')} · ${t('FREE')}` };
}

// A Margin Clerk loan is repaid apart from the raid's own payout, and shown apart from it.
const netCash = (d) => d.cashGain - (d.loan ? d.loan.paid : 0) - (d.owedCleared || 0);
function clerkLines(d, line) {
  if (!d.loan && !d.owedCleared) return '';
  const out = [line('Raid payout', `${d.cashGain >= 0 ? '+' : ''}${d.cashGain}¤`)];
  if (d.owedCleared) out.push(line('Earlier Cash owed, cleared', `-${d.owedCleared}¤`, '#e0453f'));
  if (d.loan) {
    out.push(line(t('Margin Clerk loan: {credits} Credits, repaid ×10', { credits: d.loan.principal }), `-${d.loan.paid}¤`, '#e0453f'));
    if (d.loan.outstanding) out.push(line('Margin Clerk', t('{paid} paid, {outstanding} outstanding', d.loan), '#e0453f'));
  }
  return out.join('');
}

// Class experience is kept on any ending: what this raid paid and any level it reached.
function classXpLines(d, line) {
  const x = d.classXp;
  if (!x) return '';
  const parts = t('Raid level +{level} · kills +{kills} · elites +{elites} · boss +{boss} · extraction +{extract}', x) + (x.jobs ? ' · ' + t('jobs +{jobs}', x) : '');
  const up = x.to > x.from;
  return `<h3>${t('{class} EXPERIENCE', { class: upper(CLASSES[d.classId].name) })}</h3>
    ${line('Class experience', `+${x.gain}`, '#9fe')}
    <div class="empty" style="margin:2px 0 4px">${parts}</div>
    ${line('Class level', up ? `${x.from} → ${x.to}` : levelText({ level: x.to, xp: x.xp, need: x.need, max: x.max }), up ? '#ffc23d' : '')}
    ${up ? `<div class="statline"><span style="color:#ffc23d">${t('Level {level} reached', { level: x.to })}</span><span>${x.max ? t('Level {level} (max)', { level: x.to }) : `${x.xp}/${x.need}`}</span></div>` : ''}`;
}

function operationResult(o) {
  if (o.done) return [t('done'), ...(o.reward || []).map(part => t(part))].join(' · ');
  if (!o.kept && o.tried) return t('Partial progress lost: {have}/{need} banked', o);
  const progress = `${o.have}/${o.need}`;
  return o.gained ? `+${o.gained} · ${progress}` : progress;
}

export function showDebrief(game, d) {
  const p = game.profile;
  const opening = !screen().querySelector?.('[data-act="hub"]');
  const win = d.outcome === 'extracted', tut = d.mode === 'tutorial';
  const title = tut ? 'TRAINING COMPLETE' : win ? 'EXTRACTED' : d.outcome === 'curfew' ? 'CURFEW' : d.cause?.kind === 'abandon' ? 'Raid abandoned' : 'KILLED IN ACTION';
  const nextAction = !tut && nextDebriefAction(p), counter = !tut && !win && counterForCause(d.cause);
  const line = (a, b, col = '') => `<div class="statline"><span>${t(a)}</span><span style="${col ? `color:${col}` : ''}">${b}</span></div>`;
  const recovery = `${d.cause?.source === title ? '' : resultCause(d.cause)}${counter ? `<p class="resultCounter">${t(counter)}</p>` : ''}`;
  const followUp = `${nextAction ? `<button data-act="next">${nextAction.label}</button>` : ''}
      ${p.pendingLift ? '' : `<button data-act="explore">${t('DEPLOY')} · ${t('FREE EXPLORATION')}</button>`}`;
  const actions = `<div class="resultActions"><button class="primary" data-act="hub">${t('RETURN TO HUB')}</button>${followUp}</div>`;
  let body, ward;
  if (d.mode === 'chapter') {
    const settlement = resultCargo(d, line) + line('Carried value', d.value) + line('Cash change', `${netCash(d) >= 0 ? '+' : ''}${netCash(d)}¤`)
      + (!win && d.lost > 0 ? `<p>${t('Cargo taken in the ward is not replaced if you lose it. What you leave in a container stays there.')}</p>` : '');
    ward = wardReturnHTML(p, d, title, settlement, recovery, followUp);
  } else if (tut) {
    body = `<p style="line-height:1.55;text-align:center">${t('Relay: "Adequate. You carried out 2 Sealed Data Cases and 1 sealed Rare piece. Report to the hub: sell the cases, process the sealed piece, then gear up for Meridian South."')}</p>`;
  } else {
    const lessons = mainlineDebrief(p, d);
    body = `
      ${line('Survived', t('{minutes}m {seconds}s · exit {time}', { minutes: Math.floor(d.seconds / 60), seconds: Math.floor(d.seconds % 60), time: fmtClock(d.clock) }))}
      ${line('Deepest zone', t(ZONES[d.zmax].label), ZONES[d.zmax].css)}
      ${line('Kills / elites', `${d.kills} / ${d.elites}`)}
      ${d.accessories===undefined?line('Level / run items', `${d.level} / ${d.items??0}`):line(K.bindingSummary,`${d.level} / ${d.accessories} / ${d.unions}`)}
      ${win ? line('Carried value', `${d.value}`, '#ffc23d') : ''}
      ${win ? line(`${t('Extraction Bonus')}  V x (0.05 x ${d.zmax} + 0.25 x ${d.nl.toFixed(2)})`, `+${d.bonus}¤`, '#6fe08a') : ''}
      ${!win && d.lifted?.length && DRONES[d.drone] ? line(t('{drone} lifted', { drone: t(DRONES[d.drone].name) }), d.lifted.map(itemName).join(', ')) : ''}
      ${win ? line(t('Raid Credits converted ({pct}%)', { pct: CREDIT_CASH * 100 }), `${d.credits} → +${d.creditCash}¤`, '#6fe08a') : ''}
      ${d.contracts.map((c) => line(t('Contract: {name}', { name: t(c.label) }), t(c.done ? (win ? 'paid' : 'forfeit') : 'not done'), c.done && win ? '#6fe08a' : '#98adb3')).join('')}
      ${win && d.contractPay ? line('Contract payouts', `+${d.contractPay}¤`, '#6fe08a') : ''}
      ${(d.jobs || []).map((j) => line(t('Job: {name}', { name: t(j.name) }), j.failed ? t('failed') : '★'.repeat(j.stars) + '☆'.repeat(3 - j.stars), j.failed ? '#98adb3' : '#ffd76a')).join('')}
      ${(d.ops || []).map(o => line(t('Operation: {title}', { title: t(o.title) }), operationResult(o), o.done ? '#6fe08a' : o.gained ? '#9fe8ff' : '#98adb3')).join('')}
      ${win && d.exit ? line('Left by', t(d.exit), '#6fe08a') : ''}
      ${d.bossCash ? line('Matron bounty', `+${d.bossCash}¤`, '#6fe08a') : ''}
      ${d.penalty ? line(`${t('Civilian penalty')} (${d.civKills})`, `-${d.penalty}¤`, '#e0453f') : ''}
      ${win && (d.samples || d.cores) ? line('Lab Samples / Boss Cores', `+${d.samples}⬢  +${d.cores}◆`) : ''}
      ${clerkLines(d, line)}
      ${win ? `<div style="margin:10px 0 2px" class="statline"><span>${t('Cash change')}</span><span class="big">${netCash(d) >= 0 ? '+' : ''}${netCash(d)}¤</span></div>` : ''}
      ${(d.wear || []).map((w) => line(t('Wear: {slot}', { slot: t(SLOT_LABEL[w.slot]) }), `${w.from} → ${w.to}${wearNote({ cond: w.to }) ? ` · ${wearNote({ cond: w.to })}` : ''}`, w.to <= 25 ? '#e0453f' : '')).join('')}
      ${line('Gear Rating', `${d.ratingAfter}${p.stash.some((i) => i.kind === 'gear') ? ` · ${t('new gear is waiting in the stash')}` : ''}`)}
      ${d.operatorXp ? line(t('Operator Lv {level}', d.operatorXp), `+${d.operatorXp.gain} XP${d.operatorXp.newSlot ? ` · ${t('Loadout slot unlocked')}` : ''}`) : ''}
      ${classXpLines(d, line)}
      ${lessons.length ? `<h3>${t('NEXT GOALS')}</h3><ul class="goals">${lessons.map(g => `<li>${t(g)}</li>`).join('')}</ul>` : ''}`;
  }
  replaceScreen(ward || `<div class="debrief" data-ui-mode="Persuade"><div class="modalBox">
    <h1 class="${win ? 'win' : 'lose'}">${t(title)}</h1>
    <div class="sub">${tut ? t('TRAINING ANNEX') : `${t('MERIDIAN SOUTH SECTOR')} · ${t('TIER {tier}', { tier: d.tier })} · ${upper(CLASSES[d.classId].name)}`}</div>
    ${tut ? '' : recovery + resultCargo(d, line)}
    ${actions}
    <details class="resultBrief" data-ui-mode="Read"><summary>${t('Field notes')}</summary>${body}</details>
  </div></div>`);
  if (opening) {
    const plate = screen().querySelector?.('.modalBox'), fine = plate?.querySelector('.wardFine');
    enterPlate(plate, fine ? 'reward' : 'panel', { accents: fine ? [fine] : [] });
  }
  // Focused, so a keyboard or pad can leave; a held key cannot (main.js ignores repeats).
  focusFirst('[data-act="hub"]');
  screen().onclick = (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'hub') game.openHub();
    if (act === 'explore') game.startRaid({ explore: true });
    if (act !== 'next' || !nextAction) return;
    game.openHub();
    if (nextAction.uid) {
      showStation(game, 'armory', '', nextAction.uid);
      focusFirst('[data-act="repair"]');
    } else {
      showStation(game, 'barracks');
      focusFirst('[data-act="range"]');
      game.configureRange();
    }
  };
}

import { cardLines, inspectPress, overlapArea, placeCard } from './inspect-card.js';
import { focusables } from './pad.js';
import { accessoryGrid, draftCapLines, discardControls, removableIds, unionIngredients, highlightPair, chargeStrip, accessoryDescription } from './accessories.js';
import { raidBonusArt } from './raid-bonus-art.js';
import { bossTactic } from './boss-readout.js';
import { SENSORS, EFFECTORS, STOCK, ADVANCED } from '../sim/accessory-data.js';
import { allowsRemoval, discardDraft, landing } from '../sim/accessory-draft.js';
// Raid HUD (doc 12). Reads simulation state and events; never writes them, except for
// answering a pending choice through raid.pickChoice and the bag screen's raid.bag* actions.

import { CLASSES, ENEMIES, ZONES, BANDS, ITEMS, RARITY, AFFIXES, TIERS, CHEST, SCAN_COOLDOWN } from '../sim/data.js';
import { overhead } from '../sim/lurkers.js';
import { activeWing, signalLinks } from '../sim/switchyard.js';
import { nextMedkit, medSpec, medSeconds } from '../sim/meds.js';
import { itemColour } from '../sim/items.js';
import { skillResourcePresent } from '../sim/raid.js';
import { CLASS_TREES, CLASS_RESOURCE } from '../sim/skill-data.js';
import { drawGroundLoot, focusedGroundPickup } from './ground-loot.js';
import { scanPaintProgress } from './scan-display.js';
import { HUD_ATLASES, RELAY_AVATAR, icon, drawSignal, drawArt, itemArt, loadArtImages } from './icons.js';
import { assetUrl } from '../asset-source.js';
import { clamp } from '../core/math.js';
import { bodyTop } from '../render/scene.js';
import { lateStreet, TRACE_SECONDS } from '../sim/pressure.js';
import { storeyInfo } from '../sim/stacks.js';
import { exitInfo } from '../sim/jobs.js';
import { CURSES, wagerCost, wagerGuaranteed } from '../sim/events.js';
import { isLocked } from '../sim/locks.js';
import { orderLines } from '../sim/contracts.js';
import { BagScreen } from './bag.js';
import { itemName, message, t, upper } from '../i18n/index.js';
import { DISTRICTS } from '../sim/districts.js';
import { inputHint, mapQuestHTML } from './map-quests.js';
import { filterHTML, siteVisible } from './map-filters.js';
import { knownSites, visibleLinks, hitSite, markerText, pickSite } from './map-sites.js';
import { drawSymbol, clocksHTML, legendHTML, markerStyle, symbolHTML } from './map-symbols.js';
import { siteTimers } from './site-timers.js';
import { toggleAutodrive } from '../sim/vehicle-guide.js';
import { CAR_HP } from '../sim/cars.js';
import { commTarget, extractLabel, nextOrderSite, routeAhead, routeTargets, selectOrderRoute, updateOrderRoutes, setRoute, dropPin } from '../sim/route.js';
import { bindChoiceActivation, choiceKey } from './choice-input.js';
import { showUiPanel } from './panel-motion.js';
import { playUiMotion, cancelUiMotion, cancelUiAccents } from './choreography.js';
import { laneAdd, laneAge, urgentToast } from './toast-lane.js';
import { bindMapTouch } from './map-touch.js';
import { K } from './pending-keys.js';
import { applyFieldSlots, fieldBurstClocks, fieldPressure, nextFieldClock, operationFocus, scanSubject } from './field-layout.js';
import { uiScale } from './ui-scale.js';
import { doorLegendHTML } from './minimap.js';
import { hudModeOf, applyHudMode, clearHudMode } from './hud-modes.js';
import { OPERATOR_GLYPH, queueLine, advanceLine, lineHold, paintRelayBox, readerLines, readerRow } from './speakers.js';
import { fieldLessonHTML, lessonCardHTML, trainingCardHTML, prologueCardHTML, rangeTargetsHTML } from './mode-panels.js';
import { stallView, stallPick, stallAmount, stallBorrow, stallConfirm, stallBack, closeStall, loanText, clerkClock, CLERK } from '../sim/clerk.js';

// Filing appends one receipt to the sightings in this frame. Keep the names before
// the frame is drained; translate when painted, including after a language change.
function toastRenderer(hud, event, events) {
  let text = event.text;
  if (text === 'New field guide in the monster bestiary.') {
    const monsters = events.filter(e => e.t === 'monsterMet').map(e => message(ENEMIES[e.kind].name));
    if (monsters.length) text = message('Field guide · {monsters}', { monsters });
  }
  return () => `${icon(event.icon)} ${inputHint(text, hud.touchMode)}`;
}

function pushNumber(nums, label) {
  nums.push(label);
  if (nums.length > 60) nums.shift();
}

function canvasPoint(canvas, clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  return { x: (clientX - r.left) * canvas.width / r.width, y: (clientY - r.top) * canvas.height / r.height };
}

const $ = (id) => document.getElementById(id);
// Page the existing controls so filtering, following and pad activation keep their owners.
// Only the short touch layout consumes the page marks. Desktop keeps the complete lists.
function bindPhoneMapPages() {
  const work = $('mapPages').parentElement, legend = $('legendTitle').parentElement;
  const pages = { filters: 0, quests: 0 };
  const paged = () => getComputedStyle(work).getPropertyValue('--map-paged').trim() === '1';
  const resetScroll = () => { work.scrollTop = 0; };
  const tip = $('mapTip'), zone = $('mapZoneDetail'), read = $('mapReadTip');
  read.onclick = () => {
    $('mapNoticeBody').textContent = [tip.textContent, $('mapWalk').textContent, zone.textContent].filter(Boolean).join('\n\n');
    $('mapNotice').showModal();
  };
  for (const label of [tip, zone]) label.onclick = () => { if (paged()) read.click(); };
  const labelNotice = () => read.setAttribute('aria-labelledby', tip.textContent ? 'mapDistrict mapTip' : 'mapDistrict mapZoneDetail');
  new MutationObserver(labelNotice).observe(tip, { childList: true });
  function refresh(step = 0) {
    if (!paged()) return;
    const tab = $('mapQuestsTab').checked ? 'quests' : 'filters';
    const groups = [];
    const chunk = (items, n, common = []) => {
      for (let i = 0; i < items.length; i += n) groups.push([...common, ...items.slice(i, i + n)]);
    };
    if (tab === 'filters') chunk([...$('markerFilters').children], 6);
    else {
      // Keep the heading with each objective. Tutorial and chapter copy is a single entry.
      const log = $('mapQuests'), entries = [...log.children];
      if (!entries.some(el => el.matches('.questRow'))) groups.push([log]);
      else {
        let heading = null, lines = [];
        const flush = () => { chunk(lines, 1, [log, ...(heading ? [heading] : [])]); lines = []; };
        for (const el of entries) {
          if (el.matches('h4')) { flush(); heading = el; } else lines.push(el);
        }
        flush();
      }
      const links = $('mapConnections');
      chunk([...links.querySelectorAll('li')], 4, [links]);
      if (!$('chapterMapContracts').hidden) chunk([...$('mapOrders').children], 1, [$('chapterMapContracts')]);
      const routes = $('mapRoutes'), details = routes.parentElement;
      if (!details.open) groups.push([details]);
      else chunk([...routes.querySelectorAll(':scope > .rt, :scope > button')], 2, [details]);
    }
    const page = pages[tab] = clamp(pages[tab] + step, 0, Math.max(0, groups.length - 1));
    const active = new Set(groups[page]);
    for (const el of new Set(groups.flat())) el.toggleAttribute('data-map-away', !active.has(el));
    $('mapPageStatus').textContent = t('Page {page} of {pages}', { page: page + 1, pages: groups.length });
    for (const b of $('mapPages').querySelectorAll('button')) b.disabled = page + Number(b.dataset.step) < 0 || page + Number(b.dataset.step) >= groups.length;
  }
  $('mapPages').onclick = e => {
    const b = e.target.closest('button[data-step]');
    if (b) { refresh(Number(b.dataset.step)); resetScroll(); }
  };
  for (const tab of [$('mapToolsTab'), $('mapQuestsTab')]) tab.onchange = () => { if (paged()) { legend.open = false; refresh(); resetScroll(); } };
  $('mapRoutes').parentElement.addEventListener('toggle', () => { if (paged()) { refresh(); resetScroll(); } });
  // Rotation and switching from pad back to touch can reveal this already-open map.
  new ResizeObserver(() => refresh()).observe($('mapPages'));
  return {
    refresh, paged,
    open() {
      if (!paged()) return;
      pages.filters = pages.quests = 0; legend.open = false;
      $('mapRoutes').parentElement.open = false; resetScroll();
    },
  };
}
// The overlay and these viewport bounds both use CSS pixels.
function lootHudBounds() {
  return ['prompt', 'relay', 'banner', 'skillBar'].map(id => $(id).getBoundingClientRect()).filter(r => r.width && r.height);
}
const routeDistance = r => !r?.path.length || r.parked ? '' : r.arrived ? t('here') :
  t(r.blocked ? '{m} m to door' : r.driving ? '{m} m along guide' : '{m} m on foot', { m: Math.round(r.length) });
const routeReason = r => r?.parked ? t('Route paused until back on foot') : t(r?.reason);
// Cosmetic reticle opening follows confirmed hits; it does not determine weapon accuracy.
const SPREAD_SETTLE_MS = 220, HIT_MARK_MS = 140;
const spreadAt = (burst, now) => burst ? burst.peak * Math.max(0, 1 - (now - burst.at) / SPREAD_SETTLE_MS) : 0;
const SLOT_KEYS = ['LMB', 'RMB', 'SHIFT', 'R'];
const SLOT_IDS = ['m1', 'm2', 's', 'r'];
const fmtClock = (h) => {
  const hh = Math.floor(h) % 24, mm = Math.floor((h - Math.floor(h)) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
};

// Show the item picture and quality; keep the written facts on the public view.
export function searchListHtml(results, touch) {
  if (!results) return '';
  const rows = results.rows.map(({ item, slot, prize, fits }) => `<li style="color:${itemColour(item)}">${icon(itemArt(item, slot))} ${prize ? `<b>${t('High-value find')}</b> · ` : ''}${itemName(item)}${item.kind === 'gear' ? ` · ${t('Item Power {power}', { power: item.ilvl })}` : ''}${!fits ? ` <em>${t('Stays here')}</em>` : ''}</li>`).join('');
  return `<strong>${t(results.name)}</strong><ul>${rows}</ul><small>${t(touch ? K.bagChoosePieces : 'Tab: choose pieces')}</small>`;
}

// How long a new status chip spells out its name before it keeps only its picture.
export const STATUS_NAME_SECONDS = 4;
export function statusChipHtml(name, col, art, readout, named) {
  return `<span class="chip${named ? ' named' : ''}" style="--c:${col}" aria-label="${name}">${icon(art)}${readout && !named ? `<b>${readout}</b>` : ''}<span class="lbl">${name}</span></span>`;
}

function synthesisLine(card) {
  const {s,e}=card.from;
  return t(K.synthStep,{sensor:t(SENSORS[card.sensor].name),effector:t(EFFECTORS[card.effector].name),s,s2:s+card.step,e,e2:e+card.step});
}

function draftView(choice,p,id) {
  const k=choice.cards[id]; if (!k?.category || !choice.draft) return null;
  const site=landing(p,id); if (!site) return null;
  const sensor=!!SENSORS[id], row=p.pairs[site.row], n=site.row+1;
  if (choice.draft.first) return `${accessoryDescription(ITEMS[id], p.classId)}<br><b>${t(sensor?K.firstSensor:K.firstEffector,{n})}</b>`;
  const s=sensor?SENSORS[id]:SENSORS[row.s?.id], e=sensor?EFFECTORS[row.e?.id]:EFFECTORS[id];
  const mate=sensor?e:s;
  const where=site.levels==='up' ? t(k.gain===1?K.levelInPlace:K.levelsInPlace,{n,gain:k.gain}) :
    mate ? t(K.landsWith,{n,name:t(mate.name)}) : t(sensor?K.landsNeedle:K.landsTrickle,{n});
  // Card button keeps MF5 data-inspect; in-flow lines keep MF3 class-weighted short copy.
  return `${accessoryDescription(s || STOCK.stock_trickle, p.classId)}<br>${accessoryDescription(e || STOCK.stock_needle, p.classId)}<br><b>${where}</b>`;
}

const inspectable = '[data-inspect], [data-tip^="bag-"]';
function inspectTarget(node) {
  if (node?.closest?.('[data-bag]')) return null; // A Take button inside a nearby cargo row owns its tap.
  return node?.closest?.(inspectable);
}

function bindInspect(hud) {
  let anchor, mode, hoverKey, dwell, leave, pointerType, mouseFocus=false;
  const tip=hud.tip;
  function hideCard() {
    clearTimeout(leave); leave=null;
    anchor?.removeAttribute('aria-describedby'); anchor=null; mode=null;
    tip.classList.add('hidden'); tip.classList.remove('inspectCard');
  }
  function close() {
    press.cancel(); clearTimeout(dwell); hoverKey=null; hideCard();
  }
  function paint() {
    if (!anchor) return;
    if (!anchor.isConnected || anchor.closest('[inert]') || anchor.checkVisibility?.()===false || !anchor.getClientRects().length) { close(); return; }
    const held=hud.bag?.binding;
    const avoid=held ? [...hud.bag.body.querySelectorAll(`[data-bind="${held.side}"]`)].map(e=>e.getBoundingClientRect()) : [];
    const id=anchor.dataset.inspect, choice=hud.raid?.choice;
    const offer=anchor.matches('.card') && choice?.draft && choice.cards[id];
    const lines=cardLines(id,hud.raid?.player,anchor.dataset.row,offer);
    if (lines.length && stripRow() !== null) lines.push(t(K.stripAdjust));
    const html=lines.length ? lines.map(line=>`<div>${line}</div>`).join('') : hud.tips[anchor.dataset.tip];
    if (!html) { close(); return; }
    const dismiss=mode==='touch' ? `<button type="button" data-close-inspect aria-label="${t('Close')}">×</button>` : '';
    tip.classList.add('inspectCard');
    if (!hud.showTip(anchor,dismiss+html,avoid)) close();
  }
  function open(el, via) {
    if (!el || (el.matches('.chargeCell') && (document.pointerLockElement || hud.root.classList.contains('controlsBlocked')))) return;
    clearTimeout(leave); leave=null;
    anchor?.removeAttribute('aria-describedby'); anchor=el; mode=via;
    el.setAttribute('aria-describedby',tip.id); paint();
  }
  const press=inspectPress(el=>{
    if (!el.isConnected) return;
    if (hud.bag) hud.bag.drag=hud.bag.rigDrag=null;
    open(el,'touch');
  });
  function fieldCell(x,y) {
    if (document.pointerLockElement || hud.root.classList.contains('controlsBlocked') || document.elementFromPoint(x,y)?.id!=='gpu') return null;
    return [...$('itemRow').querySelectorAll('[data-inspect]')].find(el=>{
      const r=el.getBoundingClientRect(); return x>=r.left && x<r.right && y>=r.top && y<r.bottom;
    });
  }
  function mouse(e) {
    if (pointerType==='touch' || e.sourceCapabilities?.firesTouchEvents) return;
    mouseFocus=true;
    if (mode==='touch' || mode==='focus') close();
    if (e.buttons || document.pointerLockElement) { close(); return; }
    const sheet=inspectTarget(e.target), field=!sheet && fieldCell(e.clientX,e.clientY);
    const el=sheet || field, key=field ? `strip:${el.dataset.row}:${el.dataset.inspect}` : el;
    if (!el) {
      clearTimeout(dwell); hoverKey=null;
      if (mode==='mouse' && !leave) leave=setTimeout(hideCard,120);
      return;
    }
    if (anchor===el) { clearTimeout(leave); leave=null; }
    else if (mode==='mouse' && !leave) leave=setTimeout(hideCard,120);
    if (key===hoverKey) return;
    clearTimeout(dwell); hoverKey=key;
    dwell=setTimeout(()=>{
      const current=field ? fieldCell(e.clientX,e.clientY) : inspectTarget(document.elementFromPoint(e.clientX,e.clientY));
      if (current && (field ? current.dataset.row===el.dataset.row && current.dataset.inspect===el.dataset.inspect : current===el)) open(current,'mouse');
    },field?450:300);
  }
  document.addEventListener('mousemove',mouse);
  document.addEventListener('mouseout',e=>{ if (!e.relatedTarget && (hoverKey || mode==='mouse')) {clearTimeout(dwell); clearTimeout(leave); leave=setTimeout(close,120);} });
  document.addEventListener('pointerdown',e=>{
    if (e.isPrimary===false) return;
    pointerType=e.pointerType; mouseFocus=true; const el=inspectTarget(e.target);
    if (!tip.contains(e.target)) close();
    press.down(e.pointerType==='touch' ? el : null,e.pointerId,e.clientX,e.clientY);
  },true);
  document.addEventListener('pointermove',e=>{ pointerType=e.pointerType; if (pointerType==='mouse') mouseFocus=true; press.move(e.pointerId,e.clientX,e.clientY); },true);
  document.addEventListener('pointerup',e=>press.up(e.pointerId),true);
  document.addEventListener('pointercancel',e=>press.cancel(e.pointerId),true);
  document.addEventListener('contextmenu',e=>{ if ((e.pointerType || pointerType)==='touch' && inspectTarget(e.target)) { e.preventDefault(); e.stopPropagation(); } },true);
  document.addEventListener('click',e=>{
    const el=inspectTarget(e.target);
    if ((e.detail && press.consume(el, e.target.closest?.('.card'), e.pointerId)) || e.target.closest?.('[data-close-inspect]')) {
      if (!el) close();
      e.preventDefault(); e.stopImmediatePropagation(); return;
    }
    close();
    if (el?.matches('.recipeRow,.draftLink [data-inspect],.rigLock') && ((e.pointerType || pointerType)==='touch' || !e.detail)) open(el,e.detail?'touch':'focus');
  },true);
  document.addEventListener('keydown',()=>{mouseFocus=false; pointerType=null;},true);
  document.addEventListener('focusin',e=>{
    const el=inspectTarget(e.target);
    if (anchor?.closest('[inert],.hidden')) close();
    if (el && (!mouseFocus || document.documentElement.classList.contains('padNav'))) open(el,'focus');
  });
  document.addEventListener('focusout',e=>{if (mode==='focus' && e.target===anchor) close();});
  document.addEventListener('scroll',()=>{ if (anchor) paint(); },true);
  document.addEventListener('pointerlockchange',close);
  window.addEventListener('resize',close); window.addEventListener('blur',close);
  function stripRow() {
    return (mode==='mouse' || mode==='focus') && anchor?.matches('.chargeCell') && !hud.touchMode ? Number(anchor.dataset.row) : null;
  }
  return {open,close, get stripRow(){return stripRow();}, get visible(){return !!anchor;}, refreshStrip(){
    if (!anchor?.matches('.chargeCell')) return;
    const el=$('itemRow').querySelector(`[data-row="${anchor.dataset.row}"][data-inspect="${anchor.dataset.inspect}"]`);
    if (!el || hud.root.classList.contains('controlsBlocked') || document.pointerLockElement) { close(); return; }
    // Sampling charge is not a fresh hover. In particular it must not extend leave grace.
    anchor=el; el.setAttribute('aria-describedby',tip.id); paint();
  }};
}

// Pause owns the scroll origin; the meter still owns every source, category and value.
// On a short phone a native picker can select one of those rows without growing the Combat pane.
function bindPhonePause() {
  const pause = $('pause'), home = pause.querySelector('.pauseHome'), rack = pause.querySelector('.pauseRack');
  const meterTab = $('pauseMeterTab'), radio = $('radioReader');
  const compact = () => getComputedStyle(home).getPropertyValue('--pause-phone').trim() === '1';
  // Keep the original rows in their original order for desktop and pad. Only the
  // short touch stylesheet consumes the marker, including when switching inputs.
  function picker(select, list, label) {
    const show = () => [...list.children].forEach((row, i) => row.toggleAttribute('data-pause-away', i !== select.selectedIndex));
    select.onchange = () => { show(); home.scrollTop = 0; };
    return () => {
      const previous = select.selectedOptions[0]?.textContent;
      const names = [...list.children].map((row, i) => label(row, i, list.children.length));
      select.replaceChildren(...names.map((name, i) => new Option(name, String(i))));
      if (names.length) select.selectedIndex = Math.max(0, names.indexOf(previous));
      show();
    };
  }
  const rows = $('meterRows'), refreshMeter = picker($('pauseSource'), rows, row => row.querySelector('.meterName').textContent);
  const changes = new MutationObserver(refreshMeter);
  meterTab.onchange = () => {
    changes.disconnect();
    if (meterTab.checked) { refreshMeter(); changes.observe(rows, { childList: true }); }
    meterTab.closest('.optionPane').scrollTop = 0;
  };
  const radioLines = radio.querySelector('.readScroll');
  const refreshRadio = picker($('pauseRadioPage'), radioLines, (_, i, n) => t('Page {page} of {pages}', {page: i + 1, pages: n}));
  new MutationObserver(refreshRadio).observe(radioLines, { childList: true });
  radio.addEventListener('toggle', () => { if (radio.open && compact()) { $('pauseRadioPage').selectedIndex = 0; refreshRadio(); home.scrollTop = 0; } });
  rack.addEventListener('toggle', ({ target }) => {
    if (target.parentElement !== rack || !compact()) return;
    if (target.open) target.querySelector('.optionPane').scrollTop = 0;
    else if (!rack.querySelector(':scope > details[open]')) home.scrollTop = 0;
  }, true);
  return () => {
    if (!compact()) return;
    changes.disconnect(); meterTab.checked = false;
    for (const pane of rack.querySelectorAll(':scope > details[open]')) pane.open = false;
    home.scrollTop = 0;
  };
}

export class Hud {
  constructor() {
    this.root = $('hud');
    this.landscape = window.matchMedia('(orientation: landscape)');
    this.phoneShop = window.matchMedia('(orientation: landscape) and (max-height: 500px)');
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    $('relayAvatar').src = assetUrl(RELAY_AVATAR);
    $('relayGlyph').innerHTML = OPERATOR_GLYPH;
    for (const [sheet, path] of Object.entries(HUD_ATLASES)) {
      const url = assetUrl(path);
      document.documentElement.style.setProperty(`--art-${sheet}`, `url("${url}")`);
    }
    // One image per silhouette sheet for canvas pins, hostile statuses and warnings.
    this.signals = loadArtImages(assetUrl).signal;
    $('hudBag').insertAdjacentHTML('afterbegin', icon('pack'));
    $('touchMenu').innerHTML = icon('menu');
    $('fieldCurrency').innerHTML = icon('credits');
    for (const key of ['credits', 'carry', 'link']) $(key + 'Icon').innerHTML = icon(key);
    this.overlay = $('overlay');
    this.ctx = this.overlay.getContext('2d');
    this.mini = $('minimap').getContext('2d');
    this.big = $('bigMap').getContext('2d');
    this.cache = {};
    this.nums = []; this.arcs = []; this.resetHitMark();
    this.toastLane = []; this.relayQ = []; this.relayT = 0; this.bannerT = 0;
    this.toastRenderers = new WeakMap();
    this.scr = [0, 0, 0];
    this.mapOpen = false; this.invOpen = false;
    this.skillEls = [];
    this.tip = $('tooltip');
    this.tip.setAttribute('role','tooltip');
    $('touchSkills').ontoggle = () => { if ($('touchSkills').open) this.renderSkillGuide(); };
    this.tips = {};
    this.inspect=bindInspect(this);
    // Tooltips: anything with data-tip inside the HUD shows a panel on hover.
    document.addEventListener('mouseover', (e) => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el && !inspectTarget(el) && this.tips[el.dataset.tip]) { this.inspect.close(); this.showTip(el, this.tips[el.dataset.tip]); } });
    document.addEventListener('mouseout', (e) => { if (!inspectTarget(e.target) && e.target.closest?.('[data-tip]')) this.tip.classList.add('hidden'); });
    this.openPhonePause = bindPhonePause();
    this.phoneMapPages = bindPhoneMapPages();
    this.bindMapNavigation();
    // Other parts of the sheet scroll normally without also moving the gameplay camera.
    $('mapModal').addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    const clearHover = e => {
      if (e?.type === 'pointerleave' && e.pointerType === 'touch' && $('mapReadTip').getClientRects().length) return;
      $('mapTip').textContent = '';
    };
    $('bigMap').addEventListener('pointerleave', clearHover);
    $('bigMap').addEventListener('pointercancel', clearHover);
    new ResizeObserver(() => {
      if (this.mapOpen) { clearHover(); this.minimap.drawFull(this.big, 640, this.raid); }
    }).observe(this.big.canvas);
    this.bag = new BagScreen(this);
    // Route choice on the map screen: the list under the map, or a click near a marker.
    $('bigMap').addEventListener('click', (e) => this.mapPick(e));
    $('bigMap').addEventListener('contextmenu', (e) => this.mapUnpin(e));
    $('mapFocusLinks').onclick = () => {
      this.minimap.focusLinks = !this.minimap.focusLinks;
      $('mapFocusLinks').setAttribute('aria-pressed', String(this.minimap.focusLinks));
      this.minimap.drawFull(this.big, 640, this.raid);
    };
    $('mapQuests').onclick = e => {
      const key = e.target.closest('button[data-site]')?.dataset.site;
      const site = this.routeList.find(s => s.key === key);
      if (!site) return;
      setRoute(this.raid, site); this.renderRoutes(); this.minimap.drawFull(this.big, 640, this.raid);
      $('mapQuests').querySelector(`button[data-site="${key}"]`)?.focus({ preventScroll: true });
    };
    $('mapOrders').onclick = (e) => this.pickOrder(e);
    $('markerFilters').onchange = ({ target }) => {
      const hidden = this.minimap.hiddenMarkers;
      if (target.checked) hidden.delete(target.value); else hidden.add(target.value);
      $('mapTip').textContent = '';
      this.renderRoutes(); this.minimap.drawFull(this.big, 640, this.raid);
      $('markerFilters').querySelector(`input[value="${target.value}"]`)?.focus({ preventScroll: true });
    };
    $('mapRoutes').onclick = (e) => this.pickRoute(e);
    // The Margin Clerk's counter: live, never modal. Pointer, touch and keys share one handler.
    $('stall').onclick = (e) => { const b = e.target.closest('button[data-stall]'); if (b) { this.stallAct(b.dataset.stall); b.blur(); } };
    // The cards: a number key or an arrow moves to a card, Enter, a click or a tap takes it.
    $('choice').addEventListener('keydown', (e) => {
      if(e.repeat && ['Space','Enter'].includes(e.code)){e.preventDefault();return;}
      const controls=e.code.startsWith('Arrow')?focusables($('choice')):[...$('choiceCards').querySelectorAll('.card')];
      const k=choiceKey(e.code,controls.indexOf(document.activeElement),controls.length);
      if (k === null) return;
      e.preventDefault(); e.stopPropagation();
      controls[k]?.focus();
    });
    this.stallSel = 0;
  }

  set(id, prop, value) {
    const k = id + prop;
    if (this.cache[k] === value) return;
    this.cache[k] = value;
    const el = $(id);
    if (prop === 'text') el.textContent = value;
    else if (prop === 'html') el.innerHTML = value;
    else if (prop === 'class') el.className = value;
    else if (prop.startsWith('--')) el.style.setProperty(prop, value);
    else el.style[prop] = value;
  }
  showTip(el, html, avoid = []) {
    const t=this.tip, z=uiScale(), pad=getComputedStyle($('fieldTouchLayer'));
    const inset=key=>Math.max(8,parseFloat(pad[key])||0);
    const safe={left:inset('paddingLeft'),top:inset('paddingTop'),right:innerWidth-inset('paddingRight'),bottom:innerHeight-inset('paddingBottom')};
    t.style.maxWidth=`${Math.min(t.classList.contains('inspectCard')?280:Infinity,safe.right-safe.left)/z}px`;
    t.innerHTML=html; t.classList.remove('hidden');
    const r=el.getBoundingClientRect(), size=t.getBoundingClientRect();
    const pack=avoid.length && $('invBody').querySelector(this.bag?.phone ? '.packScroll' : '.bagMain')?.getBoundingClientRect();
    const packLane=pack?.width>0 && pack.right<=r.left && {...safe,left:Math.max(safe.left,pack.left),right:Math.min(safe.right,pack.right),
      ...(this.bag?.phone ? {top:Math.max(safe.top,pack.top),bottom:Math.min(safe.bottom,pack.bottom)} : {})};
    let box=(packLane && placeCard(r,size,packLane,avoid)) || placeCard(r,size,safe,avoid);
    // On the shortest Rig tab a tall card may fit only beside the socket bank.
    // Reflow its text into that lane at the saved font size; no destination moves.
    if (this.bag?.phone && !this.bag.twoPane && avoid.length && (!box || avoid.some(a=>overlapArea(box,a)>0))) {
      const left = {...safe,right:Math.min(...avoid.map(a=>a.left))-2};
      const right = {...safe,left:Math.max(...avoid.map(a=>a.right))+2};
      const lane = left.right-left.left > right.right-right.left ? left : right;
      if (lane.right > lane.left) {
        t.style.maxWidth = `${Math.min(280,lane.right-lane.left)/z}px`;
        box = placeCard(r,t.getBoundingClientRect(),lane,avoid);
      }
    }
    // A lifted socket's destinations are hard exclusions, including on unusually small screens.
    if (!box || avoid.some(r=>overlapArea(box,r)>0)) { t.classList.add('hidden'); return false; }
    t.style.left=`${box.left/z}px`; t.style.top=`${box.top/z}px`; return true;
  }
  show(id, on) { this.set(id, 'class', (this.baseClass?.[id] || '') + (on ? '' : ' hidden')); }

  // The receipt owns only paint. Replacing it, finishing it or leaving a raid releases it.
  runSkillEdge(key, target, frames, duration, overlay = null) {
    const edges = this.skillEdges ||= new Map();
    edges.get(key)?.();
    const paint = overlay || target;
    if (!paint?.animate) return;
    if (overlay) target.append(overlay);
    const animation = paint.animate(frames, { duration, iterations: 1, fill: 'none', easing: 'ease-out' });
    const clear = () => {
      overlay?.remove();
      if (edges.get(key) === cancel) edges.delete(key);
    };
    const cancel = () => { animation.cancel(); clear(); };
    edges.set(key, cancel);
    animation.onfinish = animation.oncancel = clear;
  }

  paintSkillEdge({ slot, why }) {
    const el = slot === 'm1' && this.touchMode ? $('touchFire') : this.skillEls.find(s => s.slot === slot)?.el;
    if (!el) return;
    const paint = document.createElement('span');
    paint.setAttribute('aria-hidden', 'true');
    paint.style.cssText = 'position:absolute;inset:0;z-index:1;pointer-events:none;display:grid;place-items:center;border-radius:inherit';
    if (!why) {
      paint.style.background = 'color-mix(in srgb, var(--kit) 28%, transparent)';
      const frames = this.reducedMotion?.matches ? [{ opacity: 1 }, { opacity: 1 }] :
        [{ clipPath: 'inset(100% 0 0)', opacity: 1 }, { clipPath: 'inset(0)', opacity: 1, offset: .75 }, { clipPath: 'inset(0)', opacity: 0 }];
      this.runSkillEdge(slot, el, frames, 160, paint);
      return;
    }
    // Early and cooling give the same instruction. The barred circle signals a blocked action.
    paint.textContent = why === 'blocked' ? '⊘' : why === 'empty' ? t('Empty') : t('Wait');
    paint.style.cssText += ';background:#10191edb;color:#ffe4b3;box-shadow:inset 0 0 0 2px #e2ae69;font:600 12px var(--sans)';
    const edge = [{ opacity: 1 }, { opacity: 1, offset: .8 }, { opacity: 0 }];
    this.runSkillEdge(slot, el, edge, 120, paint);
    if (why === 'empty') {
      if (this.raid.player.classId === 'surveyor' && slot === 'm2') {
        // M2 consumes marks on targets, not the Death Marks counted in the instrument.
        const pip = document.createElement('i');
        pip.innerHTML = icon('offset_mark'); pip.style.outline = '1px solid currentColor';
        paint.style.alignContent = 'center'; paint.append(pip);
        return;
      }
      // The Switchyard has two price tracks; segmented instruments have individual pips.
      // Narrow layouts hide their pips and a Blade uses a number, so outline the readout there.
      const selector = this.raid.player.classId === 'summoner' ? `.yardMeter:${slot === 'm2' ? 'first' : 'last'}-child .track` : '.pip:not(.on):not(.combo)';
      const pip = $('ultPips').querySelector(selector);
      const target = pip?.getClientRects().length ? pip : $('ultText');
      this.runSkillEdge('resource', target, [{ outline: '2px solid #e2ae69' }, { outline: '2px solid transparent' }], 120);
    }
  }

  cancelFeedbackMotion(keepBanner = false) {
    for (const cancel of this.skillEdges?.values() || []) cancel();
    for (const { el } of this.toastLane) cancelUiMotion(el);
    for (const { el } of this.skillEls) cancelUiMotion(el);
    cancelUiMotion($('ultOrb'));
    if (!keepBanner) cancelUiMotion($('banner'));
  }
  setRaid(raid, minimap, nextBanner = null) {
    const keepBanner = nextBanner && !$('banner').classList.contains('hidden');
    this.cancelFeedbackMotion(keepBanner);
    this.radioNotes = this.raid === raid ? this.radioNotes.filter(e => e.key === 'lesson' || e.speaker) : [];
    if (this.minimap) minimap.hiddenMarkers = this.minimap.hiddenMarkers;
    if (this.raid !== raid) this.rememberRig(raid);
    this.raid = raid; this.minimap = minimap;
    this.resetHitMark();
    this.cache = {}; this.nums.length = 0; this.arcs.length = 0; this.toastLane.length = 0; this.relayQ.length = 0; this.relayT = 0; this.bannerT = 0;
    this.hitMark = null; this.burst = null;
    this.currentRelay = null; this.bannerEvent = null; this.relayLine = null; this.radarCue = null; this.stallKey = null;
    clearTimeout(this.captionTimer); this.captions = new Map();
    $('threatCaption').textContent = '';
    $('stall').classList.add('hidden');
    if (!keepBanner) $('banner').classList.add('hidden');
    $('relay').classList.add('hidden');
    $('touchSkills').open = false;
    $('toasts').innerHTML = ''; $('itemRow').innerHTML = '';
    this.bindingSample = this.lastBindingHighlight = -Infinity; this.highlightedBinding = -1;
    this.baseClass = {};
    this.tips = {};
    const cls = CLASSES[raid.player.classId];
    document.documentElement.style.setProperty('--kit', cls.css);
    this.skillDefs = cls.skills.map((skill, i) => ({ k: SLOT_KEYS[i], n: skill.name, art: skill.behavior, slot: SLOT_IDS[i] }));
    this.skillDefs.push({ k: 'C', n: 'Scan Pulse', art: 'scan', slot: 'scan' });
    const bar = $('skillBar');
    // Keep the single Fire button (and its input binding) across raid rebuilds.
    this.arrangeTouchCluster(false);
    // A transparent touch target uses the same visible slot and simulation state as the desktop key.
    const touchTarget = (action, label) => `<button class="slotTrigger touchOnly" data-action="${action}" data-label="${label}"><span></span></button>`;
    const actions = { m2: ['m2', 'Skill'], s: ['dodge', 'Dodge'], r: ['ult', 'Ultimate'], scan: ['scan', 'Scan'] };
    bar.innerHTML = this.skillDefs.map((d) => `<div class="skill" data-slot="${d.slot}" data-tip="skill-${d.slot}"><span class="g">${icon(d.art)}</span><div class="cdm"></div><div class="cdt"></div><span class="k">${d.k}</span>${actions[d.slot] ? touchTarget(...actions[d.slot]) : ''}</div>`).join('')
      + `<div class="skill potion" role="group" data-tip="skill-med"><span class="g" id="medArt"></span><div class="cdm"></div><span id="medCount"></span><span id="medQuality"></span><span class="k">1</span>${touchTarget('quick1', 'Medkit')}</div>`
      + `<span id="skillCancel" aria-hidden="true">${t('Cancel')}</span>`
      + `<button id="navDrive" type="button" aria-pressed="false"><span class="keyDesktop">R · </span><span data-i18n="Nav autodrive">${t('Nav autodrive')}</span><small id="navDriveState"></small></button>`;
    $('navDrive').onclick = e => {
      if (!this.root.classList.contains('controlsBlocked')) toggleAutodrive(this.raid);
      e.currentTarget.blur();
    };
    this.updateTouchLabels();
    $('aimGlyph').innerHTML = icon(cls.skills[0].behavior);
    this.buildSkillTips();
    this.updateMedSlot();
    this.skillEls = [...bar.children].slice(0, 5).map((el) => ({ el, slot: el.dataset.slot, cdm: el.querySelector('.cdm'), cdt: el.querySelector('.cdt'), last: -1, ready: null }));
    // The incoming mode composes its own HUD before the first frame shows it (hud-modes.js).
    this.applyMode(hudModeOf(raid));
    this.root.classList.remove('hidden');
    this.closeModals();
    if (nextBanner) this.handleEvents([nextBanner]);
  }
  arrangeTouchCluster(on) {
    if (!!this.clusterMounted === on) return;
    const bar = $('skillBar'), skill = bar.querySelector('[data-slot=m2]'), dodge = bar.querySelector('[data-slot=s]');
    if (on) {
      // After the hidden desktop M1: Fire, Dodge, Skill, Ultimate, Scan, Medkit.
      bar.insertBefore($('touchFire'), skill);
      bar.insertBefore(dodge, skill);
    } else {
      $('touchControls').insertBefore($('touchFire'), $('aimGhost'));
      bar.insertBefore(skill, dodge);
    }
    this.clusterMounted = on;
  }
  updateTouchLabels() {
    if ($('skillCancel')) $('skillCancel').textContent = t('Cancel');
    for (const button of $('skillBar').querySelectorAll('button[data-label]')) {
      button.dataset.noTarget = t(K.noTarget);
      const slot = button.parentElement.dataset.slot;
      button.setAttribute('aria-label', t(this.skillDefs.find((d) => d.slot === slot)?.n || 'Medkit'));
      button.firstElementChild.textContent = t(button.dataset.label);
    }
  }
  buildSkillTips() {
    const cls = CLASSES[this.raid.player.classId];
    this.tipBuild = this.raid.skillBuild;
    this.skillDefs.forEach((d, i) => {
      const sk = cls.skills[i] || { name: 'Scan Pulse', desc: 'Traces contacts through walls within 35 m. Each eligible Mimic has a two-in-three chance to harden. Aim to finish a disguise.', cd: SCAN_COOLDOWN + (this.raid.asp.has('tracer') ? 2 : 0) };
      const params = this.tipBuild.slots[d.slot]?.params || sk;
      const cooldown = params.cd ? ` · ${t('{seconds}s cooldown', { seconds: Number(params.cd.toFixed(2)) })}` : '';
      const branch = CLASS_TREES[this.raid.player.classId].find((b) => b.slot === d.slot);
      const mods = [...(branch?.tactics || []), ...(branch?.pair || []), branch?.enh].filter(n => n && !n.desc.includes('{'));
      const applied = mods.filter((n) => this.raid.tree?.[n.id]).map((n) => `<div class="tipCmp"><b>${t(n.name)}</b> · ${t(n.desc)}</div>`).join('');
      this.tips[`skill-${d.slot}`] = `<div class="tipName" style="color:${d.slot === 'scan' ? 'var(--sense)' : cls.css}">${t(sk.name)}</div><div class="tipType">${t(['Basic', 'Core', 'Evade', 'Ultimate', 'Sense Rig'][i])}<span class="keyDesktop"> · ${d.k}</span>${cooldown}</div><div class="tipBody">${t(sk.desc)}</div>${applied}`;
    });
  }

  updateMedSlot() {
    const raid = this.raid, p = raid.player, kit = nextMedkit(p.pockets);
    const quick = raid.asp.has('quickdraw'), factor = raid.healingFactor();
    const count = `${p.medkits}/${p.pockets.length}`;
    const key = `${count}:${kit?.quality}:${kit?.name}:${quick}:${factor}`;
    if (this.cache.medSlot === key && this.tips['skill-med']) return;
    this.cache.medSlot = key;
    this.set('medArt', 'html', icon(kit ? itemArt(kit) : 'medkit'));
    const pct = kit ? Math.round(medSpec(kit).heal * factor * 100) : null;
    this.set('medCount', 'text', `×${p.medkits}`);
    this.set('medQuality', 'text', kit ? `${pct}%` : '');
    // The ready kit's quality tier shows by colour, as in the bag and the stash.
    $('medQuality')?.style?.setProperty('color', kit ? itemColour(kit) : '');
    const name = kit ? itemName(kit) : t('Medkit');
    const effect = kit ? t('Restores {pct}% of maximum health over {seconds} s.', {
      pct, seconds: Number(medSeconds(kit, quick).toFixed(2)),
    }) : '';
    this.tips['skill-med'] = `<div class="tipName" style="color:${kit ? itemColour(kit) : '#ff5a6a'}">${name}</div><div class="tipType">${t('QUICK POCKETS')} ${count}<span class="keyDesktop"> · 1</span></div><div class="tipBody">${effect} ${t('Packed medkits refill empty pockets automatically.')}</div>`;
    const slot = $('medCount').parentElement;
    const description = [name, count, effect].filter(Boolean).join(' · ');
    slot.setAttribute('aria-label', description);
    slot.querySelector('button').setAttribute('aria-label', description);
    if (!this.inspect?.visible && !this.tip.classList.contains('hidden') && slot.matches(':hover')) this.showTip(slot, this.tips['skill-med']);
    if ($('touchSkills').open) this.renderSkillGuide();
  }
  renderSkillGuide() {
    $('touchSkillGuide').innerHTML = [...this.skillDefs.map((d) => d.slot), 'med'].map((slot) => this.tips[`skill-${slot}`]).join('');
  }
  refreshLanguage() {
    this.cache = {};
    this.stallKey = null;
    if (!$('radioReader').hidden) this.renderRadioNotes();
    this.updateTouchLabels();
    this.buildSkillTips();
    this.updateMedSlot();
    for (const el of $('toasts').children) el.innerHTML = this.toastRenderers.get(el)();
    if (this.bannerEvent) this.updateBannerText(this.bannerEvent);
    if ($('touchSkills').open) this.renderSkillGuide();
    if (this.mode === 'range') $('rangeBar').innerHTML = rangeBarHTML(this.touchMode);
    if (this.raid.choice) this.openChoice({ redraw: true });
    if (this.invOpen) this.renderInv();
    if (this.mapOpen) { $('mapTip').textContent = ''; this.renderRoutes(); }
  }
  hide() {
    this.cancelFeedbackMotion();
    this.setObjectivePlate(null);
    this.root.classList.add('hidden'); this.closeModals(); clearHudMode(document, this.root);
    this.mode = null; this.layout = null; this.ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
  }
  setObjectivePlate(plate) {
    if (plate === this.objectivePlate) return;
    if (this.objectivePlate) cancelUiMotion(this.objectivePlate);
    this.objectivePlate = plate;
    if (plate) playUiMotion(plate, 'hudCluster');
  }
  // Compose the HUD for a mode (ui/hud-modes.js). Called when a raid starts and again on the frame
  // the world state changes mode (a mainline lesson's handoff to free exploration); every cached
  // readout is dropped so the incoming composition shows current values at once.
  applyMode(mode) {
    const changed = mode !== this.mode;
    this.mode = mode;
    this.layout = applyHudMode(document, this.root, mode);
    if (this.raid?.chapter) this.layout = { ...this.layout, pause: { ...this.layout.pause, quit: 'Return to stronghold', notes: ['Your findings and the cargo you carry return with you.'] } };
    $('hudBag').hidden = !this.fieldBagAvailable;
    applyFieldSlots(document, this.layout);
    this.cache = {};
    if (!$('radioReader').hidden) this.renderRadioNotes();
    const owner = this.layout?.show.find(id => ['hubBar', 'lessonCard', 'rangeCard', 'rangeTargets', 'questPanel'].includes(id));
    this.setObjectivePlate(owner ? $(owner) : null);
  }
  closeModals() {
    this.inspect?.close();
if (this.mapOpen) this.cancelMapNavigation();
    for (const id of ['choice', 'mapModal', 'invModal']) showUiPanel($(id), false);
    this.mapOpen = this.invOpen = false; this.displayedChoice = null;
  }

  // The toast lane (ui/toast-lane.js): warnings above pickups, never pushed off by them, and
  // aged only on screen. Time is the HUD's own, so nothing expires behind the pause sheet.
  toast(col, render, urgent = false, quiet = false) {
    const box = $('toasts'), el = document.createElement('div');
    el.className = urgent ? 'toast urgent' : quiet ? 'toast quiet' : 'toast';
    el.style.borderRightColor = col;
    if (urgent) {
      this.toastLane[0]?.el.classList.remove('urgentCue');
      el.classList.add('urgentCue');
      el.setAttribute('role', 'alert');
    }
    this.toastRenderers.set(el, render);
    el.innerHTML = render();
    const toast = { el, urgent };
    if (urgent && this.toastLane[0]?.urgent) cancelUiMotion(this.toastLane[0].el);
    for (const gone of laneAdd(this.toastLane, toast)) gone.el.remove();
    box.insertBefore(el, box.children[this.toastLane.indexOf(toast)] || null);
    if (urgent) playUiMotion(el, 'urgentToast');
  }

  threatCaption(cue) {
    const line = `${t(cue.label)} · ${t(cue.side)}`;
    this.captions.set(line, performance.now() + 1800);
    const paint = () => {
      const now = performance.now();
      for (const [key, until] of this.captions) if (until <= now) this.captions.delete(key);
      $('threatCaption').textContent = [...this.captions.keys()].join(' · ');
      if (this.captions.size) this.captionTimer = setTimeout(paint, Math.ceil(Math.min(...this.captions.values()) - now));
    };
    clearTimeout(this.captionTimer); paint();
  }
  radioValid(e) {
    if (e.valid && !e.valid()) return false;
    return e.key === 'terminal' ? this.raid.approach?.step === 'terminal' : e.key === 'clearance' ? !this.raid.extractUnlocked : true;
  }
  // The comms view on the pause sheet: open in a teaching mode (lessons are re-read deliberately),
  // closed in free exploration, absent on the range, which has no radio.
  readRadio() {
    this.openPhonePause();
    $('radioReader').open = this.layout?.pause.radio === 'open';
    this.renderRadioNotes();
  }
  renderRadioNotes() {
    const reader = $('radioReader'), lines = readerLines(this.radioNotes, (e) => this.radioValid(e));
    reader.hidden = !lines.length || this.layout?.pause.radio === 'none';
    reader.querySelector('div').replaceChildren(...lines.map((l) => readerRow(document, l, inputHint(l.text, this.touchMode))));
  }
  updateBannerText(event) {
    $('bannerTitle').textContent = t(event.title);
    $('bannerSub').textContent = t(event.sub);
  }

  handleEvents(events) {
    const now = performance.now();
    const highlighted = highlightPair(events,now/1000,this.lastBindingHighlight);
    if (highlighted !== null) { this.lastBindingHighlight=now/1000; this.highlightedBinding=highlighted; }
    for (const e of events) {
      switch (e.t) {
        case 'dmg': {
          const last = this.nums.length ? this.nums[this.nums.length - 1] : null;
          if (e.itemPair != null) {
            const other = this.nums.find(n => n.itemPair === e.itemPair && n.targetId === e.targetId && n.t < .15);
            if (other) { other.amount += e.amount; break; }
          }
          if (e.itemPair == null && e.dot && last && last.itemPair == null && last.dot && Math.abs(last.x - e.x) < 0.5 && Math.abs(last.z - e.z) < 0.5 && last.t < 0.3) { last.amount += e.amount; break; }
          // Time the gap from the last round; keep the label's rise, pop and fade on its original clock.
          const round = e.itemPair == null && !e.dot && e.id != null;
          if (round) {
            const label = this.nums.find(n => n.id === e.id && now - n.lastRoundAt <= 120);
            if (label) {
              label.amount += e.amount;
              label.crit ||= e.crit;
              label.lastRoundAt = now;
              break;
            }
          }
          pushNumber(this.nums, {
            x: e.x + (Math.random() - 0.5) * 0.6, z: e.z, h: e.h, amount: e.amount,
            crit: e.crit, dot: e.dot, guard: e.guard, itemPair: e.itemPair, targetId: e.targetId,
            ...(round && { id: e.id, lastRoundAt: now }), bornAt: now, t: 0,
          });
          break;
        }
        case 'credits': pushNumber(this.nums, { x: e.x, z: e.z, h: 1, amount: e.amount, credit: true, t: 0 }); break;
        // Clean dodge, with the class payout actually received (zero at capacity included).
        case 'dodged': pushNumber(this.nums, { x: e.x, z: e.z, h: 2.2, text: 'CLEAN DODGE', sub: e.gain, t: 0 }); break;
        case 'hitmark': {
          const rank = e.kill ? 3 : e.crit ? 2 : 1;
          // A lesser contact still opens the spread, but cannot erase or prolong a finisher.
          if (!this.hitT || rank >= this.hitRank) { this.hitRank = rank; this.hitT = 0.14; }
          if (!this.reducedMotion?.matches) this.spread = Math.min(1, this.spread + 0.25);
          break;
        }
        case 'hurt': this.arcs.push({ angle: e.angle, t: 0 }); break;
        case 'toast': this.toast(e.col, toastRenderer(this, e, events), urgentToast(e)); break;
        // The sim sends only the public view of a sealed piece; show its bid, not a value.
        // A teaching mode draws pickups quiet, so they never compete with the lesson.
        case 'loot': this.toast(e.col, () => `${icon(itemArt(e.item, e.slot))} ${itemName(e.item)}<small>${e.item.kind === 'resource' ? t('Banked on extraction') : e.item.bid ?? e.item.value}</small>`, false, !!this.layout?.toasts.quietPickups); break;
        case 'item': this.toast(e.col, () => {
          const name=t(e.name), title=e.starter ? t(e.starter==='sensor'?K.starterSensor:K.starterEffector,{name}) : name;
          return `${icon(e.id)} <b style="color:${e.col}">${title}</b>${e.count > 1 ? ' x' + e.count : ''}<small>${accessoryDescription(e, this.raid?.player?.classId)}</small>`;
        }); break;
        case 'banner': {
          this.bannerEvent = e;
          // PR-O4: a banner marked cine (the prologue's "PROLOGUE COMPLETE") stays visible over a camera.
          this.root?.querySelector?.('.raidMessages')?.classList.toggle('cineBanner', !!e.cine);
          this.updateBannerText(e); $('bannerTitle').style.color = e.col;
          const b = $('banner'), entering = b.classList.contains('hidden');
          b.classList.remove('hidden');
          if (entering) playUiMotion(b, 'banner');
          this.bannerT = 3;
          break;
        }
        // Keyed and spoken lines queue ahead of chatter; speakers and kinds in src/ui/speakers.js.
        case 'relay': queueLine(this, e, (n) => this.radioValid(n)); break;
        case 'scan': this.toast('var(--sense)', () => `${icon('scan')} ${t('Scan: {count} link{plural} opened', { count: e.links, plural: e.links === 1 ? '' : 's' })}${e.humans ? t(', {count} human', { count: e.humans }) : ''}${e.hosts ? t(', {count} Host', { count: e.hosts }) : ''}${e.promoted ? t(' · New elites: {count}', { count: e.promoted }) : ''}${e.keysLocated ? t(' · Key containers located: {count}', { count: e.keysLocated }) : ''}${e.traces ? t(', {count} uniform tracing', { count: e.traces }) : ''}`); break;
        case 'skillDenied': case 'skillReady': this.paintSkillEdge(e); break;
        case 'skill': {
          // Primary fire already has playfield feedback; never flash its slot on every round.
          const slot = e.slot !== 'm1' && this.skillEls.find(k => k.slot === e.slot);
          if (slot) playUiMotion(slot.el, 'hudFeedback');
          break;
        }
        case 'choice': this.openChoice(); break;
        case 'cell': playUiMotion($('ultOrb'), 'hudFeedback'); break;
        case 'wave': this.toast('#ff8a80', () => `${icon('warning')} ${t('Wave {wave}: {count} hostiles inbound', { wave: e.n, count: e.size })}`, urgentToast(e)); break;
        case 'radar': this.radarCue = { id: e.id, x: e.x, z: e.z, ref: e.ref, at: performance.now() }; this.minimap.cue = this.radarCue; break;
        case 'stall': this.stallSel = 0; this.stallCard = null; this.stallKey = null; break;
        case 'route': if (!e.quiet) { const tg = e.target; this.toast('#4ff2d8', () => `${icon('link')} ${tg ? t('Route: {name}', { name: t(tg.label) }) : t('Route cleared')}`); } break;
        default: break;
      }
    }
  }

  cancelAccessoryAction() {
    const card=this.inspect?.visible;
    this.inspect?.close();
    if (this.invOpen && this.bag.cancelBinding()) { this.inspect?.close(); return true; }
    if (card && !this.bag?.sel) return true;
    if (this.invOpen && (this.bag.closeHelp?.() || this.bag.closeRecipes?.())) return true;
    const panel=this.raid.choice?$('choice'):this.invOpen?$('invBody'):null;
    const detail=panel?.querySelector('.discard[open] details[open]') || panel?.querySelector('.discard[open]');
    if(detail){detail.open=false;detail.querySelector('summary').focus();return true;}
    if (this.invOpen && this.bag.backTab?.()) return true;
    const at=this.raid.choice?.ids.indexOf('keep')??-1;
    if(at>=0){this.pickCard(at);return true;}return false;
  }
  openChoice({ redraw = false } = {}) {
    const raid = this.raid, c = raid.choice;
    if (!c) return;
    const panel = $('choice'), box = $('choiceCards'), discard = $('choiceDiscard');
    const opening = panel.classList?.contains?.('hidden') !== false, refresh = redraw && !opening;
    // A nested decision can already be live when its queued simulation event arrives.
    // Keep the original buttons (and any press in flight) for the same offer.
    if (!opening && this.displayedChoice === c && !redraw) return;
    this.inspect?.close();
    this.displayedChoice = c;
    if (opening) this.onChoicePointer?.(true);
    else cancelUiAccents(panel.firstElementChild); // The plate stays; only the old glyphs are leaving.
    // The same offer may be repainted in another language. Keep its focused control and
    // expanded discard details; if focus belongs to Settings, leave it there.
    const controls = () => [...panel.querySelectorAll('button, summary')];
    const focusIndex = refresh ? controls().indexOf(document.activeElement) : -1;
    const expanded = refresh ? [...(discard.querySelectorAll?.('details') || [])].map(el => el.open) : [];
    $('choiceTitle').textContent = t(c.title);
    box.innerHTML = c.ids.map((id, i) => {
      // A curse, a face-down card or a way out: described by the offer itself.
      const k = c.cards && c.cards[id];
      const parts = unionIngredients(id);
      const offer = c.draft && k?.category ? draftView(c,raid.player,id) : null;
      if (k) {
        // Station transactions own their text even when the card ID names a piece.
        const piece = ITEMS[id];
        const description = offer ?? (piece && k.desc === piece.desc ? accessoryDescription(piece, raid.player?.classId) : t(k.desc));
        const art=icon(raidBonusArt(k.art ?? id)) || k.glyph || '';
        const strike=k.strike?.length ? `<br>${t(K.donorStruck)}${k.reserved ? `<br>${t(K.reservedEnds,{recipe:t(ADVANCED[k.reserved].name)})}` : ''}` : '';
        return `<button type="button" class="card" data-i="${i}" ${c.draft ? `data-inspect="${id}"` : ''} style="--rar:${k.col || '#a9d3dc'}"><span class="num">${i + 1}</span><span class="g">${art}</span><span class="t">${t(k.name)}</span><span class="r">${k.category?t(k.category==='sensor'?K.sensors:K.effectors)+' · ':''}${t(k.tag || '')}${parts ? `<br>${parts}` : ''}</span><span class="d">${description}${k.step ? `<br><b>${synthesisLine(k)}</b>` : ''}${strike}${k.amount?`<br><b>${t(k.amount)}</b>`:''}</span></button>`;
      }
      const d=ITEMS[id];return `<button class="card" data-i="${i}">${icon(id)} ${t(d.name)}<small>${accessoryDescription(d, raid.player?.classId)}</small></button>`;
    }).join('');
    const extra=$('choiceAccessories');
    extra.innerHTML=c.draft?`${accessoryGrid(raid.player,'draft')}${draftCapLines(raid.player)}`:'';
    discard.innerHTML=c.draft && !c.draft.discarded && allowsRemoval(raid) ? discardControls(raid.player,removableIds(raid.player),true) : '';
    discard.onclick = e => {
      if (!e.target.hasAttribute('data-cancel')) return;
      const detail = e.target.closest('details');
      detail.open = false; detail.querySelector('summary')?.focus();
    };
    for (const button of discard.querySelectorAll?.('[data-part]') || []) {
      bindChoiceActivation(button, () => {
        if (raid.choice === c && discardDraft(raid, button.dataset.part)) this.openChoice();
      });
    }
    for (const el of box.querySelectorAll('.card')) bindChoiceActivation(el, () => { if (raid.choice === c) this.pickCard(Number(el.dataset.i)); });
    $('choiceHint').textContent = this.touchMode?t(K.choiceTouch):t('Use a number to focus a card, arrows to navigate, and Enter to select.');
    showUiPanel(panel, true, 'reward', { accents: box.querySelectorAll?.('.g:not(:empty), .card > .art') || [] });
    if (refresh) {
      [...(discard.querySelectorAll?.('details') || [])].forEach((el, i) => { el.open = !!expanded[i]; });
      controls()[focusIndex]?.focus({ preventScroll: true });
    } else this.focusChoice(0);
  }
  // Focus a card (a number key, an arrow, the pad). Focus alone never takes it.
  focusChoice(i) {
    const entry = $('choiceCards').children[i];
    const card = entry?.querySelector?.('.card') || entry;
    if (card && !$('choice').classList.contains('hidden')) card.focus({ preventScroll: true });
  }
  // Close immediately. The simulation still owns the grant and any follow-up offer.
  pickCard(i) {
    const raid = this.raid;
    if (!raid?.choice || $('choice').classList.contains('hidden') || !Number.isInteger(i) || i < 0 || i >= raid.choice.ids.length) return;
    document.activeElement?.blur?.();
    this.inspect?.close();
    raid.pickChoice(i);
    if (raid.choice) { this.openChoice(); return; } // The next decision owns this same visible plate now.
    this.displayedChoice = null;
    showUiPanel($('choice'), false);
    this.onChoicePointer?.(false);
  }

  cancelMapNavigation() {
    // A covered map may remain visible. Discard its gesture and any click from the release.
    this.resetMapTouch?.();
    if (this.mapDrag && this.big.canvas.hasPointerCapture(this.mapDrag.id)) this.big.canvas.releasePointerCapture(this.mapDrag.id);
    this.mapDrag = null; this.mapDragged = true;
  }
  toggleMap() {
    this.cancelMapNavigation();
    this.set('miniTip', 'class', 'hidden'); $('mapTip').textContent = '';
    this.mapOpen = !this.mapOpen;
    showUiPanel($('mapModal'), this.mapOpen);
    if (!this.mapOpen) return;
    this.phoneMapPages?.open();
    $('closeMap').focus?.({ preventScroll: true });
    updateOrderRoutes(this.raid); this.renderRoutes();
    this.minimap.drawFull(this.big, 640, this.raid);
  }
  // The known activities the operator can follow, nearest first (doc 36).
  renderRoutes() {
    const raid = this.raid, p = raid.player, cur = raid.route && raid.route.target;
    $('mapDistrict').textContent = t(DISTRICTS[raid.world.preset]?.name || 'MERIDIAN SOUTH SECTOR');
    const comm = commTarget(raid);
    this.routeList = [...routeTargets(raid), ...(comm ? [comm] : [])].filter(o => siteVisible(o, this.minimap.hiddenMarkers, raid));
    this.syncMapZoom();
    const focusButton = $('mapFocusLinks');
    focusButton.disabled = !cur || !siteVisible(cur, this.minimap.hiddenMarkers, raid) || this.minimap.hiddenMarkers.has('links');
    if (focusButton.disabled) this.minimap.focusLinks = false;
    focusButton.setAttribute?.('aria-pressed', String(!!this.minimap.focusLinks));
    $('chapterMapContracts').hidden = !!raid.chapter;
    focusButton.hidden = !!raid.chapter;
    if (!raid.chapter) this.renderMapOrders();
    for (const [id, key] of Object.entries({ mapFilterTitle: 'Map info filters', questHeading: 'Quest list', legendTitle: 'Map legend', mapFocusLinks: 'Only followed links' })) this.set(id, 'text', t(key));
    this.set('mapQuests', 'html', mapQuestHTML(raid, this.touchMode, this.routeList));
    this.set('markerFilters', 'html', filterHTML(this.minimap.hiddenMarkers, !!raid.chapter));
    const hidden = this.minimap.hiddenMarkers;
    const linked = cur && !hidden.has('links') ? visibleLinks(raid, knownSites(raid).filter(s => siteVisible(s, hidden, raid)))
      .filter(([a, b]) => a.key === cur.key || b.key === cur.key) : [];
    this.set('mapConnections', 'html', linked.length ? `<h4>${t('Linked sites')}</h4><ul>${linked.map(([a, b, label]) =>
      `<li>${t(label)} · ${t(a.key === cur.key ? b.label : a.label)}</li>`).join('')}</ul>` : '');
    this.routeShown = cur ? cur.key : '';
    const r = raid.route?.result;
    $('mapWalk').textContent = cur ? [t(cur.label), routeDistance(r), routeReason(r)].filter(Boolean).join(' · ') : '';
    // A real boolean: toggle() with undefined flips the class instead of clearing it.
    $('mapWalk').classList.toggle('blocked', !!(r && (!r.ok || r.parked)));
    $('mapLegend').innerHTML = legendHTML(!!raid.chapter) + `<span><i class="walk"></i>${t('Walking route')}</span><span><i class="pinWalk"></i>${t('Pin routes')}</span>` + (raid.chapter ? '' : `<span><i></i>${t('Linked sites')}</span>`)
      + `<span><i class="stair"></i>${t('Stairs or ramp')}</span><span><i class="drop"></i>${t('Drop')}</span>` + doorLegendHTML();
    // A pin of the operator's own is listed with the rest, and carries its remove button.
    const unpin = (o) => (o.kind === 'pin' ? `<button class="unpin" data-unpin="${o.id}" aria-label="${t('Remove pin {n}', { n: o.id })}" title="${t('Remove pin {n}', { n: o.id })}">×</button>` : '');
    const items = this.routeList.map((o, i) => `<span class="rt"><button data-i="${i}" class="${cur && cur.key === o.key ? 'on' : ''}"><span>${symbolHTML(markerStyle(raid, o))}${t(o.label)}${clocksHTML(siteTimers(raid, o.kind, o.id))}</span><small>${cur?.key === o.key ? routeDistance(r) : `${Math.round(Math.hypot(o.x - p.x, o.z - p.z))} m`}</small></button>${unpin(o)}</span>`).join('');
    const how = this.touchMode ? 'Tap a marker to follow it. Tap open ground to drop a pin.' : 'Click a marker to follow it. Click open ground to drop a pin; right-click a pin to remove it.';
    $('mapRoutes').innerHTML = `<div class="rtTitle">${t('FOLLOW A ROUTE')}<span class="keyDesktop"> · ${t('G next · X clear')}</span></div><div class="rtHint">${t(how)}</div>${items}<button data-i="-1" class="${cur ? '' : 'on'}">${t('No route')}</button>`;
    this.phoneMapPages?.refresh();
  }
  renderMapOrders() {
    const raid = this.raid;
    $('mapOrders').innerHTML = orderLines(raid).map((o, i) => {
      const guide = raid.route?.orders?.get(o.id);
      const next = guide?.target || nextOrderSite(raid, raid.ops.list[i]);
      const site = next && siteVisible(next, this.minimap.hiddenMarkers, raid) ? next : null;
      const detail = o.done ? t('Complete · reward secured at debrief') : [t('Extract to bank partial progress'),
        site && t(site.label), site && routeDistance(guide?.result), site && routeReason(guide?.result)].filter(Boolean).join(' · ');
      return `<button data-order="${i}" ${site ? '' : 'disabled'}><strong>${o.stars ? '★★★ ' : ''}${t(o.title)}</strong><small class="${o.done ? 'done' : ''}">${o.have}/${o.need}${o.note ? ` · ${t(o.note)}` : ''}</small>${detail ? `<small>${detail}</small>` : ''}</button>`;
    }).join('') || `<div class="empty">${t('No contract held.')}</div>`;
  }
  pickOrder(e) {
    const button = e.target.closest('button[data-order]');
    if (!button) return;
    const index = Number(button.dataset.order), order = this.raid.ops.list[index];
    if (!order) return;
    selectOrderRoute(this.raid, order.id);
    this.renderMapOrders();
    this.phoneMapPages?.refresh();
    $('mapOrders').children[index].focus({ preventScroll: true });
    this.minimap.drawFull(this.big, 640, this.raid);
  }
  pickRoute(e) {
    const gone = e.target.closest('button[data-unpin]');
    if (gone && this.raid) {
      this.unpin(gone.dataset.unpin);
      $('mapRoutes').querySelector('button.on, button[data-i="-1"]')?.focus({ preventScroll: true });
      return;
    }
    const b = e.target.closest('button[data-i]');
    if (!b || !this.raid) return;
    const i = Number(b.dataset.i);
    setRoute(this.raid, i >= 0 ? this.routeList[i] : null);
    this.renderRoutes();
    $('mapRoutes').querySelector(`button[data-i="${i}"]`)?.focus({ preventScroll: true });
    this.minimap.drawFull(this.big, 640, this.raid);
  }
  // A click on the full map follows the marker under it; on open ground it drops a pin there
  // and follows that (map-sites.js pickSite).
  mapPick(e) {
    if (!this.mapOpen || this.mapDragged) return;
    const canvas = this.big.canvas, { x, y } = canvasPoint(canvas, e.clientX, e.clientY);
    const pad = (this.touchMode ? 8 : 3) * canvas.width / canvas.clientWidth;
    const res = pickSite(this.raid, this.minimap.fullSites, x, y, pad, (a, b) => this.minimap.view.worldAt(a, b, canvas.width));
    this.renderRoutes();
    this.minimap.drawFull(this.big, 640, this.raid);
    if (res.refused) $('mapTip').textContent = t(res.refused);
    else if (e.pointerType === 'touch' && this.phoneMapPages?.paged()) $('mapTip').textContent = this.touchMapNote || '';
    else if (e.pointerType !== 'touch') this.mapHover(e);
  }
  // A right-click on one of the operator's pins takes it off the map.
  mapUnpin(e) {
    if (!this.raid || !this.mapOpen || (e.pointerType === 'touch' && this.mapDragged)) return;
    const canvas = this.big.canvas, { x, y } = canvasPoint(canvas, e.clientX, e.clientY);
    const hit = hitSite(this.minimap.fullSites.filter((m) => m.kind === 'pin'), x, y, 3 * canvas.width / canvas.clientWidth);
    if (hit) { e.preventDefault(); this.unpin(hit.id); }
  }
  unpin(id) {
    dropPin(this.raid, id);
    $('mapTip').textContent = '';
    this.renderRoutes();
    this.minimap.drawFull(this.big, 640, this.raid);
  }
  syncMapZoom() {
    const zoomed = this.minimap.view.zoom > 1;
    this.set('mapZoom', 'text', t(zoomed ? 'Show whole map' : 'Zoom to player'));
    $('mapZoom').setAttribute('aria-pressed', String(zoomed));
    this.big.canvas.classList.toggle('canPan', zoomed);
  }
  bindMapNavigation() {
    const canvas = this.big.canvas, point = e => canvasPoint(canvas, e.clientX, e.clientY);
    const redraw = () => this.minimap.drawFull(this.big, canvas.width, this.raid);
    canvas.addEventListener('wheel', e => {
      if (!this.mapOpen) return;
      e.preventDefault(); e.stopPropagation();
      const view = this.minimap.view, at = point(e);
      const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1);
      view.zoomAt(view.zoom * Math.exp(-clamp(pixels, -500, 500) / 400), at.x, at.y, canvas.width);
      this.syncMapZoom(); redraw(); this.mapHover(e);
    }, { passive: false });
    $('mapZoom').onclick = () => {
      const view = this.minimap.view, p = this.raid.player;
      view.zoomAt(view.zoom > 1 ? 1 : 4, canvas.width / 2, canvas.height / 2, canvas.width);
      if (view.zoom > 1) view.moveTo(p.x - view.span / 2, p.z - view.span / 2);
      this.syncMapZoom(); redraw(); $('mapTip').textContent = '';
    };
    this.resetMapTouch = bindMapTouch(canvas, {
      view: () => this.mapOpen && this.minimap.view,
      setDragged: value => { this.mapDragged = value; },
      inspect: e => {
        this.mapHover(e);
        // Native focus can describe the keyboard cursor between pointer-down and click.
        // Keep the touched marker for the phone reader, even when following it redraws the map.
        this.touchMapNote = $('mapTip').textContent;
      },
      redraw: () => { this.syncMapZoom(); redraw(); $('mapTip').textContent = ''; },
    });
    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch' || !this.mapOpen || !e.isPrimary || e.button !== 0) return;
      this.mapDragged = false;
      this.mapDrag = this.minimap.view.zoom > 1 ? { id: e.pointerId, at: point(e), x: e.clientX, y: e.clientY } : null;
      this.mapHover(e);
    });
    canvas.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const drag = this.mapDrag;
      if (!drag || drag.id !== e.pointerId) { this.mapHover(e); return; }
      if (!e.buttons) { this.mapDrag = null; this.mapHover(e); return; }
      if (!this.mapDragged && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;
      this.mapDragged = true; canvas.setPointerCapture(e.pointerId);
      const at = point(e);
      this.minimap.view.pan(at.x - drag.at.x, at.y - drag.at.y, canvas.width);
      drag.at = at; redraw(); $('mapTip').textContent = '';
    });
    const release = e => { if (this.mapDrag?.id === e.pointerId) this.mapDrag = null; };
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, release);
  }
  showMiniHover(at) {
    const radius = this.mini.canvas.width / 2;
    const over = at && Math.hypot(at.x - radius, at.y - radius) < radius && hitSite(this.minimap.miniSites, at.x, at.y, 2);
    this.set('miniTip', 'text', markerText(over));
    this.set('miniTip', 'class', over ? '' : 'hidden');
  }
  mapHover(e) {
    if (!this.mapOpen) return;
    const canvas = this.big.canvas, w = this.raid.world;
    const at = canvasPoint(canvas, e.clientX, e.clientY);
    const site = hitSite(this.minimap.fullSites, at.x, at.y, 0);
    // What the marker is, then what a click on it does.
    if (site) { $('mapTip').textContent = `${markerText(site)} · ${t(this.touchMode ? 'tap to follow' : site.kind === 'pin' ? 'click to follow, right-click to remove' : 'click to follow')}`; return; }
    const { x, z } = this.minimap.view.worldAt(at.x, at.y, canvas.width);
    const Z = ZONES[w.zoneAt(x, z)], T = TIERS[this.raid.tier];
    $('mapTip').textContent = w.refAt(x, z) + ' · ' + t('{zone} {name}: health x{hp}  elite share {elite}%  loot x{loot}', {
      zone: t(Z.label), name: t(Z.name), hp: (Z.hp * T.hp).toFixed(2), elite: Math.round(this.raid.eliteShare(w.zoneAt(x, z)) * 100), loot: Z.loot.toFixed(1),
    });
  }
  get fieldBagAvailable() {
    return !!this.raid && !!this.layout?.bag && !this.raid.choice && !this.root.classList.contains('controlsBlocked');
  }
  rememberRig(raid = this.raid) {
    this.seenRigRevision = raid.player.accessoryRevision;
    this.seenRigTime = raid.time;
  }
  get rigBadge() {
    const {player, time} = this.raid;
    // Grants, levels and recipe eligibility share the inventory revision. A paid
    // rebind expires on the raid clock without writing another inventory revision.
    return player.accessoryRevision !== this.seenRigRevision || player.pairs.some(row =>
      row.lockUntil > this.seenRigTime && row.lockUntil <= time);
  }
  updateFieldBag() {
    const button = $('hudBag'), show = this.fieldBagAvailable;
    if (button.hidden === show) button.hidden = !show;
    if (!show) return;
    const badge = this.rigBadge;
    button.toggleAttribute('data-rig-badge', badge);
    const label = t(badge ? K.bagRigChanged : 'Bag');
    if (button.ariaLabel !== label) button.ariaLabel = label;
  }
  toggleInv(stripRow = null) {
    this.inspect?.close();
    this.invOpen = !this.invOpen;
    showUiPanel($('invModal'), this.invOpen);
    if (this.invOpen) {
      this.bag.open({rigBadge: this.rigBadge});
      const pair = this.raid.player.pairs[stripRow];
      if (pair?.s || pair?.e) this.bag.focusBinding(pair.s ? 's' : 'e', stripRow);
    }
    // Edits made while the bag was open have already been seen.
    this.rememberRig();
  }
  renderInv() { this.bag.render(); }

  scanEffectsOn(raid) {
    return this.signalEffects && !this.reducedMotion.matches && !this.root.classList.contains('controlsBlocked')
      && (raid.mode === 'raid' || raid.mode === 'tutorial' || raid.mode === 'prologue');
  }

  updateOperation(raid, scene) {
    const p = raid.player, L = this.layout;
    // Only the owner that can receive the next field input may advertise it.
    const fieldOpen = !raid.stall && !raid.choice && !raid.over && !p.dead && !p.hidden && !this.root.classList.contains('controlsBlocked');
    const offer = fieldOpen && !isLocked(raid, 'use') ? raid.prompt : null;
    const canShowScan = fieldOpen && !offer?.ok && !raid.driving && !isLocked(raid, 'scan') && L?.show.includes('scanMarkHint');
    const subject = canShowScan && scanSubject(raid, offer);
    const sweepStarted = offer?.type === 'fitting' && offer.ref?.taken && offer.ref.sweep;
    const pr = subject || sweepStarted ? null : offer;
    this.set('scanMarkHint', 'html', subject ? `<span class="key"><span class="keyDesktop">C</span><span class="keyPad">LB</span><span class="touchOnly">${t('Scan')}</span></span>${t(subject)}<button type="button" class="slotTrigger touchOnly" data-action="scan" aria-label="${t('Scan')}"></button>` : '');
    if (pr || subject) {
      const rect = this.root.getBoundingClientRect();
      if (rect.width && rect.height) {
        const focus = operationFocus(scene, p, this.overlay.clientWidth, this.overlay.clientHeight, rect);
        const id = pr ? 'prompt' : 'scanMarkHint';
        this.set(id, '--operation-x', `${focus.x.toFixed(2)}%`);
        this.set(id, '--operation-y', `${focus.y.toFixed(2)}%`);
      }
    }
    if (!pr) { this.set('prompt', 'class', 'hidden'); return; }
    const full = t(pr.label), wager = pr.type === 'event' && pr.ref?.kind === 'wager' && pr.ok;
    // Keep every item name in the reader, and the consequence of pressing here.
    const label = pr.ok && pr.spillCount ? t('{preview} · Leave here: {pieces}', {
      preview: t(pr.confirmSpill ? 'Confirm spill' : 'SWAP PACK'), pieces: pr.spillCount,
    }) : wager ? t(wagerGuaranteed(pr.ref) ? 'Guaranteed Enhanced' : 'Blind draw · ambush?') : full;
    this.set('prompt', 'class', [pr.ok ? '' : 'bad', pr.mode === 'instant' ? 'instant' : '', pr.armed ? 'armed' : '', pr.waiting ? 'waiting' : '', pr.reverse ? 'reverse' : '', label.length > 64 ? 'longTerms' : ''].filter(Boolean).join(' '));
    const floor = focusedGroundPickup(raid);
    this.set('prompt', '--pickup-colour', floor ? itemColour(floor.item) : 'var(--acc)');
    const supply = floor && (floor.item.kind === 'med' || floor.item.kind === 'pack') ? itemArt(floor.item)
      : pr.type === 'deployReel' ? 'spindle_reel' : pr.supply;
    this.set('promptArt', 'html', supply ? icon(supply) : '');
    $('fieldPrice').hidden = !wager;
    if (wager) this.set('fieldCost', 'text', String(wagerCost(pr.ref)));
    this.set('promptText', 'text', label);
    if ($('promptText').title !== full) {
      $('promptText').setAttribute('aria-label', full);
      $('promptText').title = full;
    }
    this.set('promptFill', 'width', `${(pr.progress * 100).toFixed(0)}%`);
    this.set('searchList', 'html', searchListHtml(pr.results, this.touchMode));
    const ex = pr.type === 'extract' && raid.world.extractions.find((e) => e && raid.poi[e.id] === pr.ref);
    const van = pr.type === 'job' && pr.ref?.ready && pr.ref;
    this.set('promptClocks', 'html', ex ? clocksHTML(siteTimers(raid, 'extract', ex.id)) : van ? clocksHTML(siteTimers(raid, 'job', van.id)) : '');
  }

  update(raid, scene, dt, input) {
    const p = raid.player;
    // The world state picks the composition: a mainline raid turns into free exploration on the
    // frame its lesson hands the district back.
    const mode = hudModeOf(raid);
    if (mode !== this.mode) this.applyMode(mode);
    if (this.tipBuild !== raid.skillBuild) this.buildSkillTips();
    if (input.touchMode !== this.touchMode) {
      this.touchMode = input.touchMode;
      for (const el of $('toasts').children) el.innerHTML = this.toastRenderers.get(el)();
    }
    this.updateFieldBag();
    this.arrangeTouchCluster(!!input.touchMode && this.landscape.matches && mode !== 'hub');
    // Fixed sample clock: bars and numbers update together without flashing at frame rate.
    const sample = Math.floor(performance.now()/100);
    if (sample !== this.bindingSample) {
      this.bindingSample = sample;
      const focused=document.activeElement?.closest?.('#itemRow [data-row]');
      this.set('itemRow','html', raid.driving ? '' : chargeStrip(p,raid.time,
        !this.reducedMotion.matches && performance.now()/1000-this.lastBindingHighlight < .18 ? this.highlightedBinding : -1));
      if (focused && !focused.isConnected) $('itemRow').querySelector(`[data-row="${focused.dataset.row}"]`)?.focus({preventScroll:true});
      this.inspect?.refreshStrip();
    }
    // ---- DOM ----
    this.root.classList.toggle('driving', !!raid.driving);
    this.root.classList.toggle('skillAimed', !!input.sim?.skillPreview);
    this.root.classList.toggle('autoFiring', !!input.autoFire?.pressed);
    this.set('moveStickLabel', 'text', t(raid.driving ? 'Drive' : 'Move'));
    this.set('lookStickLabel', 'text', t(raid.driving ? 'Look' : 'Aim'));
    this.set('clockTime', 'text', raid.mode === 'raid' ? fmtClock(raid.clock) : t('TRAINING'));
    this.set('clockBand', 'text', raid.mode === 'raid' ? upper(BANDS[raid.band].name) : t('ANNEX'));
    this.set('nightFill', 'width', `${(raid.nl * 100).toFixed(1)}%`);
    const car = raid.driving, hpf = car ? car.hp / CAR_HP : clamp(p.hp / p.maxHp, 0, 1);
    this.set('hpCap', 'text', t(car ? 'Vehicle HP' : 'HEALTH'));
    if (car) {
      $('navDrive').setAttribute('aria-pressed', String(!!car.autodrive));
      this.set('navDriveState', 'text', t(car.autodrive ? 'On' : 'Off'));
    }
    this.set('hpFill', '--fill', `${(hpf * 100).toFixed(1)}%`);
    this.updateStatuses(raid);
    const barrier = p.barrier + p.shield;
    this.set('hpOrb', 'class', `orb${hpf < 0.3 ? ' low' : ''}${!car && barrier > 0 ? ' shield' : ''}`);
    this.updateResource(raid);
    this.updateMedSlot();
    this.set('hpText', 'text', car ? String(Math.ceil(car.hp)) : `${Math.ceil(p.hp)}${barrier > 0 ? ` +${Math.ceil(barrier)}` : ''}`);
    this.root.toggleAttribute('data-chapter', !!raid.chapter);
    // Pressure meter: how hard the horde is leaning on the operator.
    const th = raid.threat;
    let pressureDetail = '';
    if (raid.mode === 'raid') {
      const label = th.zone === 0 ? t('SHELTER · no pressure') : th.approach ? t('Covered approach · {s} s', { s: Math.ceil(60 - raid.time) }) : th.lesson ? t('LESSON · reinforcements held · {alive} hostile', { alive: th.alive }) : th.paused
        ? t('REINFORCEMENTS PAUSED · {alive} hostile', { alive: th.alive })
        : t('WAVE {wave} · next {seconds}s · {alive}/{target} hostile', { wave: th.wave, seconds: Math.ceil(th.nextWave), alive: th.alive, target: th.target });
      const trace = raid.traces.size ? t('Backtrace +{s}s', { s: raid.traces.size * TRACE_SECONDS }) : '';
      // Inside a mall tower: the height and which floor of how many, ahead of the pressure line.
      const at = storeyInfo(raid), floor = at ? (at.roof ? t('+{m} m · roof', { m: at.y }) : t('+{m} m · floor {n}/{total}', { m: at.y, n: at.storey + 1, total: at.storeys })) : '';
      const elite = lateStreet(raid) ? t('Elite watch') : '';
      pressureDetail = [floor, trace, elite, label].filter(Boolean).join(' · ');
      const cue = fieldPressure(th, raid.boss?.active, [floor, trace, elite]);
      this.set('threatLabel', 'text', cue.label);
      $('threat').toggleAttribute('data-urgent', !!cue.label);
      this.set('threatFill', 'width', `${(clamp(th.target ? th.alive / th.target : 0, 0, 1) * 100).toFixed(0)}%`);
      this.set('threat', 'class', cue.urgent ? 'warn' : '');
    } else this.set('threat', 'class', 'hidden');
    const Z = ZONES[raid.zone], T = TIERS[raid.tier];
    if (raid.mode === 'raid') {
      const details = t('T{tier} {zone}  HP x{hp}  LOOT x{loot}', {
        tier: raid.tier, zone: t(Z.label), hp: Math.min(8, Z.hp * (1 + 0.6 * raid.nl) * T.hp).toFixed(2), loot: Z.loot.toFixed(1),
      });
      this.set('zoneChip', 'text', `T${raid.tier} ${t(Z.label)}`);
      this.set('mapZoneDetail', 'text', `${fmtClock(raid.clock)} · ${upper(BANDS[raid.band].name)} · ${details} · ${pressureDetail}`);
      this.set('zoneChip', 'color', Z.css);
    } else {
      const details = t(raid.chapter ? 'Spindle Ward' : 'TRAINING ANNEX: no lethal damage');
      this.set('zoneChip', 'text', '');
      this.set('mapZoneDetail', 'text', details);
    }
    // The objective zone belongs to the mode (ui/hud-modes.js): the mainline's one lesson card,
    // the Annex step card, the range's target pips, or exploration's next live clock.
    const L = this.layout, board = L?.objective === 'board';
    if (L?.objective === 'lesson') this.set('lessonCard', 'html', fieldLessonHTML(raid));
    else if (L?.objective === 'steps') this.set('lessonCard', 'html', trainingCardHTML(raid, this.touchMode));
    else if (L?.objective === 'prologue') this.set('lessonCard', 'html', prologueCardHTML(raid, this.touchMode));
    else if (L?.objective === 'range') {
      this.set('rangeTargets', 'html', rangeTargetsHTML(raid.practice));
    }
    if (board) {
      const next = nextFieldClock(raid);
      this.set('questPanel', 'class', next ? 'frame' : 'frame hidden');
      if (next) {
        this.set('questTitle', 'text', t(next.name));
        this.set('objective', 'html', clocksHTML([next.clock]));
        this.show('objective', true);
      }
    }
    // The map owns the command's full instruction; its live deadline fits next to the clock.
    const step = commTarget(raid);
    this.set('commChip', 'html', clocksHTML(fieldBurstClocks(raid, step)));
    this.set('linkText', 'text', raid.links > 0 ? `×${raid.links}` : '');
    if (raid.links > 0) $('links').setAttribute('aria-label', t('{count} RESONANCE LINK{plural} OPEN', { count: raid.links, plural: raid.links > 1 ? 'S' : '' }));
    this.set('links', 'class', raid.links > 0 ? '' : 'hidden');
    // Route guidance: the walk to the followed activity, or to where it stops and why.
    const R = raid.route, rr = R && R.target ? R.result : null;
    this.set('routeChip', 'class', R && R.target ? (rr && (!rr.ok || rr.parked) ? 'blocked' : '') : 'hidden');
    if (R && R.target) {
      const target = R.target;
      $('routeChip').toggleAttribute('data-chapter-route', !!raid.chapter && target.key?.startsWith('chapter:'));
      this.set('routeSymbol', 'html', symbolHTML(markerStyle(raid, target)));
      const name = t(target.kind === 'extract' ? extractLabel(raid, raid.world.pois[target.id]) : target.label);
      this.set('routeName', 'text', name);
      $('routeSymbol').setAttribute('role', 'img');
      $('routeSymbol').setAttribute('aria-label', name);
      this.set('routeClocks', 'html', clocksHTML(siteTimers(raid, target.kind, target.id)));
      this.set('routeDist', 'text', this.touchMode && rr?.path.length && !rr.parked && !rr.arrived ? `${Math.round(rr.length)} m` : routeDistance(rr));
      this.set('routeWhy', 'text', routeReason(rr));
    }
    // The map stays still while it is open, so a new route redraws it here.
    if (this.mapOpen && (R && R.target ? R.target.key : '') !== this.routeShown) { this.renderRoutes(); this.minimap.drawFull(this.big, 640, raid); }
    // Skills.
    for (const s of this.skillEls) {
      const cd = p.cd[s.slot] || 0, max = s.slot === 'm1' ? 0 : (p.cdMax[s.slot] || 1);
      const frac = max > 0 ? clamp(cd / max, 0, 1) : 0;
      const shown = cd > 0.05 && max > 0 ? Math.ceil(cd) : 0;
      if (shown !== s.last) {
        s.last = shown; s.cdt.textContent = shown ? String(shown) : '';
      }
      const deg = Math.round(frac * 360);
      if (deg !== s.deg) { s.deg = deg; s.cdm.style.background = deg ? `conic-gradient(rgba(0,0,0,0.78) ${deg}deg, transparent 0)` : 'none'; }
      const empty = !skillResourcePresent(raid, s.slot) || (s.slot === 'r' && p.classId === 'surveyor' && raid.areas.some(a => a.kind === 'stake'));
      s.el.classList.toggle('emptyTool', empty);
      const ready = frac === 0 && !empty;
      // A Rifleman's M2 still fires while it cools when a cell is loaded.
      if (s.slot === 'm2') { const armed = !ready && p.cells > 0 && p.classId === 'rifleman'; if (armed !== s.armed) { s.armed = armed; s.el.classList.toggle('armed', armed); } }
      if (ready !== s.ready) { s.ready = ready; s.el.classList.toggle('ready', ready); }
    }
    this.renderStall(raid);
    this.updateOperation(raid, scene);
    // Anchor to the occupied edge, not to the old minimap size. While the counter
    // owns the right column, incoming warnings use the left rail under the brief.
    if (!this.touchMode && (this.toastLane.length || raid.stall)) {
      const z = uiScale(), hud = this.root.getBoundingClientRect();
      const nav = $(L?.minimap === 'none' ? 'rangeTargets' : 'mapWrap').getBoundingClientRect();
      if (this.toastLane.length) {
        // The prologue keeps Bag even though it has neither radar nor range targets.
        const bag = $('hudBag').getBoundingClientRect();
        const col = raid.stall ? this.root.querySelector('.mission').getBoundingClientRect()
          : nav.bottom >= bag.bottom ? nav : bag;
        this.set('toasts', 'top', `calc(${Math.max(0, (col.bottom - hud.top) / z)}px + var(--field-gap))`);
      }
      if (raid.stall) {
        const rail = $('actionBar').getBoundingClientRect();
        const start = Math.max(hud.top, nav.bottom), end = rail.height ? rail.top : hud.bottom;
        this.set('stall', 'top', `calc(${(start - hud.top) / z}px + var(--field-gap))`);
        this.set('stall', 'maxHeight', `max(0px, calc(${(end - start) / z}px - 2 * var(--field-gap)))`);
      }
    } else if (this.touchMode) {
      this.set('toasts', 'top', ''); this.set('stall', 'top', ''); this.set('stall', 'maxHeight', '');
    }
    // Toasts age with the HUD; a warning ages only while it can be seen.
    if (this.toastLane.length) for (const gone of laneAge(this.toastLane, dt, (x) => x.el.checkVisibility ? x.el.checkVisibility() : x.el.getClientRects().length > 0)) gone.el.remove();
    // Banner and Relay.
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $('banner').classList.add('hidden');
    // A teaching mode tags a lesson line and gives it longer to read (comms-delivery); a spoken
    // line shows its speaker's tag and portrait instead (PR-O2).
    const up = advanceLine(this, dt, (e) => this.radioValid(e), (e) => lineHold(L, e, inputHint(e.text, this.touchMode)));
    if (up) {
      this.relayLine = up.line.text;
      $('relay').classList.remove('hidden');
      paintRelayBox({ box: $('relay'), avatar: $('relayAvatar'), glyph: $('relayGlyph'), tag: $('relayTag'), noise: $('relayNoise') }, up.line, up.hold, t(K.lessonTag));
    } else if (up === false) $('relay').classList.add('hidden');
    if (this.relayT > 0) this.set('relayText', 'text', inputHint(this.relayLine, this.touchMode));
    // Boss bar.
    const B = raid.boss;
    const bossOn = !!(B && B.active && !B.e.dead);
    this.set('bossBar', 'class', bossOn ? (B.unfinished ? 'unfinished' : '') : 'hidden');
    if (bossOn) {
      this.set('bossName', 'html', `${icon('boss')}<span class="bossIdentity">${upper(ENEMIES[B.e.kind].name)} · </span><span>${t('PHASE {phase}', { phase: B.phase })}</span>`);
      this.set('bossFill', 'width', `${(clamp(B.e.hp / B.e.maxHp, 0, 1) * 100).toFixed(1)}%`);
      this.set('bossPoiseFill', 'width', `${B.e.staggerT > 0 ? 100 : (clamp(B.poise / (B.e.maxHp * 0.07), 0, 1) * 100).toFixed(0)}%`);
      const tactic = bossTactic(B);
      this.set('bossHint', 'html', `<span class="bossAdvice">${tactic.full}</span><span class="bossAction">${tactic.short}</span>`);
    }
    // Minimap (10 Hz is plenty).
    this.miniT = (this.miniT || 0) - dt;
    const signalFx = this.scanEffectsOn(raid);
    // Paint the first and final echo frames immediately; the 10 Hz sampler otherwise
    // leaves a stale ring on screen after the UI clock has reached rest.
    const echoVisible = signalFx && scanPaintProgress(raid) < 1;
    if (this.miniT <= 0 || this.miniComm !== step || this.lastEchoVisible !== echoVisible) {
      this.lastEchoVisible = echoVisible;
      this.miniComm = step;
      this.miniT = 0.1;
      const at = !this.touchMode && !input.locked && !this.mapOpen && !this.invOpen && canvasPoint(this.mini.canvas, input.mouse.x, input.mouse.y);
      this.minimap.syncStoreys();
      // A mode without a minimap (the hall, the range) does not paint one behind the scenes.
      if (L?.minimap !== 'none') this.minimap.draw(this.mini, 208, raid, raid.world.annex ? 80 : 110, signalFx);
      // What the marker under the pointer means, beside the minimap.
      this.showMiniHover(at);
      if (this.mapOpen) this.minimap.drawFull(this.big, 640, raid);
    }

    this.drawOverlay(raid, scene, dt, input);
  }

  // ---- the Margin Clerk's counter (sim/clerk.js) ----
  // Rows are rebuilt only when what they say changes, so a press is never lost to a redraw;
  // the clock, health and threat line updates on its own.
  stallRowsOf(v) {
    const rows = v.rows.map((r) => ({ act: `pick:${r.id}`, row: r }));
    rows.push({ act: 'loan' });
    return rows;
  }
  phoneStallActive() {
    return this.touchMode && this.phoneShop.matches && !document.documentElement.classList.contains('padNav');
  }
  renderStall(raid) {
    const v = raid.stall ? stallView(raid) : null;
    if (!v) { if (this.stallKey !== '') { this.stallKey = ''; this.stallCard = null; $('stall').classList.add('hidden'); $('stall').innerHTML = ''; } return; }
    const list = this.stallRowsOf(v);
    this.stallSel = clamp(this.stallSel, 0, list.length - 1);
    const L = v.loan, P = v.pending;
    const compact = this.phoneStallActive();
    const key = JSON.stringify([compact, this.stallCard, v.id, v.rows.map((r) => [r.id, r.left, r.price]), P, v.note, v.amount, L.ok, L.max, L.why, v.busy, v.armed, this.stallSel, this.touchMode]);
    const el = $('stall');
    if (key !== this.stallKey) {
      this.stallKey = key;
      const btn = (act, label, cls = '', dis = false) => `<button data-stall="${act}" class="${cls}"${dis ? ' disabled' : ''}>${label}</button>`;
      const terms = t('Sells for raid Credits only. Never buys back. Credits do not leave with you unless you extract.');
      const rowDetail = row => row.view
        ? `${t(RARITY[row.view.rarity].name)} · ${t('Item Power {power}', { power: row.view.ilvl })} · ${row.view.w}×${row.view.h} · ${t('{kg} kg', { kg: row.view.kg })} · ${t('Sealed bid')} ${row.view.bid}¤`
        : t(row.detail);
      const cap = () => t('Cap {cap} this visit · bank {cash} Cash · you qualify for up to {max} (100 Cash banked per Credit)', { cap: L.cap, cash: L.cash, max: L.max });
      const quote = () => P.row === 'loan'
        ? `${t(loanText(P.amount))} ${t('If the tab closes during the raid, the same Cash is taken at the next load, with no raid rewards.')}`
        : t('Pay {credits} Credits for: {item}', { credits: P.price, item: t(v.rows.find(r => r.id === P.row)?.name || '') });
      const top = `<div class="sTop"><b>${t('MARGIN CLERK')} · ${v.ref}</b><span id="stallClock"></span>${btn('close', t('Close'), 'small sX')}</div>`;
      el.classList.remove('hidden');
      if (compact) {
        const selected = P?.row || this.stallCard;
        const row = v.rows.find(r => r.id === selected);
        const due = t('{due} Cash due', { due: (v.amount ?? 1) * CLERK.REPAY });
        const note = v.note ? `<div class="sNote">${t(v.note)}</div>` : '';
        const detail = row ? rowDetail(row) + (row.left > 1 ? ` · ×${row.left}` : '') : '';
        let body;
        if (row || selected === 'loan') {
          let actions = btn('back', t('Back'));
          let facts;
          if (P) {
            actions += btn('confirm', t(P.row === 'loan' ? 'Confirm loan' : 'Confirm'), 'primary', !v.armed || v.busy);
            facts = `<b>${quote()}</b>${row ? `<div>${detail}</div>` : ''}${!v.armed ? `<div>${t('Release Interact to confirm')}</div>` : ''}`;
          } else if (row) {
            facts = `<b>${t(row.name)} · ${t('{credits} Credits', { credits: row.price })}</b><div>${detail}</div>`;
          } else {
            if (L.ok) actions += `${btn('amt:-1', '−')}<b>${v.amount}</b>${btn('amt:+1', '+')}${btn('borrow', t('Borrow'), 'primary')}`;
            facts = `<b>${t('Credit advance')}${L.ok ? ' · ' + due : ''}</b><div>${L.ok ? cap() : t(L.why)}</div>`;
          }
          body = `<section class="sPhoneCard"><div class="sCardActions">${actions}</div>${note}${facts}${row ? `<div class="sTerms">${terms}</div>` : ''}</section>`;
        } else {
          const rows = v.rows.map(r => {
            const price = r.left ? `<span aria-hidden="true">${icon('credits')} ${r.price}</span><span class="vh">${t('{credits} Credits', { credits: r.price })}</span>` : t('Sold out');
            return btn(`pick:${r.id}`, `<span>${t(r.name)}</span><span class="sPrice">${price}</span>`, 'sRow', !r.left);
          });
          rows.push(btn('loan', `<span>${t('Credit advance')}</span><span class="sPrice">${L.ok ? due : '›'}</span>`, 'sRow'));
          body = `<div class="sRows">${rows.join('')}</div>${note}`;
        }
        el.innerHTML = `${top}<div id="stallLive"></div>${body}`;
        el.scrollTop = 0;
      } else {
        const rowHtml = list.map(({ act, row }, i) => {
          const on = i === this.stallSel ? ' sel' : '';
          if (!row) {
            const amt = v.amount ?? 0;
            const body = L.ok
              ? `<div class="sd">${cap()}</div>
                <div class="sLoan">${btn('amt:-1', '−', 'small', !L.ok)}<b>${amt}</b>${btn('amt:+1', '+', 'small', !L.ok)}${btn('borrow', t('Borrow'), 'small primary', !L.ok || v.amount == null)}</div>`
              : `<div class="sd bad">${t(L.why)}</div>`;
            return `<div class="sRow loan${on}"><div class="sh"><span>${t('Credit advance')}</span><span>${L.ok ? t('{due} Cash due', { due: (v.amount || 0) * CLERK.REPAY }) : ''}</span></div>${body}</div>`;
          }
          const out = row.left <= 0;
          return `<button data-stall="${act}" class="sRow${on}${out ? ' out' : ''}"${out ? ' disabled' : ''}><div class="sh"><span>${row.art ? icon(row.art) + ' ' : ''}${t(row.name)}</span><span class="sPrice">${out ? t('Sold out') : t('{credits} Credits', { credits: row.price })}${row.left > 1 ? ` · ×${row.left}` : ''}</span></div><div class="sd">${rowDetail(row)}</div></button>`;
        }).join('');
        let confirmHtml = '';
        if (P) {
          confirmHtml = `<div class="sConfirm"><div>${quote()}</div><div class="sBtns">${btn('confirm', t(P.row === 'loan' ? 'Confirm loan' : 'Confirm'), 'primary', !v.armed || v.busy)}${btn('back', t('Back'))}</div>${!v.armed ? `<small>${t('Release Interact to confirm')}</small>` : ''}</div>`;
        }
        el.innerHTML = `<div class="sHead">${top}<div id="stallLive"></div></div>
          <div class="sTerms">${terms}</div>
          <div class="sRows">${rowHtml}</div>${confirmHtml}${v.note ? `<div class="sNote">${t(v.note)}</div>` : ''}
          <div class="sFoot">${btn('close', `${t('Leave the counter')}<span class="keyDesktop"> · Esc</span>`)}<span class="keyDesktop">${t('↑↓ choose · Enter select · Backspace back')}</span></div>`;
        // A question waiting for its answer is always in view.
        const ask = el.querySelector('.sConfirm') || el.querySelector('.sNote');
        if (ask) el.scrollTop = Math.max(el.scrollTop, ask.offsetTop + ask.offsetHeight - el.clientHeight + 8);
      }
    }
    $('stallClock').textContent = t('Leaves in {time}', { time: clerkClock(v.leaves) });
    $('stallLive').textContent = t('HP {hp}/{max} · {threats} hostile within 20 m · {credits} Credits', { hp: Math.ceil(v.hp), max: Math.ceil(v.maxHp), threats: v.threats, credits: v.credits });
  }
  stallAct(act) {
    const raid = this.raid;
    if (!raid || !raid.stall) return;
    const v = stallView(raid);
    if (!v) return;
    // The phone card only discloses the choice; the clerk still validates and settles it.
    if (this.phoneStallActive()) {
      if (act.startsWith('pick:')) this.stallCard = act.slice(5);
      else if (act === 'loan') this.stallCard = 'loan';
      else if (act === 'confirm' || act === 'back') this.stallCard = act === 'back' && v.pending?.row === 'loan' ? 'loan' : null;
    }
    if (act.startsWith('pick:')) { const id = act.slice(5); this.stallSel = Math.max(0, v.rows.findIndex((r) => r.id === id)); stallPick(raid, id); }
    else if (act.startsWith('amt:')) stallAmount(raid, (v.amount ?? 0) + Number(act.slice(4)));
    else if (act === 'borrow') stallBorrow(raid);
    else if (act === 'confirm') stallConfirm(raid);
    else if (act === 'back') stallBack(raid);
    else if (act === 'close') closeStall(raid, 'closed');
    else if (act === 'loan') { this.stallSel = v.rows.length; if (v.amount == null) stallAmount(raid, 1); }
    this.stallKey = null;
  }
  // Desktop keys at the counter: arrows choose a row, Enter selects or confirms, Backspace goes back.
  stallKeys(input) {
    const raid = this.raid, v = raid && raid.stall && stallView(raid);
    if (!v) return;
    const list = this.stallRowsOf(v);
    if (input.take('ArrowUp')) { this.stallSel = (this.stallSel + list.length - 1) % list.length; this.stallKey = null; }
    if (input.take('ArrowDown')) { this.stallSel = (this.stallSel + 1) % list.length; this.stallKey = null; }
    const loanRow = this.stallSel === list.length - 1;
    if (loanRow && input.take('ArrowLeft')) this.stallAct('amt:-1');
    if (loanRow && input.take('ArrowRight')) this.stallAct('amt:+1');
    if (input.take('Backspace')) this.stallAct('back');
    if (input.take('Enter') || input.take('NumpadEnter')) {
      if (v.pending) this.stallAct('confirm');
      else if (loanRow) this.stallAct(v.amount == null ? 'loan' : 'borrow');
      else this.stallAct(list[this.stallSel].act);
    }
  }

  // Right instrument: the class resource (doc 64, Package 2). Cells fill a three-part bar with a pip
  // each; momentum is a plain bar; the Summoner shows carried sentries and a radio light. Venom
  // lives on its hosts, so the Handler's panel only counts them.
  // Class instrument. Venom lives on its hosts; the Handler counts infected bodies.
  updateResource(raid) {
    const p = raid.player, R = CLASS_RESOURCE[p.classId], pip = (cls) => `<i class="pip${cls ? ' ' + cls : ''}"></i>`;
    let fill = 0, text = '', cap = '', pips = '', ready = false;
    if (p.classId === 'rifleman') {
      fill = (p.cells + p.cellProg / raid.skillBuild.slots.m1.params.roundsPerCell) / R.cells; text = `${p.cells}/${R.cells}`; cap = 'CELLS'; ready = p.cells > 0;
      for (let i = 0; i < R.cells; i++) pips += pip(i < p.cells ? 'on' : '');
    } else if (p.classId === 'blade') {
      fill = p.momentum / R.max; text = String(Math.floor(p.momentum)); cap = 'MOMENTUM'; ready = p.momentum >= R.max;
    } else if (p.classId === 'summoner') {
      const { m2, r } = raid.skillBuild.slots, price = activeWing(raid) ? r.params.bomb : r.params.launch;
      const links = signalLinks(raid).map(rate => `<i class="linkStroke" style="height:${Math.ceil(rate * 3)}px"></i>`).join('');
      const bar = (name, value, max, cost, slot, strokes = '') => `<div class="yardMeter"><span>${t(name)} ${strokes}</span><small>${slot} ${cost}</small><b>${Math.floor(value)}/${max}</b><i class="track" style="--level:${Math.floor(100*value/max)}%;--price:${100*cost/max}%"></i></div>`;
      pips = bar('Reserve Power',p.reserve,R.reserveMax,m2.params.cost,'M2') + bar('Radio',p.radio,R.radioMax,price,activeWing(raid) ? 'M1' : 'R',links);
    } else if (R.meter) {
      const n = p[R.meter]; fill = n / R.max; text = `${n}/${R.max}`; cap = R.label; ready = n > 0;
      for (let i = 0; i < R.max; i++) pips += pip(i < n ? 'on' : '');
      // Seamwright: the combo toward the next charge, as smaller hollow-or-lit ticks.
      if (R.combo) for (let i = 0; i < R.combo; i++) pips += pip(i < Math.floor((p.comboPoints || 0) + 1e-9) ? 'combo on' : 'combo');
    } else {
      let n = 0;
      for (const e of raid.enemies) if (e.st.venom > 0 && raid.isTarget(e)) n++;
      // The well fills with the infection out in the room: five hosts is a full orb.
      cap = 'INFECTED'; text = String(n); ready = n > 0; fill = n / 5;
    }
    if (this.clusterMounted) {
      const resource = p.classId === 'summoner' ? p.radio / R.radioMax : fill;
      this.set('skillBar', '--ult-resource', `${(clamp(resource, 0, 1) * 100).toFixed(1)}%`);
    }
    this.set('ultFill', '--fill', `${(clamp(fill, 0, 1) * 100).toFixed(1)}%`);
    this.set('ultOrb', 'class', `orb ult res-${p.classId}${ready ? ' ready' : ''}`);
    this.set('ultText', 'text', text);
    this.set('ultCap', 'text', t(cap));
    this.set('ultPips', 'html', pips);
  }

  // Statuses on the operator, one picture each: a lurker's sap (its source never shows) and the
  // Matron's venom as three separate statuses: drain, slowed movement, susceptibility. Each entry
  // is [label, colour, art, short readout]; the chip names itself for its first few seconds,
  // then keeps only the picture and its count or clock.
  statusChips(raid) {
    const p = raid.player, out = [];
    if (p.webT > 0) out.push(['SILKBOUND', '#a6e1ff', 'web']);
    if (p.vNumbT > 0) out.push(['NUMB GRIP', '#e6ad75', 'numb']);
    if (p.trafficT > 0) out.push([message('EMERGENCY TRAFFIC · {s}s', { s: Math.ceil(p.trafficT) }), '#ff987c', 'traffic']);
    if (raid.enemies.some(e => !e.dead && e.stamp)) out.push(['HEELPRINT · STAY IN RING', '#eab763', 'heelprint']);
    if (p.sapT > 0) out.push(['SAPPED', '#b9a6ff', 'sapped']);
    if (p.vDrainT > 0) out.push([{ source: 'VENOM DRAIN x{count}', values: { count: p.vDrain } }, '#8dff5a', 'venom_drain']);
    if (p.vSlowT > 0) out.push(['SLOWED', '#7ad7ff', 'slowed']);
    if (p.vSusT > 0) out.push(['SUSCEPTIBLE', '#ff8a6a', 'susceptible']);
    // Curses taken at a Cursed Cache last until extraction (doc 20).
    if (raid.evts) for (const id of raid.evts.curses) out.push([{ source: 'CURSE: {name}', values: { name: { source: CURSES[id].name } } }, '#c79bff', 'curse']);
    if (!p.air && (p.fy === 18 || p.fy === 24)) {
      const towers = raid.world?.scenes?.find(s => s.kind === 'hotel')?.towers;
      if (towers?.some(({ foot: [x0, z0, x1, z1] }) => p.x >= x0 && p.x < x1 && p.z >= z0 && p.z < z1)) {
        out.push([p.fy === 24 ? 'Selvedge Loft +24 m' : 'Pleat Exchange +18 m', '#e9c68d', 'elevation', `+${p.fy} m`]);
      }
    }
    if (p.reels) out.push([{ source: 'SPINDLE REEL x{count}', values: { count: p.reels } }, '#ffc47e', 'spindle_reel']);
    if (p.air?.reeled) out.push(['REEL BRAKING', '#9fe8ff', 'spindle_reel']);
    if (p.braceUntil > raid.time) out.push([{ source: 'WICKERBRACE {s}s', values: { s: Math.ceil(p.braceUntil - raid.time) } }, '#9fe8c4', 'wickerbrace_ampoule']);
    if (p.wreckage > 0) out.push([{ source: 'WRECKAGE x{count}', values: { count: p.wreckage } }, '#60e8c7', 'seam_wreckage']);
    // A clip-on descent line carried for the next drop (doc 64 Package 8).
    if (p.descentLines > 0) out.push([{ source: 'DESCENT LINE x{count}', values: { count: p.descentLines } }, '#9fe8ff', 'descent_line']);
    return out;
  }
  updateStatuses(raid) {
    const seen = this.statusSeen ||= new Map(), live = new Set(), now = raid.time;
    const html = this.statusChips(raid).map(([label, col, art, short]) => {
      const name = t(label), v = typeof label === 'object' ? label.values || {} : {};
      const key = `${art}|${typeof label === 'object' ? label.source + (v.name?.source || '') : label}`;
      live.add(key);
      if (!seen.has(key)) seen.set(key, now);
      const readout = short ?? (v.count != null ? `×${v.count}` : v.s != null ? `${v.s}s` : '');
      return statusChipHtml(name, col, art, readout, now - seen.get(key) < STATUS_NAME_SECONDS);
    }).join('');
    for (const key of seen.keys()) if (!live.has(key)) seen.delete(key);
    this.set('statusRow', 'html', html);
  }

  // The same resource beside the reticle, where the player is already looking.
  drawResourceCue(g, raid, x, y, r, col) {
    const p = raid.player, R = CLASS_RESOURCE[p.classId], dim = 'rgba(255,255,255,0.28)';
    g.lineCap = 'butt';
    if (p.classId === 'blade') {
      // Momentum: an arc under the reticle that fills from the left.
      const a0 = Math.PI * 0.8, span = Math.PI * 0.6, f = clamp(p.momentum / R.max, 0, 1);
      g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.arc(x, y, r, a0, a0 - span, true); g.stroke();
      if (f > 0) { g.lineWidth = 2.5; g.strokeStyle = f >= 1 ? '#fff' : col; g.beginPath(); g.arc(x, y, r, a0, a0 - span * f, true); g.stroke(); }
      return;
    }
    const sq = (px, on, hollow) => {
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(px - 1, y + r + 2, 7, 7);
      if (on) { g.fillStyle = col; g.fillRect(px, y + r + 3, 5, 5); } else { g.strokeStyle = hollow ? col : dim; g.lineWidth = 1; g.strokeRect(px + 0.5, y + r + 3.5, 4, 4); }
    };
    if (R.meter) {
      for (let i = 0; i < R.max; i++) sq(x - R.max * 4.5 + 0.5 + i * 9, i < p[R.meter], false);
      // Seamwright combo: a hairline under the charges that fills toward the next one.
      if (R.combo && p.comboPoints > 0) { g.fillStyle = col; g.fillRect(x - R.max * 4.5 + 0.5, y + r + 11, (R.max * 9 - 2) * Math.min(1, p.comboPoints / R.combo), 1.5); }
    } else if (p.classId === 'rifleman') {
      // Cells: six pips under the reticle, with a hairline for the next one.
      for (let i = 0; i < R.cells; i++) sq(x - 25 + i * 9, i < p.cells, false);
      if (p.cells < R.cells && p.cellProg > 0) { g.fillStyle = col; g.fillRect(x - 25, y + r + 11, 50 * p.cellProg / raid.skillBuild.slots.m1.params.roundsPerCell, 1.5); }

    }
  }

  resetHitMark() { this.hitRank = 0; this.hitT = 0; this.spread = 0; }
  ageHitMark(dt) {
    this.spread = Math.max(0, this.spread - dt * 2.2);
    this.hitT = Math.max(0, this.hitT - dt);
    if (!this.hitT) this.hitRank = 0;
  }
  drawHitMark(g, x, y) {
    const rank = this.hitRank;
    g.strokeStyle = rank === 3 ? '#ff4d5a' : rank === 2 ? '#ffd76a' : '#ffffff';
    g.lineWidth = rank === 3 ? 3 : 2;
    g.beginPath();
    if (rank === 2) {
      // A diamond for a crit. The open center leaves the target visible.
      g.moveTo(x, y - 10); g.lineTo(x + 10, y); g.lineTo(x, y + 10); g.lineTo(x - 10, y); g.closePath();
    } else {
      // Four slashes for a hit; crossbars join each pair into an hourglass on a kill.
      for (const dy of [-1, 1]) {
        for (const dx of [-1, 1]) { g.moveTo(x + dx * 5, y + dy * 5); g.lineTo(x + dx * 11, y + dy * 11); }
        if (rank === 3) g.lineTo(x - 11, y + dy * 11);
      }
    }
    g.stroke();
  }

  // ---- world-space overlay: bars, awareness arcs, numbers, reticle ----
  drawOverlay(raid, scene, dt, input) {
    const cv = this.overlay, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.floor(W * dpr) || cv.height !== Math.floor(H * dpr)) { cv.width = Math.floor(W * dpr); cv.height = Math.floor(H * dpr); }
    const g = this.ctx, s = this.scr, p = raid.player, cam = scene.cam;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';

    const cue = input.sim?.seekCue;
    const held = input.sim?.skillPreview?.target ?? cue?.target ?? input.autoFire?.target;
    // A lethal cast still marks the spot it struck for the rest of its receipt.
    const projected = held && raid.isTarget(held) ? scene.toScreen(held.x, raid.aimHeightOf(held), held.z, W, H, s)
      : cue && held===cue.target && scene.toScreen(...cue.impact, W, H, s);
    if (projected) {
      const [x,y] = s;
      g.save(); g.strokeStyle = CLASSES[p.classId].css; g.lineWidth = 1; g.beginPath();
      for (const side of [-1,1]) {
        g.moveTo(x+side*6,y-7); g.lineTo(x+side*10,y-7); g.lineTo(x+side*10,y+7); g.lineTo(x+side*6,y+7);
      }
      g.stroke(); g.restore();
    }

    // Drawing may cross the blend midpoint after the simulation sampled the plan cursor.
    const rx = cam.shoulder ? W / 2 : (1 + input.ndcX) * W / 2, ry = cam.shoulder ? H / 2 : (1 - input.ndcY) * H / 2;
    // Command Hub: each station's name and its staff's post, over the figure, in the
    // station's colour. The one the checklist points to carries a marker.
    if (raid.mode === 'hub') {
      for (const q of raid.world.pois) {
        if (q.type !== 'station' && q.type !== 'deploy') continue;
        const st = q.type === 'station', x = st ? q.nx : q.x, z = st ? q.nz : q.z;
        if (!scene.toScreen(x, st ? 3.35 : 2.4, z, W, H, s)) continue;
        const c = st ? q.col : (raid.deployBlock ? [1, 0.62, 0.15] : [0.2, 1, 0.45]), css = `rgb(${c.map((v) => Math.round(Math.min(1, v) * 255)).join(',')})`;
        const name = upper(q.name), next = st ? raid.hubNext === q.station : raid.hubNext === 'elevator';
        g.font = '700 12px ui-sans-serif, system-ui';
        const wd = Math.max(g.measureText(name).width, 60) + 20;
        g.fillStyle = 'rgba(8,14,18,0.82)'; g.fillRect(s[0] - wd / 2, s[1] - 19, wd, st ? 32 : 20);
        g.fillStyle = css; g.fillRect(s[0] - wd / 2, s[1] - 19, next ? wd : 16, 2);
        g.fillText(next ? `▶ ${name}` : name, s[0], s[1] - 8);
        if (st) { g.font = '500 10px ui-monospace, Menlo'; g.fillStyle = '#98adb3'; g.fillText(t(q.role), s[0], s[1] + 5); }
      }
    }

    // Passive sense follows signal strength. A stationary operator sees a steady edge.
    if (raid.passive > 0.02) {
      const a = raid.passive * 0.12;
      const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.72);
      gr.addColorStop(0, 'rgba(255,46,154,0)'); gr.addColorStop(1, `rgba(255,46,154,${a.toFixed(3)})`);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }

    for (const gun of raid.summons) {
      if (!gun.post || !scene.toScreen(gun.x,raid.bodyY(gun)+1.9,gun.z,W,H,s)) continue;
      const [x,y] = s;
      if (gun.kind === 'double') {
        g.fillStyle = '#60e8c7'; g.font = '600 10px ui-monospace, Menlo';
        g.fillText(t('{seconds}s', { seconds: Math.ceil(gun.t) }), x, y-8); continue;
      }
      g.fillStyle = '#091318'; g.fillRect(x-20,y-2,40,5);
      g.fillStyle = '#ffcf4a'; g.fillRect(x-19,y-1,38*gun.hp/gun.maxHp,3);
      g.font = '600 10px ui-monospace, Menlo'; g.fillText(t('{hp} HP · {time}s',{hp:Math.ceil(gun.hp),time:Math.ceil(gun.t)}),x,y-8);
    }
    for (const e of raid.enemies) {
      if (e.dead || e.untargetable) continue;
      const hostile = e.state === 'hunt' || e.state === 'revealing' || e.state === 'static';
      // Over a body that still looks human, only a completed Scan names anything (lurkers.js).
      const tag = hostile ? null : overhead(raid, e);
      if (!hostile && !tag) continue;
      // Bars hang just over each creature's real height, including a flying target and the Order cone.
      const top = (hostile ? bodyTop(e) : (e.fy || 0) + 1.9) + 0.25;
      if (!scene.toScreen(e.x, top, e.z, W, H, s)) continue;
      const x = s[0], y = s[1];
      if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue;
      if (hostile) {
        if (e.silk) { g.font = '600 11px ui-monospace, monospace'; g.fillStyle = '#ffe5a3'; g.fillText(e.silk === 'egg' ? t('Bridle Egg · {s}s', { s: Math.ceil(e.hatch) }) : t('Yoke Sac'), x, y - 14); }
        if (e.hp < e.maxHp || e.elite) {
          const bw = e.elite ? 58 : e.kind === 'brute' ? 48 : 34;
          g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(x - bw / 2 - 1, y - 4, bw + 2, 6);
          g.fillStyle = e.elite ? '#ffd76a' : '#ff4d6e'; g.fillRect(x - bw / 2, y - 3, bw * clamp(e.hp / e.maxHp, 0, 1), 4);
          if (e.plate > 0) { g.fillStyle = '#74a6ff'; g.fillRect(x - bw / 2, y - 6, bw * clamp(e.plate / (e.maxHp * 0.2), 0, 1), 2); }
        }
        if (e.elite) {
          g.font = '600 10px ui-sans-serif, system-ui'; g.fillStyle = AFFIXES[e.elite[0]].css;
          g.fillText(e.elite.map((a) => upper(AFFIXES[a].name)).join(' · '), x, y - 13);
        }
        // A Brute blown after its charge: the opening to punish.
        if (e.winded && e.mode === 'recover') { g.font = '700 11px ui-sans-serif, system-ui'; g.fillStyle = '#ffd76a'; g.fillText(upper('Overextended'), x, y - (e.elite ? 26 : 13)); }
        // A Shrike down on the paving after its dive: the opening to cut it.
        if (e.flier && e.mode === 'grounded') { g.font = '700 11px ui-sans-serif, system-ui'; g.fillStyle = '#ffd76a'; g.fillText(upper('Grounded'), x, y - (e.elite ? 26 : 13)); }
        if (e.flier && e.mode !== 'grounded') {
          const agl = Math.max(0, e.ay - raid.world.floorAt(e.x, e.z));
          const label = `↥ ${agl.toFixed(1)} m`, yy = y - (e.elite ? 26 : 13);
          g.font = '600 11px ui-monospace, monospace';
          const width = g.measureText(label).width + 8;
          g.fillStyle = 'rgba(8,14,18,0.82)'; g.fillRect(x - width / 2, yy - 7, width, 14);
          g.fillStyle = e.kind === 'bellows' ? '#ffd09a' : '#b5e2ee'; g.fillText(label, x, yy);
        }
        // Status pictures: Suppression, Exposed, Mark, Offset mark, Venom, Plague, Fray and
        // bleeding, each with its stack count when it has more than one.
        const st = e.st; let px = x - 14;
        const pip = (n, col, art) => {
          if (drawArt(g, art, px + 5, y + 9, 11, col)) {
            px += 12;
            if (n > 1) { g.save(); g.font = '700 9px ui-monospace, Menlo'; g.textAlign = 'left'; g.fillStyle = col; g.fillText(String(n), px - 1, y + 12); g.restore(); px += 7; }
          } else for (let i = 0; i < n; i++) { g.fillStyle = col; g.fillRect(px, y + 5, 4, 4); px += 6; }
        };
        if (st.supp > 0) pip(st.supp, '#5cd0ff', 'suppressed');
        if (st.exposedT > 0) pip(1, '#ff5c84', 'exposed');
        if (st.markT > 0) pip(1, '#ffcf4a', 'marked');
        if (st.offsetMark) pip(1, '#c9a8ff', 'offset_mark');
        if (st.venom > 0) pip(st.venom, '#8dff5a', 'venom');
        if (st.plagueT > 0) pip(1, '#d966ff', 'plague');
        if (st.fray) pip(1, '#ff859b', 'fray');

        // What a Wither Cloud would rupture from this host now.
        if (st.venom > 0 && p.classId === 'toxic') { g.font = '600 10px ui-monospace, Menlo'; g.fillStyle = '#c8ff9a'; g.textAlign = 'left'; g.fillText(String(Math.round(raid.rupturePreview(e))), px + 1, y + 7); g.textAlign = 'center'; }
      } else {
        // The same plain bar on the same apparent body for a hurt innocent and a hurt disguise.
        if (tag.hurt !== null) {
          g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x - 15, y + 8, 30, 4);
          g.fillStyle = '#c9d3db'; g.fillRect(x - 14, y + 9, 28 * clamp(tag.hurt, 0, 1), 2);
        }
        g.font = '600 10px ui-sans-serif, system-ui';
        if (tag.tag === 'traced') {
          // Scan result only: the awareness arc while the Resonance Link is open, then the name.
          g.lineWidth = 3;
          g.strokeStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.arc(x, y - 4, 9, 0, 6.283); g.stroke();
          g.strokeStyle = tag.aware > 0.7 ? '#ff4d5a' : '#ff2e9a';
          g.beginPath(); g.arc(x, y - 4, 9, -Math.PI / 2, -Math.PI / 2 + 6.283 * clamp(tag.aware, 0, 1)); g.stroke();
          if (tag.kind) {
            g.fillStyle = '#ff8ac6';
            const label = `${upper(tag.kind)} ${tag.pct}%`;
            if (tag.elite) drawSignal(g, this.signals, 'elite', x - g.measureText(label).width / 2 - 13, y - 32, 12);
            g.fillText(label, x, y - 22);
            if (tag.play) g.fillText(upper(tag.play), x, y + 16);
          }
        } else if (tag.tag === 'trace') {
          // A uniform's longer trace: the same readout for the real soldier and an impostor.
          g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x - 19, y - 2, 38, 4);
          g.fillStyle = '#9fe8ff'; g.fillRect(x - 18, y - 1, 36 * clamp(tag.share, 0, 1), 2);
          g.fillText(t('TRACING {s}s', { s: tag.s }), x, y - 10);
        } else if (tag.tag === 'human') {
          g.fillStyle = '#b8c8d6';
          g.fillText(t('HUMAN'), x, y - 4);
        }
      }
    }

    // Keep the original reading windows. Travel ends by 200 ms; only the final 120 ms fade.
    const still = this.reducedMotion?.matches;
    const readoutAlpha = (age, life) => still ? 1 : clamp((life - age) / 0.12, 0, 1);
    const paintAt = performance.now();
    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i];
      // A damage event delivered this frame did not exist for the whole preceding dt.
      n.t += n.t === 0 && n.bornAt != null ? Math.min(dt, (paintAt - n.bornAt) / 1000) : dt;
      const life = n.text ? (n.sub ? 1.2 : 0.8) : 0.75;
      if (n.t >= life) { this.nums.splice(i, 1); continue; }
      const rise = still ? 0 : Math.min(n.t / 0.2, 1) * 0.5;
      if (!scene.toScreen(n.x, n.h + rise + scene.gy(n.x, n.z), n.z, W, H, s)) continue;
      g.globalAlpha = readoutAlpha(n.t, life);
      if (n.text) {
        g.font = '700 12px ui-sans-serif, system-ui'; g.fillStyle = '#9fe8ff'; g.fillText(t(n.text), s[0], s[1]);
        if (n.sub) { g.font = '600 10px ui-sans-serif, system-ui'; g.fillText(t(n.sub), s[0], s[1] + 13); }
      }
      else if (n.credit) { g.font = '600 11px ui-monospace, Menlo'; g.fillStyle = '#7fe9ff'; g.fillText(`+${n.amount}`, s[0], s[1]); }
      else {
        const scale = still ? 1 : 1 + 0.2 * Math.max(0, 1 - n.t / 0.09);
        const size = n.crit ? 17 : n.dot ? 11 : 13;
        g.font = `${n.crit ? 800 : n.dot ? 600 : 700} ${size * scale}px ui-monospace, Menlo`;
        g.fillStyle = n.crit ? '#ffd76a' : n.dot ? '#a8ff7a' : n.guard ? '#9eaabd' : '#ffffff';
        g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = 3;
        const txt = String(Math.max(1, Math.round(n.amount)));
        g.strokeText(txt, s[0], s[1]); g.fillText(txt, s[0], s[1]);
      }
      g.globalAlpha = 1;
    }

    // Screen direction of a world offset (top-down is north-up; shoulder follows yaw).
    const yaw = cam.shoulder ? cam.yaw : 0, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const toDir = (dx, dz) => [dx * cy + dz * sy, -(dx * sy - dz * cy)];

    // Expire bearings even when the camera cannot project the operator.
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      this.arcs[i].t += dt;
      if (this.arcs[i].t >= 0.9) this.arcs.splice(i, 1);
    }
    // Damage direction ring around the operator.
    if (scene.toScreen(p.x, 1.2 + (p.fy || 0), p.z, W, H, s)) {
      const cx = cam.shoulder ? W / 2 : s[0], cyy = cam.shoulder ? H / 2 : s[1];
      // A short bearing tick points along the walk, even when the site itself is
      // behind a wall. No route (or a parked one) has no walking bearing.
      const r = raid.route?.result;
      const a = r && !r.parked && !r.arrived && routeAhead(r, p.x, p.z);
      if (a) {
        const next = a.len > 0.1 ? { x: a.x1, z: a.z1 } : a.next;
        if (next) {
          const d = toDir(next.x - a.x0, next.z - a.z0), angle = Math.atan2(d[1], d[0]);
          g.strokeStyle = r.ok ? '#4ff2d8' : '#ffa040'; g.lineWidth = 3;
          g.beginPath(); g.arc(cx, cyy, 48, angle - 0.09, angle + 0.09); g.stroke();
        }
      }
      for (let i = this.arcs.length - 1; i >= 0; i--) {
        const a = this.arcs[i];
        const d = toDir(Math.cos(a.angle), Math.sin(a.angle)), ang = Math.atan2(d[1], d[0]);
        g.strokeStyle = `rgba(255,60,70,${(0.85 * readoutAlpha(a.t, 0.9)).toFixed(3)})`;
        g.lineWidth = 5;
        g.beginPath(); g.arc(cx, cyy, 62, ang - 0.4, ang + 0.4); g.stroke();
      }
    }

    // Keep the signal visible above the street or on its bearing when off camera.
    const step = commTarget(raid);
    if (step) {
      const on = scene.toScreen(step.x, 1.4 + scene.gy(step.x, step.z), step.z, W, H, s) && s[0] > 22 && s[0] < W - 22 && s[1] > 22 && s[1] < H - 22;
      const style = markerStyle(raid, step);
      let [x, y] = s;
      if (!on) {
        const [dx, dy] = toDir(step.x - p.x, step.z - p.z);
        const scale = 1 / (Math.hypot(dx / (W * 0.35), dy / (H * 0.32)) || 1);
        x = W / 2 + dx * scale; y = H / 2 + dy * scale;
        g.save(); g.translate(x, y); g.rotate(Math.atan2(dy, dx)); g.fillStyle = style.color;
        g.beginPath(); g.moveTo(21, 0); g.lineTo(15, -4); g.lineTo(15, 4); g.fill(); g.restore();
      }
      drawSymbol(g, { ...style, px: x, py: y, unit: 1.5 });
    }

    // Restore the nearest-exit bearing when the operator clears their route.
    const boardable = raid.mode === 'raid' && !raid.route?.target && !raid.approach && raid.nearestExtraction(true);
    const ex = boardable || (raid.mode === 'raid' && !raid.extractUnlocked && raid.world.dispatch);
    if (raid.mode === 'raid' && !raid.approach && !raid.route?.target && ex) {
      const dx = ex.x - p.x, dz = ex.z - p.z, dd = Math.hypot(dx, dz);
      const on = scene.toScreen(ex.x, 1 + scene.gy(ex.x, ex.z), ex.z, W, H, s) && s[0] > 60 && s[0] < W - 60 && s[1] > 60 && s[1] < H - 60;
      if (!on && dd > 12) {
        const d = toDir(dx / dd, dz / dd);
        const ax = W / 2 + d[0] * (W / 2 - 70), ay = H / 2 + d[1] * (H / 2 - 90);
        g.save(); g.translate(ax, ay); g.rotate(Math.atan2(d[1], d[0]));
        const col = boardable ? '#52f08a' : '#ffa53a';
        g.fillStyle = col; g.beginPath(); g.moveTo(12, 0); g.lineTo(-7, -7); g.lineTo(-3, 0); g.lineTo(-7, 7); g.closePath(); g.fill();
        g.restore();
        g.font = '600 11px ui-monospace, Menlo'; g.fillStyle = col;
        g.fillText(`${upper(boardable ? ex.name : 'Intel Terminal')} ${Math.round(dd)} m`, ax - d[0] * 46, ay - d[1] * 22);
      }
    }

    // Threat awareness: an arrow on a ring around the screen centre for every hostile that is
    // off screen or behind the camera. Windup uses a larger white arrow on the same bearing.
    {
      const ring = Math.min(W, H) * 0.34, list = [];
      for (const e of raid.enemies) {
        if (e.dead || !(e.state === 'hunt' || e.state === 'revealing' || e.state === 'boss')) continue;
        const dx = e.x - p.x, dz = e.z - p.z, dd = Math.hypot(dx, dz);
        if (dd > 34 || dd < 0.5) continue;
        const on = scene.toScreen(e.x, 1.2 + (e.ay ?? e.fy ?? 0), e.z, W, H, s) && s[0] > 20 && s[0] < W - 20 && s[1] > 20 && s[1] < H - 150;
        if (on) {
          // On screen: an exclamation over anything about to strike (over a flier, at its height).
          if (e.windupT > 0 && scene.toScreen(e.x, (e.kind === 'brute' ? 3.9 : e.kind === 'titan' ? 6 : 2.6) * (e.scale || 1) + (e.ay ?? e.fy ?? 0), e.z, W, H, s)) {
            g.fillStyle = '#681516'; g.fillRect(s[0] - 10, s[1] - 18, 20, 20);
            drawSignal(g, this.signals, 'warning', s[0] - 10, s[1] - 18, 20);
          }
          continue;
        }
        list.push([dd, dx / dd, dz / dd, e]);
      }
      list.sort((a, b) => a[0] - b[0]);
      for (let i = 0; i < Math.min(12, list.length); i++) {
        const [dd, ux, uz, e] = list[i], d = toDir(ux, uz), ang = Math.atan2(d[1], d[0]);
        const warn = e.windupT > 0, near = 1 - Math.min(1, dd / 34), big = e.elite || e.kind === 'brute' || e.kind === 'titan';
        const sz = (big ? 14 : 10) + near * 5 + (warn ? 5 : 0);
        g.save(); g.translate(W / 2 + d[0] * ring, H / 2 + d[1] * ring * (H / W < 0.7 ? 0.82 : 1)); g.rotate(ang);
        g.globalAlpha = warn ? 1 : 0.6 + near * 0.4;
        g.fillStyle = warn ? '#ffffff' : big ? '#ffd76a' : '#ff4d5a'; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(sz, 0); g.lineTo(-sz * 0.6, -sz * 0.62); g.lineTo(-sz * 0.25, 0); g.lineTo(-sz * 0.6, sz * 0.62); g.closePath(); g.stroke(); g.fill();
        g.restore(); g.globalAlpha = 1;
      }
    }

    // Edge arrows to tutorial markers that are off screen.
    if (raid.markers) {
      for (const m of raid.markers) {
        const dx = m.x - p.x, dz = m.z - p.z, dd = Math.hypot(dx, dz);
        const on = scene.toScreen(m.x, 1 + scene.gy(m.x, m.z), m.z, W, H, s) && s[0] > 40 && s[0] < W - 40 && s[1] > 40 && s[1] < H - 40;
        // Idle help: steady corner brackets on screen or a larger arrow off screen.
        if (m.hi && on) {
          const b = 20, k = 6;
          g.save(); g.strokeStyle = '#58d8ff'; g.globalAlpha = 0.9; g.lineWidth = 2;
          for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            g.beginPath(); g.moveTo(s[0] + sx * b, s[1] + sy * (b - k)); g.lineTo(s[0] + sx * b, s[1] + sy * b); g.lineTo(s[0] + sx * (b - k), s[1] + sy * b); g.stroke();
          }
          g.restore();
        }
        if (on || dd < 4) continue;
        const d = toDir(dx / dd, dz / dd);
        const ax = W / 2 + d[0] * (W / 2 - 60), ay = H / 2 + d[1] * (H / 2 - 110);
        g.save(); g.translate(ax, ay); g.rotate(Math.atan2(d[1], d[0]));
        if (m.hi) g.scale(1.3, 1.3);
        g.fillStyle = '#58d8ff'; g.beginPath(); g.moveTo(12, 0); g.lineTo(-7, -7); g.lineTo(-3, 0); g.lineTo(-7, 7); g.closePath(); g.fill();
        g.restore();
        g.font = '600 11px ui-monospace, Menlo'; g.fillStyle = '#58d8ff';
        g.fillText(`${Math.round(dd)} m`, ax - d[0] * 30, ay - d[1] * 20);
      }
    }

    const covered = this.root?.classList.contains('controlsBlocked');
    if (raid.mode !== 'hub' && !p.dead && !p.hidden && !raid.driving && !covered) {
      drawGroundLoot(g, raid, scene, W, H, this.touchMode, lootHudBounds);
    }

    // Reticle: a spread ring that widens while firing and moving (doc 04, section 2).
    this.ageHitMark(dt);
    if (!p.dead && !raid.driving) {
      const rr = 9 + this.spread * 9 + (p.moving ? 3 : 0);
      const col = CLASSES[p.classId].css;
      if (cam.shoulder) {
        // Crosshair: four ticks that open with spread, a centre dot, and the class resource.
        const gap = 5 + this.spread * 9 + (p.moving ? 3 : 0), len = 8;
        for (const pass of [0, 1]) {
          g.strokeStyle = pass ? '#fff' : 'rgba(0,0,0,0.7)'; g.lineWidth = pass ? 2 : 4.5; g.lineCap = 'round';
          g.beginPath();
          for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(rx + ax * gap, ry + ay * gap); g.lineTo(rx + ax * (gap + len), ry + ay * (gap + len)); }
          g.stroke();
        }
        g.fillStyle = col; g.beginPath(); g.arc(rx, ry, 2, 0, 6.283); g.fill();
        if (raid.mode !== 'hub' && Number.isFinite(input.sim.aimY)) {
          const degrees = Math.round(Math.atan(raid.lineOfFire(p.x, p.z, raid.bodyY(p) + CHEST, null, input.sim).k) * 180 / Math.PI);
          const label = `${degrees > 0 ? '+' : ''}${degrees}°`;
          g.font = '600 11px ui-monospace, monospace'; g.textAlign = 'left';
          g.strokeStyle = '#10181e'; g.lineWidth = 3; g.strokeText(label, rx + gap + len + 5, ry);
          g.fillStyle = '#eef4f6'; g.fillText(label, rx + gap + len + 5, ry); g.textAlign = 'center';
        }
        this.drawResourceCue(g, raid, rx, ry, gap + len + 6, col);
      } else {
        g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 3.5; g.beginPath(); g.arc(rx, ry, rr, 0, 6.283); g.stroke();
        g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath(); g.arc(rx, ry, rr, 0, 6.283); g.stroke();
        g.fillStyle = '#fff'; g.fillRect(rx - 1, ry - 1, 2, 2);
        this.drawResourceCue(g, raid, rx, ry, rr + 6, col);
      }
      if (this.hitT > 0) this.drawHitMark(g, rx, ry);
    }
  }
}


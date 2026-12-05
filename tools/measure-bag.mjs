// Browser-side measurements for tools/mobile-probe.mjs. Port of the MB-213 design fixture.
// Boxes are [left, top, width, height] in viewport CSS px; scrollTop and scroll extents
// are DOM scroll coordinates (before CSS zoom). Screens are dimensionless ratios.
import { measureField } from './layout-probe.js';
import { SENSORS, EFFECTORS } from '../src/sim/accessory-data.js';

const q = s => document.querySelector(s);
const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
const visible = el => !!el && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !!el.getClientRects().length;
const rect = el => el.getBoundingClientRect();
const xywh = b => [b.left, b.top, b.width, b.height].map(Math.round);
const overlaps = (a, b) => a.width > 0 && a.height > 0 && b.width > 0 && b.height > 0 &&
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const inside = (b, area) => b.left >= area.left && b.top >= area.top && b.right <= area.right && b.bottom <= area.bottom;
const label = el => el.id || el.classList[0] || el.tagName;
const buttonSelector = '#hud :is(#touchBag, #openBag, [data-action="bag"], [data-open-bag])';
// A generic tooltip can already be visible on this tip. Only inspect-specific markup
// (or a tooltip explicitly associated with the selected socket) can witness MF4.
const cardSelector = '#inspectCard, .inspectCard, [data-inspect-card]';
const sensor = '#invBody [data-bind="s"][data-row="0"]';

export function seed(g) {
  g.profile.chapter = { ...g.profile.chapter, step: 2, mode: 'explore' };
  g.startRaid();
  g.raid.approach = g.raid.mainline = g.raid.chapter = null;
  g.raid.noLethal = true;
  for (const catalog of [SENSORS, EFFECTORS]) for (const id of Object.keys(catalog).slice(0, 6)) {
    if (!g.raid.giveItem(id, true, 1)) throw Error('Cannot equip ' + id);
  }
  const pairs = g.raid.player.pairs.map(({s, e}) => [s?.id, e?.id]);
  if (pairs.length !== 6 || pairs.some(pair => pair.some(id => !id))) throw Error('Expected six full bindings');
  return pairs;
}

export function geometry() {
  const box = el => el ? rect(el) : null;
  const R = b => b ? xywh(b) : null;
  const modal = q('#invModal .modalBox'), body = q('#invBody'), W = innerWidth, H = innerHeight;
  const vis = el => el.checkVisibility({opacityProperty:true, visibilityProperty:true});
  const scrolls = el => { const s = getComputedStyle(el); return /(auto|scroll)/.test(s.overflowY + ' ' + s.overflowX) && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1); };
  const all = [modal, ...modal.querySelectorAll('*')].filter(vis);
  const scrollers = all.filter(scrolls).map(el => ({ el: el.id ? '#'+el.id : el.className.split(' ')[0], screensY: +(el.scrollHeight/el.clientHeight).toFixed(2), sw: el.scrollWidth, cw: el.clientWidth }));
  const mb = box(modal);
  // Anything painted past the modal's right edge or the viewport is clipped or scrolls sideways.
  const pastRight = all.filter(el => { const b = box(el); return b.width > 0 && b.right > Math.min(mb.right, W) + 1; })
    .map(el => (el.className || el.tagName).toString().split(' ')[0]).filter((v,i,a)=>a.indexOf(v)===i).slice(0,10);
  const interactive = all.filter(el => el.matches('button,summary,[role=button]')).map(el => box(el)).filter(b => b.width && b.height);
  const under44 = interactive.filter(b => Math.min(b.width,b.height) < 44).length;
  const tiny = new Set();
  for (const el of all) { if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const px = parseFloat(getComputedStyle(el).fontSize) * (el.currentCSSZoom || 1); if (px < 12) tiny.add((el.className||el.tagName).toString().split(' ')[0] + ' ' + px.toFixed(1)); }
  const grid = q('#invBody .packGrid'), rig = q('#invBody .backpackRig'), links = q('#invBody .rigLinks'), status = q('#invBody .rigStatus');
  const pieces = [...document.querySelectorAll('#invBody .bindPiece')].map(box);
  const slot = box(q('#invBody .packGrid .slot'));
  const scrollTop = modal.scrollTop;
  // Preserve MB-213 screen indices for comparison; use the viewport boxes for zoomed pixel geometry.
  const y = el => el ? +((box(el).top - mb.top + scrollTop) / modal.clientHeight).toFixed(2) : null;
  const yEnd = el => el ? +((box(el).bottom - mb.top + scrollTop) / modal.clientHeight).toFixed(2) : null;
  const main = body.querySelector('.bagMain');
  return { scrollTop, contentTopAboveSheet: main ? Math.round(mb.top - rect(main).top) : null,
    vw: W, vh: H, modal: R(mb), modalFits: mb.left >= -1 && mb.top >= -1 && mb.right <= W + 1 && mb.bottom <= H + 1,
    modalScreens: +(modal.scrollHeight / modal.clientHeight).toFixed(2), bodyCols: getComputedStyle(body).gridTemplateColumns,
    main: R(box(q('#invBody .bagMain'))), side: R(box(q('#invBody .bagSide'))), scrollers, pastRight,
    pageScrollsX: document.scrollingElement.scrollWidth > W + 1,
    packGrid: R(box(grid)), cell: slot ? Math.round(slot.width) : null, packScroll: (() => { const s = q('#invBody .packScroll'); return s ? { sw: s.scrollWidth, cw: s.clientWidth } : null; })(),
    gridScreens: [y(grid), yEnd(grid)], rigScreens: [y(rig), yEnd(rig)], linksScreens: [y(links), yEnd(links)], statusScreens: [y(status), yEnd(status)],
    links: R(box(links)), linksOverflowX: links ? links.scrollWidth - links.clientWidth : null,
    bindPiece: pieces.length ? { n: pieces.length, minW: Math.round(Math.min(...pieces.map(b=>b.width))), minH: Math.round(Math.min(...pieces.map(b=>b.height))), maxRight: Math.round(Math.max(...pieces.map(b=>b.right))) } : null,
    under44, interactive: interactive.length, tiny: [...tiny].slice(0, 12), statusText: status ? status.innerText.length : 0 };
}

// The design survey listed descendants taller than 0.35 of their scrollport at two sizes.
export async function tallBlocks(g) {
  const blocks = root => {
    if (!root) return 'none';
    const rows = [], height = root.clientHeight;
    const walk = (el, depth) => {
      for (const c of el.children) {
        if (rect(c).height <= height * 0.35) continue;
        const name = (c.id ? '#' + c.id : '') + '.' + [...c.classList].slice(0,2).join('.') + (c.matches('details') ? '[details]' : '');
        rows.push({ el: name, screens: +(rect(c).height / height).toFixed(2), depth });
        if (depth < 3) walk(c, depth + 1);
      }
    };
    walk(root, 0);
    return rows;
  };
  const result = {};
  if (g.state !== 'hub') g.openHub();
  const hub = await import('../src/ui/hub.js');
  for (const id of ['elevator','liaison','quartermaster','dispatch']) {
    hub.showStation(g,id); await frame();
    result[id] = blocks(q('.stationBox'));
    hub.closeStation(g); await frame();
  }
  q('[data-act=barracks]')?.click(); await frame();
  result.barracksTree = blocks(q('#screen .barracks'));
  g.startRaid(); g.raid.noLethal = true; await frame();
  g.setPaused(true);
  const d = q('#pause .pauseRack [data-i18n="GRAPHICS"]').closest('details');
  if (!d.open) d.querySelector('summary').click(); await frame();
  result.pauseGraphics = blocks(q('#pause .modalBox'));
  d.open = false; g.setPaused(false);
  return result;
}

export function field() {
  const m = measureField(), menu = rect(q('#touchMenu')), map = rect(q('#mapWrap'));
  const candidate = new DOMRect(menu.left - 48, menu.top, 44, 44);
  const aimTop = Math.max(menu.bottom, map.bottom);
  const button = [...document.querySelectorAll(buttonSelector)].find(visible);
  const owners = [...q('#hud').querySelectorAll('*')].filter(el => {
    if (!visible(el) || button?.contains(el) || (button && el.contains(button))) return false;
    if (!el.children.length || el.matches('button,[role=button]')) return true;
    // A frame can paint into the slot even when all its children miss it.
    const css = getComputedStyle(el);
    return css.backgroundColor !== 'rgba(0, 0, 0, 0)' || css.backgroundImage !== 'none' ||
      css.boxShadow !== 'none' || ['Top', 'Right', 'Bottom', 'Left'].some(side => parseFloat(css['border' + side + 'Width']) > 0);
  });
  const hits = b => [...new Set(owners.filter(el => overlaps(rect(el), b)).map(label))];
  const b = button && rect(button);
  const box = selector => visible(q(selector)) ? xywh(rect(q(selector))) : null;
  return { candidate: xywh(candidate), candidateHits: hits(candidate), candidateAboveAimZone: candidate.bottom <= aimTop,
    addedCoveragePct: +(100 * candidate.width * candidate.height / (innerWidth * innerHeight)).toFixed(2), coverage: m.coverage,
    button: b ? { state: 'visible', box: xywh(b), hit: button.contains(document.elementFromPoint(b.left + b.width/2, b.top + b.height/2)),
      aboveAimZone: b.bottom <= aimTop, overlaps: hits(b), target44: Math.min(b.width,b.height) >= 44 && Math.max(b.width,b.height) <= 45,
      atSlot: Math.abs(b.left-candidate.left) <= 1 && Math.abs(b.top-candidate.top) <= 1 } : { state: q(buttonSelector) ? 'hidden' : 'absent' },
    menu: box('#touchMenu'), map: box('#mapWrap'), itemRow: box('#itemRow'), mission: box('.mission'), skillBar: box('#skillBar'),
    fire: box('#touchFire'), status: box('#statusRow'), hp: box('#hpOrb') };
}

export async function openBag(g) {
  g.toggleBag();
  if (!g.hud.invOpen) throw Error('Bag did not open');
  await frame();
  await Promise.allSettled(q('#invModal').getAnimations({subtree:true})
    .filter(a => Number.isFinite(a.effect.getComputedTiming().endTime)).map(a => a.finished));
  return geometry();
}

export async function selectForBaseline() {
  // The historical witness activates a socket through the DOM. A separate CDP touch
  // below checks the actual target after scrolling it into view.
  q(sensor).click(); await frame();
  if (q(sensor).getAttribute('aria-pressed') !== 'true') throw Error('Baseline sensor was not selected');
  const st = q('#invBody .rigStatus');
  return { ...geometry(), statusOnScreen: st ? rect(st).top >= 0 && rect(st).bottom <= innerHeight : null,
    statusTopPx: st ? Math.round(rect(st).top) : null };
}

export async function ledger(g) {
  g.hud.bag.cancelBinding();
  const d = q('#invBody .backpackRig details[data-ui-mode=Read]');
  if (!d) return { state: 'no-inline-ledger' };
  d.open = true; await frame();
  const result = { ...geometry(), ledgerPx: Math.round(rect(d).height) };
  d.open = false; return result;
}

export async function tapPoint() {
  const anchor = q(sensor);
  anchor.scrollIntoView({block:'center', inline:'nearest', behavior:'instant'}); await frame();
  const r = rect(anchor), x = r.left + r.width / 2, y = r.top + r.height / 2;
  if (!anchor.contains(document.elementFromPoint(x,y))) throw Error('Sensor center is not reachable');
  return { x, y };
}

export async function inspect() {
  await frame();
  const anchor = q(sensor), selected = anchor.getAttribute('aria-pressed') === 'true';
  const destinations = [...document.querySelectorAll('#invBody .bindPiece.destination')];
  if (!selected || destinations.length !== 5) throw Error('Touch did not lift sensor 1 with five destinations');
  const pad = getComputedStyle(q('#fieldTouchLayer'));
  const left = parseFloat(pad.paddingLeft), top = parseFloat(pad.paddingTop);
  const safe = new DOMRect(left, top, innerWidth-left-parseFloat(pad.paddingRight), innerHeight-top-parseFloat(pad.paddingBottom));
  const described = (anchor.getAttribute('aria-describedby') || '').split(/\s+/).map(id => document.getElementById(id));
  const card = [...document.querySelectorAll(cardSelector), ...described.filter(el => el?.matches('[role=tooltip]'))].find(visible);
  const result = { selected, destinations: destinations.length, safe: xywh(safe), anchor: xywh(rect(anchor)) };
  if (!card) return { ...result, state: 'absent' };
  const b = rect(card);
  return { ...result, state: 'visible', box: xywh(b), insideSafe: b.width > 0 && b.height > 0 && inside(b,safe), coversAnchor: overlaps(b,rect(anchor)),
    coveredDestinations: destinations.filter(el => overlaps(b, rect(el))).map(el => el.dataset.row) };
}

export async function focusControl(g) {
  const box = () => q('#invModal .modalBox');
  const cycle = async () => {
    g.toggleBag(); await frame(); box().scrollTop = 0; await frame();
    const zeroed = box().scrollTop; g.toggleBag(); await frame();
    await openBag(g);
    const after = box().scrollTop, focused = document.activeElement.className || document.activeElement.id;
    g.toggleBag(); await frame(); return {zeroed, after, focused};
  };
  const plain = await cycle();
  const focus = HTMLElement.prototype.focus;
  try {
    HTMLElement.prototype.focus = function(options) { return focus.call(this, {...options, preventScroll:true}); };
    return { plain, patched: await cycle() };
  } finally { HTMLElement.prototype.focus = focus; }
}

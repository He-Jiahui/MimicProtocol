import { accessoryGrid, discardControls, removableIds, rigLinks, rigStatus } from './accessories.js';
import { allowsRemoval, bagDiscard, swapPieces } from '../sim/accessory-draft.js';
// Raid bag screen (docs 38, 61): the field pack as a real grid. Mouse and touch share one
// model: select a piece, then a cell (dragging is the same move, and a right-click or the
// Rotate button turns it). Every change goes through the raid's bag actions; the screen
// otherwise only reads state. A sealed piece shows its own picture (a helmet is drawn as a
// helmet) in its quality colour; its facts and worth stay the public view.

import { K } from './pending-keys.js';
import { RARITY } from '../sim/data.js';
import { publicView, worth } from '../sim/loot.js';
import { itemColour } from '../sim/items.js';
import { footprint, dims, occupancy, fitsAt } from '../sim/pack.js';
import { CONTAINER_KINDS } from '../sim/containers.js';
import { icon, itemArt } from './icons.js';
import { itemName, t } from '../i18n/index.js';
import { uiScale } from './ui-scale.js';
import { visibleControls } from './layout-focus.js';

const $ = (id) => document.getElementById(id);
// Gear by rarity, medkits by their quality tier; packs and the rest stay neutral.
const colour = (v) => itemColour(v);
// The piece's own picture, read from the real item: never a question mark or a crate.
const glyph = (it) => icon(itemArt(it));
const sealedClass = (it) => (it.kind === 'gear' || it.kind === 'drone') && it.unid ? ' sealed' : '';

// What a piece shows: name, handling facts and worth. Sealed pieces show quality and Item
// Power only (doc 63), and their worth is the public bid.
export function pieceFacts(it) {
  const v = publicView(it), f = footprint(it);
  const facts = v.kind === 'gear' && v.unid ? t('Item Power {power} · {w}x{h} cells · {kg} kg', { power: v.ilvl, w: v.w, h: v.h, kg: v.kg })
    : v.kind === 'pack' ? t('Field pack · {w}x{h} cells · {kg} kg empty', { w: v.w, h: v.h, kg: v.kg })
    : t('{w}x{h} cells · {kg} kg', { w: f.w, h: f.h, kg: f.kg });
  const value = v.kind === 'gear' && v.unid ? `${t('Sealed bid')} ${v.bid}` : v.kind === 'resource' ? t('Banked on extraction') : v.kind === 'med' ? t('Raid supply') : v.kind === 'pack' ? '' : `${worth(v)}`;
  return { name: itemName(v), facts, value, col: colour(v), v };
}

export function bagHtml(raid, sel = null, note = '', tips = {}, binding = null, rigNotice = '', {phone = false, pocketPage = 0} = {}) {
  const p = raid.player, pk = p.pack;
  if (raid.mode === 'range') return `<div class="rangeBindings">${accessoryGrid(p,'bag',binding,true,rigNotice)}</div>`;
  const piece = (it, src, x, y) => {
    const F = pieceFacts(it), [w, h] = dims(it, it.at?.r || 0);
    tips[`bag-${it.uid}`] = `<div class="tipName" style="color:${F.col}">${F.name}</div><div class="tipType">${F.facts}</div><div class="tipFoot"><span></span><span>${F.value}</span></div>`;
    // A picture on a quality-coloured plate; pieces of two or more cells keep their label.
    const label = w * h >= 2 ? `<span>${F.v.kind === 'gear' && F.v.unid ? t(RARITY[F.v.rarity].name) : F.name}</span>` : '';
    return `<div class="piece${sel?.uid === it.uid ? ' sel' : ''}${sealedClass(it)}" data-uid="${it.uid}" data-src="${src}" role="button" tabindex="0" data-tip="bag-${it.uid}" aria-label="${F.name}" style="--rar:${F.col};--x:${x};--y:${y};--pw:${w};--ph:${h}">${glyph(it)}${label}</div>`;
  };
  const cells = [];
  for (let y = 0; y < pk.h; y++) for (let x = 0; x < pk.w; x++) cells.push(`<div class="slot" tabindex="-1" data-cell="${x},${y}"></div>`);
  const placed = p.inv.filter((it) => it.at).map((it) => piece(it, 'inv', it.at.x, it.at.y)).join('');
  const filled = occupancy(pk, p.inv).reduce((n, cell) => n + cell, 0);
  const movingMed = sel && raid.findCargo(sel.uid)?.item.kind === 'med';
  const pockets = p.pockets.map((m, i) => {
    if (movingMed && !m) return `<button type="button" class="pocket" data-target data-pocket="${i}" aria-label="${t('Med pocket')} ${i + 1}">+</button>`;
    return `<div class="pocket" data-pocket="${i}">${m ? piece(m, 'pocket', 0, 0) : ''}</div>`;
  });
  const spares = p.inv.filter((it) => it.kind === 'med' && !it.at);
  const overflow = !phone && spares.length ? `<div class="pockets"><span>${t('PACKED SPARES')}</span>${spares.map((it) => `<div class="pocket">${piece(it, 'inv', 0, 0)}</div>`).join('')}</div>` : '';
  const speed = raid.loadedSpeed(0);
  const load = t('{kg} kg · {speed} m/s ({pct}% of base)', { kg: p.kg.toFixed(1), speed: speed.toFixed(1), pct: Math.round(p.loadMul * 100) });
  const chosen = sel && (raid.findCargo(sel.uid)?.item || raid.nearby().find((n) => n.item.uid === sel.uid)?.item);
  const carried = sel && raid.findCargo(sel.uid);
  // At the street broker a carried piece sells for 80% of its public bid, in raid Credits.
  function tool(action, label, glyph, enabled = true, price = '') {
    const content = phone ? `<span class="toolGlyph" aria-hidden="true">${glyph}</span><span class="toolLabel">${price ? t('SELL') : label}</span>${price}` : label;
    return `<button class="small" data-bag="${action}"${phone ? ` aria-label="${label}" title="${label}"` : ''}${enabled ? '' : ' disabled'}>${content}</button>`;
  }
  let sale = '';
  if (carried?.where === 'inv' && !['med','resource'].includes(carried.item.kind) && !carried.item.key && raid.atBroker()) {
    const credits = raid.brokerPrice(carried.item);
    sale = tool('sell',t('SELL · {credits} CREDITS',{credits}),'¤',true,String(credits));
  }
  let lastSource;
  const near = raid.nearby().map((n) => {
    const key = n.container ? n.ref : 'floor';
    const heading = key === lastSource ? '' : `<h4>${t(n.container ? CONTAINER_KINDS[n.container.kind]?.name || 'Opened container' : 'On the floor')}</h4>`;
    lastSource = key;
    const F = pieceFacts(n.item);
    let preview, ok, btn, action = 'take';
    if (n.item.kind === 'pack') {
      const offer = raid.swapOffer(n.pickup);
      action = offer.action; ok = offer.ok; preview = t(offer.label); btn = t(offer.verb);
    } else {
      const P = raid.takePlan([n.item]);
      ok = P.fit.length > 0;
      preview = ok ? t('{place} · {speed} m/s', { place: t(P.fit[0].pocket ? 'Med pocket' : 'Backpack'), speed: P.speed.toFixed(1) }) : t(n.container ? 'No fit · stays in container' : 'No fit · stays on floor');
      btn = t('TAKE');
    }
    tips[`bag-${n.item.uid}`] = `<b>${glyph(n.item)} ${F.name}</b><div>${F.facts}</div><div>${F.value}</div>`;
    const prize = n.container && raid.cont[n.container.id].prize === n.item.uid;
    return `${heading}<div tabindex="0" class="near${sel?.uid === n.item.uid ? ' sel' : ''}" data-uid="${n.item.uid}" data-src="${n.ref}" data-tip="bag-${n.item.uid}" style="--rar:${F.col}"><span>${prize ? `<b class="findFlag">${t('High-value find')}</b>` : ''}${glyph(n.item)} ${F.name}${phone ? '' : `<small>${F.facts}${F.value ? ' · ' + F.value : ''}</small>`}<small class="${ok ? 'up' : 'down'}">${preview}</small></span><button class="small" data-bag="${action}" data-ref="${n.ref}" data-uid="${n.item.uid}" ${ok ? '' : 'disabled'}>${btn}</button></div>`;
  }).join('') || `<div class="empty">${t('Nothing within reach. Search a container or stand by cargo on the floor.')}</div>`;
  const items = accessoryGrid(p,'bag',binding,false,rigNotice,phone) + (!raid.choice && !p.bagDiscarded && allowsRemoval(raid) ? discardControls(p,removableIds(p),false,phone) : '');
  const slots = phone ? pockets.concat(spares.map(it => `<div class="pocket">${piece(it,'inv',0,0)}</div>`)) : pockets;
  const pages = Math.ceil(slots.length / 8), page = Math.min(pocketPage, pages - 1);
  const pageLabel = t(K.bagMorePockets, {page:page+1, total:pages});
  const pager = phone && pages > 1 ? `<button class="small" data-bag="pockets" data-pages="${pages}" aria-label="${pageLabel}" title="${pageLabel}">${page+1}/${pages} ▸</button>` : '';
  const packHeading = `<h3>${t('RAID BACKPACK')} <small>${t('{used}/{total} cells', { used: filled, total: pk.w * pk.h })}</small></h3><div class="bagLoad">${glyph(pk)} ${itemName(pk)} · ${load}</div>`;
  const pocketLabel = `${t('MEDKIT POCKETS')} ${p.medkits}/${p.pockets.length}`;
  const nearby = `<h3>${t('WITHIN REACH')}</h3>${near}`;
  return `<div class="bagMain">
      ${phone ? '' : packHeading}
      <div class="packScroll"><div class="packGrid" style="--w:${pk.w};--h:${pk.h}">${cells.join('')}${placed}</div></div>
      ${phone ? `<div class="pockets" role="group" aria-label="${pocketLabel}">${slots.slice(8*page,8*page+8).join('')}</div>` : `<div class="pockets"><span>${pocketLabel}</span>${pockets.join('')}</div>${overflow}`}
      <div class="bagTools">${tool('sort',t('Auto-sort'),'▦',!!placed)}${tool('rotate',t('ROTATE'),'↻',sel && sel.src !== 'pocket')}${tool('drop',t('DROP'),'↓',carried && !carried.item.noDrop && !(raid.mode === 'tutorial' && chosen?.tutorial))}${sale}${pager}<span class="bagValue" title="${t('Carried value {value}', {value: raid.carryValue()})}">${phone ? `¤ ${raid.carryValue()}` : t('Carried value {value}', {value: raid.carryValue()})}</span></div>
      ${phone ? '' : `<div class="bagNote" role="status">${note}</div>`}
    </div>
    <div class="bagSide"><section class="backpackRig">${items}</section>${phone ? `<section class="bagNearby">${nearby}</section>` : nearby}</div>
    ${phone ? `<div class="accessoryPanel bagHelpPanel" hidden><button data-close-help>${t('Close')}</button><p>${touchHelp()}</p></div>` : ''}`;
}

// The bag as it leaves the lift (loadout.js departureBag), drawn with the raid screen's own
// plates. Read-only: no cell or pocket takes a move, and nothing here can be packed.
export function departureBagHtml(bag, tips = {}) {
  const pk = bag.pack, kits = bag.pockets.filter(Boolean).length;
  const cells = Array.from({ length: pk.w * pk.h }, () => '<div class="slot"></div>').join('');
  const kit = (m) => {
    const F = pieceFacts(m);
    tips[`dep-${m.uid}`] = `<div class="tipName" style="color:${F.col}">${F.name}</div><div class="tipType">${F.facts}</div><div class="tipFoot"><span></span><span>${F.value}</span></div>`;
    return `<div class="piece" data-tip="dep-${m.uid}" aria-label="${F.name}" style="--rar:${F.col};--x:0;--y:0;--pw:1;--ph:1">${glyph(m)}</div>`;
  };
  const load = t('{kg} kg · {speed} m/s ({pct}% of base)', { kg: bag.kg.toFixed(1), speed: bag.speed.toFixed(1), pct: Math.round(bag.loadMul * 100) });
  return `<div class="bagMain bagPreview">
      <h3>${t('RAID BACKPACK')} <small>${t('{used}/{total} cells', { used: 0, total: pk.w * pk.h })}</small></h3>
      <div class="bagLoad">${glyph(pk)} ${itemName(pk)} · ${load}</div>
      <div class="packGrid" style="--w:${pk.w};--h:${pk.h}">${cells}</div>
      <div class="pockets"><span>${t('MEDKIT POCKETS')} ${kits}/${bag.pockets.length}</span>${bag.pockets.map((m) => `<div class="pocket">${m ? kit(m) : ''}</div>`).join('')}</div>
      <h3>${t('THIS RAID')}</h3><div class="empty">${t('Earn accessories during the raid.')}</div>
    </div>`;
}

function socketRefusal(row,side,held,lifting) {
  if (row.adv) return K.bindingLocked;
  if (held && held.side !== side) return held.side === 's' ? K.rigSensorSide : K.rigEffectorSide;
  return lifting && !row[side] ? K.rigEmpty : null;
}

// Update only the live line while aiming; replacing a focused or pressed socket loses input.
function paintRigStatus(screen) {
  const line = screen.body?.querySelector('.rigStatus');
  if (line) line.innerHTML = rigStatus(screen.raid.player,screen.binding,screen.raid.mode === 'range',screen.rigNotice,screen.phone);
}

const touchHelp = () => t('Tap a piece, then a cell to move it there. You can also drag it; Rotate turns it.') + ' ' + t('Select two carried pieces to swap them.');

// Pointer and frame bounds are both viewport CSS pixels, independent of the saved HUD scale.
export function edgePan(frame, x, y) {
  if (x < frame.left || x >= frame.right || y < frame.top || y >= frame.bottom) return [0,0];
  const axis = (p, lo, hi) => p-lo < 24 ? -6 : hi-p < 24 ? 6 : 0;
  return [axis(x,frame.left,frame.right), axis(y,frame.top,frame.bottom)];
}

export class BagScreen {
  constructor(hud) {
    this.hud = hud; this.sel = null; this.note = ''; this.drag = null; this.dragged = false;
    const body = $('invBody');
    this.body = body;
    this.short = matchMedia('(orientation: landscape) and (max-height: 500px)');
    this.wide = matchMedia('(min-width: 700px)');
    const adapt = () => {
      if (!hud.invOpen) return;
      const phone = this.isPhone();
      if (this.phone === phone && this.twoPane === this.wide.matches) return;
      this.setLayout(phone); this.drag = null; this.binding = null;
      this.render(); this.restoreFocus();
    };
    this.short.addEventListener('change', adapt); this.wide.addEventListener('change', adapt);
    new MutationObserver(adapt).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
    $('invModal').querySelector('h2').addEventListener('click', e => {
      const tab = e.target.closest('[data-bag-tab]');
      if (tab) this.switchTab(tab.dataset.bagTab);
      if (e.target.closest('[data-bag-help]')) {
        this.hud.inspect?.close();
        const panel = this.body.querySelector('.bagHelpPanel'); panel.hidden = false;
        panel.querySelector('button').focus({preventScroll:true});
      }
    });
    body.addEventListener('focusin', e => {
      const socket = e.target.closest('[data-bind]');
      if (socket && !this.rigDrag?.on) this.showBindingTarget(socket.dataset.bind,Number(socket.dataset.row));
      else if (!socket && this.binding) this.clearRig();
    });
    body.addEventListener('keydown', e => this.key(e));
    body.addEventListener('click', (e) => this.click(e));
    body.addEventListener('pointerdown', (e) => this.down(e));
    body.addEventListener('pointermove', (e) => this.move(e));
    body.addEventListener('pointerup', (e) => this.up(e));
    body.addEventListener('pointercancel', () => { if (this.rigDrag) { this.rigDrag = null; this.cancelBinding(); }
      else if (this.drag) { this.drag = null; this.render(); } });
    body.addEventListener('contextmenu', (e) => { const el = e.target.closest('.piece[data-uid]'); if (!el) return; e.preventDefault(); this.select(el.dataset.uid, el.dataset.src); this.action('rotate'); });
  }
  get raid() { return this.hud.raid; }
  isPhone() { return this.raid?.mode !== 'range' && this.short.matches && document.documentElement.classList.contains('touchUI'); }
  beginPhoneVisit(twoPane, badge) {
    this.firstHint = this.phoneRaid !== this.raid;
    if (this.firstHint) this.tab = twoPane ? 'rig' : 'pack';
    this.phoneRaid = this.raid;
    if (badge || (twoPane && this.tab === 'pack')) this.tab = 'rig';
  }
  setLayout(phone, badge = false) {
    this.phone = phone; this.twoPane = this.wide.matches;
    if (phone) this.beginPhoneVisit(this.twoPane, badge);
    $('invModal').classList.toggle('phoneBag', phone);
    const header = $('invModal').querySelector('h2');
    for (const el of header.querySelectorAll('.bagSummary,.bagTabs,[data-bag-help]')) el.remove();
    if (!phone) { delete this.body.dataset.tab; return; }
    $('closeInv').insertAdjacentHTML('beforebegin', `<span class="bagSummary"><span class="bagLoad"></span><span class="bagNote" role="status"></span></span><nav class="bagTabs">${[['pack',K.bagPack],['rig',K.bagRig],['nearby',K.bagNearby]].map(([id,label])=>`<button data-bag-tab="${id}">${t(label)}</button>`).join('')}</nav><button data-bag-help aria-label="${t(K.bagHelp)}">?</button>`);
  }
  paintHeader() {
    const modal = $('invModal'), p = this.raid.player, pk = p.pack;
    const count = occupancy(pk,p.inv).reduce((n,c)=>n+c,0);
    modal.querySelector('.bagLoad').textContent = t(K.bagLoad,{used:count,total:pk.w*pk.h,kg:p.kg.toFixed(1),speed:this.raid.loadedSpeed(0).toFixed(1)});
    modal.querySelector('.bagNote').textContent = this.note || (this.firstHint ? t(K.bagFirstHint) : '');
    this.body.dataset.tab = this.tab;
    for (const el of modal.querySelectorAll('[data-bag-tab]')) {
      const id = el.dataset.bagTab;
      el.hidden = this.twoPane && id === 'pack';
      el.setAttribute('aria-pressed', String(this.tab === id));
      if (id === 'nearby') el.textContent = `${t(K.bagNearby)} ${this.raid.nearby().length}`;
    }
  }
  switchTab(tab) {
    if (!this.phone || this.tab === tab) return;
    this.hud.inspect?.close(); this.clearRig(); this.drag = null;
    this.tab = tab; this.firstHint = false; this.note = ''; this.render();
    $('invModal').querySelector(`[data-bag-tab="${tab}"]`).focus({preventScroll:true});
  }
  backTab() {
    if (!this.phone || this.sel) return false;
    const home = this.twoPane ? 'rig' : 'pack';
    if (this.tab === home) return false;
    this.switchTab(home); return true;
  }
  closeHelp() {
    const panel = this.body?.querySelector('.bagHelpPanel:not([hidden])');
    if (!panel) return false;
    panel.hidden = true; $('invModal').querySelector('[data-bag-help]').focus({preventScroll:true}); return true;
  }
  // MF5 may request Rig when opening from its future HUD badge.
  open({rigBadge = false} = {}) {
    this.sel = null; this.binding = null; this.rigDrag = null; this.rigNotice = ''; this.drag = null; this.dragged = false; this.pocketPage = 0;
    this.raid.pendingPackSwap = null;
    const touch = document.documentElement.classList.contains('touchUI');
    this.setLayout(this.isPhone(), rigBadge);
    this.note = this.phone ? '' : touch ? touchHelp() : t('Select a piece, then a cell to move it there. Drag with the mouse; right-click or Rotate turns it.') + ' ' + t('Select two carried pieces to swap them.') + ' ' + t('Enter selects or places. Arrow keys move. Esc cancels.');
    this.render(true); this.restoreFocus();
    $('invModal').querySelector('.modalBox').scrollTop = 0;
  }
  render(resetScroll = false) {
    if (!this.raid) return;
    this.hud.inspect?.close();
    this.hud.tip.classList.add('hidden');
    const body = $('invBody'), left = resetScroll ? 0 : body.querySelector('.packScroll')?.scrollLeft;
    const top = resetScroll ? 0 : body.querySelector('.packScroll')?.scrollTop;
    const near = resetScroll ? 0 : body.querySelector('.bagNearby')?.scrollTop;
    const active = document.activeElement;
    const restore = !resetScroll && body.contains(active);
    const keys = ['bag', 'uid', 'pocket', 'cell', 'bind', 'row'].filter(key => key in (active?.dataset || {}));
    body.innerHTML = bagHtml(this.raid, this.sel, this.note, this.hud.tips, this.binding, this.rigNotice, this);
    if (this.phone) this.paintHeader();
    if (restore) {
      const next = keys.length && visibleControls(body).find(el => keys.every(key => el.dataset[key] === active.dataset[key]));
      (next || visibleControls(body)[0] || $('closeInv')).focus();
    }
    const frame = body.querySelector('.packScroll');
    if (frame) { frame.scrollLeft = left || 0; frame.scrollTop = top || 0; }
    if (near) body.querySelector('.bagNearby')?.scrollTo(0,near);
  }
  restoreFocus(uid) {
    if (this.sel?.cursor) { this.cursor(...this.sel.cursor); return; }
    const modes = document.documentElement.classList;
    if (!uid && modes.contains('touchUI') && !modes.contains('padNav')) {
      $('invModal').focus({ preventScroll: true }); return;
    }
    const body = $('invBody');
    const controls = visibleControls(body);
    const el = (uid && controls.find(n => n.dataset.uid === uid)) || controls.find(n => n.matches('.piece,.near,button:not(:disabled)')) || $('closeInv');
    el.focus({ preventScroll: !uid });
  }
  cancel() { const uid = this.sel?.uid; this.sel = null; this.drag = null; this.note = ''; this.render(); this.restoreFocus(uid); this.hud.inspect?.close(); }
  cursor(x,y) {
    const r = this.raid, it = this.item(this.sel.uid), pk = r.player.pack;
    x = Math.max(0,Math.min(pk.w-1,x)); y = Math.max(0,Math.min(pk.h-1,y));
    const ok = fitsAt(pk,occupancy(pk,r.player.inv,it),it,x,y,this.sel.r);
    const cell = this.grid().querySelector(`[data-cell="${x},${y}"]`);
    this.sel.cursor = [x,y]; cell.setAttribute('aria-label', `${x+1}, ${y+1} · ${t(ok?'Fits':'Does not fit there')}`); cell.focus();
    $('invModal').querySelector('.bagNote').textContent = `${x+1}, ${y+1} · ${t(ok?'Fits':'Does not fit there')}`;
    this.paintCells({x,y},it,this.sel.r,ok);
  }
  key(e) {
    const el = e.target.closest('.piece,.near,[data-cell]');
    if (!el || e.target.closest('button')) return;
    const dirs = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if (!['Enter','Space','KeyR',...Object.keys(dirs)].includes(e.code)) return;
    if (!this.sel && dirs[e.code]) return;   // nothing carried: the arrow is free to move the focus
    e.preventDefault(); e.stopPropagation();
    if (e.repeat && !dirs[e.code]) return;
    if (el.dataset.uid && ['Enter','Space'].includes(e.code)) {
      const uid = this.sel?.uid;
      if (uid && uid !== el.dataset.uid && this.carried()) {
        if (el.dataset.src === 'pocket' && this.item(uid)?.kind === 'med') {
          this.pocket(Number(el.closest('[data-pocket]').dataset.pocket)); this.restoreFocus(uid); return;
        }
        if (el.dataset.src === 'inv' && this.sel.src === 'inv') {
          this.swap(el.dataset.uid); this.restoreFocus(uid); return;
        }
      }
      this.select(el.dataset.uid,el.dataset.src);
      if (this.phone && !this.twoPane) this.switchTab('pack');
      const at=this.item(el.dataset.uid).at;
      this.render(); this.cursor(at?.x||0,at?.y||0); return;
    }
    if (!this.sel) return;
    const [x,y]=this.sel.cursor || [0,0], delta=dirs[e.code];
    if (delta) this.cursor(x+delta[0],y+delta[1]);
    else if (e.code === 'KeyR') {this.action('rotate'); this.cursor(x,y);}
    else { const uid=this.sel.uid; this.place(x,y); if (this.sel) this.cursor(x,y); else this.restoreFocus(uid); }
  }
  item(uid) { return this.raid.findCargo(uid)?.item || this.raid.nearby().find((n) => n.item.uid === uid)?.item || null; }
  select(uid, src) {
    if (this.binding || this.rigNotice) this.clearRig();
    const it = this.item(uid);
    this.sel = it ? { uid, src, r: it.at?.r || 0 } : null;
  }
  clearRig() {
    this.binding = null; this.rigNotice = ''; this.rigDrag = null;
    // Keep the newly focused cargo control or native details summary connected.
    const links = this.body?.querySelector('.rigLinks');
    if (links) links.innerHTML = rigLinks(this.raid.player);
    paintRigStatus(this);
  }
  cancelBinding() {
    if (!this.binding) return false;
    const {side,row} = this.binding;
    this.binding = null; this.rigDrag = null; this.rigNotice = ''; this.render(); this.focusBinding(side,row); return true;
  }
  focusBinding(side,row) { $('invBody').querySelector(`[data-bind="${side}"][data-row="${row}"]`)?.focus(); }
  showBindingTarget(side,row) {
    const held = this.binding;
    if (!held) return;
    const dst = this.raid.player.pairs[row];
    const target = dst && !dst.adv && held.side === side && held.row !== row ? row : null;
    if (held.target === target && !this.rigNotice) return;
    held.target = target;
    this.rigNotice = '';
    paintRigStatus(this);
  }
  bindPiece(side,row) {
    const dst = this.raid.player.pairs[row], held = this.binding;
    if (!dst || !['s','e'].includes(side)) return;
    const refusal = socketRefusal(dst,side,held,!held);
    if (refusal) { this.rigNotice = t(refusal); paintRigStatus(this); return; }
    this.rigNotice = '';
    if (held) {
      if (row === held.row) { this.cancelBinding(); return; }
      if (!swapPieces(this.raid,side,held.row,row)) return;
      this.raid.practice?.save(this.raid); this.binding = null;
    } else {
      this.sel = null; this.binding = {side,row};
    }
    this.note = ''; this.render(); this.focusBinding(side,row);
  }
  carried(s = this.sel) { return s && (s.src === 'inv' || s.src === 'pocket'); }
  closeRecipes() {
    const panel=this.body?.querySelector('#rigRecipePanel:not([hidden])');
    if (!panel) return false;
    panel.hidden=true;
    const button=this.body.querySelector('[data-recipes]');
    button.setAttribute('aria-expanded','false'); button.focus(); return true;
  }
  touchClick(e) { return e.pointerType==='touch' || (e.detail>0 && this.lastPointer==='touch'); }
  click(e) {
    if (this.dragged && e.detail > 0) { this.dragged = false; return; }
    if (!this.raid) return;
    const binding = e.target.closest('[data-bind]');
    if (binding) {
      const {bind,row}=binding.dataset, lifting=!this.binding;
      this.bindPiece(bind,Number(row));
      if (lifting && this.binding && this.touchClick(e)) this.hud.inspect.open(this.body.querySelector(`[data-bind="${bind}"][data-row="${row}"]`),'touch');
      return;
    }
    if (this.binding || this.rigNotice) this.clearRig();
    if (e.target.closest('[data-close-help]')) { this.closeHelp(); return; }
    if (e.target.closest('[data-close-remove]')) {
      const box = e.target.closest('.discard'); box.open = false; box.querySelector('summary').focus(); return;
    }
    if (e.target.closest('[data-recipes]')) {
      const panel=this.body.querySelector('#rigRecipePanel');
      if (!this.closeRecipes()) {
        panel.hidden=false; e.target.closest('[data-recipes]').setAttribute('aria-expanded','true');
        panel.querySelector('[data-close-recipes]').focus();
      }
      return;
    }
    if (e.target.closest('[data-close-recipes]')) { this.closeRecipes(); return; }
    if(e.target.hasAttribute('data-cancel')){const box=e.target.closest('details');box.open=false;box.querySelector('summary').focus();return;}
    if(e.target.dataset.part){bagDiscard(this.raid,e.target.dataset.part);this.render();return;}
    const btn = e.target.closest('[data-bag]');
    if (btn) { if (!btn.disabled) this.action(btn.dataset.bag, btn.dataset); return; }
    const pc = e.target.closest('.piece[data-uid], .near[data-uid]');
    if (pc?.dataset.src === 'pocket' && this.sel && this.sel.uid !== pc.dataset.uid && this.carried() && this.item(this.sel.uid)?.kind === 'med') {
      this.pocket(Number(pc.closest('[data-pocket]').dataset.pocket)); return;
    }
    if (pc?.dataset.src === 'inv' && this.sel?.src === 'inv' && this.sel.uid !== pc.dataset.uid) {
      this.swap(pc.dataset.uid); return;
    }
    if (pc) { if (this.sel?.uid === pc.dataset.uid) this.sel = null; else this.select(pc.dataset.uid, pc.dataset.src); this.note = ''; this.render();
      if (this.sel && this.touchClick(e)) this.hud.inspect.open(this.body.querySelector(`[data-uid="${CSS.escape(this.sel.uid)}"]`),'touch');
      return; }
    const cell = e.target.closest('[data-cell]');
    if (cell) { const [x, y] = cell.dataset.cell.split(',').map(Number); this.place(x, y); return; }
    const pocket = e.target.closest('[data-pocket]');
    if (pocket) this.pocket(Number(pocket.dataset.pocket));
  }
  place(x, y) {
    const s = this.sel, r = this.raid;
    if (!s) return;
    const ok = this.carried(s) ? r.bagMove(s.uid, x, y, s.r) : r.bagTake(s.src, s.uid, { x, y, r: s.r });
    this.note = ok ? '' : t('Does not fit there');
    if (ok) this.sel = null;
    this.render();
  }
  swap(uid) {
    const ok = this.raid.bagSwap(this.sel.uid, uid);
    this.note = ok ? '' : t('Does not fit there');
    if (ok) this.sel = null;
    this.render();
  }
  pocket(slot) {
    const s = this.sel, r = this.raid;
    if (!s) return;
    const ok = this.carried(s) && r.bagPocket(s.uid, slot);
    this.note = ok ? '' : t(this.carried(s) ? 'Quick pockets hold medkits only' : 'Does not fit there');
    if (ok) this.sel = null;
    this.render();
  }
  action(name, ds = {}) {
    const r = this.raid, s = this.sel;
    if (name === 'pockets') this.pocketPage = (this.pocketPage + 1) % Number(ds.pages);
    if (['take', 'change', 'confirm'].includes(name)) {
      const n = r.nearby().find((n) => n.ref === ds.ref && n.item.uid === ds.uid);
      const ok = n?.item.kind === 'pack' ? r.swapPack(n.pickup, name) : r.bagTake(ds.ref, ds.uid);
      this.note = ok ? '' : n?.item.kind === 'pack' ? t(r.swapOffer(n.pickup).label) : t('No room in the pack');
      if (ok && s?.uid === ds.uid) this.sel = null;
    }
    if (name === 'sort') { r.bagSort(); this.sel = null; this.note = ''; }
    if (name === 'drop' && this.carried(s)) { r.bagDrop(s.uid); this.sel = null; this.note = ''; }
    if (name === 'sell' && this.carried(s)) { if (r.brokerSell(s.uid)) this.sel = null; this.note = ''; }
    if (name === 'rotate' && s) {
      s.r = 1 - s.r;
      const f = r.findCargo(s.uid);
      // Turn in place when the turned piece fits there; otherwise carry the turn to the next cell chosen.
      this.note = f?.item.at && r.bagMove(s.uid, f.item.at.x, f.item.at.y, s.r) ? '' : t('Turned: choose a cell where it fits');
    }
    this.render();
  }
  // ---- dragging: the same move as select-then-cell, for mouse and touch alike ----
  grid() { return $('invBody').querySelector('.packGrid'); }
  step(g) { return g.children[1].getBoundingClientRect().left - g.firstElementChild.getBoundingClientRect().left; }
  cellAt(px, py, d) {
    const g = this.grid();
    if (!g || document.elementFromPoint(px, py)?.closest('.packGrid') !== g) return null;
    const rect = g.getBoundingClientRect(), st = this.step(g);
    if (px < rect.left || py < rect.top || px > rect.right || py > rect.bottom) return null;
    return { x: Math.floor((px - rect.left) / st) - d.ox, y: Math.floor((py - rect.top) / st) - d.oy };
  }
  down(e) {
    this.lastPointer=e.pointerType;
    this.dragged = false;
    const socket = e.target.closest('[data-bind]');
    if (socket && e.button === 0) {
      const side = socket.dataset.bind, row = Number(socket.dataset.row);
      this.showBindingTarget(side,row);
      this.rigDrag = {side,row,id:e.pointerId,x:e.clientX,y:e.clientY,on:false};
      return;
    }
    const el = e.target.closest('.piece[data-uid], .near[data-uid]');
    if (!el || e.button > 0 || e.target.closest('button')) return;
    const rect = el.getBoundingClientRect(), g = this.grid(), st = g ? this.step(g) : 46, isPiece = !!el.closest('.packGrid');
    this.drag = { uid: el.dataset.uid, src: el.dataset.src, el, x0: e.clientX, y0: e.clientY, id: e.pointerId, on: false,
      ox: isPiece ? Math.floor((e.clientX - rect.left) / st) : 0, oy: isPiece ? Math.floor((e.clientY - rect.top) / st) : 0 };
    el.setPointerCapture?.(e.pointerId);
  }
  move(e) {
    const rig = this.rigDrag;
    if (rig && rig.id === e.pointerId) {
      if (!rig.on && Math.hypot(e.clientX-rig.x,e.clientY-rig.y) >= (e.pointerType==='touch'?8:6)) {
        rig.on = true;
        // Capture on the stable bag body: lifting a piece replaces the socket buttons.
        this.body?.setPointerCapture?.(e.pointerId);
        const source = this.raid.player.pairs[rig.row], held = this.binding;
        const reason = socketRefusal(source,rig.side,held,true);
        if (reason) { rig.refused = true; this.rigNotice = t(reason); paintRigStatus(this); }
        else if (!held || held.row !== rig.row) {
          this.binding = null;
          this.bindPiece(rig.side,rig.row);
        }

      }
      if (rig.on && !rig.refused) {
        const dst = document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-bind]');
        if (dst) this.showBindingTarget(dst.dataset.bind,Number(dst.dataset.row));
        else this.showBindingTarget(null,null);
      }
      return;
    }
    if (this.binding && e.pointerType === 'mouse' && !e.buttons) {
      const socket = e.target.closest('[data-bind]');
      if (socket) {
        // Keep the button that Enter/A will activate in step with the visible preview.
        socket.focus({preventScroll:true});
        this.showBindingTarget(socket.dataset.bind,Number(socket.dataset.row));
      }
    }
    const d = this.drag;
    if (d && d.id === e.pointerId) {
      if (!d.on && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) >= (e.pointerType==='touch'?8:6)) {
        d.on = true;
        const keep = this.sel?.uid === d.uid ? this.sel.r : null;
        this.select(d.uid, d.src);
        if (keep !== null && this.sel) this.sel.r = keep;
        // Keep the captured node in place; draw its drag image outside the scrolling grid.
        if (d.el.closest('.packScroll')) {
          // The sheet is drawn at the HUD size (G5): screen positions are divided back into its units.
          const rect = d.el.getBoundingClientRect(), z = uiScale();
          d.image = d.el.cloneNode(true);
          Object.assign(d.image.style, { position: 'fixed', left: `${rect.left / z}px`, top: `${rect.top / z}px`, width: `${rect.width / z}px`, height: `${rect.height / z}px` });
          d.image.classList.add('drag');
          $('invBody').append(d.image);
          d.el.style.visibility = 'hidden';
        } else d.el.classList.add('drag');
      }
      if (d.on) { const z = uiScale(); (d.image || d.el).style.transform = `translate(${(e.clientX - d.x0) / z}px, ${(e.clientY - d.y0) / z}px)`; this.preview(e.clientX, e.clientY, d);
        if (this.phone) this.panDrag(d, e.clientX, e.clientY);
      }
    } else if (this.sel && e.pointerType === 'mouse') this.preview(e.clientX, e.clientY, { ox: 0, oy: 0 });
  }
  panDrag(d, x, y) {
    d.pointer = [x,y];
    if (d.panFrame) return;
    const frame = this.body.querySelector('.packScroll');
    const tick = () => {
      d.panFrame = 0;
      if (this.drag !== d || !d.on || !this.hud.invOpen || !frame.isConnected) return;
      const [dx,dy] = edgePan(frame.getBoundingClientRect(), ...d.pointer);
      if (!dx && !dy) return;
      const z = uiScale(), oldX = frame.scrollLeft, oldY = frame.scrollTop;
      frame.scrollBy(dx/z,dy/z);
      if (oldX === frame.scrollLeft && oldY === frame.scrollTop) return;
      this.preview(...d.pointer, d);
      d.panFrame = requestAnimationFrame(tick);
    };
    d.panFrame = requestAnimationFrame(tick);
  }
  up(e) {
    const rig = this.rigDrag;
    if (rig && rig.id === e.pointerId) {
      this.rigDrag = null;
      if (rig.on) {
        this.dragged = true; setTimeout(() => { this.dragged = false; },0);
        if (rig.refused) return;
        const dst = document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-bind]');
        if (this.binding && dst) this.bindPiece(dst.dataset.bind,Number(dst.dataset.row));
        else if (this.binding) this.cancelBinding();
      }
      return;
    }
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    this.drag = null;
    if (!d.on) return;
    this.dragged = true;   // swallow the click that follows a drag
    setTimeout(() => { this.dragged = false; }, 0);
    const c = this.cellAt(e.clientX, e.clientY, d), under = document.elementFromPoint(e.clientX, e.clientY);
    const pocket = under?.closest('[data-pocket]');
    const target = under?.closest('.packGrid .piece');
    if (target && this.sel?.src === 'inv' && this.sel.uid !== target.dataset.uid) this.swap(target.dataset.uid);
    else if (c) this.place(c.x, c.y);
    else if (pocket) this.pocket(Number(pocket.dataset.pocket));
    else if (under?.closest('.bagSide') && !under.closest('.backpackRig') && this.carried()) { this.raid.bagDrop(d.uid); this.sel = null; this.note = ''; this.render(); }
    else this.render();
  }
  // Light the cells the selected piece would cover: green where it fits, red where it does not.
  preview(px, py, d) {
    const g = this.grid(), r = this.raid, s = this.sel;
    if (!g || !s) return;
    for (const el of g.querySelectorAll('.slot.ok, .slot.bad')) el.classList.remove('ok', 'bad');
    const c = this.cellAt(px, py, d), it = this.item(s.uid);
    if (!c || !it) return;
    const target = document.elementFromPoint(px, py)?.closest('.packGrid .piece');
    const swapping = target && s.src === 'inv' && target.dataset.uid !== it.uid;
    const at = swapping ? r.bagSwapPlan(it.uid, target.dataset.uid)?.[0].at : null;
    const fits = swapping ? !!at : fitsAt(r.player.pack, occupancy(r.player.pack, r.player.inv, it), it, c.x, c.y, s.r);
    if (at) { c.x = at.x; c.y = at.y; }
    this.paintCells(c,it,at?.r ?? s.r,fits);
  }
  paintCells(c,it,rotation,fits) {
    const g=this.grid();
    for (const el of g.querySelectorAll('.slot.ok, .slot.bad')) el.classList.remove('ok','bad');
    const [w, h] = dims(it, rotation);
    for (let y = c.y; y < c.y + h; y++) for (let x = c.x; x < c.x + w; x++) g.querySelector(`[data-cell="${x},${y}"]`)?.classList.add(fits ? 'ok' : 'bad');
  }
}

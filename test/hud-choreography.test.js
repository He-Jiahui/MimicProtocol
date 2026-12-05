import test from 'node:test';
import assert from 'node:assert/strict';
import { Hud } from '../src/ui/hud.js';

// Record the animations the HUD requests while the animations remain unfinished. This catches
// re-entry and queueing on real event paths without substituting a virtual animation clock.
function harness(t) {
  const records = [], nodes = new Map();
  const el = id => {
    const classes = new Set(), children = [];
    return { id, style: {}, dataset: {}, children, hidden: id === 'radioReader',
      classList: { contains: c => classes.has(c), add: c => classes.add(c), remove: c => classes.delete(c) },
      getClientRects() { return [this]; }, append(child) { this.insertBefore(child, null); },
      toggleAttribute() {}, setAttribute() {}, remove() { const list = this.parent?.children;
        if (list?.includes(this)) list.splice(list.indexOf(this), 1); },
      insertBefore(child, before) { child.parent = this; children.splice(before ? children.indexOf(before) : children.length, 0, child); },
      animate(frames, timing) {
        const record = { id, frames, timing, canceled: false }; records.push(record);
        const animation = { finished: new Promise(() => {}), cancel() { record.canceled = true; this.oncancel?.(); } };
        record.finish = () => animation.onfinish?.();
        return animation;
      } };
  };
  const get = id => { if (!nodes.has(id)) nodes.set(id, el(id)); return nodes.get(id); };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { documentElement: get('html'),
    getElementById: get, createElement: tag => el(tag) } });
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'document', previous); else delete globalThis.document; });
  const h = Object.assign(Object.create(Hud.prototype), { root: get('hud'), skillEls: [], toastLane: [], toastRenderers: new WeakMap() });
  return { h, get, records };
}

test('a mode switch animates one objective plate; retrying the range and replacing a visible banner do not replay entrances', t => {
  const { h, get, records } = harness(t);
  h.applyMode('range'); h.applyMode('range'); h.applyMode('mainline');
  assert.deepEqual(records.map(a => [a.id, a.canceled]), [['rangeCard', true], ['lessonCard', false]]);
  // These modes update the same visible lesson plate. A change of copy is not another entrance.
  h.applyMode('annex'); h.applyMode('prologue'); h.applyMode('explore');
  assert.deepEqual(records.map(a => [a.id, a.canceled]), [['rangeCard', true], ['lessonCard', true], ['questPanel', false]]);
  for (const id of ['choice', 'mapModal', 'invModal']) get(id).classList.add('hidden');
  h.overlay = { width: 100, height: 100 }; h.ctx = { clearRect() {} };
  h.hide();
  assert.ok(records.every(a => a.canceled), 'returning to the title leaves no active objective entrance');
  h.applyMode('explore');
  assert.deepEqual(records.filter(a => !a.canceled).map(a => a.id), ['questPanel'], 'reopening a hidden objective is a fresh entrance');
  get('banner').classList.add('hidden');
  h.handleEvents([{ t: 'banner', title: 'First', sub: '' }, { t: 'banner', title: 'Second', sub: '' }]);
  assert.equal(get('bannerTitle').textContent, 'Second');
  assert.equal(records.filter(a => a.id === 'banner').length, 1);
  assert.ok(records.every(a => a.timing.delay === 0 && a.timing.duration <= 200));
});

test('a burst of pickups or primary shots requests no animation; only the newest warning keeps an accent', t => {
  const { h, get, records } = harness(t);
  h.skillEls = [{ slot: 'm1', el: get('m1') }, { slot: 'm2', el: get('m2') }];
  for (let i = 0; i < 12; i++) { h.toast('#fff', () => 'Pickup'); h.handleEvents([{ t: 'skill', slot: 'm1' }]); }
  assert.equal(records.length, 0);
  h.toast('#f00', () => 'Warning A', true); h.toast('#f00', () => 'Warning B', true);
  assert.deepEqual(records.map(a => a.canceled), [true, false]);
  assert.deepEqual(h.toastLane.slice(0, 2).map(x => x.el.innerHTML), ['Warning B', 'Warning A']);
  assert.equal(h.toastLane.length, 7, 'delivery cap and priority survive a burst');
  h.handleEvents([{ t: 'skill', slot: 'm2' }, { t: 'cell' }]);
  assert.deepEqual(records.slice(2).map(a => a.id), ['m2', 'ultOrb']);
  assert.ok(records.every(a => a.timing.delay === 0 && a.timing.iterations === 1 && a.timing.fill === 'none'));
});

test('range retries replace the live banner and release abandoned HUD feedback on rebind and hide', t => {
  const { h, get, records } = harness(t);
  Object.assign(h, { nums: [], arcs: [], relayQ: [], overlay: { width: 100, height: 100 }, ctx: { clearRect() {} },
    updateTouchLabels() {}, buildSkillTips() {}, updateMedSlot() {} });
  get('html').style.setProperty = () => {};
  for (const id of ['choice', 'invModal', 'mapModal', 'banner']) get(id).classList.add('hidden');
  const raid = () => ({ mode: 'range', player: { classId: 'rifleman' } });
  const banner = title => ({ t: 'banner', title, sub: '' });
  function feedback() {
    h.skillEls = [{ slot: 'm2', el: get('m2') }];
    h.toast('#f00', () => 'Warning', true);
    h.handleEvents([{ t: 'skill', slot: 'm2' }, { t: 'cell' }]);
  }
  const live = () => records.filter(r => !r.canceled).map(r => r.id);
  h.setRaid(raid(), {}); h.setRaid(raid(), {}, banner('Retry'));
  feedback();
  assert.deepEqual(live(), ['rangeCard', 'banner', 'div', 'm2', 'ultOrb']);
  h.setRaid(raid(), {}, banner('Respawn'));
  assert.deepEqual(live(), ['rangeCard', 'banner'], 'only the still-visible plates belong to both runs');
  assert.equal(get('bannerTitle').textContent, 'Respawn');
  assert.equal(get('banner').classList.contains('hidden'), false);
  assert.equal(records.filter(r => r.id === 'banner').length, 1);
  h.setRaid(raid(), {}); // applying a new range setup has no replacement message
  assert.equal(get('banner').classList.contains('hidden'), true);
  assert.equal(h.bannerT, 0);
  assert.deepEqual(live(), ['rangeCard']);
  h.handleEvents([banner('Fresh')]); feedback();
  h.hide();
  assert.deepEqual(live(), [], 'no retained or detached feedback clock survives returning to the title');
});

test('steady passive sense, attack bearing and idle help do not move with the scene clock', t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { devicePixelRatio: 1 } });
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'window', previous); else delete globalThis.window; });
  const h = Object.assign(Object.create(Hud.prototype), { overlay: { width:800,height:600,clientWidth:800,clientHeight:600 },
    nums:[], arcs:[], scr:[0,0,0], spread:0 });
  const raid = { mode:'tutorial', player:{x:0,z:0,dead:true}, passive:.8, summons:[],
    enemies:[{state:'hunt',kind:'walker',x:6,z:12,windupT:1}], markers:[{x:20,z:5,hi:true},{x:30,z:10,hi:true}] };
  function paint(time) {
    const ops = [], gradient = { addColorStop: (...v) => ops.push(['stop', ...v]) };
    h.ctx = new Proxy({}, { get: (_, key) => key === 'createRadialGradient' ? () => gradient : (...v) => ops.push([key, ...v]),
      set: (_, key, v) => { ops.push([key,v === gradient ? 'signal' : v]); return true; } });
    const scene = { time, cam:{}, gy:() => 0, toScreen(x, y, z, w, height, out) {
      if (x !== 20) return false; out[0]=400; out[1]=250; return true; } };
    h.drawOverlay(raid, scene, {}, false);
    return ops;
  }
  const first = paint(1);
  assert.deepEqual(first, paint(1.37));
  assert.ok(first.some(([k,,c]) => k === 'stop' && c === 'rgba(255,46,154,0.096)'), 'signal strength is still represented');
  assert.ok(first.some(([k,v]) => k === 'fillStyle' && v === '#ffffff'), 'winding threat has distinct ink');
  assert.ok(first.some(([k,v]) => k === 'scale' && v > 1), 'offscreen highlighted marker is larger');
  assert.equal(first.filter(([k]) => k === 'stroke').length, 5, 'threat outline plus four on-screen corners');
});

test('VL-9: each refused slot shows its reason for 120 ms; early looks like cooling and empty marks the resource', t => {
  const { h, get, records } = harness(t);
  h.skillEls = ['m1', 'm2', 's', 'r'].map(slot => ({ slot, el: get(slot) }));
  h.raid = { player: { classId: 'seamwright' } };
  const pip = get('firstEmptyPip');
  get('ultPips').querySelector = () => pip;
  const denied = (slot, why) => h.handleEvents([{ t: 'skillDenied', slot, why }]);
  const observe = id => { const node = get(id).children.at(-1); assert.ok(node, `${id} owns a visible receipt`); return node.textContent; };
  denied('m2', 'cooling'); const cooling = observe('m2');
  denied('m2', 'early'); assert.equal(observe('m2'), cooling);
  denied('s', 'blocked'); assert.notEqual(observe('s'), cooling);
  denied('r', 'empty'); assert.equal(observe('r'), 'Empty');
  assert.equal(records.filter(a => a.id === 'firstEmptyPip').length, 1);
  assert.deepEqual(records[1].frames, records[0].frames);
  assert.ok(records[0].canceled, 'the next press replaces the prior edge');
  assert.equal(get('m2').children.length, 1);
  assert.equal(h.toastLane.length, 0); assert.equal(h.hitMark, undefined);
  h.touchMode = true; denied('m1', 'blocked'); assert.equal(observe('touchFire'), observe('s'));
  assert.equal(get('m1').children.length, 0);
  assert.equal(records.length, 6);
  assert.ok(records.every(a => a.timing.duration === 120 && a.timing.iterations === 1 && a.timing.fill === 'none'));
  h.cancelFeedbackMotion(); assert.ok(records.every(a => a.canceled));
});

test('VL-10: a ready receipt fills only its slot for 160 ms then removes the paint', t => {
  const { h, get, records } = harness(t);
  h.skillEls = ['m1', 'm2', 's', 'r'].map(slot => ({ slot, el: get(slot) }));
  h.handleEvents([{ t: 'skillReady', slot: 'r' }]);
  assert.equal(records.length, 1);
  assert.deepEqual(['m1', 'm2', 's', 'r'].map(id => get(id).children.length), [0, 0, 0, 1]);
  const [fill] = records; assert.equal(fill.timing.duration, 160); assert.equal(fill.timing.iterations, 1); assert.equal(fill.timing.fill, 'none');
  assert.notEqual(fill.frames[0].clipPath, fill.frames[1].clipPath, 'fill grows inside the slot');
  fill.finish(); h.handleEvents([]);
  assert.equal(get('r').children.length, 0); assert.equal(records.length, 1);
});

test('VL-9: empty traces the missing budget, including reserve versus radio and a missing Offset mark', t => {
  const { h, get, records } = harness(t);
  h.skillEls = ['m2', 'r'].map(slot => ({ slot, el: get(slot) }));
  h.raid = { player: {} };
  const pips = get('ultPips');
  pips.querySelector = selector => selector.includes('first-child') ? get('reserve') : selector.includes('last-child') ? get('radio') : null;
  const miss = (classId, slot) => { h.raid.player.classId = classId; h.handleEvents([{ t: 'skillDenied', slot, why: 'empty' }]); };
  h.raid.player.classId = 'summoner';
  h.handleEvents(['m2', 'r'].map(slot => ({ t: 'skillDenied', slot, why: 'empty' })));
  assert.deepEqual(records.filter(r => !r.canceled && ['reserve', 'radio'].includes(r.id)).map(r => r.id),
    ['reserve', 'radio'], 'each missing resource keeps its own outline on the first draw');
  miss('blade', 'm2');
  assert.deepEqual(records.filter((_, i) => i % 2).map(r => r.id), ['reserve', 'radio', 'ultText']);
  miss('surveyor', 'm2');
  const mark = get('m2').children[0].children[0];
  assert.match(mark.innerHTML, /art-effect/); assert.match(mark.style.outline, /solid/);
  assert.equal(records.length, 7, 'do not outline the unrelated Death Marks instrument');
});

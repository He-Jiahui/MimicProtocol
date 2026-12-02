import test from 'node:test';
import assert from 'node:assert/strict';
import { Hud } from '../src/ui/hud.js';

// Record the animations the HUD requests while the animations remain unfinished. This catches
// re-entry and queueing on real event paths without substituting a virtual animation clock.
function harness(t) {
  const records = [], nodes = new Map();
  const el = id => {
    const classes = new Set(), attributes = new Set(), children = [];
    return { id, style: {}, dataset: {}, children, hidden: id === 'radioReader',
      classList: { contains: c => classes.has(c), add: c => classes.add(c), remove: c => classes.delete(c) },
      toggleAttribute(k, on) { if (on) attributes.add(k); else attributes.delete(k); }, hasAttribute: k => attributes.has(k), setAttribute() {}, remove() { const list = this.parent?.children;
        if (list) list.splice(list.indexOf(this), 1); },
      insertBefore(child, before) { child.parent = this; children.splice(before ? children.indexOf(before) : children.length, 0, child); },
      animate(frames, timing) {
        const record = { id, frames, timing, canceled: false }; records.push(record);
        return { finished: new Promise(() => {}), cancel: () => { record.canceled = true; } };
      } };
  };
  const get = id => { if (!nodes.has(id)) nodes.set(id, el(id)); return nodes.get(id); };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { documentElement: get('html'),
    getElementById: get, createElement: tag => el(tag) } });
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'document', previous); else delete globalThis.document; });
  const h = Object.assign(Object.create(Hud.prototype), { root: get('hud'), toastLane: [], toastRenderers: new WeakMap() });
  return { h, get, records };
}

test('a mode switch animates one objective plate; retrying the range and replacing a visible banner do not replay entrances', t => {
  const { h, get, records } = harness(t);
  h.applyMode('range'); h.applyMode('range'); h.applyMode('mainline'); h.applyMode('explore');
  assert.deepEqual(records.map(a => a.id), ['rangeTargets', 'lessonCard', 'questPanel']);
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
    h.drawOverlay(raid, scene, 0, {}, false);
    return ops;
  }
  const first = paint(1);
  assert.deepEqual(first, paint(1.37));
  assert.ok(first.some(([k,,c]) => k === 'stop' && c === 'rgba(255,46,154,0.096)'), 'signal strength is still represented');
  assert.ok(first.some(([k,v]) => k === 'fillStyle' && v === '#ffffff'), 'winding threat has distinct ink');
  assert.ok(first.some(([k,v]) => k === 'scale' && v > 1), 'offscreen highlighted marker is larger');
  assert.equal(first.filter(([k]) => k === 'stroke').length, 5, 'threat outline plus four on-screen corners');
});

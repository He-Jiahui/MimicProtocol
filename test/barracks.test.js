// The Barracks screen (doc 64, Package 7), rendered into a stub DOM and driven through the same
// click handler a mouse or a tap reaches.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../src/sim/profile.js';
import { TREE_NODES, xpForLevel } from '../src/sim/progress.js';
import { CLASSES, CLASS_IDS } from '../src/sim/data.js';
import { gearStats } from '../src/sim/loot.js';
import { BARRACKS_COPY } from '../src/ui/pending-keys.js';
import zhCN from '../src/i18n/zh-CN.js';
import { CONFIRM_GAP_MS } from '../src/ui/confirm.js';
import { setLanguage, t } from '../src/i18n/index.js';

// The unit fixture captures the mounted page and dialog separately. The MF9 browser
// gates exercise the actual native modal, focus restoration, and pointer/pad routing.
let card, page = '', owner, back;
const control = () => ({ focus() {}, closest() { return this; } });
const doc = { getElementById: () => el, querySelectorAll: () => [], createElement: () => {
  const listeners = [];
  return { innerHTML: '', setAttribute(k, v) { this[k] = v; }, querySelector: control,
    addEventListener(k, f) { if (k === 'close') listeners.push(f); }, showModal() {},
    remove() { card = null; }, close() { listeners.forEach(f => f()); } };
} };
const el = { classList: { add() {}, remove() {}, toggle() {} }, get firstElementChild() { return owner; },
  set innerHTML(html) { if (owner) owner.isConnected = false; page = html; card = null;
    owner = { ownerDocument: doc, isConnected: true, append(c) { card = c; } };
    const mount = owner;
    back = Object.assign(new EventTarget(), { textContent: 'BACK', classList: { toggle() {} },
      focus() { if (mount.isConnected) doc.activeElement = this; } });
    Object.defineProperty(back, 'isConnected', { get: () => mount.isConnected }); },
  get innerHTML() { return page; }, querySelector(selector) {
    if (selector === '[data-act="back"]') return back;
    if (selector === '[data-act="barracks"]' && page.includes('data-act="barracks"')) return { focus() { doc.activeElement = this; }, act: 'barracks' };
    const node = selector.match(/^\[data-node="(.+)"\]$/)?.[1];
    return node && page.includes(`data-node="${node}"`) ? control() : null;
  } };
globalThis.document = doc;
const { showBarracks, showStation, closeStation } = await import('../src/ui/hub.js');
const text = (html = card?.innerHTML ?? page) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const click = (act, id, i) => {
  if (act === 'back') back.dispatchEvent(new Event('click'));
  el.onclick({ target: { ...control(), dataset: { act, id, i, node: act === 'node' ? id : undefined } } });
};
const tab = i => click('tab', String(i));
const node = id => click('node', id);
const close = () => card.close();
const selected = () => Number(page.match(/id="btTab(\d)"[^>]+aria-selected="true"/)[1]);
function setup() {
  const p = P.newProfile(); p.tutorial.done = true; p.classes.rifleman.xp = xpForLevel(7);
  const game = { profile: p, hud: { tips: {} }, audio: { play() {} }, saved: 0, save() { this.saved++; } };
  return { p, game };
}

test('U3: only the selected branch is mounted; retired R is still a working tab', () => {
  const { game } = setup(); showBarracks(game);
  for (const cid of CLASS_IDS) {
    click('bclass', cid);
    for (let i = 0; i < 5; i++) {
      tab(i);
      assert.equal((page.match(/role="tab"/g) || []).length, 5);
      assert.equal((page.match(/role="tabpanel"/g) || []).length, 1);
      assert.equal((page.match(/aria-selected="true"/g) || []).length, 1); assert.equal(selected(), i);
      const ids = [...page.matchAll(/data-node="(.*?)"/g)].map(m => m[1]);
      assert.deepEqual(ids.sort(), Object.values(TREE_NODES).filter(n => n.classId === cid && n.branch === i).map(n => n.id).sort());
      if (i < 4 && !ids.length) assert.ok(text().includes(`Base kit: ${CLASSES[cid].skills[i].name} has nothing to learn.`));
      assert.doesNotMatch(page, /data-act="(?:take|refund|treeReset|pattern|trainReset)"/);
    }
  }
});

test('U4: opening prioritizes visit memory, then a new skill rank, training, and M1', () => {
  const { p, game } = setup(); showBarracks(game); assert.equal(selected(), 0);
  tab(2); click('back'); click('barracks'); assert.equal(selected(), 2);
  closeStation(game); p.classes.rifleman.xp = xpForLevel(3); p.classes.rifleman.tree = { quickLoad: 2 };
  showStation(game, 'barracks'); click('barracks'); assert.equal(selected(), 4);
  closeStation(game); p.classes.rifleman.train.handling = 1;
  showStation(game, 'barracks'); click('barracks'); assert.equal(selected(), 0);
});

test('U5/U6: cards reopen on the same node, drafts survive tab/class changes, and APPLY saves once', () => {
  const { p, game } = setup(); showBarracks(game); node('lingeringFire');
  const before = card; click('take', 'lingeringFire'); assert.notEqual(card, before); assert.equal(card['aria-label'], 'Lingering Fire');
  assert.equal(game.barracksCard, 'lingeringFire'); assert.ok(text().includes('REFUND')); close(); assert.equal(game.barracksCard, null);
  tab(1); node('broadAperture'); assert.ok(text().includes('Piercing Line hits bodies within 0.95 m of its line instead of 0.7 m.'));
  click('take', 'broadAperture'); close(); node('crowdBurst'); assert.ok(text().includes('Taking this gives up Line Discharge:'));
  click('take', 'crowdBurst'); close(); node('broadAperture'); click('refund', 'broadAperture');
  assert.ok(text().includes('Crowd Burst needs Broad Aperture')); close();
  node('lineDischarge'); assert.ok(text().includes('SWAP')); click('take', 'lineDischarge'); close();
  click('classes'); assert.ok(text().includes('Viewing Rifleman · you deploy as Rifleman')); click('bclass', 'blade');
  click('classes'); assert.ok(text().includes('Viewing Blade · you deploy as Rifleman')); assert.equal(p.classId, 'rifleman');
  click('bclass', 'rifleman'); assert.equal(selected(), 1); assert.equal(game.saved, 0); assert.deepEqual(p.classes.rifleman.tree, {});
  click('options'); assert.ok(text().includes('Not applied: + Lingering Fire, + Broad Aperture, + Line Discharge')); close();
  click('apply'); assert.equal(game.saved, 1); const saved = { lingeringFire: 1, broadAperture: 1, lineDischarge: 1 };
  assert.deepEqual(p.classes.rifleman.tree, saved); click('options'); click('treeReset'); assert.deepEqual(game.treeDrafts.rifleman, {});
  click('cancel'); assert.deepEqual(game.treeDrafts.rifleman, saved); click('options'); click('pattern');
  assert.deepEqual(game.treeDrafts.rifleman, { staple: 1, railRelay: 1 }); assert.deepEqual(p.classes.rifleman.tree, saved); assert.equal(game.saved, 1);
});

test('U7: Back counts all class drafts, disarms on blur, and only a separate press discards', ctx => {
  let now = 0; ctx.mock.method(performance, 'now', () => now);
  const { p, game } = setup(); showBarracks(game); click('back');
  const atStation = () => {
    assert.equal(game.hubView, 'station'); assert.equal(game.stationPane, 'tree'); assert.equal(doc.activeElement.act, 'barracks');
  };
  atStation(); click('barracks'); p.classes.blade.xp = xpForLevel(7);
  for (const [cid, ids] of [['rifleman', ['lingeringFire', 'quickLoad']], ['blade', ['longCombo']]]) {
    click('bclass', cid);
    for (const id of ids) { node(id); click('take', id); close(); }
  }
  click('back'); assert.equal(doc.activeElement, back); assert.equal(back.textContent, 'LEAVE · DISCARD 3?');
  now += CONFIRM_GAP_MS - 1; click('back'); assert.equal(game.hubView, 'barracks');
  back.dispatchEvent(new Event('blur')); assert.equal(back.textContent, 'BACK');
  now++; click('back'); assert.equal(game.hubView, 'barracks');
  now += CONFIRM_GAP_MS; click('back'); atStation();
  assert.deepEqual(game.treeDrafts, {}); assert.equal(game.saved, 0);
  for (const id of ['rifleman','blade']) assert.deepEqual(p.classes[id].tree, {});
});

test('U9: training applies immediately and its aptitude card separates training from worn gear', () => {
  const { p, game } = setup(); p.equipped.hands = { ...p.equipped.hands, starter: false, affixes: [{ k: 'aspd', v: 10 }] };
  showBarracks(game); tab(4); assert.ok(text().includes('Training points: 2 to assign')); assert.doesNotMatch(text(), /free points/i);
  click('apt', 'handling'); assert.ok(text().includes('Basic attack rate +6.0% +10.0% attack speed')); close();
  click('apt', 'conditioning'); const g = gearStats(p.equipped);
  assert.ok(text().includes(`Health +7.5 on the class base of 110 +${g.hp.toFixed(1)}% max health`)); assert.ok(text().includes('Free carry +1.25 kg (11.25 kg) none')); close();
  click('train', 'conditioning', '1'); assert.equal(p.classes.rifleman.train.conditioning, 1); assert.equal(game.saved, 1);
  click('train', 'conditioning', '-1'); assert.equal(p.classes.rifleman.train.conditioning, 0); assert.equal(game.saved, 2);
  click('train', 'conditioning', '1'); click('train', 'handling', '1'); click('train', 'handling', '1'); assert.ok(text().includes('No training points left (2 earned)'));
  click('options'); assert.ok(text().includes('RESET TRAINING')); click('trainReset'); assert.equal(game.saved, 5);
  assert.deepEqual(p.classes.rifleman.train, { handling: 0, conditioning: 0, systems: 0 });
  click('back'); assert.ok(text().includes('Training Handling 6 · Conditioning 3 · Systems 3 · Training points: 2 to assign'));
  showStation(game, 'armory'); assert.ok(text().includes(`Health ${Math.round(117.5 * (1 + g.hp / 100))}`));
});

test('barracks: the Chinese screen localizes skill descriptions for every class', () => {
  const { game } = setup();
  try {
    setLanguage('zh-CN');
    for (const id of CLASS_IDS) {
      game.barracksClass = id;
      showBarracks(game);
      // Strip only registered fallback phrases with actual localized arguments. Any
      // untranslated existing label, node name or compiled description still fails.
      const names = Object.values(TREE_NODES).map(n => t(n.name));
      const args = { node: names, class: [t(CLASSES[id].name)], skill: CLASSES[id].skills.map(s => t(s.name)),
        slots: ['M1 + M2 + S', 'M1 + M2', 'M1'], levels: ['3, 6, 9, 12, 15, 18'] };
      const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const phrases = Object.values(BARRACKS_COPY).filter(key => !Object.hasOwn(zhCN, key)).sort((a, b) => b.length - a.length)
        .map(key => key.split(/(\{\w+\})/).map(part => {
          if (!part.startsWith('{')) return escape(part);
          const values = args[part.slice(1, -1)];
          return values ? `(?:${values.map(escape).join('|')})` : '\\d+';
        }).join(''));
      const surfaces = [];
      for (let i = 0; i < 5; i++) {
        tab(i); surfaces.push(text());
        for (const match of page.matchAll(/data-node="(.*?)"/g)) { node(match[1]); surfaces.push(text()); close(); }
      }
      const all = surfaces.join(' ');
      const localized = phrases.length ? all.replace(new RegExp(phrases.join('|'), 'g'), ' ') : all;
      assert.deepEqual((localized.match(/[A-Za-z]{3,}/g) || []).filter(w => w !== 'rad'), [], id);
    }
    showStation(game, 'barracks');
    assert.ok(text().includes(t('OPEN SKILL TREE')));
  } finally {
    setLanguage('en');
  }
});

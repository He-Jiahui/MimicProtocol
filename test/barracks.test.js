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
import { setLanguage, t } from '../src/i18n/index.js';

const el = { innerHTML: '', classList: { add() {}, remove() {}, toggle() {} } };
globalThis.document ??= { getElementById: () => el, querySelectorAll: () => [] };
const { showBarracks, showStation } = await import('../src/ui/hub.js');
const text = () => el.innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const click = (act, id) => { const target = { dataset: { act, id }, disabled: false, closest: () => target }; el.onclick({ target }); };
function setup() {
  const p = P.newProfile();
  p.tutorial.done = true;
  p.classes.rifleman.xp = xpForLevel(7);
  const game = { profile: p, hud: { tips: {} }, audio: { play() {} }, saved: 0, save() { this.saved++; }, barracksClass: 'rifleman', treeDrafts: {} };
  return { p, game };
}

test('barracks: four branches, compiled numbers, state and what a pair gives up; preview before apply', () => {
  const { p, game } = setup();
  showBarracks(game);
  assert.equal((el.innerHTML.match(/class="branch box/g) || []).length, 4);
  assert.equal((el.innerHTML.match(/class="node /g) || []).length, 18);
  let s = text();
  assert.ok(s.includes('Skill points: 6 to spend'));
  assert.ok(el.innerHTML.includes('<b>M1 · BURST RIFLE</b><span class="slot">Fieldcraft</span>'));
  assert.ok(s.includes('Piercing Line hits bodies within 0.95 m of its line instead of 0.7 m.'), 'numbers from the compiled build');
  assert.ok(s.includes('This skill\'s tree opens after M1: 0/1 points.'));
  assert.ok(s.includes('Taking this gives up Line Discharge:'), 'a pair says what it gives up');
  click('take', 'lingeringFire'); click('take', 'broadAperture'); click('take', 'crowdBurst');
  s = text();
  assert.ok(s.includes('Not applied: + Lingering Fire, + Broad Aperture, + Crowd Burst'));
  assert.ok(s.includes('APPLY · 3') && s.includes('DISCARD'));
  assert.deepEqual(p.classes.rifleman.tree, {}, 'nothing is saved before APPLY');
  click('refund', 'broadAperture');
  assert.ok(text().includes('Crowd Burst needs Broad Aperture'), 'a refused refund says why');
  click('take', 'lineDischarge');
  assert.ok(text().includes('+ Line Discharge') && !text().includes('+ Crowd Burst'), 'the swap is previewed');
  click('apply');
  assert.deepEqual(p.classes.rifleman.tree, { lingeringFire: 1, broadAperture: 1, lineDischarge: 1 });
  assert.equal(game.saved, 1);
  click('treeReset');
  assert.ok(text().includes('Skill points: 6 to spend'), 'reset previews every earned point back');
  click('cancel');
  assert.ok(text().includes('Skill points: 3 to spend'));
  // Gear is part of the compiled numbers: a cooldown rate shortens what the card shows.
  p.equipped.hands = { ...p.equipped.hands, uid: 'cdr-gloves', starter: false, affixes: [{ k: 'cdr', v: 100 }] };
  game.barracksClass = 'summoner';
  p.classes.summoner.xp = xpForLevel(17);
  click('bclass', 'summoner');
  assert.ok(text().includes('Boost guns near takeoff instead of landing.'), text().slice(0, 200));
  click('back');
  assert.ok(text().includes('OPEN SKILL TREE'));
});

test('Barracks shows retired R branches as base kit without allocation prompts', () => {
  const { game } = setup();
  for (const cid of ['blade', 'summoner']) {
    game.barracksClass = cid;
    showBarracks(game);
    const branches = el.innerHTML.split('class="branch box').slice(1);
    assert.equal(branches.length, 4);
    const retired = branches[3].split('<h3 class="trainHead">')[0];
    assert.ok(retired.includes(`Base kit: ${CLASSES[cid].skills[3].name} has nothing to learn.`));
    assert.doesNotMatch(retired, /Opens after|data-act="take"/);
    assert.doesNotMatch(branches[0], /Open from the start|Opens after/);
    assert.match(branches[0], /data-act="take"/);
  }
});

test('barracks: training shows trained points, the converted stats and worn gear apart, and re-assigns', () => {
  const { p, game } = setup();
  p.equipped.hands = { ...p.equipped.hands, uid: 'gloves', starter: false, affixes: [{ k: 'aspd', v: 10 }] };
  showBarracks(game);
  let s = text();
  assert.ok(s.includes('Training points: 2 to assign'), 'levels 3 and 6');
  assert.ok(s.includes('Handling primary 6'));
  assert.ok(s.includes('Basic attack rate +6.0% +10.0% attack speed'), 'training, then gear, on one row');
  const g = gearStats(p.equipped);
  assert.ok(s.includes(`Health +7.5 on the class base of 110 +${g.hp.toFixed(1)}% max health`));
  assert.ok(s.includes('Free carry +1.25 kg (11.25 kg) none'));
  assert.ok(/fall back/.test(s), 'the tree above still renders');
  const target = (i) => ({ dataset: { act: 'train', id: 'conditioning', i }, disabled: false, closest() { return this; } });
  el.onclick({ target: target('1') });
  s = text();
  assert.ok(s.includes('Conditioning 4') || s.includes('3 starting + 1 assigned'), s.slice(s.indexOf('TRAINING'), s.indexOf('TRAINING') + 300));
  assert.deepEqual(p.classes.rifleman.train, { handling: 0, conditioning: 1, systems: 0 });
  assert.equal(game.saved, 1, 'training applies at once');
  el.onclick({ target: target('1') }); el.onclick({ target: target('1') });
  assert.ok(text().includes('No training points left (2 earned)'));
  click('trainReset');
  assert.deepEqual(p.classes.rifleman.train, { handling: 0, conditioning: 0, systems: 0 });
  showStation(game, 'barracks');
  assert.ok(text().includes('Training Handling 6 · Conditioning 3 · Systems 3 · Training points: 2 to assign'));
  showStation(game, 'armory');
  assert.ok(text().includes(`Health ${Math.round(117.5 * (1 + g.hp / 100))}`), 'the Armory sheet counts Conditioning like the raid does');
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
      const localized = phrases.length ? text().replace(new RegExp(phrases.join('|'), 'g'), ' ') : text();
      assert.deepEqual((localized.match(/[A-Za-z]{3,}/g) || []).filter(w => w !== 'rad'), [], id);
    }
    showStation(game, 'barracks');
    assert.ok(text().includes(t('OPEN SKILL TREE')));
  } finally {
    setLanguage('en');
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { CLASS_IDS } from '../src/sim/data.js';
import { TREE_NODES, treeOrder, treePoints, treeReason, treeTake } from '../src/sim/progress.js';
import zhCN from '../src/i18n/zh-CN.js';
import { t } from '../src/i18n/index.js';
import { branchState, gateSlots, nodeState, skillReadout } from '../src/ui/barracks-model.js';
import { BARRACKS_COPY } from '../src/ui/pending-keys.js';

// Check every node before and after each legal purchase, trying each side of every
// pair first. Changing the order also exposes partially bought and exhausted ranks.
test('U1 and U10: every class uses the simulation verdict and readable, bounded state copy', () => {
  const observed = new Set();
  for (const cid of CLASS_IDS) for (const level of [1, 2, 7, 17]) {
    const points = treePoints(level, cid), ids = treeOrder(cid);
    const check = draft => {
      for (const id of ids) {
        const take = treeTake(cid, draft, id, points), model = nodeState(cid, draft, id, points), rank = draft[id] || 0;
        const expected = take.ok ? take.swapped ? 'swap' : rank ? 'partial' : 'canLearn'
          : ({ rank: 'learned', points: rank ? 'partial' : 'noPoints', parent: 'parent', gate: 'gate' })[take.issue.code];
        assert.equal(model.state, expected, `${cid}:${id} level ${level}`);
        assert.equal(model.canTake, take.ok);
        assert.equal(model.action, expected === 'learned' ? null : take.swapped ? 'SWAP' : rank ? 'NEXT RANK' : 'LEARN');
        observed.add(expected === 'partial' ? `partial:${model.canTake}` : expected);
        const line = t(model.line), reason = t(model.reason);
        assert.match(model.glyph, /^(?:[▶◆⇄⊘◇]|▮+▯+)$/);
        assert.match(line, /[a-z]/i);
        assert.ok(line.length <= 28, line);
        assert.match(reason, /[a-z]/i);
        assert.doesNotMatch(`${line} ${reason}`, /earlier branches|(?<!\/)\b1 points\b|\bfree\b|\{\w+\}/i);
      }
    };
    // Start once with each node so even a one-point budget can end on a passive.
    for (const first of ids) {
      let draft = {}; check(draft);
      for (const id of [first, ...ids]) {
        for (let r = 0; r < TREE_NODES[id].ranks; r++) {
          const take = treeTake(cid, draft, id, points);
          if (!take.ok) break;
          draft = take.alloc; check(draft);
        }
      }
    }
  }
  assert.deepEqual(observed, new Set(['learned', 'partial:true', 'partial:false', 'canLearn', 'swap', 'parent', 'gate', 'noPoints']));
  assert.deepEqual([skillReadout(0, 0), skillReadout(1, 0), skillReadout(1, 1)].map(m => t(m)),
    ['No skill points yet', 'Skill points: 1 to spend', 'All skill points spent']);
});

test('U2: M2, S and R name the same earlier slots and progress in the branch, card and refusal', () => {
  const cid = 'rifleman';
  for (const [i, slots, draft, need, have, id, branch] of [
    [1, 'M1', {}, 1, 0, 'broadAperture', 'Conversion'],
    [2, 'M1 + M2', { quickLoad: 1 }, 3, 1, 'wideSweep', 'Maneuver'],
    [3, 'M1 + M2 + S', { quickLoad: 2, broadAperture: 1, wideSweep: 1 }, 5, 4, 'paintingBarrage', 'Doctrine'],
  ]) {
    assert.equal(gateSlots(cid, i), slots);
    const suffix = `${slots}: ${have}/${need} points`;
    assert.equal(t(branchState(cid, draft, i).line), `Opens after ${suffix}`);
    assert.equal(t(treeTake(cid, draft, id, 16).why), `${branch} opens after ${suffix}`);
    assert.equal(t(nodeState(cid, draft, id, 16).reason), `This skill's tree opens after ${suffix}.`);
  }
  assert.deepEqual(branchState(cid, { quickLoad: 1 }, 1), { open: true, line: null });
  assert.equal(t(treeReason(cid, { code: 'points', have: 1 })), 'No skill points left');
});

test('U10: barracks literals are translated or registered for X-I18N; free only describes a cost', () => {
  const read = path => readFileSync(new URL(`../src/${path}.js`, import.meta.url), 'utf8');
  const keys = new Set(Object.values(BARRACKS_COPY));
  const hub = read('ui/hub').split('function barracksSummary(')[1].split('export function keepInView(')[0];
  const sim = read('sim/progress').split('export function treeReason(')[1].split('const verdict')[0];
  for (const source of [hub, sim, read('ui/barracks-model'), read('ui/barracks')]) {
    for (const match of source.matchAll(/\b(?:t|message|upper)\(\s*(['"])(.*?)\1/g)) keys.add(match[2]);
  }
  for (const key of keys) {
    assert.ok(Object.hasOwn(zhCN, key) || Object.values(BARRACKS_COPY).includes(key), key);
    if (!['Free carry', BARRACKS_COPY.trainingRule, BARRACKS_COPY.previewRule].includes(key)) assert.doesNotMatch(key, /\bfree\b/i);
    assert.doesNotMatch(key, /earlier branches|(?<!\/)\b1 points\b/i);
  }
});

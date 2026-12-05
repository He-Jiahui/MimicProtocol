// Presentation of a valid class draft. Return message descriptors so reading a model in
// another language doesn't require changing the draft or recomputing its legality.
import { message } from '../i18n/index.js';
import { CLASSES } from '../sim/data.js';
import { CLASS_TREES, branchGate } from '../sim/skill-data.js';
import { TREE_NODES, branchSpent, treeLastLevel, treeTake } from '../sim/progress.js';
import { BARRACKS_COPY as C } from './pending-keys.js';

export const gateSlots = (cid, i) => CLASSES[cid].skills.slice(0, i).map(skill => skill.key).join(' + ');
export function branchState(cid, draft, i) {
  const need = branchGate(cid, i), have = branchSpent(draft).slice(0, i).reduce((sum, n) => sum + n, 0);
  return { open: have >= need, line: have >= need ? null : message(C.gate, { slots: gateSlots(cid, i), have, need }) };
}

export const skillPoints = count => message(C.skillPoints, { count });
export const trainingPoints = count => message(C.trainingPoints, { count });
export const skillReadout = (earned, spent) => !earned ? C.noneYet : earned === spent ? C.allSpent : skillPoints(earned - spent);
export const earnRule = cid => message(C.earnRule, { class: message(CLASSES[cid].name), level: treeLastLevel(cid) });
export function changedNodes(saved, draft) {
  return [...new Set([...Object.keys(saved), ...Object.keys(draft)])].filter(id => (saved[id] || 0) !== (draft[id] || 0));
}
export const kindLabel = { enh: C.upgrade, pair: C.pickOne, passive: 'Passive', tactic: C.fieldMod };

export function nodeState(cid, draft, id, points) {
  const n = TREE_NODES[id], rank = draft[id] || 0, ranks = n.ranks;
  const take = treeTake(cid, draft, id, points);
  const view = (state, glyph, line, reason, action) => ({ state, glyph, line, reason, action, canTake: take.ok });
  if (rank === ranks) return view('learned', '◆', C.learned, C.learnedReason, null);
  if (take.swapped) {
    const from = { node: message(TREE_NODES[take.swapped].name) };
    return view('swap', '⇄', message(C.swap, from), message(C.swapReason, from), 'SWAP');
  }
  if (take.ok && rank) return view('partial', '▶', message(C.nextRank, { rank, ranks }), message(C.rankReason, { rank, ranks }), 'NEXT RANK');
  if (take.ok) return view('canLearn', '▶', C.canLearn, C.canLearnReason, 'LEARN');
  const { issue } = take;
  if (issue.code === 'parent') {
    const parent = { node: message(TREE_NODES[issue.need].name) };
    return view('parent', '⊘', message(C.parent, parent), message(C.parentReason, parent), 'LEARN');
  }
  if (issue.code === 'gate') return view('gate', '⊘', 'Locked', message(C.gateReason, { slots: gateSlots(cid, issue.branch), have: issue.have, need: issue.need }), 'LEARN');
  if (issue.code !== 'points') return view('locked', '⊘', 'Locked', take.why, 'LEARN');
  const reason = message(C.noneLeftReason, { class: message(CLASSES[cid].name) });
  if (rank) return view('partial', '▮'.repeat(rank) + '▯'.repeat(ranks - rank), message(C.rank, { rank, ranks }), message(C.partialReason, { rank, ranks, reason }), 'NEXT RANK');
  return view('noPoints', '◇', C.noneLeft, reason, 'LEARN');
}

// A swap moves a point already spent. Only a new rank can direct the player to spend one.
export function branchBadge(cid, draft, i, points) {
  const branch = CLASS_TREES[cid][i], gate = branchState(cid, draft, i);
  const nodes = [branch.enh, ...(branch.tactics || []), ...(branch.pair || []), branch.passive].filter(Boolean);
  const states = nodes.map(n => nodeState(cid, draft, n.id, points));
  const learn = states.some(s => s.canTake && s.state !== 'swap');
  const complete = nodes.length > 0 && nodes.every((n, j) => states[j].state === 'learned' || draft[TREE_NODES[n.id].sibling]);
  const glyph = !gate.open ? '⊘' : learn ? '▶' : complete ? '◆' : '';
  const key = !gate.open ? C.badgeLocked : learn ? C.badgeLearn : complete ? C.badgeLearned : C.badgeSpent;
  const skill = CLASSES[cid].skills[i], spent = nodes.reduce((sum, n) => sum + (draft[n.id] || 0), 0);
  return { glyph, spent, gate, label: message(key, { key: skill.key, skill: message(skill.name), count: spent }) };
}

export function openingTab(memory, badges, trainingLeft) {
  const first = badges.findIndex(b => b.glyph === '▶');
  return memory ?? (first >= 0 ? first : trainingLeft ? 4 : 0);
}

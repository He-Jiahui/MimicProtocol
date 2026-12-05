// Barracks skill pages. Skill actions edit a per-class draft; training saves immediately.
import { t, upper } from '../i18n/index.js';
import { CLASSES, CLASS_IDS, CARRY_FREE_KG } from '../sim/data.js';
import { gearStats } from '../sim/loot.js';
import { trainingState, trainPoint, resetTraining, setTree } from '../sim/profile.js';
import { TREE_NODES, APTITUDES, PRIMARY, TRAIN_LEVELS, treeTake, treeRefund, treeBudget, treeSpent, trainingBase } from '../sim/progress.js';
import { CLASS_TREES, FIELD_PATTERNS } from '../sim/skill-data.js';
import { describeNode } from '../sim/skill-build.js';
import { BARRACKS_COPY as C } from './pending-keys.js';
import { branchBadge, openingTab, changedNodes, earnRule, kindLabel, nodeState, skillReadout, trainingPoints } from './barracks-model.js';
import { askOnce } from './confirm.js';
import { uiScale } from './ui-scale.js';
import { inspectSheet, isShortTouch } from './short-sheet.js';

export const APT = {
  handling: { name: 'Handling', desc: 'Recovery between aimed basic attacks, and time to search a container by hand.' },
  conditioning: { name: 'Conditioning', desc: 'Health on the class base, and the load carried before it slows you.' },
  systems: { name: 'Systems', desc: 'Time on station for summons, how long Venom lasts, and time to work a terminal.' },
};
const pctOf = (v) => `+${(v * 100).toFixed(1)}%`;
function aptitudeBody(p, cid, a) {
  const S = trainingState(p, cid), base = trainingBase(cid), g = gearStats(p.equipped), D = S.direct, none = t('none');
  // [aptitude, label, from training, from gear]
  const rows = {
    handling: [['Basic attack rate', pctOf(D.m1Rate), `${pctOf(g.aspd / 100)} ${t('attack speed')}`], ['Container search rate', pctOf(D.searchRate), none]],
    conditioning: [['Health', `+${D.hp.toFixed(1)} ${t('on the class base of {hp}', { hp: CLASSES[cid].hp })}`, `${pctOf(g.hp / 100)} ${t('max health')}`],
      ['Free carry', `+${D.freeKg.toFixed(2)} kg (${(CARRY_FREE_KG + D.freeKg).toFixed(2)} kg)`, none]],
    systems: [['Summon duration', pctOf(D.summonDur), none], ['Venom duration', pctOf(D.venomDur), (g.cgain || 0) ? `${pctOf((g.cgain || 0) / 100)} ${t('class resource gain')}` : none],
      ['Terminal hack rate', pctOf(D.terminalRate), none]],
  };
  return `<p>${t(APT[a].desc)}</p><p>${t('{base} starting + {assigned} assigned', { base: base[a], assigned: S.train[a] })}</p>
    <table><thead><tr><td></td><th>${t('Training')}</th><th>${t('Worn gear')}</th></tr></thead><tbody>${rows[a].map(([label, from, gear]) => `<tr><th>${t(label)}</th><td>${from}</td><td>${gear}</td></tr>`).join('')}</tbody></table>`;
}

const glyph = value => `<span aria-hidden="true">${value}</span>`;
const disabled = condition => condition ? ' disabled' : '';
const classLabel = (p, id) => t(C.classLevel, { class: t(CLASSES[id].name), level: treeBudget(p.classes[id], id).level });

function classPicker(p, cid, drafts, viewing) {
  return `<p>${viewing}</p>${CLASS_IDS.map(id => {
    const c = CLASSES[id], left = treeBudget(p.classes[id], id).earned - treeSpent(drafts[id] ?? p.classes[id].tree);
    return `<button class="btClassRow" data-act="bclass" data-id="${id}" aria-pressed="${id === cid}" style="--class-edge:${c.css}">${classLabel(p, id)}
      ${id === p.classId ? ` · ◆ ${t(C.deploying)}` : ''}${left ? ` · ▶ ${left}` : ''}</button>${id !== cid ? '' :
      classSummary(c)}`;
  }).join('')}`;
}

export function treeMode() {
  const scale = uiScale();
  return !isShortTouch() && globalThis.innerWidth / scale >= 900 && globalThis.innerHeight / scale >= 560 ? 'board' : 'pages';
}

// The root style owns UI scale; the root class owns short-touch mode. Scope global
// listeners to this mount, including when another station replaces the whole tree.
function watchTree(owner, mode, redraw, shortcut, lifetime) {
  const doc = owner.ownerDocument, win = doc.defaultView, screen = owner.parentElement;
  if (!win || !screen) return;
  const change = () => {
    if (!owner.isConnected) { observer.disconnect(); lifetime.abort(); return; }
    // Let the top sheet finish before replacing controls underneath it. A node
    // dialog belongs to this layout and can migrate straight into the dock.
    if (screen.inert || doc.querySelector('#orientationGate[open]') || owner.querySelector('dialog[open]:not([data-node-card])')) return;
    if (mode !== treeMode()) redraw();
  };
  const observer = new MutationObserver(change);
  observer.observe(screen, { childList: true, attributes: true, attributeFilter: ['inert'] });
  observer.observe(doc.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
  const options = { signal: lifetime.signal };
  win.addEventListener('resize', change, options);
  doc.addEventListener('close', change, { ...options, capture: true });
  doc.addEventListener('keydown', shortcut, options);
}

function classSummary(c) {
  return `<p>${t(c.role)} · ${t('{hp} health', { hp: c.hp })}<br>${c.skills.map(s => `${s.key} ${t(s.name)}`).join(' · ')}</p>`;
}

function skillPage(cid, draft, tab, points, gate, board, selected) {
  const skill = CLASSES[cid].skills[tab], branch = CLASS_TREES[cid][tab];
  const tile = ({ id }) => {
    const n = TREE_NODES[id];
    const state = nodeState(cid, draft, n.id, points), rank = draft[n.id] || 0;
    return `<button class="btTile" data-act="node" data-node="${n.id}" data-state="${state.state}" ${board ? `aria-pressed="${selected === n.id}"` : 'aria-haspopup="dialog"'}>
      <span><small>${t(kindLabel[n.kind])}</small> <b>${t(n.name)}</b>${n.ranks > 1 ? ` ${glyph('▮'.repeat(rank) + '▯'.repeat(n.ranks - rank))}` : ''}</span>
      <span>${glyph(state.glyph)} ${t(state.line)}</span></button>`;
  };
  const top = [branch.enh, ...(branch.tactics || [])].filter(Boolean);
  const heading = `${board ? skill.key + ' · ' : ''}${upper(skill.name)} · ${gate.open ? t(branch.name) : `⊘ ${t(gate.line)}`}`;
  return `<h2 title="${heading}">${heading}</h2>${top.length ? `<div class="btRow">${top.map(tile).join('')}</div>` : ''}
    ${branch.pair ? `<div class="btPair" role="group" aria-label="${t(C.pickOne)}">${tile(branch.pair[0])}<small>${t('or')}</small>${tile(branch.pair[1])}</div>` : ''}
    ${branch.passive ? `<div class="btRow">${tile(branch.passive)}</div>` : ''}
    ${top.length || branch.pair || branch.passive ? '' : `<p>${t(C.retired, { skill: t(skill.name) })}</p>`}`;
}

function trainingPage(cid, S) {
  const rule = S.free ? t(C.trainingRule) : t(C.trainingEarn, { levels: TRAIN_LEVELS.join(', '), level: TRAIN_LEVELS[0] });
  return `<h2 title="${rule}">${rule}</h2>${APTITUDES.map(a => `<div class="btApt">
    <button data-act="apt" data-id="${a}" aria-haspopup="dialog"><b>${t(APT[a].name)}</b> ${a === PRIMARY[cid] ? t('primary') : ''} · ${S.points[a]}</button>
    ${[-1, 1].map(i => `<button data-act="train" data-id="${a}" data-i="${i}" aria-label="${t(APT[a].name)} ${i < 0 ? '−' : '+'}"${disabled(i < 0 ? !S.train[a] : !S.left)}>${i < 0 ? '−' : '+'}</button>`).join('')}</div>`).join('')}`;
}

function nodeBody(p, cid, draft, id, points, S, note) {
  const n = TREE_NODES[id], skill = CLASSES[cid].skills[n.branch], state = nodeState(cid, draft, id, points);
  const inputs = { gear: gearStats(p.equipped), direct: S.direct };
  const description = id => t(describeNode(cid, draft, id, inputs));
  return `<p><b>${t(kindLabel[n.kind])}</b> · ${skill.key} ${t(skill.name)} · ${t(CLASS_TREES[cid][n.branch].name)}</p>
    ${n.kind === 'tactic' ? `<p>${t(C.fieldModReason, { skill: t(skill.name) })}</p>` : ''}<p>${description(id)}</p>
    ${n.sibling ? `<p>${t(C.givesUp, { node: t(TREE_NODES[n.sibling].name) })} ${description(n.sibling)}</p>` : ''}
    <p>${glyph(state.glyph)} ${t(state.reason)}${points ? '' : ` ${t(earnRule(cid))}`}</p>${note ? `<p role="status">${t(note)}</p>` : ''}
    <div class="acts">${state.action ? `<button class="primary" data-act="take" data-id="${id}"${disabled(!state.canTake)}>${t(state.action)}</button>` : ''}
    ${draft[id] ? `<button data-act="refund" data-id="${id}">${t('REFUND')}</button>` : ''}</div>`;
}

export function renderBarracks(game, surface, note = '', focus) {
  const { screen, replaceScreen, enterPlate, leave } = surface, p = game.profile;
  const fresh = game.hubView !== 'barracks';
  const active = screen.ownerDocument?.activeElement;
  const mode = treeMode(), board = mode === 'board';
  const previousAction = active?.closest('dialog[open], .btDock') ? active.dataset.act || 'close' : null;
  if (fresh) game.barracksCard = null;
  game.hubView = 'barracks'; game.hud.tips = {};
  const cid = game.barracksClass = CLASS_IDS.includes(game.barracksClass) ? game.barracksClass : p.classId;
  const c = CLASSES[cid], rec = p.classes[cid], { earned } = treeBudget(rec, cid), S = trainingState(p, cid);
  const drafts = game.treeDrafts ||= {}, draft = drafts[cid] ||= { ...rec.tree }, spent = treeSpent(draft);
  const badges = c.skills.map((_, i) => branchBadge(cid, draft, i, earned));
  const memory = game.barracksTab ||= {}, tab = memory[cid] = openingTab(memory[cid], badges, S.left);
  const training = tab === 4, skill = c.skills[tab], title = t(training ? C.trainingOptions : C.options);
  const viewing = t(C.viewing, { class: t(c.name), deployed: t(CLASSES[p.classId].name) });
  const changes = changedNodes(rec.tree, draft), diff = t(C.preview, { changes: changes.map(id =>
    `${(draft[id] || 0) > (rec.tree[id] || 0) ? '+' : '−'} ${t(TREE_NODES[id].name)}`).join(', ') });
  const selected = game.barracksCard;
  const tabId = board && !training ? 'Tree' : tab;
  const tabs = board ? [[training ? 0 : tab, 'Tree', C.section], [4, 4, 'TRAINING']].map(([i, id, label]) =>
    `<button role="tab" id="btTab${id}" data-act="tab" data-id="${i}" aria-selected="${id === tabId}" aria-controls="btPage">${t(label)}</button>`).join('') : [...c.skills, null].map((skill, i) => {
    const badge = badges[i], label = badge ? t(badge.label) : `${t('TRAINING')} · ${t(trainingPoints(S.left))}`;
    return `<button role="tab" id="btTab${i}" data-act="tab" data-id="${i}" aria-selected="${i === tab}" aria-controls="btPage" aria-label="${label}" title="${label}">
      ${skill ? `<span>${skill.key}</span><span class="btSkillName">${t(skill.name)}</span><span class="btBadge">${glyph(badge.glyph)} ${badge.spent}</span>` : `${t('TRAINING')} ${glyph(S.left ? '▶' : '')}`}</button>`;
  }).join('');
  const branch = i => skillPage(cid, draft, i, earned, badges[i].gate, board, selected);
  const dock = board && !training ? `<aside class="btDock" aria-labelledby="btDockTitle"><header><h2 id="btDockTitle">${t(selected ? TREE_NODES[selected].name : c.name)}</h2>
    ${selected ? `<button data-act="undock" aria-label="${t('Close')}">×</button>` : ''}</header>
    ${selected ? nodeBody(p, cid, draft, selected, earned, S, note) : classSummary(c)}</aside>` : '';
  replaceScreen(`<main class="hub barracks" data-tree-mode="${mode}" data-ui-mode="Operate" aria-label="${t('BARRACKS')}" style="--class-edge:${c.css}"><div class="btPages">
    <header class="btHead"><button data-act="back">${t('BACK')}</button>
      <button data-act="classes" aria-haspopup="dialog" aria-label="${viewing}" title="${viewing}">${cid === p.classId ? glyph('◆') : ''} <span class="btClassLabel">${classLabel(p, cid)}</span> ▾</button>
      ${changes.length && !training ? `<button class="primary" data-act="apply" aria-describedby="btDiff">${t(C.apply, { count: changes.length })}</button><span id="btDiff"${board ? '' : ' hidden'}>${diff}</span><button data-act="cancel">${t(C.discard)}</button>` :
      `<span class="btReadout">${t(training ? trainingPoints(S.left) : skillReadout(earned, spent))}</span>`}
      <button data-act="options" aria-haspopup="dialog" aria-label="${title}" title="${title}">⋯</button></header>
    <nav class="btTabs" role="tablist" aria-label="${t(C.section)}">${tabs}</nav>
    <section id="btPage" role="tabpanel" aria-labelledby="btTab${tabId}">${training ? trainingPage(cid, S) : board ?
      c.skills.map((_, i) => `<section class="btBranch" data-branch="${i}" tabindex="-1">${branch(i)}</section>`).join('') + dock : branch(tab)}</section>
    ${note && !game.barracksCard ? `<p role="status">${t(note)}</p>` : ''}</div></main>`);
  const owner = screen.firstElementChild, find = selector => screen.querySelector?.(selector);
  const focusFirst = (...selectors) => {
    for (const selector of selectors) { const el = selector && find(selector); if (el && !el.disabled) { el.focus({ preventScroll: true }); break; } }
  };
  // Down enters the selected panel in reading order, even when a short first row
  // leaves a nearer tile below a different column. Other directions stay geometric.
  find('[role="tab"][aria-selected="true"]')?.addEventListener('keydown', e => {
    const first = e.code === 'ArrowDown' && find('#btPage button:enabled');
    if (first) { e.preventDefault(); first.focus(); }
  });
  const nodeCard = (id, trigger, after) => {
    game.barracksCard = id;
    const card = inspectSheet(owner, trigger, t(TREE_NODES[id].name), nodeBody(p, cid, draft, id, earned, S, note));
    card.setAttribute('data-node-card', id);
    card.addEventListener('close', () => { if (owner.isConnected) game.barracksCard = null; }, { once: true });
    const action = card.querySelector(after ? `[data-act="${after}"]:enabled` : '.acts button:enabled');
    action?.focus({ preventScroll: true }); // inspectSheet already focused Close if the action is unavailable.
  };
  function options() {
    if (training) return `<p>${t('Converted once at deployment: a point is worth less the more an aptitude has, e x n / (1 + 0.1 x (n - 1)). Nothing found in a raid changes training.')}</p>
      <div class="acts"><button data-act="trainReset"${disabled(!S.assigned)}>${t('RESET TRAINING')}</button></div>`;
    const pattern = FIELD_PATTERNS[cid], cost = treeSpent(pattern.tree);
    return `${earned ? '' : `<p>${t(earnRule(cid))}</p>`}<p>${t('Points')} · ${earned} ${t('earned')} · ${spent} ${t('spent')} · ${earned - spent} ${t('unspent')}</p>
      ${changes.length ? `<p>${diff}</p>` : ''}<p><b>${t(C.fieldPattern)} · ${t(pattern.name)}</b> · ${t(C.cost, { count: cost })}<br>${t(pattern.desc)}</p>
      <p><b>${t(C.about, { key: skill.key, skill: t(skill.name) })}</b> · ${t(CLASS_TREES[cid][tab].name)}<br>${t(skill.desc)}</p><p>${t(C.previewRule)}</p>
      <div class="acts"><button data-act="pattern"${disabled(earned < cost)}>${t('PREVIEW PATTERN')}</button><button data-act="treeReset"${disabled(!spent)}>${t(C.reset, { count: spent })}</button></div>`;
  }
  const lifetime = new AbortController();
  const count = Object.entries(drafts).reduce((sum, [id, alloc]) => sum + changedNodes(p.classes[id].tree, alloc).length, 0);
  const finish = () => { game.treeDrafts = {}; game.barracksCard = null; leave(); };
  const back = find('[data-act="back"]');
  if (back && count) {
    askOnce(back, { label: () => t('BACK'), armed: () => t(C.leave, { count }), fire: finish, signal: lifetime.signal });
    back.addEventListener('click', () => { if (back.isConnected) back.focus({ preventScroll: true }); });
  }
  watchTree(owner, mode, () => renderBarracks(game, surface, note), e => {
    if (!/^Digit[1-5]$/.test(e.code) || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented ||
        game.state !== 'hub' || game.hubView !== 'barracks' || game.topSurface() !== owner || game.barracksCard || game.orientation?.visible) return;
    e.preventDefault(); e.stopPropagation();
    const i = Number(e.code.slice(-1)) - 1;
    memory[cid] = i;
    const column = board && i < 4 && `.btBranch[data-branch="${i}"]`;
    renderBarracks(game, surface, '', { selector: column && `${column} button`, fallback: column });
  }, lifetime);
  screen.onchange = screen.oncontextmenu = null;
  screen.onclick = e => {
    const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
    const { act, id, i, node } = el.dataset;
    let res = { ok: true }, next;
    switch (act) {
      case 'back': if (!count) finish(); return;
      case 'tab': game.barracksCard = null; memory[cid] = Number(id); break;
      case 'node':
        if (!board) { nodeCard(node, el); return; }
        memory[cid] = TREE_NODES[node].branch; game.barracksCard = node; next = '.btDock .acts button:enabled'; break;
      case 'undock': game.barracksCard = null; next = `[data-node="${selected}"]`; break;
      case 'classes': inspectSheet(owner, el, t(C.chooseClass), classPicker(p, cid, drafts, viewing)); return;
      case 'bclass': game.barracksCard = null; game.barracksClass = id; break;
      case 'options': inspectSheet(owner, el, title, options()); return;
      case 'apt': inspectSheet(owner, el, t(APT[id].name), aptitudeBody(p, cid, id)); return;
      case 'take': res = treeTake(cid, draft, id, earned); if (res.ok) { drafts[cid] = res.alloc; game.audio.play('item'); } break;
      case 'refund': res = treeRefund(cid, draft, id, earned); if (res.ok) drafts[cid] = res.alloc; break;
      case 'apply': res = setTree(p, cid, draft); if (res.ok) { game.save(); game.audio.play('level'); } break;
      case 'cancel': drafts[cid] = { ...rec.tree }; break;
      case 'pattern': if (earned >= treeSpent(FIELD_PATTERNS[cid].tree)) drafts[cid] = { ...FIELD_PATTERNS[cid].tree }; next = '[data-act="options"]'; break;
      case 'treeReset': drafts[cid] = {}; next = '[data-act="options"]'; break;
      case 'trainReset': res = resetTraining(p, cid); if (res.ok) game.save(); next = '[data-act="options"]'; break;
      case 'train': res = trainPoint(p, cid, id, Number(i)); if (res.ok) game.save(); next = `[data-act="train"][data-id="${id}"][data-i="${i}"]:enabled`; break;
      default: return;
    }
    renderBarracks(game, surface, res.ok ? '' : res.why, { selector: next, fallback: act === 'train' && `[data-act="apt"][data-id="${id}"]`, action: act });
  };
  if (fresh) enterPlate(owner);
  const trigger = game.barracksCard && find(`[data-node="${game.barracksCard}"]`);
  if (trigger && !board) nodeCard(game.barracksCard, trigger, focus?.action ?? previousAction);
  else if (trigger && board) focusFirst(focus?.selector, `.btDock [data-act="${focus?.action ?? previousAction}"]:enabled`, '[data-act="undock"]');
  else focusFirst(focus?.selector, focus?.fallback, '[role="tab"][aria-selected="true"]');
}

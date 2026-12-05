// Per-mode HUD (t377u): each mode composes its own HUD from one table (ui/hud-modes.js), with
// its own objective widget (ui/mode-panels.js), instruments, comms and pause sheet. These tests
// prove the right elements are shown, hidden and prioritised per mode, that mode switches (hub ->
// deploy -> raid, mainline -> free exploration, range entry and exit) apply the right layout, and
// that the G1-G7 behaviour the modes share is not regressed.
import test from 'node:test';
import { Hud } from '../src/ui/hud.js';
import { ADVANCED } from '../src/sim/accessory-data.js';
import { swapPieces } from '../src/sim/accessory-draft.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateDistrict, generateWorld } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { PracticeSession } from '../src/sim/practice.js';
import { makeTutorial } from '../src/sim/tutorial.js';
import { handoff } from '../src/sim/mainline.js';
import * as P from '../src/sim/profile.js';
import { HUD_MODES, MODE_IDS, GOVERNED, TEACH_KEYS, hudModeOf, applyHudMode, clearHudMode, relayHold, padMapFor } from '../src/ui/hud-modes.js';
import { lessonCardHTML, trainingCardHTML, rangeCardHTML, rangeTargetsHTML, rangeBarHTML, deployStripHTML, pauseBriefHTML, trackHTML } from '../src/ui/mode-panels.js';
import { PAD, PAD_PLAY } from '../src/ui/pad.js';
import { escapeAction } from '../src/ui/escape.js';
import { K, PENDING_KEYS } from '../src/ui/pending-keys.js';
import zhCN from '../src/i18n/zh-CN.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const html = read('../index.html'), css = read('../src/ui/style.css'), main = read('../src/main.js'), hudSrc = read('../src/ui/hud.js');
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const district = generateDistrict(1, 0), annex = generateWorld(1, { annex: true }), hall = generateWorld(20261125, { hub: true });
const shown = (mode) => new Set(HUD_MODES[mode].show);

// A stand-in document: every governed id is an element that records its attributes.
function fakeDoc() {
  const els = new Map(), make = (id) => ({ id, attrs: new Set(), toggleAttribute(name, on) { if (on) this.attrs.add(name); else this.attrs.delete(name); } });
  for (const id of GOVERNED) els.set(id, make(id));
  return { els, documentElement: { dataset: {} }, getElementById: (id) => els.get(id) || null };
}
const onIn = (doc) => GOVERNED.filter((id) => !doc.els.get(id).attrs.has('data-mode-off')).sort();

// ---------- which mode the world state asks for ----------
test('the world state picks the mode: hall, mainline lesson, first deployment, free exploration, range, Annex', () => {
  assert.equal(hudModeOf(new Raid({ world: hall, mode: 'hub' })), 'hub');
  assert.equal(hudModeOf(new Raid({ world: district, mainline: 'drop' })), 'mainline');
  assert.equal(hudModeOf(new Raid({ world: district, firstDeployment: true })), 'mainline', 'the first deployment is mainline beat 1');
  assert.equal(hudModeOf(new Raid({ world: district })), 'explore');
  assert.equal(hudModeOf(new PracticeSession().build(annex)), 'range');
  assert.equal(hudModeOf(new Raid({ world: annex, mode: 'tutorial', script: makeTutorial({ stage: 0 }) })), 'annex');
  assert.equal(hudModeOf(new Raid({ world: district, mode: 'idle' })), null, 'the title backdrop has no HUD');
  assert.equal(hudModeOf(null), null);
});

test('a mainline raid becomes free exploration on the frame its lesson hands the district back', () => {
  const r = new Raid({ world: district, mainline: 'siren' });
  assert.equal(hudModeOf(r), 'mainline');
  r.mainline.step = 'recognize';
  assert.equal(hudModeOf(r), 'mainline', 'spotting the second device is still the lesson');
  handoff(r);
  assert.equal(hudModeOf(r), 'explore', 'NORMAL TRAFFIC: the ordinary mix and its HUD return together');
});

// ---------- each mode composes its own HUD ----------
test('each mode has its own objective widget, instruments and priorities', () => {
  assert.deepEqual(MODE_IDS.sort(), ['annex', 'explore', 'hub', 'mainline', 'prologue', 'range']);
  const objective = Object.fromEntries(MODE_IDS.map((m) => [m, HUD_MODES[m].objective]));
  assert.deepEqual(objective, { hub: 'hub', mainline: 'lesson', explore: 'board', range: 'range', annex: 'steps', prologue: 'prologue' });
  // No two modes show the same set: none is the shared HUD with a flag taped on.
  for (const a of MODE_IDS) for (const b of MODE_IDS) if (a < b) assert.notDeepEqual([...shown(a)].sort(), [...shown(b)].sort(), `${a} vs ${b}`);
  for (const m of MODE_IDS) {
    const L = HUD_MODES[m];
    for (const id of [...L.show, ...L.emphasis]) assert.ok(GOVERNED.includes(id), `${m}: ${id} is governed`);
    for (const id of L.emphasis) assert.ok(L.show.includes(id), `${m}: emphasised ${id} is shown`);
    assert.ok(L.decision.length > 20, `${m} records the decision it serves`);
  }
  for (const id of GOVERNED) assert.ok(html.includes(`id="${id}"`), `index.html has #${id}`);
});

test('mainline: one lesson card and the route; the board, burst calls, zone multipliers and Credits are switched off', () => {
  const s = shown('mainline'), L = HUD_MODES.mainline;
  for (const id of ['lessonCard', 'routeChip', 'relay', 'mapWrap', 'clockRow', 'threat', 'actionBar', 'scanMarkHint']) assert.ok(s.has(id), id);
  for (const id of ['questPanel', 'commChip', 'zoneChip', 'nightBar', 'credits', 'rangeCard', 'rangeTargets', 'rangeBar', 'hubBar', 'deployStrip']) assert.ok(!s.has(id), id);
  assert.deepEqual(L.emphasis, ['lessonCard', 'routeChip', 'relay']);
  assert.equal(L.minimap, 'compact');
  assert.ok(L.relay.teach && L.toasts.quietPickups, 'lessons get reading time; pickups do not compete');
  assert.deepEqual([L.pause.brief, L.pause.radio, L.pause.quit], ['lesson', 'open', 'Abandon raid']);
  assert.ok(L.map && L.bag);
});

test('free exploration: the opportunity board and the full instrument column', () => {
  const s = shown('explore'), L = HUD_MODES.explore;
  for (const id of ['questPanel', 'routeChip', 'mapWrap', 'clockRow', 'nightBar', 'commChip', 'zoneChip', 'threat', 'credits', 'carry', 'load', 'xpRow', 'relay', 'stall']) assert.ok(s.has(id), id);
  for (const id of ['lessonCard', 'rangeCard', 'rangeTargets', 'rangeBar', 'hubBar', 'deployStrip']) assert.ok(!s.has(id), id);
  assert.deepEqual(L.emphasis, ['threat', 'zoneChip', 'carry']);
  assert.equal(L.minimap, 'full');
  assert.ok(!L.relay.teach && !L.toasts.quietPickups);
  assert.deepEqual([L.pause.brief, L.pause.radio, L.pause.quit], ['run', 'closed', 'Abandon raid']);
});

test('practice range: its own setup card, target panel and control bar; binding sheet; no clock, threat, map or radio', () => {
  const s = shown('range'), L = HUD_MODES.range;
  for (const id of ['rangeCard', 'rangeTargets', 'rangeBar', 'actionBar', 'itemRow']) assert.ok(s.has(id), id);
  for (const id of ['mapWrap', 'clockRow', 'nightBar', 'zoneChip', 'threat', 'commChip', 'routeChip', 'links', 'xpRow', 'credits', 'carry', 'load', 'relay', 'scanMarkHint', 'stall', 'questPanel', 'lessonCard']) assert.ok(!s.has(id), id);
  assert.ok(!L.map && L.bag, 'Tab opens the range binding sheet; M does not open a map');
  assert.deepEqual(L.actions, { KeyF: 'refreshRange' });
  assert.deepEqual([L.pause.brief, L.pause.radio, L.pause.range, L.pause.quit], ['range', 'none', true, 'Leave range']);
  assert.ok(!L.hint.includes('[M]') && L.hint.includes('[Tab] bindings'));
  const pad = padMapFor(L, PAD_PLAY);
  assert.equal(pad.get(PAD.BACK), 'KeyF', "the pad's Back repeats the setup here");
  assert.equal(padMapFor(HUD_MODES.explore, PAD_PLAY).get(PAD.BACK), 'KeyM', 'and opens the map everywhere else');
  assert.equal(pad.get(PAD.A), 'KeyE');
});

test('Annex training: the step card and the lesson radio, without the raid clock pressure', () => {
  const s = shown('annex'), L = HUD_MODES.annex;
  for (const id of ['lessonCard', 'mapWrap', 'clockRow', 'zoneChip', 'relay', 'actionBar']) assert.ok(s.has(id), id);
  for (const id of ['threat', 'nightBar', 'commChip', 'credits', 'questPanel', 'rangeCard']) assert.ok(!s.has(id), id);
  assert.ok(L.relay.teach);
  assert.deepEqual([L.pause.brief, L.pause.radio, L.pause.quit], ['steps', 'open', 'Leave training']);
});

test('hub: the hall plate and the deployment strip, nothing from a raid', () => {
  assert.deepEqual([...shown('hub')].sort(), ['camHint', 'deployStrip', 'hubBar', 'touchMenu']);
  const L = HUD_MODES.hub;
  assert.ok(!L.map && !L.bag && L.pause.quit === null && L.pause.radio === 'none');
  assert.match(L.hint, /\[E\] talk/);
});

// ---------- mode switches apply the right layout ----------
test('switching modes puts exactly that mode\'s elements on, and clears them when the HUD goes', () => {
  const doc = fakeDoc(), root = { dataset: {} };
  // hub -> deploy (mainline) -> handoff (explore) -> debrief back to the hub -> range -> exit -> Annex
  for (const mode of ['hub', 'mainline', 'explore', 'hub', 'range', 'hub', 'annex']) {
    const L = applyHudMode(doc, root, mode);
    assert.equal(L, HUD_MODES[mode]);
    assert.equal(root.dataset.mode, mode);
    assert.equal(doc.documentElement.dataset.hudMode, mode, 'the sheets outside #hud follow too');
    assert.deepEqual(onIn(doc), [...L.show].sort(), mode);
    for (const id of GOVERNED) assert.equal(doc.els.get(id).attrs.has('data-emph'), L.emphasis.includes(id), `${mode} ${id}`);
  }
  clearHudMode(doc, root);
  assert.equal(root.dataset.mode, undefined);
  assert.equal(doc.documentElement.dataset.hudMode, undefined);
  assert.equal(applyHudMode(doc, root, null), null, 'no mode: no composition');
});

test('the game wires the composition through the HUD, not through scattered mode checks', () => {
  assert.ok(!/classList\.toggle\('(rangeMode|hubMode)'/.test(main), 'begin() no longer tapes mode classes on');
  assert.ok(!/\.(rangeMode|hubMode)\b/.test(css), 'no CSS keyed to the old flags');
  assert.match(hudSrc, /applyMode\(hudModeOf\(raid\)\)/, 'setRaid composes the incoming mode before it shows');
  assert.match(hudSrc, /const mode = hudModeOf\(raid\);\s*if \(mode !== this\.mode\) this\.applyMode\(mode\);/, 'a change of mode mid-raid recomposes');
  assert.match(hudSrc, /L\?\.objective === 'lesson'/);
  assert.match(main, /toggleMap\(byEscape = false\) \{\s*if \(!this\.raid \|\| !this\.hud\.layout\?\.map\) return;/);
  assert.match(main, /toggleBag\(byEscape = false, stripRow = null\) \{\s*if \(!this\.raid \|\| !this\.hud\.layout\?\.bag\) return;/);
  assert.match(main, /padMapFor\(this\.hud\.layout, PAD_PLAY\)/);
  assert.match(main, /this\.modeActs\.push\(act\)/, 'a mode key runs after the frame, on the next raid');
  for (const mode of MODE_IDS) assert.match(css, new RegExp(`data-mode="${mode}"|data-hud-mode="${mode}"`), `style.css lays out ${mode}`);
  assert.match(css, /#hud \[data-mode-off\] \{ display: none !important; \}/);
});

// ---------- the objective widgets ----------
test('paused mainline lesson card: one event, its step, what to do and what it pays, with shape-coded progress', () => {
  const first = new Raid({ world: district, firstDeployment: true });
  let h = lessonCardHTML(first);
  assert.match(text(h), /MAINLINE 1\/5 .* First deployment .*Scan the contact .*Hack the terminal/);
  assert.match(h, /<li class="now"><b aria-hidden="true">▶<\/b>Scan the contact/);
  first.approach.step = 'terminal';
  h = lessonCardHTML(first);
  assert.match(h, /<li class="done"><b aria-hidden="true">✓<\/b>Scan the contact/);
  assert.match(h, /<li class="now"><b aria-hidden="true">▶<\/b>Hack the terminal/);

  const r = new Raid({ world: district, mainline: 'siren' });
  h = lessonCardHTML(r);
  assert.match(text(h), /^MAINLINE 3\/5 .*Swarm Siren/);
  assert.equal((h.match(/<i class="done">/g) || []).length, 2, 'two beats done before the siren');
  assert.equal((h.match(/<i class="now">▶<\/i>/g) || []).length, 1);
  assert.match(text(h), /You earn:/, 'the payoff in verifiable terms');
  assert.match(text(h), /Other events, field jobs and burst calls wait/);
  r.mainline.step = 'recognize';
  assert.match(lessonCardHTML(r), /<li class="now"><b aria-hidden="true">▶<\/b>Spot another/);
  handoff(r);
  assert.equal(lessonCardHTML(r), '', 'after the handoff the card yields to the board');
});

test('Annex step card: the step, its progress and the course track', () => {
  const r = new Raid({ world: annex, mode: 'tutorial', script: makeTutorial({ stage: 0 }) });
  const h = trainingCardHTML(r), o = r.script.objective();
  assert.match(text(h), new RegExp(`^TRAINING 1/${o.total}`));
  assert.equal((h.match(/<i class="now">/g) || []).length, 1);
  assert.equal((h.match(/<i(?: class="[a-z]+")?>/g) || []).length, o.total);
  assert.equal(trainingCardHTML(new Raid({ world: district })), '');
});

test('range card: class, three independent switches by word and glyph, group, refresh, temporary picks', () => {
  const s = new PracticeSession(), r = s.build(annex, { classId: 'blade', moving: true, counter: false, mortal: false, count: 5, level: 2, strength: 3, refresh: 'auto' });
  let h = rangeCardHTML(s);
  assert.match(text(h), /PRACTICE RANGE · BLADE/i);
  assert.match(h, /data-on="true"><span>Movement<\/span><b><i aria-hidden="true">↔<\/i>Moving/);
  assert.match(h, /data-on="false"><span>Response<\/span><b><i aria-hidden="true">○<\/i>Passive/);
  assert.match(h, /data-on="false"><span>Health<\/span><b><i aria-hidden="true">∞<\/i>Unkillable/);
  assert.match(text(h), /5 × Lv 2 · Strength 3/);
  assert.match(text(h), /Refresh on clear/);
  assert.match(text(h), /Setup changes start a fresh group/);
  assert.match(text(h), /TEMPORARY · chest picks none Kept through refresh and respawn\. Cleared when you leave\./);
  const chest = r.findInteract(); r.completeInteract(chest); r.pickChoice(0);
  h = rangeCardHTML(s);
  assert.ok(!/chest picks none/.test(text(h)), 'a chest pick is listed');
  assert.equal(rangeCardHTML(null), '');
});

test('range target panel: standing count, a plate per target with a cross when down, independent of the optional meter', () => {
  const s = new PracticeSession(), r = s.build(annex, { count: 3, mortal: true });
  r.killEnemy(s.targets[0]);
  assert.equal(s.targets.filter((e) => e.dead).length, 1);
  const h = rangeTargetsHTML(s);
  assert.match(text(h), /^TARGETS 2\/3 standing/);
  assert.equal((h.match(/class="down"[^>]*>✕/g) || []).length, s.targets.filter((e) => e.dead).length);
  assert.doesNotMatch(text(h), /Damage|DPS|over 5 s/);
  assert.match(rangeBarHTML(false), /data-range="again">↻ Refresh group<span class="keyDesktop"> · F<\/span>/);
  assert.match(rangeBarHTML(true), /data-range="setup">Change setup/);
});

test('hub deployment strip: what the lift sends next, the tier, and the lift state by glyph and word', () => {
  const p = P.newProfile();
  assert.match(text(deployStripHTML(p)), /NEXT DEPLOYMENT FREE EXPLORATION TIER I/);
  assert.match(deployStripHTML(p), /data-open="true"><b aria-hidden="true">▲<\/b>Lift open/);
  p.chapter = { mode: 'mainline', step: 1 };
  assert.match(text(deployStripHTML(p)), /MAINLINE 1\/9 · Read the ward/);
  assert.match(deployStripHTML(p), /data-open="true"/);
});

test('each pause sheet opens with its own brief and says what leaving costs', () => {
  const ml = new Raid({ world: district, mainline: 'drop' }), ex = new Raid({ world: district });
  const rg = new PracticeSession().build(annex), an = new Raid({ world: annex, mode: 'tutorial', script: makeTutorial({ stage: 0 }) });
  assert.match(text(pauseBriefHTML(HUD_MODES.mainline, ml)), /^MAINLINE 2\/5 ▶ Supply Drop ▶ Try it · Traffic returns Step out of the Shelter/);
  assert.match(text(pauseBriefHTML(HUD_MODES.explore, ex)), /^FREE EXPLORATION Carrying 0 value\. Extract to keep it\./);
  assert.match(text(pauseBriefHTML(HUD_MODES.range, rg)), /^Practice range Rifleman · 3 × Lv 1 · Stationary · Passive · Mortal/);
  assert.match(text(pauseBriefHTML(HUD_MODES.annex, an)), /^TRAINING 1\/\d+ · /);
  assert.equal(pauseBriefHTML(HUD_MODES.hub, ml), '');
  assert.deepEqual(HUD_MODES.mainline.pause.notes, [K.quitLesson, K.quitRaid]);
  assert.deepEqual(HUD_MODES.range.pause.notes, [K.rangeQuit]);
  assert.deepEqual(HUD_MODES.annex.pause.notes, [K.annexQuit]);
  // main.js composes the sheet from the layout.
  assert.match(main, /\$\('rangeControls'\)\.hidden = !P\?\.range;/);
  assert.match(main, /\$\('modeBrief'\)\.innerHTML = P \? pauseBriefHTML\(/);
  assert.match(main, /quitLabel\(\) \{ return this\.hud\?\.layout\?\.pause\.quit/);
  assert.match(hudSrc, /\$\('radioReader'\)\.open = this\.layout\?\.pause\.radio === 'open';/);
  assert.match(css, /#rangeControls\[hidden\] \{ display: none; \}/, 'range controls never show on another mode\'s sheet');
});

// ---------- comms and toasts per mode ----------
test('a teaching mode tags a lesson line and gives it longer to read; chatter and free exploration keep the pace', () => {
  const line = 'x'.repeat(100), lesson = { key: 'mainline' };
  assert.deepEqual(relayHold(HUD_MODES.mainline, lesson, line), { seconds: 7.5, teach: true });
  assert.deepEqual(relayHold(HUD_MODES.annex, { key: 'annex' }, 'short'), { seconds: 6, teach: true });
  assert.deepEqual(relayHold(HUD_MODES.explore, lesson, line), { seconds: 5.5, teach: false });
  assert.deepEqual(relayHold(HUD_MODES.mainline, { key: undefined }, line), { seconds: 5.5, teach: false }, 'chatter is never tagged');
  assert.deepEqual(relayHold(null, lesson, 'hi'), { seconds: 4, teach: false });
  for (const k of ['mainline', 'lesson', 'terminal', 'annex']) assert.ok(TEACH_KEYS.has(k));
  assert.match(html, /<b id="relayTag"><\/b>/, 'the tag is a word, not a tint');
  assert.match(hudSrc, /this\.toast\(e\.col, [^\n]*false, !!this\.layout\?\.toasts\.quietPickups\)/, 'pickups are drawn quiet in a teaching mode');
});

// ---------- hub / deploy: Back unwinds one decision on the lift (GAP m2) ----------
test('Escape on the Deployment Lift steps back one step, and leaves only from ROUTE', () => {
  const hub = (s) => escapeAction({ state: 'hub', settings: false, panel: 'elevator', view: 'station', ...s });
  for (const tab of ['loadout', 'missions', 'summary']) assert.equal(hub({ liftTab: tab }), 'liftBack', tab);
  assert.equal(hub({ liftTab: 'route' }), 'closeStation');
  assert.equal(hub({}), 'closeStation');
  assert.equal(hub({ liftTab: 'summary', settings: true }), 'closeSettings', 'settings still lie over the lift');
  assert.equal(escapeAction({ state: 'hub', panel: 'armory', view: 'station', liftTab: 'summary' }), 'closeStation', 'only the lift steps back');
  assert.match(main, /case 'liftBack': this\.liftStepBack\(\); break;/);
  assert.match(main, /this\.liftTab \|\|= 'route'/, 're-entering the lift keeps its step within a hub visit');
  assert.match(main, /this\.liftTab = null;/, 'a new hub visit starts at ROUTE');
});

test('past ROUTE the lift labels BACK with Esc and LEAVE without it; on ROUTE, LEAVE keeps Esc', async () => {
  const el = { innerHTML: '', classList: { add() {}, remove() {}, toggle() {} } };
  globalThis.document ??= { getElementById: () => el, querySelectorAll: () => [] };
  const { showStation } = await import('../src/ui/hub.js');
  const p = P.newProfile(); P.syncHubTutorial(p);
  const game = { profile: p, hud: { tips: {} }, liftTab: 'summary', audio: { play() {} }, save() {} };
  showStation(game, 'elevator');
  assert.match(el.innerHTML, /data-act="liftTab" data-id="missions">‹ BACK<span class="keyDesktop"> · Esc<\/span>/);
  assert.match(el.innerHTML, /data-act="leave">LEAVE<\/button>/);
  game.liftTab = 'route'; showStation(game, 'elevator');
  assert.match(el.innerHTML, /data-act="leave">LEAVE <span class="keyDesktop">· Esc<\/span>/);
});

// ---------- G1-G7 still hold in every mode ----------
test('G1-G7 are kept in every mode: ask-once way out, Resume first, translated quit labels, scale, colour', () => {
  for (const m of MODE_IDS) {
    const q = HUD_MODES[m].pause.quit;
    if (q) assert.ok(zhCN[q], `${m}: the way out is a translated label`);
  }
  const sheet = html.slice(html.indexOf('<div id="pause"'), html.indexOf('<div id="mapModal"'));
  const buttons = [...sheet.matchAll(/<button id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(buttons[0], 'resumeBtn', 'Resume is still first');
  assert.equal(buttons.at(-1), 'abandonBtn', 'the way out is still last');
  assert.ok(buttons.indexOf('rangeAgain') > 0 && buttons.indexOf('rangeConfig') > 0, 'range controls sit between Resume and the way out');
  assert.match(main, /askOnce\(\$\('abandonBtn'\)/, 'the way out still asks once more');
  assert.match(main, /if \(input\.take\('KeyP'\) && !raid\.over\) this\.setPaused\(!this\.paused\);/, 'P toggles pause (m4)');
  // Every new widget lives inside the zoomed #hud layer, and its viewport lengths follow the scale.
  const hudBlock = html.slice(html.indexOf('<div id="hud"'), html.indexOf('<div id="tooltip"'));
  for (const id of ['lessonCard', 'rangeCard', 'rangeBar', 'rangeTargets', 'deployStrip', 'boardMore', 'relayTag']) assert.ok(hudBlock.includes(`id="${id}"`), id);
  const block = css.slice(css.indexOf('/* ---------- Per-mode HUD composition'));
  for (const line of block.split('\n').filter((l) => /\dd?v[hw]/.test(l))) assert.ok(!/\d(d?vh|vw)(?! \/ var\(--ui-scale\))/.test(line), line);
  // Never colour alone: tracks, steps, switches, targets and the lift carry a glyph.
  assert.match(trackHTML(1, 3, 'x'), /<i class="done"><\/i><i class="now">▶<\/i><i><\/i>/);
  // P3: a nearby use owns the shared location before the alternative scan.
  assert.match(hudSrc, /this\.updateOperation\(raid, scene\)/);
  assert.match(css, /#hud\[data-mode\] :is\(#prompt, #scanMarkHint\)[^{]*\{[^}]*--operation-y[^}]*--operation-x/);
});

test('per-mode HUD labels have Chinese catalogue entries', () => {
  for (const key of ['lessonTag', 'board', 'rangeAgain', 'rangeSetup', 'rangeQuit', 'hintRange', 'hintMainline', 'quitRaid', 'quitLesson', 'nextDeployment', 'liftOpen', 'liftShut']) {
    assert.ok(PENDING_KEYS.includes(K[key]), key);
    assert.ok(zhCN[K[key]], key);
    assert.notEqual(zhCN[K[key]], K[key], key);
  }
});

test('the field Bag follows Tab eligibility, including choices before the next blocked frame', () => {
  const hud = Object.create(Hud.prototype);
  let blocked = false;
  hud.root = { classList: { contains: name => blocked && name === 'controlsBlocked' } };
  hud.raid = { choice: null, driving: null };
  for (const layout of Object.values(HUD_MODES)) {
    hud.layout = layout;
    assert.equal(hud.fieldBagAvailable, layout.bag, layout.id);
  }
  hud.layout = HUD_MODES.explore;
  hud.raid.driving = {};
  assert.equal(hud.fieldBagAvailable, true, 'driving keeps the same field action as Tab');
  hud.raid.choice = {};
  assert.equal(hud.fieldBagAvailable, false);
  hud.raid.choice = null; blocked = true;
  assert.equal(hud.fieldBagAvailable, false);
});

test('an actual rig grant, recipe threshold and expired rebind route the next bag visit to Rig once', t => {
  const raid = new Raid({ world: district }), hud = Object.create(Hud.prototype);
  const visits = [];
  Object.assign(hud, { raid, bag: { open: opts => visits.push(opts.rigBadge) } });
  const original = globalThis.document;
  globalThis.document = { getElementById: () => ({ classList: { contains: () => false, toggle() {} } }) };
  t.after(() => { globalThis.document = original; });
  hud.rememberRig();
  const visit = expected => { hud.toggleInv(); assert.equal(visits.at(-1), expected); hud.toggleInv(); };
  visit(false);
  const recipe = Object.values(ADVANCED)[0];
  raid.giveItem(recipe.sensor, true, 3, 0); visit(true);
  raid.giveItem(recipe.effector, true, 4, 0); visit(true);
  raid.giveItem(recipe.sensor, true, 1); assert.ok(raid.player.ready.includes(recipe.id)); visit(true);
  raid.player.pairs[0].percent = 99; visit(false);
  hud.toggleInv(); assert.ok(swapPieces(raid, 's', 0, 1)); hud.toggleInv();
  raid.time = raid.player.pairs[1].lockUntil - .01; visit(false);
  raid.time += .02; visit(true); visit(false);
});

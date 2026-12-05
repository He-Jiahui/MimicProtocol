// HUD gap items G1-G7 (t373u, HUD-SKILLS-GAP.md): the shell asks once more before a way out,
// the drone lift works from the keyboard, the level-up cards ignore the medkit key, warnings are
// not pushed off by pickups, door and lift states carry shapes, the HUD has one size control,
// and every surface in scope focuses a control on open and is reachable with a pad.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as P from '../src/sim/profile.js';
import { confirmPress, disarmConfirm, askOnce, CONFIRM_GAP_MS } from '../src/ui/confirm.js';
import { Hud } from '../src/ui/hud.js';
import { Input } from '../src/ui/input.js';
import { bindChoiceActivation, choiceKey } from '../src/ui/choice-input.js';
import { laneAdd, laneAge, urgentToast, TOAST_CAP, TOAST_SECONDS, URGENT_SECONDS } from '../src/ui/toast-lane.js';
import { clampUiScale, applyUiScale, UI_SCALE_MIN, UI_SCALE_MAX } from '../src/ui/ui-scale.js';
import { PAD, PAD_PLAY, PAD_STALL, padFrame, padDirection, focusStep, containModalTab, PAD_REPEAT_DELAY, PAD_REPEAT_RATE } from '../src/ui/pad.js';
import { BARRACKS_COPY, PENDING_KEYS, SHORT_COPY_KEYS } from '../src/ui/pending-keys.js';
import { t, setLanguage } from '../src/i18n/index.js';
import zhCN from '../src/i18n/zh-CN.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const html = read('../index.html'), css = read('../src/ui/style.css'), main = read('../src/main.js'), hudSrc = read('../src/ui/hud.js'), hubSrc = read('../src/ui/hub.js');

// A stub DOM, as in the hub and lift tests: one element stands for every id.
const el = { innerHTML: '', classList: { add() {}, remove() {}, toggle() {} } };
globalThis.document ??= { getElementById: () => el, querySelectorAll: () => [] };
const { showLift, liftRoomLeft } = await import('../src/ui/hub.js');
const { liftGaps, STEP_STATE, elevatorBody } = await import('../src/ui/elevator.js');
const { DOOR_MARKS, drawDoorMark, doorLegendHTML } = await import('../src/ui/minimap.js');
const { DRONES } = await import('../src/sim/data.js');
const click = (act, extra = {}) => { const target = { dataset: { act, ...extra }, disabled: false, closest: () => target }; el.onclick({ target }); };

// ---------- G1: the way out asks once more; Resume is first and focused ----------
test('G1: a way out arms on the first press and commits only on a second, separate press', () => {
  const s = { armedAt: null };
  assert.equal(confirmPress(s, 1000), 'arm');
  assert.equal(confirmPress(s, 1000 + CONFIRM_GAP_MS - 1), 'wait', 'a double click is one press');
  assert.equal(confirmPress(s, 1000 + CONFIRM_GAP_MS), 'fire');
  assert.equal(s.armedAt, null, 'firing resets it');
  confirmPress(s, 5000);
  assert.equal(disarmConfirm(s), true);
  assert.equal(confirmPress(s, 9000), 'arm', 'after disarming, the next press only arms again');
});

test('G1: the Abandon button relabels itself, focus leaving disarms it, and only the second press quits', () => {
  const listeners = {}, doc = { addEventListener: (type, fn) => { listeners['doc:' + type] = fn; } };
  const cls = new Set(), button = {
    textContent: '', ownerDocument: doc, contains: (x) => x === button,
    classList: { toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) },
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  let now = 0, quits = 0;
  const ask = askOnce(button, { label: () => 'Abandon raid', armed: () => 'Press again to confirm: Abandon raid', fire: () => quits++, now: () => now });
  ask.paint();
  assert.equal(button.textContent, 'Abandon raid');
  listeners.click();
  assert.equal(quits, 0, 'one press never ends the raid');
  assert.match(button.textContent, /Press again to confirm/);
  assert.ok(cls.has('armed'), 'the armed state is drawn, not only worded');
  listeners.blur();
  assert.equal(button.textContent, 'Abandon raid', 'moving focus away disarms it');
  listeners.click(); now += CONFIRM_GAP_MS / 2; listeners.click();
  assert.equal(quits, 0, 'a double tap is not two presses');
  listeners['doc:pointerdown']({ target: {} });
  assert.equal(button.textContent, 'Abandon raid', 'a tap elsewhere disarms it (no focus on tap in Safari)');
  listeners.click(); now += CONFIRM_GAP_MS; listeners.click();
  assert.equal(quits, 1);
});

test('G1: the pause sheet puts Resume first, the way out last, and focuses Resume when it opens', () => {
  const sheet = html.slice(html.indexOf('<div id="pause"'), html.indexOf('<div id="mapModal"'));
  const buttons = [...sheet.matchAll(/<button id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(buttons[0], 'resumeBtn', 'Resume is the first control on the sheet');
  assert.equal(buttons.at(-1), 'abandonBtn', 'Abandon / Leave training / Leave range is the last');
  assert.ok(sheet.indexOf('resumeBtn') < sheet.indexOf('id="volume"') && sheet.indexOf('abandonBtn') > sheet.indexOf('id="combatOpts"'));
  assert.match(main, /\$\('resumeBtn'\)\.focus\(\{preventScroll:true\}\)/, 'pausing focuses Resume');
  assert.match(main, /askOnce\(\$\('abandonBtn'\)/, 'the way out is wired through askOnce');
  assert.ok(!/\$\('abandonBtn'\)\.onclick/.test(main), 'no direct one-click handler remains');
  // The second ask is worded through a translated key for every mode.
  for (const key of ['Press again to confirm: {action}', 'Abandon raid', 'Leave training', 'Leave range']) assert.ok(zhCN[key], key);
});

// ---------- G3: drone recovery from the keyboard ----------
function lifting(uids) {
  const p = P.newProfile();
  p.pendingLift = { drone: 'courier', cargo: uids.map((uid) => ({ uid, kind: 'loot', name: 'Power Cell', value: 45 })) };
  p.lastDebrief = { mode: 'tutorial', outcome: 'dead' };
  const game = { profile: p, hud: { tips: {} }, audio: { play() {} }, saved: 0, save() { this.saved++; } };
  return { p, game };
}
test('G3: the cargo cards are focusable buttons, so Enter, Space, a click and the pad reach the same lift', () => {
  const { p, game } = lifting(['a', 'b']);
  showLift(game);
  const cards = [...el.innerHTML.matchAll(/<(\w+)[^>]*data-act="lift"[^>]*>/g)];
  assert.equal(cards.length, 2);
  for (const [tag, name] of cards) { assert.equal(name, 'button', 'a card is a button'); assert.match(tag, /aria-pressed="false"/); }
  click('lift', { uid: 'a' });
  assert.deepEqual(game.liftSel, ['a']);
  assert.match(el.innerHTML, /data-uid="a" aria-pressed="true"/);
  assert.match(hubSrc, /focusFirst\('\[data-act="lift"\]', '\[data-act="confirm"\]'\)/, 'the lift opens with a card focused');
  assert.ok(p.pendingLift, 'nothing is decided by selecting');
});

test('G3: CONFIRM never launches with room left in the bay unasked; a second press commits', () => {
  const { p, game } = lifting(['a', 'b', 'c']);
  showLift(game);
  assert.deepEqual(liftRoomLeft(DRONES.courier, p.pendingLift.cargo, []).map((i) => i.uid), ['a', 'b', 'c']);
  click('confirm');
  assert.ok(p.pendingLift, 'LIFT 0 with room left only arms');
  assert.match(el.innerHTML, /Press again to confirm/);
  assert.match(el.innerHTML, /would still fit the bay/);
  click('confirm');
  assert.ok(p.pendingLift, 'a second press inside the double-press gap does not count');
  game.liftAsk.armedAt -= CONFIRM_GAP_MS;
  click('confirm');
  assert.equal(p.pendingLift, null, 'the second, separate press launches');
  assert.match(el.innerHTML, /RETURN TO HUB/);
});

test('G3: a lift that fills the bay, or one where nothing else fits, confirms at once', () => {
  const { p, game } = lifting(['a', 'b', 'c', 'd']);
  showLift(game);
  for (const uid of ['a', 'b', 'c', 'd']) click('lift', { uid });
  const full = liftRoomLeft(DRONES.courier, p.pendingLift.cargo, game.liftSel);
  if (full.length === 0) {
    click('confirm');
    assert.equal(p.pendingLift, null, 'nothing is left behind silently, so no second ask');
  }
  // Selecting a piece disarms a pending ask.
  const other = lifting(['x', 'y']);
  showLift(other.game); click('confirm');
  assert.notEqual(other.game.liftAsk.armedAt, null);
  click('lift', { uid: 'x' });
  assert.equal(other.game.liftAsk.armedAt, null);
});

// ---------- G2: the cards ignore the medkit key ----------
test('G2: a number key only moves to a card; nothing in the card keys takes one', () => {
  for (const code of ['Digit1', 'Digit2', 'Digit3', 'Numpad1']) assert.equal(typeof choiceKey(code, -1, 3), 'number');
  assert.equal(choiceKey('Digit1', -1, 3), 0);
  assert.equal(choiceKey('Digit4', -1, 3), null);
  assert.equal(choiceKey('ArrowRight', 2, 3), 0);
  assert.equal(choiceKey('ArrowLeft', 0, 3), 2);
  assert.equal(choiceKey('Enter', 0, 3), null, 'Enter is left to the focused button itself');
  // The raid loop focuses on a digit; it no longer picks.
  const loop = main.slice(main.indexOf('const choosing = !!raid.choice;'), main.indexOf('if (!this.paused && !raid.over)'));
  assert.match(loop, /this\.hud\.focusChoice\(k\)/);
  assert.ok(!/pickChoice/.test(loop), 'Digit1 (also the medkit) can never take card 1');
  // Cards are focusable buttons, the first is focused on open, and taking requires an activation.
  assert.match(hudSrc, /<button type="button" class="card"/);
  assert.match(hudSrc, /this\.focusChoice\(0\);/);
  assert.match(hudSrc, /bindChoiceActivation\(el,/);
  assert.ok(!/data-i18n="Click a card or press 1, 2, 3"/.test(html), 'the old "press 1, 2, 3" hint is gone');
});

test('G2: a fresh card activation works at open; a carried press cannot take the next offer', () => {
  let picks = 0;
  const card = { isConnected: true };
  bindChoiceActivation(card, () => picks++);
  const click = () => card.onclick({ detail: 1, pointerId: 2 });
  click(); // The pointer started on the playfield.
  assert.equal(picks, 0);
  card.onpointerdown({ button: 0, pointerId: 2 });
  click(); click();
  assert.equal(picks, 1, 'a fresh press confirms immediately and only once');
  card.onpointerdown({ button: 0, pointerId: 2 });
  card.onpointercancel(); click();
  assert.equal(picks, 1, 'an abandoned touch cannot confirm');
  const key = (code, repeat = false) => ({ code, repeat, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } });
  for (const code of ['Enter', 'Space']) {
    const held = key(code, true); card.onkeydown(held); assert.ok(held.defaultPrevented);
  }
  const carriedRelease = key('Space'); card.onkeyup(carriedRelease); assert.ok(carriedRelease.defaultPrevented);
  card.onkeydown(key('Space'));
  const freshRelease = key('Space'); card.onkeyup(freshRelease); assert.equal(freshRelease.defaultPrevented, false);
  card.onclick({ detail: 0 }); // The native keyboard default action, AT activation or pad .click().
  assert.equal(picks, 2);
  card.isConnected = false;
  card.onclick({ detail: 0 });
  assert.equal(picks, 2, 'redrawing the same offer invalidates the detached control');
});

test('Tab wraps between live reward controls without entering a closed discard or the covered HUD', context => {
  const oldDoc = globalThis.document, doc = {}; globalThis.document = doc;
  context.after(() => { globalThis.document = oldDoc; });
  const make = (visible = true) => ({ checkVisibility: () => visible, getClientRects: () => [{}],
    closest: () => null, focus() { doc.activeElement = this; } });
  const first = make(), last = make(), hidden = make(false), disabled = Object.assign(make(), { disabled: true });
  const host = { querySelectorAll: () => [first, last, hidden, disabled] };
  function tab(reverse) {
    const event = { code: 'Tab', currentTarget: host, shiftKey: reverse, preventDefault() { this.defaultPrevented = true; } };
    containModalTab(event, host);
    return !!event.defaultPrevented;
  }
  doc.activeElement = {}; assert.equal(tab(false), true); assert.equal(doc.activeElement, first, 'recover from a blank click');
  first.focus(); assert.equal(tab(true), true); assert.equal(doc.activeElement, last);
  assert.equal(tab(false), true); assert.equal(doc.activeElement, first);
  assert.equal(tab(false), false, 'the browser owns the ordinary step between the controls');
});

test('a queued chest keeps the pointer free; intentional unlock does not pause a same-frame claim', context => {
  const oldDoc = globalThis.document, canvas = {}, classes = new Set(['hidden']);
  const host = { classList: { contains: name => classes.has(name),
    toggle(name, on) { if (on) classes.add(name); else classes.delete(name); } } };
  let renders = 0;
  const box = { children: [], querySelectorAll: () => [], set innerHTML(html) {
    renders++;
    this.children = [{ html, focus() {} }];
  } }, blank = { querySelectorAll: () => [] };
  let exitRequests = 0, pauses = 0;
  const doc = { pointerLockElement: canvas, exitPointerLock() { exitRequests++; },
    getElementById: id => ({ choice: host, choiceCards: box }[id] || blank) };
  globalThis.document = doc;
  context.after(() => { globalThis.document = oldDoc; });
  const input = Object.assign(Object.create(Input.prototype), { canvas, locked: true, lockWanted: true, onLockLost: () => pauses++ });
  const offer = () => ({ ids: ['keep'], cards: { keep: { name: 'Keep everything' } }, title: 'Practice chest · session only' });
  let next = offer();
  const raid = { choice: offer(), pickChoice() { this.choice = next; next = null; } };
  const edges = [], hud = Object.assign(Object.create(Hud.prototype), { raid, onChoicePointer(open) {
    edges.push(open);
    if (open) input.releaseLock(); else input.lockWanted = true;
  } });
  hud.openChoice();
  assert.equal(exitRequests, 1); assert.equal(input.lockWanted, false);
  hud.pickCard(0);
  assert.ok(!classes.has('hidden') && renders === 2, 'the second decision owns visible controls in the same call');
  const button = box.children[0];
  hud.openChoice(); // Consume the queued event for the offer already rendered synchronously.
  assert.equal(box.children[0], button, 'the later event must not replace buttons under a fresh press');
  assert.deepEqual(edges, [true], 'the first claim never re-arms the canvas between chained offers');
  hud.pickCard(0);
  assert.deepEqual(edges, [true, false]); assert.equal(input.lockWanted, true);
  doc.pointerLockElement = null; input.syncPointerLock();
  assert.equal(pauses, 0, 'the release requested by the first offer is not an Escape');
  doc.pointerLockElement = canvas; input.syncPointerLock();
  doc.pointerLockElement = null; input.syncPointerLock();
  assert.equal(pauses, 1, 'subsequent unrequested loss still pauses shoulder play');
  input.releaseLock(); doc.pointerLockElement = canvas; input.syncPointerLock();
  assert.equal(exitRequests, 2, 'a stale canvas lock arriving after the offer opens is released');
});

// ---------- G4: urgent toasts take precedence ----------
test('G4: pickups never push a wave warning off the lane, and warnings come first', () => {
  const lane = [];
  const wave = { id: 'wave', urgent: true };
  laneAdd(lane, wave);
  for (let i = 0; i < 12; i++) {
    const gone = laneAdd(lane, { id: 'loot' + i });
    assert.ok(!gone.includes(wave), 'a pickup does not evict the warning');
  }
  assert.equal(lane[0], wave, 'the warning stays at the top, where a phone shows one or two');
  assert.equal(lane.length, TOAST_CAP);
  assert.equal(wave.ttl, URGENT_SECONDS);
  assert.ok(URGENT_SECONDS > TOAST_SECONDS);
});

test('G4: a hidden warning does not age; ordinary toasts keep their 4.2 s life', () => {
  const lane = [], wave = { urgent: true }, loot = {};
  laneAdd(lane, wave); laneAdd(lane, loot);
  const hidden = () => false;
  for (let s = 0; s < 30; s++) laneAge(lane, 1, hidden);
  assert.deepEqual(lane, [wave], 'the pickup expired; the warning waited behind the banner');
  let gone = [];
  for (let s = 0; s < URGENT_SECONDS; s++) gone = gone.concat(laneAge(lane, 1));
  assert.deepEqual(gone, [wave], 'once shown, it expires on its own clock');
  assert.ok(urgentToast({ t: 'wave' }) && urgentToast({ t: 'toast', icon: 'warning' }) && !urgentToast({ t: 'loot' }) && !urgentToast({ t: 'toast', icon: 'complete' }));
  assert.match(hudSrc, /case 'toast': this\.toast\([^\n]*urgentToast\(e\)\)/, 'sim toasts are classed');
  assert.match(hudSrc, /case 'wave': this\.toast\([^\n]*urgentToast\(e\)\)/, 'wave warnings are urgent');
  assert.ok(!/setTimeout\(\(\) => el\.remove\(\), 4200\)/.test(hudSrc), 'no wall-clock expiry behind the pause sheet');
  assert.match(css, /\.toast\.urgent \{[^}]*border-left/, 'a warning is marked by shape, not only colour');
  // P1, met while fixing G4: the lane hangs under the right column instead of a fixed 352 px.
  assert.match(hudSrc, /this\.set\('toasts', 'top', [^\n]*col\.bottom - hud\.top/);
});

// ---------- G6: door and lift states are not colour-only ----------
test('G6: every door state has its own shape on both maps and its own legend entry', () => {
  const states = Object.keys(DOOR_MARKS);
  assert.deepEqual(states.sort(), ['closed', 'dead', 'jammed', 'keyed', 'locked', 'open']);
  const marks = Object.values(DOOR_MARKS).map((d) => d.mark);
  assert.equal(new Set(marks).size, marks.length, 'no two states share a shape');
  // The canvas mark differs by state in what is drawn, not only in colour.
  const trace = (state) => {
    const ops = [];
    const ctx = new Proxy({}, { get: (_, k) => (/^(moveTo|lineTo|arc|fillRect|setLineDash|stroke)$/.test(k) ? (...a) => ops.push(k + (k === 'setLineDash' ? a[0].length : '')) : () => {}), set: () => true });
    drawDoorMark(ctx, 50, 50, 1, 0, 6, state);
    return ops.join(',');
  };
  const drawn = states.map(trace);
  assert.equal(new Set(drawn).size, states.length, 'each state draws a different set of strokes');
  const legend = doorLegendHTML();
  assert.equal((legend.match(/data-door="/g) || []).length, 6);
  assert.ok(legend.includes(t('Locked door')));
  const hud = read('../src/ui/hud.js');
  assert.ok(!hud.includes("t('Door you have seen')"), 'the single legend entry is replaced');
  assert.match(hud, /doorLegendHTML\(\)/);
});

test('G6: each Deployment Lift step shows a glyph and says its state; a gear advisory does not block deployment', () => {
  assert.deepEqual(Object.values(STEP_STATE).map((s) => s.glyph), ['✓', '!']);
  const p = P.newProfile(); P.syncHubTutorial(p);
  const game = { profile: p, hud: { tips: {} }, liftTab: 'summary' };
  const body = elevatorBody(game);
  const steps = [...body.matchAll(/class="liftStep st-(\w+)[^"]*"[^>]*data-state="(\w+)"[^>]*>(.*?)<\/button>/g)];
  assert.equal(steps.length, 4);
  for (const [, cls, state, inner] of steps) {
    assert.equal(cls, state);
    assert.ok(inner.includes(`<i class="dot" aria-hidden="true">${STEP_STATE[state].glyph}</i>`), 'the dot carries a glyph');
    assert.ok(inner.includes('class="vh"'), 'and the state in words');
  }
  assert.ok(!liftGaps(p).some(g => g.level === 'block'), 'a fresh operator can deploy');
  P.removeWaist(p, p.equipped.waist.uid);
  assert.match(elevatorBody(game), /st-gap[^>]*data-state="gap"[^>]*>.*?<i class="dot" aria-hidden="true">!<\/i>/);
  assert.match(elevatorBody(game), /data-act="deploy">DEPLOY</);
  assert.match(css, /\.manTile\.advisory::after \{ content: "!"/, 'an advisory plate has its own mark beside the blocker ✕');
});

// ---------- G5: one size for the HUD and its text ----------
test('G5: a HUD and text size from 75 to 150 percent, applied as one scale', () => {
  assert.equal(UI_SCALE_MIN, 0.75); assert.equal(UI_SCALE_MAX, 1.5);
  assert.equal(clampUiScale(2), 1.5); assert.equal(clampUiScale(0.1), 0.75); assert.equal(clampUiScale('x'), 1); assert.equal(clampUiScale(1.27), 1.25);
  const props = {};
  assert.equal(applyUiScale({ style: { setProperty: (k, v) => { props[k] = v; } } }, 1.3), 1.3);
  assert.equal(props['--ui-scale'], '1.3');
  assert.match(css, /#hud, \.modal, #screen, #tooltip \{ zoom: var\(--ui-scale\); \}/);
  assert.match(main, /data-k="uiScale" min="75" max="150"/, 'settings offer the size');
  assert.match(main, /uiScale: 1,/, 'saved with the other settings, default 100%');
  // Viewport lengths inside a scaled layer are divided by the scale, so sheets still fit.
  for (const rule of ['.modalBox {', '#bigMap {', '.liftList {', '.mapSidebar {', '#stall {']) {
    const line = css.split('\n').find((l) => l.includes(rule) && /v[hw]/.test(l));
    assert.ok(line && !/\d(d?vh|vw)(?! \/ var\(--ui-scale\))/.test(line), rule);
  }
});

test('G5: decision text named in the gap is at least 12 px at 100 percent', () => {
  const size = (selector) => {
    const rules = css.split('\n').filter((l) => l.trimStart().startsWith(selector + ' {'));
    assert.ok(rules.length, selector);
    return rules.map((l) => Number((/font(?:-size)?:[^;]*?(\d+(?:\.\d+)?)px/.exec(l) || [])[1]));
  };
  for (const selector of ['.skill .k', '.orbCap', '#threatLabel', '#zoneChip', '.yardMeter', '.yardMeter small', '.piece[style*="--pw:1;"] span', '#medQuality', '#statusRow .chip', '#orders small']) {
    for (const px of size(selector)) assert.ok(px >= 12, `${selector}: ${px}px`);
  }
});

// ---------- G7: focus on open and pad reach ----------
test('G7: every surface in scope focuses one control when it opens', () => {
  // Already focusing before this work (kept): full map Close, station stock panels, station pager.
  assert.match(hudSrc, /\$\('closeMap'\)\.focus/);
  assert.match(hubSrc, /focus\('\[data-act="page"\]:enabled, \[data-filter\], \[data-act="leave"\]'\)/);
  // Now: pause, settings, the cards, the bag (R#10), the debrief, the drone lift, Relay, Barracks, Threat Console and the title.
  assert.match(main, /openSettings\(\) \{[\s\S]*?\$\('resumeBtn'\)\.focus/);
  assert.match(hudSrc, /this\.focusChoice\(0\)/);
  assert.match(read('../src/ui/bag.js'), /this\.render\(true\); this\.restoreFocus\(\)/);
  assert.match(hubSrc, /focusFirst\('\[data-act="hub"\]'\)/, 'debrief');
  assert.match(hubSrc, /else if \(fresh\) focus\(`\$\{FIRST_CONTROL\}, \[data-act="leave"\]`\)/, 'Relay, Barracks, Threat Console');
  assert.match(read('../src/ui/barracks.js'), /focusFirst\([^;]*'\[role="tab"\]\[aria-selected="true"\]'\)/, 'Barracks skill page');
  assert.match(hubSrc, /focusFirst\('\[data-act="deploy"\]', '\[data-act="hub"\]'\)/, 'title');
  assert.match(hubSrc, /<button type="button" class="cls/, 'the Barracks class rows are buttons');
  // Focus returns when a screen above closes.
  assert.match(main, /closeSettings\(\) \{[\s\S]*?back\.focus/);
  assert.match(main, /else if \(this\.raid\.choice\) this\.hud\.focusChoice\(0\)/);
  // A held key cannot activate a control that took focus under it.
  assert.match(main, /e\.repeat && \(e\.key === 'Enter' \|\| e\.key === ' '\)/);
});

test('G7: a standard pad moves, pauses, opens the map and the bag, and walks every sheet', () => {
  const pad = (pressed = [], axes = [0, 0, 0, 0]) => ({ axes, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })) });
  const st = { prev: [], dir: null, t: 0 };
  let f = padFrame(st, pad([PAD.A]), 0.016);
  assert.ok(f.edges.has(PAD.A) && f.held.has(PAD.A));
  f = padFrame(st, pad([PAD.A]), 0.016);
  assert.ok(!f.edges.has(PAD.A) && f.held.has(PAD.A), 'a held button is one press');
  // Menu steps repeat while a direction is held.
  const nav = [];
  for (let i = 0; i < 60; i++) nav.push(padFrame(st, pad([PAD.DOWN]), 1 / 60).nav);
  const steps = nav.filter(Boolean).length;
  assert.equal(nav[0], 'down');
  assert.ok(steps >= 2 && steps <= 1 + Math.ceil((1 - PAD_REPEAT_DELAY) / PAD_REPEAT_RATE), `${steps} steps in a second`);
  assert.equal(padDirection(pad([], [0.9, 0.1])), 'right', 'the left stick also steps');
  assert.equal(padDirection(pad([], [0.3, 0.2])), null);
  // Reading order with stops at the ends.
  assert.equal(focusStep(['a', 'b', 'c'], 'b', 1), 'c');
  assert.equal(focusStep(['a', 'b', 'c'], 'c', 1), 'c');
  assert.equal(focusStep(['a', 'b', 'c'], null, -1), 'c');
  // In play: pause and back, map, bag, interact, medkit, dodge, scan and the ultimate.
  for (const code of ['Escape', 'KeyM', 'Tab', 'KeyE', 'Digit1', 'ShiftLeft', 'KeyC', 'KeyR', 'KeyV']) assert.ok([...PAD_PLAY.values()].includes(code), code);
  for (const code of ['ArrowUp', 'ArrowDown', 'Enter', 'Escape']) assert.ok([...PAD_STALL.values()].includes(code), code);
  // Input reads the left stick for movement and LT for the small skill; Start pauses.
  const input = read('../src/ui/input.js');
  assert.match(input, /- axis\(1\)/); assert.match(input, /\+ axis\(0\)/); assert.match(input, /buttons\?\.\[6\]\?\.pressed/);
  assert.match(main, /f\.edges\.has\(PAD\.START\)/);
  assert.match(main, /this\.padInput\(input\.pollPad\(dt\)\)/);
  assert.match(input, /e\.isTrusted === false/, 'synthetic menu keys never reach gameplay');
});

test('G7: a pad button that closed a sheet is not also a held gameplay key', async () => {
  const { Input } = await import('../src/ui/input.js');
  const input = Object.assign(Object.create(Input.prototype), { pressed: new Set() });
  input.blockPad({ held: new Set([PAD.A]) });
  input.setPadKeys({ held: new Set([PAD.A]), edges: new Set() }, PAD_PLAY);
  assert.ok(!input.padHeld.has('KeyE'), 'still held from the menu press');
  input.setPadKeys({ held: new Set(), edges: new Set() }, PAD_PLAY);
  input.setPadKeys({ held: new Set([PAD.A]), edges: new Set([PAD.A]) }, PAD_PLAY);
  assert.ok(input.padHeld.has('KeyE') && input.pressed.has('KeyE'), 'a fresh press interacts');
});

test('shared interface keys render in the selected language with their supplied values', () => {
  try {
    for (const locale of ['en', 'zh-CN']) {
      setLanguage(locale);
      for (const key of PENDING_KEYS) {
        // Untranslated short-sheet and barracks copy still has to interpolate correctly in both locales.
        // i18n.test.js reports every missing translation in one place.
        const fallback = (SHORT_COPY_KEYS.includes(key) || Object.values(BARRACKS_COPY).includes(key)) && !Object.hasOwn(zhCN, key);
        const template = locale === 'en' || fallback ? key : zhCN[key];
        assert.ok(template, key);
        if (locale === 'zh-CN' && !fallback) assert.notEqual(template, key);
        const values = Object.fromEntries([...key.matchAll(/\{(\w+)\}/g)].map(([, name], i) => [name, i + 2]));
        assert.equal(t(key, values), template.replace(/\{(\w+)\}/g, (_, name) => values[name]), key);
      }
    }
  } finally { setLanguage('en'); }
});

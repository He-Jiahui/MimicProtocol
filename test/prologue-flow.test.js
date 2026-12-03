// The prologue around its raid (t390u PR-O5; ALLOC "PR-O5" success criteria, contract H8, risks R9
// and R10; DESIGN 2.2 Skipping, 2.6, 2.8, 2.10 decisions 4, 9, 11 and 12, 7.9). The title rewired to
// the prologue; the skip that asks once more and writes the completion's end state; the run's
// checkpoint and replay rules; the end card after the ending shot, dismissed only by a fresh press;
// the Command Hub without an automatic checklist; the Annex reachable only through ?tutorial.
//
// The game object here is a stand-in with main.js's own prologue hooks: startPrologue is built from
// the same helpers and lines as main.js (checked against its source below), and the end-of-frame
// mode actions run as main.js's tick runs them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// A stand-in page: #screen with click routing, the SKIP button askOnce wires, and document events.
const listeners = new Map();
const on = (type, fn) => { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); };
const off = (type, fn) => listeners.get(type)?.delete(fn);
const fire = (type, e = {}) => { for (const fn of [...(listeners.get(type) || [])]) fn({ preventDefault() {}, ...e }); };
let skipBtn = null, focusedAct = null;
const makeButton = (act) => {
  const own = new Map();
  return {
    dataset: { act }, textContent: '', armed: false, disabled: false,
    classList: { toggle(c, v) { if (c === 'armed') skipBtn.armed = !!v; } },
    addEventListener(type, fn) { own.set(type, fn); }, contains: () => false, focus() { focusedAct = act; },
    ownerDocument: { addEventListener: on }, closest() { return this; },
    press() { own.get('click')?.(); },
  };
};
const screenEl = {
  innerHTML: '', onclick: null,
  querySelector(sel) {
    const m = /data-act="([a-z]+)"/.exec(sel);
    if (!m || !this.innerHTML.includes(`data-act="${m[1]}"`)) return null;
    if (m[1] === 'skip') return (skipBtn = makeButton('skip'));
    return makeButton(m[1]);
  },
};
const tooltip = { classList: { add() {}, remove() {}, toggle() {} } };
globalThis.document = {
  getElementById: (id) => (id === 'screen' ? screenEl : tooltip), querySelectorAll: () => [], activeElement: null,
  addEventListener: on, removeEventListener: off,
};

const { generateWorld } = await import('../src/sim/world.js');
const { PROLOGUE_SEED } = await import('../src/sim/prologue-world.js');
const { Raid, stepRaid } = await import('../src/sim/raid.js');
const { prologueRaidOptions } = await import('../src/sim/prologue-mode.js');
const { makePrologue, LZ_WAIT } = await import('../src/sim/prologue.js');
const P = await import('../src/sim/profile.js');
const { showTitle, showStation } = await import('../src/ui/hub.js');
const { prologueReplay, prologueCheckpoint, prologueResumeLabel, skipPrologue, restartPrologue, completePrologue } = await import('../src/ui/prologue-flow.js');
const { EndCard, endCardHTML, endCardLines } = await import('../src/ui/end-card.js');
const { makeTutorial } = await import('../src/sim/tutorial.js');

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const main = read('../src/main.js'), hubSrc = read('../src/ui/hub.js'), css = read('../src/ui/style.css');
const sheet = generateWorld(PROLOGUE_SEED, { prologue: true }), D = sheet.prologueData;
const DT = 1 / 60;
const text = () => screenEl.innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const buttons = () => [...screenEl.innerHTML.matchAll(/<button[^>]*data-act="([a-z]+)"[^>]*>([^<]*)<\/button>/g)].map((m) => [m[1], m[2]]);
const click = (act) => { const target = { dataset: { act }, closest: () => target }; screenEl.onclick({ target }); };
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const saved = (storage) => storage.getItem(P.PROFILE_KEY);

// A game with main.js's prologue hooks (see the source test at the end of this file).
function makeGame(profile = P.newProfile(), storage = memory()) {
  const game = {
    profile, storage, state: 'title', raid: null, replaying: false, endCard: null, modeActs: [], log: [], saves: 0,
    input: { keys: new Set() }, audio: { start() {}, play() {} }, hud: { tips: {} },
    save() { this.saves++; P.saveProfile(storage, this.profile); },
    // As in main.js: synchronize an active checklist when entering the hall.
    openHub() { this.log.push('openHub'); if (P.syncHubTutorial(this.profile)) this.save(); this.state = 'hub'; this.hubPanel = null; },
    toTitle() { this.log.push('toTitle'); this.state = 'title'; this.backdrop(); showTitle(this); },
    backdrop() { this.raid = null; },
    onHubChange() {},
    startRaid() { this.log.push('startRaid'); this.state = 'raid'; },
    configureRange() { this.log.push('configureRange'); },
    openSettings() { this.log.push('openSettings'); },
    startTutorial() { this.log.push('startTutorial'); },
    skipPrologue() { skipPrologue(this); },
    restartPrologue() { restartPrologue(this); },
    completePrologue() { completePrologue(this); },
    startPrologue({ stage = null, replay = false } = {}) {
      this.log.push(['startPrologue', { stage, replay }]);
      const t = this.profile.tutorial;
      this.replaying = prologueReplay(this.profile, replay);
      const checkpoint = prologueCheckpoint(this);
      const script = makePrologue({ stage: stage ?? (this.replaying ? 0 : t.prologue ?? 0), checkpoint, onComplete: () => this.modeActs.push('completePrologue') });
      this.raid = new Raid(prologueRaidOptions({ world: sheet, script }));
      this.state = 'prologue';
    },
    // One frame as main.js's tick runs it: the raid steps, then the mode actions after the frame.
    frame(o = {}) {
      const r = this.raid, p = r.player;
      stepRaid(r, DT, { mx: 0, mz: 0, aimX: p.x, aimZ: p.z - 5, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false, ...o });
      r.events.length = 0;
      for (const act of this.modeActs.splice(0)) this[act]();
    },
  };
  game.save();
  game.saves = 0;
  return game;
}
// Bring a P-T8 run to its end: the landing-zone wait, then the ending shot (skipped headless).
function finishRun(game) {
  const s = game.raid.script, p = game.raid.player;
  assert.equal(s.beat, 'P-T8');
  p.x = D.lz.x + 3; p.z = D.lz.z;
  game.frame({ interact: true });
  for (let i = 0; i < Math.round((LZ_WAIT + 0.5) / DT) && game.state === 'prologue'; i++) game.frame();
}
// A key press as the page delivers it.
const key = (code, type, repeat = false) => fire(type, { code, repeat });
const press = (code) => { key(code, 'keydown'); key(code, 'keyup'); };

// ---------- the title ----------
test('fresh title offers free deployment, Command Hub, prologue and practice as separate actions', () => {
  const game = makeGame();
  showTitle(game);
  assert.deepEqual(buttons(), [['deploy', 'DEPLOY · FREE EXPLORATION'], ['hub', 'COMMAND HUB'], ['begin', 'BEGIN PROLOGUE'], ['skip', 'SKIP PROLOGUE'], ['range', 'Practice range'], ['settings', 'SETTINGS']]);
  assert.ok(!/TRAINING/.test(screenEl.innerHTML), 'the Annex is not offered');
  assert.equal(focusedAct, 'deploy');
  click('deploy');
  assert.deepEqual(game.log, ['startRaid'], 'one action bypasses both the prologue and the hall');
  assert.equal(P.prologueFinished(game.profile), false);
  showTitle(game); click('begin');
  assert.deepEqual(game.log.at(-1), ['startPrologue', { stage: null, replay: false }]);
  assert.equal(game.state, 'prologue');
  assert.equal(game.replaying, false, 'a first run saves its checkpoints');
  for (const act of ['range', 'settings']) { showTitle(game); click(act); }
  assert.deepEqual(game.log.slice(-2), ['configureRange', 'openSettings'], 'the practice range from the title is unchanged');
});

test('title, checkpoint saved: CONTINUE PROLOGUE at the saved task, SKIP, RESTART PROLOGUE', () => {
  const game = makeGame();
  game.profile.tutorial.prologue = 'P-T4';
  showTitle(game);
  assert.deepEqual(buttons(), [['deploy', 'DEPLOY · FREE EXPLORATION'], ['hub', 'COMMAND HUB'], ['begin', 'CONTINUE PROLOGUE'], ['skip', 'SKIP PROLOGUE'], ['restart', 'RESTART PROLOGUE'], ['range', 'Practice range'], ['settings', 'SETTINGS']]);
  assert.match(text(), /PROLOGUE 4\/8 · Open fire/, 'the saved task is named');
  // P-T8 saves a record; P-T5 resumes as P-T4.
  game.profile.tutorial.prologue = { beat: 'P-T8', x: 150, z: 110, hp: 40, kit: false };
  assert.equal(prologueResumeLabel(game.profile), 'PROLOGUE 8/8 · Extraction');
  game.profile.tutorial.prologue = 'P-T5';
  assert.equal(prologueResumeLabel(game.profile), 'PROLOGUE 4/8 · Open fire');
  // RESTART drops the checkpoint and starts from the first camera.
  game.profile.tutorial.prologue = 'P-T6';
  showTitle(game); click('restart');
  assert.equal(game.profile.tutorial.prologue, undefined);
  assert.equal(JSON.parse(saved(game.storage)).tutorial.prologue, undefined, 'saved without it');
  assert.deepEqual(game.log.at(-1), ['startPrologue', { stage: null, replay: false }]);
  assert.equal(game.raid.script.beat, 'P-C1', 'from the first camera');
});

test('finished prologue and older Annex profiles can deploy, visit the hub, or replay explicitly', () => {
  const done = makeGame();
  P.finishPrologue(done.profile);
  const annex = makeGame();
  annex.profile.tutorial.annex = true;              // an older save: the Annex finished, no prologue record
  delete annex.profile.tutorial.prologueDone;
  for (const game of [done, annex]) {
    showTitle(game);
    assert.deepEqual(buttons(), [['deploy', 'DEPLOY · FREE EXPLORATION'], ['hub', 'COMMAND HUB'], ['replay', 'REPLAY PROLOGUE'], ['range', 'Practice range'], ['settings', 'SETTINGS']]);
    click('hub');
    assert.deepEqual(game.log, ['openHub']);
    assert.equal(game.state, 'hub');
    showTitle(game); click('replay');
    assert.deepEqual(game.log.at(-1), ['startPrologue', { stage: null, replay: true }]);
    assert.equal(game.replaying, true);
  }
  // Even a run started without the replay flag (the ?prologue switch) writes nothing on a finished profile.
  assert.equal(prologueReplay(annex.profile, false), true);
  assert.equal(prologueReplay(P.newProfile(), false), false);
});

test('a detour through the Command Hub keeps an unfinished prologue playable from the Barracks', () => {
  for (const checkpoint of [null, 'P-T4']) {
    const game = makeGame();
    if (checkpoint) game.profile.tutorial.prologue = checkpoint;
    showTitle(game); click('hub');
    assert.equal(game.state, 'hub');
    assert.equal(P.prologueFinished(game.profile), false);
    assert.equal(game.profile.tutorial.prologue ?? null, checkpoint);
    showStation(game, 'barracks');
    assert.match(screenEl.innerHTML, new RegExp(`data-act="prologue">${checkpoint ? 'CONTINUE' : 'BEGIN'} PROLOGUE`));
    click('prologue'); game.frame();
    assert.equal(game.replaying, false);
    if (checkpoint) assert.equal(game.raid.script.beat, checkpoint);
  }
});

test('quick deploy identifies a saved mainline selection and defers unresolved drone recovery to the hub', () => {
  const game = makeGame();
  game.profile.chapter = { step: 5, mode: 'mainline' };
  showTitle(game);
  assert.equal(buttons()[0][1], 'DEPLOY · MAINLINE');
  click('deploy');
  assert.deepEqual(game.log, ['startRaid']);
  game.profile.pendingLift = { drone: 'courier', cargo: [] };
  showTitle(game);
  assert.ok(!buttons().some(([act]) => act === 'deploy'));
  assert.equal(focusedAct, 'hub', 'recovery routes through the hall');
  click('hub'); assert.equal(game.state, 'hub');
});

test('SKIP PROLOGUE asks once more by relabelling itself, then writes the completion state and opens the hub', async () => {
  const game = makeGame();
  showTitle(game);
  assert.ok(skipBtn, 'the skip button is wired');
  skipBtn.press();
  assert.equal(skipBtn.textContent, 'Press again to confirm: SKIP PROLOGUE');
  assert.ok(skipBtn.armed);
  assert.equal(game.profile.tutorial.prologueDone, false, 'one press does not skip');
  assert.deepEqual(game.log, []);
  click('skip');                                   // the screen's own handler leaves the skip to askOnce
  assert.deepEqual(game.log, []);
  await new Promise((r) => setTimeout(r, 400));    // a second, separate press (ui/confirm.js CONFIRM_GAP_MS)
  skipBtn.press();
  assert.deepEqual(game.log, ['openHub']);
  const t = game.profile.tutorial;
  assert.deepEqual([t.prologueDone, t.annex, t.done], [true, true, false]);
  assert.deepEqual(JSON.parse(saved(game.storage)).tutorial, t, 'saved');
});

// ---------- the run: checkpoints, quit, resume ----------
test('quit mid-prologue: the title offers CONTINUE PROLOGUE at the saved task, and CONTINUE resumes there', () => {
  const game = makeGame();
  showTitle(game); click('begin');
  for (let i = 0; i < 10 && game.raid.script.beat !== 'P-T1'; i++) game.frame();
  assert.equal(game.raid.script.beat, 'P-T1');
  assert.equal(JSON.parse(saved(game.storage)).tutorial.prologue, 'P-T1', 'the task start is saved');
  // The pause sheet's "Leave prologue" goes to the title and keeps the checkpoint (PR-O1).
  game.toTitle();
  assert.deepEqual(buttons().map((b) => b[1]), ['DEPLOY · FREE EXPLORATION', 'COMMAND HUB', 'CONTINUE PROLOGUE', 'SKIP PROLOGUE', 'RESTART PROLOGUE', 'Practice range', 'SETTINGS']);
  assert.match(text(), /PROLOGUE 1\/8 · Follow the path/);
  // A later task: the P-T4 checkpoint, saved and reloaded, resumes P-T4.
  game.profile.tutorial.prologue = 'P-T4'; game.save();
  const back = makeGame(P.loadProfile(game.storage), game.storage);
  showTitle(back);
  assert.match(text(), /CONTINUE PROLOGUE.*PROLOGUE 4\/8 · Open fire/);
  click('begin');
  back.frame();
  assert.equal(back.raid.script.beat, 'P-T4');
});

// ---------- completion, the end card and the hub (7.9; R10) ----------
test('fresh profile: completion writes the end state, shows the end card, and a fresh press opens the hub without enrolling in training', () => {
  const game = makeGame();
  // The run resumed at P-T8 from the record the script saves there.
  game.profile.tutorial.prologue = { beat: 'P-T8', x: D.lz.x, z: D.lz.z + 20, hp: 40, kit: false };
  game.save();
  showTitle(game); click('begin');
  game.frame();
  game.input.keys = new Set(['Space']);            // the hold that skipped the ending shot is still down
  finishRun(game);
  assert.equal(game.raid, null);
  assert.equal(game.state, 'endCard');
  // The record, written at once: the same end state as a skip; done stays false (R10).
  const t = game.profile.tutorial;
  assert.deepEqual([t.prologueDone, t.annex, t.done, 'prologue' in t], [true, true, false, false]);
  assert.deepEqual(JSON.parse(saved(game.storage)).tutorial, t);
  // Nothing from the prologue is kept (decision 9): no stash, stats, history or debrief.
  assert.deepEqual(game.profile.stash, []);
  assert.equal(game.profile.stats.raids, 0);
  assert.deepEqual(game.profile.history, []);
  assert.equal(game.profile.lastDebrief, null);
  // The card: one flat plate, the receipt's two lines.
  assert.match(screenEl.innerHTML, /^<div class="endCard"[^>]*><div class="plate"><div>Handed to Command: Black Box · Organism Sample x2<\/div><div>Dawn Squad: 4 alive<\/div><\/div><\/div>$/);
  // A key that was already down does not dismiss it: its repeats, and its release.
  key('Space', 'keydown', true); key('Space', 'keydown'); key('Space', 'keyup');
  assert.equal(game.state, 'endCard');
  assert.deepEqual(game.log.filter((x) => typeof x === 'string'), []);
  // A fresh press does, on its release.
  key('KeyE', 'keydown');
  assert.equal(game.state, 'endCard', 'not on the way down');
  key('KeyE', 'keyup');
  assert.deepEqual(game.log.filter((x) => typeof x === 'string'), ['openHub']);
  assert.equal(game.state, 'hub');
  assert.equal(game.endCard, null);
  press('KeyE');
  assert.deepEqual(game.log.filter((x) => typeof x === 'string'), ['openHub'], 'the card is gone; nothing listens');
  // The lesson remains available; entering the hall is not consent to start it.
  const p = game.profile, list = P.hubChecklist(p);
  assert.equal(P.hubTutorialActive(p), false);
  assert.equal(list.find((s) => !s.done).id, 'sell');
  assert.ok(list.every((s) => !s.done), 'no step done');
  assert.ok(!p.stash.some((i) => i.tutorial), 'no unrequested lesson items');
  assert.ok(!p.stash.some((i) => /prologue/.test(i.uid)), 'no prologue item');
});

test('skip and completion leave the same profile: no automatic checklist, first optional lesson still available', async () => {
  const a = makeGame(), b = makeGame();
  // Completion.
  a.profile.tutorial.prologue = 'P-T8'; a.save();
  showTitle(a); click('begin'); a.frame();
  finishRun(a);
  a.endCard.press();                               // a pad press (main.js padInput)
  assert.equal(a.endCard, null);
  assert.equal(a.state, 'hub');
  // Skip, from a profile that had quit mid-prologue.
  b.profile.tutorial.prologue = 'P-T3'; b.save();
  showTitle(b); skipBtn.press(); await new Promise((r) => setTimeout(r, 400)); skipBtn.press();
  assert.equal(b.state, 'hub');
  for (const g of [a, b]) {
    assert.equal(g.profile.tutorial.done, false);
    assert.equal(P.hubTutorialActive(g.profile), false);
    assert.equal(P.hubChecklist(g.profile).find((s) => !s.done).id, 'sell');
  }
  const strip = (p) => ({ ...p, contracts: undefined, sector: undefined, ops: undefined });
  assert.deepEqual(strip(a.profile), strip(b.profile), 'the same profile either way');
  assert.deepEqual(a.profile.tutorial, b.profile.tutorial);
  assert.deepEqual(a.profile.stash.map((i) => i.uid), b.profile.stash.map((i) => i.uid));
});

test('replay on a finished profile: the saved profile is byte-identical before and after; the card goes back to the title', () => {
  const game = makeGame();
  P.finishPrologue(game.profile);
  game.openHub();                                  // the profile as the hub left it
  game.save();
  const before = saved(game.storage), saves = game.saves;
  // From the title: the cameras, then a task start (its checkpoint must not be written).
  showTitle(game); click('replay');
  for (let i = 0; i < 10 && game.raid.script.beat !== 'P-T1'; i++) game.frame();
  assert.equal(game.raid.script.beat, 'P-T1');
  game.toTitle();
  // From the Barracks, and through to the end: the ending, the card, then the title.
  game.state = 'hub';
  showStation(game, 'barracks');
  assert.match(screenEl.innerHTML, /data-act="replay">REPLAY PROLOGUE</);
  assert.ok(!/REPLAY TRAINING/.test(screenEl.innerHTML));
  click('replay');
  assert.deepEqual(game.log.at(-1), ['startPrologue', { stage: null, replay: true }]);
  game.startPrologue({ stage: 'P-T8', replay: true });   // as ?prologue=P-T8 jumps there
  game.frame();
  finishRun(game);
  assert.equal(game.state, 'endCard');
  press('Enter');
  assert.equal(game.log.at(-1), 'toTitle');
  assert.equal(game.saves, saves, 'no save at all');
  assert.equal(saved(game.storage), before, 'byte-identical');
});

test('the Barracks: Practice range unchanged, REPLAY PROLOGUE in place of REPLAY TRAINING', () => {
  const game = makeGame();
  P.finishPrologue(game.profile); game.openHub();
  showStation(game, 'barracks');
  assert.match(screenEl.innerHTML, /<button data-act="range">Practice range<\/button><button data-act="replay">REPLAY PROLOGUE<\/button>/);
  click('range');
  assert.equal(game.log.at(-1), 'configureRange');
});

// ---------- results (decision 9; 2.8) ----------
test('a prologue result never reaches the deployment branch of applyRaidResult', () => {
  const p = P.newProfile();
  P.finishPrologue(p);
  const before = JSON.stringify(p);
  const res = { mode: 'prologue', outcome: 'extracted', inv: [{ uid: 'prologue-sample-1', kind: 'loot', value: 0 }], kills: 13, elites: 0, value: 0, bonus: 0, contractPay: 0, samples: 0, cores: 0, penalty: 0, credits: 0, cargo: [], tier: 1 };
  P.applyRaidResult(p, res);
  assert.equal(JSON.stringify(p), before, 'no stash, stats, history or debrief');
});

// ---------- the end card on its own ----------
test('end card: the receipt, a fresh press only, once', () => {
  assert.deepEqual(endCardLines(), ['Handed to Command: Black Box · Organism Sample x2', 'Dawn Squad: 4 alive']);
  assert.ok(!/<img|<svg|class="(?!endCard|plate)/.test(endCardHTML()), 'one plate, text only');
  const root = { innerHTML: '' };
  let done = 0;
  const card = new EndCard({ root, held: ['Enter'], done: () => done++ });
  assert.equal(root.innerHTML, endCardHTML());
  fire('pointerup', { pointerId: 1 });             // the release of a press made before the card
  key('Enter', 'keydown'); key('Enter', 'keyup');   // a key held from before: only let go
  assert.equal(done, 0);
  fire('pointerdown', { pointerId: 1 }); assert.equal(done, 0);
  fire('pointerup', { pointerId: 1 }); assert.equal(done, 1, 'a click or a tap');
  assert.equal(card.press(), false); assert.equal(done, 1, 'once');
  const pad = new EndCard({ root, done: () => done++ });
  assert.equal(pad.press(), true); assert.equal(done, 2, 'a pad press');
  // Flat technical style: a plain plate with mono type (no gradient, shadow or serif).
  const rules = css.split('\n').filter((l) => /endCard/.test(l)).join('\n');
  assert.match(rules, /\.endCard \.plate \{ font-family: var\(--mono\);/);
  assert.ok(!/gradient|shadow|serif/.test(rules));
});

// ---------- main.js hooks, the Annex behind ?tutorial ----------
test('main.js: startPrologue passes onComplete; endRaid hands a finished prologue to the end card; skip never writes done', () => {
  const method = (name) => { const i = main.indexOf(`\n  ${name}(`); assert.ok(i >= 0, name); const j = main.slice(i + 1).search(/\n  [a-zA-Z]+\(/); return main.slice(i, j < 0 ? undefined : i + 1 + j); };
  const sp = method('startPrologue');
  assert.match(sp, /this\.replaying = prologueReplay\(this\.profile, replay\);/);
  assert.match(sp, /const checkpoint = prologueCheckpoint\(this\);/);
  assert.match(sp, /onComplete: \(\) => this\.modeActs\.push\('completePrologue'\)/);
  assert.match(method('tick'), /for \(const act of this\.modeActs\.splice\(0\)\) this\[act\]\(\);/, 'run after the frame');
  assert.match(method('endRaid'), /if \(this\.state === 'prologue'\) \{ if \(this\.raid\.script\?\.ended\) this\.completePrologue\(\); else this\.toTitle\(\); return; \}/);
  assert.match(method('padInput'), /if \(this\.endCard\) \{ input\.blockPad\(f\); if \(f\.edges\.size\) this\.endCard\.press\(\); return; \}/);
  assert.match(main, /skipPrologue\(\) \{ skipPrologue\(this\); \}/);
  assert.ok(!/skipTutorial/.test(main + hubSrc), 'the Annex skip (which wrote done) is gone');
  assert.ok(!/tutorial\.done\s*=/.test(read('../src/ui/prologue-flow.js')));
  // The Annex script stays, reachable only through ?tutorial; the range keeps the Annex world.
  assert.equal(typeof makeTutorial, 'function');
  assert.deepEqual([...main.matchAll(/startTutorial\(/g)].length, 2, 'its definition and the ?tutorial switch');
  assert.match(main, /else if \(params\.has\('tutorial'\)\) game\.startTutorial\(\);/);
  assert.ok(!/startTutorial/.test(hubSrc), 'neither the title nor the Barracks starts the Annex');
  assert.match(method('configureRange'), /session\.build\(this\.annex, settings, this\.settings\.warning\), this\.annex/);
  // The prologue is never offered on the Deployment Lift (2.8).
  assert.ok(!/prologue/i.test(read('../src/ui/elevator.js')));
});

// Speakers in the Relay box (PR-O2, contract H3): raid.say() beside an unchanged raid.relay(),
// the HUD queue's delivery rules per kind (DESIGN 5.9.3), the static effect, the speaker per line
// in the box and the radio reader, and every existing Relay line delivered exactly as before on a
// district raid and in the Annex.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateDistrict, generateWorld } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { makeTutorial } from '../src/sim/tutorial.js';
import { Hud } from '../src/ui/hud.js';
import { HUD_MODES, hudModeOf, relayHold } from '../src/ui/hud-modes.js';
import { inputHint } from '../src/ui/map-quests.js';
import { K } from '../src/ui/pending-keys.js';
import { t } from '../src/i18n/index.js';
import { SPEAKERS, LINE_KINDS, speakerLine } from '../src/sim/speaker-line.js';
import { EFFECT_SECONDS, SPEAKER_STYLE, queueLine, advanceLine, lineHold, readerLines, paintRelayBox, speakerTag } from '../src/ui/speakers.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const district = generateDistrict(1, 0), annex = generateWorld(1, { annex: true });
const DT = 1 / 60;

// A HUD stand-in: the real radioValid on a real raid, the queue fields the Hud keeps.
const hudFor = (raid) => Object.assign(Object.create(Hud.prototype), { raid, relayQ: [], radioNotes: [], relayT: 0, currentRelay: null });
const valid = (h) => (e) => h.radioValid(e);
const holdIn = (layout) => (e) => lineHold(layout, e, inputHint(e.text, false));
// Run the box for a while; returns what came up, in order, with its hold.
function run(h, layout, seconds, onFrame) {
  const shown = [];
  for (let f = 0; f < Math.round(seconds / DT); f++) {
    onFrame?.(f * DT);
    const up = advanceLine(h, DT, valid(h), holdIn(layout));
    if (up) shown.push({ text: t(up.line.text), speaker: up.line.speaker, seconds: up.hold.seconds, at: f * DT });
  }
  return shown;
}

// ---------- contract H3 ----------
test('H3: raid.say emits the relay event plus speaker and kind; raid.relay is unchanged', () => {
  const r = new Raid({ world: district });
  r.events.length = 0;
  const v = () => true;
  r.relay('Relay: plain.', 'clearance', v);
  r.say('Copy.', { speaker: 'operator', key: 'prologue.t2', valid: v, kind: 'moment' });
  r.say('Hold out.', { kind: 'lesson' });
  r.say('ignored text', { speaker: 'effect' });
  const [plain, op, lesson, effect] = r.events;
  assert.deepEqual(plain, { t: 'relay', text: 'Relay: plain.', key: 'clearance', valid: v }, 'relay() keeps its exact event');
  assert.deepEqual(op, { t: 'relay', text: 'Copy.', key: 'prologue.t2', valid: v, speaker: 'operator', kind: 'moment' });
  assert.deepEqual(lesson, { t: 'relay', text: 'Hold out.', key: null, valid: null, speaker: 'relay', kind: 'lesson' }, 'defaults: Relay · Command, no key');
  assert.equal(effect.text, '', 'the effect carries no text');
  assert.deepEqual(SPEAKERS, ['relay', 'operator', 'self', 'narration', 'effect', 'resident']);
  assert.deepEqual(LINE_KINDS, ['lesson', 'moment']);
  assert.throws(() => speakerLine('x', { speaker: 'commander' }), /unknown speaker/);
  assert.throws(() => speakerLine('x', { kind: 'aside' }), /unknown kind/);
  for (const s of SPEAKERS) assert.ok(SPEAKER_STYLE[s], s);
  // Same gate as relay(): the range has no radio.
  const range = new Raid({ world: annex, mode: 'range' });
  range.events.length = 0; range.say('x', { speaker: 'operator' }); range.relay('y');
  assert.equal(range.events.filter((e) => e.t === 'relay').length, 0);
});

// ---------- the HUD queue ----------
test('queue: spoken lines keep their order and go ahead of chatter; chatter is still capped at two', () => {
  const h = hudFor(new Raid({ world: district }));
  const lines = [
    speakerLine('', { speaker: 'effect' }),
    speakerLine('Mayday Mayday, this is Dawn Squad.', { speaker: 'operator', kind: 'lesson' }),
    speakerLine('Copy. We cannot fix your position yet.', { kind: 'lesson' }),
    speakerLine('Copy.', { speaker: 'operator' }),
    speakerLine('I need to treat myself first.', { speaker: 'self' }),
  ];
  for (const e of [{ t: 'relay', text: 'chatter one' }, ...lines.slice(0, 2), { t: 'relay', text: 'chatter two' }, { t: 'relay', text: 'chatter three' }, ...lines.slice(2)]) queueLine(h, e, valid(h));
  assert.deepEqual(h.relayQ.map((e) => e.speaker ?? e.text), ['effect', 'operator', 'relay', 'operator', 'self', 'chatter one', 'chatter two']);
  const shown = run(h, HUD_MODES.explore, 60);
  assert.deepEqual(shown.map((s) => s.speaker ?? s.text), ['effect', 'operator', 'relay', 'operator', 'self', 'chatter one', 'chatter two']);
});

test('queue: a lesson gets the teaching hold in any mode, survives a later moment and is never withdrawn unread', () => {
  const h = hudFor(new Raid({ world: district }));
  const text = 'Collecting data on your surroundings. Position fixed; rescue is on the way. Hold out while you wait.';
  let stale = false;
  const teach = Math.max(6, text.length * 0.075);
  queueLine(h, speakerLine(text, { kind: 'lesson', key: 'prologue.t2', valid: () => !stale }), valid(h));
  for (const layout of [HUD_MODES.explore, HUD_MODES.annex, null]) assert.equal(lineHold(layout, h.relayQ[0], text).seconds, teach);
  const shown = run(h, HUD_MODES.explore, 20, (at) => {
    // A moment arrives a second in, and the lesson's own task resolves at two seconds.
    if (Math.abs(at - 1) < DT / 2) queueLine(h, speakerLine('Copy.', { speaker: 'operator' }), valid(h));
    if (at >= 2) stale = true;
  });
  assert.equal(shown[0].text, text);
  assert.equal(shown[0].seconds, teach);
  assert.equal(shown[1].text, 'Copy.', 'the moment waits its turn');
  assert.ok(Math.abs(shown[1].at - teach) < 2 * DT, `the lesson held its full ${teach.toFixed(2)} s (next line at ${shown[1].at.toFixed(2)} s)`);
  // A queued lesson whose validity fails is still shown.
  const g = hudFor(new Raid({ world: district }));
  queueLine(g, speakerLine('Scan near that crowd.', { kind: 'lesson', valid: () => false }), valid(g));
  assert.equal(run(g, HUD_MODES.explore, 1)[0]?.text, 'Scan near that crowd.');
  // A legacy Relay chatter line is still cut to 1.2 s by a spoken line; a spoken line is never cut.
  const c = hudFor(new Raid({ world: district }));
  queueLine(c, { t: 'relay', text: 'chatter' }, valid(c)); run(c, HUD_MODES.explore, DT);
  queueLine(c, speakerLine('Copy.', { speaker: 'operator' }), valid(c));
  assert.ok(c.relayT <= 1.2);
  const before = c.relayT; run(c, HUD_MODES.explore, 1.3);
  queueLine(c, speakerLine('Second.', { speaker: 'relay' }), valid(c));
  assert.ok(c.relayT > 1.2 && before <= 1.2, 'a later line does not shorten a spoken one');
});

test('queue: a moment with a failed validity is dropped from the queue and taken off the box', () => {
  const h = hudFor(new Raid({ world: district }));
  let committed = false;
  const task = () => !committed;
  queueLine(h, speakerLine('Beacon one is up. One point tells us nothing yet.', { key: 'ch1.t2', valid: task }), valid(h));
  queueLine(h, speakerLine('Two. We have a line through the ward.', { key: 'ch1.t2', valid: task }), valid(h));
  queueLine(h, speakerLine('We need lasting aether beacons deployed.', { key: 'ch1.t3', valid: () => false }), valid(h));
  queueLine(h, speakerLine('They were queuing for a tram.', { speaker: 'operator' }), valid(h));
  const shown = run(h, HUD_MODES.explore, 20, (at) => { if (at >= 1) committed = true; });
  assert.deepEqual(shown.map((s) => s.text), ['Beacon one is up. One point tells us nothing yet.', 'They were queuing for a tram.']);
  assert.ok(shown[1].at < 1.1, 'the stale moment on the box is withdrawn at once');
  // The reader keeps every spoken line, stale moments included (5.9.3); the effect is not a line.
  queueLine(h, speakerLine('', { speaker: 'effect' }), valid(h));
  const notes = readerLines(h.radioNotes, valid(h));
  assert.equal(notes.length, 4);
  assert.deepEqual(notes.map((n) => n.tag), ['Relay · Command', 'Relay · Command', 'Relay · Command', 'Operator']);
});

test('queue: the effect line shows for 2.0 s with no speaker and no text', () => {
  const h = hudFor(new Raid({ world: district }));
  queueLine(h, speakerLine('noise', { speaker: 'effect' }), valid(h));
  queueLine(h, speakerLine('Mayday Mayday, this is Dawn Squad. We urgently need rescue.', { speaker: 'operator', kind: 'lesson' }), valid(h));
  const shown = run(h, HUD_MODES.annex, 4);
  assert.equal(EFFECT_SECONDS, 2);
  assert.deepEqual([shown[0].speaker, shown[0].text, shown[0].seconds], ['effect', '', 2]);
  assert.ok(Math.abs(shown[1].at - 2) < 2 * DT, 'the next line comes up after 2.0 s');
  assert.equal(speakerTag('effect'), '');
  const els = fakeBox();
  paintRelayBox(els, { speaker: 'effect', text: '' }, { seconds: 2, teach: false }, 'LESSON');
  assert.deepEqual(boxState(els), { speaker: 'effect', classes: ['effect'], avatar: false, glyph: false, noise: true, tag: '' });
  assert.equal(readerLines(h.radioNotes, valid(h)).length, 1, 'only the Mayday is kept');
});

// ---------- the box ----------
function fakeBox() {
  const el = () => ({ hidden: false, textContent: '', dataset: {}, cls: new Set(), get classList() { const c = this.cls; return { toggle: (n, on) => (on ? c.add(n) : c.delete(n)), contains: (n) => c.has(n) }; } });
  return { box: el(), avatar: el(), glyph: el(), tag: el(), noise: el() };
}
const boxState = (els) => ({ speaker: els.box.dataset.speaker ?? null, classes: [...els.box.cls].sort(), avatar: !els.avatar.hidden, glyph: !els.glyph.hidden, noise: !els.noise.hidden, tag: els.tag.textContent });

test('box: a speaker tag and portrait per line; Relay lines keep their portrait and LESSON tag', () => {
  const els = fakeBox(), paint = (line, teach = false) => (paintRelayBox(els, line, { seconds: 4, teach }, t(K.lessonTag)), boxState(els));
  assert.deepEqual(paint({ text: 'Relay: x', key: 'annex' }, true), { speaker: null, classes: ['lesson'], avatar: true, glyph: false, noise: false, tag: 'LESSON' });
  assert.deepEqual(paint({ text: 'Relay: x' }), { speaker: null, classes: [], avatar: true, glyph: false, noise: false, tag: '' });
  assert.deepEqual(paint({ speaker: 'relay', kind: 'lesson', text: 'x' }, true), { speaker: 'relay', classes: [], avatar: true, glyph: false, noise: false, tag: 'Relay · Command' });
  assert.deepEqual(paint({ speaker: 'operator', text: 'x' }), { speaker: 'operator', classes: [], avatar: false, glyph: true, noise: false, tag: 'Operator' });
  assert.deepEqual(paint({ speaker: 'self', text: 'x' }), { speaker: 'self', classes: ['self'], avatar: false, glyph: true, noise: false, tag: 'Operator · to self' });
  assert.deepEqual(paint({ speaker: 'narration', text: 'x' }), { speaker: 'narration', classes: ['caption'], avatar: false, glyph: false, noise: false, tag: '' });
  assert.deepEqual(paint({ speaker: 'resident', text: 'x' }), { speaker: 'resident', classes: ['caption'], avatar: false, glyph: false, noise: false, tag: 'Resident' });
  assert.deepEqual(paint({ text: 'Relay: back to normal' }), { speaker: null, classes: [], avatar: true, glyph: false, noise: false, tag: '' }, 'a Relay line after a spoken one looks as before');
  assert.equal(SPEAKER_STYLE.self.radio, false, 'self-talk is not on the radio');
  // The markup lives in the zoomed HUD layer; the styling is flat: mono tag plate, no ornament.
  const html = read('../index.html'), css = read('../src/ui/style.css');
  const hud = html.slice(html.indexOf('<div id="hud"'), html.indexOf('<div id="tooltip"'));
  assert.match(hud, /<img id="relayAvatar" class="portrait"[^>]*><span id="relayGlyph" class="portrait" hidden><\/span><b id="relayTag"><\/b><div id="relayText"><\/div><i id="relayNoise" hidden><\/i>/);
  const block = css.slice(css.indexOf('/* Speakers (PR-O2'), css.indexOf('.toast.quiet'));
  assert.match(css, /#relayTag \{ flex: none; font: 700 12px var\(--mono\)/);
  assert.match(block, /#relayGlyph \{[^}]*color: var\(--kit/);
  assert.ok(!/border-radius|box-shadow|serif|radial-gradient/.test(block), 'flat plates only');
});

// ---------- every existing Relay line is delivered as before ----------
// The pre-PR-O2 delivery, copied from src/ui/hud.js at 474dcef, is the oracle.
function legacyQueue(s, e) {
  if (e.key) {
    s.radioNotes = s.radioNotes.filter((n) => n.key !== e.key && s.radioValid(n));
    s.radioNotes.push(e);
    if (s.currentRelay && !s.currentRelay.key) s.relayT = Math.min(s.relayT, 1.2);
    const beforeChatter = s.relayQ.findIndex((n) => !n.key);
    s.relayQ.splice(beforeChatter < 0 ? s.relayQ.length : beforeChatter, 0, e);
  } else if (s.relayQ.filter((n) => !n.key).length < 2) s.relayQ.push(e);
}
function legacyFrame(s, dt, L) {
  if (s.currentRelay && !s.radioValid(s.currentRelay)) s.relayT = 0;
  if (s.relayT > 0) s.relayT -= dt;
  if (s.relayT <= 0) {
    while (s.relayQ.length && !s.radioValid(s.relayQ[0])) s.relayQ.shift();
    if (s.relayQ.length) {
      s.currentRelay = s.relayQ.shift();
      const line = inputHint(s.currentRelay.text, false), hold = relayHold(L, s.currentRelay, line);
      s.relayT = hold.seconds;
      return { text: line, seconds: hold.seconds, tag: hold.teach ? t(K.lessonTag) : '', lesson: hold.teach };
    }
    return 'hide';
  }
  return null;
}
function compare(raid, extra) {
  const L = HUD_MODES[hudModeOf(raid)];
  const oldH = hudFor(raid), newH = hudFor(raid), els = fakeBox();
  const relays = [];
  const drain = () => { relays.push(...raid.events.filter((e) => e.t === 'relay')); raid.events.length = 0; };
  drain();
  for (let i = 0; i < 120; i++) { stepRaid(raid, DT); drain(); }
  const stream = [...relays, ...extra];
  assert.ok(relays.length, 'the raid said something');
  const frames = [];
  for (let f = 0; f < 60 * 90; f++) {
    if (f % 30 === 0 && stream.length) { const e = stream.shift(); legacyQueue(oldH, e); queueLine(newH, e, valid(newH)); }
    const was = legacyFrame(oldH, DT, L);
    const up = advanceLine(newH, DT, valid(newH), (e) => lineHold(L, e, inputHint(e.text, false)));
    let now = up === false ? 'hide' : null;
    if (up) {
      paintRelayBox(els, up.line, up.hold, t(K.lessonTag));
      now = { text: inputHint(up.line.text, false), seconds: up.hold.seconds, tag: els.tag.textContent, lesson: els.box.cls.has('lesson') };
      assert.ok(!els.avatar.hidden && els.glyph.hidden && els.noise.hidden && els.box.dataset.speaker === undefined, 'the Relay portrait alone');
    }
    assert.deepEqual(now, was, `frame ${f}`);
    assert.equal(newH.relayT, oldH.relayT);
    if (was && was !== 'hide') frames.push(was);
  }
  assert.deepEqual(newH.radioNotes, oldH.radioNotes, 'the reader keeps the same lines');
  assert.deepEqual(readerLines(newH.radioNotes, valid(newH)).map((n) => n.text), oldH.radioNotes.filter((e) => oldH.radioValid(e)).map((e) => e.text));
  return frames;
}
const chatter = (n) => Array.from({ length: n }, (_, i) => ({ t: 'relay', text: `Relay: chatter ${i}.` }));

test('every existing Relay line renders as today on a district raid: same text, hold and tag', () => {
  const r = new Raid({ world: district });
  const shown = compare(r, [...chatter(3), { t: 'relay', text: 'Relay: stale.', key: 'clearance', valid: () => false }, { t: 'relay', text: 'Relay: lesson.', key: 'lesson' }, ...chatter(2)]);
  assert.ok(shown.some((s) => /pulse traces disguises|nest/i.test(s.text)), 'the opening brief was compared');
  const ml = new Raid({ world: district, mainline: 'drop' });
  assert.equal(hudModeOf(ml), 'mainline');
  const lessons = compare(ml, [{ t: 'relay', text: 'Relay: lesson.', key: 'mainline' }, ...chatter(2)]);
  assert.ok(lessons.some((s) => s.tag === 'LESSON' && s.lesson), 'a teaching line keeps its LESSON tag');
});

test('every existing Relay line renders as today in the Annex: same text, hold and tag', () => {
  let lines = 0;
  for (let stage = 0; stage < 8; stage++) {
    const r = new Raid({ world: annex, mode: 'tutorial', script: makeTutorial({ stage }) });
    assert.equal(hudModeOf(r), 'annex');
    const shown = compare(r, chatter(2));
    assert.ok(shown.some((s) => s.tag === 'LESSON'), `stage ${stage}: the step line is a lesson`);
    lines += shown.length;
  }
  assert.ok(lines >= 8);
});

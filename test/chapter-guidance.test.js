import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { generateDistrict } from '../src/sim/world.js';
import { BEATS, CHAPTER_SEED, CHAPTER_WARD } from '../src/sim/chapter-track.js';
import { makeChapter } from '../src/sim/chapter.js';
import { chapterStreetSites, STREET_COPY } from '../src/sim/chapter-streets.js';
import { fieldLessonHTML, lessonCardHTML, pauseBriefHTML } from '../src/ui/mode-panels.js';
import { mapQuestHTML, questSummary } from '../src/ui/map-quests.js';
import { newProfile } from '../src/sim/profile.js';
import { wardBrief } from '../src/ui/chapter-card.js';
import { t } from '../src/i18n/index.js';
import { queueLine, advanceLine, lineHold, readerLines } from '../src/ui/speakers.js';

const world = generateDistrict(CHAPTER_SEED, 0, CHAPTER_WARD);
const sites = chapterStreetSites(world);
const cards = r => [lessonCardHTML(r), pauseBriefHTML({ pause: {} }, r), mapQuestHTML(r)];

test('the four authored lessons precede the survey order while its card, route and full objective are live at time zero', () => {
  const p = newProfile(), r = new Raid({ world, mode: 'chapter', script: makeChapter(p) });
  const lines = r.events.filter(e => e.t === 'relay');
  assert.deepEqual(lines.map(e => e.kind), ['lesson', 'lesson', 'lesson', 'lesson', 'moment']);
  assert.deepEqual(lines.slice(0, 4).map(e => e.text.split('.')[0]), [
    'We studied the creatures that brought your plane down', 'Aether makes their hull resonate',
    'Your communicator carries the same scanner at street range', 'Go in quietly',
  ]);
  assert.equal(lines[4].text, BEATS[0].order); assert.equal(r.time, 0);
  assert.match(fieldLessonHTML(r), /Choose: Well west \/ Arcade east · 0\/3/);
  const nearest = ['well', 'arcade'].sort((a,b) => {
    const distance = id => Math.hypot(sites.posts[id].x-r.player.x, sites.posts[id].z-r.player.z);
    return distance(a) - distance(b);
  })[0];
  assert.equal(t(r.route.target.label), STREET_COPY[nearest]);
  assert.ok(questSummary(r).objective.includes(BEATS[0].order));
  assert.equal(wardBrief(p), lines[4].text);
});

test('Pilot Well and Vane Arcade reports appear on the read frame and leave all four opening lessons in the reader', () => {
  const r = new Raid({ world, mode: 'chapter', script: makeChapter(newProfile()) });
  const radio = { relayQ: [], radioNotes: [], relayT: 0 }, valid = e => !e.valid || e.valid();
  const brief = r.events.filter(e => e.kind === 'lesson').map(e => e.text);
  function frame(input) {
    stepRaid(r, 1/60, input);
    const lines = r.events.splice(0).filter(e => e.t === 'relay');
    for (const e of lines) queueLine(radio, e, valid);
    const up = advanceLine(radio, 1/60, valid, e => lineHold(null, e, t(e.text)));
    return { lines, up };
  }
  // Reproduce the research's fast post times; skip only the long walking legs.
  for (const [id, arrival] of [['well', 14.7], ['arcade', 26.3]]) {
    while (r.time < arrival) frame();
    if (id === 'well') {
      assert.equal(radio.currentRelay.text, brief[1]); assert.ok(radio.relayQ.some(e => e.kind === 'lesson'));
    }
    Object.assign(r.player, sites.posts[id]); world.place(r.player);
    const report = STREET_COPY[id + 'Read'];
    let step = frame({ interactPressed: true });
    for (let f = 0; f < 125 && !step.lines.some(e => t(e.text) === report); f++) step = frame();
    assert.ok(step.lines.some(e => t(e.text) === report), `the ${id} read completed`);
    assert.equal(t(step.up?.line.text), report, 'the fresh report reached the box on that frame');
  }
  assert.deepEqual(readerLines(radio.radioNotes, valid).filter(n => brief.includes(n.text)).map(n => n.text), brief);
});

test('the ninth evacuation receipt forecasts the crate deadline before the last resident starts it', () => {
  const residents = sites.evacuation.filter(s => !s.mimic);
  const facts = { carrier: 'arcade', directed: residents.slice(0, 9).map(s => s.id) };
  const script = makeChapter({ chapter: { step: 4, facts } });
  const r = new Raid({ world, mode: 'chapter', script });
  const last = residents.at(-1);
  Object.assign(r.player, last.at); world.place(r.player); script.update(r, 0);
  assert.equal(r.findInteract()?.key, `ch1:${last.id}`);
  const [lesson, pause, map] = cards(r);
  assert.match(lesson, /9\/10/);
  for (const card of [pause, map]) {
    assert.match(card, /9\/10/); assert.match(card, /30 Cash/); assert.match(card, /tenth.*crate.*clock/i);
  }
  assert.equal(script.ctx.facts.dropWindow, undefined);
  stepRaid(r, 1/60, { interactPressed: true });
  assert.match(lessonCardHTML(r), /Beat the intercept · \d+ s/);
  for (const card of cards(r).slice(1)) assert.match(card, /Vane Arcade carrier: claim the crate in \d+ s/);
  assert.ok(script.ctx.facts.dropWindow.remaining > 0);
});

test('only the spotter’s current nest lights the street and the descent call expires when the brood is spent', async () => {
  const { Scene } = await import('../src/render/scene.js');
  const { rideLift } = await import('../src/sim/stacks.js');
  const script = makeChapter({ chapter: { step: 6, facts: { carrier: 'well', supply: 'well' } } });
  const r = new Raid({ world, mode: 'chapter', script }), nests = world.pois.filter(p => p.type === 'nest');
  const lights = chapter => {
    const pencil = { extra: [], box() {} };
    for (const nest of nests) Scene.prototype.drawNestMass.call(pencil, nest, r.poi[nest.id], chapter);
    return pencil.extra.map(light => [light[0], light[2]]);
  };
  const locate = q => { Object.assign(r.player, { x: q.x, z: q.z }); world.place(r.player); script.update(r, 0); };
  assert.deepEqual(lights(script), []); assert.equal(lights(null).length, nests.length);
  const tower = world.towers.find(o => o.name === 'Bobbin Court'); locate(tower.layers[0].anchor);
  assert.ok(rideLift(r, script.frame.target)); script.update(r, 0);
  while (script.ctx.step === 6) {
    const wave = r.enemies.filter(e => !e.dead && e.group === 'chapterRoof');
    assert.ok(wave.length); wave.forEach(e => r.killEnemy(e)); script.update(r, 0);
  }
  const notice = r.events.find(e => typeof e.text === 'string' && e.text.includes('Our spotter has the roof'));
  const valid = e => !e.valid || e.valid(), radio = { relayQ: [], radioNotes: [], relayT: 0 };
  queueLine(radio, notice, valid); assert.equal(advanceLine(radio, 0, valid, () => ({ seconds: 6 })).line, notice);
  assert.ok(rideLift(r, script.frame.target)); script.update(r, 0);
  const nest = nests.find(n => Math.hypot(n.x - script.frame.target.x, n.z - script.frame.target.z) < n.r);
  assert.deepEqual(lights(script), [[nest.x, nest.z]]);
  locate(script.frame.target); r.enemies.filter(e => e.group === 'chapterBrood').forEach(e => r.killEnemy(e)); script.update(r, 0);
  assert.equal(script.ctx.step, 8); assert.deepEqual(lights(script), []);
  assert.equal(advanceLine(radio, 0, valid, () => ({ seconds: 6 })), false);
  queueLine(radio, notice, valid); assert.equal(advanceLine(radio, 0, valid, () => ({ seconds: 6 })), false);
  assert.equal(readerLines(radio.radioNotes, valid).length, 1, 'the spotter receipt is still readable in history');
});

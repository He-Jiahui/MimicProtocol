import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { generateDistrict } from '../src/sim/world.js';
import { CHAPTER_SEED, CHAPTER_WARD } from '../src/sim/chapter-track.js';
import { makeChapter } from '../src/sim/chapter.js';
import { chapterStreetSites } from '../src/sim/chapter-streets.js';
import { lessonCardHTML, pauseBriefHTML } from '../src/ui/mode-panels.js';
import { mapQuestHTML } from '../src/ui/map-quests.js';

const world = generateDistrict(CHAPTER_SEED, 0, CHAPTER_WARD);
const sites = chapterStreetSites(world);
const cards = r => [lessonCardHTML(r), pauseBriefHTML({ pause: {} }, r), mapQuestHTML(r)];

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
  const { queueLine, advanceLine, readerLines } = await import('../src/ui/speakers.js');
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

import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { deploymentField } from '../src/sim/deployment-field.js';
import { BEATS, chooseChapterMode, chapterStep, chapterMode, recordChapter } from '../src/sim/chapter-track.js';
import { chapterStreetSites } from '../src/sim/chapter-streets.js';
import { newProfile, saveProfile, loadProfile, applyRaidResult } from '../src/sim/profile.js';
import { hudModeOf, HUD_MODES } from '../src/ui/hud-modes.js';

const dt = 1 / 60;
const store = () => { const m = new Map(); return { getItem: k => m.get(k), setItem: (k,v) => m.set(k,v), removeItem: k => m.delete(k) }; };
const field = (p, save) => new Raid({ seed: 1, ...deploymentField(p, 1, { checkpoint: (step, facts) => { recordChapter(p, step, facts); save?.(); } }) });
const moveTo = (r, at) => { Object.assign(r.player, { x: at.x, z: at.z }); r.world.place(r.player); r.chapter.update(r, 0); };

test('a fresh deployment can move, damage a target and retreat with zero checklist or ward receipts', () => {
  const p = newProfile(), before = structuredClone(p.tutorial), r = field(p);
  assert.equal(hudModeOf(r), 'explore'); assert.ok(!r.quiet && !r.script && r.jobs.list.length);
  const x = r.player.x;
  stepRaid(r, dt, { mx: 1, mz: 0 }); assert.notEqual(r.player.x, x);
  // Stage the encounter on the first reachable avenue outside seed 1's sheltered block.
  Object.assign(r.player, { x: 55, z: 399 }); r.world.place(r.player);
  assert.ok(r.world.zoneAt(55, 399) > 0 && r.world.reach[399 * r.world.size + 55]);
  const enemy = r.spawnEnemy('walker', r.player.x + 4, r.player.z, { state: 'hunt', flat: true });
  const hp = enemy.hp;
  for (let i = 0; i < 60 && enemy.hp === hp; i++) stepRaid(r, dt, { m1: true, aimX: enemy.x, aimZ: enemy.z });
  assert.ok(enemy.hp < hp); assert.equal(r.extractUnlocked, false);
  assert.ok(!HUD_MODES[hudModeOf(r)].show.includes('lessonCard'));
  assert.ok(!r.events.some(e => e.key === 'chapter'));
  r.finish('dead'); applyRaidResult(p, r.result);
  assert.equal(p.stats.extractions, 0); assert.equal(p.chapter, undefined); assert.deepEqual(p.tutorial, before);
  assert.ok(chooseChapterMode(p, 'mainline').ok); assert.equal(BEATS.length, 9);
  const story = field(p); assert.equal(hudModeOf(story), 'mainline'); assert.equal(story.chapter.frame.line.values.n, 0);
  story.finish('extracted'); assert.deepEqual(p.chapter.facts.intel, []); assert.equal(chapterStep(p), 1);
});

for (const lane of ['well', 'arcade']) test(`a free deployment between ${lane} crate visits preserves the exact clock and the only usable site`, () => {
  const disk = store(), p = newProfile();
  // Begin one resident before the real clock trigger, with the earlier carrier already chosen.
  Object.assign(p, { chapter: { mode: 'mainline', step: 4, facts: { carrier: lane } } });
  const r = field(p, () => saveProfile(disk, p)), sites = chapterStreetSites(r.world);
  const people = sites.evacuation.filter(s => !s.mimic);
  r.chapter.ctx.facts.directed = people.slice(0, 9).map(s => s.id);
  moveTo(r, people.at(-1).at); stepRaid(r, dt, { interactPressed: true });
  assert.equal(r.chapter.ctx.step, 5); r.chapter.update(r, 1.25);
  const remaining = r.chapter.ctx.facts.dropWindow.remaining;
  r.finish('extracted'); const away = loadProfile(disk);
  assert.equal(away.chapter.facts.dropWindow.remaining, remaining);
  assert.ok(chooseChapterMode(away, 'explore').ok); const before = structuredClone(away.chapter);
  const ordinary = field(away); for (let i = 0; i < 120; i++) stepRaid(ordinary, dt);
  ordinary.finish('dead'); applyRaidResult(away, ordinary.result); saveProfile(disk, away);
  const back = loadProfile(disk); assert.equal(chapterMode(back), 'explore'); assert.deepEqual(back.chapter, before);
  assert.ok(chooseChapterMode(back, 'mainline').ok); const resumed = field(back);
  assert.equal(resumed.chapter.ctx.facts.dropWindow.remaining, remaining);
  moveTo(resumed, sites.drops[lane === 'well' ? 'arcade' : 'well']);
  assert.notEqual(resumed.findInteract()?.key, 'ch1:claim-handset');
  moveTo(resumed, sites.drops[lane]); assert.equal(resumed.findInteract()?.key, 'ch1:claim-handset');
  assert.equal(resumed.enemies.filter(e => e.noDrop && !e.dead).length, lane === 'well' ? 2 : 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateWorld } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { mapQuestHTML, questSummary } from '../src/ui/map-quests.js';

test('the map shows HUD contract progress, known field missions and the active training step', () => {
  const r = new Raid({ world: generateWorld(7), seed: 3 });
  r.contracts = [{ label: 'Supply Cache', have: 1, need: 2 }];
  const job = r.jobs.list[0]; job.state = 'hidden';
  assert.ok(!mapQuestHTML(r).includes(job.name));
  job.state = 'known';
  assert.ok(mapQuestHTML(r).includes(job.name));
  assert.match(mapQuestHTML(r), /Supply Cache.*1\/2/);
  assert.match(questSummary(r).contracts, /1\/2/);
  r.contracts[0].have++; assert.match(mapQuestHTML(r), /2\/2/);
  r.script = { objective: () => ({ title: 'Scan', progress: 'Aim', index: 0, total: 3 }) };
  assert.match(mapQuestHTML(r), /TRAINING 1\/3.*Scan.*Aim/s);
  assert.doesNotMatch(mapQuestHTML(r), /Supply Cache/);
});

test('map and right quest rail occupy two columns across viewport sizes', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  const html = read('../index.html');
  assert.match(html, /<fieldset[^>]*>[^]*?id="mapFilterTitle"[^]*?id="markerFilters"[^]*?<\/fieldset>\s*<div class="mapSheet">/);
  assert.match(html, /class="mapPlot">[^]*?<aside class="mapSidebar"[^>]*><h3 id="questHeading" data-i18n="Quest list">Quest list<\/h3>\s*<section id="mapQuests">/);
  assert.doesNotMatch(html, /<details[^>]*>(?:(?!<\/details>)[^])*id="(?:mapQuests|markerFilters)"/);
  const rules = [...read('../src/ui/style.css').matchAll(/\.mapSheet\s*\{([^}]+)\}/g)];
  assert.equal(rules.length, 1);
  assert.match(rules[0][1], /display: grid; grid-template-columns: minmax\(0, [\d.]+fr\) minmax\(0, [\d.]+fr\)/);
});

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
  assert.ok(mapQuestHTML(r).includes(questSummary(r).contracts));
  r.contracts[0].have++; assert.match(mapQuestHTML(r), /2\/2/);
  r.script = { objective: () => ({ title: 'Scan', progress: 'Aim', index: 0, total: 3 }) };
  assert.match(mapQuestHTML(r), /TRAINING 1\/3.*Scan.*Aim/s);
  assert.doesNotMatch(mapQuestHTML(r), /Supply Cache/);
});

test('map and right quest rail occupy two columns across viewport sizes', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.match(read('../index.html'), /class="mapSheet">\s*<div class="mapPlot">.*?<\/div>\s*<aside class="mapSidebar"><section id="mapQuests">/s);
  const rules = [...read('../src/ui/style.css').matchAll(/\.mapSheet\s*\{([^}]+)\}/g)];
  assert.equal(rules.length, 1);
  assert.match(rules[0][1], /display: grid; grid-template-columns: minmax\(0, [\d.]+fr\) minmax\(0, [\d.]+fr\)/);
});

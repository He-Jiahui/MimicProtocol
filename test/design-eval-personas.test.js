import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { projectPersonas } from '../tools/design-eval/personas.mjs';

const fixture = JSON.parse(readFileSync(new URL('../skills/game-design/practice/x-eval-1/baseline.json', import.meta.url)));
test('the losing trace exposes two different timing deviations without claiming a human session', () => {
  const rows = projectPersonas(fixture);
  assert.deepEqual(rows.map(r => [r.name, r.deviation]), [['Mara', -0.8], ['Ivo', 0.6], ['Tess', 0], ['Ren', 0]]);
  assert.ok(rows.every(r => r.grade === 'E2' && r.kind === 'hypothesis'));
});
test('missing observations and unusable controls cannot enter the persona pass', () => {
  for (const incomplete of [null, { ...fixture, dangerEvents: 0 }, { ...fixture, longestRestS: null },
    { ...fixture, controls: { ...fixture.controls, offLiveTargets: 0 } }]) assert.throws(() => projectPersonas(incomplete));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Run the design probe once against this checkout. The receipt is its untouched
// 7802ab81 JSON, including null clock fields; never regenerate it during tests.
const root = fileURLToPath(new URL('../', import.meta.url));
const fixture = 'skills/game-design/practice/x-esc-vfx-1/';
const expected = JSON.parse(readFileSync(new URL(`../${fixture}receipt-7802ab81.json`, import.meta.url), 'utf8'));
const actual = JSON.parse(execFileSync(process.execPath, [`${fixture}measure.mjs`, root], { cwd: root, encoding: 'utf8' }));

// A package owns a particular channel, not every number on its row. Damage,
// displacement, stun and hit rates are controls. “Voice” is an event, not audio.
const timeline = 'c34faa66 removed score holds';
function owner(section, row) {
  switch (section) {
    case 'press': {
      const voice = row.classId === 'summoner' ? '4acb567e native throw voice' :
        row.classId === 'rifleman' ? 'V1 preserves native voice' : 'V1 delayed voice';
      return `${voice}; ${timeline}; V2 residual shake`;
    }
    case 'skills':
      if (row.classId === 'summoner' && row.slot === 'r') return `unexercised R; ${timeline}`;
      if (row.slot === 'm2') {
        if (['blade', 'surveyor', 'toxic'].includes(row.classId)) return `V1 preserves delayed release; ${timeline}`;
        if (['seamwright', 'summoner'].includes(row.classId)) return `V1 placement trial; ${timeline}`;
      }
      return `V1 cue timing; ${timeline}; V7/V8 score focus and accents`;
    case 'hold': return `${timeline}; V2 residual shake`;
    case 'whiff': return `${timeline}; V2 lens on a miss; V4 preserves contact event eligibility`;
    case 'buffer': return 'V9a preserves admission; only V9b could admit a dropped tap';
    case 'react': return 'V3 body response; preserve simulation controls';
  }
}

// V5 camera kick, V6 HUD numbers, V10 settings/pad, and the deferred hold
// ledger need other witnesses. This fixture does not measure their consumers.
test('feel-contact: probe sections and row counts match 7802ab81', () => {
  assert.deepStrictEqual(Object.keys(actual).sort(), Object.keys(expected).sort());
  for (const [section, rows] of Object.entries(expected)) assert.equal(actual[section].length, rows.length, section);
});

for (const [section, rows] of Object.entries(expected)) {
  for (const [i, row] of rows.entries()) {
    const id = [row.classId, row.slot, row.kind].filter(Boolean).join('/');
    test(`feel-contact: ${section} ${id} [${owner(section, row)}]`, () => {
      assert.deepStrictEqual(actual[section][i], row);
    });
  }
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Compare one run against the V2 receipt, including retired clock nulls.
const root = fileURLToPath(new URL('../', import.meta.url));
const fixture = 'skills/game-design/practice/x-esc-vfx-1/';
const receipt = name => JSON.parse(readFileSync(new URL(`../${fixture}${name}`, import.meta.url), 'utf8'));
const expected = receipt('receipt-v2.json');
const v0 = receipt('receipt-7802ab81.json');
const actual = JSON.parse(execFileSync(process.execPath, [`${fixture}measure.mjs`, root], { cwd: root, encoding: 'utf8' }));

// A package owns a particular channel, not every number on its row. Damage,
// displacement, stun and hit rates are controls. “Voice” is an event, not audio.
const timeline = 'c34faa66 removed score holds';
function owner(section, row) {
  switch (section) {
    case 'press': {
      const voice = row.classId === 'summoner' ? '4acb567e native throw voice' :
        row.classId === 'rifleman' ? 'V1 preserves native voice' : 'V1 resolved voice';
      return `${voice}; ${timeline}; V2 residual shake`;
    }
    case 'skills':
      if (row.classId === 'summoner' && row.slot === 'r') return `unexercised R; ${timeline}`;
      if (row.slot === 'm2') {
        if (['blade', 'surveyor', 'toxic'].includes(row.classId)) return `V1 preserves delayed release; ${timeline}`;
        if (['seamwright', 'summoner'].includes(row.classId)) return `V1 placement cue; ${timeline}`;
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
test('feel-contact: probe sections and row counts match the V2 receipt', () => {
  assert.deepStrictEqual(Object.keys(actual).sort(), Object.keys(expected).sort());
  for (const [section, rows] of Object.entries(expected)) assert.equal(actual[section].length, rows.length, section);
});

for (const [section, rows] of Object.entries(expected)) {
  for (const [i, row] of rows.entries()) {
    const id = [row.classId, row.slot, row.kind].filter(Boolean).join('/');
    test(`feel-contact: ${section} ${id} [${owner(section, row)}]`, () => {
      // The first Barrage round reaches this target at 67 ms, one frame into
      // the authored shake. V7 admits that residual, not the earlier press peak.
      const v7 = section==='skills' && row.classId==='rifleman' && row.slot==='r';
      // Offset Break is deliberately lower in V8. Preserve every timing field.
      const v8 = section==='skills' && row.classId==='surveyor' && row.slot==='m2';
      assert.deepStrictEqual(actual[section][i], v7 ? {...row,lensPeak:.48} : v8 ? {...row,lensPeak:.34} : row);
    });
  }
}

// Event dispatch at 60 Hz is the voice witness. Projectile travel can put the
// first damage several ticks later, so compare damage with its own V0 control.
test('feel-contact: every M1 dispatches its voice within 17 ms and preserves V0 damage time', () => {
  for (const {classId, damageMs} of v0.press) {
    const press = actual.press.find(row => row.classId === classId);
    assert.ok(Number.isFinite(press.attackVoiceHeardMs) && press.attackVoiceHeardMs <= 17, classId);
    assert.equal(press.damageMs, damageMs, classId);
  }
});

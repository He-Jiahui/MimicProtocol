import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createHash } from 'node:crypto';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { HitStop } from '../src/ui/hitstop.js';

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

// P13: drive the same fixed-step boundary as the live raid. Presentation events are
// counted separately from the state they describe, including both directions of each edge.
const dt = 1 / 60;
function skillYard(classId = 'rifleman') {
  const world = generateWorld(7, { annex: true });
  const raid = new Raid({ world, seed: 19, mode: 'sandbox', classId });
  raid.events.length = 0;
  return raid;
}
function sample(raid, buttons = {}) {
  stepRaid(raid, dt, { mx: 0, mz: 0, aimX: raid.player.x + 1, aimZ: raid.player.z, ...buttons });
  return raid.events.splice(0);
}
const denied = events => events.filter(e => e.t === 'skillDenied');
const ready = events => events.filter(e => e.t === 'skillReady').map(e => e.slot);
const voices = (events, name) => events.filter(e => e.t === 'sfx' && e.name === name).length;

test('VL-9: six classes answer cooling, four distinguish an empty M2, two fire without a resource', () => {
  for (const id of ['blade', 'seamwright', 'surveyor', 'summoner', 'rifleman', 'toxic']) {
    const r = skillYard(id), p = r.player;
    Object.assign(p.cd, { m2: 5, r: 5, s: 5 });
    Object.assign(p, { cells: 0, momentum: 0, charges: 0, reserve: 0 });
    const ev = sample(r, { m2: true, ult: true, dodge: true });
    assert.deepEqual(denied(ev).sort((a,b) => a.slot.localeCompare(b.slot)), ['m2','r','s'].map(slot => ({ t:'skillDenied', slot, why:'cooling' })), id);
    assert.equal(voices(ev, 'skillDenied'), 3);
    sample(r); p.cd.m2 = 0;
    const m2 = sample(r, { m2: true });
    if (['rifleman', 'toxic'].includes(id)) {
      assert.equal(denied(m2).length, 0); assert.ok(m2.some(e => e.t === 'skill' && e.slot === 'm2'));
    } else assert.deepEqual(denied(m2), [{ t:'skillDenied', slot:'m2', why:'empty' }], id);
  }
});

test('VL-9: ten fresh refusals, one held refusal, equal world and simulation traces with no press', () => {
  function trace(kind) {
    const r = skillYard(), p = r.player, target = r.spawnEnemy('dummy', p.x + 3, p.z);
    p.cd.m2 = 8;
    const state = createHash('sha256').update(r.world.grid), events = [];
    for (let frame = 0; frame < 24; frame++) {
      events.push(...sample(r, { m2: kind === 'hold' || (kind === 'tap' && frame < 20 && frame % 2 === 0) }));
      state.update(JSON.stringify([r.time, p, target.hp, target.x, target.z, r.kills, r.castSerial, r.projectiles, r.areas,
        r.timers.length, r.rCombat.s, r.rAi.s, r.rLoot.s, r.rSpawn.s]));
    }
    return { hash:state.digest('hex'), receipts:denied(events).length, ticks:voices(events,'skillDenied') };
  }
  const control = trace('none'); assert.equal(control.receipts, 0);
  assert.deepEqual(trace('tap'), { hash:control.hash, receipts:10, ticks:10 });
  assert.deepEqual(trace('hold'), { hash:control.hash, receipts:1, ticks:1 });
});

test('VL-9: the 120 ms boundary reports early once without replay; independent blocks are not early', () => {
  for (const [left, why] of [[.120,'early'], [.121,'cooling']]) {
    const r = skillYard(); r.player.cd.m1 = left + dt;
    assert.deepEqual(denied(sample(r, { m1:true })), [{ t:'skillDenied', slot:'m1', why }]);
    for (let i = 0; i < 20; i++) assert.ok(!sample(r).some(e => e.t === 'skill' || e.t === 'skillDenied'));
    assert.equal(r.player.cd.m1, 0); assert.equal(r.castSerial, 0);
  }
  const r = skillYard('blade'); r.player.cd.m2 = .10;
  assert.notEqual(denied(sample(r, {m2:true}))[0].why, 'early', 'momentum still missing');
  sample(r); r.player.webT = 1;
  assert.deepEqual(denied(sample(r, {dodge:true})), [{t:'skillDenied',slot:'s',why:'blocked'}]);
  const rifle = skillYard(); rifle.player.cells = 1; rifle.player.cd.m2 = 1;
  const shot = sample(rifle,{m2:true}); assert.equal(denied(shot).length,0); assert.ok(shot.some(e => e.t === 'skill' && e.cell));
});

function raidFrameAdapter() {
  // main.js owns this adapter but does not export it. Exercise its actual input build and
  // accumulator block: a hand-written replay could silently supply information the app lacks.
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const adapter = main.slice(main.indexOf('const sim = input.build', main.indexOf('const blocked = this.paused')),
    main.indexOf('if (raid.over) this.hitStop.reset()'));
  assert.ok(adapter.includes('stepRaid('));
  return new Function('input', 'scene', 'raid', 'dt', 'STEP', 'stepRaid', adapter);
}

test('VL-9: a released Shift replayed by HitStop can dodge but gives no refusal', () => {
  const frame = raidFrameAdapter();
  for (const cd of [0, 1]) {
    const r = skillYard(); r.player.cd.s = cd;
    const game = { acc:0, hitStop:new HitStop(), hud:{} };
    game.hitStop.request(.08);
    let held = true, fresh = true, steps = 0;
    const input = {
      build: () => ({ mx:0, mz:0, aimX:r.player.x + 1, aimZ:r.player.z, dodge:held }),
      take: key => { if (key !== 'ShiftLeft' || !fresh) return false; fresh = false; return true; },
      consumedStep: () => steps++,
    };
    frame.call(game, input, {}, r, dt, dt, stepRaid);
    assert.equal(steps, 0); held = false;
    for (let i = 0; i < 12 && !steps; i++) frame.call(game, input, {}, r, dt, dt, stepRaid);
    assert.equal(steps, 1);
    const ev = r.events;
    assert.equal(ev.some(e => e.t === 'skill' && e.slot === 's'), cd === 0);
    assert.equal(denied(ev).length, 0); assert.equal(voices(ev,'skillDenied'), 0);
  }
});

test('VL-9: fresh Shift answers once, including the step immediately after a released replay', () => {
  const frame = raidFrameAdapter();
  for (const replay of [false, true]) for (const cd of [0, 1]) {
    const r = skillYard(), game = { acc:0, hitStop:new HitStop(), hud:{} };
    // Input.build reuses the same object, including across catch-up steps.
    const sim = { mx:0, mz:0, aimX:r.player.x + 1, aimZ:r.player.z };
    function run(held, pressed, elapsed = dt) {
      const input = {
        build: () => Object.assign(sim, { dodge:held }),
        take: key => key === 'ShiftRight' && pressed,
        consumedStep() {},
      };
      frame.call(game, input, {}, r, elapsed, dt, stepRaid);
      return r.events.splice(0);
    }
    if (replay) {
      r.player.cd.s = 1; game.hitStop.request(.08);
      run(true, true, .08);
      const caught = run(false, false, dt);
      assert.equal(denied(caught).length, 0); assert.equal(voices(caught,'skillDenied'), 0);
    }
    r.player.cd.s = cd;
    const ev = run(true, true, 2 * dt);
    assert.equal(ev.filter(e => e.t === 'skill' && e.slot === 's').length, cd === 0 ? 1 : 0);
    assert.deepEqual(denied(ev), cd ? [{ t:'skillDenied', slot:'s', why:'cooling' }] : []);
    assert.equal(voices(ev,'skillDenied'), cd);
    const held = run(true, false);
    assert.equal(denied(held).length, 0); assert.equal(voices(held,'skillDenied'), 0);
  }
});

test('VL-10: natural 3 s expiry fills once, R alone ticks, missing radio and direct refunds stay silent', () => {
  for (const [slot, duration, radio, refund, expected] of [
    ['r',3,100,false,true], ['r',2.99,100,false,false], ['r',26,30,false,true], ['r',26,0,false,false], ['r',4,100,true,false],
    ['s',3,0,false,true], ['m2',3,0,false,true], ['m1',3,0,false,false],
  ]) {
    const r = skillYard(duration === 26 ? 'summoner' : 'rifleman'); r.player.radio = radio;
    r.setCd(slot, duration); const ev = [];
    for (let i = 0; i < (duration + 1) * 60; i++) {
      if (refund && i === 120) r.player.cd[slot] = 0;
      ev.push(...sample(r));
    }
    assert.deepEqual(ready(ev), expected ? [slot] : [], `${slot}/${duration}/${radio}/${refund}`);
    assert.equal(voices(ev,'skillReady'), Number(expected && slot === 'r'));
  }
});

test('VL-9/10: a slowed M1 measures time until ready; a refunded Summoner R still respects its launch floor', () => {
  const r = skillYard(); r.player.vNumbT = 1; r.player.cd.m1 = .1 + dt * .7;
  assert.deepEqual(denied(sample(r, { m1:true })), [{t:'skillDenied', slot:'m1', why:'cooling'}]);
  const yard = skillYard('summoner'); yard.player.radio = 100; yard.setCd('r',26);
  yard.player.cd.r = 2 * dt;
  assert.notEqual(denied(sample(yard,{ult:true}))[0].why, 'early');
  assert.deepEqual(ready(sample(yard)), []);
});

test('VL-9: measure early against a debuff that expires inside the window and a stake that outlasts it', () => {
  const r = skillYard(); r.player.vNumbT = 1.4 * dt; r.player.cd.m1 = .1 + dt * .7;
  assert.equal(denied(sample(r,{m1:true}))[0].why, 'early');
  let steps = 0; while (r.player.cd.m1 > 0 && steps < 10) { sample(r); steps++; }
  assert.equal(steps, 7);
  const surveyor = skillYard('surveyor');
  assert.ok(sample(surveyor,{ult:true}).some(e => e.t === 'skill' && e.slot === 'r'));
  sample(surveyor); surveyor.player.cd.r = .1;
  assert.notEqual(denied(sample(surveyor,{ult:true}))[0].why, 'early');
});

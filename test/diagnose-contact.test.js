import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { AudioSys } from '../src/ui/audio.js';

const world = generateWorld(20261125, { annex: true });
function range() {
  const r = new Raid({ world, mode: 'sandbox', seed: 5 });
  r.player.crit = 0;
  const body = (kind = 'mite', state = 'hunt') => {
    const e = r.spawnEnemy(kind, r.player.x + 5, r.player.z, { state, isMimic: state !== 'civ' });
    e.hp = e.maxHp = 100; e.noDrop = true;
    return e;
  };
  const shoot = (e, damage = 10, type = 'ballistic', options = {}) => {
    r.events.length = 0;
    r.playerHit(e, damage, type, { aimed: true, direct: true, ...options });
    return r.events.filter(e => e.t === 'sfx').map(e => e.name);
  };
  return { r, body, shoot };
}

test('aimed damage confirms a living hostile; automatic, rejected and disguised hits do not identify a target by sound', () => {
  const { r, body, shoot } = range(), e = body();
  assert.deepEqual(shoot(e), ['contact']);
  assert.equal(e.hp, 90);
  assert.ok(r.events.some(e => e.t === 'hitmark'));
  for (const [type, opts] of [['dot', {}], ['summon', {}], ['skill', {area: true}], ['ballistic', {aimed: false}]])
    assert.ok(!shoot(e, 1, type, opts).includes('contact'));
  e.invuln = true;
  assert.ok(!shoot(e).includes('contact'));
  for (const state of ['disguised', 'civ']) assert.ok(!shoot(body('walker', state), 1).includes('contact'));
});

test('armor break, guard and killing blow keep their event sounds without a second contact cue', () => {
  const { body, shoot } = range(), e = body();
  e.plate = 2;
  assert.deepEqual(shoot(e), ['break']);
  assert.deepEqual(shoot(e), ['contact']);
  assert.deepEqual(shoot(e, 200), ['kill']);
  const brute = body('brute'); brute.face = Math.PI;
  assert.deepEqual(shoot(brute, 1), ['clank']);
});

test('a burst starts one local voice, stops before the next eligible receipt, and never queues the rejected hits', () => {
  const a = new AudioSys(), trace = [];
  const param = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  a.master = {}; a.ctx = { state: 'running', currentTime: 0,
    createOscillator: () => ({ frequency: param, connect() {}, start(t) { trace.push(['on', t]); }, stop(t) { trace.push(['off', t]); } }),
    createGain: () => ({ gain: param, connect(n) { assert.equal(n, a.master); } }) };
  for (const origin of [0, .1, 16, 123.4]) {
    trace.length = 0; a.last = {};
    const boundary = Number((origin + .08).toFixed(2));
    for (const t of [origin, origin, origin + .02, boundary - 1e-6, boundary]) {
      a.ctx.currentTime = t; a.play('contact');
    }
    assert.deepEqual(trace.map(v => v[0]), ['on', 'off', 'on', 'off']);
    assert.deepEqual(trace.filter(([op]) => op === 'on').map(([,t]) => t), [origin, boundary]);
    for (let i = 0; i < 4; i += 2) assert.ok(Math.abs(trace[i + 1][1] - trace[i][1] - .055) < 1e-8);
  }
});

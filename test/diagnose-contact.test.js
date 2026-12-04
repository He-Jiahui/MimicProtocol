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

function audioProbe() {
  const a = new AudioSys(), triangles = [], noises = [];
  const param = () => ({
    setValueAtTime(value, time) { this.onset = [value, time]; },
    exponentialRampToValueAtTime(value, time) { this.end = [value, time]; },
  });
  const node = fields => ({ ...fields, connect(output) { this.output = output; } });
  const source = (list, fields) => {
    const s = node({ ...fields, start(t) { this.on = t; }, stop(t) { this.off = t; } });
    list.push(s);
    return s;
  };
  a.master = {};
  a.noiseBuf = {}; // Stand in for the shared noise buffer; exercise its actual playback graph.
  a.ctx = { state: 'running', currentTime: 0,
    createOscillator: () => source(triangles, { frequency: param() }),
    createBufferSource: () => source(noises, {}),
    createBiquadFilter: () => node({ frequency: {}, Q: {} }),
    createGain: () => node({ gain: param() }),
  };
  return { a, triangles, noises };
}

test('a contact burst admits one triangle and one noise together at each 80 ms boundary', () => {
  for (const origin of [0, .1, 16, 123.4]) {
    const { a, triangles, noises } = audioProbe();
    const boundary = Number((origin + .08).toFixed(2));
    for (const t of [origin, origin, origin + .02, boundary - 1e-6, boundary]) {
      a.ctx.currentTime = t; a.play('contact');
    }
    for (const layer of [triangles, noises]) {
      assert.deepEqual(layer.map(s => s.on), [origin, boundary]);
      for (const s of layer) assert.ok(s.off > s.on && s.off <= s.on + .09);
      assert.ok(layer[0].off < boundary);
    }
  }
});

test('contact scatters the whole triangle glide and puts a distance-limited 45 ms noise beneath it', t => {
  for (const [random, pitch, dist] of [[0, .96, 0], [.5, 1, 25], [1 - Number.EPSILON, 1.04, 50]]) {
    const { a, triangles, noises } = audioProbe();
    const rng = t.mock.method(Math, 'random', () => random);
    a.play('contact', dist);
    rng.mock.restore();
    const [tone] = triangles, [noise] = noises;
    const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} vs ${expected}`);
    assert.equal(tone.type, 'triangle');
    near(tone.frequency.onset[0], 820 * pitch);
    near(tone.frequency.end[0], 440 * pitch);
    assert.deepEqual(tone.output.gain.onset, [.055, 0]);
    assert.equal(tone.frequency.end[1], .035);
    near(tone.off, .055);
    assert.equal(tone.output.output, a.master);
    assert.equal(noise.buffer, a.noiseBuf);
    const filter = noise.output, envelope = filter.output;
    assert.equal(filter.type, 'lowpass');
    assert.equal(filter.frequency.value, 260);
    const [peak, start] = envelope.gain.onset;
    assert.equal(start, 0);
    assert.ok(peak > .0008 && peak <= .07 / (1 + dist * dist / 500) + 1e-12);
    assert.deepEqual(envelope.gain.end, [.0008, .045]);
    assert.ok(noise.off >= .045);
    assert.equal(envelope.output, a.master);
  }
});

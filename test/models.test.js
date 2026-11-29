import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { RANGE_RIM } from '../src/render/skill-range.js';
import { Scene } from '../src/render/scene.js';
import { animationFrame, decodePeople, PEOPLE_MESH, PEOPLE_META } from '../src/render/people.js';
import { bakeGrip } from '../src/render/pedestrian-pass.js';
import { WEAR } from '../src/render/wardrobe.js';
import { generateWorld, INST_FLOATS } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url));
const binary = read(PEOPLE_MESH), metadata = JSON.parse(read(PEOPLE_META));
const pack = decodePeople(binary.buffer.slice(binary.byteOffset, binary.byteOffset + binary.byteLength), metadata);
const people = { meta: metadata, grip: bakeGrip(pack) };
const clips = ['Idle', 'Walk', 'Run', 'Wave', 'Interact', 'Death', 'HitRecieve'];

test('the shipped ten outfits index their own vertices and both skeletons contain all seven authored clips', () => {
  assert.deepEqual(metadata.models.map(m => m.name), ['man_casual_2','man_casual_hoodie','man_suit','man_worker','man_punk','woman_casual','woman_formal','woman_suit','woman_worker','woman_punk']);
  assert.equal(metadata.sets.length, 2);
  const indices = new Uint16Array(pack.indices.buffer, pack.indices.byteOffset, metadata.indices.bytes / 2);
  for (const m of metadata.models) assert.ok(indices.subarray(m.first, m.first + m.count).every(i => i < m.verts), m.name);
  for (const set of metadata.sets) {
    assert.deepEqual(Object.keys(set.clips), clips);
    for (const c of Object.values(set.clips)) assert.ok(c.row >= 0 && c.frames > 1 && c.row + c.frames <= metadata.anim.height);
    const death = set.clips.Death, last = death.row + death.frames - 1;
    assert.deepEqual(animationFrame(death, 99), [last, last, 0]);
  }
  assert.ok(people.grip.every(Number.isFinite));
  assert.throws(() => decodePeople(binary.buffer.slice(0, 8), metadata), /Invalid pedestrian mesh pack/);
});

const entity = { id: 1, look: 12, x: 14, z: 26, face: Math.PI / 2, animT: 3, moving: true, state: 'civ' };
function person(s, fields, time = 1, fall = 0) {
  const e = { ...entity, ...fields }, b = s.people;
  b.counts.fill(0); s.ns = 0; s.counts.fill(0); s.by = .75;
  s.drawEnemy(e, time, fall);
  const index = b.counts.findIndex(Boolean);
  assert.equal(b.counts.reduce((a,n) => a+n,0), 1);
  const model = b.meta.models[index], row = b.data[index].slice(0, INST_FLOATS);
  assert.deepEqual([...row.slice(0,3)], [14,.75,26]);
  const animation = Object.entries(b.meta.sets[model.set].clips).find(([, c]) => row[16] >= c.row && row[16] < c.row + c.frames)?.[0];
  return { model: model.name, animation, row };
}

test('civilians and quiet disguises share an outfit, walk cycle and umbrella; fleeing and falling override the prop', () => {
  const s = new Scene({ people }), civ = person(s, {});
  assert.deepEqual(civ, person(s, { state: 'disguised', isMimic: true }));
  assert.equal(civ.animation, 'Walk'); assert.equal(s.counts[WEAR.canopy], 1);
  assert.equal(person(s, { moving: false }).animation, 'Idle');
  assert.equal(person(s, { state: 'flee' }).animation, 'Run'); assert.equal(s.counts[WEAR.canopy], 0);
  assert.equal(person(s, {}, 1, .8).animation, 'Death'); assert.equal(s.counts[WEAR.canopy], 0);
});

test('disguised gestures, hand lights, visible aura, suspicion and passive shimmer keep their conditions', () => {
  const s = new Scene({ people });
  assert.equal(person(s, { lurker: 'assimilate' }).animation, 'Wave'); assert.equal(s.counts[WEAR.canopy], 0);
  assert.equal(person(s, { lurker: 'assimilate', taken: true }).animation, 'Walk');
  assert.equal(person(s, { lurker: 'thief' }, 0).animation, 'Run'); assert.equal(s.ns, 1);
  assert.ok(s.sprites[4] > s.sprites[5] && s.sprites[5] > s.sprites[6], 'amber radio');
  const hand = s.sprites.slice(0,3); assert.ok(hand[1] > .75 && hand[1] < 2.5);
  person(s, { lurker: 'thief', animT: 6 }, 0); assert.notDeepEqual(s.sprites.slice(0,3), hand);
  person(s, { lurker: 'thief' }, .4); assert.equal(s.ns, 0, 'the radio blinks');
  assert.equal(person(s, { lurker: 'ambush', tellT: .2 }).animation, 'Interact'); assert.equal(s.ns, 1);
  person(s, { lurker: 'aura' }); assert.equal(s.ns, 0);
  person(s, { lurker: 'aura', outlineT: 1 });
  const aura = Array.from({length: s.ns}, (_, i) => s.sprites.subarray(i * 12, i * 12 + 12));
  assert.ok(aura.some(c => c[7] === 1 && c[3] === 9), 'the revealed aura keeps its existing edge');
  assert.ok(aura.some(c => c[7] === RANGE_RIM && c[3] === 9 && c[4] > c[5]), 'the revealed aura gains a hostile rim');
  assert.ok(person(s, { state: 'suspicious' }).row[7] > 0);
  assert.ok(Array.from({length: 50}, (_,i) => person(s,{ state: 'disguised', isMimic: true, shimmer: 1 }, i/9).row[7]).some(k => k > 0));
});

test('hub staff wear named uniforms and clinic patients keep their pale tint', () => {
  const s = new Scene({ people }), hub = generateWorld(1, { hub: true });
  const staff = [...hub.pois.filter(p => p.type === 'station'), ...hub.hubData.staff]; assert.equal(staff.length, 8);
  for (const p of staff) {
    const { model, row } = person(s, { look: p.look, outfit: p.outfit, uniform: p.uniform });
    assert.equal(model, p.outfit); assert.deepEqual(row.slice(12,15), Float32Array.from(p.uniform));
    assert.equal(s.counts[WEAR.canopy], 0);
  }
  const gown = person(s,{ state: 'patient', patient: true });
  assert.deepEqual(gown.row.slice(12,15), Float32Array.of(.62,.74,.72));
});

test('enabling pedestrian meshes leaves the operator geometry identical', () => {
  const r = new Raid({ world: generateWorld(1, { annex: true }), seed: 1, mode: 'sandbox' });
  const a = new Scene({}), b = new Scene({ people });
  for (const s of [a,b]) s.drawPlayer(r, 1, {});
  assert.ok(a.counts[WEAR.carrier] > 0); assert.deepEqual(a.counts,b.counts);
  assert.ok(!b.people.counts.some(Boolean));
  for (let i=0; i<a.counts.length; i++) assert.deepEqual(a.dyn[i].subarray(0,a.counts[i]*INST_FLOATS), b.dyn[i].subarray(0,b.counts[i]*INST_FLOATS));
});

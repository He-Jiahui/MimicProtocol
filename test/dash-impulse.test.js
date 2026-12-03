import { contactMotion } from '../src/sim/contact-motion.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { heightYard, heightYardEdges } from '../src/sim/height.js';
import { castSkill } from '../src/sim/skills.js';
import { applyImpulse, launchBurst } from '../src/sim/planar-motion.js';

const room = generateWorld(192, { annex: true });
room.fillRect(45, 60, 159, 139, 0);
const input = { mx: 1, mz: 0, aimX: 110, aimZ: 100 };
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-8, `${a} vs ${b}`);
function setup(classId, world = room) {
  const r = new Raid({ world, classId, mode: 'sandbox' });
  Object.assign(r.player, { x: 100, z: 100, face: 0 });
  r.world.place(r.player);
  return r;
}

// Compare production casts with the pre-change authored distances, gameplay
// clocks and direction (independent of how the motion helper stores them).
for (const [kit, distance, duration, cd, iframes] of [
  ['rifleman',5,.26,5,.30], ['blade',6,.18,4,.28], ['summoner',4,.22,5,.24],
  ['seamwright',4,.20,4,.23], ['surveyor',5,.24,4,.25], ['toxic',5,.30,5,.22],
]) test(`${kit}: one S impulse lands at the authored distance on fine and coarse clocks`, () => {
  for (const dt of [1/60, .073, .4]) {
    const r = setup(kit), p = r.player;
    castSkill(r, 's', input);
    const move = p.dash;
    assert.deepEqual([p.x, p.z, p.cd.s, p.iframes], [100, 100, cd, iframes]);
    near(move.px, distance / duration); near(move.pz, 0);
    let ticks = 0;
    while (p.dash && ticks++ < 32) r.movePlayer(dt, input, 0);
    assert.equal(ticks, Math.ceil(duration / dt)); assert.equal(p.dash, null);
    near(p.x, 100 + distance); near(p.z, 100);
    assert.deepEqual([move.px, move.pz, move.t], [0, 0, 0]);
    r.movePlayer(1, input, 0); near(p.x, 100 + distance);
  }
});

test('a second physical impulse changes the live trajectory by J/m; velocity is derived', () => {
  const r = setup('rifleman'), p = r.player;
  // A 2-unit calibration body, 3:4 heading: |J|=2*5/.5=20.
  const b = p.dash = launchBurst(3, 4, 5, .5, 2);
  assert.deepEqual([b.px, b.pz], [12, 16]);
  assert.throws(() => { b.vx = 77; }, TypeError);
  r.movePlayer(.1, input, 0); near(p.x, 100.6); near(p.z, 100.8);
  applyImpulse(b, -4, 6);
  assert.deepEqual([b.px, b.pz, b.vx, b.vz], [8, 22, 4, 11]);
  r.movePlayer(.2, input, 0); near(p.x, 101.4); near(p.z, 103);
});

test('a real roll coasts with a perpendicular shove that survives the foot plant', () => {
  const r = setup('rifleman'), p = r.player;
  p.stillT = 3;
  castSkill(r, 's', input);
  r.movePlayer(.13, input, 0); near(p.x, 102.5); near(p.z, 100); near(p.stillT, 0);
  p.shove = [contactMotion(0, 1, 1.44)];
  r.movePlayer(.13, input, 0); near(p.x, 105); near(p.z, 101.1375);
  assert.equal(p.dash, null);
  r.movePlayer(.2, input, 0); near(p.x, 105); near(p.z, 101.44);
  assert.equal(p.shove, null);
});

test('a single coarse burst step resolves a wall before path and landing callbacks', () => {
  const r = setup('blade'), p = r.player, seen = [];
  r.world.fillRect(102, 98, 103, 103, 1);
  r.startDash(1,0,6,.18,0, () => seen.push(['end',p.x]), () => seen.push(['step',p.x]));
  r.movePlayer(.3, input, 0); r.movePlayer(.3, input, 0);
  assert.ok(seen.length > 2 && seen.slice(0,-1).every(([phase,x]) => phase === 'step' && x <= 102-p.r + 1e-8));
  assert.equal(seen.at(-1)[0], 'end'); near(seen.at(-1)[1], 102-p.r);
});

test('crossing the drop lip cancels the remaining dash and landing; ordinary gravity takes over', () => {
  const w = generateWorld(7, { annex: true });
  w.fillRect(41,61,159,139,0); const y = heightYard(w,100,80); heightYardEdges(w,100,80);
  const r = setup('rifleman', w), p = r.player;
  p.x = y.drop.x - 2; p.z = y.drop.z; r.world.place(p);
  r.startDash(1,0,5,.26,0, () => assert.fail('a fall cannot land the skill'));
  r.movePlayer(.3, input, 0); assert.equal(p.dash, null); assert.equal(p.air.m, 4);
  const { x, fy } = p; r.updatePlayer(.1, input);
  near(p.x,x); assert.ok(p.fy < fy && p.air.speed > 0);
});

test('Lunge hits a crossed body once and never strikes from beyond the sealed arena', () => {
  for (const sealed of [false,true]) {
    const r = setup('blade'), p = r.player; p.crit = 0;
    r.bossArena = { x:100, z:100, hx:1.6, hz:8, sealed };
    const mid = r.spawnEnemy('dummy',103,100), end = r.spawnEnemy('dummy',106,100);
    for (const e of [mid,end]) e.hp = e.maxHp = 1000;
    castSkill(r,'s',input); r.movePlayer(.18,input,0);
    near(p.x,sealed ? 101 : 106);
    assert.deepEqual([mid.hp,end.hp],sealed ? [1000,1000] : [970,970]);
  }
});

test('landing samples only the concurrent part of a longer shove', () => {
  const r = setup('rifleman'), p = r.player;
  let at;
  p.shove = [contactMotion(0, 1, 1.44), contactMotion(0, -1, .48)];
  r.startDash(1,0,5,.12,0,() => { at = p.z; });
  r.movePlayer(.4,input,0); near(at,100.72); near(p.z,100.96);
});

test('a long frame sweeps the combined burst and contact array up to a wall or a descent lip', () => {
  for (const obstruction of ['wall', 'lip']) {
    const w = generateWorld(7, { annex: true });
    w.fillRect(41,61,159,139,0);
    const r = setup('rifleman', w), p = r.player, world = r.world;
    if (obstruction === 'lip') {
      const yard = heightYard(world,100,80); heightYardEdges(world,100,80);
      p.x = yard.drop.x - 2; p.z = yard.drop.z; world.place(p);
    } else world.fillRect(102,98,103,103,1);
    let landed = 0;
    r.startDash(1,0,1,.18,0,() => landed++);
    p.shove = [contactMotion(1,0,4), contactMotion(1,0,2)];
    r.movePlayer(.5,input,0);
    assert.equal(p.shove,null); assert.equal(p.dash,null);
    if (obstruction === 'wall') { near(p.x,102-p.r); assert.equal(landed,1); }
    else { assert.equal(p.air.m,4); assert.equal(landed,0); }
  }
});

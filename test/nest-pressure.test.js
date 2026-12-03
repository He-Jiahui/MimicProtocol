import test from 'node:test';
import { operationFixture } from './operation-fixture.js';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { completeJob, jobOf, exitInfo, JOB } from '../src/sim/jobs.js';
import { TRACE_SECONDS, lateStreet } from '../src/sim/pressure.js';
import { spindleFix } from '../src/sim/nest.js';
import { routeTargets } from '../src/sim/route.js';
import { swing, startBoss } from '../src/sim/boss.js';
import { layEgg, throwWeb, webVisible, spitFan, castRush, BROOD } from '../src/sim/brood.js';

const city = generateWorld(20261125), idle = { mx: 0, mz: 0, aimX: 0, aimZ: 0 }, dt = 1 / 60;
const raid = () => { const r = new Raid({ world: city, seed: 31, lair: false }); r.autoPick = true; r.player.invuln = true; return r; };
const run = (r, s, cmd = {}) => { for (let i = 0; i < Math.ceil(s / dt); i++) stepRaid(r, dt, { ...idle, ...cmd }); };
// E is pressed, never held (interact.js): a fresh press, and two presses for a confirmation.
const press = (r) => { stepRaid(r, dt, { ...idle }); stepRaid(r, dt, { ...idle, interact: true }); };
const confirm = (r) => { press(r); press(r); stepRaid(r, dt, idle); };
const at = (r, q) => { Object.assign(r.player, { x: q.x, z: q.z }); r.world.place(r.player); };
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, `${x} vs ${y}`);
function encounter() {
  const r = new Raid({ world: city, mode: 'sandbox' }), A = city.boss;
  at(r, { x: A.x, z: A.z + 6 }); startBoss(r);
  const B = r.boss; B.e.invuln = false; B.intro = 0; B.atkT = B.addT = B.loomT = B.poiseCd = 999;
  B.e.speed = 0; r.autoPick = true; return { r, B, e: B.e, p: r.player, A };
}
test('Backtrace stacks once per field job, marked contract and collected prize; two traces call elite watch', () => {
  const r = raid(), j = jobOf(r, 'escort'), time = r.raidTime, base = r.eliteShare(1);
  j.state = 'active'; completeJob(r, j, 3); completeJob(r, j, 3);
  assert.equal(r.pressT, TRACE_SECONDS); assert.equal(r.traces.size, 1); assert.equal(r.eliteShare(1), base);
  r.progress('elites', 2); r.progress('elites'); near(r.eliteShare(1), base + 0.1);
  const titan = r.spawnEnemy('titan', r.player.x, r.player.z); r.killEnemy(titan);
  assert.equal(r.pressT, 150, 'dropping the prize has no cost'); r.updatePickups(0.5); r.updatePickups(0.5);
  assert.equal(r.pressT, 225); assert.equal(r.raidTime, time);
  assert.equal(r.events.filter((ev) => ev.title === 'BACKTRACE LEVY').length, 3);
  r.updateDirector(0); near(r.threat.heat, 3.75);
  const fresh = raid(); fresh.pressT = 539; assert.equal(lateStreet(fresh), false); fresh.pressT++; assert.equal(lateStreet(fresh), true);
});
test('a flat van battery fails the assignment; a separately completed dispatch contract still opens Shelter', () => {
  const r = raid(), j = jobOf(r, 'van'); at(r, { x: j.x - j.dz * 2.6, z: j.z + j.dx * 2.6 }); run(r, 0.3); press(r);
  assert.equal(j.state, 'active'); j.t = JOB.VAN_LIMIT - dt; run(r, 0.2);
  assert.equal(j.state, 'failed'); assert.equal(j.stars, 0); assert.equal(exitInfo(r, city.extractions[0]).open, false);
  r.progress('intel'); assert.equal(exitInfo(r, city.extractions[0]).open, true);
});
test('Threefold Return: three distinct fittings must be brought to the threshold, then the awakened encounter is separate', () => {
  const r = raid(), N = r.nest, G = city.boss.gate;
  assert.equal(routeTargets(r).filter((t) => t.kind === 'spindle').length, 3);
  at(r, N.threshold); run(r, 3.5, { interact: true }); assert.equal(r.boss, null); assert.equal(r.world.isFree(G.x, G.z), false);
  for (const s of N.sites) { at(r, s); press(r); run(r, 2.6); }
  assert.equal(N.fittings.size, 3); assert.ok(N.sites.every((s) => s.bearing === null)); assert.equal(N.opened, null);
  at(r, N.threshold); confirm(r); run(r, 3.2); assert.equal(N.opened, 'rite'); assert.ok(r.world.isFree(G.x, G.z)); assert.equal(r.boss, null);
  at(r, N.gate); confirm(r); run(r, 3.2); assert.ok(r.boss.active);
});
test('three Null Spindles sweep independently: one or repeated bearings cannot open the seal; a crossing fix can', () => {
  const r = raid(), N = r.nest;
  for (const [i, s] of N.sites.entries()) {
    at(r, s); r.player.face = Math.atan2(N.gate.z - s.z, N.gate.x - s.x) + 0.5; r.doScan(); run(r, 0.3);
    assert.ok(s.sweep && s.sweep.travel > 0); run(r, 1.8);
    assert.ok(Number.isFinite(s.bearing)); if (i < 2) { r.doScan(); run(r, 2.1); assert.equal(N.opened, null); }
  }
  assert.equal(N.fittings.size, 0); assert.equal(N.opened, 'fix'); near(N.fix.x, N.gate.x); near(N.fix.z, N.gate.z);
  const bad = N.sites.map((s) => ({ ...s })); bad[2].bearing += Math.PI; assert.equal(spindleFix(bad), null);
  at(r, N.gate); confirm(r); run(r, 3.1); assert.ok(r.boss.active);
});
test('Bridle Eggs strengthen revealed bodies nearby, restore their stats when shot, and hatch if spared', () => {
  const { r, B } = encounter(); layEgg(r, B); const egg = B.eggs[0];
  const h = r.spawnEnemy('walker', egg.x, egg.z), human = r.spawnEnemy('walker', egg.x, egg.z, { state: 'disguised' });
  const [d, speed] = [h.dmg, h.speed]; run(r, dt); assert.equal(h.broodLink, egg); assert.ok(!human.broodLink);
  near(h.speed, speed * 1.22); near(h.dmg, d * 1.2); near(r.damageEnemy(h, 10), 7.5);
  r.damageEnemy(egg, 100); assert.ok(!h.broodLink); near(h.speed, speed); near(h.dmg, d);
  layEgg(r, B); run(r, BROOD.incubation - 0.1); assert.equal(r.enemies.filter((e) => e.kind === 'skitter').length, 0);
  run(r, 0.2); assert.equal(r.enemies.filter((e) => e.kind === 'skitter').length, 2);
});
test('ground silk warns before contact, hides, reappears briefly on scan and roots without locking the gun', () => {
  const { r, B, p } = encounter(); throwWeb(r, B); const w = B.webs[0];
  run(r, 0.8); assert.ok(webVisible(w) && !p.webT); at(r, { x: w.x + 5, z: w.z }); run(r, 5);
  assert.ok(!webVisible(w)); r.doScan(); assert.ok(webVisible(w)); run(r, BROOD.scan + 0.1); assert.ok(!webVisible(w));
  at(r, w); run(r, dt); assert.ok(p.webT > 0); const x = p.x;
  run(r, 0.25, { mx: 1, m1: true, dodge: true }); near(p.x, x); assert.ok(p.cd.m1 > 0 && !p.dash); run(r, 1, { mx: 1 }); assert.ok(p.x > x);
});
test('cutting a hanging load with an aimed round cancels the slam and exposes the Matron', () => {
  const { r, B, e, p, A } = encounter(); at(r, { x: A.x + 16, z: A.z + 5 }); assert.ok(swing(r, B));
  const S = B.swing, sac = S.loads[0]; assert.ok(sac.ay > 3 && r.areas.some((a) => a.r === 2.6)); run(r, S.lead + 0.18);
  assert.ok(e.untargetable); assert.equal(r.damageEnemy(e, 99), 0);
  at(r, { x: sac.x - 3, z: sac.z }); r.lastInput = { aimX: sac.x, aimZ: sac.z, aimY: r.aimHeightOf(sac), aimLine: true };
  r.fireBullet(p.x, p.z, 1, 0, { dmg: 50, speed: 35, range: 8 });
  run(r, 0.2); assert.ok(sac.dead && !e.untargetable && e.staggerT > 0); near(r.damageEnemy(e, 10), 15);
  at(r, { x: S.x1, z: S.z1 }); const hp = p.hp; run(r, 1.5); near(p.hp, hp);
});
test('Reel Run locks a lane before moving; splatter doses stack, numb the gun and leave persistent pools', () => {
  const { r, B, p, e } = encounter(); e.x = city.boss.x; e.z = city.boss.z; at(r, { x: e.x + 7, z: e.z });
  assert.ok(castRush(r, B)); const mark = r.areas.find((a) => a.lane); assert.ok(mark && mark.life >= 1); const hp = p.hp;
  run(r, 1); near(p.hp, hp); run(r, 1.3); assert.ok(p.hp < hp);
  spitFan(r, B); assert.equal(r.areas.filter((a) => a.kind === 'tele').length, 3);
  run(r, 1.24); assert.ok(p.vNumbT > 0 && p.vDrain >= 1); run(r, 0.55); assert.ok(p.vDrain > 1 && p.vSusT > 0);
  assert.ok(r.areas.some((a) => a.venom && a.life >= 15)); p.cd.m1 = 1; run(r, 0.5); near(p.cd.m1, 0.65);
});
test('a ruptured cyst marks a wide blast first; its direct dose follows contact and bypasses nobody who left', () => {
  for (const stay of [true, false]) {
    const { r, p, e, A, B } = encounter(); e.hp = e.maxHp * 0.69; run(r, 3.2);
    assert.equal(B.phase, 2); const cyst = B.cysts[0]; at(r, cyst); r.damageEnemy(cyst, 999);
    const warning = r.areas.find((a) => a.r === 8); assert.ok(warning && warning.life >= 1.6);
    const hp = p.hp; if (!stay) at(r, A); run(r, 1); near(p.hp, hp); assert.equal(p.vDrain, 0);
    run(r, 0.7); assert.equal(p.hp < hp, stay); assert.equal(p.vDrain > 0, stay);
  }
});

test('a stripped fitting switches from E to the independent scan sweep during pulse cooldown', () => {
  const r=raid(), site=r.nest.sites[0], {paint}=operationFixture();
  at(r,site); r.updateInteract(0,{}); assert.equal(r.prompt.type,'fitting');
  assert.equal(paint(r).scanMarkHint.html,'','collecting the fitting still owns E');
  press(r); run(r,2.6); assert.ok(site.taken); assert.equal(r.prompt.ok,false);
  r.player.cd.scan=10; assert.ok(paint(r).scanMarkHint.html.includes(site.name));
  r.doScan(); assert.ok(site.sweep); assert.equal(r.player.cd.scan,10);
  const started = paint(r); assert.equal(started.scanMarkHint.html,'');
  assert.equal(started.prompt.class,'hidden','the spent fitting must not ask for another scan during the sweep');
  run(r,2.1); assert.ok(Number.isFinite(site.bearing)); assert.equal(paint(r).scanMarkHint.html,'');
});

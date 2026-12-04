// Headless checks for the simulation. Each test names the acceptance row of the
// design documents it exercises (docs/designs). Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, reachable, reachNear, requiredPlaces } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { PUSH_OPEN, FORCE_TIME, openDoor } from '../src/sim/doors.js';
import { CONTAINER_KINDS, containerPrompt } from '../src/sim/containers.js';
import { findRoute, routeTargets, setRoute, cycleRoute, routeAhead, ROUTE_EVERY } from '../src/sim/route.js';
import { t } from '../src/i18n/index.js';
import { openNest } from '../src/sim/nest.js';
import { makeTutorial } from '../src/sim/tutorial.js';
import { Rng } from '../src/core/rng.js';
import { ZONES, ITEMS, ITEM_IDS, ENEMIES, ASPECTS, SLOTS, AUTO_CAP, ENEMY_HP, ENEMY_DMG, GEAR_AFFIX_IDS, stackStat, itemRarityWeights, enhanceCost, HOSTILE_CAP, SUMMON_CAP, RAID_SECONDS, SCAN_RANGE } from '../src/sim/data.js';
import { grade, baseOffers } from '../src/sim/accessory-draft.js';
import { rollGear, gearStats, starterItem } from '../src/sim/loot.js';
import * as P from '../src/sim/profile.js';
import { makeBot } from './bot.js';
import { castSkill, witherCloudArea } from '../src/sim/skills.js';
import { CLASS_RESOURCE, SUMMON_SHOTS } from '../src/sim/skill-data.js';

const SEED = 20261125;
const city = generateWorld(SEED);
const annex = generateWorld(SEED, { annex: true });
// A point out in the district: on the avenue just north of the Shelter.
const OUT = city.resolveCircle({ x: city.insertion.x, z: city.insertion.z - 60 }, 1);
const DT = 1 / 60;
const idle = { mx: 0, mz: 0, aimX: 0, aimZ: 0, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false };
const sandbox = (o = {}) => { const r = new Raid({ world: city, seed: 5, mode: 'sandbox', ...o }); r.player.crit = 0; return r; };
const run = (raid, seconds, input = idle) => { for (let i = 0; i < seconds * 60 && !raid.over; i++) stepRaid(raid, DT, typeof input === 'function' ? input(raid, DT) : input); };
// Two presses of E, released between: what a confirmation takes (interact.js).
const confirm = (raid) => { for (const interact of [true, false, true, false]) stepRaid(raid, DT, { ...idle, interact }); };
const near = (actual, expected, msg = '') => assert.ok(Math.abs(actual - expected) < 1e-6, `${msg} ${actual} vs ${expected}`);
const geared = (o, extra = {}) => { const r = new Raid({ world: city, seed: 5, mode: 'sandbox', gear: { ...gearStats(null), ...o }, ...extra }); r.player.crit = 0; return r; };
const bag = (raid, dx = 3) => { const e = raid.spawnEnemy('dummy', raid.player.x + dx, raid.player.z); e.hp = e.maxHp = 1e6; return e; };
function hash(raid) {
  let h = 2166136261;
  const mix = (v) => { h = Math.imul(h ^ Math.round(v * 1000), 16777619) >>> 0; };
  const p = raid.player;
  mix(p.x); mix(p.z); mix(p.hp); mix(p.credits); mix(raid.kills); mix(raid.enemies.length);
  for (const e of raid.enemies) { mix(e.x); mix(e.z); mix(e.hp); }
  return h;
}

test('world: generation is a pure function of the seed (10-A, 13 section 7)', () => {
  const again = generateWorld(SEED);
  assert.deepEqual(again.zone, city.zone);
  assert.equal(again.instances, city.instances);
  let diff = 0;
  for (let s = 0; s < city.shapes.length; s++) for (let i = 0; i < city.shapes[s].data.length; i += 97) if (again.shapes[s].data[i] !== city.shapes[s].data[i]) diff++;
  for (let i = 0; i < city.grid.length; i += 211) if (again.grid[i] !== city.grid[i] || again.surface[i] !== city.surface[i]) diff++;
  assert.equal(diff, 0);
  assert.notDeepEqual(generateWorld(SEED + 1).zone, city.zone);
});

test('world: 500 m district with four extraction points spread across it (17-A-01)', () => {
  assert.equal(city.size, 500);
  assert.equal(city.extractions.filter(Boolean).length, 4);
  const far = Math.max(...city.extractions.map((e) => Math.hypot(e.x - city.insertion.x, e.z - city.insertion.z)));
  // Straight-line distance; the walking route through the street network is longer.
  assert.ok(far >= 300, `farthest extraction is ${far.toFixed(0)} m away`);
  const ex = city.extractions;
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) assert.ok(Math.hypot(ex[i].x - ex[j].x, ex[i].z - ex[j].z) > 80, 'extraction points are spread out');
  for (const e of city.extractions) assert.ok(city.reach[Math.floor(e.z) * city.size + Math.floor(e.x)], `${e.name} is reachable on foot`);
  const gate = city.pois.find((k) => k.type === 'boss');
  assert.ok(gate && city.reach[Math.floor(gate.z) * city.size + Math.floor(gate.x)], 'the boss gate is reachable');
  // With every locked door, jammed shutter and dead lift shut, the places a raid needs stay open (64 package 6).
  const sealed = reachable(city, (d) => d.kind === 'closed'), need = requiredPlaces(city);
  assert.ok(need.filter((p) => p.type === 'broker').length >= 2 && need.some((p) => p.type === 'nest'));
  for (const p of need) assert.ok(reachNear(city, sealed, p.x, p.z, p.type === 'nest' ? p.r : 2), `${p.name || p.type} is reachable with every hard door shut`);
  // The Matron's home is the Reliquary works: a 60 m by 32 m winding hall with eight drum stands.
  assert.ok(city.boss.hx === 30 && city.boss.hz === 16 && city.boss.pillars.length === 8 && city.boss.landings.length === 6);
  assert.ok(city.zoneAt(city.extractions[0].x, city.extractions[0].z) <= 1);
  for (const e of city.extractions.slice(1)) assert.ok(e.zone >= 1, 'the other exits are out in the district');
  assert.ok(city.boss && city.zoneAt(city.boss.x, city.boss.z) >= 2);
  assert.ok(city.circleFree(city.insertion.x, city.insertion.z, 0.5));
  assert.ok(city.containers.filter((c) => c.indoor).length >= 40 * 2, 'at least 40 enterable buildings');
});

test('world: zone shares near targets and neighbours differ by one level (17-A-05)', () => {
  const share = [0, 0, 0, 0, 0], n = city.n;
  for (const z of city.zone) share[z] += 100 / (n * n);
  // The Shelter is a single block; the rest follows the 36/31/21/10 split as closely as 24 blocks allow.
  assert.ok(Math.abs(share[0] - 100 / (n * n)) < 0.01, `Z0 share ${share[0].toFixed(2)}%`);
  const target = [0, 36, 31, 21, 10];
  for (let i = 1; i < 5; i++) assert.ok(Math.abs(share[i] - target[i]) <= 9, `Z${i} share ${share[i].toFixed(1)}%`);
  const sb = city.blockIndex(city.insertion.x, city.insertion.z);
  assert.equal(city.blocks[sb].containers.length, 0, 'no containers in the Shelter');
  assert.ok(city.blocks[sb].pois.every((p) => p.type === 'broker'), 'no caches in the Shelter');
  for (let bz = 0; bz < n; bz++) for (let bx = 0; bx < n - 1; bx++) assert.ok(Math.abs(city.zone[bz * n + bx] - city.zone[bz * n + bx + 1]) <= 1);
  for (let bz = 0; bz < n - 1; bz++) for (let bx = 0; bx < n; bx++) assert.ok(Math.abs(city.zone[bz * n + bx] - city.zone[(bz + 1) * n + bx]) <= 1);
});

test('sim: same seed and scripted inputs give the same state hash (13-A-01, 13-A-02)', () => {
  const play = () => {
    const raid = new Raid({ world: city, seed: 42, classId: 'rifleman', tier: 1 });
    const bot = makeBot({ goal: [OUT, { x: OUT.x, z: 250 }] });
    const out = [];
    for (let i = 0; i < 60 * 90; i++) { stepRaid(raid, DT, bot(raid, DT)); raid.events.length = 0; if (i % 600 === 599) out.push(hash(raid)); }
    return out;
  };
  const actual = play();
  assert.deepEqual(actual, play());
  // Nine ten-second checkpoints from e86d7a93, before contact metadata existed.
  assert.deepEqual(actual, [2041161330, 1998266951, 2902556651, 2216543445, 2540151355,
    2322153285, 2715655301, 2773781470, 1725830893]);
});

test('C1 describes guarded contact before the HP floor and identifies the damaged body', () => {
  const r = sandbox(), e = r.spawnEnemy('brute', r.player.x + 3, r.player.z, { state: 'hunt' });
  e.face = 0; e.hp = e.maxHp = 1000; e.hpFloor = 999;
  r.playerHit(e, 20, 'skill', { source: 'test', fx: e.x + 3, fz: e.z + 4, m2: true, noProc: true });
  const hit = r.events.find(v => v.t === 'hit'), mark = r.events.find(v => v.t === 'hitmark');
  assert.equal(hit.id, e.id); near(hit.dx, -.6); near(hit.dz, -.8); near(hit.frac, .006);
  assert.equal(hit.heavy, true); assert.equal(hit.type, 'skill'); assert.equal(hit.m2, true); assert.equal(hit.proc, true);
  assert.deepEqual(mark, { t: 'hitmark', kill: false, crit: false, id: e.id, type: 'skill', m2: true, proc: true, source: 'test', finisher: false });
  const dmg = r.events.find(v => v.t === 'dmg'); assert.equal(dmg.amount, 1); assert.equal(dmg.id, e.id); assert.equal(dmg.guard, true);
  r.events.length = 0; e.hpFloor = 0; r.playerHit(e, 2, 'dot');
  assert.ok(r.events.some(v => v.t === 'dmg' && v.dot && v.id === e.id)); assert.ok(!r.events.some(v => v.t === 'hit' || v.t === 'hitmark'));
});

test('only the third Three-Strike contact marks a finisher', () => {
  const r = sandbox({ classId: 'blade' }), p = r.player, e = bag(r, 1); p.face = 0;
  for (const finisher of [false, false, true]) {
    r.events.length = 0; castSkill(r, 'm1', { ...idle, aimX: e.x, aimZ: e.z });
    const mark = r.events.find(v => v.t === 'hitmark' && v.id === e.id);
    assert.equal(mark?.source, 'Three-Strike Combo'); assert.equal(mark.finisher, finisher);
  }
});

test('clock: curfew at 02:00 after 30 minutes of raid clock (17-A-02)', () => {
  const raid = new Raid({ world: city, seed: 3, clockScale: 60 });
  raid.player.invuln = true;
  run(raid, RAID_SECONDS / 60 - 1);
  assert.equal(raid.over, false);
  assert.ok(raid.clock > 25.5 && raid.band === 3);
  run(raid, 2);
  assert.equal(raid.result.outcome, 'curfew');
  assert.equal(raid.result.bonus, 0);
});

test('night: the same Z1 encounter at NL 0 and NL 1 (17-A-03)', () => {
  const raid = sandbox();
  const z1 = city.containers.find((c) => c.zone === 1);
  raid.nl = 0;
  const a = raid.spawnEnemy('walker', z1.x, z1.z);
  const share0 = raid.eliteShare(1);
  raid.nl = 1;
  const b = raid.spawnEnemy('walker', z1.x, z1.z);
  assert.ok(Math.abs(b.maxHp / a.maxHp - 1.6) < 1e-9);
  assert.ok(Math.abs(b.dmg / a.dmg - 1.4) < 1e-9);
  assert.ok(Math.abs(share0 - 0.03) < 1e-9 && Math.abs(raid.eliteShare(1) - 0.15) < 1e-9);
});

test('elites: one affix at NL 0, up to two at NL 1 (18-A-04)', () => {
  const raid = sandbox();
  raid.nl = 0;
  for (let i = 0; i < 50; i++) assert.equal(raid.rollAffixes().length, 1);
  raid.nl = 1;
  const counts = new Set();
  for (let i = 0; i < 200; i++) counts.add(raid.rollAffixes().length);
  assert.deepEqual([...counts].sort(), [1, 2]);
});

test('extraction bonus: Z4 at 02:00 pays V x 0.45, Z1 at dusk V x 0.05 (19-A-02)', () => {
  const bonus = (zmax, nl) => {
    const raid = sandbox();
    raid.player.inv.push({ kind: 'loot', name: 'x', value: 1000 });
    raid.zmax = zmax; raid.nl = nl;
    raid.finish('extracted');
    return raid.result.bonus;
  };
  assert.equal(bonus(4, 1), 450);
  assert.equal(bonus(1, 0), 50);
});

test('death brings no cargo home by itself: the two-item secure case is gone (62, 64)', () => {
  const raid = sandbox();
  for (const v of [10, 500, 30, 200]) raid.player.inv.push({ kind: 'loot', name: `v${v}`, value: v });
  raid.samples = 3;
  raid.finish('dead');
  assert.deepEqual(raid.result.inv, []);
  assert.deepEqual(raid.result.cargo.map((i) => i.value), [10, 500, 30, 200], 'the carried cargo is frozen for a drone');
  assert.equal(raid.result.lost, 4);
  assert.equal(raid.result.samples, 0);
});

test('a high-level Cadence Spring grants no permanent attack speed', () => {
  const r=sandbox();r.giveItem('cadence_spring',true,20);
  near(r.player.aspd,1); assert.equal(r.player.items.cadence_spring,20);
});

test('items: rarity shares at Q 1 and Q 5.2 (18-A-06)', () => {
  const shares = (Q) => {
    const rng = new Rng(9), c = { 0: 0, 1: 0, 3: 0 };
    for (let i = 0; i < 10000; i++) c[grade(rng,Q,0)]++;
    return [c[0] / 100, c[1] / 100, c[3] / 100];
  };
  const a = shares(1), b = shares(5.2);
  assert.ok(Math.abs(a[0] - 70) < 2 && Math.abs(a[1] - 25) < 2 && Math.abs(a[2] - 5) < 1.5, a.join('/'));
  assert.ok(Math.abs(b[0] - 27) < 3 && Math.abs(b[1] - 50) < 3 && Math.abs(b[2] - 23) < 3, b.join('/'));
  const w = itemRarityWeights(1);
  assert.deepEqual(w, [70, 25, 5]);
});

test('rifleman: M2 spends Suppression and each Suppressed body bursts, in place of the ricochet (18-A-02, 64 Package 2)', () => {
  const raid = sandbox();
  const p = raid.player;
  const a = raid.spawnEnemy('dummy', p.x + 8, p.z); a.hp = a.maxHp = 1000;
  const b = raid.spawnEnemy('dummy', p.x + 9, p.z + 2); b.hp = b.maxHp = 1000;      // 2.2 m from a, off the line
  const far = raid.spawnEnemy('dummy', p.x + 14, p.z + 6); far.hp = far.maxHp = 1000; // where the ricochet went
  const civ = raid.spawnEnemy('walker', p.x + 7, p.z - 2, { state: 'civ', isMimic: false }); civ.waitT = 1e9;
  a.st.supp = 3; a.st.suppT = 4;
  run(raid, 0.1, { ...idle, aimX: a.x, aimZ: a.z, m2: true });
  assert.equal(a.st.supp, 0, 'stacks are spent');
  near(1000 - a.hp, 46 * 1.75, 'the line hit');
  near(1000 - b.hp, 20 * (1 + 0.25 * 3), 'the burst');
  assert.equal(far.hp, 1000, 'no ricochet');
  assert.equal(civ.hp, civ.maxHp, 'the burst never touches a human-looking figure');
  assert.equal(raid.lastM2.bursts, 1);
  near(p.cd.m2, 5 - 0.1 + 1 / 60, 'M2 cools for 5 s and costs nothing');
});

test('rifleman: landed rounds load cells; a press during the cooldown spends one (64 Package 2)', () => {
  const raid = sandbox(), p = raid.player;
  const e = bag(raid, 6);
  run(raid, 0.75, { ...idle, aimX: e.x, aimZ: e.z, m1: true });
  assert.equal(p.cellProg, 6, 'two bursts of three landed rounds');
  // Splash and Barrage rounds do not count; 24 landed rounds load one cell.
  raid.fireBullet(p.x + 1, p.z, 1, 0, { dmg: 1 });
  run(raid, 0.2);
  assert.equal(p.cellProg, 6);
  raid.cellRounds(18);
  assert.deepEqual([p.cells, p.cellProg], [1, 0]);
  raid.cellRounds(24 * 5);
  assert.deepEqual([p.cells, p.cellProg], [6, 0], 'six cells at most');
  run(raid, 1 / 60, { ...idle, aimX: e.x, aimZ: e.z, m2: true });
  const cd = p.cd.m2, hp = e.hp;
  assert.ok(cd > 4.9 && p.cells === 6, 'the first press fires off cooldown');
  run(raid, 0.2, { ...idle, aimX: e.x, aimZ: e.z, m2: true });
  assert.equal(p.cells, 6, 'holding the button spends nothing');
  run(raid, 1 / 60, { ...idle, aimX: e.x, aimZ: e.z });
  run(raid, 1 / 60, { ...idle, aimX: e.x, aimZ: e.z, m2: true });
  assert.equal(p.cells, 5, 'a fresh press while it cools spends a cell');
  near(hp - e.hp, 46, 'and fires at once');
  near(p.cd.m2, cd - 14 / 60, 'the cooldown keeps running');
  assert.equal(p.cellShots, 1);
});

test('rifleman: all cells scale direct Barrage rounds; only six paint the final visible cone', () => {
  for (const cells of [0,1,3,5,6]) {
    const r=sandbox(), p=r.player, a=bag(r,5), side=r.spawnEnemy('dummy',p.x+5,p.z+2.5);
    p.cells=cells; const aim={...idle,aimX:a.x,aimZ:a.z};
    run(r,DT,{...aim,ult:true}); assert.equal(p.cells,0); assert.equal(p.cd.r,24);
    run(r,DT,aim); near(r.projectiles[0].dmg,11*(1+0.1*cells));
    run(r,4.1,aim); near(side.hp,side.maxHp,'no neighbor burst');
    assert.equal(side.st.supp,Number(cells===6)); assert.equal(p.cellProg,0);
  }
});

test('kits: four-slot rotations land hits and start their own cooldowns', () => {
  const rotations = { rifleman:[5,5,24], blade:[0,4,22], summoner:[3,5,26], toxic:[5,5,20] };
  for (const [classId, expected] of Object.entries(rotations)) {
    const raid = sandbox({ classId });
    const p = raid.player;
    const e = raid.spawnEnemy('dummy', p.x + 2.5, p.z); e.hp = e.maxHp = 5000;
    const slots = new Set();
    if (classId === 'summoner') p.radio=30;
    if (classId === 'blade') p.momentum=60;
    for (let i = 0; i < 180; i++) {
      stepRaid(raid, DT, { ...idle, aimX: e.x, aimZ: e.z, m1: true, m2: true, dodge: i > 60, ult: i > 90 });
      for (const ev of raid.events) if (ev.t === 'skill') slots.add(ev.slot);
      raid.events.length = 0;
    }
    assert.deepEqual([...slots].sort(), ['m1', 'm2', 'r', 's'], classId);
    assert.ok(e.hp < e.maxHp,classId);
    const actual = [p.cdMax.m2, p.cdMax.s, p.cdMax.r];
    assert.deepEqual(actual.map((n) => Number(n.toFixed(6))), expected, classId);
  }
});

test('summoner: the cap of six summons holds, the oldest retires, posted sentries never do (18-A-03)', () => {
  const raid = sandbox({ classId: 'summoner' }), p = raid.player;
  const post = raid.addSummon('sentry', p.x, p.z, Infinity, undefined, { post: true });
  const first = raid.addSummon('sentry', p.x, p.z, 20);
  for (let i = 0; i < 9; i++) raid.addSummon('sentry', p.x, p.z, 15);
  assert.equal(raid.summons.length, SUMMON_CAP);
  assert.ok(!raid.summons.includes(first));
  assert.ok(raid.summons.includes(post), 'paid posts keep their own slots');
});

test('scan: Mimics are outlined and linked, civilians read as human (03-A-01, 03-A-02)', () => {
  const raid = sandbox();
  const p = raid.player;
  const mimics = [0, 1, 2].map((i) => { const e = raid.spawnEnemy('walker', p.x + 12 + i * 2, p.z + 8, { state: 'disguised' }); e.waitT = 1e9; e.flip = 2; return e; });
  const civs = [0, 1].map((i) => { const e = raid.spawnEnemy('walker', p.x - 12 - i * 2, p.z + 8, { state: 'civ', isMimic: false }); e.waitT = 1e9; return e; });
  run(raid, 0.1, { ...idle, scan: true });
  for (const m of mimics) assert.ok(m.outlineT > 0 && m.linkT > 0);
  for (const c of civs) assert.ok(c.humanT > 0 && c.linkT === 0);
  assert.equal(raid.links, 3);
  run(raid, 3.5);
  for (const m of mimics) assert.ok(raid.humanLooking(m) && !m.dead, 'a full link can alert, never unmask');
  for (const c of civs) assert.ok(raid.humanLooking(c) && !c.isMimic);
});

test('director: hostile count never passes the cap (03-A-05)', () => {
  const raid = new Raid({ world: city, seed: 11 });
  const p = raid.player;
  const z3 = city.containers.find((c) => c.zone === 3 && !c.indoor);
  p.x = z3.x + 2; p.z = z3.z + 2; city.resolveCircle(p, 1);
  p.invuln = true;
  raid.pressT = 60 * 40; raid.surgeT = raid.eliteT = raid.titanT = 1e9;
  let peak = 0;
  for (let i = 0; i < 60 * 40; i++) { stepRaid(raid, DT, idle); raid.events.length = 0; peak = Math.max(peak, raid.hostileCount()); }
  assert.ok(peak > 20, `peak ${peak}`);
  assert.ok(peak <= AUTO_CAP, 'the director stops reinforcing at 32 active hostiles');
  assert.ok(peak <= HOSTILE_CAP, `peak ${peak}`);
});

test('tutorial: the three containers always yield their guaranteed items (16-A-01)', () => {
  const raid = new Raid({ world: annex, seed: 1, mode: 'tutorial', script: makeTutorial() });
  const A = annex.annexData;
  for (const c of A.containers) raid.openContainer(c, raid.cont[c.id]);
  assert.equal(raid.player.inv.length, 0, 'opening leaves the contents in the cases');
  for (const c of A.containers) assert.equal(raid.take(raid.cont[c.id].items), 1);
  const names = raid.player.inv.map((i) => i.name).sort();
  assert.deepEqual(names, ['Resonant Carapace', 'Sealed Data Case', 'Sealed Data Case']);
  assert.ok(raid.player.inv.find((i) => i.kind === 'gear').unid);
});

test('tutorial: a telegraphed strike deals nothing during the dodge window (16-A-02)', () => {
  const strike = (dodge) => {
    const raid = new Raid({ world: annex, seed: 1, mode: 'tutorial' });
    const p = raid.player, hp = p.hp;
    raid.enemyBlast(p.x, p.z, 8, 1.0, 20);
    run(raid, 0.9);
    // Shift is pressed just before the hit lands; the 8 m ring is too wide to leave.
    run(raid, 0.3, { ...idle, mx: 1, dodge });
    return hp - p.hp;
  };
  assert.ok(strike(false) > 0);
  assert.equal(strike(true), 0);
});

test('tutorial: a scripted operator clears stages A1 to A8', () => {
  const script = makeTutorial();
  const raid = new Raid({ world: annex, seed: 1, mode: 'tutorial', script });
  const A = annex.annexData, p = raid.player;
  const inp = { ...idle };
  const goto = (x, z) => {
    for (const wx of [80.5, 120.5]) if ((p.x < wx - 1 && x > wx + 1) || (p.x > wx + 1 && x < wx - 1)) { x = Math.abs(p.z - 100) > 4 ? p.x : (x > p.x ? wx + 3 : wx - 3); z = 100; break; }
    const d = Math.hypot(x - p.x, z - p.z);
    inp.mx = d > 0.4 ? (x - p.x) / d : 0; inp.mz = d > 0.4 ? (z - p.z) / d : 0;
    return d <= 0.6;
  };
  script.note('camera');
  for (let i = 0; i < 60 * 240 && !raid.over; i++) {
    Object.assign(inp, idle);
    const tgt = raid.nearestTarget(p.x, p.z, 40) || (script.stage === 5 && script.mimics.find(m => !m.dead && m.alertAt !== undefined));
    for (const a of raid.areas) if (a.kind === 'tele' && a.life - a.t < 0.2) inp.dodge = true;
    switch (script.stage) {
      case 0: if (raid.markers.length) goto(raid.markers[0].x, raid.markers[0].z); break;
      case 1: { const c = A.containers.find((k) => !raid.cont[k.id].opened || raid.cont[k.id].items?.length); if (c && goto(c.x, c.z + 1.4)) inp.interact = i % 4 === 0; break; }
      case 2: { goto(102, 112); const d = script.dummies.find((k) => k.hp >= k.maxHp) || script.dummies[0]; inp.aimX = d.x; inp.aimZ = d.z; inp.m1 = script.sub === 0; inp.m2 = script.sub === 1; break; }
      case 3: goto(A.strike.x, A.strike.z); break;
      case 4: { goto(102,112); const d=script.dummies[2]; inp.aimX=d.x; inp.aimZ=d.z; inp.m1=true; inp.m2=(script.sub===1 || script.sub===2) && i%4===0; inp.ult=script.sub===3; break; }
      case 5: case 6: if (tgt && Math.hypot(tgt.x - p.x, tgt.z - p.z) > 12) goto(tgt.x, tgt.z); else if (!tgt) goto(128, 100); inp.scan = script.stage === 5 && script.sub === 0 && p.cd.scan <= 0; if (tgt) { inp.aimX = tgt.x; inp.aimZ = tgt.z; inp.m1 = inp.m2 = true; } break;
      default: if (goto(A.extract.x, A.extract.z)) inp.interact = true; break;
    }
    stepRaid(raid, DT, inp);
    raid.events.length = 0;
  }
  assert.equal(raid.over, true, `stuck at stage ${script.stage}`);
  assert.equal(raid.result.outcome, 'extracted');
  assert.equal(raid.result.inv.length, 3);
});

test('boss: the Matron runs three phases and drops her package (22, 23 section 4)', () => {
  const raid = new Raid({ world: city, seed: 77, classId: 'rifleman', tier: 1, gear: gearStats(Object.fromEntries(SLOTS.map((s) => [s, starterItem(s)]))) });
  const p = raid.player, gate = city.pois.find((k) => k.type === 'boss');
  openNest(raid, 'fix');
  p.x = gate.x; p.z = gate.z;
  raid.noLethal = true;
  run(raid, 1, { ...idle, interact: true });
  assert.equal(raid.boss, null, 'one press, however long it is held, only arms the gate');
  assert.ok(raid.prompt.armed);
  confirm(raid);
  assert.ok(raid.boss && raid.boss.active, 'a second press at the gate awakens the boss');
  run(raid, 2.3);
  const bot = makeBot({ scanEvery: 0 });
  const phases = new Set();
  let sealed = false;
  for (let i = 0; i < 60 * 600 && raid.boss.active; i++) {
    if (raid.choice) raid.pickChoice(0);
    stepRaid(raid, DT, bot(raid, DT));
    raid.events.length = 0;
    phases.add(raid.boss.phase);
    sealed = sealed || raid.bossArena.sealed;
  }
  assert.deepEqual([...phases].sort(), [1, 2, 3]);
  assert.ok(sealed, 'the arena seals from phase 2');
  assert.equal(raid.bossKilled, true);
  assert.equal(raid.bossArena.sealed, false);
  assert.equal(raid.bossCash, 500);
  assert.equal(raid.pickups.filter((k) => k.kind === 'gear').length + raid.player.inv.filter((k) => k.kind === 'gear' && k.unid).length >= 3, true);
  // A level-up card that lands first is picked too; the cache follows it.
  let cache = false;
  for (let k = 0; k < 6 && !cache; k++) { run(raid, 2); if (raid.choice) { cache = String(raid.choice.title).startsWith('Boss Cache'); raid.pickChoice(0); } }
  assert.ok(cache, 'the Boss Cache offers its choice');
  assert.ok(Object.values(p.items).some(n=>n>=2), 'the Boss Cache grants a Prototype item');
});

test('boss: leaving before phase 2 resets the fight (22 commit rule)', () => {
  const raid = new Raid({ world: city, seed: 78 });
  const p = raid.player, gate = city.pois.find((k) => k.type === 'boss');
  openNest(raid, 'fix');
  p.x = gate.x; p.z = gate.z; raid.noLethal = true;
  confirm(raid); run(raid, 3.3);
  assert.ok(raid.boss);
  p.x = city.boss.x + 60; p.z = city.boss.z;
  run(raid, 0.2);
  assert.equal(raid.boss, null);
  assert.equal(raid.poi[gate.id].used, false);
});

test('gear: item level, affix counts, and every source is sealed (23 section 2, 63)', () => {
  const rng = new Rng(4);
  const g = rollGear(rng, { tier: 2, zone: 3, nl: 0.5, source: 'boss', boss: true });
  assert.equal(g.ilvl, 10 * 2 + 2 * 3 + 2 + 3);
  assert.ok(g.unid && g.rarity >= 1);
  assert.equal(g.affixes.length, [0, 1, 2, 3, 3][g.rarity]);
  for (const source of ['container', 'mimic', 'elite']) assert.equal(rollGear(rng, { source }).unid, true, `${source} gear is sealed`);
});

test('profile: optional hub checklist retains its practice costs; tiers and costs (16-A-03, 16-A-05, 19 section 6)', () => {
  const p = P.newProfile();
  assert.equal(P.totalRating(p), 60, 'the six-piece starter kit is Gear Rating 60');
  assert.deepEqual([0, 1, 2, 3, 4].map(enhanceCost), [60, 96, 154, 246, 393]);
  const raid = new Raid({ world: annex, seed: 1, mode: 'tutorial', script: makeTutorial() });
  for (const c of annex.annexData.containers) { raid.openContainer(c, raid.cont[c.id]); raid.take(raid.cont[c.id].items); }
  raid.finish('extracted');
  P.applyRaidResult(p, raid.result);
  assert.equal(p.stash.length, 3);
  assert.ok(P.buyItem(p, 'drone', 'courier').ok);
  const courier = p.stash.find(it => it.kind === 'drone');
  assert.ok(P.startHubTraining(p));
  assert.equal(P.hubChecklistComplete(p), false);
  p.cash = 0;
  p.samples = 0;
  const cases = p.stash.filter((i) => i.kind === 'loot'), carapace = p.stash.find((i) => i.kind === 'gear');
  assert.equal(P.equipItem(p, carapace.uid).ok, false, 'unidentified gear cannot be equipped');
  assert.ok(P.processItem(p, carapace.uid).ok);
  assert.ok(P.equipItem(p, carapace.uid).ok);
  for (let level = 0; level < 8; level++) assert.ok(P.enhanceItem(p, p.equipped.weapon.uid).ok);
  assert.equal(P.enhanceItem(p, p.equipped.weapon.uid).ok, false, 'free boosts still have a max level');
  assert.ok(P.rerollAffix(p, carapace.uid, 0).ok);
  assert.ok(P.rerollAffix(p, carapace.uid, 0).ok);
  assert.deepEqual([p.cash, p.samples, p.cores], [0, 0, 0]);
  P.sellItem(p, cases[0].uid);
  assert.equal(P.hubChecklist(p)[0].done, false, 'one case sold is not enough');
  P.sellItem(p, cases[1].uid);
  assert.equal(P.hubChecklist(p)[0].done, true);
  assert.equal(p.cash, 200);
  assert.equal(P.sellItem(p, courier.uid).cash, 48);
  assert.equal(P.setTier(p, 2).ok, false, 'T2 is locked before a T1 extraction');
  assert.equal(P.setTier(p, 4).ok, false, 'no T4 in the demo');
  assert.ok(P.setTier(p, 1).ok && P.setClass(p, 'blade').ok);
  assert.equal(P.setClass(p, 'engineer').ok, false, 'no fifth class');
  p.samples = 2;
  p.cores = 1;
  assert.equal(P.syncHubTutorial(p), true);
  assert.equal(p.tutorial.done, true);
  assert.deepEqual([p.cash, p.samples, p.cores], [228, 2, 0], 'the personal drone sale is banked; training case proceeds expire');
  assert.equal(p.equipped.weapon.enh, 8, 'all eight free enhancements remain on the fitted weapon after finishing');
  assert.equal(P.hubChecklistComplete(p), true);
  p.cash = p.samples = 0;
  assert.equal(P.enhanceItem(p, carapace.uid).ok, false, 'normal costs apply after the tutorial');
  assert.equal(P.rerollAffix(p, carapace.uid, 0).ok, false);
  p.cash = 90;
  assert.equal(P.syncHubTutorial(p), false, 'later visits do not reset balances');
  assert.equal(p.cash, 90);
  assert.ok(P.totalRating(p) > 60);
});

test('profile: first visit restores only missing checklist supplies in an interrupted save', () => {
  const profile = P.newProfile();
  profile.tutorial.annex = true;
  profile.tutorial.hubTraining = 'active';
  profile.tutorial.sold = 1;
  profile.tutorial.processed = true;
  assert.equal(P.syncHubTutorial(profile), true);
  assert.equal(P.syncHubTutorial(profile), false);
  assert.equal(profile.stash.filter((item) => item.kind === 'loot').length, 1);
  const carapace = profile.stash.find((item) => item.kind === 'gear');
  assert.equal(carapace.unid, false);
  assert.equal(P.sellItem(profile, carapace.uid).ok, true);
  assert.equal(P.syncHubTutorial(profile), true);
  assert.ok(P.equipItem(profile, carapace.uid).ok);
  assert.equal(P.syncHubTutorial(profile), false);
});

test('profile: own storage key, round trip, StormBound key untouched (13-A-04)', () => {
  const store = new Map([['stormbound.profile.v2', '{"keep":"me"}']]);
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  assert.equal(P.loadProfile(storage), null);
  const p = P.newProfile();
  p.cash = 777;
  P.saveProfile(storage, p);
  assert.equal(P.loadProfile(storage).cash, 777);
  assert.equal(store.get('stormbound.profile.v2'), '{"keep":"me"}');
  p.cash = 778;
  P.saveProfile(storage, p);
  assert.equal(JSON.parse(store.get(P.PROFILE_KEY + '.backup')).cash, 777, 'the previous record is kept as a backup');
  store.set(P.PROFILE_KEY, '{broken');
  assert.equal(P.loadProfile(storage), null, 'a damaged profile is rejected, not half loaded');
});

test('raid: a bot survives the first minutes and T2 unlocks after a T1 extraction (15, 19)', () => {
  const p = P.newProfile();
  const raid = new Raid({ world: city, seed: 2024, classId: 'rifleman', tier: 1, gear: P.profileStats(p) });
  raid.autoPick = true;
  const bot = makeBot({ goal: [{ x: OUT.x, z: OUT.z + 30 }, OUT, { x: OUT.x - 40, z: OUT.z }, { x: OUT.x + 60, z: OUT.z }], scanEvery: 0 });
  run(raid, 220, bot);
  assert.equal(raid.over, false, 'still alive after 220 s');
  assert.ok(raid.kills > 0);
  assert.ok(ZONES[raid.zmax].id >= 1);
  raid.finish('extracted');
  P.applyRaidResult(p, raid.result);
  assert.equal(p.tierUnlocked, 2);
  assert.equal(p.stats.extractions, 1);
});

test('horde: waves start 8 s after leaving the Shelter and come at least 14 s apart', () => {
  const raid = new Raid({ world: city, seed: 9 });
  const p = raid.player;
  p.invuln = true;
  run(raid, 12);
  assert.equal(raid.hostileCount(), 0, 'nothing arrives while the operator stays in the Shelter');
  p.x = OUT.x; p.z = OUT.z;
  const waves = [];
  for (let i = 0; i < 60 * 50; i++) { stepRaid(raid, DT, idle); for (const e of raid.events) if (e.t === 'wave') waves.push(i / 60); raid.events.length = 0; }
  assert.ok(waves.length >= 3, `waves at ${waves.map((t) => t.toFixed(1))}`);
  assert.ok(waves[0] > 7.5 && waves[0] < 9, `first wave at ${waves[0].toFixed(1)} s`);
  for (let k = 1; k < waves.length; k++) assert.ok(waves[k] - waves[k - 1] >= 13.9, 'gap of at least 14 s');
});

test('interaction: a hit does not reset progress, and holding E pauses reinforcements', () => {
  const raid = new Raid({ world: city, seed: 14 });
  raid.unlockExtraction();
  raid.jobs.cleared = true;
  const p = raid.player, ex = city.extractions[0];
  p.x = ex.x + 1; p.z = ex.z; raid.zone = city.zoneAt(p.x, p.z);
  const hold = { ...idle, interact: true };
  run(raid, 2, hold);
  const before = raid.prompt.progress;
  assert.ok(before > 0.3);
  assert.ok(raid.damagePlayer(5, p.x + 1, p.z), 'the operator still takes damage while extracting');
  run(raid, 0.1, hold);
  assert.ok(raid.prompt.progress > before, 'progress carries on after the hit');
  const wave = raid.waveT;
  run(raid, 1, hold);
  assert.equal(raid.waveT, wave, 'the wave clock is paused while E is held');
  run(raid, 4, hold);
  assert.equal(raid.result.outcome, 'extracted', 'about six seconds in the ring extracts');
});

test('tuning: regular enemies are weaker and Mites pay 5 XP', () => {
  const raid = sandbox();
  const z1 = city.containers.find((c) => c.zone === 1);
  const e = raid.spawnEnemy('walker', z1.x, z1.z);
  assert.ok(Math.abs(e.maxHp - ENEMIES.walker.hp * ENEMY_HP) < 1e-9 && ENEMY_HP === 0.78);
  assert.ok(Math.abs(e.dmg - ENEMIES.walker.dmg * ENEMY_DMG) < 1e-9 && ENEMY_DMG === 0.72);
  assert.equal(ENEMIES.mite.xp, 5);
  for (const k of ['walker', 'mite', 'skitter', 'spitter', 'brute']) assert.ok(ENEMIES[k].windup >= 0.5, `${k} telegraphs for at least half a second`);
});

test('behaviour: attack tokens limit how many melee enemies commit at once', () => {
  const raid = sandbox();
  const p = raid.player;
  p.invuln = true;
  for (let i = 0; i < 10; i++) { const e = raid.spawnEnemy('walker', p.x + Math.cos(i) * 1.6, p.z + Math.sin(i) * 1.6, { state: 'hunt' }); e.atkCd = 0; e.role = 'rusher'; }
  let peak = 0;
  for (let i = 0; i < 240; i++) { stepRaid(raid, DT, idle); peak = Math.max(peak, raid.enemies.filter((e) => e.windupT > 0).length); raid.events.length = 0; }
  assert.ok(peak >= 1 && peak <= 2, `at most two wind up together, saw ${peak}`);
  assert.ok(raid.areas.length >= 0);
});

test('clean dodge: 40% of the S cooldown back plus the class payout; pools never pay (doc 64 Package 2)', () => {
  const dodge = (classId, setup = () => {}) => {
    const raid = sandbox({ classId }), p = raid.player;
    setup(raid);
    p.cd.s = 5; p.iframes = 0.3; raid.time = 1;
    assert.equal(raid.damagePlayer(10, p.x + 1, p.z), false);
    near(p.cd.s, 3, `${classId} S refund`);
    return raid.player;
  };
  assert.equal(dodge('rifleman').cellProg, 8, 'eight rounds of cell progress');
  assert.equal(dodge('blade').momentum, 25);
  assert.equal(dodge('summoner', (r) => { r.player.radio = 3; }).radio, 3, 'clean Hop leaves Radio banked');
  let close, far, civ;
  dodge('toxic', (r) => {
    close = bag(r, 3); far = bag(r, 7);
    civ = r.spawnEnemy('walker', r.player.x - 2, r.player.z, { state: 'civ', isMimic: false }); civ.waitT = 1e9;
  });
  assert.deepEqual([close.st.venom, far.st.venom, civ.st.venom], [1, 0, 0], 'Venom on every hostile within 4 m');
  // Rolling through acid takes no damage and earns nothing.
  const raid = sandbox(), p = raid.player, hp = p.hp;
  raid.addArea({ kind: 'pool', x: p.x, z: p.z, r: 3, life: 2, owner: 'enemy', dps: 20 });
  p.cd.s = 5; p.iframes = 0.3;
  run(raid, 0.25);
  assert.equal(p.hp, hp);
  assert.equal(p.cellProg, 0);
  assert.ok(p.cd.s > 4.7, 'no S refund for a pool');
});

test('synergy: Brands and the Consume event outlive Charge; Rending answers it (doc 64 Package 2)', () => {
  const raid = geared({ aspects: ['rending'] }), p = raid.player;
  const e = bag(raid, 6), side = raid.spawnEnemy('dummy', p.x + 7, p.z + 2.2);
  side.hp = side.maxHp = 1e6;
  e.st.supp = 1; e.st.suppT = 9;
  run(raid, 1 / 60, { ...idle, aimX: e.x, aimZ: e.z, m2: true });
  near(e.maxHp - e.hp, 46 * 1.25, 'the line hit');
  near(side.maxHp - side.hp, 20 * 1.25 + 25, 'the mark burst and Rending on the neighbour');
});

test('blade: momentum from cuts, its ebb, and landing costs (64 Package 2)', () => {
  const raid = sandbox({ classId: 'blade' }), p = raid.player;
  p.face = 0;
  const civ = raid.spawnEnemy('walker', p.x + 1.5, p.z + 0.5, { state: 'civ', isMimic: false });
  civ.waitT = 1e9; civ.hp = civ.maxHp = 1e6;
  bag(raid, 1.6);
  castSkill(raid, 'm1', { ...idle, aimX: p.x + 5, aimZ: p.z });
  assert.equal(p.momentum, 9, 'a cut pays 9 for each enemy struck; a civilian pays nothing');
  bag(raid, 2); bag(raid, 2.4);
  p.dash = null; castSkill(raid, 'm1', { ...idle, aimX: p.x + 5, aimZ: p.z });
  assert.equal(p.momentum, 27, 'two enemies a swing at most');
  p.momentum = 60; p.momT = raid.time;
  run(raid, 1.9);
  assert.equal(p.momentum, 60, 'it holds for 2 s');
  run(raid, 1);
  assert.ok(Math.abs(p.momentum - 37.5) < 1, `then falls 25 a second: ${p.momentum}`);
  const r=sandbox({classId:'blade'}), q=r.player, enemy=bag(r,2.5);
  q.momentum=60; enemy.st.exposedT=5; const aim={...idle,aimX:enemy.x,aimZ:enemy.z};
  run(r,1.2,{...aim,m2:true}); near(enemy.maxHp-enemy.hp,39+34+29+24+24);
  assert.equal(q.chain,null);
  assert.equal(q.momentum,0); assert.equal(enemy.st.exposedT,0); near(q.cd.m2,0);
});

test('blade: a fresh opening knocks one plate fragment loose; its barrier refreshes, never stacks (64 Package 2)', () => {
  const raid = sandbox({ classId: 'blade' }), p = raid.player;
  const cut3 = () => { p.face = 0; p.combo = 2; p.dash = null; castSkill(raid, 'm1', { ...idle, aimX: p.x + 5, aimZ: p.z }); };
  const a = bag(raid, 1.6);
  cut3();
  assert.equal(raid.fragments.length, 1);
  const f = raid.fragments[0];
  near(f.x, a.x + a.r + 1.5, 'beyond the body'); near(f.z, a.z);
  cut3();
  assert.equal(raid.fragments.length, 1, 'an open guard opens once');
  a.st.exposedT = 0; cut3();
  assert.equal(raid.fragments.length, 1, 'one on the floor per hostile');
  for (const dz of [-1, -0.4, 0.6, 1.1]) { const e = raid.spawnEnemy('dummy', p.x + 1.3, p.z + dz); e.hp = e.maxHp = 1e6; }
  cut3();
  assert.equal(raid.fragments.length, 3, 'three on the floor at most');
  // Crossing one gives 15% of maximum health for 4 s; a second refreshes it and does not stack.
  const share = p.maxHp * 0.15;
  p.x = raid.fragments[0].x; p.z = raid.fragments[0].z;
  run(raid, 1 / 60);
  assert.equal(raid.fragments.length, 2);
  near(p.shield, share);
  run(raid, 1);
  near(p.shield, share, 'no Hardlight does not wipe a granted barrier');
  p.shield = share / 2;
  p.x = raid.fragments[0].x; p.z = raid.fragments[0].z;
  run(raid, 1 / 60);
  near(p.shield, share, 'refreshed, not stacked');
  near(p.shieldT, 4);
  run(raid, 5);
  assert.equal(p.shield, 0, 'then it runs out');
  assert.equal(raid.fragments.length, 0, 'and fragments leave the floor after 6 s');
  // Never from a disguised figure, and a disguise pays no momentum.
  const r2 = sandbox({ classId: 'blade' }), q = r2.player;
  const d = r2.spawnEnemy('walker', q.x + 1.6, q.z, { state: 'disguised' });
  d.hp = d.maxHp = 1e6; d.waitT = 1e9;
  q.face = 0; q.combo = 2;
  castSkill(r2, 'm1', { ...idle, aimX: q.x + 5, aimZ: q.z });
  assert.equal(d.state, 'flee', 'a 36 cut wounds the disguised walker: it flees, still disguised');
  assert.deepEqual([r2.fragments.length, q.momentum], [0, 0]);
});

test('summoner: two posts share one body Mark; a gun sweeps the fan it faces, never its rear', () => {
  const r=sandbox({classId:'summoner'}),p=r.player, e=bag(r,6), rear=bag(r,-4), gap=SUMMON_SHOTS.sentry.shotInterval;
  for (const z of [-1.2,1.2]) r.castM2({...idle,aimX:p.x+2.5,aimZ:p.z+z});
  assert.equal(r.summons.length,2); e.st.markT=5;
  r.updateSummons(0.31); near(e.maxHp-e.hp,14*1.4+14); assert.equal(e.st.markT,0);
  assert.equal(r.payoffs.mark,1); near(p.radio,2*CLASS_RESOURCE.summoner.sweepRadio,'each sweep that hits restores Radio');
  assert.equal(rear.hp,rear.maxHp,'a body behind both fans is never swept');
  const hp=e.hp; assert.ok(gap<0.26);
  r.updateSummons(gap-0.01); near(e.hp,hp);
  r.updateSummons(0.011); near(hp-e.hp,2*14,`both guns sweep again after ${gap} s`);
});

test('toxic: a Wither Cloud ruptures each Venomed host once for the Venom still to come (64 Package 2)', () => {
  for (const [stacks, expected] of [[1, 12.6], [5, 63]]) {
    const raid = sandbox({ classId: 'toxic' }), e = bag(raid, 6), m2 = raid.skillBuild.slots.m2.params, hits = [];
    e.st.venom = stacks; e.st.venomT = 6 + DT; // six seconds left at contact
    witherCloudArea(raid, e.x, e.z, m2.radius, m2.duration, m2.dps, m2, { m2: true });
    for (let i = 0; i < 90; i++) { stepRaid(raid, DT, idle); for (const ev of raid.events) if (ev.t === 'dmg' && !ev.dot) hits.push(ev.amount); raid.events.length = 0; }
    assert.equal(hits.length, 1, 'once per cloud');
    near(hits[0], expected, `rupture from ${stacks}`);
    assert.equal(e.st.venom, 0, 'and the Venom is cleared');
  }
});

test('toxic: Plague Burst moves the leader\'s stacks one a hop instead of setting every host to five (64 Package 2)', () => {
  const raid = sandbox({ classId: 'toxic' }), p = raid.player;
  const lead = bag(raid, 6), hosts = [9, 12, 15].map((dx) => bag(raid, dx));
  lead.st.venom = 2; lead.st.venomT = 5;
  castSkill(raid, 'r', { ...idle, aimX: lead.x, aimZ: lead.z });
  run(raid, 2);
  assert.deepEqual([lead, ...hosts].map((e) => e.st.venom), [0, 1, 1, 0]);
  assert.ok(hosts.every((e) => e.st.plagueT > 0), 'the plague itself still hops');
  assert.equal(p.dead, false);
});

test('items: the six Charge items are gone and never offered (64 Package 2)', () => {
  const gone = ['capacitor', 'overflow', 'feedback', 'catalyst', 'afterglow', 'echo'];
  for (const id of gone) assert.ok(!ITEM_IDS.includes(id) && !ITEMS[id], id);
  const raid = new Raid({ world: city, seed: 31 });
  for (let i = 0; i < 300; i++) { raid.nl = (i % 10) / 10; for (const id of baseOffers(raid,{q:raid.quality(),floor:0},['sensor','effector',null]).map(o=>o.id)) assert.ok(ITEMS[id] && !gone.includes(id), id); }
});

test('profile: old gear with Charge affixes and retired Aspects loads and does the new thing or nothing (64 Package 2)', () => {
  const p = P.newProfile();
  p.equipped.weapon = { ...p.equipped.weapon, uid: 'old-w', starter: false, rarity: 3, aspect: 'twinned', affixes: [{ k: 'charge', v: 9 }, { k: 'cgain', v: 50 }, { k: 'spend', v: 10 }] };
  // Scavenger left with the backpack slot; a piece that still names it loads and does nothing.
  p.equipped.head = { ...p.equipped.head, uid: 'old-h', starter: false, rarity: 2, aspect: 'scavenger', affixes: [] };
  const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  P.saveProfile(storage, p);
  const st = P.profileStats(P.loadProfile(storage));
  assert.ok(st.aspects.includes('scavenger') && st.charge === 9);
  const raid = new Raid({ world: city, seed: 5, mode: 'sandbox', classId: 'blade', gear: st });
  near(raid.player.cgain, 1.5, 'Charge gain is now class resource gain');
  raid.addMomentum(10);
  near(raid.player.momentum, 15);
  near(raid.damagePool('skill', { m2: true }) - raid.damagePool('skill'), 0.1, 'Spender damage is now M2 damage');
  assert.equal(GEAR_AFFIX_IDS.includes('charge'), false, 'and Max Charge is never rolled again');
});

test('damage: like lines share one pool, then one crit factor (doc 64 Package 1, doc 53)', () => {
  // Worked example: +15% weapon damage, raid level 6 (+10%), 5% gear Impact Reserve and a crit.
  const raid = geared({ dmg: 15, impact_reserve: 5 }), p = raid.player;
  p.level = 6; raid.recalc();
  p.crit = 1;
  const pool = 1 + 0.15 + 0.10 + 0.05;
  near(raid.playerHit(bag(raid), 100, 'melee'), 100 * pool * 1.75, 'melee crit'); // 250.6; multiplied lines gave 261.6
  // Doc 53's shot: Piercing Line with three Suppression (base 80.5), +15% gear and +10% raid lines.
  p.crit = 0;
  const e = bag(raid, 6);
  e.st.supp = 3; e.st.suppT = 4;
  run(raid, 0.05, { ...idle, aimX: e.x, aimZ: e.z, m2: true });
  near(e.maxHp - e.hp, 46 * 1.75 * 1.30, 'piercing line');
  // The old "Spender damage" affix is now M2 damage: it no longer reaches other skill hits.
  const m2 = geared({ spend: 10 }), t = bag(m2, 6);
  near(m2.playerHit(bag(m2), 100, 'skill', { noProc: true }), 100, 'a non-M2 skill hit');
  t.st.supp = 3; t.st.suppT = 4;
  run(m2, 0.05, { ...idle, aimX: t.x, aimZ: t.z, m2: true });
  near(t.maxHp - t.hp, 46 * 1.75 * 1.1, 'M2 hit');
});

test('damage: gear adds at most +150% to a pool; other lines still add (doc 64 Package 1)', () => {
  const raid = geared({ dmg: 120, skill: 60 }), p = raid.player;
  near(raid.playerHit(bag(raid), 100, 'skill'), 250);
  p.level = 11; raid.recalc(); p.crit = 0;
  near(raid.playerHit(bag(raid), 100, 'skill'), 100 * (1 + 1.5 + 0.18), 'the raid level line passes the gear cap');
  near(geared({ dmg: 40 }).playerHit(bag(raid), 100, 'ballistic'), 140, 'under the cap gear adds in full');
});

test('damage: the Armored plate takes half a hit, never more than it has left (doc 64 Package 1)', () => {
  const raid = sandbox(), p = raid.player;
  const e = raid.spawnEnemy('walker', p.x + 4, p.z, { elite: ['armored'] });
  e.hp = e.maxHp = 1e4;
  e.plate = 100;
  near(raid.damageEnemy(e, 100), 50, 'full plate');
  near(e.plate, 50);
  e.plate = 10;
  near(raid.damageEnemy(e, 100), 90, 'a thin plate absorbs only what it has');
  assert.equal(e.plate, 0);
  assert.equal(e.plateT, 8, 'and breaks');
});

test('damage: a copied cast reuses the crit its original rolled (doc 64 Package 1)', () => {
  for (const first of [true, false]) {
    const raid = geared({ aspects: ['twinned'] }), p = raid.player, e = bag(raid, 6);
    p.cells = 6; p.crit = first ? 1 : 0; // Twinned repeats an M2 cast at full resource
    run(raid, 1 / 60, { ...idle, aimX: e.x, aimZ: e.z, m2: true });
    const original = e.maxHp - e.hp;
    near(original, 46 * (first ? 1.75 : 1));
    p.crit = first ? 0 : 1; // the copy must not roll with the new chance
    run(raid, 0.5, { ...idle, aimX: e.x, aimZ: e.z });
    near(e.maxHp - e.hp - original, 46 * 0.4 * (first ? 1.75 : 1), `copy after a ${first ? '' : 'non-'}crit`);
  }
});

test('damage: a spent Brand is removed after its hit and is not a vulnerability for it (doc 53)', () => {
  for (const marked of [false,true]) {
    const raid=sandbox({classId:'blade'}), e=bag(raid,2); raid.player.momentum=20;
    raid.skillBuild.stats.brandBonus=0.3; e.st.exposedT=5; e.st.markT=marked?5:0;
    run(raid,0.3,{...idle,aimX:e.x,aimZ:e.z,m2:true});
    near(e.maxHp-e.hp,29*(marked?1.3:1)); assert.equal(e.st.exposedT,0);
  }
});

test('damage: a Wither Cloud copy keeps the power it was cast with (doc 64 Package 1)', () => {
  const raid = sandbox({ classId: 'toxic' }), p = raid.player, e = bag(raid, 6), ticks = [];
  raid.powerMul = 0.4;
  castSkill(raid, 'm2', { ...idle, aimX: e.x, aimZ: e.z });
  raid.powerMul = 1;
  for (let i = 0; i < 60; i++) { stepRaid(raid, DT, idle); for (const ev of raid.events) if (ev.t === 'dmg' && ev.dot) ticks.push(ev.amount); raid.events.length = 0; }
  assert.ok(ticks.length >= 2);
  for (const d of ticks) near(d, 14 * 0.25 * 0.4);
  assert.equal(p.dead, false);
});

test('gear: Rare items roll an Aspect for their slot and it takes effect when worn (doc 24, 64 Package 2)', () => {
  const rng = new Rng(21);
  for (let i = 0; i < 40; i++) {
    const g = rollGear(rng, { source: 'elite', zone: 2 });
    // Hands, waist and shoes have no Aspects of their own yet.
    const has = Object.values(ASPECTS).some((a) => a.slot === g.slot);
    if (g.rarity >= 2 && has) assert.equal(ASPECTS[g.aspect].slot, g.slot); else assert.equal(g.aspect, null);
    assert.ok(g.affixes.every((a) => a.k !== 'charge'), 'Max Charge is never rolled');
  }
  const eq = Object.fromEntries(SLOTS.map((s) => [s, starterItem(s)]));
  eq.head = { ...eq.head, aspect: 'primed', rarity: 2 };
  eq.weapon = { ...eq.weapon, aspect: 'twinned', rarity: 2 };
  const raid = new Raid({ world: city, seed: 5, mode: 'sandbox', gear: gearStats(eq) });
  const p = raid.player;
  assert.equal(p.cells, 6, 'Primed starts the raid with the resource full');
  const e = raid.spawnEnemy('dummy', p.x + 6, p.z); e.hp = e.maxHp = 1e6;
  let casts = 0;
  for (let i = 0; i < 60; i++) { stepRaid(raid, DT, { ...idle, aimX: e.x, aimZ: e.z, m2: i < 2 }); casts += raid.events.filter((v) => v.t === 'skill' && v.slot === 'm2').length; raid.events.length = 0; }
  assert.equal(casts, 2, 'Twinned repeats an M2 cast made at full resource');
  // Bulwark: each M2 gives a barrier of 6% of maximum health, even with no Hardlight.
  const bw = geared({ aspects: ['bulwark'] }), b = bw.player;
  bw.castM2({ ...idle, aimX: b.x + 5, aimZ: b.z });
  run(bw, 0.5);
  near(b.shield, b.maxHp * 0.06);
});

test('horde: a Surge rings the operator every minute and a Titan comes at five', () => {
  const raid = new Raid({ world: city, seed: 10 });
  const p = raid.player;
  p.invuln = true; p.x = OUT.x; p.z = OUT.z;
  raid.pressT = 59.5;
  const before = raid.enemies.length;
  let surge = false;
  for (let i = 0; i < 90; i++) { stepRaid(raid, DT, idle); if (raid.events.some((e) => e.t === 'banner' && e.title === 'SURGE')) surge = true; raid.events.length = 0; }
  assert.ok(surge);
  const added = raid.enemies.length - before;
  assert.ok(added >= 4 && added <= 12 + 14, `a Surge adds up to 12 (plus at most one wave): ${added}`);
  raid.pressT = 299.9; raid.surgeT = 1e9;
  run(raid, 0.5);
  assert.ok(raid.enemies.some((e) => e.kind === 'titan'));
});

test('levels: each level-up in a raid offers three distinct run items', () => {
  const raid = new Raid({ world: city, seed: 12 });
  raid.addXp(raid.xpNeed(1));
  assert.equal(raid.player.level, 2);
  stepRaid(raid, DT, idle);
  assert.ok(raid.choice, 'the raid pauses on a choice');
  assert.equal(new Set(raid.choice.ids).size, 3);
  const time = raid.time;
  stepRaid(raid, DT, idle);
  assert.equal(raid.time, time, 'paused until a card is picked');
  raid.pickChoice(1);
  assert.equal(raid.player.itemCount, 2); // The chosen piece arrives with a separate L1 starter.
  stepRaid(raid, DT, idle);
  assert.ok(raid.time > time);
});

test('native rifle pierce passes one body without a run-item modifier', () => {
  const raid=sandbox(),p=raid.player;
  const [a,b,c]=[2.5,4.5,6.5].map(dx=>bag(raid,dx));
  raid.fireBullet(p.x+1,p.z,1,0,{dmg:10});run(raid,.5);
  assert.deepEqual([a,b,c].map(e=>e.maxHp-e.hp),[10,10,0]);
});

test('monsters: a Mote beam hits along its locked line and can be sidestepped', () => {
  const shot = (dodge) => {
    const raid = sandbox();
    const p = raid.player, hp = p.hp;
    const e = raid.spawnEnemy('mote', p.x + 12, p.z, { state: 'hunt' });
    e.atkCd = 0; e.speed = 0; e.los = true; e.losT = 5;
    run(raid, 0.3);
    assert.ok(e.windupT > 0, 'the Mote charges');
    run(raid, 1.2, { ...idle, mz: dodge ? 1 : 0, aimX: p.x, aimZ: p.z - 5 });
    return hp - p.hp;
  };
  assert.ok(shot(false) > 0);
  assert.equal(shot(true), 0);
});

// ---- doors, containers and routes (31, 36, 64 package 6) ----
// A point k metres out from a doorway (negative: inside the shell).
const outside = (d, k = 1.6) => ({ x: d.x + d.nx * k, z: d.z + d.nz * k });
// A door of the kind with clear floor on both sides of it.
const doorOf = (kind) => city.doors.find((d) => d.kind === kind && [1.6, 3, -1.6].every((k) => { const q = outside(d, k); return city.circleFree(q.x, q.z, 0.55); }));
const shown = (raid, re) => raid.events.some((e) => e.t === 'toast' && re.test(t(e.text)));

test('doors: shells carry closed, locked, jammed and dead doors in their doorways (31)', () => {
  const kinds = { closed: 0, locked: 0, jammed: 0, dead: 0 };
  for (const d of city.doors) kinds[d.kind]++;
  assert.ok(city.doors.length >= 40, `${city.doors.length} doors`);
  for (const k of Object.keys(kinds)) assert.ok(kinds[k] > 0, `some ${k} doors: ${JSON.stringify(kinds)}`);
  assert.ok(kinds.closed > city.doors.length / 2, 'most doors simply open');
  for (const d of city.doors) {
    assert.equal(d.cells.length, 2);
    for (const i of d.cells) { assert.equal(city.grid[i], 3, 'the district keeps doorways shut'); assert.equal(city.doorCell[i], d.id + 1); }
    assert.ok(d.kind !== 'dead' || d.back, 'a dead lift is never the street door');
    assert.match(d.ref, /^[A-E][1-5]$/);
  }
  assert.ok(city.blocks.reduce((n, b) => n + b.doors.length, 0) === city.doors.length);
});

test('doors: every locked door has its key nearby, reachable without passing a hard door', () => {
  const sealed = reachable(city, (d) => d.kind === 'closed'), n = city.n;
  const locked = city.doors.filter((d) => d.kind === 'locked');
  assert.ok(locked.length > 0);
  for (const d of locked) {
    const c = city.containers[d.key];
    assert.ok(c && c.key === d.id, `door ${d.id} has a key`);
    assert.ok(Math.abs((c.block % n) - (d.block % n)) <= 1 && Math.abs(((c.block / n) | 0) - ((d.block / n) | 0)) <= 1, 'in the same or a neighbouring block');
    assert.ok(reachNear(city, sealed, c.x, c.z, 1.5), 'and never behind a door that needs a key or force');
  }
  assert.equal(new Set(locked.map((d) => d.key)).size, locked.length, 'one key per container');
});

test('doors: a closed door blocks movement, sight and shots until the operator walks into it', () => {
  const raid = sandbox(), d = doorOf('closed'), p = raid.player, o = outside(d), inn = outside(d, -1.6);
  p.x = o.x; p.z = o.z;
  assert.equal(raid.world.hasLos(o.x, o.z, inn.x, inn.z), false, 'a closed door blocks sight');
  const e = raid.spawnEnemy('dummy', inn.x, inn.z); e.hp = e.maxHp = 100;
  raid.fireBullet(p.x, p.z, -d.nx, -d.nz, { dmg: 10 });
  run(raid, 0.3, { ...idle, aimX: inn.x, aimZ: inn.z });
  assert.equal(e.hp, 100, 'and shots');
  assert.equal(raid.doors[d.id].state, 'closed', 'standing beside it does not open it');
  assert.ok(raid.doors[d.id].seen, 'a door in sight is marked on the map');
  run(raid, 1.2, { ...idle, mx: -d.nx, mz: -d.nz, aimX: inn.x, aimZ: inn.z });
  assert.equal(raid.doors[d.id].state, 'open');
  assert.ok((p.x - d.x) * d.nx + (p.z - d.z) * d.nz < 0, 'the operator walked through');
  assert.ok(raid.world.hasLos(o.x, o.z, inn.x, inn.z));
  assert.equal(city.grid[d.cells[0]], 3, 'the district itself is untouched');
  assert.equal(sandbox().doors[d.id].state, 'closed', 'the next raid finds it shut');
});

test('doors: a pursuing hostile shoves a closed door open after a moment', () => {
  const raid = sandbox(), d = doorOf('closed'), p = raid.player, o = outside(d, 3), inn = outside(d, -1.6);
  p.x = inn.x; p.z = inn.z; p.invuln = true;
  const e = raid.spawnEnemy('walker', o.x, o.z, { state: 'hunt' });
  e.atkCd = 1e9;
  raid.computeField();
  let first = -1, opened = -1;
  for (let i = 0; i < 60 * 8 && opened < 0; i++) {
    stepRaid(raid, DT, idle);
    if (first < 0 && raid.doors[d.id].push > 0) first = raid.time;
    if (raid.doors[d.id].state === 'open') opened = raid.time;
  }
  assert.ok(opened > 0, 'the door gave way');
  assert.equal(raid.doors[d.id].by, 'enemy');
  assert.ok(opened - first >= PUSH_OPEN - 0.02, `it leaned on it first: ${(opened - first).toFixed(2)} s`);
});

test('doors: a locked door needs its key, which says which door it fits', () => {
  const raid = sandbox(), d = doorOf('locked'), p = raid.player, o = outside(d);
  p.x = o.x; p.z = o.z;
  run(raid, 1.5, { ...idle, mx: -d.nx, mz: -d.nz, interact: true });
  assert.equal(raid.doors[d.id].state, 'locked', 'pushing and holding E do nothing');
  assert.equal(raid.prompt.ok, false);
  assert.ok(raid.doors[d.id].lead && shown(raid, /keyholder notice/i), 'trying it gives a lead to the key');
  const c = city.containers[d.key];
  raid.events.length = 0;
  raid.openContainer(c, raid.cont[c.id]);
  assert.ok(raid.keys.has(d.id));
  assert.ok(shown(raid, new RegExp(`Key found: it fits the \\w+ door of the \\w+ in ${d.ref}`)), 'the key names its door');
  stepRaid(raid, DT, { ...idle, interact: true });
  assert.equal(raid.doors[d.id].state, 'locked', 'finding the key does not reuse a blocked press');
  stepRaid(raid, DT, idle); stepRaid(raid, DT, { ...idle, interact: true });
  assert.equal(raid.doors[d.id].state, 'open');
  assert.equal(raid.doors[d.id].by, 'key');
});

test('doors: forcing a jammed shutter takes seconds of loud work; a dead lift never opens', () => {
  const raid = sandbox(), d = doorOf('jammed'), p = raid.player, o = outside(d);
  p.x = o.x; p.z = o.z;
  const spot = raid.world.randomFree(new Rng(3), o.x, o.z, 10, 16, 0.6);
  const m = raid.spawnEnemy('walker', spot.x, spot.z, { state: 'disguised' }); m.waitT = 1e9;
  const hold = { ...idle, interact: true };
  run(raid, FORCE_TIME - 0.4, hold);
  assert.equal(raid.doors[d.id].state, 'jammed');
  assert.ok(m.aware > 0.3 || m.state !== 'disguised', `the rattle carries: awareness ${m.aware.toFixed(2)}`);
  run(raid, 0.8, hold);
  assert.equal(raid.doors[d.id].state, 'open');
  assert.equal(raid.doors[d.id].by, 'force');
  // A lift is only ever tried from the lobby side, so only that side has to be clear.
  const lift = city.doors.find((q) => q.kind === 'dead' && city.circleFree(outside(q).x, outside(q).z, 0.55));
  Object.assign(p, outside(lift));
  run(raid, 6, { ...hold, mx: -lift.nx, mz: -lift.nz });
  assert.equal(raid.doors[lift.id].state, 'dead');
  assert.equal(raid.prompt.ok, false);
  assert.match(t(raid.prompt.label), /OUT OF SERVICE/);
});

test('containers: tins and baskets indoors and on stalls, rear compartments on vehicles and every wreck', () => {
  const of = (k) => city.containers.filter((c) => c.kind === k), small = [...of('tin'), ...of('basket')];
  assert.ok(of('tin').some((c) => c.indoor) && of('basket').some((c) => c.indoor), 'both small kinds stand indoors');
  assert.ok(small.some((c) => !c.indoor && c.y > 1), 'and some sit on stall counters');
  const rear = city.containers.filter((c) => c.veh);
  for (const k of ['cargo', 'boot', 'wreck']) assert.ok(rear.some((c) => c.kind === k), `some ${k} compartments`);
  const wrecks = city.vehicles.filter((v) => v.kind === 'wreck'), parked = city.vehicles.filter((v) => v.kind !== 'wreck');
  assert.ok(wrecks.length > 0);
  for (const v of wrecks) assert.ok(rear.some((c) => c.veh === v), 'every wreck has its compartment');
  const withRear = parked.filter((v) => rear.some((c) => c.veh === v)).length;
  assert.ok(withRear > 0 && withRear < parked.length / 2, `some parked vehicles, not most: ${withRear}/${parked.length}`);
  // The compartment is the tail cell: behind the vehicle's centre, inside the cells it blocks.
  for (const c of rear) {
    const v = c.veh, f = (c.x - v.x) * Math.sin(v.yaw) + (c.z - v.z) * Math.cos(v.yaw);
    assert.ok(f < -0.6, `${c.kind} at the tail (${f.toFixed(2)})`);
    assert.equal(city.cell(c.x, c.z), 2);
  }
  // Total counts stay in the range they had before these kinds existed.
  const added = rear.length + small.filter((c) => !c.indoor).length;
  assert.ok(added <= 0.15 * (city.containers.length - added), `${added} new outdoor containers on ${city.containers.length - added}`);
});

test('containers: each new kind has its own prompt and a loot table that suits it', () => {
  for (const [kind, K] of Object.entries(CONTAINER_KINDS)) {
    if (!K.loot) continue;
    const c = city.containers.find((k) => k.kind === kind && !(k.key >= 0)), raid = sandbox();
    const pr = containerPrompt(c, { locked: false, hostKnown: false }), lockPr = containerPrompt(c, { locked: true, hostKnown: false });
    assert.notEqual(pr.label, 'Search', `${kind} has its own prompt`);
    assert.ok(lockPr.need > pr.need && lockPr.label !== pr.label);
    assert.match(t(containerPrompt(c, { locked: false, hostKnown: true }).label), /HOST detected/);
    // Cargo waits in the container until it is taken (doc 61), so read it from there.
    const found = [];
    for (let i = 0; i < 80; i++) { const st = { opened: false, progress: 0, host: false, locked: false }; raid.openContainer(c, st); found.push(...st.items); }
    const loot = found.filter((i) => i.kind === 'loot'), gear = found.filter((i) => i.kind === 'gear');
    for (const i of loot) assert.ok(K.loot.sell.includes(i.name), `a ${kind} holds ${i.name}`);
    if (K.loot.gear || K.loot.premium) assert.ok(gear.length > 0, `${kind} sometimes holds gear`); else assert.equal(gear.length, 0, 'nothing worn fits in a biscuit tin');
    assert.equal(raid.player.credits > 0, K.loot.credits[0] > 0);
  }
  // A tin yields less to carry than a van's load.
  const carry = (kind) => { const raid = sandbox(), c = city.containers.find((k) => k.kind === kind); let v = 0; for (let i = 0; i < 80; i++) { const st = { opened: false, progress: 0 }; raid.openContainer(c, st); for (const it of st.items) if (it.kind === 'loot') v += it.value; } return v; };
  assert.ok(carry('tin') < carry('cargo'));
});

test('containers: the new kinds can be Hosts like any other', () => {
  const kinds = new Set(['tin', 'basket', 'cargo', 'boot', 'wreck']), hosts = new Set();
  for (let seed = 1; seed <= 4; seed++) { const raid = new Raid({ world: city, seed }); for (const c of city.containers) if (raid.cont[c.id].host && kinds.has(c.kind)) hosts.add(c.kind); }
  assert.ok(hosts.size >= 4, `Hosts among ${[...hosts]}`);
  const raid = sandbox(), c = city.containers.find((k) => k.kind === 'tin');
  const st = { opened: false, progress: 0, host: true, locked: false };
  raid.openContainer(c, st);
  assert.ok(raid.enemies.length >= 2, 'opening a Host tin springs the ambush');
  assert.ok(st.items.length >= 1, 'and still pays out');
});

// Allow the automatic bump-open doors, but no exceptions for the last leg or keys.
function walkable(raid, r) {
  const w = raid.world.overlay();
  for (const d of w.doors) if (raid.doors[d.id].state === 'closed') for (const i of d.cells) w.grid[i] = 0;
  return r.path.every((b, i, path) => {
    const a = path[i - 1] || b, n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1));
    for (let j = 0; j <= n; j++) if (!w.circleFree(a.x + (b.x - a.x) * j / n, a.z + (b.z - a.z) * j / n, raid.player.r - 1e-7)) return false;
    return true;
  });
}
// Does any leg of a route pass through the doorway's cells?
const crosses = (r, d) => r.path.some((q, k) => {
  if (!k) return false;
  const a = r.path[k - 1], n = Math.ceil(Math.hypot(q.x - a.x, q.z - a.z) / 0.1);
  for (let s = 0; s <= n; s++) { const x = a.x + (q.x - a.x) * s / n, z = a.z + (q.z - a.z) * s / n; if (x >= d.x0 && x < d.x1 && z >= d.z0 && z < d.z1) return true; }
  return false;
});

test('route: every extraction can be walked to, never shorter than the straight line (36)', () => {
  const raid = sandbox(), p = raid.player;
  for (const known of [false, true]) {
    // Also with every hard door known: the exits never depend on one.
    if (known) { for (const st of raid.doors) st.seen = true; raid.doorVer++; }
    for (const e of city.extractions) {
      const r = findRoute(raid, p.x, p.z, { x: e.x, z: e.z, reach: e.r - 1.5 });
      assert.ok(r.ok && !r.blocked, `${e.name}: ${t(r.reason)}`);
      assert.ok(r.length >= r.straight - 1e-9, `${e.name}: ${r.length.toFixed(1)} m on foot, ${r.straight.toFixed(1)} m straight`);
      assert.ok(r.length < r.straight * 1.6, 'and not a tour of the district');
      assert.deepEqual(r.path[0], { x: p.x, z: p.z });
      assert.deepEqual(r.path[r.path.length - 1], { x: e.x, z: e.z });
      assert.ok(walkable(raid, r), `${e.name}: no leg runs through a wall`);
    }
  }
});

test('route: a locked door on the only short path re-routes or reports the door', () => {
  const raid = sandbox(), p = raid.player;
  const cases = city.doors.filter((d) => d.kind === 'locked' && city.circleFree(...Object.values(outside(d, -2.5)), 0.45) && city.circleFree(...Object.values(outside(d, 3)), 0.45));
  assert.ok(cases.length >= 3);
  let rerouted = 0, reported = 0;
  for (const d of cases) {
    const inn = outside(d, -2.5), goal = { x: inn.x, z: inn.z, reach: 1 };
    Object.assign(p, outside(d, 3));
    const blind = findRoute(raid, p.x, p.z, goal);
    assert.ok(!crosses(blind, d), 'unseen locks are never a shortcut');
    assert.equal(blind.blocked, null, 'no disclosure of the unseen door');
    if (!blind.ok) assert.deepEqual(blind.path, [], 'no hint at its location');
    raid.doors[d.id].seen = true; raid.doorVer++;
    const r = findRoute(raid, p.x, p.z, goal);
    assert.ok(!crosses(r, d) && walkable(raid, r));
    if (r.ok) {
      rerouted++;
      assert.ok(blind.ok && r.length > 7, 'an open alternate entrance');
    } else {
      reported++;
      assert.equal(r.blocked?.door, d.id);
      assert.match(t(r.reason), /^Locked door/);
      assert.ok(r.length < 4 && r.path.length, 'walk up to the near side');
      raid.keys.add(d.id); raid.doorVer++;
      const keyed = findRoute(raid, p.x, p.z, goal);
      assert.equal(keyed.ok, false); assert.match(t(keyed.reason), /use your key/);
      openDoor(raid, d, 'key');
      const opened = findRoute(raid, p.x, p.z, goal);
      assert.ok(opened.ok && crosses(opened, d) && walkable(raid, opened));
    }
  }
  assert.ok(reported > 0, `reported ${reported}, rerouted ${rerouted}`);
});

test('route: idle tracking reuses the result; movement and a changed door refresh it', () => {
  const raid = sandbox(), p = raid.player;
  Object.assign(p, OUT);
  const target = routeTargets(raid).find(t => t.kind === 'extract');
  setRoute(raid, target);
  const first = raid.route.result;
  assert.ok(first && first.ok, 'searched as soon as it is chosen');
  run(raid, ROUTE_EVERY + 0.1);
  assert.equal(raid.route.result, first, 'no new search while stationary');
  Object.assign(p, city.insertion);
  run(raid, ROUTE_EVERY + 0.1);
  assert.notEqual(raid.route.result, first, 're-anchored after leaving the old route');
  assert.deepEqual(raid.route.result.path[0], { x: p.x, z: p.z });
  const second = raid.route.result;
  raid.doorVer++;
  stepRaid(raid, DT, idle);
  assert.notEqual(raid.route.result, second, 'or as soon as a door changes');
  setRoute(raid, null);
  assert.equal(raid.route.result, null);
  run(raid, 1);
  assert.equal(raid.route.result, null, 'a dismissed route stays dismissed');
});

test('route: the operator follows known activities, cycles them and dismisses the route', () => {
  const raid = new Raid({ world: city, seed: 3 }), p = raid.player;
  stepRaid(raid, DT, idle);
  const list = routeTargets(raid);
  assert.equal(list.filter((o) => o.kind === 'extract').length, 1, 'only the exits on the map');
  assert.ok(list.some((o) => o.kind === 'boss') && list.filter((o) => o.kind === 'broker').length >= 2);
  for (let k = 1; k < list.length; k++) assert.ok(Math.hypot(list[k].x - p.x, list[k].z - p.z) >= Math.hypot(list[k - 1].x - p.x, list[k - 1].z - p.z), 'nearest first');
  const keys = [];
  for (let i = 0; i <= list.length; i++) { const tg = cycleRoute(raid); keys.push(tg && tg.key); }
  assert.deepEqual(keys, [...list.map((o) => o.key), null], 'G steps through them, then puts the route away');
  // A Host marked by a scan, a terminal on the map and a lead from a tried door join the list.
  const c = city.containers.find((k) => k.zone >= 1 && !(k.key >= 0));
  raid.cont[c.id].hostKnown = true;
  const term = city.pois.find((q) => q.type === 'terminal');
  Object.assign(p, { x: term.x + 1, z: term.z + 1 });
  run(raid, 0.6);
  const d = city.doors.find((k) => k.kind === 'locked');
  raid.doors[d.id].lead = true;
  const more = routeTargets(raid).map((o) => o.key);
  for (const key of [`container:${c.id}`, `terminal:${term.id}`, `lead:${d.id}`]) assert.ok(more.includes(key), key);
  // The lead marks the key's block, not the container itself.
  const lead = routeTargets(raid).find((o) => o.kind === 'lead'), kc = city.containers[d.key];
  assert.ok(lead.reach >= 8 && lead.los === false);
  assert.equal(city.refAt(lead.x, lead.z), city.refAt(kc.x, kc.z));
  assert.notDeepEqual([lead.x, lead.z], [kc.x, kc.z]);
  const farSide = city.blocks[kc.block].ped.find(q => Math.hypot(q.x - kc.x, q.z - kc.z) > SCAN_RANGE);
  Object.assign(p, farSide);
  assert.equal(city.blockIndex(p.x, p.z), kc.block);
  assert.ok(Math.hypot(p.x - kc.x, p.z - kc.z) > SCAN_RANGE);
  setRoute(raid, lead);
  stepRaid(raid, DT, { ...idle, scan: true });
  assert.equal(raid.route.target.key, lead.key);
  assert.deepEqual([raid.route.target.x, raid.route.target.z], [kc.x, kc.z]);
  assert.equal(raid.route.result.target, raid.route.target, 'the active walk refreshed on the pulse');
  const end = raid.route.result.path.at(-1);
  assert.ok(raid.route.result.ok && Math.hypot(end.x - kc.x, end.z - kc.z) < 2.3);
  raid.openContainer(kc, raid.cont[kc.id]);
  stepRaid(raid, DT, idle);
  assert.equal(raid.route.target.key, `door:${d.id}`, 'with the key found, the route turns to its door');
  assert.ok(shown(raid, /Key found: it fits/) && shown(raid, /Key in hand: route to its door/));
  Object.assign(p, outside(d));
  run(raid, 1.2, { ...idle, interact: true });
  assert.equal(raid.doors[d.id].state, 'open');
  assert.equal(raid.route.target, null, 'and ends once it is open');
  assert.ok(shown(raid, /Route complete/));
});

test('Scan Pulse locates across a block edge only with a notice, an unopened drawer and a ready pulse', () => {
  const r = sandbox(), c = city.containers[city.doors.find(d => d.kind === 'locked').key];
  const st = r.doors[c.key], otherBlocks = city.blocks.flatMap(b => b.ped).filter(q => city.blockIndex(q.x, q.z) !== c.block);
  const distance = q => Math.hypot(q.x - c.x, q.z - c.z);
  const across = otherBlocks.find(q => distance(q) <= SCAN_RANGE);
  assert.ok(across);
  Object.assign(r.player, across);
  assert.equal(r.doScan(), true);
  assert.equal(st.keyLocated, false, 'no notice');
  st.lead = true;
  assert.equal(r.doScan(), false);
  assert.equal(st.keyLocated, false, 'cooldown');
  Object.assign(r.player, otherBlocks.find(q => distance(q) > SCAN_RANGE));
  r.player.cd.scan = 0;
  assert.equal(r.doScan(), true);
  assert.equal(st.keyLocated, false, 'outside both areas');
  Object.assign(r.player, across);
  r.cont[c.id].opened = true;
  r.player.cd.scan = 0;
  assert.equal(r.doScan(), true);
  assert.equal(st.keyLocated, false, 'opened drawer');
  r.cont[c.id].opened = false;
  r.player.cd.scan = 0;
  assert.equal(r.doScan(), true);
  assert.equal(st.keyLocated, true, 'within pulse range in the next block');
});

test('route: the stretch ahead runs from the operator to the next turn', () => {
  const r = { path: [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }] };
  const a = routeAhead(r, 3, 0.5);
  assert.deepEqual([a.x0, a.z0, a.x1, a.z1, a.len, a.last], [3, 0, 10, 0, 7, false]);
  assert.deepEqual(a.next, { x: 10, z: 10 });
  const b = routeAhead(r, 10.4, 4, 3);
  assert.deepEqual([b.x0, b.z0, b.x1, b.z1, b.max, b.last, b.next], [10, 4, 10, 10, 3, true, null]);
});

test('hinged door: one hold opens, crossing is safe, closing restores shot and walk collision', () => {
  const raid=sandbox(), d=doorOf('closed'), p=raid.player, out=outside(d), inside=outside(d,-1.6);
  Object.assign(p,out); raid.world.place(p);
  run(raid,1.3,{...idle,interact:true});
  assert.equal(raid.doors[d.id].state,'open','holding past completion cannot toggle back');
  run(raid,.5,{...idle,mx:-d.nx,mz:-d.nz});
  assert.ok((p.x-d.x)*d.nx+(p.z-d.z)*d.nz < -.6,'walked through');
  const civ=raid.spawnEnemy('walker',d.x,d.z,{state:'civ',isMimic:false});
  Object.assign(p,inside); raid.world.place(p);
  const wait=raid.findInteract(); assert.equal(wait.label,'Doorway occupied'); assert.equal(wait.ok,false);
  // A late arrival while the latch is being worked must be checked at completion too.
  raid.completeInteract(wait); assert.equal(raid.doors[d.id].state,'open');
  civ.dead=true;
  const ver=raid.doorVer;
  run(raid,.8,{...idle,interact:true});
  assert.equal(raid.doors[d.id].state,'closed'); assert.ok(raid.doorVer>ver);
  assert.ok(d.cells.every(i=>raid.world.grid[i]===3));
  assert.equal(raid.world.hasLos(out.x,out.z,inside.x,inside.z),false);
});

test('parked cabin: seat is a pose, never moves the car or the collision grid, and a boot remains searchable', () => {
  const raid=sandbox(), p=raid.player,w=raid.world;
  let seat;
  for(const st of raid.cabins) {
    if(st.reserved) continue;
    const x=st.sill.x-1.15*Math.cos(st.v.yaw),z=st.sill.z+1.15*Math.sin(st.v.yaw);
    if(!w.circleFree(x,z,p.r)) continue;
    Object.assign(p,{x,z});w.place(p);
    if(raid.findInteract()?.st===st){seat=st;break;}
  }
  assert.ok(seat);
  const {x,z}=p, car=[seat.v.x,seat.v.z,seat.v.yaw], grid=w.grid.slice();
  run(raid,.9,{...idle,interact:true}); assert.equal(raid.cabinPose,seat);
  assert.deepEqual([p.x,p.z],[x,z]);assert.deepEqual(w.grid,grid);assert.equal(p.hidden,false);
  run(raid,.1);run(raid,.5,{...idle,interact:true});assert.equal(raid.cabinPose,null);
  run(raid,.1);run(raid,.5,{...idle,interact:true});assert.equal(raid.cabinPose,seat);
  run(raid,.05,{...idle,mx:1});assert.equal(raid.cabinPose,null);
  assert.deepEqual([seat.v.x,seat.v.z,seat.v.yaw],car);
  const boot=w.containers.find(c=>c.kind==='boot'); assert.ok(raid.cabins.find(s=>s.v===boot.veh)?.reserved);
  Object.assign(p,{x:boot.x,z:boot.z});w.resolveCircle(p,p.r);w.place(p);
  assert.equal(raid.findInteract()?.c,boot);
});

import test from 'node:test';
import { operationFixture } from './operation-fixture.js';
import assert from 'node:assert/strict';
import { generateDistrict } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { makeChapter } from '../src/sim/chapter.js';
import { CHAPTER_WARD, CHAPTER_SEED } from '../src/sim/chapter-track.js';
import { jumpStorey, rideLift, returnLiftAvailable } from '../src/sim/stacks.js';
import { updateBoss } from '../src/sim/boss.js';
import { ENEMIES } from '../src/sim/data.js';
import { t } from '../src/i18n/index.js';
import { findRoute } from '../src/sim/route.js';

const ward = generateDistrict(CHAPTER_SEED, 0, CHAPTER_WARD);
const run = (step, facts) => {
  const saved = [];
  const script = makeChapter({ chapter: { step, facts } }, (n, f) => saved.push({ step: n, facts: structuredClone(f) }));
  const r = new Raid({ world: ward, mode: 'chapter', script });
  return { r, script, saved };
};
const at = (r, q) => { Object.assign(r.player, { x: q.x, z: q.z }); r.world.place(r.player); r.script.update(r, 0); };
const tick = r => stepRaid(r, 1/60);
const money = r => [r.kills, r.player.xp, r.player.credits, r.bossCash, r.cores, r.pickups.length, r.choice];

test('the same floor 20 call plate reads the actual supply carrier; both routes share the clear and descent', () => {
  const { r, script } = run(6, { supply: 'well' }), t = r.world.towers.find(t => t.name === 'Bobbin Court');
  at(r, t.layers[0].anchor);
  const button = script.frame.target;
  assert.ok(button.returnLift && button.toStorey === 20);
  assert.ok(!r.stacks[t.id].climbed.has(20));
  const arcade = run(6, { supply: 'arcade' }).r, other = arcade.world.towers[t.id];
  at(arcade, other.layers[0].anchor);
  at(arcade, button); assert.notEqual(arcade.findInteract()?.poi?.id, button.id);
  assert.ok(!returnLiftAvailable(arcade, button)); assert.ok(!rideLift(arcade, button));
  assert.ok(!arcade.script.frame.target.returnLift);
  assert.ok(arcade.world.circleFree(arcade.script.frame.target.x, arcade.script.frame.target.z, arcade.player.r));
  at(r, button); assert.equal(r.findInteract().poi.id, button.id);
  assert.ok(rideLift(r, button)); tick(r);
  assert.equal(r.player.fy, 100);
  const live = () => r.enemies.filter(e => e.group === 'chapterRoof' && !e.dead);
  assert.equal(live().length, 6);
  assert.ok(live().every(e => e.fy === 100));
  // Recycling one isn't a death; it must be replaced rather than count for a clear.
  live()[0].dead = true; tick(r); assert.equal(live().length, 6);
  live().slice(0, 4).forEach(e => r.killEnemy(e)); tick(r); assert.equal(live().length, 8);
  live().forEach(e => r.killEnemy(e)); tick(r); assert.equal(live().filter(e => e.kind === 'shrike').length, 2);
  live().forEach(e => r.killEnemy(e)); tick(r); assert.equal(script.ctx.step, 7);
  const down = script.frame.target; assert.ok(down.returnLift && !down.up); at(r, down); assert.ok(rideLift(r, down)); tick(r);
  assert.equal(r.player.fy, 0); assert.ok(script.ctx.facts.pad); assert.ok(r.world.circleFree(script.frame.target.x,script.frame.target.z,r.player.r));
});

test('the Arcade operator can follow every indicated staircase from the street to the real roof with movement input', () => {
  const { r, script } = run(6, { supply: 'arcade' }), tower = r.world.towers.find(o => o.name === 'Bobbin Court');
  at(r, tower.entry);
  const walk = goal => {
    for (let i=0; i<1600; i++) {
      const dx = goal.x-r.player.x, dz = goal.z-r.player.z, d = Math.hypot(dx,dz);
      if (d < 0.12) return;
      stepRaid(r, Math.min(1/24, d/r.player.speed), {mx: dx/d, mz: dz/d, aimX: goal.x, aimZ: goal.z});
    }
    assert.fail(`Stalled on the way to (${goal.x}, ${goal.z}) at height ${r.player.fy}`);
  };
  const point = (u,v) => { const [x,z] = tower.F.pt(u,v); return {x,z}; };
  walk(point(tower.e0+2,2.5));
  for (let k=0;k<20;k++) {
    const g=script.frame.target, path=findRoute(r,r.player.x,r.player.z,{x:g.x,z:g.z,reach:0.6});
    assert.ok(path.ok, `No path to the indicated stair at floor ${k}`); path.path.forEach(walk);
    const c=tower.cores[k%2]; walk(point(c.u+1,c.v+(k%2?13:1)));
    assert.equal(r.world.stacks[tower.id].layer,k+1);
  }
  assert.equal(r.player.fy,100); assert.equal(r.enemies.filter(e=>e.group==='chapterRoof').length,6);
});

test('street nest clear exposes a different source; a saved first bearing survives and three alone do not open it', () => {
  const { r, script, saved } = run(7, { pad: true });
  const before = money(r); at(r, script.frame.target);
  const wave = r.enemies.filter(e => e.group === 'chapterBrood'); assert.equal(wave.length, 8);
  wave.forEach(e => r.killEnemy(e)); tick(r);
  assert.equal(script.ctx.step, 8); assert.ok(r.poi[script.ctx.facts.nest].used);
  assert.deepEqual(money(r), before); assert.equal(r.nest.sites.length, 3);
  assert.ok(Math.hypot(r.nest.gate.x-r.world.pois[script.ctx.facts.nest].x,r.nest.gate.z-r.world.pois[script.ctx.facts.nest].z)>60);
  at(r,r.nest.sites[2]); r.doScan(); r.player.cd.scan=0; r.doScan();
  assert.deepEqual(saved.at(-1).facts.bearings,[2]);
  const fresh = run(8, saved.at(-1).facts), q = fresh.r, N = q.nest;
  assert.equal(N.sites.filter(s => Number.isFinite(s.bearing)).length,1);
  for (const station of N.sites.slice(0,2)) { at(q,station); q.player.cd.scan = 0; q.doScan(); }
  assert.ok(N.fix); assert.equal(N.opened,null); assert.equal(q.boss,null);
  at(q,N.threshold);
  const press = () => { stepRaid(q,1/60,{interact:true}); tick(q); };
  press(); assert.equal(N.opened,null); press();
  assert.equal(N.opened,'chapter'); assert.ok(q.world.isFree(q.world.boss.gate.x,q.world.boss.gate.z));
  assert.equal(fresh.script.ctx.step,9); assert.ok(q.boss?.unfinished);
});

test('retreat from the unfinished Matron is retryable; only her death releases the arena without paying the raid bounty', () => {
  const {r,script,saved} = run(9, { bearings:[0,1,2],breach:true });
  const before = money(r); at(r,r.nest.gate); const first = r.boss;
  assert.equal(first.e.maxHp, Math.round(ENEMIES.matron.hp * 0.6));
  at(r,r.world.insertion); tick(r); assert.equal(r.boss,null); assert.equal(first.e.killed,undefined); assert.equal(script.ctx.step,9);
  at(r,r.nest.gate); const B = r.boss; assert.notEqual(B,first);
  B.intro=0; B.e.invuln=false; r.damageEnemy(B.e,B.e.maxHp * 0.4); updateBoss(r,1/60); assert.equal(B.phase,2);
  updateBoss(r,3.1); assert.equal(B.cysts.length,4);
  B.cysts.forEach(e => r.killEnemy(e)); updateBoss(r,1/60);
  B.e.hp = B.e.maxHp * 0.2; updateBoss(r,1/60); assert.equal(B.phase,2);
  r.damageEnemy(B.e, B.e.maxHp * 2); tick(r); assert.ok(B.e.killed); assert.equal(script.ctx.step,10);
  assert.equal(saved.at(-1).step,10); assert.equal(r.bossArena.sealed,false); assert.equal(r.bossKilled,false); assert.deepEqual(money(r),before);
  assert.match(t(script.frame.line), /quiet/i); assert.equal(r.over,false);
});

for (const source of ['timer', 'projectile', 'area']) {
  test(`a lethal ${source} hit commits the quiet close before the next pending attack`, () => {
    const { r, script, saved } = run(9, { pad: true, breach: true, bearings: [0, 1, 2] });
    at(r, r.nest.gate);
    const b = r.boss, victim = r.player, before = money(r), hp = victim.hp;
    b.e.invuln = false;
    const strike = () => r.damageEnemy(b.e, b.e.hp * 2);
    const burst = () => r.damagePlayer(1e6, victim.x, victim.z, { source: 'Pending burst' });
    // Each collection dispatches newest first. Make the hit land in the same frame
    // as another already-due hostile attack, during iteration of the same collection.
    if (source === 'timer') { r.after(0, burst); r.after(0, strike); }
    if (source === 'projectile') {
      const lob = (q, hit) => r.lob(q.x, q.z, q.x, q.z, 1/120, [1, 0, 0], hit);
      lob(victim, burst); r.projectiles.at(-1).owner = 'enemy'; lob(b.e, strike);
    }
    if (source === 'area') {
      r.addArea({ owner: 'enemy', kind: 'pool', x: victim.x, z: victim.z, r: 3, life: 2, dps: 1e6 });
      r.addArea({ kind: 'cloud', x: b.e.x, z: b.e.z, r: 3, life: 2, onTick: e => { if (e === b.e) strike(); } });
    }
    tick(r);
    assert.equal(saved.at(-1)?.step, 10, 'the lethal hit persists before the raid can end');
    assert.equal(r.over, false); assert.equal(victim.hp, hp);
    assert.equal(b.active, false); assert.equal(r.bossArena.sealed, false);
    assert.deepEqual(money(r), before);
    assert.match(t(script.frame.line), /quiet/i);
    assert.equal(saved.filter(s => s.facts.matron).length, 1);
  });
}

test('revisiting a parked floor after the Matron cannot restart an earlier fight', () => {
  const { r } = run(9, { pad: true, breach: true, bearings: [0, 1, 2] });
  const tower = r.world.towers.find(t => t.name === 'Bobbin Court');
  at(r, tower.layers[0].anchor); assert.ok(jumpStorey(r, 2));
  const { x, z } = r.player;
  const pursuer = r.spawnEnemy('walker', x, z), resident = r.spawnEnemy('mite', x, z, { state: 'civ', isMimic: false });
  const pool = r.addArea({ owner: 'enemy', kind: 'pool', x, z, r: 2, life: 8, dps: 100 });
  assert.ok(jumpStorey(r, 0)); assert.ok(!r.enemies.includes(pursuer));
  at(r, r.nest.gate); r.killEnemy(r.boss.e);
  at(r, tower.layers[0].anchor); assert.ok(jumpStorey(r, 2));
  assert.ok(r.enemies.includes(resident));
  assert.ok(!r.enemies.some(e => !e.dead && e.isMimic)); assert.ok(!r.areas.includes(pool));
});

test('a completed ward rebuilt from its receipts retains the spent nest and breached shell without replaying the victory', () => {
  const nest = ward.pois.find(o => o.type === 'nest');
  const { r, script, saved } = run(10, { carrier: 'arcade', supply: 'arcade', pad: true, nest: nest.id,
    bearings: [0, 1, 2], breach: true, matron: true });
  assert.equal(r.poi[nest.id].used, true);
  assert.equal(r.nest?.opened, 'chapter');
  assert.equal(r.world.isFree(r.world.boss.gate.x, r.world.boss.gate.z), true);
  at(r, r.nest.gate); tick(r);
  assert.equal(r.boss, null); assert.equal(saved.length, 0);
  assert.equal(r.events.filter(e => e.t === 'banner' && e.title === 'MATRON DOWN').length, 0);
  assert.match(t(script.frame.line), /quiet/i);
});

test('chapter step eight paints only the nearby unread spindle whose authored Scan can take a bearing now', () => {
  const {r}=run(8,{}), {paint}=operationFixture('mainline'), site=r.nest.sites[2];
  const prompt=()=>paint(r).scanMarkHint.html;
  at(r,{x:site.x+3.01,z:site.z}); assert.equal(prompt(),'');
  at(r,site); assert.ok(prompt().includes(site.name));
  r.player.cd.scan=5; assert.equal(prompt(),''); assert.equal(r.doScan(),false); assert.equal(site.bearing,null);
  r.player.cd.scan=0; assert.ok(prompt().includes(site.name)); assert.ok(r.doScan()); assert.ok(Number.isFinite(site.bearing));
  r.player.cd.scan=0; assert.equal(prompt(),'','the already-read station must not offer another bearing');
});

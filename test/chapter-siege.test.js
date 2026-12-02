import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDistrict } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { makeChapter } from '../src/sim/chapter.js';
import { CHAPTER_WARD, CHAPTER_SEED } from '../src/sim/chapter-track.js';
import { rideLift, returnLiftAvailable } from '../src/sim/stacks.js';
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

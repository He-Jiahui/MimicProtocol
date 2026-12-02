// Compare equal active-time windows; no browser, storage, extraction or debrief.
// Count the boss's attack decisions, not the projectiles, sounds and warnings per cast.
import assert from 'node:assert/strict';
import { Raid, stepRaid } from '../../../../../../../src/sim/raid.js';
import { generateDistrict } from '../../../../../../../src/sim/world.js';
import { CHAPTER_SEED, CHAPTER_WARD, CLOSE } from '../../../../../../../src/sim/chapter-track.js';
import { makeChapter } from '../../../../../../../src/sim/chapter.js';

const hz = 24, seconds = 20;
const world = generateDistrict(CHAPTER_SEED, 0, CHAPTER_WARD);
const enter = (step, facts) => new Raid({ world, mode: 'chapter', seed: 4, script: makeChapter({chapter:{step, facts}}) });
const place = (raid, at) => {
  Object.assign(raid.player, { x: at.x, z: at.z }); raid.world.place(raid.player); raid.script.update(raid, 0);
};
const banners = raid => raid.events.filter(e => e.t === 'banner').map(e => e.title);
const survey = enter(1, {});
place(survey, survey.script.target); survey.events.length = 0;
stepRaid(survey, 1/hz, {interactPressed:true});
for (let i=0; i<2*hz; i++) stepRaid(survey, 1/hz);
assert.equal(survey.script.ctx.facts.intel.length, 1);
assert.ok(survey.events.some(e => e.t === 'relay' && e.key === 'chapter'));
assert.deepEqual(banners(survey), []);

const r = enter(9, {breach:true, bearings:[0,1,2]});
place(r, r.nest.gate);
const boss = r.boss;
r.noLethal = true; // Keep the stationary combat sample alive; not a difficulty measurement.
r.events.length = 0;
function window() {
  const start = boss.atkN;
  let hazardFrames = 0, hostileFrames = 0;
  for (let i=0; i<hz*seconds; i++) {
    stepRaid(r, 1/hz);
    if (r.areas.some(a => a.owner === 'enemy') || r.projectiles.some(p => p.owner === 'enemy')) hazardFrames++;
    if (r.enemies.some(e => !e.dead && r.isHostile(e))) hostileFrames++;
  }
  return { decisions:boss.atkN-start, hazardFrames, hostileFrames };
}
const fight = window();
assert.ok(fight.decisions > 0 && fight.hazardFrames > 0 && fight.hostileFrames > 0);
r.damageEnemy(boss.e, boss.e.maxHp * 2);
assert.ok(boss.e.killed);
r.noLethal = false;
const close = window();
assert.deepEqual(close, { decisions:0, hazardFrames:0, hostileFrames:0 });
assert.deepEqual(banners(r), ['MATRON DOWN']);
assert.equal(r.script.frame.line, CLOSE); assert.equal(r.over, false);
console.log(JSON.stringify({ hz, secondsPerWindow:seconds, fight, close, routineBanners:banners(survey), finishBanners:banners(r) }, null, 2));

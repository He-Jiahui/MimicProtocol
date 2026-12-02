// Sample the shipped field card at real action boundaries. Moving between district sites
// is accelerated; scan resolution and the UI consumer are the same ones used in play.
import { pathToFileURL } from 'node:url';
import { generateDistrict } from '../../src/sim/world.js';
import { Raid } from '../../src/sim/raid.js';
import { makeChapter } from '../../src/sim/chapter.js';
import { CHAPTER_SEED, CHAPTER_WARD } from '../../src/sim/chapter-track.js';
import { chapterStreetSites } from '../../src/sim/chapter-streets.js';
import { fieldLessonHTML } from '../../src/ui/mode-panels.js';

export function sampleWardField() {
  const world = generateDistrict(CHAPTER_SEED, 0, CHAPTER_WARD);
  const start = (step, facts = {}) => new Raid({world, seed: 10, mode: 'chapter', script: makeChapter({chapter: {step, facts}})});
  const field = r => fieldLessonHTML(r).replace(/<[^>]+>/g, '').trim();
  const move = (r, at) => { Object.assign(r.player, {x: at.x, z: at.z}); world.place(r.player); r.script.update(r, 0); };
  const scan = r => { r.player.cd.scan = 0; r.doScan(); };
  const sites = chapterStreetSites(world), trace = field(start(3));
  const r = start(4), infiltrator = sites.evacuation.find(s => s.mimic);
  move(r, infiltrator.at);
  const rescue = () => ({field: field(r), wrong: (r.chapter.ctx.facts.wrong || []).length, identified: (r.chapter.ctx.facts.ruledOut || []).length});
  const unassisted = rescue(), badOrder = r.findInteract();
  if (badOrder?.key !== `ch1:${infiltrator.id}`) throw Error('Wrong resident in the trial');
  r.updateInteract(1/60, {interactPressed: true});
  const mistaken = rescue();
  move(r, world.insertion); scan(r); const emptyScan = rescue();
  move(r, sites.queue); scan(r); const recovered = rescue();
  const bearingRaid = start(8), bearings = [];
  const bearing = () => ({field:field(bearingRaid), count: bearingRaid.chapter.ctx.facts.bearings?.length || 0, breach:!!bearingRaid.chapter.ctx.facts.breach});
  bearings.push(bearing());
  for (const s of bearingRaid.nest.sites) { move(bearingRaid, s); scan(bearingRaid); bearings.push(bearing()); }
  move(bearingRaid, bearingRaid.nest.threshold); scan(bearingRaid);
  const gateScan = bearing(), offer = bearingRaid.findInteract();
  if (offer?.mode !== 'confirm') throw Error('Expected the field confirmation');
  bearingRaid.updateInteract(1/60, {interactPressed:true});
  const armedOnly = bearing();
  bearingRaid.updateInteract(1/60, {interactPressed:true});
  const confirmed = bearing();
  // Use distinct district instances for gameplay layers if this probe ever rides the lift.
  const lobby = world.towers.find(t => t.name === 'Bobbin Court').layers[0].anchor;
  const roof = ['well', 'arcade'].map(supply => { const raid = start(6, {supply}); move(raid,lobby); return {supply, field:field(raid), lift:!!raid.chapter.frame.target.returnLift}; });
  return {worldSeed:CHAPTER_SEED, raidSeed:10, trace, rescue:{unassisted,mistaken,emptyScan,recovered}, bearings, gateScan, armedOnly, confirmed, roof};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(sampleWardField(), null, 2));

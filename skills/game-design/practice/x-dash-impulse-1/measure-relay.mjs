// From the repository root, run: node skills/game-design/practice/x-dash-impulse-1/measure-relay.mjs [checkout]
// Read only. Compare a package checkout with an archive of the recorded base.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const load = name => import(pathToFileURL(resolve(process.argv[2] || '.', name)).href);
const [{ Raid, stepRaid }, { generateWorld }, { jobOf, revealJobs }, { routeTargets, setRoute }, { makeBot }] = await Promise.all([
  'src/sim/raid.js','src/sim/world.js','src/sim/jobs.js','src/sim/route.js','test/bot.js',
].map(load));
const world = generateWorld(20261125), raid = new Raid({ world, seed:2026, classId:'rifleman' });
const bot = makeBot({ scanEvery:0 }), job = jobOf(raid,'relay'), dock = world.extractions[1], p = raid.player;
const rows = [], round = n => Number(n.toFixed(5));
raid.autoPick = true; revealJobs(raid,'relay');
for (let frame = 1; frame <= 600 * 60 && !raid.over; frame++) {
  const key = job.state === 'done' ? `extract:${dock.id}` : `job:${job.id}`;
  const target = routeTargets(raid).find(t => t.key === key);
  if (target && raid.route?.target?.key !== key) setRoute(raid,target,true);
  const input = bot(raid,1/60), d = Math.hypot(p.x-job.x,p.z-job.z), before = p.hp;
  if (job.state === 'active' && d > 7.5) { input.mx = (job.x-p.x)/d; input.mz = (job.z-p.z)/d; }
  stepRaid(raid,1/60,input);
  if (frame % 60 === 0 || p.hp < before || raid.over) rows.push([frame,round(p.x),round(p.z),round(p.hp),job.state]);
  raid.events.length = 0;
  if (job.state === 'failed') break;
}
console.log(JSON.stringify({world:20261125,seed:2026,hz:60,outcome:raid.result?.outcome,exit:raid.result?.exit,
  columns:['frame','x_m','z_m','hp','job'], rows}));

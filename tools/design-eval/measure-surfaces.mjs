// Replay the evaluation leaf's transfer cases independently of the Range decision.
import { pathToFileURL } from 'node:url';
import { generateDistrict } from '../../src/sim/world.js';
import { Raid, stepRaid } from '../../src/sim/raid.js';
import { exitInfo } from '../../src/sim/jobs.js';
import { measureMotion, measureHud } from './surface-metrics.mjs';

const verbs = ['approach contact', 'scan', 'approach terminal', 'use terminal'];
const lands = s => s.approach === null && s.jobs.includes('job1') && s.gateOpen;

function playSegment(district, omit) {
  const r = new Raid({world: district, firstDeployment: true, orders: [{id:'job1', type:'survey', sector:0, left:2}]});
  const a = r.approach;
  const snapshot = () => ({approach: r.approach?.step ?? null, jobs: r.ops.list.map(job => job.id), gateOpen: exitInfo(r, district.extractions[0]).open});
  const moveTo = dest => Object.assign(r.player, {x: dest.x, z: dest.z});
  const before = snapshot();
  for (const verb of verbs) {
    if (verb === omit) continue;
    if (verb === 'approach contact') moveTo(a.at);
    if (verb === 'scan') r.doScan();
    if (verb === 'approach terminal') moveTo(a.terminal);
    if (verb === 'use terminal') {
      const offer = r.findInteract();
      if (offer?.type === 'terminal' && offer.ok) r.completeInteract(offer);
    }
    stepRaid(r, 1/60);
  }
  return {omit, before, after: snapshot()};
}

export function measureFirstDeployment() {
  const world = generateDistrict(1, 0);
  const full = playSegment(world, null), inverses = verbs.map(verb => playSegment(world, verb));
  const landed = s => s.before.approach === 'contact' && !s.before.gateOpen && !s.before.jobs.includes('job1') && lands(s.after);
  const required = inverses.filter(s => !lands(s.after)).map(s => s.omit);
  return {source:'Legacy first deployment, district 1/variant 0; position set directly, 1/60 s per attempted verb, no optional second scan. Simulated quest state only.',
    verbs, full, inverses, required, landing: landed(full) ? 'PASS' : 'FAIL',
    // A losing path cannot establish what is required for a successful one.
    segmentLength: !landed(full) ? 'PENDING' : required.length >= 3 && required.length <= 7 ? 'PASS' : 'FAIL'};
}

export function measureSurfaces() {
  const ink = step => Array.from({length:4}, (_,i) => [i*step,200]);
  const hud = [[0,0,200,300],[0,200,200,400]];
  return {sheet: 'x-rev-eval-1/measure-surfaces-v1', scope:'Separate transfer cases. Excluded from the counterfire verdict.',
    timingFixture:{source:'Invented schedule in ms from visible commit; no frame or input capture.',
      entrance: measureMotion('enter', [[0,120],[35,120],[70,120],[105,120]]),
      exitAtLimit: measureMotion('exit', [[0,150]]), emphasisAtLimit: measureMotion('standard', [[0,300]]),
      legalStartLateFinish: measureMotion('accents', ink(40)), inBudget: measureMotion('accents', ink(24))},
    hudFixture:{source:'Invented settled rectangles (CSS px), 1000×600; no rendered HUD capture.',
      clear: measureHud(1000,600,hud), intrusion: measureHud(1000,600,[...hud,[400,230,500,280]])},
    questSimulation: measureFirstDeployment()};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(measureSurfaces(), null, 2));
}

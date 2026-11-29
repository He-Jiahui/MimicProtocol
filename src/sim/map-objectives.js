// Temporary objective pins use only the current broadcast, visited floors and visible
// actors. In particular, a guard moving out of sight must not become a tracking device.
import { SEE_RANGE } from './doors.js';

function trainingActors(script, step) {
  if (step === 2 || step === 4) return script.dummies || [];
  if (step === 5) return script.mimics?.filter(e => e.linkT > 0 || e.wasDisguised) || [];
  return step === 6 ? [script.elite] : [];
}

export function objectiveTargets(raid) {
  const out = [], w = raid.world, p = raid.player;
  const seen = e => e && !e.dead && Math.hypot(e.x - p.x, e.z - p.z) <= SEE_RANGE && raid.sameLevel(p, e) && w.hasLos(p.x, p.z, e.x, e.z);
  const pin = (kind, id, q, label, linkTo) => out.push({ kind, id, x: q.x, z: q.z, label, linkTo });
  if (raid.script?.blockExtract) {
    const step = raid.script.objective();
    const props = raid.markers || trainingActors(raid.script, step.index);
    for (const q of props) if (raid.markers || seen(q)) pin('training', q.id ?? `${q.x}:${q.z}`, q, step.title);
  }
  if (seen(raid.gateGuard) && !raid.gateCleared && w.passage) pin('guard', raid.gateGuard.id, raid.gateGuard, 'Passage guard', `passage:${w.passage.id}`);
  const hunting = raid.contracts?.some(c => c.id === 'elites' && c.have < c.need) || raid.ops?.list.some(o => o.type === 'hunt' && o.gained < o.left);
  for (const e of raid.enemies || []) {
    if (!e.stairGuard) {
      if (hunting && e !== raid.gateGuard && e.elite && !e.noDrop && raid.isHostile(e) && seen(e)) pin('elite', e.id, e, 'Elite');
      continue;
    }
    if (!seen(e)) continue;
    const { tower, storey } = e.stairGuard;
    const gate = w.pois.find(q => q.type === 'stairGate' && q.tower === tower && q.storey === storey);
    if (!gate || raid.stacks[tower].closedGate !== storey || !seen(gate)) continue;
    pin('stairgate', gate.id, gate, 'Locked stair');
    pin('guard', e.id, e, 'Stair guard', `stairgate:${gate.id}`);
  }
  const fight = raid.boss;
  if (fight?.active && fight.enc && raid.bossArena) {
    const key = `fight:${fight.enc.body}`;
    pin('fight', fight.enc.body, raid.bossArena, fight.enc.name);
    if (fight.swing?.token === fight.token) for (const sac of fight.swing?.loads || []) if (seen(sac)) pin('load', sac.id, sac, 'Load sac', key);
    for (const cyst of fight.cysts || []) if (seen(cyst)) pin('cyst', cyst.id, cyst, 'Brood cyst', key);
  }
  // The roof encounter is disclosed by the beacon on the roof, never by a street survey.
  for (const tw of w.towers || []) {
    if (!tw.roost || w.stacks[tw.id].layer !== tw.storeys || !raid.stacks[tw.id].climbed.has(tw.storeys)) continue;
    const beacon = w.pois.find(q => q.type === 'roost' && q.tower === tw.id);
    if (!seen(beacon) || raid.poi[beacon.id].used || fight?.active) continue;
    pin('roost', tw.id, beacon, 'Roof Beacon', `roofarena:${tw.id}`);
    pin('roofarena', tw.id, tw.arena, 'Finial Regent');
  }
  return out;
}

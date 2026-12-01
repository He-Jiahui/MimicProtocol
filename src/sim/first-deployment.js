// A single guided approach on the district the lift actually drew. Use the terminal's
// public walk, so the contact isn't placed on the far side of a courtyard wall.
import { findRoute, setRoute } from './route.js';
import { message } from '../i18n/index.js';

function contact(raid, at) {
  const e = raid.spawnEnemy('walker', at.x, at.z, { state: 'disguised', flat: true });
  e.habit = null; e.waitT = Infinity; e.lurker = 'aura';
  return e;
}
export function startApproach(raid) {
  const w = raid.world, p = raid.player;
  const terminal = w.dispatch || w.pois.filter(q => q.type === 'terminal').sort((a,b) => Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0];
  const { path } = findRoute(raid, p.x, p.z, { ...terminal, kind: 'terminal', reach: 2 });
  let at = terminal;
  walk: for (let i = 1; i < path.length; i++) {
    const a = path[i-1], b = path[i], steps = Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/2);
    for (let j=1; j<=steps; j++) {
      const x = a.x+(b.x-a.x)*j/steps, z = a.z+(b.z-a.z)*j/steps;
      if (w.zoneAt(x,z) && w.circleFree(x,z,1)) { at = {x,z}; break walk; }
    }
  }
  raid.approach = { step: 'contact', terminal, at, contact: contact(raid, at) };
  raid.markers = [{ ...at, r: 2 }];
  setRoute(raid, {key:'training:contact'}, true);
}
export function updateApproach(raid) {
  const a = raid.approach;
  if (!a || a.step !== 'contact') return;
  if (!a.read) {
    if ((a.contact.dead || a.contact.wasDisguised) && Math.hypot(raid.player.x - a.at.x, raid.player.z - a.at.z) < 90) a.contact = contact(raid, a.at);
    return;
  }
  a.step = 'terminal'; raid.markers = [{ ...a.terminal, r: 2 }];
  // Another unmarked coat waits on the approach. No prompt or gate for reading it.
  contact(raid, a.terminal);
  raid.surveyed.add(a.terminal.id);
  setRoute(raid, {key:`terminal:${a.terminal.id}`}, true);
  raid.relay('Relay: Contact identified. Hack the marked terminal for clearance.', 'terminal');
}
export function finishApproach(raid) {
  raid.approach = null; raid.markers = null;
  const ex = raid.world.extractions.find(e => e?.idx === 0);
  setRoute(raid, {key:`extract:${ex.id}`}, true);
  raid.relay(message('Relay: {exit} is clear. Follow the route to leave, or stay and explore.', {exit:message(ex.name)}), 'handoff');
  raid.emit({t:'districtBriefed'});
}

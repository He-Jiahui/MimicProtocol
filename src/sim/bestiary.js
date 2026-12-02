import { ENEMIES } from './data.js';
import { message } from '../i18n/index.js';

// The bodies are owned by ENEMIES. Structures (including the dummy and boss parts)
// are not monsters; encounter scripts without a body do not appear here either.
export const monsterKinds = Object.keys(ENEMIES).filter(id => !ENEMIES[id].structure);
export function knownMonsters(ids) {
  return monsterKinds.filter(id => Array.isArray(ids) && ids.includes(id));
}

const guides = {
  walker: message('The Husk turns toward you before it swings. Circle past the edge of the marked arc, then hit it as it recovers.'),
  mite: message('The crouch fixes its pounce direction. Step sideways before it springs; backing straight away keeps you in its path.'),
  spitter: message('Keep moving across its aim as it spits. Leave the pool at the impact point and follow the Bloat as it changes position.'),
  skitter: message('Watch for the narrow line as it circles. Cross that line before the leap, then turn back while it recovers.'),
  brute: message('Step across the charge lane. If it hits a wall, use the recovery to attack; otherwise circle around its front plate.'),
  mote: message('Its beam follows the line fixed when it starts charging. Move across the line before the shot fires.'),
  lobber: message('The shell lands ahead of your last movement. Change direction as the landing ring appears and stay outside it until impact.'),
  titan: message('Leave the ring around its feet when it charges a shockwave. Watch for the Mites it calls in while you make room.'),
  hollow: message('It keeps creeping closer while it primes its burst. Open a gap before it explodes.'),
  shrike: message('Move away from the growing shadow before the dive lands. Attack while the Shrike is grounded.'),
  coilwick: message('The arc can jump through a packmate. Leave the marked spot during the charge, or break the link by taking out the relay creature.'),
  slabback: message('Small hits glance off the front plate. Slip around its slash and attack the flank or catch it in recovery.'),
  buffer: message('Its slash shoves you along the direction of the swing. Step outside the arc before it connects, then close again.'),
  rimepump: message('The aiming line fixes the path of its slowing shot. Step across it during the windup.'),
  bellows: message('Run out of the landing ring when the Ray drops a sac. It follows the high pass with a low skim.'),
  spindle: message('It brakes low before pulsing a slowing field. Leave the circle around the Kite before the pulse.'),
  matron: message('Bait a slam toward a brood sac and step out of the cone. The burst staggers the Matron and gives you time to attack.'),
  regent: message('Leave the marked downdraft circles before they land. Move across the line of advancing slams instead of retreating along it.'),
};

export function guideFor(known, id) {
  return known.includes(id) && monsterKinds.includes(id) ? guides[id] : null;
}

// Arm only a real outing, with a snapshot of IDs. Replays and simulations have
// neither a tracker nor a profile reference. Sighting events use the usual frame drain.
export function watchEncounters(raid, profile, replay) {
  if (raid.mode === 'raid' || (!replay && ['tutorial', 'prologue'].includes(raid.mode))) {
    raid.seenMonsters = new Set(knownMonsters(profile.bestiary));
  }
}
export function meetMonster(raid, e) {
  if (!raid.seenMonsters || !e?.isMimic || raid.seenMonsters.has(e.kind) || !monsterKinds.includes(e.kind)
    || e.decoyT !== undefined || !raid.isHostile(e)) return;
  raid.seenMonsters.add(e.kind);
  raid.emit({ t: 'monsterMet', kind: e.kind });
}
export function fileEncounters(raid, events, profile, save) {
  if (!raid.seenMonsters) return;
  let changed = false;
  for (const e of events) if (e.t === 'monsterMet' && raid.seenMonsters.has(e.kind) && !profile.bestiary.includes(e.kind)) {
    profile.bestiary.push(e.kind); changed = true;
  }
  if (changed) {
    save();
    if (raid.mode !== 'prologue') raid.toast('New field guide in the monster bestiary.', '#9fe8ff', 'scan');
  }
}

import { PIECES, ADVANCED, STOCK } from '../sim/accessory-data.js';
import { raidBonusArt } from './raid-bonus-art.js';
import { MEDS } from '../sim/meds.js';
import { SKILL_KITS } from '../sim/skill-data.js';

// The ledger groups by its printed source. Resolve that identity here without changing
// the events or merging rows that share a picture (e.g. different enemies' slashes).
const sources = new Map([
  ...Object.values(SKILL_KITS).flat().map(({ name, behavior }) => [name, behavior]),
  ...Object.entries({ ...PIECES, ...ADVANCED, ...STOCK }).map(([key, { name }]) => [name, raidBonusArt(key)]),
  ...Object.entries(MEDS).map(([grade, { name }]) => [name, raidBonusArt(`med_${grade}`)]),
  ...Object.entries({
    'Line Discharge': 'piercingLine', 'Suppression burst': 'burstRifle',
    'Fuse Tack link': 'fuseTack', 'Pattern Double thrust': 'patternDouble', 'Pattern Double trap': 'patternDouble',
    'Datum Stake burn': 'datumStake', 'Plague death cloud': 'plagueBurst', 'Venom rupture': 'witherCloud',
    'Red Fray': 'fray', 'Venom': 'venom',
    'Hollow Heart': 'hollowPulse', 'Rending': 'slot_weapon', 'Melee strike': 'clawCut',
    'Medkit': raidBonusArt('med_prologue'), 'Second Wind': 'secondWind', 'Healing drone': 'medicalDrone',
    'Gear regeneration': 'repair', 'Level up': 'level', 'Vehicle ram': 'ramImpact', 'Vehicle explosion': 'blastFragments',
  }),
]);
const incoming = new Map(Object.entries({
  Slash: 'clawCut', Swipe: 'clawCut', 'Lurker slash': 'clawCut', Ambush: 'clawCut',
  Slam: 'groundImpact', Strike: 'groundImpact', 'Training strike': 'groundImpact', 'Swing landing': 'groundImpact',
  Charge: 'groundImpact', Rush: 'groundImpact', Pounce: 'groundImpact', Dive: 'swoop',
  Counterfire: 'returnFire', Beam: 'beamEmitter', 'Rime shot': 'iceShard',
  Spit: 'spitSplash', 'Spit fan': 'spitSplash', Pool: 'spitSplash', 'Venom drain': 'venom_drain',
  'Sac burst': 'sporePod', 'Cyst burst': 'sporePod', 'Dropped sac': 'sporePod', 'Falling sac': 'sporePod', 'Spore rain': 'sporePod',
  'Suicide burst': 'blastFragments', 'Cinder shell': 'fireTrail', 'Blazing trail': 'fireTrail', 'Blazing death burst': 'fireTrail',
  'Chain arc': 'arcJump', 'Voltaic orb': 'arcJump', 'Chain roar': 'pressureWave', Shockwave: 'pressureWave', Downdraft: 'pressureWave',
  'Drag field': 'tethered', Heelprint: 'heelprint', Fall: 'descent', 'Falling debris': 'wreckage', 'Blood Shrine': 'shrine',
}));

export function meterArt(source, category) {
  if (category === 'taken') {
    // A vehicle blast can include the full initiating hit inside parentheses. Stacked
    // drains end with their effect; lingering pools retain the parent ability's picture.
    if (source.startsWith('Vehicle explosion (')) return 'blastFragments';
    const ability = source.split(' · ').at(-1).replace(/ pool$/, '');
    if (incoming.has(ability)) return incoming.get(ability);
  }
  return sources.get(source) ?? 'unknown';
}

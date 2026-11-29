import { SKILL_KITS } from './skill-data.js';

// Static game data for the web demo. Numbers follow docs 17, 18, 19 and 23 where
// they are stated; everything else is a tuning guess marked (Proposal) in spirit.

export const BLOCK = 100;          // metres per city block (doc 17)
export const BLOCKS = 5;           // 5 x 5 blocks = a 500 m square, built densely
export const ROAD_HALF = 7;        // road half width at each block edge
export const CLOCK_START = 18.5;   // 18:30
export const CLOCK_HOURS = 7.5;    // until 02:00
export const RAID_SECONDS = 30 * 60;
export const SCAN_RANGE = 35;
export const SCAN_TIME = 4;
export const SCAN_COOLDOWN = 15; // Starting guess: several uses in a fight, with time to act between pulses.
export const PASSIVE_RANGE = 12;
export const EXTRACT_TIME = 6;
export const HOSTILE_CAP = 48;      // hard cap on hostile enemies
export const AUTO_CAP = 32;         // the director stops reinforcing at this many
// Street roster start values: regular HP 0.75 -> 0.78, damage 0.70 -> 0.72, applied after zone and tier.
export const ENEMY_HP = 0.78, ENEMY_DMG = 0.72, ELITE_HP = 3, ELITE_DMG = 1.15;
export const SHOT_BUDGET = 5;       // enemy projectiles and pending attacks in play
export const SUMMON_CAP = 6;
// Aim height (doc 33, doc 64 Package 9): a line of fire leaves the chest; a low obstacle (grid 2:
// a parapet, a car, a crate) stops a round passing lower than LOW_TOP over its floor; a blade
// reaches MELEE_UP over the operator's floor. Start values.
export const CHEST = 1.3, LOW_TOP = 1.1, MELEE_UP = 2.2;

// ---- Danger zones (doc 17, section 3) ----
export const ZONES = [
  { id: 0, name: 'Shelter', label: 'Z0 SAFE', hp: 1.0, dmg: 1.0, elite: 0.0, loot: 0.5, host: 0.0, color: [0.45, 0.75, 1.0], css: '#7ac4ff', mimics: [] },
  { id: 1, name: 'Calm', label: 'Z1 LOW', hp: 1.0, dmg: 1.0, elite: 0.03, loot: 1.0, host: 1.0, color: [0.3, 0.95, 0.5], css: '#55e88a', mimics: ['walker', 'walker', 'walker', 'spitter'] },
  { id: 2, name: 'Contested', label: 'Z2 ELEVATED', hp: 1.3, dmg: 1.15, elite: 0.06, loot: 1.4, host: 1.3, color: [1.0, 0.9, 0.25], css: '#ffe04a', mimics: ['walker', 'walker', 'spitter', 'skitter', 'skitter', 'coilwick'] },
  { id: 3, name: 'Hot', label: 'Z3 HIGH', hp: 1.7, dmg: 1.35, elite: 0.09, loot: 1.9, host: 1.6, color: [1.0, 0.55, 0.15], css: '#ff9230', mimics: ['walker', 'walker', 'spitter', 'skitter', 'skitter', 'brute', 'coilwick', 'slabback'] },
  { id: 4, name: 'Core', label: 'Z4 CRITICAL', hp: 2.2, dmg: 1.6, elite: 0.12, loot: 2.6, host: 2.0, color: [1.0, 0.2, 0.25], css: '#ff3d4d', mimics: ['walker', 'spitter', 'skitter', 'skitter', 'brute', 'hollow', 'hollow', 'coilwick', 'slabback'] },
];

// Chance that an ambient pedestrian is a disguised Mimic, by zone.
export const MIMIC_SHARE = [0, 0.3, 0.4, 0.5, 0.62];

// ---- Threat Tiers (demo: T1 to T3). hp 1.2^(T-1) gives the 1.44 of doc 17. ----
export const TIERS = [
  null,
  { id: 1, hp: 1.0, dmg: 1.0, elite: 0.0, rare: 1.0, pay: 1.0 },
  { id: 2, hp: 1.2, dmg: 1.15, elite: 0.03, rare: 1.25, pay: 1.15 },
  { id: 3, hp: 1.44, dmg: 1.32, elite: 0.06, rare: 1.5, pay: 1.3 },
];

export const BANDS = [
  { name: 'Dusk', from: 18.5 },
  { name: 'Nightfall', from: 20.5 },
  { name: 'Night', from: 22.5 },
  { name: 'Deep Night', from: 24.5 },
];

// ---- Mimic archetypes (doc 03, section 3) ----
export const ENEMIES = {
  // windup: seconds of telegraph before the hit; recover: seconds it is winded afterwards.
  walker: { name: 'Husk', hp: 48, dmg: 9, speed: 4.2, r: 0.5, xp: 6, credits: 3, range: 1.9, windup: 0.75, cd: 1.6, recover: 0.9 },
  mite: { name: 'Mite', hp: 15, dmg: 5, speed: 5.2, r: 0.32, xp: 5, credits: 1, range: 3.2, windup: 0.5, cd: 1.8, recover: 0.9 },
  spitter: { name: 'Bloat', hp: 46, dmg: 11, speed: 3.6, r: 0.5, xp: 10, credits: 5, range: 16, windup: 0.9, cd: 3.2, recover: 0.3 },
  skitter: { name: 'Skitter', hp: 36, dmg: 9, speed: 7.0, r: 0.45, xp: 9, credits: 6, range: 6.5, windup: 0.6, cd: 2.4, recover: 1.1 },
  brute: { name: 'Brute', hp: 280, dmg: 26, speed: 3.1, r: 0.9, xp: 30, credits: 16, range: 3.6, windup: 1.3, cd: 3.0, poise: 60, recover: 1.2 },
  mote: { name: 'Mote', hp: 34, dmg: 14, speed: 4.2, r: 0.45, xp: 9, credits: 4, range: 16, windup: 1.4, cd: 4.0, recover: 0.6 },
  lobber: { name: 'Lobber', hp: 90, dmg: 18, speed: 2.8, r: 0.7, xp: 14, credits: 7, range: 23, windup: 1.0, cd: 4.2, recover: 0.8 },
  titan: { name: 'Titan', hp: 1700, dmg: 30, speed: 3.2, r: 1.5, xp: 160, credits: 60, range: 5.2, windup: 1.4, cd: 3.2, poise: 300, recover: 1.4 },
  hollow: { name: 'Hollow', hp: 30, dmg: 22, speed: 5.6, r: 0.42, xp: 7, credits: 4, range: 2.4, windup: 1.0, cd: 9, recover: 0 },
  // Shrike (doc 33, doc 64 Package 9): a winged Mimic. It roosts under the viaduct and on lamp
  // gantries, circles at 5 to 8 m and dives where its shadow grows. speed is its flight speed,
  // range the farthest it commits a dive from, windup the dive warning (stretched by the warning
  // setting), recover the time it lies grounded after a dive, tall its body over its base aloft.
  // Never a disguise, never in a Zone's ambient list. All start values.
  shrike: { name: 'Shrike', hp: 62, dmg: 17, speed: 7.4, r: 0.85, xp: 13, credits: 7, range: 15, windup: 1.1, cd: 3.6, recover: 2.4, tall: 1.3, flier: true },
  coilwick: { name: 'Coilwick', hp: 28, dmg: 12, speed: 3.8, r: 0.42, xp: 8, credits: 4, range: 11, windup: 1.05, cd: 3.6, recover: 0.8 },
  slabback: { name: 'Slabback', hp: 135, dmg: 15, speed: 3.2, r: 0.77, xp: 13, credits: 6, range: 2.1, windup: 0.95, cd: 2.4, recover: 1.25 },
  buffer: { name: 'Buffer Ram', hp: 79, dmg: 10, speed: 4.5, r: 0.64, xp: 11, credits: 5, range: 2.1, windup: 0.85, cd: 2.8, recover: 1.15 },
  rimepump: { name: 'Rime Pump', hp: 52, dmg: 8, speed: 3.3, r: 0.52, xp: 10, credits: 5, range: 15, windup: 0.85, cd: 3.7, recover: 0.7 },
  bellows: { name: 'Bellows Ray', hp: 58, dmg: 15, speed: 6.5, r: 0.85, xp: 13, credits: 6, range: 9, windup: 0.95, cd: 5.5, recover: 2.8, tall: 1.4, flier: true },
  spindle: { name: 'Spindle Kite', hp: 39, dmg: 7, speed: 7.5, r: 0.62, xp: 10, credits: 4, range: 3.1, windup: 0.85, cd: 4.5, recover: 2.5, tall: 1.2, flier: true },
  // Boss and boss parts (doc 22, B1)
  matron: { name: 'Matron of Hollows', hp: 3900, dmg: 22, speed: 3.4, r: 2.2, xp: 400, credits: 150, range: 7, windup: 1.4, cd: 3.2, poise: 320, boss: true },
  // The roof boss of a core tower (boss.js, encounter 'finial'). Its row starts as a copy of the
  // Matron's numbers: a tuning guess to hook the fight up, not a signed-off balance value.
  regent: { name: 'Finial Regent', hp: 3900, dmg: 22, speed: 3.4, r: 2.2, xp: 400, credits: 150, range: 7, windup: 1.4, cd: 3.2, poise: 320, boss: true },
  cyst: { name: 'Brood Cyst', hp: 220, dmg: 0, speed: 0, r: 1.3, xp: 12, credits: 0, range: 0, windup: 0, cd: 0, structure: true },
  // Brood sacs on the Matron's floor: shoot one and it bursts into a venom pool; bait her slam onto one and she staggers.
  sac: { name: 'Brood Sac', hp: 70, dmg: 16, speed: 0, r: 0.9, xp: 2, credits: 0, range: 0, windup: 0, cd: 0, structure: true },
  dummy: { name: 'Target Dummy', hp: 120, dmg: 0, speed: 0, r: 0.5, xp: 0, credits: 0, range: 0, windup: 0, cd: 0, structure: true },
};

// Small swarm bodies, suicide forms, Titans and stationary targets do not roll affixes.
export const ELITE_KINDS = new Set(['walker', 'spitter', 'skitter', 'brute', 'shrike', 'coilwick', 'slabback', 'buffer', 'rimepump', 'bellows', 'spindle']);
export const SCAN_ELITE_CHANCE = 2 / 3;

// ---- Elite affixes (doc 18, section 4) ----
export const AFFIXES = {
  armored: { name: 'Armored', color: [0.45, 0.65, 1.0], css: '#74a6ff' },
  blazing: { name: 'Blazing', color: [1.0, 0.5, 0.1], css: '#ff8a1e' },
  voltaic: { name: 'Voltaic', color: [0.6, 0.9, 1.0], css: '#9ee6ff' },
  leeching: { name: 'Leeching', color: [0.3, 1.0, 0.4], css: '#56ff6e' },
  hivebound: { name: 'Hivebound', color: [0.9, 0.8, 0.3], css: '#e8cc4c' },
  phasing: { name: 'Phasing', color: [0.85, 0.4, 1.0], css: '#d966ff' },
};
export const AFFIX_IDS = Object.keys(AFFIXES);

// ---- Run items (doc 18, section 5) ----
export const RARITY = [
  { name: 'Common', css: '#b9c4cf', color: [0.75, 0.8, 0.85], q: 1.0 },
  { name: 'Enhanced', css: '#4de1ff', color: [0.3, 0.9, 1.0], q: 1.1 },
  { name: 'Rare', css: '#6c8cff', color: [0.45, 0.55, 1.0], q: 1.25 },
  { name: 'Prototype', css: '#ffc23d', color: [1.0, 0.78, 0.25], q: 1.45 },
  { name: 'Legendary', css: '#ff5e3a', color: [1.0, 0.4, 0.2], q: 1.7 },
];
// Run item rarity index: 0 Common, 1 Enhanced, 3 Prototype (shares the gear palette).
export const ITEMS = {
  hair_trigger: { name: 'Hair Trigger', rarity: 0, tag: 'Ballistic', desc: '+8% attack speed' },
  spike_gloves: { name: 'Spike Gloves', rarity: 0, tag: 'Melee', desc: '+10% melee damage' },
  plating: { name: 'Reinforced Plating', rarity: 0, tag: 'Defense', desc: '+12% max health' },
  coolant: { name: 'Coolant Loop', rarity: 0, tag: 'Utility', desc: '+6% skill cooldown rate' },
  salvage_eye: { name: 'Salvage Eye', rarity: 0, tag: 'Economy', desc: '+8% Credits' },
  // Under doc 59 (doc 64, Package 4) a raid item either changes a direct stat for this raid or adds
  // an effect started only by a deliberate aimed hit on a revealed hostile, once per attack. Nothing
  // starts from a tick, a sentry, a copy or another item's hit, and nothing touches a figure that
  // looks human. The effects live in Raid.itemsOnHit, killEnemy and updateRunItems.
  static_coil: { name: 'Static Coil', rarity: 1, tag: 'Elemental', desc: '8% on a deliberate hit: lightning arcs to another revealed hostile in sight for 20' },
  venom_sac: { name: 'Venom Sac', rarity: 1, tag: 'DoT', desc: '+15% damage over time' },
  overwatch: { name: 'Overwatch Node', rarity: 1, tag: 'Summon', desc: 'Summon shots deal +10% damage. Item drones last +15% longer.' },
  hardlight: { name: 'Hardlight Barrier', rarity: 1, tag: 'Defense', desc: 'Barrier of 10% max health, returns after 8 s' },
  hive_core: { name: 'Hive Core', rarity: 3, tag: 'Summon', desc: '6% when a deliberate hit kills: a drone for 10 s' },
  mimic_heart: { name: 'Mimic Heart', rarity: 3, tag: 'Sustain', desc: 'A kill by a deliberate hit heals 1% and adds +0.5% damage (max +10%)' },
  ghost_signal: { name: 'Ghost Signal', rarity: 3, tag: 'Sense', desc: 'Linked disguises take 25% longer to act on a scan' },
  piercer: { name: 'Tungsten Core', rarity: 0, tag: 'Ballistic', desc: 'Shots pierce +1 enemy' },
  magnet: { name: 'Salvage Magnet', rarity: 0, tag: 'Utility', desc: '+40% pickup range' },
  frag_rounds: { name: 'Frag Rounds', rarity: 1, tag: 'Explosive', desc: 'A kill by a deliberate hit has a 20% chance to burst for 40' },
  // These keep working for 3 s after a deliberate hit, then fall quiet.
  orbit_blades: { name: 'Orbit Blades', rarity: 1, tag: 'Melee', desc: 'For 3 s after a deliberate hit, blades circle you and cut revealed hostiles' },
  arc_emitter: { name: 'Arc Emitter', rarity: 1, tag: 'Elemental', desc: 'For 3 s after a deliberate hit, chain lightning strikes nearby revealed hostiles every 2.4 s' },
  nova_core: { name: 'Nova Core', rarity: 3, tag: 'Elemental', desc: 'For 3 s after a deliberate hit, a shock nova bursts from you every 6 s and slows' },
  // A chain, a bleed and a burn patch (doc 59).
  arc_lead: { name: 'Arc Lead', rarity: 1, tag: 'Elemental', desc: 'A deliberate hit arcs to another revealed hostile within 6 m for 12; each find adds a hop' },
  anticoagulant: { name: 'Anticoagulant Rounds', rarity: 1, tag: 'DoT', desc: 'A deliberate hit makes the target bleed 8 a second for 4 s; more finds lengthen it' },
  thermite: { name: 'Thermite Tips', rarity: 3, tag: 'Elemental', desc: 'A deliberate hit leaves a burning patch under the target (every 1.5 s at most)' },
  // Capacitor, Overflow Valve, Feedback Loop, Catalyst, Afterglow and Echo Chamber left with
  // Charge and Overdrive (doc 64, Package 2). Raids are never saved, so nothing holds them.
};
export const ITEM_IDS = Object.keys(ITEMS);

// Stat item stacking: e*s / (1 + 0.1(s-1)), limited to 10e (doc 18).
export const stackStat = (e, s) => (s <= 0 ? 0 : Math.min(10 * e, (e * s) / (1 + 0.1 * (s - 1))));
export const stackChance = (p, s) => 1 - Math.pow(1 - p, s);

// Rarity odds for a run item given quality Q (doc 18, end of section 5).
export function itemRarityWeights(Q) {
  return [70, 25 * Q, 5 * Math.pow(Q, 1.5)];
}

// ---- Classes (doc 18, section 3) ----
export const CLASSES = {
  rifleman: {
    name: 'Rifleman', role: 'Ranged rifleman', color: [0.35, 0.8, 1.0], css: '#5cd0ff', hp: 110, speed: 6.3, dr: 0,
    blurb: 'Paint Suppression with bursts, load cells, and fire Piercing Line through the pack to burst it.',
    skills: SKILL_KITS.rifleman,
  },
  blade: {
    name: 'Blade', role: 'Melee blade', color: [1.0, 0.35, 0.5], css: '#ff5c84', hp: 135, speed: 6.9, dr: 0.2,
    blurb: 'Cut to build momentum, open guards for plate fragments, and spend momentum on Latchcut landings inside Shearwake.',
    skills: SKILL_KITS.blade,
  },
  summoner: {
    name: 'Summoner', role: 'Summoner', color: [1.0, 0.8, 0.3], css: '#ffcf4a', hp: 100, speed: 6.1, dr: 0,
    blurb: 'Walk to recover Reserve Power. Post guns to build Radio, then call bombing passes to fund the next gun.',
    skills: SKILL_KITS.summoner,
  },
  toxic: {
    name: 'Toxic Handler', role: 'Damage over time', color: [0.55, 1.0, 0.35], css: '#8dff5a', hp: 105, speed: 6.2, dr: 0,
    blurb: 'Spit Venom on a host, rupture it with Wither Cloud, or move it through the pack with Plague Burst.',
    skills: SKILL_KITS.toxic,
  },
  seamwright: {
    name: 'Seamwright', role: 'Close trap setter', color: [0.37, 0.91, 0.78], css: '#60e8c7', hp: 122, speed: 6.2, dr: 0,
    blurb: 'Thrust to shove hostiles back and build combo for trap charges. Tack delayed traps that link with live lines, then spend their wreckage on a double that fights and draws fire.', skills: SKILL_KITS.seamwright,
  },
  surveyor: {
    name: 'Offset Reader', role: 'Field marking specialist', color: [0.79, 0.66, 1], css: '#c9a8ff', hp: 104, speed: 6.6, dr: 0,
    blurb: 'Mark a hostile with seeking darts, then break the mark to stun and slow the crowd around it. Kills inside a break earn death marks; spend them to stake the pack down.', skills: SKILL_KITS.surveyor,
  },
};
export const CLASS_IDS = Object.keys(CLASSES);

// ---- Gear (docs 19, 23, 63) ----
// Six worn slots. The rig's lines live on the head; the backpack is a field pack, not worn.
export const SLOTS = ['weapon', 'head', 'body', 'hands', 'waist', 'shoes'];
export const SLOT_LABEL = { weapon: 'Weapon', head: 'Head', body: 'Body', hands: 'Hands', waist: 'Waist', shoes: 'Shoes' };
export const SLOT_WEIGHTS = [30, 16, 22, 12, 10, 10];
// Base stat granted by each slot per Item Power (doc 64, package 4, start). crit is in
// percentage points, regen in health a second, the rest in percent.
export const SLOT_BASE = {
  weapon: { k: 'dmg', per: 1.0, label: 'Damage', unit: '%' },
  head: { k: 'skill', per: 0.9, label: 'Skill damage', unit: '%' },
  body: { k: 'hp', per: 1.2, label: 'Max health', unit: '%' },
  hands: { k: 'crit', per: 0.12, label: 'Critical chance', unit: '%' },
  waist: { k: 'regen', per: 0.02, label: 'Health regen', unit: '/s' },
  shoes: { k: 'move', per: 0.12, label: 'Move speed', unit: '%' },
};
// Affix pool: value range at item level 10; scales with sqrt(ilvl / 10).
export const GEAR_AFFIXES = {
  dmg: { label: 'Damage', lo: 4, hi: 9, unit: '%' },
  aspd: { label: 'Attack speed', lo: 3, hi: 8, unit: '%' },
  crit: { label: 'Critical chance', lo: 3, hi: 7, unit: '%' },
  hp: { label: 'Max health', lo: 5, hi: 11, unit: '%' },
  dr: { label: 'Damage reduction', lo: 2, hi: 6, unit: '%' },
  cdr: { label: 'Cooldown reduction', lo: 3, hi: 7, unit: '%' },
  move: { label: 'Move speed', lo: 2, hi: 6, unit: '%' },
  regen: { label: 'Health regen', lo: 0.4, hi: 1.0, unit: '/s' },
  dot: { label: 'Damage over time', lo: 6, hi: 12, unit: '%' },
  summon: { label: 'Summon damage', lo: 6, hi: 12, unit: '%' },
  credits: { label: 'Credits', lo: 5, hi: 12, unit: '%' },
  // Retired with Charge: never rolled again; old pieces still show it and it does nothing.
  charge: { label: 'Max Charge (no effect)', lo: 5, hi: 12, unit: '', retired: true },
  // Cells, momentum, Reserve Power or Venom duration, by class (doc 64, Package 2).
  cgain: { label: 'Class resource gain', lo: 6, hi: 14, unit: '%' },
  spend: { label: 'M2 damage', lo: 5, hi: 11, unit: '%' },
};
export const GEAR_AFFIX_IDS = Object.keys(GEAR_AFFIXES).filter((k) => !GEAR_AFFIXES[k].retired);
export const AFFIX_COUNT = [0, 1, 2, 3, 3];
// Aspects: one fixed rule on Rare or better gear, by slot, restated against the class
// resources (doc 64, Package 2). Old pieces keep their Aspect and get the new rule.
export const ASPECTS = {
  twinned: { slot: 'weapon', name: 'Twinned', desc: 'At full M2 resource, repeat the cast at 40% power. Latchcut echoes its slashes; a sentry echoes its first shot without adding a gun.' },
  siphoning: { slot: 'weapon', name: 'Siphoning', desc: 'Kills pay a small class resource tick',
    effects: [{ type: 'trigger', event: 'kill', action: 'resource', value: 1 }] },
  rending: { slot: 'weapon', name: 'Rending', desc: 'Each Consume deals 25 damage to enemies within 2.5 m' },
  bulwark: { slot: 'body', name: 'Bulwark', desc: 'Each M2 gives a barrier of 6% max health' },
  second_wind: { slot: 'body', name: 'Second Wind', desc: 'A clean dodge heals 4% max health',
    effects: [{ type: 'trigger', event: 'cleanDodge', action: 'healFraction', value: 0.04 }] },
  // -15% R cooldown, entered as a rate: base / (1 + 0.15 / 0.85) = 0.85 x base on its own.
  overclocked: { slot: 'head', name: 'Overclocked', desc: '-15% R cooldown',
    effects: [{ type: 'stat', key: 'rRate', add: 0.15 / 0.85 }] },
  primed: { slot: 'head', name: 'Primed', desc: 'Start with your M2 resource full. For a Summoner this fills Reserve Power only.',
    effects: [{ type: 'trigger', event: 'start', action: 'fill' }] },
  // Sensor headgear (doc 63): a longer trace from a scan already made, paid for with a slower next one.
  tracer: { slot: 'head', name: 'Tracer', desc: 'A scan outlines contacts for 4 s longer; the next scan takes 2 s longer to ready' },
  // Hands change a deliberate weapon hit: never a tick, a sentry shot or a copied cast.
  braced: { slot: 'hands', name: 'Braced Grip', desc: 'After standing still for 0.6 s, aimed weapon hits deal +25%' },
  longshot: { slot: 'hands', name: 'Long Sight', desc: 'Aimed weapon hits from 18 m or more deal +20%' },
  // Waist rarity adds pockets; waist Aspects change the application, not capacity.
  quickdraw: { slot: 'waist', name: 'Quick Webbing', desc: 'Medkits take 40% less time to apply' },
  steadfast: { slot: 'waist', name: 'Field Dressing', desc: 'While a medkit is being applied you take 30% less damage' },
  // Shoe Aspects apply only while worn.
  sillweave: { slot: 'shoes', name: 'Sillweave Soles', desc: 'Landing damage reduced by 30%' },
  loadbearer: { slot: 'shoes', name: 'Load Bearers', desc: '+4 kg carried before the load slows you' },
  longstep: { slot: 'shoes', name: 'Long Step', desc: 'Your S move carries 1.5 m further',
    effects: [{ type: 'param', slot: 's', key: 'distance', add: 1.5 }] },
};
// A Latent Power is fixed on one signature piece, revealed by Process and never moved (docs 23, 63).
// It sits beside the slot Aspect, with its drawback stated.
export const LATENTS = {
  hollow_heart: { name: 'Hollow Heart', item: 'Hollow Heart', slot: 'weapon', chance: 0.25, damage: 60, radius: 3, noise: 30,
    desc: 'A deliberate weapon kill has a 25% chance to burst the body for 60 damage within 3 m',
    cost: 'The burst is loud: everything within 30 m hears it' },
};
// The Matron's signature (doc 23): certain on the first kill banked by extraction, then by
// chance, rising with each banked kill that did not drop it.
export const SIGNATURE = { chance: 0.15, pity: 0.1 };
// A sealed Insurance Drone turns up now and then; it insures a later trip, never this one (doc 62).
export const DRONE_FIND = 0.012, DRONE_CASE = { w: 2, h: 2, kg: 5 };
export const ASPECT_IDS = Object.keys(ASPECTS).filter((id) => !ASPECTS[id].retired);
export const GEAR_NAMES = {
  weapon: ['Carbine', 'Edge', 'Launcher', 'Injector', 'Sidearm'],
  body: ['Carapace', 'Plate Vest', 'Weave Coat', 'Shell'],
  head: ['Sense Visor', 'Relay Hood', 'Coil Helm', 'Signal Mask'],
  hands: ['Grip Gloves', 'Braced Gauntlets', 'Trigger Wraps'],
  waist: ['Med Webbing', 'Utility Belt', 'Harness'],
  shoes: ['Field Boots', 'Runners', 'Tread Boots'],
};
// Field packs (docs 61, 64): one is active, carried rather than worn, with no rating or
// affixes. The issue pack is always available, so losing a found pack never blocks a search.
// Cargo space: 64/144/256 backpack cells and four separate one-piece quick slots.
export const QUICK_CARGO = 4;
// The bag bar (doc 61; John t298u item 8): dedicated slots a pack item is fitted into, apart from the
// six worn slots. The raid carries one grid, so the bar has one bag slot today; an empty slot
// deploys the Issue pack. The array shape lets a later packer span more than one bag.
export const BAG_SLOTS = 1;
export const PACKS = {
  issue: { name: 'Issue Field Pack', w: 8, h: 8, kg: 1, value: 0, tier: 1 },
  patrol: { name: 'Patrol Pack', w: 12, h: 12, kg: 1.4, value: 80, tier: 2, cash: 160 },
  ranger: { name: 'Long-Range Pack', w: 16, h: 16, kg: 1.8, value: 160, tier: 3 },
};
export const packAllowed = (type, tier) => tier >= PACKS[type]?.tier;
export const packCells = (pack) => pack.w * pack.h;
export const tierNumeral = (tier) => ['I', 'II', 'III'][tier - 1];
export const GEAR_PREFIX = ['Standard', 'Tuned', 'Resonant', 'Anomalous', 'Lantern-Touched'];
export const SIGNAL_CLASS = ['Dull', 'Faint', 'Strong', 'Intense', 'Anomalous'];

// Rarity tables per drop source: [Common, Enhanced, Rare, Prototype, Legendary]
export const DROP_TABLES = {
  container: [70, 25, 5, 0, 0],
  mimic: [80, 18, 2, 0, 0],
  elite: [0, 50, 38, 11, 1],
  boss: [0, 25, 50, 25, 0],
};

// Every sealed find packs the same, so its footprint says nothing about the slot (doc 63).
export const SEALED = { w: 2, h: 2, kg: 3 };
export const SEALED_BID = 0.6;     // share of a grade's expected identified value (doc 64, start)
export const PRIME_CHANCE = 0.04, BOSS_PRIME_CHANCE = 0.08;

// Wear (doc 63; doc 64 package 4, start values): condition 0 to 100 on worn pieces that are not
// issue gear. A deployment costs 3, dying 6 more, and the body piece 1 per 100 damage taken up to
// 8. At 25 or less the piece's base stat is x0.75, at 0 x0.5. Stashed pieces never wear.
export const WEAR = { deploy: 3, death: 6, bodyPer: 100, bodyMax: 8, low: 25, lowMul: 0.75, brokenMul: 0.5 };

export const enhanceCost = (level) => Math.round(60 * Math.pow(1.6, level)); // cost to go from level to level+1
export const REROLL_CASH = 40;
export const REROLL_SAMPLES = 1;
export const PROCESS_SAMPLES = 1;

export function gearRating(item) {
  return item.ilvl * RARITY[item.rarity].q * (1 + 0.08 * (item.enh || 0));
}

// Sellable loot found in containers, with its footprint in pack cells and weight in kg
// (doc 64, package 4; weights are a start).
export const SELLABLES = [
  { name: 'Sealed Data Case', value: 100, w: 1, h: 2, kg: 1.5 },
  { name: 'Medical Crate', value: 60, w: 2, h: 2, kg: 4 },
  { name: 'Optics Bundle', value: 75, w: 1, h: 2, kg: 1.2 },
  { name: 'Power Cell', value: 45, w: 1, h: 1, kg: 1 },
  { name: 'Corporate Ledger', value: 130, w: 1, h: 2, kg: 1 },
  { name: 'Ration Pack', value: 25, w: 1, h: 1, kg: 0.5 },
  { name: 'Sensor Array', value: 160, w: 1, h: 3, kg: 2.5 },
  { name: 'Black-Market Chips', value: 210, w: 1, h: 1, kg: 0.2 },
];
export const OTHER_CARGO = { 'Intel Shard': { w: 1, h: 1, kg: 0.2 }, 'Dispatch Radio': { w: 1, h: 2, kg: 1.2 }, 'Power Cell': { w: 1, h: 2, kg: 3 }, 'Sensor Probe': { w: 1, h: 1, kg: 1.5 } };
export const MEDKIT = { w: 1, h: 1, kg: 0.4 };
export const FOLDED_PACK = { w: 2, h: 2 };   // a spare pack rides folded, adding weight and no cells
export const POCKETS = 4;                    // beltless quick pockets: key 1 uses the first filled pocket
export const CARRY_FREE_KG = 10, CARRY_SLOW_PER_KG = 0.025, CARRY_MIN_SPEED = 0.75;
export const PACK_CHANCE = 0.035;            // a found pack in a searched container (start)

// Endings (docs 60, 62; doc 64 package 4, start values). Unspent raid Credits convert to Cash
// on extraction only; the street broker pays raid Credits, never banked Cash.
export const CREDIT_CASH = 0.5;
export const BROKER_SHARE = 0.8;
// Insurance drones: bought at the Quartermaster, one assigned per deployment. After a death the
// player packs whole pieces into the bay; it also returns Credits up to its allowance. It is spent
// on any ending but an extraction, even if it lifts nothing.
// A drone is a stash item: bought or opened from a case into the stash, fitted into the drone bay
// at the Armory. value is what the Quartermaster pays for one (tuning guess: 40% of the price,
// the same share a sealed case already sells for).
export const DRONES = {
  courier: { name: 'Courier Drone', w: 2, h: 2, credits: 150, cash: 120, value: 48 },
  hauler: { name: 'Hauler Drone', w: 2, h: 3, credits: 400, cash: 300, value: 120 },
};

// Neon palette shared by signage and lights (doc 11: magenta, amber, cyan against teal).
export const NEON = [
  [1.0, 0.15, 0.6], [0.1, 0.9, 1.0], [1.0, 0.65, 0.1], [0.55, 0.3, 1.0],
  [0.2, 1.0, 0.55], [1.0, 0.25, 0.2], [0.3, 0.5, 1.0], [1.0, 0.9, 0.5],
];

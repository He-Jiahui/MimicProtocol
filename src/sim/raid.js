import { launchBurst, advanceBurst, integratePlanar, sweepPlanar } from './planar-motion.js';
import { delivery, bindDelivery, withDelivery, skillOrigin } from './skill-origin.js';
import { initPairs, givePiece, removePiece, openDraft, optionsLeft, cacheTerms } from './accessory-draft.js';
import * as accessories from './accessory-combat.js';
import { advanceContact, contactMotion } from './contact-motion.js';
import { itemColour } from './items.js';
import { startApproach, updateApproach, finishApproach } from './first-deployment.js';
import { planMainline, beginMainline, updateMainline, updateFieldNotes, MAINLINE } from './mainline.js';
import { initCabins, cabinOffer, setCabinPose, updateCabinPose } from './parked-cabin.js';
// Raid simulation: fixed-step, renderer-free, seeded (doc 13, section 4).
// HUD, audio and VFX read state and drain `events`; they never write here.

import { Rng } from '../core/rng.js';
import { clamp, angleDiff, dist } from '../core/math.js';
import {
  ZONES, TIERS, BANDS, ENEMIES, ELITE_KINDS, SCAN_ELITE_CHANCE, AUTO_CAP, HOSTILE_CAP, AFFIXES, AFFIX_IDS, CLASSES, RARITY, MIMIC_SHARE,
  CLOCK_START, CLOCK_HOURS, RAID_SECONDS, SCAN_RANGE, SCAN_TIME, SCAN_COOLDOWN, PASSIVE_RANGE, EXTRACT_TIME, SUMMON_CAP,
  ENEMY_HP, ENEMY_DMG, ELITE_HP, ELITE_DMG, PACK_CHANCE, BROKER_SHARE, CREDIT_CASH, CARRY_FREE_KG, CHEST, LOW_TOP,
  LATENTS, DRONE_FIND, enemyMass, packAllowed, packCells,
} from './data.js';
import { gearStats, rollGear, floorGrade, rollSellable, worth, cargoWorth, publicView, issuePack, packItem, droneCase } from './loot.js';
import { footprint, weight, occupancy, mark, fitsAt, findSpot, denseLayout, planFit, loadKg, speedMul } from './pack.js';
import { tickBlade, tickFray } from './blade.js';
import { tickDouble, updateTrapFields } from './field-skills.js';
import { moveMagneticPickup, PICKUP_REACH } from './pickup-motion.js';
import { fieldIncome, tickFlight, gainReserve, sentryFacing, activeWing } from './switchyard.js';
import { clearRoute, lobHeight } from './skill-movement.js';
import { meetMonster } from './bestiary.js';
import { floorDamage } from './enemy-rules.js';
import { prologueEnemy, prologueHordeKill, steerProloguePack } from './prologue-combat.js';
import { PROLOGUE_MODE, PROLOGUE_ISSUED_MEDS, PROLOGUE_START_HEALTH } from './prologue-mode.js';
import { lockInput } from './locks.js';
import { MEDS, ISSUED_MEDS, rollMedQuality, medHealing, medSpec, medSeconds, nextMedkit, pocketCapacity, syncPockets } from './meds.js';
import { strikeScore, blastScore, soundAtRelease } from './presentation-cues.js';
import { castSkill, tickBarrage, witherCloudArea } from './skills.js';
import { offsetDeath } from './field-skills.js';
import { SUMMON_SHOTS, CLASS_RESOURCE, DODGE_REFUND, VENOM_DPS } from './skill-data.js';
import { compileSkills } from './skill-build.js';
import { raidXp, NO_TRAINING } from './progress.js';
import { brokenBrood, scanWebs } from './brood.js';
import { initNest, nestInteract, takeFitting, startSweep, updateSpindles, gateOffer, gatePoint, openNest, NEST_BRIEF } from './nest.js';
import { recordTrace, lateStreet } from './pressure.js';
import { startBoss, updateBoss, bossDamaged, bossKilled, sacBurst, arenaClamp } from './boss.js';
import { updateHorde, hordeStrike, titanTick } from './horde.js';
import { bodyEntry, clampElevation } from './gun.js';
import { gunRaycast } from './gun-cover.js';
import { crossesShelter, shelterPursuit, shelterField } from './shelter.js';
import { flightPass, rosterStrike } from './roster.js';
import { hunterBrain, assignRole, flierTick, FLY, CHARGE_LEN, CHARGE_TIME } from './behave.js';
import { LURK, SMALL, alertLurker, breakAway, fleeDisguised, frighten, helpRun, followCaller, lurkerTick, escapeLurker, streetHabit, lingerTick, soldierTick, makeSoldier, rollHabit, scanHint } from './lurkers.js';
import { guideControls } from './vehicle-guide.js';
import { hullDistance, initCars, updateTraffic, shotCar, damageCar, drive, carInteract, useCar, DRIVER_FIELD } from './cars.js';
import { initDoors, updateDoors, doorInteract, completeDoor, locateKeysOnScan, takeKey, breakWindow, shotWindow, PASSABLE } from './doors.js';
import { CONTAINER_KINDS, containerPrompt, kindContents, searchNoise } from './containers.js';
import { initComms, updateComms, commInteract, completeCommStep } from './comms.js';
import { extractLabel, updateOrderRoutes, updateRoute } from './route.js';
import { OPS, initOrders, updateOrders, ordersOnScan, ordersOnKill, ordersOnOpen, orderInteract, completeOrderInteract, ordersResult } from './contracts.js';
import { initEvents, updateEvents, eventInteract, completeEventInteract, hasCurse } from './events.js';
import { initClerk, updateClerk, clerkInteract, openStall, closeStall } from './clerk.js';
import { JOB_REACH, initJobs, updateJobs, patientTick, jobInteract, completeJobInteract, exitInfo, flareInteract, fireFlare, radioIn, floatIn, revealJobs } from './jobs.js';
import { DISTRICTS, CROSSING_SECONDS } from './districts.js';
import { FALL_KIT } from './height.js';
import { initStacks, updateStacks, rideLift, returnLiftAvailable, liftLabel, stackSpot, climbShare, clearStairGate, ELITE_CLIMB } from './stacks.js';
import { generateDistrict, STEP, FLOOR_UNIT, FALL_HURT, FALL_SERIOUS, FALL_SHARE } from './world.js';
import { controlHint, itemNameMessage, message } from '../i18n/index.js';
import { rollCollision, resolveTrunkStep } from './prologue-squad.js';
import { updateInteraction, dropWait, scriptOffer } from './interact.js';
import { speakerLine } from './speaker-line.js';

const monsterKind = id => ENEMIES[id] && !ENEMIES[id].structure ? id : null;
const hasDestination = (entry) => !!(entry.at || entry.pocket);
const FIELD = 160;                       // flow field window, cells (1 m)
export { ELITE_CLIMB };
export const DESCENT_REACH = 12;         // a clip-on descent line takes one drop of up to 12 m (doc 32)
// Melee hostiles that must reach the operator's level before they can strike.
const MELEE = new Set(['walker', 'mite', 'skitter', 'brute', 'titan', 'hollow', 'slabback', 'buffer']);
// The old 0.28/0.38 s pounces traveled their entire final 60 Hz tick.
// Preserve the measured 4.25/8.05 m releases at any simulation cadence.
const MITE_POUNCE_TIME = 17 / 60, SKITTER_POUNCE_TIME = 23 / 60;
const BRAWLERS = new Set(['walker', 'slabback', 'buffer']);
const SHOT_WARNINGS = new Set(['spitter', 'lobber', 'rimepump', 'coilwick', 'bellows', 'spindle']);
const SPAWN_COST = { walker: 6, spitter: 8, skitter: 7, brute: 20, hollow: 6 };
const ZONE_RATE = [0, 1.0, 1.3, 1.7, 2.2];
// Damage pipeline (doc 64, Package 1): gear may add at most +150% to a hit's pool; crits are x1.75.
export const GEAR_CAP = 1.5, CRIT_MUL = 1.75;
const FRAGMENT_COL = [1, 0.35, 0.5];
const ORDER_COL = [1, 0.7, 0.2];
const VENOM_DRAIN = 1.5; // health a second per stack of the Matron's venom on the operator (start)
// Legacy ground-only inputs settle onto the floor below a terrace. Device aim is a straight ray.
const HOLD_DIVE = 1.5, STEP_FIRE = 0.25, SNAP_LANE = 0.9;
const NO_INPUT = { mx: 0, mz: 0, aimX: 0, aimZ: 0, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false };

// The spendable resource, independent of the cooldown and of a valid aim or site.
export function skillResourcePresent(raid, slot) {
  const p = raid.player;
  if (slot === 'm2') switch (p.classId) {
    case 'blade': return p.momentum >= raid.skillBuild.slots.m2.params.cost;
    case 'seamwright': return p.charges > 0;
    case 'surveyor': return !!p.readerMarks?.some(e => !e.dead && e.st.offsetMark);
    case 'summoner': return p.reserve + 1e-9 >= raid.skillBuild.slots.m2.params.cost;
  }
  return slot !== 'r' || p.classId !== 'summoner' || p.radio + 1e-9 >= raid.skillBuild.slots.r.params.launch;
}

const skillButtons = { m1: 1, m2: 2, s: 4, r: 8 };
const buttonMask = input => (input.m1 ? 1 : 0) | (input.m2 ? 2 : 0) | (input.dodge ? 4 : 0) | (input.ult ? 8 : 0);

function m1CooldownRate(raid) {
  const p = raid.player;
  return (p.vNumbT > 0 ? .7 : 1) * (1 + accessories.buff(raid,'cadence_spring') / p.aspd);
}

const earlyWindow = .120;
// Amount the M1 counter can lose in the next 120 ms under the current timed modifiers.
// Numb is sampled before each decrement; the spring is sampled after the raid clock advances.
function m1EarlyBudget(raid, dt) {
  const p = raid.player, bonus = accessories.buff(raid,'cadence_spring') / p.aspd;
  if (!p.vNumbT && !bonus) return earlyWindow;
  if (!(dt > 0)) return earlyWindow * m1CooldownRate(raid);
  const slowed = Math.min(earlyWindow, Math.ceil((p.vNumbT || 0) / dt) * dt);
  let budget = earlyWindow - .3 * slowed;
  if (bonus) {
    let until = 0;
    for (const row of p.pairs) if (row.e?.id === 'cadence_spring') until = Math.max(until, row.fx?.until || 0);
    const fast = clamp((Math.ceil((until - raid.time) / dt) - 1) * dt, 0, earlyWindow);
    budget += bonus * (fast - .3 * Math.min(slowed, fast));
  }
  return budget;
}

function launchBlocked(raid, after = 0) {
  if (raid.player.classId === 'surveyor') return raid.areas.some(a => a.kind === 'stake' && a.life - a.t > after);
  const at = raid.time + after;
  return raid.player.classId === 'summoner' && (activeWing(raid, at) || at + 1e-9 < raid.player.ultFloorUntil);
}

// A constant-speed turn integrates lateral acceleration a = speed * turnRate.
// Rotate only as far as the target bearing and remaining flight time allow.
function steerRound(pr, target, turnRate, travel) {
  const speed = Math.hypot(pr.vx, pr.vz), dx = target.x - pr.x, dz = target.z - pr.z;
  if (dx || dz) {
    const heading = Math.atan2(pr.vz, pr.vx), limit = turnRate * travel;
    const next = heading + clamp(angleDiff(heading, Math.atan2(dz, dx)), -limit, limit);
    pr.vx = Math.cos(next) * speed; pr.vz = Math.sin(next) * speed;
  }
  return speed * turnRate;
}

// An impact can kill a boss and filter its hazards out of the active queue.
// Finish the triggering shot/area in the surviving queue exactly once.
function removeFinished(current, original, index) {
  const at = current === original ? index : current.indexOf(original[index]);
  if (at < 0) return false;
  current.splice(at, 1);
  return true;
}

export class Raid {
  constructor({ world, seed = 1, classId = 'rifleman', tier = 1, gear = null, tree = {}, training = null, mode = 'raid', clockScale = 1, firstBossKill = true, signature = null, script = null, pack = null, paidMeds = [], drone = null, warning = 1, sectors = null, orders = null, lair = true, clerk = null, deployId = null, lender = null, firstDeployment = false, mainline = null, mainlineStage = 0, met = null,
    issuedMeds = mode === PROLOGUE_MODE ? PROLOGUE_ISSUED_MEDS : ISSUED_MEDS, startHealth = mode === PROLOGUE_MODE ? PROLOGUE_START_HEALTH : 1 }) {
    this.world = world.overlay();   // own grid: doors open in this raid only
    // Warning length (doc 64, Package 3): Normal 1.0, Longer 1.35, Longest 1.8.
    this.warnScale = warning;
    this.mode = mode;
    this.tier = tier;
    this.T = TIERS[tier];
    this.seed = seed;
    const root = new Rng(seed).fork('raid');
    this.rSpawn = root.fork('spawn'); this.rLoot = root.fork('loot'); this.rAi = root.fork('ai'); this.rCombat = root.fork('combat');
    this.rSpark = root.fork('seamwright spray');
    this.rEvent = root.fork('events'); this.rMeds = root.fork('medkits');
    // The Margin Clerk's own stream (clerk.js): forks never advance the streams above.
    this.rClerk = root.fork('clerk');
    // Street habits and soldier rolls (lurkers.js) draw on their own stream for the same reason.
    this.rStreet = root.fork('street');
    // The deployment this raid belongs to, and the hub account a Clerk's loan is written to
    // ({ cash(), owed(), drawn(id), commit(record) }); both null outside a hub deployment.
    this.deployId = deployId; this.lender = lender;
    this.recentLosses = [];  // Last three actual HP losses, independent of the optional meter.
    this.hits = 0;            // damage taken so far, counted: a hit closes the Clerk's counter
    // Sector Intel as committed at the hub (doc 21): fixed for this raid. No profile, no Intel.
    this.sectors = sectors || {};
    this.lair = lair;          // Command power speeds the rite; neither route needs a prior raid.
    this.time = 0;            // simulated seconds
    this.raidTime = 0;        // seconds of raid clock (scaled)
    this.clockScale = clockScale;
    this.clock = CLOCK_START; this.nl = 0; this.band = 0;
    this.events = [];
    this.enemies = []; this.projectiles = []; this.areas = []; this.summons = []; this.pickups = []; this.timers = [];
    this.fragments = []; // Blade's plate fragments: combat remnants on the floor, never loot
    this.nextId = 1;
    this.gear = gear || gearStats(null);
    this.firstBossKill = firstBossKill;
    this.script = script;

    this.districtStep = 0;
    this.extractUnlocked = false;
    this.priorJobs = [];
    this.initDistrict(root.fork('variation'));
    initComms(this, root.fork('burst comms'));
    // initPack runs later in this constructor; contracts that issue cargo wait for it.
    this.pendingOrders = orders;

    // The class tree is a snapshot of the validated allocation taken at deployment: nothing in a raid
    // can spend or return a point (doc 64, Package 7).
    this.tree = Object.freeze({ ...tree });
    // Training's direct stats, converted once at deployment; recalc adds each to its pool once.
    this.training = Object.freeze({ ...NO_TRAINING, ...(training || {}) });
    this.triggerReady = new Map();
    this.player = {
      classId, x: world.insertion.x, z: world.insertion.z, face: -Math.PI / 2, r: 0.45,
      // barrier regrows to barrierMax (Hardlight); shield is granted barrier (fragment, Bulwark) on its own timer.
      hp: 1, maxHp: 1, barrier: 0, barrierMax: 0, barrierT: 0, shield: 0, shieldT: 0,
      vDrain: 0, vDrainT: 0, vSlowT: 0, vSusT: 0, // the Matron's venom: three statuses, never multiplied together
      cd: { m1: 0, m2: 0, s: 0, r: 0, scan: 0, med: 0 }, cdMax: { scan: SCAN_COOLDOWN },
      iframes: 0, hurtT: 0, dodgeT: 0, swingT: 0, slowT: 0, animT: 0, moving: false, dead: false, hidden: false, invuln: false,
      dash: null, channel: null, combo: 0, comboT: 0,
      level: 1, xp: 0, credits: 0, medkits: 0, medT: 0, medRate: 0,
      // Class resources (doc 64, Package 2): Rifleman cells, Blade momentum, Summoner hardware and radio.
      cells: 0, cellProg: 0, cellShots: 0, momentum: 0, momT: 0,
      ...(classId === 'summoner' ? { reserve: CLASS_RESOURCE.summoner.reserveStart, radio: 0 } : {}),
      ...(CLASS_RESOURCE[classId].meter ? { [CLASS_RESOURCE[classId].meter]: CLASS_RESOURCE[classId].start } : {}),
      ...(classId === 'seamwright' ? { comboPoints: 0, wreckage: 0 } : {}),
      reels: 0, braceUntil: 0, air: null, inv: [],
    };
    this.castSerial = 0; initPairs(this.player);
    this.initPack(pack, paidMeds, issuedMeds);
    // A mainline deployment (mainline.js) holds contracts, like the first deployment, until its handoff.
    // The teaching stage (mainline-track.js teachStage) and the kinds Relay has already noted.
    this.opening = !!firstDeployment;
    this.met = Array.isArray(met) ? new Set(met) : null; this.noteAt = 0;
    this.mainline = !firstDeployment && mainline ? planMainline(this, mainline, mainlineStage) : null;
    initOrders(this, firstDeployment || this.mainline ? null : this.pendingOrders);
    this.nest = initNest(this);
    updateOrderRoutes(this);
    initClerk(this, clerk);
    this.drone = drone;       // insurance drone type assigned at the hub, or null (doc 62)
    this.taken = 0;           // health lost to hits: it wears the body piece (doc 63)
    this.kills = 0; this.elites = 0; this.civKills = 0; this.searched = 0; this.intel = 0;
    this.zmax = 0; this.samples = 0; this.cores = 0; this.bossKilled = false; this.bossCash = 0;
    this.zone = world.zoneAt(this.player.x, this.player.z);
    this.cachePrice = 25;
    this.contracts = mode === 'raid' ? [
      { id: 'elites', stars: 3, label: 'Kill 2 elites', need: 2, have: 0 },
      { id: 'intel', label: 'Hack 1 Intel Terminal', need: 1, have: 0 },
      { id: 'search', label: 'Search 8 containers', need: 8, have: 0 },
    ] : [];
    // Horde director state.
    this.collectedCases=new Set();this.traces = new Set(); this.pressT = 0; this.spawnAcc = 0; this.surgeT = 60; this.eliteT = 150; this.titanT = 300; this.aliveHostile = 0; this.aliveAmbient = 0;
    this.waveT = 8; this.waveN = 0; this.holding = false; this.pouncers = 0; this.enemyShots = 0; this.chargingMotes = 0;
    this.attackers = 0; this.divers = 0; this.rewards = []; this.acc = accessories.combatState(); this.autoPick = false; this.threat = { heat: 0, alive: 0, target: 0, surgeIn: 60, zone: 0 };
    this.budget = 12; this.dirT = 0; this.fieldT = 0; this.dotT = 0; this.links = 0; this.passive = 0;
    this.field = new Uint16Array(FIELD * FIELD);
    this.fieldQ = new Int32Array(FIELD * FIELD);
    this.fieldX0 = 0; this.fieldZ0 = 0;
    this.scanFx = null; this.boss = null; this.bossArena = null; this.choice = null; this.prompt = null; this.markers = null;
    this.interactKey = null; this.interactRef = null; this.interactOffer = null; this.interactT = 0; this.interactNeed = 0;
    this.confirmKey = null; this.confirmT = 0; this.interactDown = this.interactHold = false; this.focusOffer = null;
    this.groups = {};
    this.over = false; this.result = null;
    this.noLethal = mode === 'tutorial' || mode === 'hub' || mode === PROLOGUE_MODE;
    this.signature = signature; this.signatureDropped = false; this.payoffs = {};
    this.powerMul = 1; this.copying = false; this.cleanT = 0; this.m2Down = false;
    this.setGear(this.gear);
    // The prologue opens on barely any health (sim/prologue-mode.js); every other mode starts full.
    this.player.hp = startHealth < 1 ? Math.max(1, Math.floor(this.player.maxHp * startHealth)) : this.player.maxHp;
    for (const slot of ['m2', 's', 'r']) this.player.cdMax[slot] = this.skillBuild.slots[slot].params.cd;
    this.fireSkillEvent('start');
    if (mode === 'raid' || mode === 'chapter') {
      const stock = root.fork('hotel loose finds');
      for (const b of world.buildings || []) for (const pos of b.loose || []) {
        if (world.zoneAt(pos.x, pos.z) === 0) continue;
        const floorKey = `${pos.x},${pos.z}`;
        const item = this.fieldGear(pos, { rng: stock });
        if (!script?.ctx?.facts.floor?.includes(floorKey)) this.dropPickup('gear', pos.x, pos.z, { item, floorKey });
      }
    }
    this.computeField();
    if (mode === 'raid') {
      this.relay(controlHint('Relay: You are on the ground at the Shelter. Press C to scan. A pulse traces disguises. Finish one with aimed hits to expose it.', 'Relay: You are on the ground at the Shelter. Tap Scan. A pulse traces disguises. Finish one with aimed hits to expose it.'), 'lesson');
      if (firstDeployment) startApproach(this);
      else { if (this.mainline) beginMainline(this); this.relay(NEST_BRIEF); }
      this.banner(message(DISTRICTS[world.preset]?.name || 'MERIDIAN SOUTH SECTOR'), world.pocket ? message('{pocket} / {ref} / sheltered insertion', { pocket: message(world.pocket.name), ref: world.refAt(this.player.x, this.player.z) }) : 'Dusk, 18:30. Curfew at 02:00.', ZONES[0].css);
      if (!firstDeployment) this.clearanceBrief();
    }
    if (script) script.start(this);
  }

  initDistrict(rVar) {
    // Per-district variation: container Hosts, locks and field activities.
    const world = this.world, mode = this.mode;
    this.cont = world.containers.map((c) => ({
      opened: false, progress: 0, hostKnown: false,
      // An Instrumented sector's containers are colonised less often (doc 21, L2).
      host: mode === 'raid' && rVar.chance(0.1 * ZONES[c.zone].host * (this.sectorLevel(c.x, c.z) >= 2 ? OPS.HOST_L2 : 1)),
      locked: c.staffLock || mode === 'raid' && rVar.chance(CONTAINER_KINDS[c.kind]?.lock ?? 0.15),
    }));
    this.poi = world.pois.map((p) => ({ used: false, progress: 0, active: false, open: true, known: p.type !== 'extract' || p.idx === 0 || this.sectorLevel(p.x, p.z) >= 2 }));
    // A Surveyed sector's fixed activities are on the map before the operator has seen them.
    this.surveyed = new Set(world.pois.filter((p) => p.dispatched || this.sectorLevel(p.x, p.z) >= 1).map((p) => p.id));
    this.pins = [];   // the operator's own map pins (landmarks.js): this district only
    initStacks(this);
    initDoors(this);
    initCabins(this);
    initJobs(this);
    initEvents(this);
    initCars(this); // reserve job and event sites before selecting traffic lanes
  }

  // Shared by the field contracts and jobs; a future challenge can call this once
  // its own success condition has been met. Clearance never reveals a rumored exit.
  unlockExtraction() {
    if (this.mode !== 'raid' || this.extractUnlocked) return;
    this.extractUnlocked = true;
    this.jobs.cleared = true;
    this.toast('Extraction cleared. Check the boarding conditions.', '#8fffb0', 'complete');
  }

  updatePassage() {
    const g = this.world.passage, p = this.player;
    if (!g || this.gateCleared || this.gateGuard || dist(p.x, p.z, g.x, g.z) > 36) return;
    this.gateGuard = this.spawnEnemy('walker', g.x, g.z, { elite: ['armored'], state: 'hunt' });
    this.toast('Passage occupied: eliminate the guard.', '#ffd76a', 'warning');
  }

  crossPassage() {
    const w = this.world, g = w.passage, p = this.player;
    if (!g || !this.gateCleared || this.boss?.active || dist(p.x, p.z, g.x, g.z) > g.r || !this.sameLevel(p, g)) return;
    const next = generateDistrict(w.raidSeed, this.districtStep + 1, { itinerary: w.itinerary });
    const prevJobs = this.jobs, prevEvents = this.evts, prevOrders = this.ops;
    for (const j of prevJobs.list) if (['active', 'done', 'failed'].includes(j.state)) this.priorJobs.push({ name: j.name, stars: j.stars, failed: j.state !== 'done' });
    const ver = this.doorVer;
    accessories.leaveFootCombat(this);
    this.world = next.overlay(); this.districtStep++;
    // World-local entities and delayed attacks cannot follow the operator. Packed gear,
    // health, cooldowns, kills, clock, currencies and clearance stay on the same raid.
    this.seamTraps?.clear();
    for (const list of [this.enemies, this.summons, this.projectiles, this.pickups, this.fragments, this.areas, this.timers, this.events]) list.length = 0;
    this.groups = {}; this.route = this.gateGuard = this.scanFx = this.prompt = this.boss = this.bossArena = null;
    this.gateCleared = this.relayHold = this.holding = false;
    this.links = this.passive = 0;
    p.dash = p.chain = p.channel = null; p.breakChain = false; this.resetInteract();
    p.x = next.insertion.x; p.z = next.insertion.z; this.world.place(p);
    this.zone = next.zoneAt(p.x, p.z);
    this.initDistrict(this.rEvent.fork(`district ${next.seed}`));
    this.doorVer = ver + 1;
    // Clearance already earned (a terminal or a finished field job) still applies here.
    if (prevJobs.cleared) this.jobs.cleared = true;
    this.jobs.xp += prevJobs.xp;
    Object.assign(this.evts, { curses: prevEvents.curses, done: prevEvents.done, fallen: prevEvents.fallen, dropped: prevEvents.dropped });
    initOrders(this, this.pendingOrders, prevOrders);
    // The far bank has its own works: never join last district's fittings to this gate.
    const previousNest = this.nest;
    this.nest = initNest(this);
    if (this.nest && previousNest) {
      this.nest.fittings = previousNest.fittings;
      for (const s of this.nest.sites) if (this.nest.fittings.has(s.item)) s.taken = s.carriedIn = true;
      if (previousNest.opened) openNest(this, previousNest.opened);
    }
    updateOrderRoutes(this);
    this.pressT += CROSSING_SECONDS;
    this.threat = { ...this.threat, zone: this.zone, alive: 0, heat: this.pressT / 60 };
    this.dirT = this.fieldT = this.aliveHostile = this.aliveAmbient = 0;
    this.computeField();
    this.banner(message(DISTRICTS[next.preset].name), message('Outer checkpoint: +{s} s horde pressure', { s: CROSSING_SECONDS }), '#ff9230');
    this.relay('Relay: This is the last district. Use a marked extract to get home.');
    this.sfx('zone');
  }

  // While the first deployment or a mainline lesson runs, Command holds the district's other
  // traffic: field jobs, the lair's fittings, the passage guard, the Clerk and burst calls.
  get quiet() { return this.mode === 'chapter' || !!this.approach || !!this.mainline?.gating; }
  clearanceBrief() {
    const d = this.world.dispatch;
    if (d && !this.extractUnlocked) this.relay(message('Relay: For extraction clearance, hack the marked terminal in {ref} or finish a field contract.', { ref: this.world.refAt(d.x, d.z) }), 'clearance');
  }

  // ---- events ----
  emit(e) { this.events.push(e); }
  banner(title, sub = '', col = '#fff') { this.bannerAt = this.time; this.emit({ t: 'banner', title, sub, col }); }
  relay(text, key = null, valid = null) {
    if (this.radioMuted(key)) return;
    this.emit({ t: 'relay', text, key, valid });
  }
  // A line with a speaker and a kind (contract H3, src/sim/speaker-line.js): the same event, the same gate.
  say(text, opts) {
    const line = speakerLine(text, opts);
    if (!this.radioMuted(line.key)) this.emit(line);
  }
  // A mainline lesson keeps the radio to its own lines (and the opening scan lesson); what is
  // muted is dropped, not queued, so nothing bursts out at the handoff.
  radioMuted(key) {
    return (this.mode === 'chapter' && key !== 'chapter' && key !== 'chapterPost') || this.mode === 'range' || (this.approach && key !== 'terminal') || (this.mainline?.gating && key !== 'mainline' && key !== 'lesson');
  }
  toast(text, col = '#cfe', icon = '') { this.emit({ t: 'toast', text, col, icon }); }
  sfx(name, x, z) { const event={ t: 'sfx', name, x, z }; this.emit(event); return event; }
  runeEvent(type, context) {
    // A follow-up may resolve after movement or another cast. Preserve the
    // crossing point while the live body reference remains eligible to retarget.
    if (context.point === this.player) context={...context,point:{x:this.player.x,z:this.player.z,fy:this.bodyY(this.player)}};
    return accessories.event(this,type,context);
  }
  after(delay, fn) {
    const carrier = delivery(this);
    this.timers.push({ t: delay, ...carrier, fn:bindDelivery(this,carrier,fn) });
  }
  // A telegraph's length, resolved once when the enemy commits: wind-up, floor shape, off-screen
  // cue and hit all use it. Projectile flight, pools, recovery, dodge invulnerability and the
  // clock never go through here.
  warn(seconds) { return seconds * this.warnScale; }

  // ---- derived player stats ----
  setGear(gear) {
    this.gear = gear;
    this.asp = new Set(gear.aspects || []);
    this.latent = new Set(gear.latents || []);
    this.recalc(true);
  }
  recalc(refit = false) {
    const p = this.player, g = this.gear, cls = CLASSES[p.classId], T = this.training;
    const pct = id => (g[id] || 0) / 100;
    const lvl = Math.min(p.level, 10) - 1; // the flat bonus stops at level 10 (doc 18, Q-23)
    // Pool lines as fractions, summed per hit in playerHit. Gear is kept apart for its cap;
    // The five always-on field fittings are provided by equipped gear.
    p.lvlDmg = 0.02 * lvl;
    p.gearDmg = { all: g.dmg / 100 + pct('impact_reserve'), skill: g.skill / 100, m2: (g.spend || 0) / 100, dot: g.dot / 100, summon: g.summon / 100 };
    const oldMax = p.maxHp;
    // Conditioning's health is flat on the class base, before every percentage (doc 64, Package 7).
    p.maxHp = Math.round((cls.hp + T.hp) * (1 + g.hp / 100) * (1 + 0.03 * lvl) * (1 + pct('plate_reserve')) * (hasCurse(this, 'frail') ? 0.75 : 1));
    if (refit && oldMax > 1 && oldMax !== p.maxHp) {
      // Carry the unrounded fraction through consecutive refits. Any intervening wound or heal
      // invalidates the snapshot; repeatedly removing the same plate cannot round a wound away.
      const last=p.refitHp, fraction=last?.hp===p.hp && last.max===oldMax?last.fraction:p.hp/oldMax;
      p.hp=Math.max(p.hp>0?1:0,Math.round(fraction*p.maxHp));p.refitHp={hp:p.hp,max:p.maxHp,fraction};
    }
    else if (oldMax > 1 && p.maxHp > oldMax) p.hp += p.maxHp - oldMax;
    p.hp = Math.min(p.hp, p.maxHp);
    this.skillBuild = compileSkills(p.classId, { gear: g, tree: this.tree, direct: T }); // Handling's M1 rate joins the rate sum there
    p.aspd = this.skillBuild.attackSpeed;
    p.searchRate = 1 + T.searchRate; // search times divide by this
    p.hackRate = 1 + T.terminalRate;  // and terminal hacks by this
    p.summonDur = 1 + T.summonDur;
    p.credMul = 1 + g.credits / 100;
    p.crit = Math.min(1, 0.05 + g.crit / 100);
    p.dr = Math.min(0.75, cls.dr + g.dr / 100 + pct('ablative_film'));
    p.speed = cls.speed * (1 + g.move / 100 + pct('stride_oils'));
    p.regen = g.regen;
    p.barrierMax = 0;
    p.flipMul = 1;
    p.magnet = 4.5;
    // Class resource gain: more cell progress or momentum, Reserve Power, longer Venom.
    p.cgain = 1 + (g.cgain || 0) / 100;
    p.venomDur = p.cgain + T.venomDur; // Systems lengthens Venom in the same pool
    p.barrier = Math.min(p.barrier,p.barrierMax);
    // Conditioning's free carry; a pack already packed is weighed again against it.
    p.freeKg = CARRY_FREE_KG + T.freeKg + (this.asp && this.asp.has('loadbearer') ? 4 : 0);
    if (p.pockets) this.reweigh();
  }

  giveItem(id, silent = false, levels = 1, row) { return givePiece(this,id,silent,levels,row); }
  removeItem(id, deferStats = false) { return removePiece(this,id,deferStats); }
  allowsFieldDrafts() { return this.mode!=='range' && this.mode!=='chapter' && this.mode!==PROLOGUE_MODE; }
  draft(title,width=3,floor=0,q=this.quality(),terms={}) {
    if(this.over || (!this.allowsFieldDrafts() && (!terms.scripted || this.mode==='range')))return;
    const d={title,width,floor,q,...terms};this.rewards.push(()=>openDraft(this,d));this.nextReward();
  }
  nextReward() {while(!this.over && !this.choice && this.rewards.length)this.rewards.shift()();}
  dropCase(e,floor,q,key,titan=false){
    if (!this.allowsFieldDrafts()) return;
    return this.dropPickup('case',e.x,e.z,{floor,q,prize:key,titan});}
  // The sector a point lies in (doc 21; the district's five quarters) and its Intel level.
  sectorAt(x, z) { return this.world.styleAt(x, z); }
  sectorLevel(x, z) { return this.sectors[this.sectorAt(x, z)] || 0; }
  // Evaluate transient conditions against raid time; recompiling numbers must
  // not reset an internal cooldown or pay a start-of-raid benefit again.
  // `at` is the body the event happened to (a kill, a Consume), when there is one.
  fireSkillEvent(event, at = null) {
    const rules = this.skillBuild.triggers[event];
    if (!rules) return;
    const p = this.player;
    for (const rule of rules) {
      if (rule.icd) {
        if (this.time < (this.triggerReady.get(rule.id) ?? 0)) continue;
        this.triggerReady.set(rule.id, this.time + rule.icd);
      }
      switch (rule.action) {
        case 'fill': this.fillResource(); break;
        case 'resource': this.resourceTick(rule.value, at); break;
        case 'healFraction': this.heal(p.maxHp * rule.value, rule.source); break;
        default: throw new Error(`Unknown skill trigger action: ${rule.action}`);
      }
    }
  }

  // ---- class resources (doc 64, Package 2) ----
  // Rifleman: landed M1 rounds load cells, which never decay.
  cellRounds(n) {
    const p = this.player, R = CLASS_RESOURCE.rifleman;
    if (p.classId !== 'rifleman' || p.cells >= R.cells) return;
    const need = this.skillBuild.slots.m1.params.roundsPerCell;
    p.cellProg += n * p.cgain;
    while (p.cellProg >= need && p.cells < R.cells) { p.cellProg -= need; p.cells++; this.emit({ t: 'cell', n: p.cells }); this.sfx('pickup'); }
    if (p.cells >= R.cells) p.cellProg = 0;
  }
  // Blade: aimed contact builds momentum; it ebbs once 2 s pass without one.
  addMomentum(n) {
    const p = this.player;
    if (p.classId !== 'blade') return;
    p.momentum = Math.min(CLASS_RESOURCE.blade.max, p.momentum + n * p.cgain);
    p.momT = this.time;
  }
  // Toxic: Venom rides on its host; class resource gain makes it last longer.
  addVenom(e, n, params) {
    e.st.venom = Math.min(params.venomStacks, e.st.venom + n);
    e.st.venomT = this.venomTime(params);
    e.st.venomDelivery = delivery(this);
  }
  venomTime(params) { return params.venomTime * this.player.venomDur; }
  // Orders remain available if a kit still sets orderT; the Switchyard loop does not require them.
  radioReady() { return (this.player.radioT || 0) <= 0; }
  giveOrder(e, params) {
    const p = this.player;
    e.st.orderT = this.skillBuild.rules.orders === 'post' ? Infinity : params.orderTime;
    p.radioMax = params.radioTime / p.cgain; p.radioT = p.radioMax;
    this.emit({ t: 'ring', x: e.x, z: e.z, r: 1.8, col: ORDER_COL, life: 0.4, k: 3 });
    this.sfx('warn', e.x, e.z);
  }
  answersOrder(s, e) {
    if (!(e.st.orderT > 0)) return false;
    const rule = this.skillBuild.rules.orders;
    if (s.kind === 'sentry') return rule !== 'escort' || !this.droneCovers(e);
    if (rule === 'post') return false;
    return rule === 'escort' || !this.sentryCovers(e);
  }
  droneCovers(e) { return this.summons.some((s) => s.kind === 'drone' && this.summonCovers(s, e)); }

  // Full resource, for Twinned. Venom has no meter: full means a host carrying every stack under the cloud's aim.
  resourceFull(input) {
    const p = this.player;
    const R = CLASS_RESOURCE[p.classId];
    if (R.meter) return p[R.meter] >= R.max;
    switch (p.classId) {
      case 'rifleman': return p.cells >= CLASS_RESOURCE.rifleman.cells;
      case 'blade': return p.momentum >= CLASS_RESOURCE.blade.max;
      case 'summoner': return p.reserve >= R.reserveMax;
      default: {
        const m2 = this.skillBuild.slots.m2.params, dx = input.aimX - p.x, dz = input.aimZ - p.z, k = Math.max(1, Math.hypot(dx, dz) / m2.range);
        return !!this.nearestTarget(p.x + dx / k, p.z + dz / k, m2.radius, (e) => e.st.venom >= this.skillBuild.slots.m1.params.venomStacks);
      }
    }
  }
  // Primed. The Summoner fills Reserve Power only; the Handler carries nothing to fill.
  fillResource() {
    const p = this.player, R = CLASS_RESOURCE[p.classId];
    if (R.meter) { p[R.meter] = R.max; return; }
    if (p.classId === 'rifleman') { p.cells = CLASS_RESOURCE.rifleman.cells; p.cellProg = 0; }
    else if (p.classId === 'blade') this.addMomentum(CLASS_RESOURCE.blade.max);
    else if (p.classId === 'summoner') p.reserve = R.reserveMax;
  }
  // A small tick (Siphoning per kill, Return Circuit per Consume): cell progress, momentum,
  // Reserve Power, or one Venom stack on the hostile nearest the event.
  resourceTick(n, at) {
    const p = this.player, R = CLASS_RESOURCE[p.classId];
    if (R.meter) {
      const gain = n * p.cgain + (p.meterRemainder || 0), units = Math.floor(gain + 1e-9);
      p[R.meter] = Math.min(R.max, p[R.meter] + units);
      p.meterRemainder = p[R.meter] >= R.max ? 0 : Math.max(0, gain - units);
    }
    else if (p.classId === 'rifleman') this.cellRounds(R.tickRounds * n);
    else if (p.classId === 'blade') this.addMomentum(R.tick * n);
    else if (p.classId === 'summoner') gainReserve(p, n * p.cgain);
    else {
      const from = at || p, host = this.nearestTarget(from.x, from.z, R.tickRange, (e) => e !== at);
      if (host) this.addVenom(host, n, this.skillBuild.slots.m1.params);
    }
  }
  // The class half of a clean dodge; the S refund is paid in damagePlayer. Returns what was
  // actually received, zero at capacity included, for the "Clean dodge" readout.
  dodgePayout() {
    const p = this.player, R = CLASS_RESOURCE[p.classId];
    if (R.meter) {
      const before = p[R.meter]; this.resourceTick(1);
      return message('+{count} {resource}', { count: p[R.meter] - before, resource: message(R.label) });
    }
    if (p.classId === 'rifleman') {
      const before = p.cells * R.roundsPerCell + p.cellProg;
      this.cellRounds(R.dodgeRounds);
      return message('+{count} rounds', { count: Math.round(p.cells * R.roundsPerCell + p.cellProg - before) });
    }
    if (p.classId === 'blade') {
      const before = p.momentum;
      this.addMomentum(R.dodge);
      return message('+{count} momentum', { count: Math.round(p.momentum - before) });
    }
    if (p.classId === 'summoner') return 'Hop recovery refunded';
    const m1 = this.skillBuild.slots.m1.params;
    let n = 0;
    this.forRadius(p.x, p.z, R.dodgeRadius, (e) => { if (this.isTarget(e)) { this.addVenom(e, 1, m1); n++; } });
    return message('Venom on {count}', { count: n });
  }
  // Granted barrier (fragment, Bulwark): rises to `cap` at most and lasts `time`; it refreshes, never stacks past the cap.
  grantShield(amount, time, cap = amount, origin = this.origin) {
    if (hasCurse(this, 'brittle')) amount *= 0.6;
    const p = this.player;
    if (p.shield > cap || (p.shield >= amount && time < p.shieldT && cap <= p.shield)) return;
    const before = p.shield;
    p.shield = Math.max(before, Math.min(cap, before + amount));
    p.shieldT = Math.max(p.shieldT, time);
    if (p.shield > before) this.runeEvent('shield',{amount:p.shield-before,origin,point:p});
  }

  // Blade's third cut knocks a plate fragment beyond a freshly opened body: one per hostile, three on the floor.
  // A tree variant may throw it from somewhere else (`from`, `reach`): behind the operator, or beyond a Latchcut target.
  dropFragment(e, dx, dz, from = null, reach = null) {
    const m1 = this.skillBuild.slots.m1.params, l = Math.hypot(dx, dz) || 1;
    if (this.fragments.length >= m1.fragMax || this.fragments.some((f) => f.src === e.id)) return null;
    const o = from || e, d = reach ?? e.r + m1.fragDistance;
    let x = o.x + dx / l * d, z = o.z + dz / l * d;
    const t = this.world.raycast(o.x, o.z, x, z);
    if (t < 1) { const k = Math.max(0, t - 0.05); x = o.x + (x - o.x) * k; z = o.z + (z - o.z) * k; }
    const f = { id: this.nextId++, x, z, fy: this.world.floorAt(x, z), t: m1.fragLife, life: m1.fragLife, src: e.id, face: Math.atan2(dz, dx) };
    this.fragments.push(f);
    this.emit({ t: 'ring', x, z, r: 1.2, col: FRAGMENT_COL, life: 0.3, k: 3 });
    this.sfx('break', x, z);
    return f;
  }
  // How often each class's signature payoff has happened this raid (measurement and tests).
  payoff(kind) { this.payoffs[kind] = (this.payoffs[kind] || 0) + 1; }
  updateFragments(dt) {
    const p = this.player, list = this.fragments;
    for (let i = list.length - 1; i >= 0; i--) {
      const f = list[i];
      if ((f.t -= dt) <= 0) { list.splice(i, 1); continue; }
      // Crossing it, on foot or with Lunge, turns the guard into a brief barrier.
      if (p.dead || p.chain?.target || dist(f.x, f.z, p.x, p.z) > p.r + 0.6 || !this.sameLevel(f, p)) continue;
      list.splice(i, 1);
      const m1 = this.skillBuild.slots.m1.params;
      this.grantShield(p.maxHp * m1.fragBarrier, m1.fragBarrierTime);
      if (this.skillBuild.rules.catchEdge) { p.combo = 2; p.comboT = m1.comboTime; }
      this.payoff('fragment');
      this.emit({ t: 'ring', x: p.x, z: p.z, r: 1.4, col: [0.3, 0.8, 1], life: 0.3, k: 4 });
      this.sfx('pickup');
    }
  }

  // `except` is the Brand a hit is spending: it does not also count as a vulnerability.
  branded(e, except = null) {
    const s = e.st;
    return (s.supp > 0 && except !== 'supp') || (s.exposedT > 0 && except !== 'exposed') || (s.markT > 0 && except !== 'mark') || (s.venom > 0 && except !== 'venom');
  }
  // A skill removed a Brand: fire the Consume synergies.
  consume(e) {
    const p = this.player;
    this.fireSkillEvent('consume', e);
    this.emit({ t: 'ring', x: e.x, z: e.z, r: 1.6, col: CLASSES[p.classId].color, life: 0.25, k: 3 });
    if (this.asp.has('rending')) {
      this.emit({ t: 'ring', x: e.x, z: e.z, r: 2.5, col: [1, 0.5, 0.3], life: 0.3, k: 3 });
      this.forRadius(e.x, e.z, 2.5, (o) => { if (o !== e && this.isTarget(o)) this.playerHit(o, 25, 'skill', { source: 'Rending', noProc: true }); }, this.around(e));
    }
  }
  // Cast M2; the behavior decides whether its cost was met. `cell`: a Rifleman pressing M2 while it cools spends a cell
  // and fires at once, and the cooldown keeps running. Twinned repeats a cast made at full
  // resource at 40% power; a copy never makes another copy.
  castM2(input, cell = false) {
    const p = this.player, full = this.asp.has('twinned') && this.resourceFull(input), cd = p.cd.m2, cdm = p.cdMax.m2;
    this.powerMul = 1;
    // Record the crit each body rolled so a copy of this cast reuses it (stage 3).
    this.castCrits = new Map();
    const cast = castSkill(this, 'm2', input), crits = this.castCrits, origin = this.lastSkillOrigin;
    this.castCrits = null;
    if (cast === false) return false;
    if (cell) { p.cells--; p.cellShots++; p.cd.m2 = cd; p.cdMax.m2 = cdm; }
    // Bulwark: each M2 gives a barrier of 6% of maximum health, up to 30%, for 8 s (start).
    if (this.asp.has('bulwark')) this.grantShield(p.maxHp * 0.06, 8, p.maxHp * 0.3);
    if (full && p.classId === 'summoner') cast.echoShot = true;
    if (full && p.classId !== 'summoner' && p.classId !== 'blade') this.after(0.3, () => {
      if (p.dead || this.over || this.driving) return;
      const cd2 = p.cd.m2, cdm2 = p.cdMax.m2;
      this.powerMul = 0.4; this.copyCrits = crits; this.copying = true;
      castSkill(this, 'm2', this.lastInput || input, origin);
      this.powerMul = 1; this.copyCrits = null; this.copying = false; p.cd.m2 = cd2; p.cdMax.m2 = cdm2;
      this.emit({ t: 'skill', slot: 'm2' });
    });
    return true;
  }

  // A find on a tower storey is graded by that storey's height within its own stack
  // (pos.level, pos.span), loaded or not; anything else by the floor it stands on.
  stockGrade(pos, locked = false) {
    return floorGrade(pos.level ?? this.world.floorAt(pos.x, pos.z), { office: pos.office, secure: locked || pos.staffLock, span: pos.span });
  }
  fieldGear(pos, { locked = false, source = 'container', rng = this.rLoot } = {}) {
    return rollGear(rng, { tier: this.tier, zone: pos.zone ?? this.world.zoneAt(pos.x, pos.z), nl: this.nl, source, grade: this.stockGrade(pos, locked) });
  }
  // Run-item quality Q (doc 18): zone loot weight x (1 + NL) x tier rare weight.
  quality(zone = this.zone) { return ZONES[zone].loot * (1 + this.nl) * this.T.rare; }

  addCredits(n) {
    const v = Math.max(1, Math.round(n * this.player.credMul));
    this.player.credits += v;
    return v;
  }
  xpNeed(level) { return Math.round(12 + 10 * level + 0.8 * level * level); }
  addXp(n) {
    const p = this.player;
    p.xp += n;
    while (p.level < 60 && p.xp >= this.xpNeed(p.level)) {
      p.xp -= this.xpNeed(p.level);
      p.level++;
      this.recalc();
      this.heal(p.maxHp * 0.12, 'Level up');
      this.sfx('level');
      this.emit({ t: 'levelup', x: p.x, z: p.z, level: p.level });
      // Snapshot each actual level reward before another source can enqueue.
      if (this.mode === 'raid') this.draft(message('LEVEL {level}: choose an upgrade',{level:p.level}),3,0,this.quality(),{level:p.level});
      else this.toast(message('Raid level {level}', { level: p.level }), '#9fe', 'level');
    }
  }
  // Sealed pieces count for their public bid, never their hidden roll (doc 63).
  carryValue() { let v = 0; for (const i of this.player.inv) v += worth(i); return v; }
  // Automatic takes reserve free med pockets first. A manual grid target still has to fit.
  addInv(item, at = null) {
    const p = this.player;
    if (item.kind === 'pack') return false; // a found field pack has its own fit/swap action
    if (at && !fitsAt(p.pack, occupancy(p.pack, p.inv), item, at.x, at.y, at.r)) return false;
    const layout = at ? { plan: [{ item, at }], moves: [] } : planFit(p.pack, p.inv, [item], p.pockets.length - p.medkits);
    return this.storePlan(layout).length > 0;
  }
  storePlan({ plan, moves }) {
    const fit = plan.filter(hasDestination);
    if (!fit.length) return fit;
    for (const { item, at } of moves) item.at = at;
    for (const { item, at } of fit) {
      if (at) item.at = { ...at };
      this.player.inv.push(item); // reweigh transfers reserved kits to the first empty pockets
      if (item.kind !== 'med') this.emit({ t: 'loot', item: publicView(item), slot: item.slot, col: itemColour(item) });
    }
    this.reweigh();
    return fit;
  }
  // A tick in a venom pool (doc 64, Package 3): three separate statuses, each with its own job
  // and none multiplying another. The drain stacks up to 5 and runs 4 s; the slow (to 70%) lasts
  // 2 s; the susceptibility (+25% from fresh hits) 3 s. All start values.
  envenom(direct = false, origin = {}) {
    const p = this.player;
    // The sim merges all stacks into one drain. Retain the parents of its active stacks.
    if (!p.vDrain) p.venomParents = new Set();
    if (p.vDrain < 5) {
      const monster = monsterKind(origin.src?.kind);
      p.venomMonster = !p.vDrain || p.venomMonster === monster ? monster : null;
      (p.venomParents ??= new Set()).add(this.hitSource(origin) || 'Venom');
      p.drainSource = `${[...p.venomParents].sort().join(' + ')} · Venom drain`;
    }
    p.vDrain = Math.min(5, p.vDrain + 1); p.vDrainT = 4;
    if (direct) p.vNumbT = 3;
    p.vSlowT = 2; p.vSusT = 3;
  }
  // Harm that goes straight to health: no barrier, no reduction, no clean dodge.
  drain(amount, source) {
    const p = this.player;
    if (p.dead || this.over || amount <= 0) return;
    if (this.driving) { damageCar(this, this.driving, amount, { trigger: source }); return; }
    if (p.invuln) return;
    if (this.noLethal) amount = Math.min(amount, Math.max(0, p.hp - 1));
    this.hits++;
    const loss = this.recordHealthLoss(amount, 'venom', source || 'Venom drain', { attack: 'Venom drain', monster: p.venomMonster ?? null });
    p.hp -= amount;
    if (loss) this.runeEvent('hpLost',{amount:loss.amount,point:p});
    if (p.hp <= 0) { p.hp = 0; this.finish('dead', loss); }
  }
  healingFactor() { return hasCurse(this, 'brittle') ? 0.6 : 1; }
  heal(n, source, origin = this.origin) {
    const p = this.player;
    if (p.dead) return;
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + n * this.healingFactor());
    this.meter?.record(this.time, 'healing', source, p.hp - before);
    if (p.hp > before && source !== 'Level up') this.runeEvent('heal',{origin,amount:p.hp-before,point:p});
  }

  // ---- queries ----
  isTarget(e) { return !e.dead && !e.untargetable && (e.state === 'hunt' || e.state === 'revealing' || e.state === 'static' || e.state === 'boss'); }
  isHostile(e) { return !e.dead && (e.state === 'hunt' || e.state === 'revealing' || e.state === 'boss'); }
  // With needLos, a body aloft is judged by a 3D line from height y (default eye height there).
  nearestTarget(x, z, range, pred = null, needLos = false, y = undefined) {
    let best = null, bd = range * range;
    for (const e of this.enemies) {
      if (!this.isTarget(e) || (pred && !pred(e))) continue;
      const d = (e.x - x) * (e.x - x) + (e.z - z) * (e.z - z);
      if (d < bd && (!needLos || (this.aloft(e) ? this.seesBody(x, z, y ?? this.world.floorAt(x, z) + CHEST, e) : this.world.hasLos(x, z, e.x, e.z)))) { bd = d; best = e; }
    }
    return best;
  }
  // The height a summon's gun fires from: a sentry's head, or a drone in its orbit.
  summonGunY(s) { return (s.fy ?? this.world.floorAt(s.x, s.z)) + 1.05; }
  // Everything alive within a radius, including disguised Mimics and civilians. With height
  // only bodies within 2.5 m of the floor at the centre: a blast does not reach a terrace above.
  // A body aloft is caught only where it comes down within `up` of that floor (a blade reaches
  // 2.2 m over the operator's floor). o.y puts the centre in the air: a grenade that met a flier.
  forRadius(x, z, r, fn, o = null) {
    const H = this.world.hasHeight, fy = o && o.y !== undefined ? o.y : H ? this.world.floorAt(x, z) : 0, up = (o && o.up) || 2.5;
    const vert = H || (o && o.y !== undefined);
    for (const e of this.enemies) {
      if (e.dead || e.untargetable) continue;
      if ((vert || e.ay !== undefined) && !this.inReachY(e, fy, up)) continue;
      const rr = r + e.r;
      if ((e.x - x) * (e.x - x) + (e.z - z) * (e.z - z) <= rr * rr) fn(e);
    }
  }
  // ---- aim height (doc 33, doc 64 Package 9) ----
  // A body may be off the ground: e.ay is the height of its base in metres (a flier). Its span
  // is what a round, a beam or a blade has to pass through. Bodies on the ground keep the
  // generous span rounds have always used, 0.6 m under their floor to 2.6 m over it.
  bodySpan(e) {
    const s = e.scale || 1;
    if (e.ay !== undefined) return [e.ay - 0.3, e.ay + (ENEMIES[e.kind] && ENEMIES[e.kind].tall || 1.4) * s];
    const f = this.bodyY(e);
    return [f - 0.6, f + 2.6 * s];
  }
  // Where a deliberate shot at this body is aimed: the chest, or the middle of a body aloft.
  aimHeightOf(e) { return e.ay !== undefined ? e.ay + 0.55 * (e.scale || 1) : this.bodyY(e) + CHEST; }
  // Off the ground by more than `up` metres over its own floor (out of reach of a blade at 2.2).
  aloft(e, up = 0.6) { return e.ay !== undefined && e.ay - 0.3 > this.bodyY(e) + up; }
  // Is a body within reach of floor fy: a ground body within 2.5 m of it (a terrace is not), one
  // aloft only where its span comes down to `up` over it and has not passed far under it.
  inReachY(e, fy, up = 2.5) {
    if (e.ay === undefined) return Math.abs(this.bodyY(e) - fy) <= 2.5;
    const s = this.bodySpan(e);
    return s[0] <= fy + up && s[1] >= fy - 2.5;
  }
  // A burst centred on a body happens where it is: in the air round one aloft.
  around(e) { return this.aloft(e) ? { y: e.ay } : null; }
  // A clear 3D line from a point at height y to the body's aim height.
  seesBody(x, z, y, e) { return this.world.hasLos(x, z, e.x, e.z, y, this.aimHeightOf(e)); }
  // A deliberate shot takes its elevation from the sight point. Only an explicitly
  // automatic attack supplies a body. A ground coordinate alone never raises the gun.
  lineOfFire(x, z, y0, at = null, inp = this.lastInput || NO_INPUT) {
    const ax = at ? at.x : inp.aimX, az = at ? at.z : inp.aimZ;
    const explicit = at || Number.isFinite(inp.aimY);
    const ay = at ? this.aimHeightOf(at) : explicit ? inp.aimY : this.world.floorAt(ax, az) + CHEST;
    if (!explicit && ay < y0 - 0.05 && this.world.hasHeight) return { k: 0, hold: ay };
    return { k: Math.tan(clampElevation(Math.atan2(ay - y0, Math.hypot(ax - x, az - z)))) };
  }
  // The height after a step of ds to (nx, nz) along a line of fire: the straight line, or holding
  // a lower height (down toward it, never under chest height over the ground ahead, and never up
  // over ground that rises: that face stops it instead).
  // It starts down only over the lower ground itself: the step it leaves a terrace (and the
  // parapet on its edge) on still counts the terrace.
  stepFire(f, y, ds, nx, nz, x = nx, z = nz) {
    if (f.hold === undefined) return y + f.k * ds;
    const w = this.world, want = Math.max(f.hold, Math.max(w.floorAt(x, z), w.floorAt(nx, nz)) + CHEST);
    return want < y ? Math.max(want, y - HOLD_DIVE * ds) : y;
  }
  // A beam's line of fire marched to the first wall, floor or low obstacle in its way: its length
  // and the heights along it (every STEP_FIRE metres from the muzzle).
  traceFire(x, z, y0, dx, dz, range, at = null, sight) {
    const f = this.lineOfFire(x, z, y0, at, sight), w = this.world, ys = [y0];
    range /= Math.hypot(1, f.k); // steps below measure horizontal distance
    let y = y0, s = 0;
    while (s < range) {
      const ds = Math.min(STEP_FIRE, range - s), x0 = x + dx * s, z0 = z + dz * s, x1 = x0 + dx * ds, z1 = z0 + dz * ds, y1 = this.stepFire(f, y, ds, x1, z1, x0, z0);
      const t = gunRaycast(w, x0, z0, x1, z1, y, y1);
      if (t < 1) { s += ds * t; ys.push(y + (y1 - y) * t); return { L: s, ys }; }
      s += ds; y = y1; ys.push(y);
    }
    return { L: s, ys };
  }
  // Height of a traced line of fire at distance s from its muzzle.
  fireY(tr, s) { const i = Math.max(0, s) / STEP_FIRE, k = Math.min(tr.ys.length - 2, Math.floor(i)); return k < 0 ? tr.ys[0] : tr.ys[k] + (tr.ys[k + 1] - tr.ys[k]) * Math.min(1, i - k); }
  // Touch aim (doc 64 Package 9): the height of the nearest valid target along the bearing the
  // stick set, within a narrow lane of it and in sight. The bearing is the player's.
  snapAlong(x, z, dx, dz, range = 32) {
    const l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, y0 = this.bodyY(this.player) + CHEST;
    let best = null, bd = range;
    for (const e of this.enemies) {
      if (!this.isTarget(e)) continue;
      const along = (e.x - x) * ux + (e.z - z) * uz;
      if (along < 0.5 || along >= bd || Math.abs((e.x - x) * uz - (e.z - z) * ux) > e.r + SNAP_LANE) continue;
      if (this.seesBody(x, z, y0, e)) { bd = along; best = e; }
    }
    return best ? { e: best, along: bd } : null;
  }
  // ---- height (doc 64 Package 8) ----
  // The floor a body stands on, in metres; and whether two things are within reach of each
  // other's level (a hand, a blade, a pickup: 1.5 m, about three steps of a stair).
  bodyY(b) { return b.fy ?? this.world.floorAt(b.x, b.z); }
  sameLevel(a, b, reach = 1.5) { return !this.world.hasHeight || Math.abs(this.bodyY(a) - this.bodyY(b)) <= reach; }
  // Can a hostile here walk to the operator? The flow field knows, inside its window.
  reachesPlayer(x, z) {
    if (!this.world.hasHeight) return true;
    const fx = Math.floor(x) - this.fieldX0, fz = Math.floor(z) - this.fieldZ0;
    if (fx < 0 || fz < 0 || fx >= FIELD || fz >= FIELD) return true;
    return this.field[fz * FIELD + fx] !== 65535;
  }
  // A fall the operator committed to off a drop cell: 15% of maximum health up to 4 m, 40%
  // up to 8 m, lethal beyond (start). A clip-on descent line takes one drop of up to 12 m.
  fall(m) {
    const p = this.player;
    if (m <= STEP * FLOOR_UNIT || p.dead || this.over) return;
    this.noise(p.x, p.z, 9);
    this.sfx('slam', p.x, p.z);
    if ((p.descentLines || 0) > 0 && m <= DESCENT_REACH) {
      p.descentLines--;
      this.emit({ t: 'fall', m, line: true, x: p.x, z: p.z });
      this.toast(message('Descent line: a clean {m} m drop', { m: Math.round(m) }), '#9fe8ff', 'descent_line');
      return;
    }
    const base = m <= FALL_HURT ? FALL_SHARE[0] : m <= FALL_SERIOUS ? FALL_SHARE[1] : 1;
    const share = base * (this.asp.has('sillweave') ? 1 - FALL_KIT.solesCut : 1)
      * (p.braceUntil > this.time ? 1 - FALL_KIT.braceCut : 1) * (p.air?.reeled ? 1 - FALL_KIT.reelCut : 1);
    this.emit({ t: 'fall', m, base, share, x: p.x, z: p.z });
    if (share >= 1 && !this.noLethal) {
      const loss = this.recordHealthLoss(p.hp, 'fall', 'Fall', { meters: m });
      p.hp = 0;
      this.runeEvent('hpLost',{amount:loss.amount,point:p});
      this.emit({ t: 'hurt', amount: p.maxHp, angle: 0, heavy: true });
      this.toast(message('A {m} m fall: nobody walks away from that', { m: Math.round(m) }), '#ff5a5a', 'warning');
      this.finish('dead', loss);
      return;
    }
    let amount = p.maxHp * share;
    if (this.noLethal) amount = Math.min(amount, Math.max(0, p.hp - 1));
    const loss = this.recordHealthLoss(amount, 'fall', 'Fall', { meters: m });
    const lost = loss?.amount || 0;
    p.hp -= amount;
    if (lost>0) this.runeEvent('hpLost',{amount:lost,point:p});
    this.taken += amount;
    p.hurtT = 0.25;
    this.emit({ t: 'hurt', amount, angle: Math.PI / 2, heavy: true });
    this.emit({ t: 'shake', amount: share > 0.2 ? 0.6 : 0.35 });
    if (share < base) this.toast(message('Softened landing from {m} m: lost {pct}% max health (normally {base}%)', { m: Math.round(m), pct: Math.round(share * 100), base: Math.round(base * 100) }), '#9fe8ff', 'complete');
    else this.toast(message('Hard landing from {m} m: {pct}% health', { m: Math.round(m), pct: Math.round(share * 100) }), '#ffb86a', 'warning');
    if (p.hp <= 0) { p.hp = 0; this.finish('dead', loss); }
  }
  hostileCount() { let n = 0; for (const e of this.enemies) if (this.isHostile(e)) n++; return n; }

  // ---- damage ----
  // Player-sourced damage, stages 2 and 3 of the pipeline (doc 64, Package 1); damageEnemy is stage 4.
  // type: 'ballistic' | 'melee' | 'skill' | 'dot' | 'summon'. `base` already holds stage 1: the
  // action's number, the Brand term read at contact and a copied cast's share. Options: skill and
  // melee add that line to another type, m2 marks the M2 cast, spend names the Brand the hit spends,
  // bonus is an optional damage-pool contribution.
  playerHit(e, base, type = 'ballistic', o = {}) {
    if (e.dead || (o.accessory && !this.isTarget(e))) return 0;
    const capture = {origin:o.origin ?? this.origin, copy:o.copy ?? !!(this.originCopy || this.copying || this.copyCrits)};
    return withDelivery(this,capture,() => this.resolvePlayerHit(e,base,type,o,capture));
  }
  resolvePlayerHit(e, base, type, o, carrier) {
    const legal=this.isTarget(e), hpBefore=e.hp;
    const p = this.player, dot = type === 'dot';
    // A deliberate aimed hit: never a tick, a copy, a sentry, an arc or any other follow-up.
    const aimed = !!o.aimed && !dot && type !== 'summon' && !o.area && !this.copying && !o.noProc;
    if (aimed) meetMonster(this, e);
    // Snapshot Hands eligibility before an aimed hit can reveal the body.
    const procs = aimed && this.isTarget(e);
    // Hands Aspects (doc 63) are pool lines that a deliberate weapon hit earns: never M2, never a skill.
    const weapon = aimed && !o.m2 && type !== 'skill';
    let grip = 0;
    if (weapon) {
      if (this.asp.has('braced') && p.stillT >= 0.6) grip += 0.25;
      if (this.asp.has('longshot') && dist(p.x, p.z, e.x, e.z) >= 18) grip += 0.2;
    }
    let d = base * (this.damagePool(type, o) + grip);
    // Ticks never crit. A copied cast does not roll again: it reuses the original's roll on that body.
    let crit = false;
    if (!dot && !o.noCrit && !o.accessory) {
      if (this.copyCrits && !o.noProc) crit = this.copyCrits.get(e.id) === true;
      else {
        crit = this.rCombat.chance(Math.min(1,p.crit+accessories.buff(this,'crit_lattice')));
        if (this.castCrits && !o.noProc && !this.castCrits.has(e.id)) this.castCrits.set(e.id, crit);
      }
      if (crit) d *= CRIT_MUL;
    }
    const source = o.playerSource || o.source || type;
    const dealt = this.damageEnemy(e, d, { ...o, type, crit, dot, aimed, origin:carrier.origin, playerSource:source });
    if (legal && dealt > 0 && carrier.origin) this.runeEvent('skillDamage',{
      ...carrier, legal, slot:carrier.origin.slot, source:o.runeSource || source, target:e,
      amount:Math.min(dealt,hpBefore), point:{x:e.x,z:e.z,fy:this.bodyY(e)}, angle:Math.atan2(e.z-p.z,e.x-p.x),
    });
    // Hollow Heart (doc 23): a deliberate weapon kill may burst the body. Its own kills never do.
    if (e.dead && weapon && procs && this.latent.has('hollow_heart') && this.rCombat.chance(LATENTS.hollow_heart.chance)) this.hollowBurst(e);
    if (dealt > 0 && !dot && !o.accessory) this.emit({ t: 'hitmark', kill: e.dead, crit, id: e.id, type,
      m2: !!o.m2, proc: !!o.noProc, source: o.source, finisher: !!o.finisher });
    return dealt;
  }

  hollowBurst(e) {
    const L = LATENTS.hollow_heart;
    this.emit({ t: 'explode', x: e.x, z: e.z, r: L.radius, col: [1, 0.35, 0.5], shake: 0.2 });
    this.forRadius(e.x, e.z, L.radius, (o) => { if (o !== e && this.isTarget(o)) this.playerHit(o, L.damage, 'skill', { source: 'Hollow Heart', noProc: true }); }, this.around(e));
    this.noise(e.x, e.z, L.noise);   // the drawback: it is heard a long way off
  }
  // 1 + the pool sum for a hit of this kind. Like lines enter once; gear's part is capped.
  damagePool(type, o = {}) {
    const p = this.player, G = p.gearDmg, dot = type === 'dot', summon = type === 'summon';
    const skill = type === 'skill' || o.skill;
    const gear = G.all + (skill ? G.skill : 0) + (o.m2 ? G.m2 : 0) + (dot ? G.dot : 0) + (summon ? G.summon : 0);
    return 1 + Math.min(GEAR_CAP, gear) + p.lvlDmg + (o.bonus || 0);
  }
  // What a Wither Cloud would rupture from this host now, before crit and the recipient (HUD preview).
  rupturePreview(e) {
    const m2 = this.skillBuild.slots.m2.params;
    return m2.ruptureMul * e.st.venom * VENOM_DPS * e.st.venomT * this.damagePool('skill', { m2: true });
  }

  // Civilians and disguised Mimics (doc 64 section 1, doc 37). Anything that looks human has
  // one body. Gunfire and skills must be aimed to wound it; a car bomb hits indiscriminately.
  humanLooking(e) { return e.state === 'civ' || e.state === 'flee' || e.state === 'disguised' || e.state === 'suspicious' || e.state === 'patient'; }
  hitHuman(e, amount, o) {
    // A car explosion hits every body, but does not start an aimed engagement or
    // unmask a survivor. Ordinary splash and accidental contact still spare a disguise.
    if (!o.carBlast && !(o.ram && !e.isMimic) && (!o.aimed || o.area || o.dot)) return 0;
    e.hitFlash = 0.15;
    if (e.isMimic && o.carBlast) {
      // A car bomb reaches the creature itself: it can die inside the coat, unrevealed.
      const absorbed = Math.min(e.plate, amount * 0.5);
      e.plate -= absorbed; amount -= absorbed;
      if (absorbed && !e.plate) e.plateT = 8;
      amount = floorDamage(e, amount, o.source);
      if (o.playerSource) this.meter?.record(this.time, 'dealt', o.playerSource, Math.min(e.hp, amount));
      e.hp = Math.max(0, e.hp - amount);
      if (e.hp > 0) return amount;
      e.state = 'unmasked'; e.wasDisguised = true; e.scale = 1.25; e.r = ENEMIES[e.kind].r * 1.2;
      this.emit({ t: 'reveal', x: e.x, z: e.z }); this.sfx('reveal', e.x, e.z);
      this.killEnemy(e);
      return amount;
    }
    if (e.isMimic) {
      // An aimed hit engages the lurker (an elite of this zone and hour) but lands on the apparent
      // body: a civilian's 40 (a soldier's 60), so a wounded disguise and a wounded innocent take
      // the same shots and look the same. Breaking that body does not kill: the creature stands
      // up, alive and elite, and has to be fought. No kill or loot is paid for the shape.
      this.engageLurker(e);
      this.armLurker(e);
      e.wounded = true;
      e.coverMax ??= LURK.body; e.cover ??= e.coverMax;
      if (o.nonLethal) amount = Math.min(amount, Math.max(0, e.cover - 1));
      if (o.playerSource) this.meter?.record(this.time, 'dealt', o.playerSource, Math.min(e.cover, amount));
      e.cover = Math.max(0, e.cover - amount);
      if (e.soldier) { e.escortUntil = 0; e.escortDone = true; }
      if (e.cover > 0) { breakAway(this, e); return amount; }
      this.reveal(e, true);
      return amount;
    }
    amount = floorDamage(e, amount, o.source);
    if (o.playerSource) this.meter?.record(this.time, 'dealt', o.playerSource, Math.min(e.hp, amount));
    e.hp -= amount;
    if (e.soldier) { e.escortUntil = 0; e.escortDone = true; e.target = null; }
    if (!e.patient) { e.state = 'flee'; e.fleeT = 6; }   // a patient stays with the escort
    if (e.hp <= 0) {
      e.dead = true;
      this.civKills++;
      this.emit({ t: 'kill', x: e.x, z: e.z, col: [0.7, 0.1, 0.1], body: { id: e.id, kind: 'civ', face: e.face, scale: 1, look: e.look, animT: e.animT, r: e.r } });
      const p = this.player;
      // Emergency traffic holds the scan channel. Overlapping calls refresh, never stack.
      p.cd.scan += LURK.traffic - (p.trafficT || 0); p.trafficT = LURK.traffic;
      p.cdMax.scan = Math.max(p.cdMax.scan, p.cd.scan);
      if (e.soldier) this.toast('Soldier killed: emergency traffic holds Scan. Command fine: 50 Cash.', '#ff6a6a', 'penalty');
      else this.toast('Civilian killed: emergency traffic holds Scan. Command fine: 50 Cash.', '#ff6a6a', 'penalty');
    }
    return amount;
  }

  damageEnemy(e, amount, o = {}) {
    if (e.dead || e.invuln || amount <= 0) return 0;
    if (this.humanLooking(e)) return this.hitHuman(e, amount, o);
    if (ENEMIES[e.kind].boss) amount = bossDamaged(this, e, amount);
    if (amount <= 0) return 0;
    // Recipient: stagger is its own factor; "takes more" lines (Catalyst, the Matron's torn
    // carapace) share one vulnerability sum. A Brand being spent is not also a vulnerability.
    const bonus = this.skillBuild.stats.brandBonus;
    amount *= (e.stagger || 1) * (1 + (e.vuln || 0) + (accessories.damageTaken(this,e) - 1) + (bonus && this.branded(e, o.spend) ? bonus : 0));
    // Mitigation: a facing plate takes most of a hit (the remainder is never zero).
    const guard = o.dot ? 0 : this.frontGuard(e, amount, o);
    amount *= (1 - guard) * (e.broodLink && !e.broodLink.dead ? 0.75 : 1);
    // Armored: the plate takes half of a hit, never more than it has left; it regrows after 8 s.
    const plated = e.plate > 0;
    if (plated) {
      const ab = Math.min(e.plate, amount * 0.5);
      e.plate -= ab; amount -= ab;
      if (e.plate <= 0) { e.plate = 0; e.plateT = 8; this.emit({ t: 'ring', x: e.x, z: e.z, r: 2.5, col: AFFIXES.armored.color, k: 3 }); soundAtRelease(this,'elite.plate',e,e,'break',e.x,e.z); }
    }
    const impact = amount;
    amount = floorDamage(e, amount, o.source, o.nonLethal);
    if (amount <= 0 && (!e.hpFloor || o.dot)) return 0;
    if (o.playerSource) this.meter?.record(this.time, 'dealt', o.playerSource, Math.min(e.hp, amount));
    e.hp -= amount;
    if (!o.accessory) e.hitFlash = 0.12;
    if (amount > 0) this.emit({ t: 'dmg', id: e.id, x: e.x, z: e.z, h: ENEMIES[e.kind].boss ? 4.5 : e.ay !== undefined ? e.ay - this.world.floorAt(e.x, e.z) + 1.2 * (e.scale || 1) : 2 * (e.scale || 1), amount, crit: !!o.crit, dot: !!o.dot, guard: guard > 0, ...(o.origin?.kind==='item' && {itemPair:o.origin.pair,targetId:e.id}) });
    if (!o.dot) {
      const mass = enemyMass(e), kx = e.x - (o.fx ?? this.player.x), kz = e.z - (o.fz ?? this.player.z);
      const kl = Math.hypot(kx, kz) || 1, dx = kx / kl, dz = kz / kl;
      if (e.speed > 0) {
        // A bumper resolves its own travel direction, wall slide and Shelter boundary.
        if ((!o.accessory || accessories.movable(e)) && !o.ram && !o.carBlast && e.packSlot === undefined) {
          const impulse = Math.min(9, 2 + (amount / e.maxHp) * 16) * (o.impactMul ?? 1);
          const push = (impulse + (o.knock || 0)) / mass * (o.crit ? 1.4 : 1);
          e.kx = (e.kx || 0) + dx * push; e.kz = (e.kz || 0) + dz * push;
        }
        if (mass <= 1 && e.state === 'hunt' && !e.leap && impact > e.maxHp * 0.18) { e.stunT = 0.22; if (e.windupT > 0 && e.kind !== 'hollow') { e.windupT = 0; e.atkCd = Math.max(e.atkCd, 0.6); this.cancelTele(e); } }
      }
      // The pair owns its bounded impact cue; do not add a weapon impact per victim.
      if (!o.accessory) this.emit({ t: 'hit', x: e.x, z: e.z, col: [1, 0.3, 0.6], big: !!o.crit,
        id: e.id, dx, dz, frac: impact / e.maxHp, heavy: mass > 1, type: o.type, m2: !!o.m2, proc: !!o.noProc });
      // Phasing: blink after three hits and leave a decoy.
      if (e.elite && e.elite.includes('phasing') && ++e.phaseHits >= 3 && e.hp > 0) this.phaseBlink(e);
    }
    if (e.hp <= 0) this.killEnemy(e,o.origin);
    // A quiet operator receipt, only for confirmed contact. Guard, plate break and death
    // have their own sounds; bodies that still look human took the separate path above.
    if (o.aimed && amount > 0 && this.isTarget(e) && !guard && !(plated && !e.plate)) this.sfx('contact');
    return amount;
  }

  // The Brute's frontal plate and the Matron's shell (doc 64, Package 3): 70% less from hits
  // inside 60 degrees of the facing, unless one hit passes the heavy threshold (Brute 12% of
  // maximum health, Matron 3%, both start values) or the body is recovering or staggered; flanks
  // take full damage. It rings; it never reads as immunity. Returns the share of the hit it takes.
  frontGuard(e, amount, o) {
    const heavy = e.kind === 'slabback' ? 0.2 : e.kind === 'brute' ? 0.12 : ENEMIES[e.kind].boss ? 0.03 : 0;
    if (!heavy || amount > e.maxHp * heavy) return 0;
    if ((e.kind === 'slabback' || e.kind === 'brute') && (e.state !== 'hunt' || e.mode === 'recover')) return 0;
    if (ENEMIES[e.kind].boss && e.staggerT > 0) return 0;
    const sx = o.fx ?? this.player.x, sz = o.fz ?? this.player.z;
    if (Math.abs(angleDiff(e.face, Math.atan2(sz - e.z, sx - e.x))) > Math.PI / 3) return 0;
    if (this.time - (e.guardT ?? -1) > 0.12) {
      e.guardT = this.time;
      this.emit({ t: 'ring', x: e.x + Math.cos(e.face) * e.r, z: e.z + Math.sin(e.face) * e.r, r: 1.3, col: [0.75, 0.82, 0.95], life: 0.2, k: 3 });
      this.sfx('clank', e.x, e.z);
    }
    return e.kind === 'slabback' ? 0.45 : 0.7;
  }

  // Remove the warning of an attack that was interrupted.
  cancelTele(e) { for (const a of this.areas) if (a.kind === 'tele' && a.src === e && !a.end) a.t = a.life; }

  phaseBlink(e) {
    e.phaseHits = 0;
    if (e.mode === 'shelterWait') return;
    const spot = this.world.randomFree(this.rAi, e.x, e.z, 5, 8, e.r);
    if (!spot || (e.state === 'hunt' && this.mode === 'raid' && this.world.zoneAt(spot.x, spot.z) === 0)) return;
    // A blink never climbs: it may land level or lower, as a hostile may only drop.
    if (this.world.hasHeight && !e.flier && this.world.floorAt(spot.x, spot.z) > this.bodyY(e) + STEP * FLOOR_UNIT) return;
    this.onPresentation?.('elite.blink',e);
    this.emit({ t: 'blink', x: e.x, z: e.z });
    const decoy = this.spawnEnemy(e.kind, e.x, e.z, { flat: true });
    decoy.hp = decoy.maxHp = 1; decoy.dmg = 0; decoy.decoyT = 4; decoy.xp = 0; decoy.credits = 0; decoy.noDrop = true; decoy.face = e.face;
    if (e.flier) { decoy.ay = e.ay; decoy.mode = e.mode === 'grounded' ? 'grounded' : 'circle'; decoy.modeT = 4; }
    e.x = spot.x; e.z = spot.z;
    if (this.world.hasHeight) this.world.place(e);
    if (e.flier && e.ay < this.bodyY(e)) e.ay = this.bodyY(e);
    this.emit({ t: 'blink', x: e.x, z: e.z });
  }

  killEnemy(e, origin = null) {
    if (e.dead) return;
    if (e.practiceImmortal) { e.hp = e.maxHp; return; }
    const legal=this.isTarget(e);
    e.killed = true;
    e.dead = true;
    if (origin && legal) this.runeEvent('kill',{origin,legal,target:e,point:{x:e.x,z:e.z,fy:this.bodyY(e)}});
    if (e === this.gateGuard) { this.gateCleared = true; this.toast('Passage clear.', '#8fffb0', 'complete'); }
    // Offset Reader resolves marked deaths, releases tethers and applies break-window cooldown cuts.
    if (e.st.offsetMark || e.readerTether || e.st.breakUntil) offsetDeath(this, e);
    if (e.stairGuard) clearStairGate(this, e);
    const p = this.player, big = !!e.elite || e.kind === 'brute' || !!ENEMIES[e.kind].boss || e.kind === 'titan';
    this.emit({ t: 'kill', x: e.x, z: e.z, y: e.ay, big, elite: !!e.elite || !!ENEMIES[e.kind].boss, col: e.kind === 'spitter' ? [0.4, 1, 0.2] : e.kind === 'hollow' ? [1, 0.5, 0.1] : e.flier ? [0.75, 0.25, 1] : [1, 0.15, 0.55], body: { id: e.id, kind: e.kind, face: e.face, scale: e.scale, look: e.look, animT: e.animT, r: e.r, ay: e.ay, mode: e.mode, fy: e.fy, unmasked: e.wasDisguised, affixes: e.elite } });
    this.sfx(big ? 'killbig' : 'kill', e.x, e.z);
    if (ENEMIES[e.kind].boss || e.elite) this.onPresentation?.(ENEMIES[e.kind].boss ? 'boss.defeat' : 'elite.defeat', e);
    if (e.group && this.groups[e.group]) this.groups[e.group].alive--;
    if (e.silk || e.kind === 'cyst') brokenBrood(this, e);
    if (e.hordeWave) prologueHordeKill(this, e);
    e.onKilled?.();
    if (e.noDrop) return;
    this.kills++;
    // Kills drop XP shards to collect (in a raid); elsewhere XP is granted at once.
    if (!this.practice && e.xp) { if (this.mode === 'raid') this.dropXp(e.x, e.z, e.xp); else this.addXp(e.xp); }
    if (!this.practice && e.credits) { const c = this.addCredits(e.credits); this.emit({ t: 'credits', x: e.x, z: e.z, amount: c }); }
    if (!this.practice) this.dropEnemyLoot(e);
    // Plague: infected deaths release a small cloud.
    if (e.st.plagueT > 0) {
      const params = e.st.plagueParams;
      witherCloudArea(this, e.x, e.z, params.cloudRadius, params.cloudTime, params.cloudDps, params, {delivery:e.st.plagueDelivery});
    }
    this.fireSkillEvent('kill', e);
    if (ENEMIES[e.kind].boss) bossKilled(this, e);
    if (e.kind === 'sac' && (e.encounter || this.boss)) sacBurst(this, e);
  }

  dropEnemyLoot(e) {
    const zone = this.world.zoneAt(e.x, e.z);
    if (e.elite) {
      this.elites++;
      ordersOnKill(this, e);
      this.progress('elites');
      const affixes = e.elite.map((a) => message(AFFIXES[a].name));
      this.toast(message('Elite down: {affixes} {enemy}', { affixes, enemy: e.displayName ?? message(ENEMIES[e.kind].name) }), '#ffd76a', 'elite');
      // A hunted alpha or an unmasked lurker always pays: an Enhanced-or-better item and gear.
      const sure = e.wanted || e.wasDisguised;
      if (sure) this.dropCase(e,1,this.quality(zone),'elite:'+e.id);
      if (this.rLoot.chance(0.6) || sure) this.dropPickup('gear', e.x + 0.8, e.z, { item: this.fieldGear(e, { source: 'elite' }) });
      if (e.radio) { this.stow({ uid: `radio${e.id}`, kind: 'loot', name: 'Dispatch Radio', value: Math.round(140 * (1 + 0.1 * zone)) }, e.x, e.z); this.toast('Dispatch Radio recovered', '#ffd76a', 'loot'); }
      if (this.rLoot.chance(0.5)) this.dropPickup('sample', e.x - 0.8, e.z);
      // Blazing: fire burst on death, telegraphed.
      if (e.elite.includes('blazing')) this.enemyBlast(e.x, e.z, 4.2, this.warn(0.7), e.dmg * 1.2, AFFIXES.blazing.color, { src: e, source: 'Blazing death burst' });
    } else if (e.kind === 'titan') {
      this.toast('Titan salvage: three stars. Collecting it adds 75s of Backtrace.', '#ffd76a', 'elite');
      this.dropCase(e,3,this.quality(zone),'titan:'+e.id,true);
      this.dropPickup('gear', e.x + 1, e.z, { item: this.fieldGear(e, { source: 'elite' }) });
      this.dropPickup('med', e.x - 1, e.z);
    } else if (!ENEMIES[e.kind].structure && !ENEMIES[e.kind].boss) {
      // A Shrike is harder to bring down than a Husk and pays a little better (start).
      const r = this.rLoot.float() * (e.kind === 'mite' ? 3 : e.flier ? 0.75 : 1);
      if (r < 0.05) this.dropPickup('gear', e.x, e.z, { item: this.fieldGear(e, { source: 'mimic' }) });
      else if (r < 0.085) this.dropPickup('med', e.x, e.z);
      else if (r < 0.115) this.dropPickup('sample', e.x, e.z);
    }
  }

  // Horizontal clearance to the exposed target. Some attacks use half the operator's
  // radius on foot; while boarded, the edge of the car is the target instead.
  targetClearance(x, z, radiusShare = 0.5) {
    const p = this.player;
    return this.driving ? hullDistance(this.driving, x, z) : dist(x, z, p.x, p.z) - p.r * radiusShare;
  }

  // Call after absorption and nonlethal limits. Store primitives only: attackers and casts
  // can disappear before the drone or debrief opens. An absent warning witness stays unknown.
  recordHealthLoss(amount, kind, source, details = {}, hpBefore = this.player.hp) {
    const lost = Math.min(hpBefore, amount);
    if (!(lost > 0)) return null;
    this.meter?.record(this.time, 'taken', source, lost);
    const loss = { kind, source: source || 'Unknown', monster: null, attack: null, telegraphed: null,
      ...details, amount: lost, hpBefore, t: this.time };
    if (this.recentLosses.length === 3) this.recentLosses.shift();
    this.recentLosses.push(loss);
    return loss;
  }

  hitSource({ src, source }) {
    return src ? `${ENEMIES[src.kind]?.name || src.kind} · ${source || 'Strike'}` : source;
  }

  damagePlayer(amount, sx, sz, o = {}) {
    const p = this.player;
    if (p.dead || this.over || !(amount>0)) return false;
    if (o.src) meetMonster(this, o.src);
    if (this.driving) { damageCar(this, this.driving, amount, { trigger: this.hitSource(o) }); return false; } // no operator on-hit effects
    if (p.invuln) return false;
    if (p.iframes > 0 && !o.unavoidable) {
      // A clean dodge: the roll took a telegraphed strike or a projectile. It gives back 40% of
      // the S cooldown still running plus the class payout; pools and fire trails never pay.
      if (!o.area && this.time - this.cleanT > 0.5) {
        this.cleanT = this.time;
        p.cd.s *= 1 - DODGE_REFUND;
        const gain = withDelivery(this,{origin:this.lastDodgeOrigin},() => this.dodgePayout());
        this.fireSkillEvent('cleanDodge'); this.runeEvent('dodge',{attacker:o.src,point:p,angle:p.face});
        this.emit({ t: 'dodged', x: p.x, z: p.z, gain });
        this.sfx('clean');
      }
      return false;
    }
    this.hits++;
    // Venom susceptibility: a fresh hit (not a pool or the drain) lands 25% harder (start).
    if (p.vSusT > 0 && !o.area) amount *= 1.25;
    amount *= (1-accessories.mitigation(this)) * (o.src && this.isTarget(o.src) ? accessories.outgoing(this,o.src) : 1);
    if (p.medT > 0 && this.asp.has('steadfast')) amount *= 0.7;   // Field Dressing: covered while treating a wound
    const incoming=amount, beforeHp=p.hp, beforeShield=p.shield;
    // Granted shield soaks first, then Hardlight.
    if (p.shield > 0) {
      const ab = Math.min(p.shield, amount); p.shield -= ab; amount -= ab;
      if (p.shield === 0) this.emit({ t: 'wardBreak', x: p.x, z: p.z, fy: this.bodyY(p), col: CLASSES[p.classId].color });
    }
    if (p.barrier > 0) { const ab = Math.min(p.barrier, amount); p.barrier -= ab; amount -= ab; }
    if (this.noLethal) amount = Math.min(amount, Math.max(0, p.hp - 1));
    const loss = this.recordHealthLoss(amount, o.vehicleBlast ? 'vehicle' : 'hit', this.hitSource(o), {
      monster: monsterKind(o.src?.kind), attack: o.source || (o.src ? 'Strike' : null), telegraphed: o.telegraphed ?? null,
    });
    p.hp -= amount;
    this.taken += amount;
    p.hurtT = 0.25;
    const context={attacker:o.src,point:{x:p.x,z:p.z,fy:this.bodyY(p)},angle:Math.atan2(sz-p.z,sx-p.x)};
    const lost=Math.min(beforeHp,amount);
    const broke=beforeShield>0 && !p.shield;
    this.runeEvent('hit',{...context,amount:incoming,shieldLost:beforeShield-p.shield});
    if (lost>0) this.runeEvent('hpLost',{...context,amount:lost});
    if (broke) this.runeEvent('shieldBreak',context);
    this.emit({ t: 'hurt', amount, angle: context.angle, heavy: amount >= p.maxHp * 0.15 });
    this.sfx('hurt');
    if (p.hp <= 0) { p.hp = 0; this.finish('dead', loss); }
    return true;
  }

  // Telegraphed enemy area attack: a warning ring, then damage if the player is inside.
  enemyBlast(x, z, r, delay, dmg, col = [1, 0.15, 0.1], o = {}) {
    const a = this.addArea({ kind: 'tele', owner: 'enemy', cast: o.cast, x, z, r, life: delay, col, cancel: o.cancel, encounter: o.encounter, half: o.half || 0, angle: o.angle || 0 });
    this.onVfxWarning?.(blastScore(o.source,o.encounter),o.src,a);
    a.end = () => {
      if ((o.encounter && (!o.encounter.active || o.encounter.e.dead)) || (o.cancel && o.cancel())) return;
      const p = this.player;
      this.emit({ t: 'explode', cast: o.cast, half: a.half, angle: a.angle, fy: a.fy, x, z, r, col, shake: o.shake ?? 0.2 });
      soundAtRelease(this,blastScore(o.source,o.encounter),o.src,a,'blast',x,z);
      let inside = this.targetClearance(x, z) <= r;
      if (inside && o.half) inside = Math.abs(angleDiff(o.angle, Math.atan2(p.z - z, p.x - x))) <= o.half;
      // A blast on one level does not reach a terrace above it or a quay below.
      if (inside && this.world.hasHeight) inside = Math.abs(this.world.floorAt(x, z) - this.bodyY(p)) <= 2;
      this.hitPosts(x,z,r,dmg,gun => !o.half || Math.abs(angleDiff(o.angle,Math.atan2(gun.z-z,gun.x-x))) <= o.half);
      if (inside) { const hit = this.damagePlayer(dmg, x, z, {...o, hitKind:'blast', telegraphed:delay > 0}); if (hit && o.onHit) o.onHit(o); }
      if (o.pool) this.addArea({ kind: 'pool', x, z, r: r * 0.8, life: o.pool, encounter: o.encounter, col: [0.5, 1, 0.2], owner: 'enemy', src: o.src, source: o.source ? `${o.source} pool` : 'Pool', dps: dmg * 0.25, venom: !!o.venom });
      if (o.after) o.after();
    };
    return a;
  }

  // ---- spawning ----
  // Health and damage multipliers for a body at (x, z) at this hour.
  scaleAt(kind, x, z, o = {}) {
    const base = ENEMIES[kind], zone = ZONES[this.world.zoneAt(x, z)];
    let hpMul = 1, dmgMul = 1;
    if (base.boss) { hpMul = this.T.hp * (1 + 0.3 * this.nl); dmgMul = this.T.dmg * (1 + 0.2 * this.nl); }
    else if (!base.structure && !o.flat && this.mode !== PROLOGUE_MODE) {
      // Total health multiplier = zone x night x tier, capped at 8 (doc 17).
      hpMul = Math.min(8, zone.hp * (1 + 0.6 * this.nl) * this.T.hp) * ENEMY_HP;
      dmgMul = zone.dmg * (1 + 0.4 * this.nl) * this.T.dmg * ENEMY_DMG;
      // Sustained pressure: the horde hardens the longer the operator stays out.
      if (this.mode === 'raid' && !o.noHeat) { const heat = this.threat.heat; hpMul *= 1 + 0.15 * heat; dmgMul *= 1 + 0.05 * heat; }
    }
    return { hpMul, dmgMul };
  }
  spawnEnemy(kind, x, z, o = {}) {
    const base = ENEMIES[kind], { hpMul, dmgMul } = this.scaleAt(kind, x, z, o);
    // The ambient crowd rolls its bodies on the street stream: how many pedestrians come and go
    // never shifts the rolls hostiles make.
    const ai = o.street ? this.rStreet : this.rAi;
    const e = {
      id: this.nextId++, kind, x, z, r: base.r, face: ai.range(-3.14, 3.14),
      hp: base.hp * hpMul, maxHp: base.hp * hpMul, dmg: base.dmg * dmgMul, speed: base.speed,
      state: o.state || (base.structure ? 'static' : 'hunt'), isMimic: o.isMimic ?? true,
      aware: 0, linkT: 0, flip: ai.range(2, 5), outlineT: 0, humanT: 0, shimmer: 0, revealT: 0, noiseT: 0,
      animT: ai.range(0, 6), moving: false, look: ai.int(64), scale: 1,
      atkCd: ai.range(0.6, 1.6), windupT: 0, windupMax: 0, hitFlash: 0, losT: ai.range(0, 0.2), los: false,
      elite: null, plate: 0, plateT: 0, phaseHits: 0, affT: 0, hiveKids: 0, trailT: 0, cover: 40, // a disguise's apparent body
      st: { supp: 0, suppT: 0, exposedT: 0, markT: 0, orderT: 0, venom: 0, venomT: 0, slowT: 0, plagueT: 0, plagueDps: 0 },
      node: null, tx: x, tz: z, waitT: 0, fleeT: 0, strafe: ai.chance(0.5) ? 1 : -1, leap: null,
      xp: base.xp, credits: base.credits, group: o.group || null, dead: false, age: 0, farT: 0,
    };
    if (this.world.hasHeight) this.world.place(e);
    assignRole(this, e, ai);
    if (e.state === 'civ' && !e.isMimic) { e.hp = e.maxHp = LURK.body; e.xp = e.credits = 0; }
    if (!base.flier && this.humanLooking(e)) e.r = ENEMIES.walker.r;
    if (e.isMimic && this.humanLooking(e)) e.cover = e.coverMax = LURK.body;
    // Street habits come from their own stream, the same table for innocents and disguises.
    // The tutorial and the hub keep their figures where they were placed.
    if ((e.state === 'civ' || e.state === 'disguised') && this.mode !== 'tutorial' && this.mode !== 'hub') e.habit = rollHabit(this.rStreet);
    if (o.soldier) makeSoldier(e);
    if (base.flier) this.launch(e, o);
    if (o.elite) this.makeElite(e, o.elite);
    if (this.mode === PROLOGUE_MODE) prologueEnemy(e);
    if (this.mode === 'chapter') e.noDrop = true;
    if (e.group && this.groups[e.group]) this.groups[e.group].alive++;
    this.enemies.push(e);
    return e;
  }

  // A Shrike starts on a roost (o.perch), or rising out of the street where it was called up, or
  // already on the wing. It is never a disguise.
  launch(e, o) {
    e.flier = true; e.isMimic = true; e.orbit = this.rAi.chance(0.5) ? 1 : -1; e.vuln = 0;
    if (o.perch) { e.x = o.perch.x; e.z = o.perch.z; this.world.place(e); e.ay = o.perch.y; e.mode = 'perch'; e.perch = o.perch; e.state = 'hunt'; return; }
    if (e.state !== 'hunt') { e.state = 'hunt'; e.ay = this.bodyY(e); e.mode = 'takeoff'; return; }
    e.ay = this.bodyY(e) + FLY.alt + FLY.altSpan * 0.5; e.mode = 'circle';
  }
  // Air movement for a Shrike aloft: walls and closed doors stand as high as it flies, nothing
  // lower stops it, the step rule does not apply, and it keeps out of the Shelter's field.
  moveFlier(e, dx, dz, speed, dt) {
    const x0 = e.x, z0 = e.z;
    speed *= accessories.slowFactor(this,e);
    this.stepFlier(e, dx * speed * dt, dz * speed * dt);
    const moved = Math.hypot(e.x - x0, e.z - z0);
    e.blocked = moved < speed * dt * 0.35 ? (e.blocked || 0) + dt : 0;
    e.moving = true;
    e.animT += dt * speed * 2.2;
  }
  // A landing dive may approach its marked floor all the way to contact.
  stepFlier(e, dx, dz, landingY) {
    const w = this.world, x0 = e.x, z0 = e.z, r = e.r * 0.8;
    e.x += dx; e.z += dz;
    for (let iter = 0; iter < 2; iter++) {
      for (let zi = Math.floor(e.z - r); zi <= Math.floor(e.z + r); zi++) {
        for (let xi = Math.floor(e.x - r); xi <= Math.floor(e.x + r); xi++) {
          if (!(w.cell(xi, zi) & 1)) continue;
          const nx = clamp(e.x, xi, xi + 1), nz = clamp(e.z, zi, zi + 1), ox = e.x - nx, oz = e.z - nz, d2 = ox * ox + oz * oz;
          if (d2 >= r * r) continue;
          const d = Math.sqrt(d2) || 1e-4;
          e.x = nx + ox / d * r; e.z = nz + oz / d * r;
        }
      }
    }
    // Ground that stands as high as it flies is a wall to it too; the Shelter's field is out of bounds.
    if (crossesShelter(this, x0, z0, e.x, e.z) || w.floorAt(e.x, e.z) > Math.max(e.ay - 0.8, Math.min(e.ay, landingY ?? -Infinity))) { e.x = x0; e.z = z0; }
    w.place(e);
    if (e.ay < e.fy) e.ay = e.fy;
    return Math.hypot(e.x - x0 - dx, e.z - z0 - dz) < 1e-6;
  }
  // The first Shrike that takes wing near the operator gets one line on the relay.
  shrikeSeen() {
    if (this.shrikeTold || this.mode !== 'raid') return;
    this.shrikeTold = true;
    this.relay('Relay: Shrikes on the wing. Watch the ground: one lands where its shadow grows.');
  }
  // Roosts (doc 33): from the Hot zone on, after three minutes under pressure, the director seats
  // a Shrike or two on roosts 24 to 50 m out (start values).
  roost(room = 2) {
    const p = this.player, w = this.world, n = w.n;
    let alive = 0;
    for (const e of this.enemies) if (!e.dead && e.kind === 'shrike') alive++;
    if (alive >= 3 || !w.perches || !w.perches.length) return 0;
    const bx = clamp(Math.floor(p.x / 100), 0, n - 1), bz = clamp(Math.floor(p.z / 100), 0, n - 1), cands = [];
    for (let z = Math.max(0, bz - 1); z <= Math.min(n - 1, bz + 1); z++) {
      for (let x = Math.max(0, bx - 1); x <= Math.min(n - 1, bx + 1); x++) {
        for (const k of w.blocks[z * n + x].perches) {
          const d = dist(k.x, k.z, p.x, p.z);
          if (d >= 24 && d <= 50 && w.zoneAt(k.x, k.z) >= 3 && !this.enemies.some((e) => !e.dead && e.perch === k)) cands.push(k);
        }
      }
    }
    let made = 0;
    const want = Math.min(room, cands.length, 3 - alive, this.rSpawn.chance(0.5) ? 2 : 1);
    for (let i = 0; i < want; i++) {
      const k = cands.splice(this.rSpawn.int(cands.length), 1)[0];
      const elite = this.rSpawn.chance(this.eliteShare(w.zoneAt(k.x, k.z), k) * 0.5) ? this.rollAffixes(false, k) : null;
      this.spawnEnemy('shrike', k.x, k.z, { perch: k, elite }).fromWave = true;
      made++;
    }
    return made;
  }

  rollAffixes(two = false, at = this.player, pressure = 0) {
    const zone = this.world.zoneAt(at.x, at.z), sector = this.sectorLevel(at.x, at.z);
    // Guaranteed second in Hot and Core. Fractional pressure is the chance of one more
    // distinct affix; higher pressure never reduces the count for the same roll.
    const weight = pressure + (zone >= 3 ? 1 : 0) + (zone === 4 ? 0.35 : 0) + (sector >= 3 ? 0.4 : 0) + (this.nl >= 0.5 ? 0.5 : 0);
    const extra = Math.floor(weight) + (this.rSpawn.chance(weight % 1) ? 1 : 0);
    const n = Math.min(3, Math.max(two ? 2 : 1, 1 + extra));
    return this.rSpawn.shuffle(AFFIX_IDS.slice()).slice(0, n);
  }
  makeElite(e, affixes) {
    e.elite = affixes;
    e.maxHp *= ELITE_HP; e.hp *= ELITE_HP; e.dmg *= ELITE_DMG; e.xp *= 4; e.credits *= 4;
    if (!this.humanLooking(e)) { e.scale = 1.25; e.r *= 1.2; }
    if (affixes.includes('armored')) e.plate = e.maxHp * 0.2;
    e.affT = this.rAi.range(2, 5); e.hiveT = e.affT;
  }
  // at: where the body will stand. The higher the floor, the likelier an elite: a full climb
  // of a core tower weighs what a full night does (start, a tuning guess; no new cap).
  eliteShare(zone, at = null) {
    return ZONES[zone].elite + 0.12 * this.nl + this.T.elite + (lateStreet(this) ? 0.10 : 0) + (at ? ELITE_CLIMB * climbShare(this.world, at.x, at.z) : 0);
  }

  spawnPack(cx, cz, kinds, o = {}) {
    const out = [];
    for (const k of kinds) {
      const spot = this.world.randomFree(this.rSpawn, cx, cz, 0, o.spread ?? 5, 0.7) || { x: cx, z: cz };
      const guaranteed = o.elite && out.length === 0;
      const share = this.eliteShare(this.world.zoneAt(spot.x, spot.z), spot) * (this.sectorLevel(spot.x, spot.z) >= 3 ? OPS.ELITE_L3 : 1);
      let elite = null;
      if (ELITE_KINDS.has(k) && (guaranteed || (!o.noElite && this.rSpawn.chance(share)))) {
        elite = guaranteed && Array.isArray(o.elite) ? o.elite : this.rollAffixes(guaranteed && o.twoAffixes, spot);
      }
      const e = this.spawnEnemy(k, spot.x, spot.z, { state: o.state || 'revealing', elite, group: o.group });
      if (e.state === 'revealing') e.revealT = 0.6;
      out.push(e);
    }
    return out;
  }
  // A wave that arrives from out of sight and hunts the player.
  spawnWave(count, o = {}) {
    const p = this.player, zone = ZONES[Math.max(1, this.world.zoneAt(p.x, p.z))];
    const kinds = [];
    for (let i = 0; i < count; i++) kinds.push(o.exact ? o.exact[i % o.exact.length] : this.rSpawn.pick(o.kinds || zone.mimics));
    const spot = this.hiddenSpot(o.near ? o.near.x : p.x, o.near ? o.near.z : p.z, o.rmin ?? 16, o.rmax ?? 30);
    return this.spawnPack(spot.x, spot.z, kinds, { state: 'hunt', ...o });
  }
  hiddenSpot(cx, cz, rmin, rmax) {
    const p = this.player;
    let fallback = null;
    for (let i = 0; i < 24; i++) {
      const s = this.world.randomFree(this.rSpawn, cx, cz, rmin, rmax, 0.8, 4);
      if (!s) continue;
      if (this.world.zoneAt(s.x, s.z) === 0 && this.mode === 'raid') continue;
      // A hunter that arrives must be able to walk to the operator (no sealed court, no terrace without a stair).
      if (!this.reachesPlayer(s.x, s.z)) continue;
      fallback = s;
      if (!this.world.hasLos(p.x, p.z, s.x, s.z)) return s;
    }
    // Up a tower nothing walks in from the street: they come up the stair or out of the far end.
    return fallback || stackSpot(this) || { x: cx, z: cz };
  }

  dropPickup(kind, x, z, data = {}) {
    const spot = this.world.isFree(x, z) ? { x, z } : (this.world.randomFree(this.rLoot, x, z, 0.5, 2.5, 0.3) || { x, z });
    const rarity = kind === 'gear' ? data.item.rarity : kind === 'case' ? data.floor : 0;
    const col = kind === 'med' ? [0.3, 1, 0.5] : kind === 'sample' ? [0.7, 0.4, 1] : kind === 'core' ? [1, 0.5, 0.2] : kind === 'loot' ? [0.75, 0.7, 0.6] : kind === 'pack' ? [1, 0.75, 0.35] : null;
    const k = { id: this.nextId++, kind, x: spot.x, z: spot.z, rarity, col, t: 0, ...data };
    if (kind === 'sample' || kind === 'core') k.item ??= this.resource(kind);
    if (kind === 'med') k.item ??= this.medkit();
    if (this.world.hasHeight) k.fy = this.world.floorAt(k.x, k.z);
    this.pickups.push(k);
    return k;
  }

  // XP shards merge with a nearby shard so a horde does not flood the pickup list.
  dropXp(x, z, amount) {
    const list = this.pickups;
    const H = this.world.hasHeight, fy = H ? this.world.floorAt(x, z) : 0;
    for (let i = list.length - 1, n = 0; i >= 0 && n < 24; i--, n++) {
      const k = list[i];
      if (k.kind === 'xp' && Math.abs(k.x - x) < 1.2 && Math.abs(k.z - z) < 1.2 && (!H || k.fy === fy)) { k.amount += amount; return; }
    }
    if (list.length > 500) { this.addXp(amount); return; }
    const k = { id: this.nextId++, kind: 'xp', x, z, amount, rarity: 0, col: [0.35, 0.9, 1.0], t: 0 };
    if (H) k.fy = fy;
    list.push(k);
  }

  addArea(a) {
    const area = { ...delivery(this), id: this.nextId++, t: 0, tick: 0, owner: 'player', dps: 0, col: [1, 1, 1], ...a };
    if (area.owner !== 'player') { area.origin=null; area.copy=false; }
    for (const fn of ['onTick','onPulse','end','step']) if (area[fn]) area[fn]=bindDelivery(this,area,area[fn]);
    if (this.world.hasHeight && area.fy === undefined) area.fy = area.follow ? this.bodyY(area.follow) : this.world.floorAt(area.x, area.z);
    if (a.source==='Spit pool' || a.source==='Blazing trail') this.onPresentation?.(a.source==='Spit pool'?'spitter.pool':'elite.trail',a.src,area);
    this.areas.push(area);
    return area;
  }
  addSummon(kind, x, z, life, shot = SUMMON_SHOTS[kind], o = {}) {
    const p = this.player;
    if(kind!=='sentry')return null;
    const s = { ...delivery(this), id: this.nextId++, kind, x, z, face: o.lane ?? p.face, t: o.post ? life : life * p.summonDur,
      cd: 0.3, buffT: 0, shot, pow: o.pow ?? 1, post: !!o.post,
      lane: o.lane ?? (kind === 'sentry' ? p.face : null) };
    if (o.post) {
      const k = CLASSES.summoner.skills[1].params;
      Object.assign(s, { hp: k.hp, maxHp: k.hp, t: Math.min(s.t, k.duration), r: 0.5, fired: -Infinity });
    }
    if (this.world.hasHeight) s.fy = this.world.floorAt(x, z);
    this.summons.push(s);
    // Summon cap of 6: the oldest retires (doc 18, 18-A-03). Paid posts keep their own two slots.
    while (this.summons.length > SUMMON_CAP) {
      const i = this.summons.findIndex((k) => !k.post);
      if (i < 0) break;
      this.removeSummon(this.summons[i]);
    }
    return s;
  }
  removeSummon(s) {
    const i = this.summons.indexOf(s);
    s.dead = true;
    if (i >= 0) this.summons.splice(i, 1);
    this.emit({ t: 'pickup', x: s.x, z: s.z, col: [0.6, 0.6, 0.7] });
  }
  // Acquisition and Order coverage use the same muzzle, lane, elevation and cover.
  summonLine(s, e, lane = s.lane) {
    const y = this.summonGunY(s), dx = e.x - s.x, dz = e.z - s.z, dy = this.aimHeightOf(e) - y;
    const bearing = Math.atan2(dz, dx), length = Math.hypot(dx, dy, dz);
    if (length >= s.shot.shotRange || (lane !== null && Math.abs(angleDiff(lane, bearing)) > s.shot.halfArc)) return null;
    const angle = clampElevation(Math.atan2(dy, Math.hypot(dx, dz))), reach = length * Math.cos(angle);
    const vx = reach * Math.cos(bearing), vy = length * Math.sin(angle), vz = reach * Math.sin(bearing);
    const [bottom, top] = this.bodySpan(e), end = bodyEntry(s.x, y, s.z, vx, vy, vz, e, e.r, bottom, top, 0, 1);
    if (!Number.isFinite(end) || gunRaycast(this.world, s.x, s.z, s.x + vx * end, s.z + vz * end, y, y + vy * end) < 1) return null;
    return { y, vx, vy, vz, end };
  }
  damagePost(s, amount) {
    if (s.dead || !s.post || s.kind === 'double') return;
    s.hp = Math.max(0, s.hp - amount);
    if (s.hp <= 0) this.removeSummon(s);
  }
  hitPosts(x, z, r, damage, inside = null) {
    for (let i = this.summons.length - 1; i >= 0; i--) {
      const gun = this.summons[i];
      if (gun.post && dist(x,z,gun.x,gun.z) <= r + gun.r * 0.5 && this.sameLevel({x,z},gun) && (!inside || inside(gun))) this.damagePost(gun,damage);
    }
  }
  choosePost(e, operatorDistance) {
    let best = null, limit = 12;
    for (const gun of this.summons) {
      if (!gun.post || this.time - gun.fired > 2) continue;
      const d = Math.hypot(e.x-gun.x,e.z-gun.z,this.bodyY(e)-this.bodyY(gun));
      if (d > limit || (e.operatorLos && d > operatorDistance + 3)) continue;
      if (this.world.raycast(e.x,e.z,gun.x,gun.z,this.aimHeightOf(e),this.summonGunY(gun),true,LOW_TOP) < 1) continue;
      if (MELEE.has(e.kind) && !clearRoute(this.world, e, gun.x, gun.z, e.r * 0.8)) continue;
      best = gun; limit = d;
    }
    return best;
  }
  // Small street hostiles go for a real soldier nearer than the operator (within LURK.aggro).
  // An impostor in the same uniform is one of theirs: it is never chosen.
  chooseSoldier(e, operatorDistance) {
    if (!SMALL.has(e.kind) || !this.soldiers?.length) return null;
    let best = null, limit = Math.min(LURK.aggro, operatorDistance);
    for (const s of this.soldiers) {
      if (s.dead || s.isMimic || !this.humanLooking(s) || !this.sameLevel(e, s)) continue;
      const d = dist(e.x, e.z, s.x, s.z);
      if (d < limit) { best = s; limit = d; }
    }
    return best;
  }
  // A blow from a monster on a real soldier. It is no civilian kill: nobody pays a fine for it.
  hurtSoldier(s, amount) {
    if (s.dead || !s.soldier || s.isMimic) return false;
    s.hp -= floorDamage(s, amount); s.hitFlash = 0.15;
    if (s.hp > 0) return true;
    s.dead = true; s.fallen = true;
    this.emit({ t: 'kill', x: s.x, z: s.z, col: [0.7, 0.1, 0.1], body: { id: s.id, kind: 'civ', face: s.face, scale: 1, look: s.look, animT: s.animT, r: s.r } });
    this.toast('A soldier fell', '#ff987c', 'warning');
    return true;
  }
  summonCovers(s, e) { return !!this.summonLine(s, e); }
  sentryCovers(e) { return this.summons.some((s) => s.kind === 'sentry' && this.summonCovers(s, e)); }
  // Loud events raise Awareness on nearby disguised Mimics and scare civilians.
  noise(x, z, r) {
    if (hasCurse(this, 'loud')) r *= 1.5;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d2 = (e.x - x) * (e.x - x) + (e.z - z) * (e.z - z);
      if (d2 > r * r) continue;
      if (e.state === 'civ') frighten(this, e); else if ((e.state === 'disguised' || e.state === 'suspicious') && e.noiseT <= 0) { e.aware = Math.min(1, e.aware + 0.34); e.noiseT = 1.2; }
      else if (e.mode === 'perch') e.woken = true; // gunfire under a roost puts it up
    }
  }

  // Snapshot the engagement at the contact's own position and the current raid pressure.
  // Existing natural/scan affixes survive: later pressure may add affixes, never replace one.
  engageLurker(e) {
    if (e.alertAt !== undefined) return;
    alertLurker(this, e);
    const share = e.hp / e.maxHp, base = ENEMIES[e.kind], { hpMul, dmgMul } = this.scaleAt(e.kind, e.x, e.z);
    const plateShare = e.plate / e.maxHp;
    e.maxHp = base.hp * hpMul * (e.elite ? ELITE_HP : 1); e.hp = share * e.maxHp;
    e.dmg = base.dmg * dmgMul * (e.elite ? ELITE_DMG : 1);
    e.lurkerAffixes = this.rollAffixes(false, e, Math.min(2, this.threat.heat / 8));
    if (e.elite) {
      e.elite = e.elite.slice();
      const armored = e.elite.includes('armored');
      for (const a of e.lurkerAffixes) if (e.elite.length < e.lurkerAffixes.length && !e.elite.includes(a)) e.elite.push(a);
      e.plate = (armored ? plateShare : e.elite.includes('armored') ? 0.2 : 0) * e.maxHp;
    }
  }
  armLurker(e) { if (!e.elite) this.makeElite(e, e.lurkerAffixes); }

  reveal(e, fast = false) {
    if (!e.isMimic || (e.state !== 'disguised' && e.state !== 'suspicious' && e.state !== 'flee')) return;
    e.state = 'revealing';
    e.wasDisguised = true;
    e.revealT = fast ? 0.35 : 1.0;
    e.aware = 1;
    e.refuge = null; e.fleeT = 0; e.tellT = 0; e.stamp = null; e.traceT = 0;
    e.escortUntil = 0; e.escortDone = true; e.target = null; e.knot = null;
    // A lurker comes out as an elite of this zone and hour, not of the moment it was rolled.
    if (e.lurker) {
      this.engageLurker(e);
      this.armLurker(e);
      e.lurkT = 0;
    }
    // The coat drops: the creature's own reach, and an elite's larger frame.
    e.r = ENEMIES[e.kind].r * (e.elite ? 1.2 : 1);
    if (e.elite) e.scale = 1.25;
    this.emit({ t: 'reveal', x: e.x, z: e.z });
    this.sfx('reveal', e.x, e.z);
    // Shared alarm: nearby Mimics gain partial Awareness (doc 03, section 1).
    for (const o of this.enemies) {
      if (o === e || o.dead || (o.state !== 'disguised' && o.state !== 'suspicious')) continue;
      if (dist(o.x, o.z, e.x, e.z) < 10) o.aware += 0.3;
    }
  }

  // ---- main step ----
  step(dt, input = NO_INPUT) {
    if (this.over) return;
    if (this.choice) { if (this.autoPick) this.pickChoice(0); else return; }
    if(this.choice)return;
    this.time += dt;
    this.updateClock(dt);
    if (this.over) return;
    accessories.updateAccessories(this,dt);
    updateCabinPose(this, input);
    updateTraffic(this, dt);
    this.updatePlayer(dt, input);
    updateStacks(this);
    this.useSkills(dt, input);
    this.fieldT -= dt;
    if (this.fieldT <= 0) { this.fieldT = 0.2; this.computeField(); }
    if (this.mode === 'raid' && !this.quiet) this.updatePassage();
    this.updateEnemies(dt);
    if (this.mode !== 'chapter' && (this.hintT = (this.hintT ?? 1) - dt) <= 0) { this.hintT = 1; scanHint(this); }
    updateDoors(this, dt);
    this.updateProjectiles(dt);
    if (this.wing || this.bombs?.length) tickFlight(this);
    this.updateAreas(dt);
    this.updateSummons(dt);
    this.updatePickups(dt);
    this.updateFragments(dt);
    this.updateDots(dt);
    // Ending an encounter from a callback can retire the whole active queue.
    const timers = this.timers;
    for (let i = timers.length - 1; i >= 0 && timers === this.timers; i--) {
      const tm = timers[i];
      tm.t -= dt;
      if (tm.t <= 0) { timers.splice(i, 1); tm.fn(); }
    }
    if (this.approach) updateApproach(this);
    else {
      if (this.mode === 'raid') this.updateDirector(dt);
      if (!this.mainline?.gating) updateComms(this, dt);
    }
    if (this.mainline) updateMainline(this, dt);
    updateFieldNotes(this);
    this.updateInteract(dt, input);
    if (this.boss) updateBoss(this, dt);
    if (this.practice) this.practice.tick(this, dt);
    if (this.script) this.script.update(this, dt, input);
    if (!this.approach) {
      const quiet = this.quiet;
      if (!quiet) { updateJobs(this, dt); updateSpindles(this, dt); }
      updateEvents(this, dt);
      if (!quiet) updateClerk(this, dt, input);
    }
    updateOrders(this, dt);
    updateRoute(this, dt);
    if (this.scanFx) this.scanFx.t += dt;
    accessories.flushAccessories(this);
    // Sweep the dead.
    if (this.enemies.length && (this.sweep = (this.sweep || 0) + 1) % 30 === 0) this.enemies = this.enemies.filter((e) => !e.dead);
  }

  updateClock(dt) {
    if (this.chapter) {
      const night = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.62, 0.72, 0.8, 0.8][this.chapter.ctx.step - 1];
      this.nl += clamp(night - this.nl, -dt / 60, dt / 60);
      this.clock = CLOCK_START + this.nl * CLOCK_HOURS;
      return;
    }
    if (this.mode !== 'raid') return;
    this.raidTime += dt * this.clockScale;
    this.nl = clamp(this.raidTime / RAID_SECONDS, 0, 1);
    this.clock = CLOCK_START + this.nl * CLOCK_HOURS;
    let band = 0;
    for (let i = 0; i < BANDS.length; i++) if (this.clock >= BANDS[i].from) band = i;
    if (band !== this.band) {
      this.band = band;
      const p = this.player, ex = this.nearestExtraction();
      this.banner(BANDS[band].name.toUpperCase(), 'Mimics grow stronger. Drops improve.', '#ffb86a');
      // Decision gates at 22:30 and 00:30: facts only, no advice (doc 19, section 4).
      if (band >= 2) this.relay(message('Relay: Carrying {value} value. Exit bonus x{bonus}. Nearest exit {distance} m.', {
        value: this.carryValue(), bonus: (0.05 * this.zmax + 0.25 * this.nl).toFixed(2), distance: Math.round(dist(p.x, p.z, ex.x, ex.z)),
      }));
      this.sfx('banner');
    }
    if (this.raidTime >= RAID_SECONDS) {
      this.banner('CURFEW', 'Command has cut the link.', '#ff5a5a');
      this.finish('curfew');
    }
  }

  nearestExtraction(boardable = false) {
    const p = this.player;
    let best = null, bd = Infinity;
    for (const e of this.world.extractions) {
      if (!e || !this.poi[e.id].known || (boardable && !exitInfo(this,e).open)) continue;
      const d = dist(p.x, p.z, e.x, e.z);
      if (d < bd) { bd = d; best = e; }
    }
    return best || (boardable ? null : this.world.extractions[0]);
  }

  // ---- player ----
  updatePlayer(dt, input) {
    const p = this.player, w = this.world;
    if (p.trafficT > 0) p.trafficT = Math.max(0, p.trafficT - dt);
    let expired = 0;
    for (const k in p.cd) if (p.cd[k] > 0) {
      p.cd[k] = Math.max(0, p.cd[k] - dt * (k === 'm1' ? m1CooldownRate(this) : 1));
      // Only this countdown can own a natural expiry. A direct refund to zero never crosses it.
      if (!p.cd[k] && k !== 'm1' && p.cdMax[k] >= 3) expired |= skillButtons[k];
    }
    p.iframes = Math.max(0, p.iframes - dt); p.hurtT = Math.max(0, p.hurtT - dt); p.dodgeT = Math.max(0, p.dodgeT - dt);
    p.swingT = Math.max(0, p.swingT - dt); p.slowT = Math.max(0, p.slowT - dt); p.comboT = Math.max(0, p.comboT - dt);
    if (p.comboT <= 0) p.combo = 0;
    if (!p.hidden) p.face = Math.atan2(input.aimZ - p.z, input.aimX - p.x);
    // Slows never multiply each other: the strongest one applies (acid 0.6, venom 0.7, a lurker's sap 0.8).
    if (p.webT > 0) p.webT = Math.max(0, p.webT - dt);
    if (p.vNumbT > 0) p.vNumbT = Math.max(0, p.vNumbT - dt);
    if (p.sapT > 0) p.sapT = Math.max(0, p.sapT - dt);
    let speed = (p.webT > 0 ? 0 : p.speed) * p.loadMul * Math.min(p.slowT > 0 ? 0.6 : 1, p.sapT > 0 ? 0.8 : 1, p.vSlowT > 0 ? 0.7 : 1) * (p.channel ? p.channel.moveMul : 1);
    const x0 = p.x, z0 = p.z;
    let walking = false;
    if (p.shove && (this.driving || p.air)) p.shove = null; // Ground contact cannot resume after a ride or fall.
    const wasDash = p.dash, shoved=p.shove;
    if (this.driving) drive(this, dt, this.driving.autodrive ? guideControls(this) : input);
    else if (p.air) {
      const a = p.air;
      a.speed = Math.min(a.speed + FALL_KIT.gravity * dt, a.reeled ? FALL_KIT.reelSpeed : Infinity);
      p.fy = Math.max(a.ground, p.fy - a.speed * dt);
      if (!input.interact) a.release = false;
      if (p.fy <= a.ground) { this.fall(a.m); p.air = null; }
    } else {
      this.movePlayer(dt, input, speed);
      walking = !wasDash && p.moving;
      if (!shoved && !p.air && (walking || wasDash)) {
        const dx=p.x-x0, dz=p.z-z0, distance=Math.hypot(dx,dz);
        if (distance>0) {
          this.runeEvent(wasDash?'surge':'walk',{origin:wasDash?.origin,first:wasDash && !wasDash.runeMoved,
            distance,speed:distance/dt,angle:Math.atan2(dz,dx),start:{x:x0,z:z0},point:{x:p.x,z:p.z,fy:this.bodyY(p)}});
          if(wasDash) wasDash.runeMoved=true;
        }
      }
    }
    // Sealed boss arena.
    const A = this.bossArena;
    if (A && A.sealed) arenaClamp(A, p, 0.6);
    if (p.classId === 'summoner' && !p.dead) fieldIncome(this, dt, walking && !p.fell ? Math.min(speed * dt, dist(x0,z0,p.x,p.z)) : 0);
    if (p.moving) p.animT += dt * 11;
    // Regen, barrier, medkit. Hardlight regrows to its cap; granted barrier runs out on its own
    // timer, so having no Hardlight must not wipe it.
    if (p.regen > 0) this.heal(p.regen * dt, 'Gear regeneration');
    if (p.barrierMax > 0) {
      p.barrierT -= dt;
      if (p.barrierT <= 0 && p.barrier < p.barrierMax) p.barrier = Math.min(p.barrierMax, p.barrier + p.barrierMax * dt * 0.5);
    }
    if (p.shieldT > 0 && (p.shieldT -= dt) <= 0) { p.shieldT = 0; p.shield = 0; }
    // The Matron's venom: the drain ticks on its own and is never raised by the susceptibility.
    if (p.vDrainT > 0) {
      this.drain(p.vDrain * VENOM_DRAIN * dt, p.drainSource || 'Venom drain');
      if ((p.vDrainT -= dt) <= 0) { p.vDrainT = 0; p.vDrain = 0; }
    }
    if (p.vSlowT > 0) p.vSlowT = Math.max(0, p.vSlowT - dt);
    if (p.vSusT > 0) p.vSusT = Math.max(0, p.vSusT - dt);
    if (p.medT > 0) {
      const step = Math.min(dt, p.medT);
      p.medT -= step;
      this.heal(p.medRate * step, p.medSource);
    }
    if (input.quick1) this.useMedkit();
    if (!this.driving && input.scan && !this.scanHeld) this.doScan();
    this.scanHeld = !!input.scan;
    // Class resources: momentum ebbs after 2 s without a hit.
    const B = CLASS_RESOURCE.blade;
    if (p.momentum > 0 && this.time - p.momT > B.decayDelay) p.momentum = Math.max(0, p.momentum - B.decay * dt);
    // Zone tracking and banners (doc 17, minimap marking).
    const z = this.world.zoneAt(p.x, p.z);
    if (z !== this.zone) {
      this.zone = z;
      const Z = ZONES[z];
      if (this.mode === 'raid') {
        const title = message('{zone}: {name}', { zone: message(Z.label), name: message(Z.name.toUpperCase()) });
        const sub = z === 0 ? 'No Mimics inside the Shelter.' : message('Health x{hp}  Damage x{damage}  Loot x{loot}', {
          hp: Z.hp.toFixed(1), damage: Z.dmg.toFixed(2), loot: Z.loot.toFixed(1),
        });
        this.banner(title, sub, Z.css);
        this.sfx('zone');
      }
    }
    this.zmax = Math.max(this.zmax, z);
    if (expired && !p.dead && !p.hidden && !p.air && !this.driving && !this.cutscene) {
      for (const slot of ['m2', 's', 'r']) {
        if (!(expired & skillButtons[slot]) || !skillResourcePresent(this, slot)) continue;
        if (this.locks?.[{m2:'m2', s:'dodge', r:'ult'}[slot]] || p.dash ||
            (slot === 's' ? p.webT > 0 || p.chain?.target : p.channel) ||
            (slot === 'r' && launchBlocked(this))) continue;
        this.emit({ t:'skillReady', slot });
        if (slot === 'r') this.sfx('skillReady');
      }
    }
  }

  movePlayer(dt, input, speed) {
    const p = this.player, dash = p.dash, collision = dash?.trunkView ?? this.world;
    let walkLength = 0;
    if (dash) p.moving = true;
    else if (!p.hidden) {
      const l = Math.hypot(input.mx, input.mz);
      if (l > 0.05 && !p.chain?.target) {
        walkLength = Math.max(1, l);
        p.lastMx = input.mx / l; p.lastMz = input.mz / l;
        p.moving = true;
      } else p.moving = false;
    }
    if (p.moving || p.dash) p.stillT = 0;
    else if (!p.hidden) p.stillT = (p.stillT || 0) + dt;
    // Resolve simultaneous loads on the same clock. A foot plant halfway
    // through a long frame must fire before the remaining shove travels.
    let remaining = dt;
    do {
      const active = p.dash, shove = p.shove;
      let step = Math.min(remaining, active?.t ?? Infinity);
      if (shove) for (const m of shove) step = Math.min(step, m.drive || m.left);
      const stride = walkLength ? speed * step / walkLength : 0;
      let dx = stride ? input.mx * stride : 0, dz = stride ? input.mz * stride : 0;
      const travel = (x, z) => { dx += x; dz += z; };
      if (active) advanceBurst(active, step, travel);
      if (shove) {
        for (const m of shove) {
          const d = advanceContact(m, step);
          travel(m.ux * d, m.uz * d);
        }
        p.shove = shove.filter(m => m.left > 0);
        if (!p.shove.length) p.shove = null;
      }
      const strideLimit = shove ? Math.min(0.25, p.r) : active ? p.r : Infinity;
      const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / strideLimit));
      for (let i = 0; i < n; i++) {
        if (!this.stepPlayerGround(dx / n, dz / n, input, active ? collision : this.world)) return;
        active?.onStep?.();
        if (this.over) return;
      }
      if (active && !active.t) { p.dash = null; active.onEnd?.(); }
      remaining -= step;
    } while (remaining > 1e-10);
  }

  stepPlayerGround(dx, dz, input, collision) {
    const p = this.player, w = this.world, x = p.x, z = p.z, sillCell = p.fc;
    p.x += dx; p.z += dz;
    if (this.bossArena?.sealed) arenaClamp(this.bossArena, p, 0.6);
    if (w.prologueData) resolveTrunkStep(w, p, x, z, collision); else w.resolveCircle(p, p.r);
    if (!(p.fell > 0)) return true;
    const sx = sillCell % w.size, sz = Math.floor(sillCell / w.size), lx = Math.floor(p.x), lz = Math.floor(p.z);
    p.air = { m: p.fell, ground: p.fy, speed: 0, reeled: false, release: !!input.interact,
      hookX: sx + 0.5 + 0.51 * Math.sign(lx - sx), hookZ: sz + 0.5 + 0.51 * Math.sign(lz - sz) };
    // Clear the lip before descending vertically into the landing cell.
    p.x = clamp(p.x, lx + p.r, lx + 1 - p.r);
    p.z = clamp(p.z, lz + p.r, lz + 1 - p.r);
    p.fy += p.fell; p.shove = p.dash = p.chain = null; p.breakChain = false; p.moving = false;
    return false;
  }

  startDash(dx, dz, distance, time, iframes, onEnd = null, onStep = null) {
    const p = this.player, cause = delivery(this);
    p.dash = Object.assign(launchBurst(dx, dz, distance, time), cause, { x0: p.x, z0: p.z, fy0: this.bodyY(p), onEnd: bindDelivery(this,cause,onEnd), onStep: bindDelivery(this,cause,onStep) });
    p.iframes = Math.max(p.iframes, iframes);
    p.dodgeT = time;
    this.sfx('dash');
  }
  dodgeDir(input) {
    const p = this.player, l = Math.hypot(input.mx, input.mz);
    if (l > 0.1) return [input.mx / l, input.mz / l];
    return [Math.cos(p.face), Math.sin(p.face)];
  }

  denySkill(slot, blocked = false, cdBudget = earlyWindow) {
    const cd = this.player.cd[slot], funded = skillResourcePresent(this, slot);
    const early = cd <= cdBudget + 1e-12 && funded && !(slot === 'r' && launchBlocked(this, earlyWindow));
    const why = blocked ? 'blocked' : cd > 0 ? (early ? 'early' : 'cooling') : funded ? 'blocked' : 'empty';
    this.emit({ t:'skillDenied', slot, why });
    this.sfx('skillDenied');
  }

  useSkills(dt, input) {
    const p = this.player;
    // Observe sampled edges separately from gameplay's M2/ultimate latches. A denial never
    // consumes, delays or repeats a cast, even when a key stays down across recovery.
    const down = buttonMask(input);
    let fresh = down & ~this.skillButtonsDown;
    // Shift can replay after release, or be pressed again without a sampled up step.
    // Only the receipt uses that edge; locks and cast admission still own input.dodge.
    if (input.dodge && input.dodgePressed !== undefined) {
      fresh = input.dodgePressed ? fresh | skillButtons.s : fresh & ~skillButtons.s;
    }
    this.skillButtonsDown = down;
    const unavailable = p.dead || this.driving || p.air;
    if (fresh && (unavailable || p.hidden)) {
      for (const [slot, bit] of Object.entries(skillButtons)) if (fresh & bit) this.denySkill(slot, true);
    }
    if (unavailable) return;
    const launchPress = input.ult && !this.ultDown;
    this.ultDown = !!input.ult;
    const press = !!input.m2 && !this.m2Down;
    this.m2Down = !!input.m2;
    this.lastInput = input;
    if (p.channel) tickBarrage(this, p, dt);
    if (p.hidden) return;
    if (p.classId === 'blade') {
      if (input.dodge && p.cd.s <= 0 && p.chain) p.breakChain = true;
      tickBlade(this,p);
    }
    if ((input.dodge || p.breakChain) && !(p.webT > 0) && p.cd.s <= 0 && !p.dash && !p.chain?.target) {
      // The slash faces its target. A buffered escape still follows the operator's current aim.
      if (p.breakChain) p.face = Math.atan2(input.aimZ - p.z, input.aimX - p.x);
      p.breakChain = false; castSkill(this, 's', input);
      if (this.world.prologueData && p.dash && this.skillBuild.slots.s.behavior === 'tacticalRoll') p.dash.trunkView = rollCollision(this, p.dash);
      this.emit({ t: 'skill', slot: 's' });
    } else if (input.dodge && (fresh & skillButtons.s) && !p.breakChain) this.denySkill('s', p.webT > 0 || p.dash || p.chain?.target);
    if (p.dash) {
      if (fresh) for (const [slot, key] of [['r','ult'], ['m2','m2'], ['m1','m1']]) {
        if (input[key] && (fresh & skillButtons[slot])) this.denySkill(slot, true);
      }
      return;
    }
    if (input.ult && (p.classId !== 'summoner' || launchPress)) {
      let cast = false;
      if (p.cd.r <= 0 && !p.channel) {
        this.powerMul = 1; cast = castSkill(this, 'r', input) !== false;
        if (cast) this.emit({ t:'skill', slot:'r' });
      }
      if (!cast && (fresh & skillButtons.r)) this.denySkill('r', !!p.channel);
    }
    if (input.m2) {
      let cast = false;
      if (!p.channel && (press || (p.classId !== 'blade' && p.classId !== 'summoner'))) {
        if (p.cd.m2 <= 0) {
          cast = this.castM2(input);
          if (cast) this.emit({ t:'skill', slot:'m2' });
        } else if (press && p.classId === 'rifleman' && p.cells > 0 && this.castM2(input, true)) {
          cast = true; this.emit({ t:'skill', slot:'m2', cell:true });
        }
      }
      if (!cast && (fresh & skillButtons.m2)) this.denySkill('m2', !!(p.channel || p.chain));
    }
    if (input.m1 && p.cd.m1 <= 0 && !p.channel && !p.chain?.target) { castSkill(this, 'm1', input); this.emit({ t: 'skill', slot: 'm1' }); }
    else if (input.m1 && (fresh & skillButtons.m1)) this.denySkill('m1', !!(p.channel || p.chain?.target), m1EarlyBudget(this, dt));
  }
  setCd(slot, seconds) {
    const p = this.player;
    if (hasCurse(this, 'sluggish') && (slot === 'm2' || slot === 's' || slot === 'r')) seconds *= 1.25;
    if (slot === 'r') p.ultFloorUntil = this.time + (p.classId === 'summoner' ? this.skillBuild.slots.r.params.duration + this.skillBuild.slots.r.params.absent : 10);
    p.cd[slot] = seconds;
    p.cdMax[slot] = seconds;
  }

  // Scan Pulse: traces Mimics through walls and opens a Resonance Link to each (doc 03).
  doScan() {
    if (this.driving) return false;
    const p = this.player;
    if (this.script?.onScan?.(this)) return true;
    if (p.cd.scan > 0) {
      // A spindle bearing is its own use of Scan and does not wait on the pulse.
      if (!this.chapter) startSweep(this);
      return false;
    }
    const tracer = this.asp.has('tracer');   // a longer trace, a slower next scan (doc 63)
    p.cd.scan = p.cdMax.scan = SCAN_COOLDOWN + (tracer ? 2 : 0);
    this.scanFx = { x: p.x, z: p.z, t: 0 };
    this.sfx('scan');
    if (this.chapter) { this.chapter.scan(); this.lastPulse = this.time; if (this.boss) { this.boss.scanned = true; scanWebs(this); } return true; }
    ordersOnScan(this);
    const keysLocated = locateKeysOnScan(this);
    startSweep(this); scanWebs(this);
    this.lastPulse = this.time;
    const scanned=[];
    const tally = { links: 0, humans: 0, promoted: 0, traces: 0 };
    for (const e of this.enemies) {
      if (e.dead || dist(e.x, e.z, p.x, p.z) > SCAN_RANGE) continue;
      // A uniform takes a longer trace (LURK.trace) for the real soldier and the impostor alike:
      // nothing is shown about either until it completes, and a single 4 s window is not enough.
      if (e.soldier && this.humanLooking(e) && e.decoyT === undefined) {
        if (!(e.traceT > 0)) { e.traceT = LURK.trace; e.traceTracer = tracer; }
        tally.traces++;
        continue;
      }
      if (this.isTarget(e)) scanned.push(e);
      this.scanMark(e, tracer, tally);
    }
    const { links, humans, promoted } = tally;
    const w = this.world, n = w.n, bx = Math.floor(p.x / 100), bz = Math.floor(p.z / 100);
    let hosts = 0;
    for (let z = Math.max(0, bz - 1); z <= Math.min(n - 1, bz + 1); z++) {
      for (let x = Math.max(0, bx - 1); x <= Math.min(n - 1, bx + 1); x++) {
        for (const c of w.blocks[z * n + x].containers) {
          const st = this.cont[c.id];
          if (st.host && !st.opened && !st.hostKnown && dist(c.x, c.z, p.x, p.z) <= SCAN_RANGE) { st.hostKnown = true; hosts++; }
        }
      }
    }
    this.runeEvent('scan',{targets:scanned,point:{x:p.x,z:p.z,fy:this.bodyY(p)}});
    this.emit({ t: 'scan', links, humans, hosts, promoted, keysLocated, traces: tally.traces });
    if (this.boss) this.boss.scanned = true;
    return true;
  }

  // What a completed trace tells about one body (doScan, or a soldier's longer trace).
  scanMark(e, tracer, n = { links: 0, humans: 0, promoted: 0 }) {
    const p = this.player;
    if (e.isMimic) {
      const contact = this.humanLooking(e) && !e.untargetable && e.decoyT === undefined;
      if (contact && e.alertAt === undefined) {
        this.engageLurker(e);
        e.reactAt = this.time + e.flip * (1 - 0.3 * this.nl) * p.flipMul;
      }
      // An outlined hostile Mimic can harden under its disguise; the pulse never breaks its cover.
      if (!e.elite && !e.untargetable && e.decoyT === undefined && ELITE_KINDS.has(e.kind) &&
          (this.isHostile(e) || e.state === 'disguised' || e.state === 'suspicious' || e.state === 'flee') && this.rSpawn.chance(SCAN_ELITE_CHANCE)) {
        this.makeElite(e, contact ? e.lurkerAffixes : this.rollAffixes(false, e)); n.promoted++;
      }
      // Only this sets the identity readout over a human-looking body (lurkers.js overhead).
      e.scanned = true;
      e.outlineT = SCAN_TIME + (tracer ? 4 : 0);
      if (contact && e === this.approach?.contact && this.world.zoneAt(p.x,p.z) !== 0) this.approach.read = true;
      if (contact) { e.linkT = SCAN_TIME; n.links++; }
      if (e.soldier) { e.escortUntil = 0; e.escortDone = true; e.target = null; }
    } else {
      e.humanT = SCAN_TIME; n.humans++;
      if (e.state === 'civ' && dist(e.x, e.z, p.x, p.z) <= LURK.approach) frighten(this, e, false);
    }
    return n;
  }

  // ---- enemies ----
  computeField() {
    const px = Math.floor(this.player.x), pz = Math.floor(this.player.z);
    this.fieldX0 = px - FIELD / 2; this.fieldZ0 = pz - FIELD / 2;
    this.field.fill(65535);
    this.floodField(this.field, this.fieldX0, this.fieldZ0, px, pz);
    this.hunterField = undefined;
  }
  floodField(F, x0, z0, px, pz) {
    const w = this.world, Q = this.fieldQ, S = w.size, G = w.grid;
    let head = 0, tail = 0;
    const start = (pz - z0) * FIELD + px - x0;
    F[start] = 0; Q[tail++] = start;
    // Closed doors carry the field: a pursuer walks up to one and shoves it open (doors.js).
    const W = this.driving ? DRIVER_FIELD : PASSABLE;
    if (w.hasHeight) {
      // The same search with the step rule, run from the operator backwards: a cell joins
      // when a hostile there could walk to the cell it was reached from, or drop to it off an
      // authored drop cell. Nothing climbs more than a step.
      const FL = w.floor, DR = w.drop;
      const ok = (from, to) => { const d = FL[to] - FL[from]; return (d <= STEP && d >= -STEP) || (d < 0 && DR[from] === 1); };
      while (head < tail) {
        const i = Q[head++], fx = i % FIELD, fz = (i / FIELD) | 0, d = F[i] + 1;
        const wx = fx + x0, wz = fz + z0, wi = wz * S + wx;
        if (fx > 0 && F[i - 1] === 65535 && wx - 1 >= 0 && W[G[wi - 1]] && ok(wi - 1, wi)) { F[i - 1] = d; Q[tail++] = i - 1; }
        if (fx < FIELD - 1 && F[i + 1] === 65535 && wx + 1 < S && W[G[wi + 1]] && ok(wi + 1, wi)) { F[i + 1] = d; Q[tail++] = i + 1; }
        if (fz > 0 && F[i - FIELD] === 65535 && wz - 1 >= 0 && W[G[wi - S]] && ok(wi - S, wi)) { F[i - FIELD] = d; Q[tail++] = i - FIELD; }
        if (fz < FIELD - 1 && F[i + FIELD] === 65535 && wz + 1 < S && W[G[wi + S]] && ok(wi + S, wi)) { F[i + FIELD] = d; Q[tail++] = i + FIELD; }
      }
      return;
    }
    while (head < tail) {
      const i = Q[head++], fx = i % FIELD, fz = (i / FIELD) | 0, d = F[i] + 1;
      const wx = fx + x0, wz = fz + z0;
      if (fx > 0 && F[i - 1] === 65535 && wx - 1 >= 0 && W[G[wz * S + wx - 1]]) { F[i - 1] = d; Q[tail++] = i - 1; }
      if (fx < FIELD - 1 && F[i + 1] === 65535 && wx + 1 < S && W[G[wz * S + wx + 1]]) { F[i + 1] = d; Q[tail++] = i + 1; }
      if (fz > 0 && F[i - FIELD] === 65535 && wz - 1 >= 0 && W[G[(wz - 1) * S + wx]]) { F[i - FIELD] = d; Q[tail++] = i - FIELD; }
      if (fz < FIELD - 1 && F[i + FIELD] === 65535 && wz + 1 < S && W[G[(wz + 1) * S + wx]]) { F[i + FIELD] = d; Q[tail++] = i + FIELD; }
    }
  }
  // Direction toward the player along the flow field. Writes into this.dir.
  chaseDir(e) {
    const hunter = this.mode === 'raid' && (e.state === 'hunt' || e.state === 'boss');
    if (hunter && this.hunterField === undefined) this.hunterField = shelterField(this, FIELD);
    const path = hunter && this.hunterField;
    const p = e.postTarget || this.player, F = path ? path.cells : this.field;
    const cx = Math.floor(e.x), cz = Math.floor(e.z);
    const fx = cx - (path ? path.x0 : this.fieldX0), fz = cz - (path ? path.z0 : this.fieldZ0);
    let dx = p.x - e.x, dz = p.z - e.z;
    const w = this.world, H = w.hasHeight;
    // Straight at the operator when in sight and close, unless the way is not level.
    const direct = (e.postTarget || e.los && dx * dx + dz * dz < 144 && (!H || w.walkLine(e.x, e.z, p.x, p.z))) &&
      (!hunter || w.zoneAt(p.x, p.z) === 0 || !crossesShelter(this, e.x, e.z, p.x, p.z));
    if (fx >= 1 && fz >= 1 && fx < FIELD - 1 && fz < FIELD - 1 && !direct) {
      const i = fz * FIELD + fx, S = w.size, wi = cz * S + cx;
      // With height a lower neighbour may sit beyond an edge this body cannot step down.
      const can = (ox, oz) => !H || w.stepOK(wi, wi + oz * S + ox, true);
      let best = F[i], bx = 0, bz = 0;
      for (let oz = -1; oz <= 1; oz++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (!ox && !oz) continue;
          const v = F[i + oz * FIELD + ox];
          if (v < best) {
            // Do not cut corners diagonally through walls.
            if (ox && oz && (F[i + ox] === 65535 || F[i + oz * FIELD] === 65535)) continue;
            if (H && (!can(ox, oz) || (ox && oz && (!can(ox, 0) || !can(0, oz))))) continue;
            best = v; bx = ox; bz = oz;
          }
        }
      }
      if (bx || bz) { dx = cx + bx + 0.5 - e.x; dz = cz + bz + 0.5 - e.z; }
    }
    const l = Math.hypot(dx, dz) || 1;
    this.dirX = dx / l; this.dirZ = dz / l;
  }
  // Ordinary steps, knockback and committed ground attacks share the same boundary.
  stepEnemy(e, dx, dz, radius = e.r * 0.8) {
    const x = e.x, z = e.z;
    e.x += dx; e.z += dz;
    this.world.resolveCircle(e, radius);
    if ((e.state !== 'hunt' && e.state !== 'boss') || !crossesShelter(this, x, z, e.x, e.z)) return true;
    e.x = x; e.z = z; this.world.place(e); e.fell = 0;
    return false;
  }
  moveEnemy(e, dx, dz, speed, dt, faceMove = true) {
    if (e.hordeWave === 'a' && e.age < 4) speed *= 0.4 + 0.15 * e.age;
    speed *= Math.min(e.st.slowT > 0 ? .6 : 1,accessories.slowFactor(this,e));
    if (!this.stepEnemy(e, dx * speed * dt, dz * speed * dt)) return;
    e.moving = true;
    e.animT += dt * speed * 2.2;
    if (faceMove) e.face += angleDiff(e.face, Math.atan2(dz, dx)) * Math.min(1, dt * 10);
  }

  updateEnemies(dt) {
    const p = this.player, w = this.world;
    let links = 0, passive = 0;
    // Attack tokens: count who is already winding up before anyone decides this frame.
    let attackers = 0, pouncers = 0, motes = 0, divers = 0;
    for (const e of this.enemies) {
      if (e.dead || e.state !== 'hunt') continue;
      // A Shrike holds its dive token from the flare to the landing.
      if (e.kind === 'shrike') { if (e.windupT > 0 || e.mode === 'dive') divers++; continue; }
      if (e.windupT > 0) { if (e.kind === 'mite') pouncers++; else if (e.kind === 'mote') motes++; else if (BRAWLERS.has(e.kind) || e.kind === 'brute' || e.kind === 'titan') attackers++; }
    }
    this.attackers = attackers; this.pouncers = pouncers; this.chargingMotes = motes; this.divers = divers;
    // Real soldiers on the street this frame, for chooseSoldier.
    this.soldiers = this.enemies.filter((s) => s.soldier && !s.isMimic && !s.dead);
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.dead) continue;
      e.age += dt;
      e.moving = false;
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.outlineT > 0) e.outlineT -= dt;
      if (e.humanT > 0) e.humanT -= dt;
      if (e.noiseT > 0) e.noiseT -= dt;
      const st = e.st;
      if (st.suppT > 0 && (st.suppT -= dt) <= 0) st.supp = 0;
      if (st.venomT > 0 && (st.venomT -= dt) <= 0) st.venom = 0;
      if (st.exposedT > 0) st.exposedT -= dt;
      if (st.markT > 0) st.markT -= dt;
      if (st.fray) { tickFray(this,e); if (e.dead) continue; }
      if (st.slowT > 0) st.slowT -= dt;
      if (st.plagueT > 0) st.plagueT -= dt;
      if (e.decoyT !== undefined && (e.decoyT -= dt) <= 0) { e.dead = true; this.emit({ t: 'blink', x: e.x, z: e.z }); continue; }
      if (e.contactMotions) accessories.stepContacts(this, e, dt);
      const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz);

      if (this.seenMonsters && d <= SCAN_RANGE && this.isHostile(e) && !this.seenMonsters.has(e.kind)
          && this.seesBody(p.x, p.z, this.aimHeightOf(p), e)) meetMonster(this, e);

      // A soldier's longer trace: lost out of range, read out when it completes.
      if (e.traceT > 0) {
        if (d > SCAN_RANGE * 1.3 || !this.humanLooking(e)) e.traceT = 0;
        else if ((e.traceT -= dt) <= 0) {
          e.traceT = 0; this.scanMark(e, e.traceTracer);
          this.toast(e.isMimic ? 'Trace complete: an impostor in uniform' : 'Trace complete: the soldier is human', e.isMimic ? '#ff8ac6' : '#b8c8d6', 'scan');
        }
      }
      if (e.linkT > 0) {
        e.linkT = d > SCAN_RANGE * 1.3 ? 0 : Math.max(0, e.linkT - dt);
        if (e.linkT > 0) { links++; e.aware = Math.min(1, e.aware + dt / (e.flip * (1 - 0.3 * this.nl) * p.flipMul)); }
      }
      switch (e.state) {
        case 'civ': case 'disguised': case 'suspicious': {
          if (e.isMimic) {
            // Passive sense: shimmer inside 12 m, no identification.
            e.shimmer = d < PASSIVE_RANGE ? 1 - d / PASSIVE_RANGE : 0;
            if (e.shimmer > 0) passive = Math.max(passive, e.shimmer);
            // An impostor in uniform walking with the operator is in on it: no rising awareness.
            if (e.linkT <= 0 && d < 5.5 && !p.dead && !(e.escortUntil > this.time)) {
              e.losT -= dt;
              if (e.losT <= 0) { e.losT = 0.25; e.los = w.hasLos(e.x, e.z, p.x, p.z); }
              if (e.los) e.aware = Math.min(1, e.aware + dt * 0.085);
            } else if (e.linkT <= 0) e.aware = Math.max(0, e.aware - dt * 0.05);
            e.state = e.aware > 0.55 ? 'suspicious' : 'disguised';
            // A lurker works the street while it still looks human (doc 64, Package 3).
            if (d > 140) { escapeLurker(this, e); break; }
            // A wounded disguise that has slipped out of sight is gone, and its wave rises.
            if (e.wounded && this.mode === 'raid' && e.outlineT <= 0 && (e.lostT = (e.lostT ?? 0.5) - dt) <= 0) {
              e.lostT = 0.5;
              if (!w.hasLos(p.x, p.z, e.x, e.z)) { escapeLurker(this, e); break; }
            }
            lingerTick(this, e, dt, d);
            if (e.lurker && (e.lurker === 'aura' || !(e.reactAt > this.time)) && lurkerTick(this, e, dt, d)) break;
            if (e.soldier && !e.lurker && soldierTick(this, e, dt, d)) break;
          } else if (helpRun(this, e, dt) || followCaller(this, e, dt) || (e.soldier && soldierTick(this, e, dt, d))) break;
          if (e.state !== 'suspicious' && streetHabit(this, e, dt, d)) break;
          if (e.state === 'suspicious') {
            // Stops and tracks the operator with its head.
            e.face += angleDiff(e.face, Math.atan2(dz, dx)) * Math.min(1, dt * 4);
            break;
          }
          if (e.waitT > 0) { e.waitT -= dt; break; }
          const tx = e.tx - e.x, tz = e.tz - e.z, tl = Math.hypot(tx, tz);
          e.stuckT = (e.stuckT || 0) + dt;
          if (tl < 1.2 || e.stuckT > 9) {
            // Stroll to another pedestrian point, preferring one in a straight line.
            e.stuckT = 0;
            for (let k = 0; k < 5; k++) {
              const t = w.pedNear(this.rStreet, e.x, e.z, 1);
              if (!t || (e.isMimic && w.zoneAt(t.x, t.z) === 0)) continue;
              e.tx = t.x; e.tz = t.z;
              if (w.hasLos(e.x, e.z, t.x, t.z) && (!w.hasHeight || w.walkLine(e.x, e.z, t.x, t.z))) break;
            }
            if (this.rStreet.chance(0.25)) e.waitT = this.rStreet.range(1, 4);
          } else this.moveEnemy(e, tx / tl, tz / tl, 1.45, dt);
          if (d > 140) e.dead = true;
          break;
        }
        case 'patient': patientTick(this, e, dt, d); break;
        case 'flee': {
          if (e.isMimic && e.refuge) { fleeDisguised(this, e, dt); break; }
          e.fleeT -= dt;
          if (d > 0.1) this.moveEnemy(e, -dx / d, -dz / d, 4.6, dt);
          // A wounded disguise that got away is still a disguise.
          if (e.fleeT <= 0) { e.state = e.isMimic ? 'disguised' : 'civ'; e.node = null; e.tx = e.x; e.tz = e.z; }
          if (d > 140) e.dead = true;
          break;
        }
        case 'revealing': {
          e.revealT -= dt;
          e.face += angleDiff(e.face, Math.atan2(dz, dx)) * Math.min(1, dt * 8);
          if (e.revealT <= 0) { e.state = 'hunt'; e.outlineT = Math.max(e.outlineT, 0); }
          break;
        }
        case 'hunt': this.updateHunter(e, dt, dx, dz, d); break;
        default: break; // 'static' and 'boss' are driven elsewhere
      }
    }
    this.links = links;
    this.passive = passive;
    // Shot budget: enemy projectiles in the air plus shells and spits being wound up.
    let shots = 0;
    for (const pr of this.projectiles) if (pr.owner === 'enemy') shots++;
    for (const e of list) if (!e.dead && e.windupT > 0 && SHOT_WARNINGS.has(e.kind)) shots++;
    this.enemyShots = shots;
    // Separation between hunters so packs do not stack on one point.
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead || a.state !== 'hunt' || this.aloft(a)) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead || b.state !== 'hunt' || this.aloft(b)) continue;
        if (a.packSlot !== undefined && b.packSlot !== undefined) continue; // the wedge has its own spacing
        const dx = b.x - a.x, dz = b.z - a.z, rr = a.r + b.r;
        const d2 = dx * dx + dz * dz;
        if (d2 < rr * rr && d2 > 1e-6) {
          const d = Math.sqrt(d2), push = (rr - d) * 0.5;
          // A pack queues behind its front rank rather than pushing it through the line.
          if (a.mode === 'shelterWait' && b.mode === 'shelterApproach') b.mode = 'shelterWait';
          if (b.mode === 'shelterWait' && a.mode === 'shelterApproach') a.mode = 'shelterWait';
          const sx = dx / d * push, sz = dz / d * push;
          if (a.mode !== 'shelterWait' && !crossesShelter(this, a.x, a.z, a.x - sx, a.z - sz)) { a.x -= sx; a.z -= sz; }
          if (b.mode !== 'shelterWait' && !crossesShelter(this, b.x, b.z, b.x + sx, b.z + sz)) { b.x += sx; b.z += sz; }
        }
      }
    }
  }

  updateHunter(e, dt, dx, dz, d) {
    let p = this.player;
    const w = this.world, base = ENEMIES[e.kind];
    // The checkpoint guard stays at its post outside engagement range. Retreating
    // cannot recycle it as an ordinary distant hunter or silently clear the gate.
    if (e === this.gateGuard && (d > 38 || dist(e.x, e.z, w.passage.x, w.passage.z) > 22)) {
      e.x = w.passage.x; e.z = w.passage.z; w.place(e); e.windupT = 0; return;
    }
    e.losT -= dt;
    if (e.losT <= 0) { e.losT = 0.2; e.operatorLos = d < 60 && w.hasLos(e.x, e.z, p.x, p.z); }
    e.operatorLos ??= e.los;
    e.los = e.operatorLos;
    if (e.atkCd > 0) e.atkCd -= dt;
    if (shelterPursuit(this, e, dt, d)) return;
    // Despawn hunters that fall far behind.
    // The horde recycles: anything left far behind is removed and re-enters closer.
    if (d > 62 && this.mode !== PROLOGUE_MODE && !e.shelterReturn && !e.group && !e.elite && e.kind !== 'titan') { e.farT += dt; if (e.farT > 2.5) { e.dead = true; } return; }
    if (d > 130 && this.mode !== PROLOGUE_MODE && !e.shelterReturn) { e.farT += dt; if (e.farT > 6) { e.dead = true; if (e.group && this.groups[e.group]) this.groups[e.group].alive--; } return; }
    if (e.kind === 'titan') titanTick(this, e, dt, d);
    e.farT = 0;
    if (e.elite) this.updateAffixes(e, dt, d);
    if (!(e.windupT > 0)) {
      if (!e.leap && !['charge','dive','recover'].includes(e.mode)) e.postTarget = e.kind === 'titan' ? null : (this.summons.length ? this.choosePost(e,d) : null) || this.chooseSoldier(e, d);
    }
    if (e.postTarget) {
      p = e.postTarget; dx = p.x-e.x; dz = p.z-e.z; d = Math.hypot(dx,dz); e.los = !p.dead;
    }
    if (accessories.stunned(this,e)) { if(e.stunT>0)e.stunT-=dt; return; }
    // Flight follows open air, without the ground flow field, stair rules or door interactions.
    if (e.flier) {
      if (e.kind === 'shrike') flierTick(this, e, dt, dx, dz, d);
      else flightPass(this, e, dt, d);
      return;
    }
    const nx = d > 0.01 ? dx / d : 1, nz = d > 0.01 ? dz / d : 0;
    if (this.driving && p === this.player && MELEE.has(e.kind)) d = hullDistance(this.driving, e.x, e.z);
    const faceP = () => { e.face += angleDiff(e.face, Math.atan2(dz, dx)) * Math.min(1, dt * 9); };

    // Knockback slides the body; a stagger cancels the wind-up of anything light.
    if (e.kx || e.kz) {
      integratePlanar({ vx: e.kx || 0, vz: e.kz || 0 }, dt, (sx, sz) => this.stepEnemy(e, sx, sz));
      const k = Math.max(0, 1 - dt * 9);
      e.kx *= k; e.kz *= k;
      if (Math.abs(e.kx) + Math.abs(e.kz) < 0.2) { e.kx = 0; e.kz = 0; }
    }
    if (e.stunT > 0) { e.stunT -= dt; return; }
    // A wind-up in progress commits the attack.
    if (e.windupT > 0) {
      e.windupT -= dt;
      if (e.kind === 'hollow') this.moveEnemy(e, nx, nz, e.speed * 0.4, dt);
      if (e.windupT <= 0) {
        if (e.pending === 'charge') {
          this.onPresentation?.('brute.charge',e);
          e.pending = null; e.mode = 'charge'; e.modeT = CHARGE_TIME; e.face = e.atkAngle;
          e.charge = launchBurst(Math.cos(e.face), Math.sin(e.face), CHARGE_LEN, CHARGE_TIME, enemyMass(e));
        } else {
          this.enemyStrike(e, d);
          const rec = ENEMIES[e.kind].recover;
          if (rec && !e.dead) { e.mode = 'recover'; e.modeT = rec * this.rAi.range(0.85, 1.25); }
        }
      }
      return;
    }
    if (e.packSlot !== undefined && (!e.packHeld || d > base.range)) { steerProloguePack(this, e, dt); return; }
    if (e.leap) {
      const L = e.leap;
      const advanced = advanceBurst(L, dt, (dx, dz, step) => sweepPlanar(dx, dz, step, e.r * 0.8, (sx, sz) => {
        if (!this.stepEnemy(e, sx, sz)) return false;
        const body = !L.hit && this.contactBody(e, 0.35);
        if (body) { L.hit = true; this.strikeContact(e, body, e.dmg, 'Pounce'); }
        return true;
      }));
      if (advanced) { e.animT += dt * 30; e.moving = true; }
      if (!advanced || !L.t) e.leap = null;
      return;
    }
    if (p.dead && !e.postTarget) return;
    // A melee hostile on another level cannot strike from where it is: it takes the way round
    // the flow field knows (a stair, a ramp, a drop) until it stands level with the operator.
    if (w.hasHeight && MELEE.has(e.kind) && e.mode !== 'charge' && !this.sameLevel(e, p)) {
      e.face += angleDiff(e.face, Math.atan2(dz, dx)) * Math.min(1, dt * 4);
      this.chaseDir(e); this.moveEnemy(e, this.dirX, this.dirZ, e.speed, dt);
      return;
    }
    hunterBrain(this, e, dt, dx, dz, d, nx, nz);
  }

  leech(e, dealt) {
    if (e.elite && e.elite.includes('leeching') && !e.dead) {
      this.onPresentation?.('elite.leech',e);
      e.hp = Math.min(e.maxHp, e.hp + dealt * 0.3 * 4);
      this.emit({ t: 'beam', cast: 'siphon', x: this.player.x, y: this.bodyY(this.player) + 1, z: this.player.z, x2: e.x, y2: this.aimHeightOf(e), z2: e.z, col: AFFIXES.leeching.color, life: 0.25, w: 0.1, k: 3 });
    }
  }

  // A pounce or charge follows its locked heading. The first body physically in its way takes it.
  contactBody(e, slack) {
    let victim = null, nearest = Infinity;
    const check = body => {
      if (body.dead || !this.sameLevel(e,body)) return;
      const d = this.driving && body === this.player ? hullDistance(this.driving, e.x, e.z) : dist(e.x,e.z,body.x,body.z);
      if (d < e.r + body.r + slack && d < nearest) { nearest = d; victim = body; }
    };
    check(this.player);
    for (const gun of this.summons) if (gun.post) check(gun);
    if (e.postTarget && e.postTarget.soldier) check(e.postTarget);
    return victim;
  }

  strikeContact(e, target, amount, source) {
    if (e.harmless) return false;
    if (target.post) { this.damagePost(target, amount); return false; }
    if (target.soldier) { if (!target.isMimic) this.hurtSoldier(target, amount); return false; }
    if (this.damagePlayer(amount, e.x, e.z, { src: e, hitKind:'direct', source })) { this.leech(e, amount); return true; }
    return false;
  }

  enemyStrike(e, d) {
    const p = e.postTarget || this.player, base = ENEMIES[e.kind];
    e.atkCd = base.cd * this.rAi.range(0.85, 1.2);
    // A blow struck from another level reaches nobody (the leap and the burst still go off).
    if (this.world.hasHeight && MELEE.has(e.kind) && e.kind !== 'mite' && e.kind !== 'skitter' && !this.sameLevel(e, p)) d = Infinity;
    switch (e.kind) {
      case 'mite':
        // Pounce along the line locked at the start of the crouch.
        e.leap = launchBurst(Math.cos(e.atkAngle), Math.sin(e.atkAngle), 15 * MITE_POUNCE_TIME, MITE_POUNCE_TIME, enemyMass(e));
        e.face = e.atkAngle;
        this.onPresentation?.(strikeScore[e.kind],e);
        break;
      case 'buffer': case 'slabback': case 'walker':
        this.onPresentation?.(strikeScore[e.kind],e);
        this.emit({ t: 'slash', x: e.x, z: e.z, r: 2.2 * e.scale, half: 0.8, angle: e.face, col: [1, 0.2, 0.5] });
        if (d < 2.5 * e.scale + p.r && Math.abs(angleDiff(e.atkAngle ?? e.face, Math.atan2(p.z - e.z, p.x - e.x))) < 0.8) {
          const landed = this.strikeContact(e, p, e.dmg, 'Slash');
          if (landed && e.kind === 'buffer' && e.decoyT === undefined) {
            const angle = e.atkAngle ?? e.face;
            (p.shove ??= []).push(contactMotion(Math.cos(angle), Math.sin(angle), 2.16));
          }
        }
        break;
      case 'brute': case 'titan': {
        const r = e.kind === 'titan' ? 8 : 4.8 * e.scale;
        this.emit({ t: 'explode', x: e.x + Math.cos(e.atkAngle) * 2, z: e.z + Math.sin(e.atkAngle) * 2, r: 2.5, col: [1, 0.25, 0.1], shake: 0.3 });
        soundAtRelease(this,strikeScore[e.kind],e,e,'slam',e.x,e.z);
        const front = t => Math.abs(angleDiff(e.atkAngle, Math.atan2(t.z-e.z,t.x-e.x))) < 0.9;
        this.hitPosts(e.x,e.z,r,e.dmg,front);
        const op = this.player;
        if (this.targetClearance(e.x, e.z, 1) < r && this.sameLevel(e,op) && front(op)) this.strikeContact(e, op, e.dmg, 'Slam');
        break;
      }
      case 'spitter': {
        const a = Math.atan2(p.z - e.z, p.x - e.x), y = this.world.hasHeight ? this.bodyY(e) + 1.4 : 1.4;
        this.projectiles.push({ id: this.nextId++, kind: 'spit', owner: 'enemy', x: e.x, z: e.z, y, vy: this.aimVy(y, e.x, e.z, this.bodyY(p) + 1.4, p.x, p.z, 11), vx: Math.cos(a) * 11, vz: Math.sin(a) * 11, life: 1.9, dmg: e.dmg, r: 0.4, col: [0.5, 1, 0.2], size: 1.0, pool: true, src: e, source: 'Spit' });
        e.mode = 'relocate'; e.modeT = this.rAi.range(1.6, 2.6); if (this.rAi.chance(0.5)) e.orbit *= -1;
        soundAtRelease(this,strikeScore[e.kind],e,e,'spit',e.x,e.z);
        break;
      }
      case 'skitter': {
        const a = e.atkAngle ?? Math.atan2(p.z - e.z, p.x - e.x);
        e.leap = launchBurst(Math.cos(a), Math.sin(a), 21 * SKITTER_POUNCE_TIME, SKITTER_POUNCE_TIME, enemyMass(e));
        e.face = a;
        this.onPresentation?.(strikeScore[e.kind],e);
        break;
      }
      case 'hollow': {
        // Suicide burst.
        this.emit({ t: 'explode', x: e.x, z: e.z, r: 3.5, col: [1, 0.5, 0.1], shake: 0.35 });
        soundAtRelease(this,strikeScore[e.kind],e,e,'blast',e.x,e.z);
        this.hitPosts(e.x,e.z,3.5,e.dmg);
        if (this.targetClearance(e.x, e.z, 1) < 3.5 && this.sameLevel(e,this.player)) this.damagePlayer(e.dmg, e.x, e.z, { src: e, source: 'Suicide burst' });
        e.noDrop = true;
        this.killEnemy(e);
        break;
      }
      case 'coilwick': case 'rimepump': rosterStrike(this, e); break;
      default: hordeStrike(this, e, d); break;
    }
  }

  updateAffixes(e, dt, d) {
    const p = this.player;
    if (e.plateT > 0 && (e.plateT -= dt) <= 0) e.plate = e.maxHp * 0.2;
    if (e.elite.includes('blazing')) {
      e.trailT -= dt;
      if (e.trailT <= 0 && e.moving !== undefined && !this.aloft(e)) { e.trailT = 0.45; this.addArea({ kind: 'fire', x: e.x, z: e.z, r: 1.3, life: 2.4, col: AFFIXES.blazing.color, owner: 'enemy', src: e, source: 'Blazing trail', dps: e.dmg * 0.55 }); }
    }
    e.affT -= dt;
    if (e.affT <= 0 && e.elite.includes('voltaic') && d < 26) {
      // Three seeking arc orbs after a one second spark (doc 18).
      const spark = this.warn(1);
      this.emit({ t: 'ring', x: e.x, z: e.z, r: 3, col: AFFIXES.voltaic.color, life: spark, k: 3 });
      this.sfx('charge', e.x, e.z);
      this.after(spark, () => {
        if (e.dead || (this.mode === 'raid' && this.world.zoneAt(p.x, p.z) === 0)) return;
        this.onPresentation?.('elite.orb',e);
        for (let k = -1; k <= 1; k++) {
          const a = Math.atan2(p.z - e.z, p.x - e.x) + k * 0.7;
          this.projectiles.push({ id: this.nextId++, kind: 'orb', src: e, source: 'Voltaic orb', owner: 'enemy', x: e.x, z: e.z, y: e.ay !== undefined ? e.ay + 0.6 : this.world.hasHeight ? this.bodyY(e) + 1.5 : 1.5, vx: Math.cos(a) * 7.5, vz: Math.sin(a) * 7.5, life: 5, dmg: e.dmg * 0.2, r: 0.45, col: AFFIXES.voltaic.color, size: 0.9, seek: 2.6 });
        }
      });
      e.affT = 6;
    }
    // A three-affix elite can have both clocks: firing orbs must not starve its brood.
    e.hiveT -= dt;
    if (e.hiveT <= 0 && e.elite.includes('hivebound') && e.hiveKids < 6) {
      const count = Math.min(2, 6 - e.hiveKids, (e.fromWave ? AUTO_CAP : HOSTILE_CAP) - this.hostileCount());
      if (count <= 0) { e.hiveT = 1; return; }
      for (let k = 0; k < count; k++) {
        const s = this.world.randomFree(this.rSpawn, e.x, e.z, 1, 3, 0.6) || e;
        const kid = this.spawnEnemy('walker', s.x, s.z, { state: 'revealing' });
        kid.revealT = 0.5; kid.xp = 2; kid.credits = 1;
        e.hiveKids++;
      }
      this.emit({ t: 'ring', x: e.x, z: e.z, r: 3, col: AFFIXES.hivebound.color, k: 3 });
      this.onPresentation?.('elite.hive',e);
      e.hiveT = 10;
    }
  }

  // ---- projectiles ----
  // A round leaves the muzzle at the operator's chest along its line of fire (lineOfFire): the
  // straight line through what the aim holds, or a lower height it settles onto, so a cursor
  // placed beyond a target down on the quay still meets it at chest height. o.at: the body an
  // automatic weapon chose. Range and speed are along the line, so a round fired up climbs.
  fireBullet(x, z, dx, dz, o) {
    const sp = o.speed || 85, breech = o.y ?? (this.bodyY(this.player) + CHEST);
    const f = o.line || this.lineOfFire(x, z, breech, o.at || null), h = sp / Math.hypot(1, f.k);
    let y = breech;
    if (o.y == null && !o.line) {
      const reach = (o.barrel || 0) * h / sp;
      // Pull the muzzle back if the barrel would protrude through nearby cover.
      const tip = reach && reach * Math.max(0, gunRaycast(this.world, x, z, x + dx * reach, z + dz * reach, breech, breech + reach * f.k) - 0.001);
      x += dx * tip; z += dz * tip;
      y = breech + tip * f.k;
      if (o.flash) this.emit({ t: 'muzzle', x, y, z, elevation: Math.atan(f.k) });
    }
    const pr = {
      id: this.nextId++, kind: o.kind || 'bullet', owner: 'player', x, z, y, vx: dx * h, vz: dz * h, vy: f.k * h, k: f.k, life: (o.range || 45) / sp,
      origin:o.origin ?? this.origin, copy:o.copy ?? !!(this.originCopy || this.copying), source: o.source, dmg: o.dmg, type: o.type || 'ballistic', r: o.r || 0.25, col: o.col || [1, 0.85, 0.55], size: o.size || 0.5, pierce: (o.pierce || 0) + (o.kind ? 0 : 1), onHit: o.onHit || null, hitIds: null,
      m2: !!o.m2, aimed: o.aimed ?? true, // a deliberate aimed round unless the caller fires automatically
    };
    pr.onHit=bindDelivery(this,pr,pr.onHit);
    if (f.hold !== undefined) pr.hold = f.hold;
    // o.home: a body the round steers toward after launch, at o.turn rad/s (Offset Reader darts).
    if (o.home) { pr.home = o.home; pr.turn = o.turn || 6; }
    this.projectiles.push(pr);
  }
  // Lobbed projectile that lands at a point after `time` seconds.
  lob(x0, z0, x1, z1, time, col, onLand, height = 3.2, cast) {
    const pr = { ...delivery(this), id: this.nextId++, kind: 'lob', cast, owner: 'player', x: x0, z: z0, y: 1.3, x0, z0, x1, z1, T: time, life: time, h: height, col, size: 0.6, onLand, vx: 0, vz: 0 };
    pr.onLand=bindDelivery(this,pr,onLand);
    // From the operator's chest down to the floor where it lands.
    if (this.world.hasHeight) { pr.ya = this.bodyY(this.player) + 1.3; pr.yb = this.world.floorAt(x1, z1) + 0.1; pr.y = pr.ya; }
    this.projectiles.push(pr);
    return pr;
  }
  // Vertical speed that carries a shot from height y0 at (x0, z0) to height y1 at (x1, z1).
  aimVy(y0, x0, z0, y1, x1, z1, speed) {
    if (!this.world.hasHeight) return 0;
    const d = Math.hypot(x1 - x0, z1 - z0);
    return d > 0.5 ? clamp((y1 - y0) / d, -1.2, 1.2) * speed : 0;
  }

  updateProjectiles(dt) {
    const w = this.world, p = this.player, list = this.projectiles;
    for (let i = list.length - 1; i >= 0 && list === this.projectiles; i--) {
      const pr = list[i];
      let dead = false;
      if (pr.kind === 'lob') {
        pr.life -= dt;
        const s = clamp(1 - pr.life / pr.T, 0, 1);
        pr.x = pr.x0 + (pr.x1 - pr.x0) * s; pr.z = pr.z0 + (pr.z1 - pr.z0) * s;
        pr.y = lobHeight(pr.ya ?? 1.3, pr.yb ?? 0.1, pr.h, s);
        // A grenade that meets a body aloft on its arc bursts on it, in the air (doc 64 Package 9).
        if (pr.owner === 'player' && pr.life > 0) {
          for (const e of this.enemies) {
            if (e.dead || e.untargetable || !this.aloft(e) || dist(e.x, e.z, pr.x, pr.z) > e.r + 0.35) continue;
            const sp = this.bodySpan(e);
            if (pr.y >= sp[0] && pr.y <= sp[1]) { dead = true; pr.onLand(pr.x, pr.z, pr.y); break; }
          }
        }
        if (!dead && pr.life <= 0) { dead = true; pr.onLand(pr.x1, pr.z1); }
      } else {
        const travel = Math.min(dt, pr.life);
        let climb = (pr.vy || 0) * travel;
        if (pr.seek && !p.dead) {
          const accel = steerRound(pr, p, pr.seek, travel);
          if (w.hasHeight && accel > 0) {
            // The altitude controller still requests at most 6 m/s. Apply bounded lift,
            // preserving vertical momentum even when the operator crosses a ledge.
            const vy = pr.vy || 0, goal = clamp(this.bodyY(p) + 1.4 - pr.y, -3, 3) * 2;
            const ramp = Math.min(travel, Math.abs(goal - vy) / accel);
            pr.vy = vy + Math.sign(goal - vy) * accel * ramp;
            climb = (vy + pr.vy) * 0.5 * ramp + pr.vy * (travel - ramp);
          }
        }
        if (pr.home) {
          if (!this.isTarget(pr.home)) pr.home = null;
          else steerRound(pr, pr.home, pr.turn, travel);
        }
        const nx = pr.x + pr.vx * travel, nz = pr.z + pr.vz * travel;
        // A round carries its height (doc 64 Package 8): the ground and a terrace face stop it.
        // The operator's rounds always do, on flat ground too (a flier is in the air), and a low
        // obstacle stops them below LOW_TOP: a parapet catches a low shot, a level one passes.
        const H = w.hasHeight, mine = pr.owner === 'player', vert = H || mine;
        let ny = pr.y;
        if (mine) {
          ny = this.stepFire(pr, pr.y, Math.hypot(nx - pr.x, nz - pr.z), nx, nz, pr.x, pr.z);
          pr.vy = (ny - pr.y) / (travel || dt); // drawn as it moves; the line of fire, not this, steers it
        } else if (H) ny = pr.y + climb;
        let tWall = mine ? gunRaycast(w, pr.x, pr.z, nx, nz, pr.y, ny) : vert ? w.raycast(pr.x, pr.z, nx, nz, pr.y, ny) : w.raycast(pr.x, pr.z, nx, nz);
        const vehicle = this.mode === 'raid' && shotCar(this, pr, nx, ny, nz, tWall);
        if (vehicle) tWall = vehicle.t;
        const ex = pr.x + (nx - pr.x) * tWall, ez = pr.z + (nz - pr.z) * tWall, ey = pr.y + (ny - pr.y) * tWall;
        // Height of the round at fraction t of this step, and whether that is inside a body.
        const inBody = (b, t) => { if (!vert && b.ay === undefined) return true; const y = pr.y + (ey - pr.y) * t, s = this.bodySpan(b); return y >= s[0] && y <= s[1]; };
        if (pr.owner === 'player') {
          // Segment against every living body in the path, nearest first.
          let hits = null;
          for (const e of this.enemies) {
            if (e.dead || e.untargetable || pr.hitIds?.has(e.id)) continue;
            const span = this.bodySpan(e);
            const t = bodyEntry(pr.x, pr.y, pr.z, nx - pr.x, ny - pr.y, nz - pr.z, e, e.r + pr.r, span[0], span[1], 0, tWall);
            if (Number.isFinite(t) && (tWall === 1 || t < tWall)) (hits || (hits = [])).push([t, e]);
          }
          if (hits) {
            hits.sort((a, b) => a[0] - b[0] || a[1].id-b[1].id);
            for (const [, e] of hits) {
              // Automatic fire passes anyone who looks human; an aimed round stops in the first one.
              const human = this.humanLooking(e);
              if (human && !pr.aimed) continue;
              // onHit learns whether the body was a valid target before this hit could reveal it.
              const valid = this.isTarget(e);
              this.playerHit(e, pr.dmg, pr.type, { source: pr.source, fx: pr.x - pr.vx * 0.05, fz: pr.z - pr.vz * 0.05, origin:pr.origin,copy:pr.copy, aimed: pr.aimed, m2: pr.m2 });
              if (pr.onHit) pr.onHit(e, valid);
              if (pr.pierce > 0 && !human) { pr.pierce--; (pr.hitIds || (pr.hitIds = new Set())).add(e.id); } else { dead = true; break; }
            }
          }
          if (vehicle && !dead) { damageCar(this, vehicle.car, pr.dmg, { playerSource: pr.source || pr.type }); dead = true; this.emit({ t: 'wallhit', x: ex, z: ez, y: ey }); }
        } else if (!p.dead) {
          const sx = ex - pr.x, sz = ez - pr.z, sl2 = sx * sx + sz * sz || 1e-6;
          let target = null, first = Infinity;
          const check = body => {
            const t = clamp(((body.x-pr.x)*sx + (body.z-pr.z)*sz)/sl2,0,1);
            if (t < first && Math.hypot(pr.x+sx*t-body.x,pr.z+sz*t-body.z) <= body.r+pr.r && inBody(body,t)) { first=t; target=body; }
          };
          if (!this.driving) check(p);
          for (const gun of this.summons) if (gun.post) check(gun);
          if (target?.post) { this.damagePost(target,pr.dmg); dead=true; }
          else if (target && this.damagePlayer(pr.dmg, pr.x, pr.z, {...pr,hitKind:'direct'})) {
            dead = true;
            if (pr.slow) { p.slowT = Math.max(p.slowT, pr.slow); this.leech(pr.src, pr.dmg); }
          }
          if (vehicle && !dead) { damageCar(this, vehicle.car, pr.dmg, { trigger: this.hitSource(pr) }); dead = true; this.emit({ t: 'wallhit', x: ex, z: ez, y: ey }); }
          if (dead && pr.pool) this.addArea({ kind: 'pool', x: target?.x ?? ex, z: target?.z ?? ez, r: 2.1, life: 4, col: [0.5, 1, 0.2], owner: 'enemy', src: pr.src, source: 'Spit pool', dps: pr.dmg * 0.45 });
        }
        pr.x = ex; pr.z = ez;
        if (vert) pr.y = ey;
        pr.life -= dt;
        if (!dead && tWall < 1) {
          dead = true;
          if (!(mine && pr.aimed && shotWindow(this, ex, ez, ey, pr.vx, pr.vz))) this.emit({ t: 'wallhit', x: ex, z: ez, ...(vert && { y: ey }) });
        }
        if (!dead && pr.life <= 0) {
          dead = true;
          if (pr.pool) this.addArea({ kind: 'pool', x: pr.x, z: pr.z, r: 2.1, life: 4, col: [0.5, 1, 0.2], owner: 'enemy', src: pr.src, source: 'Spit pool', dps: pr.dmg * 0.45 });
        }
      }
      if (dead) removeFinished(this.projectiles, list, i);
    }
  }

  // ---- areas ----
  updateAreas(dt) {
    const p = this.player, list = this.areas;
    for (let i = list.length - 1; i >= 0 && list === this.areas; i--) {
      const a = list[i];
      if (a.kind === 'seamSpark') continue; // Integrated after trap placement and retirement below.
      if (a.cancel && a.cancel()) { list.splice(i, 1); continue; }
      a.t += dt;
      if (a.follow && !a.follow.dead) { a.x = a.follow.x; a.z = a.follow.z; if (a.fy !== undefined) a.fy = this.bodyY(a.follow); }
      if (a.step) a.step(a, dt); // per-frame logic an area owns (Seamwright traps and wreckage)
      if (a.kind !== 'tele') {
        a.tick -= dt;
        if (a.tick <= 0) {
          a.tick = 0.25;
          if (a.onPulse) a.onPulse(a);
          if (a.owner === 'enemy') {
            this.hitPosts(a.x,a.z,a.r,a.dps*0.25);
            if (!p.dead && this.targetClearance(a.x, a.z) < a.r && (a.fy === undefined || Math.abs(a.fy - this.bodyY(p)) <= 1.5)) {
              const exposed = !this.driving;
              if (this.damagePlayer(a.dps * 0.25, a.x, a.z, { area: true, src: a.src, source: a.source }) && a.venom) this.envenom(false, a);
              if (exposed && a.slow) p.slowT = 0.5;
            }
          } else if (a.onTick) {
            this.forRadius(a.x, a.z, a.r, (e) => { if (this.isTarget(e)) a.onTick(e); });
          }
        }
      }
      if (a.t >= a.life && removeFinished(this.areas, list, i)) a.end?.();
    }
    if (p.classId === 'seamwright') updateTrapFields(this, dt);
  }

  // ---- summons ----
  // A sentry sweeps its whole fan each cycle instead of picking one target: shot.pellets rounds
  // spread evenly across shot.halfArc either side of its lane, never behind it, each out to
  // shot.shotRange. A round stops in the first body it enters, so a near body shadows one straight
  // behind it, and a body takes at most one round a sweep. As with other automatic fire, figures
  // that still look human are never candidates: the rounds pass them. A sweep that hits restores
  // Radio (CLASS_RESOURCE.summoner.sweepRadio).
  sentrySweep(s) {
    const p = this.player, k = s.shot, visible = [];
    for (const e of this.enemies) {
      if (!this.isTarget(e) || dist(s.x, s.z, e.x, e.z) > k.shotRange + e.r) continue;
      const line = this.summonLine(s, e, null); // Survey all directions before committing the fan.
      if (line) visible.push({ e, line, bearing: Math.atan2(e.z - s.z, e.x - s.x) });
    }
    if (!visible.length) { s.cd = 0.15; return; }
    s.face = s.lane = sentryFacing(visible.map(b => b.bearing), k.halfArc, s.lane);
    const bodies = visible.filter(b => Math.abs(angleDiff(s.lane, b.bearing)) <= k.halfArc + 1e-12);
    s.cd = k.shotInterval;
    const y = this.summonGunY(s), struck = new Map(), misses = [], repeats = [];
    for (let i = 0; i < k.pellets; i++) {
      const a = s.lane - k.halfArc + 2 * k.halfArc * i / (k.pellets - 1), c = Math.cos(a), sn = Math.sin(a);
      let best = null, entry = Infinity;
      for (const b of bodies) {
        const dx = b.e.x - s.x, dz = b.e.z - s.z, along = dx * c + dz * sn, off = Math.abs(dx * sn - dz * c), r = b.e.r + k.pelletWidth;
        if (along <= 0 || off > r) continue;
        const t = Math.max(0, along - Math.sqrt(r * r - off * off));
        if (t < entry) { entry = t; best = b; }
      }
      if (!best) misses.push(a);
      else if (!struck.has(best.e)) struck.set(best.e, { ...best, a, entry });
      else repeats.push({ ...best, a, entry });
    }
    const hits = [...struck.values()];
    if (!hits.length) return;
    // Keep the barrel centered on the fan; use the priority hit only for its elevation.
    const lead = hits.find((b) => this.answersOrder(s, b.e)) || hits.find((b) => b.e.st.markT > 0) || hits.reduce((m, b) => (b.entry < m.entry ? b : m));
    s.elevation = Math.atan2(lead.line.vy, Math.hypot(lead.line.vx, lead.line.vz));
    s.fired = this.time;
    const col = CLASSES[p.classId].color, echo = s.echoShot ? new Map() : null;
    this.sfx('sentry', s.x, s.z);
    for (const { e, line, a, entry } of hits) {
      this.emit({ t: 'tracer', x: s.x, y, z: s.z, x2: s.x + Math.cos(a) * entry, y2: line.y + line.vy * line.end, z2: s.z + Math.sin(a) * entry, target: e.id, col, life: 0.06, w: 0.05, k: 4 });
      const marked = e.st.markT > 0, base = k.damage * (marked ? k.markMul : 1) * s.pow;
      const hit = { origin:s.origin, source: 'Deploy Sentry', m2: true, spend: marked ? 'mark' : null, fx: s.x, fz: s.z };
      this.castCrits = echo;
      this.playerHit(e, base, 'summon', hit);
      this.castCrits = null;
      if (marked) { e.st.markT = 0; withDelivery(this,s,() => this.consume(e)); this.payoff('mark'); }
      if (echo && !e.dead) { this.copyCrits = echo; this.playerHit(e, base * 0.4, 'summon', {...hit,copy:true}); this.copyCrits = null; }
    }
    s.echoShot = false;
    // The rest of the spray: rounds into a body already struck end on it and deal nothing more;
    // the others are drawn faintly to the first wall or full range.
    for (const { line, a, entry } of repeats) this.emit({ t: 'tracer', x: s.x, y, z: s.z, x2: s.x + Math.cos(a) * entry, y2: line.y + line.vy * line.end, z2: s.z + Math.sin(a) * entry, col, life: 0.05, w: 0.03, k: 2 });
    for (const a of misses) {
      const x2 = s.x + Math.cos(a) * k.shotRange, z2 = s.z + Math.sin(a) * k.shotRange;
      const f = Math.min(1, gunRaycast(this.world, s.x, s.z, x2, z2, y, y));
      this.emit({ t: 'tracer', x: s.x, y, z: s.z, x2: s.x + (x2 - s.x) * f, y2: y, z2: s.z + (z2 - s.z) * f, col, life: 0.05, w: 0.03, k: 2 });
    }
    if (p.classId === 'summoner') p.radio = Math.min(CLASS_RESOURCE.summoner.radioMax, p.radio + CLASS_RESOURCE.summoner.sweepRadio);
  }
  updateSummons(dt) {
    const p = this.player, list = this.summons;
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i];
      s.t -= dt;
      if (s.t <= 1e-9) { this.removeSummon(s); continue; }
      if (s.kind === 'double') { tickDouble(this, s, dt); continue; }
      if (s.buffT > 0) s.buffT -= dt;
      s.cd -= dt * (s.buffT > 0 ? s.buffSpeed : 1);
      if(s.cd<=0 && s.kind==='sentry')this.sentrySweep(s);
    }
  }

  updatePickups(dt) {
    const p = this.player, list = this.pickups;
    p.magnetPull = false;
    if (p.dead) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const k = list[i];
      k.t += dt;
      // Cargo on the floor is taken by hand, after a fit preview (findInteract).
      if (k.item && k.kind !== 'med') continue;
      const d = dist(k.x, k.z, p.x, p.z);
      // Nothing is drawn up or down a terrace edge: only what lies on the operator's level.
      if (k.fy !== undefined && !this.sameLevel(k, p)) {
        if (k.vx || k.vz) k.vx = k.vz = 0;
        continue;
      }
      if (k.t < 0.3) continue;
      // A kit, cargo or case is collected by hand. Only loose salvage feels the field.
      const loose = !k.item && k.kind !== 'case';
      if (d > PICKUP_REACH + (loose ? 1e-10 : 0)) {
        if (loose) moveMagneticPickup(this.world, k, p, d, Math.min(dt, k.t - 0.3));
        // Arrival is motion only. Award on a subsequent update that starts in reach,
        // so drifting XP cannot preempt a case or level choice in this update.
        continue;
      }
      if (k.kind === 'med' && !this.stowMedkit(k.item, k.readyMed)) continue;
      list.splice(i, 1);
      if (k.kind === 'xp') { this.runeEvent('salvage',{point:k}); this.fireSkillEvent('shard'); this.addXp(k.amount); this.emit({ t: 'pickup', x: k.x, z: k.z, col: k.col, small: true }); this.sfx('xp'); continue; }
      this.emit({ t: 'pickup', x: k.x, z: k.z, col: k.col || RARITY[k.rarity].color });
      this.sfx('pickup');
      if (k.kind === 'case') { if(this.collectedCases.has(k.prize))continue;this.collectedCases.add(k.prize); if(k.titan) recordTrace(this,k.prize,message('Titan salvage')); this.draft('Accessory Case',3,k.floor,k.q,{prize:k.prize}); }
      else if (k.kind === 'sample') { this.samples++; this.toast('Lab Sample +1', '#c79bff', 'sample'); }
      else if (k.kind === 'core') { this.cores++; this.toast('Boss Core +1', '#ff9a4a', 'core'); }
    }
  }

  // Damage over time ticks at 4 Hz on the shared status layer (doc 04, section 4).
  updateDots(dt) {
    this.dotT -= dt;
    if (this.dotT > 0) return;
    this.dotT = 0.25;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const st = e.st;
      // Each status keeps the delivery that most recently applied it.
      if (st.venom > 0) this.playerHit(e, st.venom * VENOM_DPS * 0.25, 'dot', { ...st.venomDelivery, source: 'Venom', nonLethal: true });
      if (st.plagueT > 0 && !e.dead) this.playerHit(e, st.plagueDps * 0.25, 'dot', { ...st.plagueDelivery, source: 'Plague Burst', skill: true });
    }
  }

  // ---- spawn director (doc 03, section 6) ----
  updateDirector(dt) { updateHorde(this, dt); }

  // ---- interaction (press E: interact.js) ----
  progress(id, n = 1) {
    if (this.approach && id !== 'intel') return;
    const c = this.contracts.find((k) => k.id === id);
    if (!c || c.have >= c.need) return;
    c.have = Math.min(c.need, c.have + n);
    if (c.have >= c.need) {
      this.unlockExtraction();
      this.jobs.cleared = true;
      if (c.stars === 3) recordTrace(this, 'contract:' + c.id, message(c.label));
      this.toast(message('Contract ready: {contract} (pays on extraction)', { contract: message(c.label) }), '#8fffb0', 'complete'); this.sfx('contract');
    }
  }

  // The best offer in reach. A running wait (interactKey) is also looked for on its own and
  // left in focusOffer when it is still in reach, even where something nearer outranks it.
  findInteract() {
    if (this.mode === 'range') {
      const c = this.practice.chest, p = this.player;
      return dist(c.x,c.z,p.x,p.z) < 3 ? {key:'practiceChest',type:'practiceChest',need:0,ok:true,label:'Open practice chest · temporary bonus'} : null;
    }
    const focus = this.interactKey;
    this.focusOffer = null;
    const keep = (o) => { if (focus && o && o.key === focus) this.focusOffer = o; return o; };
    if (this.driving) return carInteract(this);
    const p = this.player, w = this.world;
    if (p.air) return p.reels && !p.air.reeled && !(p.descentLines && p.air.m <= DESCENT_REACH)
      ? { key: 'deployReel', type: 'deployReel', st: p.air, need: 0.01, ok: !p.air.release, label: 'Deploy Spindle Reel' } : null;
    const scripted = scriptOffer(this, keep);
    if (scripted) return scripted;
    const comm = keep(commInteract(this)), early = comm && !this.cabinPose ? comm : null;
    if (early && (!focus || focus === early.key)) return early;
    let best = null, bd = 2.3;
    // Every block within reach, not only the one the operator stands in: a container or an
    // exit just across a block line must still answer.
    const near = this.reachBlocks();
    // A take that cannot fit ranks behind everything else, so a full pack never hides a
    // search or a piece that would fit.
    let rank = Infinity;
    const consider = (d, offer) => { const r = d + (offer.ok === false ? 50 : 0); if (r < rank) { rank = r; best = offer; if (offer.ok !== false) bd = d; } };
    // With height nothing is worked from another level: no searching a terrace from below.
    const H = w.hasHeight, py = H ? this.bodyY(p) : 0, level = (x, z) => !H || Math.abs(w.floorAt(x, z) - py) <= 1.5;
    for (const bi of near) for (const c of w.blocks[bi].containers) {
      const st = this.cont[c.id];
      const d = dist(c.x, c.z, p.x, p.z);
      if (d >= 2.3 || !this.cargoReachable(c)) continue;
      if (!st.opened) consider(d, keep({ key: 'cont' + c.id, type: 'container', c, st, ...containerPrompt(c, st, p.searchRate) }));
      else if (st.items && st.items.length) consider(d, keep(this.takeOffer('take' + c.id, st, st.items, null, c)));
    }
    for (const k of this.pickups) {
      if (!k.item || k.kind === 'med') continue;
      const d = dist(k.x, k.z, p.x, p.z);
      if (d < 1.8 && this.cargoReachable(k)) consider(d, k.kind === 'pack' ? this.swapOffer(k) : this.takeOffer('floor' + k.id, k, [k.item], k));
    }
    const seat = cabinOffer(this);
    if (seat && this.cabinPose) return seat;
    if (seat && seat.dist < bd) { bd = seat.dist; best = seat; }
    const door = keep(doorInteract(this));
    if (door && door.dist < bd) { bd = door.dist; best = door; }
    // A job is worked from beside a van or a mast, so it reaches a little further than a drawer.
    const fitting = !this.quiet && keep(nestInteract(this));
    if (fitting && fitting.dist - 1 < bd) { bd = Math.max(0, fitting.dist - 1); best = fitting; }
    const job = !this.quiet && keep(jobInteract(this));
    if (job && job.dist - JOB_REACH < bd) { bd = Math.max(0, job.dist - JOB_REACH); best = job; }
    const ev = !this.approach && keep(eventInteract(this));
    if (ev && ev.dist - 0.6 < bd) { bd = Math.max(0, ev.dist - 0.6); best = ev; }
    const clerk = !this.quiet && clerkInteract(this);
    if (clerk && clerk.dist - 0.6 < bd) { bd = Math.max(0, clerk.dist - 0.6); best = clerk; }
    const node = keep(orderInteract(this));
    if (node && node.dist - 0.6 < bd) { bd = Math.max(0, node.dist - 0.6); best = node; }
    for (const bi of near) for (const poi of w.blocks[bi].pois) {
      if (!this.allowsFieldDrafts() && (poi.type==='cache' || poi.type==='shrine')) continue;
      if (this.chapter && poi.type !== 'lift' && poi.type !== 'extract') continue;
      if (this.approach && (poi.id !== this.approach.terminal.id || this.approach.step !== 'terminal')) continue;
      const st = this.poi[poi.id];
      const target = gatePoint(this, poi), d = dist(target.x, target.z, p.x, p.z);
      const reach = poi.type === 'extract' || poi.type === 'boss' || poi.type === 'deploy' ? poi.r : poi.type === 'broker' ? 3.2 : 2.3;
      if (d > reach || (st.used && poi.type !== 'broker') || poi.type === 'nest' || !level(poi.x, poi.z)) continue;
      const focused = focus === poi.type + poi.id, behind = d >= bd && poi.type !== 'extract' && poi.type !== 'boss' && poi.type !== 'deploy';
      if (behind && !focused) continue;
      let label = '', need = 1, ok = true;
      switch (poi.type) {
        case 'cache': {
          need = 0.6;const terms=cacheTerms(p.credits,this.cachePrice,optionsLeft(p));ok=terms.canBuy;
          label=terms.label;
          break;
        }
        case 'shrine': label = 'Signal Shrine: pay 25% current health for an accessory pick with better Prototype odds; a wave answers'; need = 0.8; ok = p.hp > p.maxHp * 0.1 && optionsLeft(p)>0; break;
        case 'terminal': label = 'Hack Intel Terminal (loud)'; need = 8 / p.hackRate; break;
        case 'broker': {
          const value = this.sellableValue();
          need = 0.6; ok = value > 0;
          label = ok ? message('Broker: sell salvage for {credits} Credits', { credits: Math.round(value * BROKER_SHARE) }) : 'Broker: nothing to sell';
          break;
        }
        case 'passage':
          ok = !!this.gateCleared && !this.boss?.active;
          label = this.boss?.active ? 'Passage sealed during the fight' : ok ? message('Cross to {district} (one way, +{s} s pressure)', { district: message(DISTRICTS[w.nextDistrict].name), s: CROSSING_SECONDS }) : 'Passage occupied: eliminate the guard.';
          need = 1.4; break;
        case 'extract': {
          if (this.chapter) { label = 'Return to stronghold'; need = EXTRACT_TIME; ok = !this.boss?.active; break; }
          // A marked exit is a destination, not permission to leave (doc 34): each states its condition.
          const ex = exitInfo(this, poi);
          if (!ex.open) {
            if (ex.flare && d < 3.5) { bd = Math.min(bd, d); best = flareInteract(this, poi); continue; }
            label = extractLabel(this, poi, ex); need = EXTRACT_TIME; ok = false; break;
          }
          label = this.boss && this.boss.active ? 'Extraction blocked during the fight' : message('Extract: {name}', { name: ex.timetable ? extractLabel(this, poi, ex) : message(poi.name) }); need = EXTRACT_TIME; ok = !(this.boss && this.boss.active) && !(this.script && this.script.blockExtract); break;
        }
        case 'boss': ({ ok, need, label } = gateOffer(this)); break;
        // The Command Hub (hubworld.js): staff and the Deployment Lift answer at once on one press of E
        // (interact.js); the lift opens its deployment steps, and DEPLOY there starts the raid.
        case 'station': label = message('Talk: {name}', { name: message(poi.name) }); need = 0.12; break;
        case 'stairGate':
          if (this.stacks[poi.tower].closedGate !== poi.storey || !w.hasLos(p.x, p.z, poi.x, poi.z)) continue;
          label = 'Locked: eliminate the guard.'; ok = false; break;
        case 'lift':
          if (this.chapter && poi.express && poi.up && this.world.towers[poi.tower]?.name === 'Bobbin Court' && this.chapter.ctx.facts.supply !== 'well') continue;
          if (poi.returnLift && !returnLiftAvailable(this, poi)) continue;
          if (!w.hasLos(p.x, p.z, poi.x, poi.z)) continue;
          label = poi.express || poi.returnLift ? liftLabel(poi) : poi.dest ? message('Ride lift to +{m} m', { m: poi.dest }) : poi.up ? 'Ride lift to gallery' : 'Ride lift to lobby'; need = 0.9; break;
        // The roof beacon of a core tower: sounding it wakes the Finial Regent (boss.js).
        case 'roost': ok = !this.boss?.active; label = ok ? 'Sound the roof beacon (wakes the Finial Regent)' : 'The beacon is already sounding'; need = 1.5; break;
        case 'deploy': ok = !this.deployBlock; label = ok ? message('Deploy: {where}', { where: message(this.deployLabel || 'Meridian South Sector') }) : message(this.deployBlock); need = 0.12; break;
        default: continue;
      }
      const offer = keep({ key: poi.type + poi.id, type: poi.type, poi, st, need, label, ok });
      if (behind) continue;
      bd = Math.min(bd, d);
      best = offer;
    }
    // The Summoner has no aimed round. After a scan, a separate press of E can
    // strike the traced figure on the aim line; firing M1 always throws a grenade that spares human-looking bodies.
    if (!best && p.classId === 'summoner') {
      const dx = Math.cos(p.face), dz = Math.sin(p.face);
      for (const e of this.enemies) {
        if (e.dead || !this.humanLooking(e)) continue;
        const x = e.x - p.x, z = e.z - p.z, along = x * dx + z * dz;
        if (along <= 0 || Math.hypot(x, z) > 2 || along >= bd || Math.abs(x * dz - z * dx) > 0.35 || !level(e.x, e.z) || !w.hasLos(p.x, p.z, e.x, e.z)) continue;
        bd = along; // an intervening untraced body blocks the contact, too
        best = e.outlineT > 0 && e.isMimic ? { key: 'strike' + e.id, type: 'strike', st: e, need: 0.4, ok: true, label: 'Breech Knock: strike traced contact' } : null;
      }
    }
    return early || best || carInteract(this);
  }
  // Command's own pieces (a Power Cell, a Sensor Probe) are not the broker's to buy.
  sellableValue() { let v = 0; for (const i of this.player.inv) if (i.kind === 'loot' && !i.key) v += i.value; return v; }

  // ---- field pack (docs 61, 64 package 4) ----
  initPack(pack, paidMeds, issued = ISSUED_MEDS) {
    const p = this.player;
    p.pack = pack && packAllowed(pack.pack, this.tier) ? { ...pack } : issuePack();
    this.startPack = p.pack;
    this.packOut = p.pack.starter ? null : p.pack.uid;   // the pack that left the hub
    this.cargoSeq = 0;
    p.pockets = Array.from({ length: issued }, () => this.medkit('standard'));
    for (const id of paidMeds.slice(0, pocketCapacity(this.gear.waistRarity) - issued)) p.pockets.push(this.medkit(id));
    this.reweigh();
  }
  medkit(quality = rollMedQuality(this.rMeds)) {
    return { uid: `med${this.cargoSeq++}`, kind: 'med', name: MEDS[quality].name, quality };
  }
  reweigh() {
    const p = this.player;
    syncPockets(p, pocketCapacity(this.gear.waistRarity));
    p.kg = loadKg(p.pack, p.inv, p.pockets);
    this.samples = p.inv.filter((it) => it.resource === 'sample').length;
    this.cores = p.inv.filter((it) => it.resource === 'core').length;
    p.loadMul = speedMul(p.kg, p.freeKg);
    p.medkits = p.pockets.filter((m) => m && m.kind === 'med').length;
  }
  // Walking speed with this much extra weight: what a take or a swap would leave.
  loadedSpeed(extraKg = 0) { const p = this.player; return p.speed * speedMul(p.kg + extraKg, p.freeKg); }
  medRoom() { const p = this.player; return p.pockets.includes(null) || !!findSpot(p.pack, occupancy(p.pack, p.inv), { kind: 'med' }); }
  stowMedkit(med = this.medkit(), _ready = false) {
    if (!this.addInv(med)) return false;
    const kit = message(med.name);
    this.toast(this.player.pockets.includes(med) ? message('{kit} pocketed', { kit }) : message('{kit} packed as a spare', { kit }), '#7dffa0', `med_${med.quality}`);
    return true;
  }
  useMedkit() {
    const p = this.player;
    if (p.cd.med > 0 || p.medT > 0 || p.hp >= p.maxHp) return false;
    const kit = nextMedkit(p.pockets);
    if (!kit) return false;
    p.medT = medSeconds(kit, this.asp.has('quickdraw'));
    p.medSource = medSpec(kit).name || medSpec(kit).label;
    p.medRate = medHealing(kit, p) / p.medT;
    p.pockets[p.pockets.indexOf(kit)] = null;
    this.reweigh();
    p.cd.med = 2;
    this.runeEvent('medkit',{point:p});
    this.script?.onMedkitUsed?.(this);
    this.emit({ t: 'heal' }); this.sfx('heal');
    return true;
  }
  cargoName(it) {
    return it.kind === 'gear' && it.unid ? message('Sealed {quality} equipment (Item Power {power})', { quality: message(RARITY[it.rarity].name), power: it.ilvl }) : itemNameMessage(it);
  }
  resource(kind) { return { uid: `res${this.cargoSeq++}`, kind: 'resource', resource: kind, name: kind === 'sample' ? 'Lab Sample' : 'Boss Core' }; }
  floorKind(it) { if (it.kind === 'resource') return it.resource; return ['gear', 'pack', 'med'].includes(it.kind) ? it.kind : 'loot'; }
  // Pack a piece or leave it on the floor where it stood; the prompt then says why.
  stow(item, x, z) {
    if (this.addInv(item)) return true;
    this.dropPickup(this.floorKind(item), x, z, { item });
    this.toast(message('No room in the pack: {item} left on the floor', { item: this.cargoName(item) }), '#ffb86a', 'warning');
    return false;
  }
  // Fit preview for taking pieces, most valuable first by public worth.
  takePlan(items) {
    const p = this.player, list = items.filter((i) => i.kind !== 'pack').sort((a, b) => worth(b) - worth(a));
    const { plan, moves } = planFit(p.pack, p.inv, list, p.pockets.length - p.medkits), fit = plan.filter(hasDestination);
    const kg = fit.reduce((a, e) => a + weight(e.item), 0);
    return { plan, moves, fit, kg, speed: this.loadedSpeed(kg) };
  }
  takeOffer(key, st, items, pickup = null, container = null) {
    const P = this.takePlan(items), n = P.fit.length, m = P.plan.length;
    const one = m === 1 ? P.plan[0].item : null, f = one && footprint(one), speed = P.speed.toFixed(1), kg = P.kg.toFixed(1);
    const label = n === 0
      ? (one ? message('No room in the pack for {item} ({w}x{h})', { item: this.cargoName(one), w: f.w, h: f.h }) : message('No room in the pack: {count} pieces left here', { count: m }))
      : one ? message('Take {item} · +{kg} kg · {speed} m/s', { item: this.cargoName(one), kg, speed })
      : n === m ? message('Take {count} pieces · +{kg} kg · {speed} m/s', { count: n, kg, speed })
      : message('Take {count} of {total} · +{kg} kg · {speed} m/s · no room for the rest', { count: n, total: m, kg, speed });
    // `want` is the best public worth that does not fit: a reason to make room.
    const want = P.plan.filter((e) => !hasDestination(e)).reduce((a, e) => Math.max(a, worth(e.item)), 0);
    const results = container && { name: CONTAINER_KINDS[container.kind]?.name || 'Search results',
      rows: P.plan.map(e => ({ item: publicView(e.item), slot: e.item.slot, prize: e.item.uid === st.prize, fits: hasDestination(e) })) };
    return { results, key, type: 'take', st, need: 0.35, label, ok: n > 0, items, pickup, want };
  }
  // Keep valid addresses in a replacement pack; try the same exact repack before spilling.
  swapPlan(pack) {
    const p = this.player, kept = [], pending = [], grid = new Uint8Array(pack.w * pack.h);
    for (const it of p.inv) {
      if (it.at && fitsAt(pack, grid, it, it.at.x, it.at.y, it.at.r)) {
        kept.push(it); mark(pack, grid, it, it.at);
      } else pending.push(it);
    }
    const { plan, moves } = planFit(pack, kept, pending);
    const all = [...(moves.length ? moves : kept.map(item => ({ item, at: item.at }))), ...plan];
    const left = plan.filter(e => !e.at), kg = loadKg(pack, all.filter(e => e.at).map(e => e.item), p.pockets);
    return { all, left, kg, speed: p.speed * speedMul(kg, p.freeKg) };
  }
  packTerms(it) {
    if (it.pack === 'issue') return 'Free issue';
    if (it.uid === this.packOut) return 'Owned copy';
    return it.pack === 'patrol' ? 'Field use only · returned at exit' : 'Yours if extracted.';
  }
  swapOffer(k) {
    const old = this.player.pack, next = k.item, plan = this.swapPlan(next);
    const allowed = packAllowed(next.pack, this.tier), upgrade = packCells(next) > packCells(old);
    // Bind confirmation to the physical pickup, displaced UID and exact spill. A changed
    // fit must be previewed again; holding interact cannot answer the second prompt.
    const spill = plan.left.map((e) => e.item);
    const ok = allowed && !spill.some(item => item.noDrop);
    const signature = spill.length ? JSON.stringify([k.id, old.uid, ...spill.map((it) => it.uid)]) : null;
    const confirm = signature && signature === this.pendingPackSwap;
    const action = confirm ? 'confirm' : upgrade ? 'take' : 'change';
    const verb = confirm ? 'Confirm spill' : upgrade ? 'Take and fit' : 'Swap back / Change pack';
    const preview = message('{action}: {pack} · {from} → {to} cells · {speed} m/s · drop {old} · {terms}', {
      action: message(verb), pack: this.cargoName(next), from: packCells(old), to: packCells(next), speed: plan.speed.toFixed(1), old: this.cargoName(old), terms: message(this.packTerms(next)),
    });
    const label = !allowed ? message('{pack}: not allowed at this tier', { pack: this.cargoName(next) })
      : !ok ? message('No room in the pack') : spill.length ? message('{preview} · Leave here: {pieces}', { preview, pieces: spill.map((it) => this.cargoName(it)) }) : preview;
    return { key: 'swap' + k.id, type: 'swap', st: k, need: 1.0, ok, label, pickup: k, verb, action, plan, signature };
  }
  removePickup(k) { const i = this.pickups.indexOf(k); if (i >= 0) this.pickups.splice(i, 1); }
  // Take pieces from a searched container or the floor. `only` limits it to one piece and
  // `at` asks for a place (the bag screen); otherwise the take plan decides.
  take(items, pickup = null, only = null, at = null) {
    const taken = new Set(only ? (this.addInv(only, at) ? [only] : []) : this.storePlan(this.takePlan(items)).map(e => e.item));
    if (!taken.size) return 0;
    for (let i = items.length - 1; i >= 0; i--) if (taken.has(items[i])) items.splice(i, 1);
    if (pickup && !items.length) { this.removePickup(pickup); if (pickup.floorKey) this.chapter?.rememberFloor(pickup.floorKey); }
    if (this.chapter && !pickup) {
      const id = this.cont.findIndex(c => c.items === items);
      if (id >= 0) this.chapter.rememberContainer(id, items);
    }
    this.sfx('pickup');
    const left = items.filter((i) => i.kind !== 'pack').length;
    if (left && !only) this.toast(message('No room for {count} more: left here', { count: left }), '#ffb86a', 'warning');
    return taken.size;
  }
  swapPack(k, action = 'take') {
    const p = this.player, old = p.pack;
    if (!k || k.kind !== 'pack' || !this.pickups.includes(k) || dist(k.x, k.z, p.x, p.z) >= 1.8 || !this.cargoReachable(k)) return false;
    const { ok, plan: S, signature, action: expected } = this.swapOffer(k);
    if (!ok || action !== expected) return false;
    if (signature && action !== 'confirm') { this.pendingPackSwap = signature; return false; }
    this.pendingPackSwap = null;
    this.removePickup(k);
    p.pack = { ...k.item };
    p.inv = S.all.filter((e) => e.at).map((e) => { e.item.at = { ...e.at }; return e.item; });
    for (const e of S.left) { delete e.item.at; this.dropPickup(this.floorKind(e.item), p.x, p.z, { item: e.item }); }
    this.dropPickup('pack', p.x, p.z, { item: old });
    this.reweigh();
    this.sfx('pickup');
    this.toast(message('Now carrying the {w}x{h} pack', { w: p.pack.w, h: p.pack.h }), '#ffd76a', `pack_${p.pack.pack}`);
    return true;
  }

  // ---- bag screen actions: the HUD calls these between steps; all deterministic ----
  findCargo(uid) {
    const p = this.player;
    const i = p.inv.findIndex((it) => it.uid === uid);
    if (i >= 0) return { item: p.inv[i], where: 'inv', i };
    const j = p.pockets.findIndex((it) => it && it.uid === uid);
    return j >= 0 ? { item: p.pockets[j], where: 'pocket', i: j } : null;
  }
  // Move a carried piece to a grid cell, turned or not.
  bagMove(uid, x, y, r = 0) {
    const p = this.player, f = this.findCargo(uid);
    if (!f) return false;
    if (!fitsAt(p.pack, occupancy(p.pack, p.inv, f.item), f.item, x, y, r)) return false;
    if (f.where === 'pocket') { p.pockets[f.i] = null; p.inv.push(f.item); }
    f.item.at = { x, y, r };
    this.reweigh();
    return true;
  }
  bagSort() {
    const p = this.player, pieces = p.inv.filter(it => it.at), places = denseLayout(p.pack, pieces);
    if (!places) return false;
    pieces.forEach((it, i) => { it.at = places[i]; });
    return true;
  }
  bagSwapPlan(uid, otherUid) {
    const p = this.player, a = this.findCargo(uid), b = this.findCargo(otherUid);
    if (a?.where !== 'inv' || b?.where !== 'inv' || a.item === b.item) return null;
    const grid = occupancy(p.pack, p.inv.filter((i) => i !== a.item && i !== b.item));
    const changes = [];
    for (const [it, dest] of [[a.item, b.item], [b.item, a.item]]) {
      if (!dest.at) return null;
      const { x, y } = dest.at, upright = it.at?.r ?? 0;
      const r = [upright, 1 - upright].find(r => fitsAt(p.pack, grid, it, x, y, r));
      if (r == null) return null;
      const at = { x, y, r }; mark(p.pack, grid, it, at); changes.push({ it, at });
    }
    return changes;
  }
  bagSwap(uid, otherUid) {
    const changes = this.bagSwapPlan(uid, otherUid);
    if (!changes) return false;
    for (const { it, at } of changes) it.at = at;
    this.reweigh(); return true;
  }
  // Quick pockets hold medkits only: that is what key 1 reaches for.
  bagPocket(uid, slot) {
    const p = this.player, f = this.findCargo(uid);
    if (!f || f.item.kind !== 'med' || !Number.isInteger(slot) || slot < 0 || slot >= p.pockets.length) return false;
    const other = p.pockets[slot];
    if (f.where === 'inv') {
      if (other) { other.at = f.item.at; p.inv[f.i] = other; }
      else p.inv.splice(f.i, 1);
      delete f.item.at;
    } else p.pockets[f.i] = other;
    p.pockets[slot] = f.item;
    this.reweigh();
    return true;
  }
  bagDrop(uid) {
    const p = this.player, f = this.findCargo(uid);
    if (!f || f.item.noDrop || (this.mode === 'tutorial' && f.item.tutorial)) return false;
    if (f.where === 'inv') p.inv.splice(f.i, 1); else p.pockets[f.i] = null;
    delete f.item.at;
    this.dropPickup(this.floorKind(f.item), p.x, p.z, { item: f.item });
    this.reweigh();
    return true;
  }
  // Searched containers and floor cargo within reach, for the bag screen.
  reachBlocks() {
    const p = this.player, near = [];
    for (const [ox, oz] of [[0, 0], [-7, 0], [7, 0], [0, -7], [0, 7], [-7, -7], [7, -7], [-7, 7], [7, 7]]) { const b = this.world.blockIndex(p.x + ox, p.z + oz); if (!near.includes(b)) near.push(b); }
    return near;
  }
  cargoReachable(source) {
    const p = this.player;
    return this.sameLevel(source, p) && this.world.hasLos(p.x, p.z, source.x, source.z);
  }
  nearby() {
    const p = this.player, w = this.world, out = [];
    for (const bi of this.reachBlocks()) for (const c of w.blocks[bi].containers) {
      const st = this.cont[c.id];
      if (st.opened && st.items?.length && dist(c.x, c.z, p.x, p.z) < 2.3 && this.cargoReachable(c)) for (const item of st.items) out.push({ ref: 'c' + c.id, container: c, item, items: st.items, pickup: null });
    }
    for (const k of this.pickups) if (k.item && dist(k.x, k.z, p.x, p.z) < 1.8 && this.cargoReachable(k)) out.push({ ref: 'f' + k.id, item: k.item, items: [k.item], pickup: k });
    return out;
  }
  bagTake(ref, uid, at = null) {
    const n = this.nearby().find(e => e.ref === ref && e.item.uid === uid);
    if (!n) return false;
    if (n.item.kind === 'pack') return this.swapPack(n.pickup);
    return this.take(n.items, n.pickup, n.item, at) > 0;
  }
  cheapestCargo() { let best = null; for (const it of this.player.inv) if (!best || worth(it) < worth(best)) best = it; return best; }
  atBroker() {
    const p = this.player, w = this.world;
    return w.blocks[w.blockIndex(p.x, p.z)].pois.some((poi) => poi.type === 'broker' && dist(poi.x, poi.z, p.x, p.z) <= 3.2);
  }
  // The street broker pays 80% of a piece's public bid in raid Credits (doc 64).
  brokerPrice(it) { return Math.round(worth(it) * BROKER_SHARE); }
  brokerSell(uid, quiet = false) {
    const p = this.player, f = this.findCargo(uid);
    if (!f || f.where !== 'inv' || ['med', 'resource'].includes(f.item.kind) || f.item.key || (!quiet && !this.atBroker())) return 0;
    const credits = this.brokerPrice(f.item);
    p.inv.splice(f.i, 1);
    p.credits += credits;
    this.reweigh();
    if (!quiet) { this.toast(message('Broker paid {credits} Credits (at risk until you extract)', { credits }), '#ffd76a', 'credits'); this.sfx('coin'); }
    return credits;
  }

  // E is pressed, never held (interact.js): an instant fires, a wait runs while in reach,
  // and a confirmation takes a second press.
  updateInteract(dt, input) { updateInteraction(this, dt, input); }
  resetInteract() { dropWait(this); this.confirmKey = null; this.confirmT = 0; }

  completeInteract(it) {
    if (it.onDone) return it.onDone(this, it);
    if (it.type === 'practiceChest') { this.practice.openChest(this); return; }
    const p = this.player, rl = this.rLoot;
    switch (it.type) {
      case 'car': useCar(this, it); break;
      case 'strike': {
        const origin=skillOrigin(this,'m1','meleeStrike');
        this.playerHit(it.st, this.skillBuild.slots.m1.params.damage, 'melee', { origin, source: 'Melee strike', aimed: true });
        this.runeEvent('cast',{slot:'m1',origin,point:{x:p.x,z:p.z,fy:this.bodyY(p)},angle:p.face});
        this.emit({ t: 'slash', x: p.x, z: p.z, angle: p.face, r: 1.6, half: 0.4, col: [1, 0.8, 0.3] });
        this.sfx('thump', p.x, p.z); break; }
      case 'container': this.openContainer(it.c, it.st); this.chapter?.rememberContainer(it.c.id, it.st.items); break;
      case 'deployReel':
        p.reels--; p.air.reeled = true; this.sfx('deploy'); this.toast('Spindle Reel braking', '#9fe8ff', 'spindle_reel'); break;
      case 'take': this.take(it.items, it.pickup); break;
      case 'swap': this.swapPack(it.pickup, it.action); break;
      case 'cache': {
        if(!this.allowsFieldDrafts() || it.st.used || !cacheTerms(p.credits,this.cachePrice,optionsLeft(p)).canBuy)break;
        const price=this.cachePrice; p.credits -= price;
        this.cachePrice = Math.round(this.cachePrice * 1.35);
        it.st.used = true;
        // Early supply-cache stock is slightly plainer; quantity and guaranteed reward tiers stay intact.
        this.draft('Supply Cache',2,0,this.quality(it.poi.zone)*(this.pressT<180?.85:1),{price});
        this.emit({ t: 'pickup', x: it.poi.x, z: it.poi.z, col: [0.2, 0.9, 1] });
        break;
      }
      case 'shrine': {
        if(!this.allowsFieldDrafts() || it.st.used || !optionsLeft(p) || p.hp<=p.maxHp*.1)break;
        // Blood Shrine: 25% of current health for a floor-1 draft (better Prototype odds), plus a small burst.
        it.st.used = true;
        const before = p.hp;
        p.hp = Math.max(1, p.hp * 0.75);
        this.recordHealthLoss(before - p.hp, 'shrine', 'Blood Shrine', {}, before);
        this.emit({ t: 'hurt', amount: 5, angle: 0 });
        this.draft('Signal Shrine',3,1,this.quality(it.poi.zone));
        this.spawnWave(3, { near: it.poi, rmin: 10, rmax: 18 });
        break;
      }
      case 'terminal': {
        it.st.used = true;
        this.intel++;
        this.progress('intel');
        this.stow({ uid: `intel${this.districtStep}:${it.poi.id}`, kind: 'loot', name: 'Intel Shard', value: Math.round(120 * (1 + 0.1 * it.poi.zone)) }, it.poi.x, it.poi.z);
        let revealed = 0;
        for (const e of this.world.extractions) if (e && !this.poi[e.id].known) { this.poi[e.id].known = true; revealed++; }
        if (this.approach) {
          finishApproach(this); initOrders(this, this.pendingOrders); revealJobs(this, null, true); this.noteAt = this.time + MAINLINE.NOTE_GAP; break;
        }
        if (!this.quiet) revealJobs(this);   // the terminal also lists who is asking for help (after a lesson's handoff)
        this.relay(revealed ? 'Relay: Terminal cracked. All extraction points are on your map. Contacts inbound.' : 'Relay: Intel secured. Contacts inbound.');
        this.spawnWave(rl.irange(3, 6), { near: it.poi });
        this.sfx('contract');
        break;
      }
      case 'broker': {
        // Proceeds are raid Credits, at risk until extraction: the broker is not a second exit (doc 60).
        let credits = 0;
        for (const i of p.inv.filter((k) => k.kind === 'loot' && !k.key)) credits += this.brokerSell(i.uid, true);
        this.toast(message('Broker paid {credits} Credits (at risk until you extract)', { credits }), '#ffd76a', 'credits');
        this.sfx('coin');
        break;
      }
      case 'passage': this.crossPassage(); break;
      case 'extract':
        if ((this.chapter || exitInfo(this, it.poi).open) && !this.boss?.active && !this.script?.blockExtract) { this.jobs.exit = it.poi.name; this.finish('extracted'); }
        break;
      case 'job': completeJobInteract(this, it); break;
      case 'comm': completeCommStep(this, it); break;
      case 'event': completeEventInteract(this, it); break;
      case 'clerk': openStall(this, it.ev); break;
      case 'order': completeOrderInteract(this, it); break;
      case 'flare': fireFlare(this); break;
      case 'fitting': takeFitting(this, it.site); break;
      case 'boss':
        if (!gateOffer(this).ok) break;
        if (this.nest && !this.nest.opened) { openNest(this, 'rite'); this.banner('THREEFOLD RETURN', 'The inner entrance answers at the cable works.', '#9fe8ff'); }
        else { it.st.used = true; startBoss(this); }
        break;
      case 'station': this.emit({ t: 'station', id: it.poi.station }); break;
      case 'lift':
        if (it.poi.express || it.poi.returnLift) rideLift(this, it.poi);
        else if (this.world.circleFree(it.poi.to.x, it.poi.to.z, p.r)) { Object.assign(p, it.poi.to); this.world.place(p); }
        break;
      case 'roost':
        if (!this.boss?.active) { it.st.used = true; startBoss(this, 'finial', this.world.towers[it.poi.tower].arena); }
        break;
      case 'deploy': this.emit({ t: 'deploy' }); break;
      case 'cabin': setCabinPose(this, this.cabinPose ? null : it.st); break;
      case 'door': completeDoor(this, it); break;
      case 'window': breakWindow(this, it.win); break;
      default: break;
    }
  }

  reportSearch(items) {
    if (!items.length) return;
    const gear = items.filter(it => it.kind === 'gear').sort((a, b) => b.rarity - a.rarity || b.ilvl - a.ilvl)[0];
    if (gear) this.toast(message('Found sealed {quality} gear: Item Power {power}', { quality: message(RARITY[gear.rarity].name), power: gear.ilvl }), RARITY[gear.rarity].css, 'loot');
    else this.toast(message('Searched: {count} pieces inside', { count: items.length }), '#cfd8e0', 'loot');
  }

  openContainer(c, st) {
    const rl = this.rLoot;
    if (st.opened) return;
    st.opened = true;
    this.searched++;
    this.progress('search');
    this.noise(c.x, c.z, searchNoise(c, st));
    this.sfx('open', c.x, c.z);
    takeKey(this, c);
    const Z = ZONES[Math.max(c.zone, 0)];
    if (this.script && this.script.onContainer && this.script.onContainer(this, c)) return;
    if (st.host) {
      // Hosts belong to the enemy: opening one triggers an ambush (doc 08, R-11).
      this.toast('HOST! The container was colonised.', '#b6ff5a', 'host');
      this.emit({ t: 'explode', x: c.x, z: c.z, r: 2.5, col: [0.5, 1, 0.3], shake: 0.25 });
      const kinds = [];
      for (let i = 0; i < rl.irange(2, 3); i++) kinds.push(rl.pick(['walker', 'skitter', 'walker']));
      this.spawnPack(c.x, c.z, kinds, { state: 'revealing', spread: 3, noElite: true });
    }
    // Contents: sellables, sometimes gear, credits, the odd medkit. Cargo waits in the
    // container until it is taken; what does not fit stays there (doc 61). Small
    // containers and vehicle compartments roll their own tables.
    st.items = [];
    radioIn(this, c, st);
    floatIn(this, c, st);
    ordersOnOpen(this, c, st);
    // A Secured sector pays in volume (doc 21, L3): one container in four holds an extra find.
    const sl = this.sectorLevel(c.x, c.z), boost = sl >= 2 ? OPS.LOOT_L2 : 1;
    this.lootBoost = boost;
    const grade = this.stockGrade(c, st.locked);
    if (sl >= 3 && rl.chance(OPS.EXTRA_L3)) st.items.push(rollSellable(rl, c.zone, 0.4 + 0.12 * Z.loot, null, grade));
    if (kindContents(this, c, st)) {
      const prize = st.prize && st.items.find((it) => it.uid === st.prize);
      if (prize) this.toast(message('High-value find: {item} · Item Power {power}', { item: this.cargoName(prize), power: prize.ilvl }), '#ffd76a', 'loot');
      else if (st.items.length) this.toast(message('Searched: {count} pieces inside', { count: st.items.length }), '#cfd8e0', 'loot');
      this.reportSearch(st.items);
      return;
    }
    const count = 1 + (rl.chance(0.3) ? 1 : 0) + (st.host ? 1 : 0) + (st.locked ? 1 : 0);
    for (let i = 0; i < count; i++) st.items.push(rollSellable(rl, c.zone, (0.4 + 0.12 * Z.loot) * boost, null, grade));
    const gearChance = (st.locked ? 0.3 : 0.14) * (0.8 + 0.2 * Z.loot) * boost;
    if (rl.chance(gearChance)) st.items.push(this.fieldGear(c, st));
    if (rl.chance(0.5)) { const cr = this.addCredits(rl.irange(6, 14) * (1 + 0.3 * c.zone)); this.toast(message('+{count} Credits', { count: cr }), '#7fe9ff', 'credits'); }
    if (rl.chance(0.1)) { const med = this.medkit(); if (!this.stowMedkit(med)) st.items.push(med); }
    if (st.host && rl.chance(0.6)) { st.items.push(this.resource('sample')); }
    // A found pack sets down beside the container, its grid and weight in plain view.
    if (rl.chance(DRONE_FIND * (1 + 0.3 * c.zone))) st.items.push(droneCase(rl));
    if (this.tier >= 2 && rl.chance(PACK_CHANCE)) {
      const type = this.tier === 3 && rl.chance(0.25 + 0.1 * c.zone) ? 'ranger' : 'patrol';
      this.dropPickup('pack', c.x, c.z, { item: packItem(rl, type) });
    }
    this.reportSearch(st.items);
  }

  // Nests start their wave when the player walks in (doc 17, section 4).
  checkNests() {
    const p = this.player, w = this.world;
    for (const poi of w.blocks[w.blockIndex(p.x, p.z)].pois) {
      if (poi.type !== 'nest') continue;
      const st = this.poi[poi.id];
      if (st.used) continue;
      if (!st.active && dist(p.x, p.z, poi.x, poi.z) < poi.r) {
        st.active = true;
        const g = `nest${poi.id}`;
        this.groups[g] = { alive: 0 };
        this.banner('NEST CLEARING', 'Kill everything that crawls out.', '#ff4d9a');
        const zm = ZONES[poi.zone].mimics;
        const kinds = [];
        for (let i = 0; i < 7; i++) kinds.push(this.rSpawn.pick(zm));
        this.spawnPack(poi.x, poi.z + 5, kinds, { state: 'revealing', spread: 9, group: g, noElite: true });
        this.spawnPack(poi.x, poi.z - 5, ['brute'], { state: 'revealing', spread: 3, group: g, elite: true });
      } else if (st.active && this.groups[`nest${poi.id}`].alive <= 0) {
        st.used = true; st.active = false;
        this.toast('Nest cleared', '#ff8ac0', 'complete');
        this.dropPickup('gear', poi.x + 3, poi.z + 3, { item: rollGear(this.rLoot, { tier: this.tier, zone: poi.zone, nl: this.nl, source: 'elite' }) });
        this.dropPickup('sample', poi.x + 4, poi.z + 2);
        this.dropPickup('sample', poi.x + 2, poi.z + 4);
        this.dropCase({x:poi.x+4,z:poi.z+4},1,this.quality(poi.zone),'nest:'+this.districtStep+':'+poi.id);
      }
    }
  }

  // ---- choices (boss cache) ----
  // `cards` describes any option that is not a run item (a curse, a face-down card): id to
  // { name, desc, tag, col, glyph }.
  offerChoice(title, ids, onPick, cards = null) {
    if (!ids.length || this.over) return;
    if(this.choice){this.rewards.push(()=>this.offerChoice(title,ids,onPick,cards));return;}
    // A card choice holds the simulation still: it dismisses the Clerk's counter first.
    closeStall(this, 'paused');
    this.choice = { title, ids, onPick, cards };
    this.emit({ t: 'choice' });
  }
  pickChoice(i) {
    const c = this.choice;
    if (!c || !Number.isInteger(i) || i<0 || i>=c.ids.length) return;
    this.choice = null;
    c.onPick(c.ids[i]);this.nextReward();
  }

  // ---- end of raid ----
  finish(outcome, ending = null) {
    if (this.over) return;
    this.choice=null;this.rewards.length=0;
    const p = this.player;
    p.dash = p.chain = null; p.breakChain = false;
    if (outcome === 'dead' && ending !== 'abandon' && (p.hp <= 0 || typeof ending === 'object' && ending)) this.onPresentation?.('operator.fall', p);
    if (this.mode === 'range') { this.over = true; p.dead = true; return; }
    closeStall(this, 'over');
    // Leaving between periodic saves must not rewind the chosen carrier's clock.
    this.chapter?.ctx.save();
    this.over = true;
    p.dead = outcome !== 'extracted';
    const value = this.carryValue();
    const extracted = outcome === 'extracted';
    // Extraction Bonus = V x (0.05 x Zmax + 0.25 x NL at exit) (doc 19, section 4).
    const bonus = extracted && !this.chapter ? Math.round(value * (0.05 * this.zmax + 0.25 * this.nl)) : 0;
    const payMul = (1 + 0.1 * this.zmax) * (1 + 0.15 * (this.tier - 1)) * (1 + this.gear.credits / 100);
    let contractPay = 0;
    if (extracted) for (const c of this.contracts) if (c.have >= c.need) contractPay += Math.round(100 * payMul);
    // Cargo goes home without its grid place; medkits are raid supplies and stay behind.
    // Extracting brings the pack, its cargo and the Credits (converted once); any other ending
    // freezes the cargo for an assigned drone and loses the pack (doc 62).
    // Contract work is counted here and Command's pieces are taken out of what goes home (doc 21).
    const done = ordersResult(this, p.inv.filter((i) => i.kind !== 'med' && i.kind !== 'resource').map(({ at, ...it }) => it), extracted), cargo = done.cargo;
    // Only a lethal writer supplies a loss. A debug/legacy forced ending must not blame
    // an earlier hit the operator survived, and abandonment must not change settlement.
    const endKind = extracted ? 'extracted' : outcome === 'curfew' ? 'curfew' : ending === 'abandon' ? 'abandon' : 'unknown';
    const endLabel = { extracted: 'Extraction', curfew: 'Curfew', abandon: 'Raid abandoned', unknown: 'Unknown cause' };
    const cause = outcome === 'dead' && ending && typeof ending === 'object' ? { ...ending } :
      { kind: endKind, source: endLabel[endKind], monster: null, attack: null };
    const eligibleValue = cargoWorth(cargo);
    this.result = {
      // These counters describe this load only. The lift may split the frozen cargo later.
      lostCargoValue: extracted ? 0 : eligibleValue, keptCargoValue: extracted ? eligibleValue : 0,
      lostSamples: extracted ? 0 : this.samples, lostCores: extracted ? 0 : this.cores,
      expiredMeds: [...p.pockets, ...p.inv].filter(it => it?.kind === 'med').length,
      cause, recentLosses: this.recentLosses.map(loss => ({ ...loss })),
      mode: this.mode, outcome, tier: this.tier, classId: p.classId,
      value, bonus, contractPay, bossCash: this.bossCash,
      credits: p.credits, creditCash: extracted ? Math.floor(p.credits * CREDIT_CASH) : 0, drone: this.drone, taken: Math.round(this.taken),
      penalty: this.civKills * 50, inv: extracted ? cargo : [], cargo: extracted ? [] : cargo, lost: extracted ? 0 : cargo.length,
      pack: extracted ? { ...p.pack } : null, packOut: this.packOut, packName: p.pack.name,
      abandonedPack: this.packOut && this.packOut !== p.pack.uid ? this.startPack.name : null,
      samples: extracted ? this.samples : 0, cores: extracted ? this.cores : 0, bossKilled: extracted && this.bossKilled,
      kills: this.kills, elites: this.elites, civKills: this.civKills, accessories: p.itemCount, unions:p.links.length, level: p.level,
      // Class experience is earned on any ending, a boss killed before dying included (doc 64, Package 7).
      classXp: this.chapter ? null : raidXp({ level: p.level, kills: this.kills, elites: this.elites, boss: this.bossKilled, extracted, jobs: this.jobs.xp }),
      signature: this.signatureDropped, payoffs: { ...this.payoffs }, exit: extracted ? this.jobs.exit : null, jobs: this.priorJobs.concat(this.jobs.list.filter((j) => j.state === 'done' || j.state === 'failed').map((j) => ({ name: j.name, stars: j.stars, failed: j.state === 'failed' }))),
      zmax: this.zmax, nl: this.nl, clock: this.clock, seconds: this.time, searched: this.searched,
      contracts: this.contracts.map((c) => ({ label: c.label, done: c.have >= c.need })),
      orders: done.orders, events: this.evts.done,
      mainline: this.mainline ? { beat: this.mainline.beat.id, taught: this.mainline.taught, recognized: this.mainline.recognized, stage: this.mainline.stage } : null, first: this.opening,
      // A Margin Clerk loan is settled by the profile once for this deployment, on any ending.
      deployId: this.deployId, loan: this.clerk && this.clerk.loan ? { ...this.clerk.loan } : null,
      clerk: this.clerk ? { on: this.clerk.on, shown: this.clerk.shown, log: this.clerk.log.slice() } : null,
    };
    this.emit({ t: 'over', outcome });
    this.sfx(extracted ? 'win' : 'lose');
  }
}

// Convenience wrapper so tests and the game share one stepping contract.
export function stepRaid(raid, dt, input) {
  // Input locks and a cutscene's hold are honoured here, in one place (sim/locks.js, H4).
  raid.step(dt, lockInput(raid, input));
  if (raid.mode === 'raid' && !raid.quiet && !raid.over) raid.checkNests();
}

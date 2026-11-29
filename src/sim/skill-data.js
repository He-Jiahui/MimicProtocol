// Active kits keep doc 18's four slots; each class has its own resource (doc 64, Package 2).
// Distances are meters, times are seconds and bonus fractions are additive unless named Mul.
// Numbers the plan marks (start) are tuning guesses, not tested results.
export const CLASS_RESOURCE = {
  // Charges pay for M2. Each thrust that lands on a hostile adds a combo point; three load one
  // charge. Wreckage left by spent traps is banked for the double (start values).
  seamwright: { max: 3, start: 1, meter: 'charges', label: 'CHARGES', combo: 3, wreckMax: 6 },
  // Death marks: a carry max of six so the HUD pips work (tuning guess, not a Cap system).
  surveyor: { max: 6, start: 0, meter: 'deathMarks', label: 'DEATH MARKS' },
  // Cells: one per 24 landed M1 rounds (start), no decay. A clean dodge pays 8 rounds.
  rifleman: { cells: 6, roundsPerCell: 24, dodgeRounds: 8, tickRounds: 4 },
  // Momentum: falls 25 a second after 2 s without a hit. A clean dodge pays 25.
  blade: { max: 100, decayDelay: 2, decay: 25, dodge: 25, tick: 5 },
  // sweepRadio: Radio a sentry sweep restores when it hits anything (t273u tuning guess).
  summoner: { reserveMax: 100, reserveStart: 80, passive: 1.5, travel: 0.6, radioMax: 80, refund: 12, sweepRadio: 0.3 },
  // Venom lives on the host and has no meter. A clean dodge Venoms every hostile within 4 m.
  toxic: { dodgeRadius: 4, tickRange: 6 },
};
// A clean dodge also gives back this share of the S cooldown still running.
export const DODGE_REFUND = 0.4;

const slot = (key, behavior, name, desc, params) => ({ key, behavior, name, desc, params });
export const SUMMON_SHOTS = {
  // A sentry sweeps its fan (halfArc either side of its lane) with `pellets` rounds a cycle, each
  // `pelletWidth` m either side of its line; a body takes at most one round a sweep. Tuning
  // guesses (t273u): hp 180 (was 120), shotInterval 0.18 (was 0.26), pellets 31, pelletWidth 0.2.
  // 31 rounds 0.2 m wide leave no gap a 0.32 m body could stand in at the 16 m range.
  sentry: { shotRange: 16, shotInterval: 0.18, damage: 14, hp: 180, markMul: 1.4, halfArc: 0.9, pellets: 31, pelletWidth: 0.2 },
  drone: { shotRange: 14, shotInterval: 0.26, damage: 7 }, // Hive Core item
};
export const VENOM_DPS = 3; // per stack; Venom ticks at 4 Hz
const venom = { venomStacks: 5, venomTime: 6 };
const wither = { perStack: 0.2, ruptureMul: 0.7 };
// The Rifleman's mark burst: 20 x (1 + 0.25 x Suppression) within 2.5 m of the body.
const markBurst = { burstDamage: 20, burstPerStack: 0.25, burstRadius: 2.5 };

export const SKILL_KITS = {
  // Field trial values: distances, timings and yields are starting guesses.
  seamwright: [
    // knock is extra shove along the thrust, on top of the ordinary impact push.
    slot('M1', 'seamThrust', 'Seam Thrust', 'Thrust the driver into the bodies ahead and shove them back. A thrust that lands on a hostile adds a combo point; three load a trap charge.',
      { interval: 0.36, range: 3.4, halfArc: 1.0, damage: 20, knock: 5, noise: 8, combo: 1 }),
    // A trap is armed after delay, fires once on the hostiles inside, holds for linger, then
    // breaks into wreckage; one never fired breaks after life. Traps link to the one set before.
    slot('M2', 'fuseTack', 'Fuse Tack', 'Spend a charge to tack a trap at the cursor. After 0.8 s it fires on the hostiles inside: damage, 1.2 s of paralysis and a slow. It holds 3 s, then breaks into wreckage. Traps link with a live line that cuts hostiles crossing it.',
      { cd: 2, range: 7, radius: 2.6, delay: 0.8, damage: 40, stun: 1.2, slow: 2, linger: 3, life: 10,
        linkDamage: 14, linkCd: 0.6, linkRange: 12, linkWidth: 0.2, wreckLife: 20, pickup: 1.1, quickDelay: 0.3, quickLinger: 1 }),
    slot('S', 'slipStep', 'Slip Step', 'Dash 4 m in your movement direction.',
      { cd: 4, distance: 4, duration: 0.2, iframes: 0.23 }),
    // The double: life + perWreck for each banked wreckage, spent at the cast. It thrusts every
    // interval, sets up to `traps` traps of its own and draws hostile fire like a posted gun.
    slot('R', 'patternDouble', 'Pattern Double', 'Cut a double of yourself for 6 s, +1.5 s for each wreckage you carry (all spent). It thrusts at hostiles, sets one trap of its own and draws their fire.',
      { cd: 24, minCd: 10, life: 6, perWreck: 1.5, hp: 72, traps: 1, interval: 0.6, speed: 5.6, seek: 10, leash: 9, trapWait: 0.5 }),
  ],
  // Offset Reader: mark, break, stake. Every number is a tuning guess. lock: how far from the
  // cursor a dart picks its hostile; turn: how fast it steers (rad/s); marks: how many bodies
  // hold a mark at once. window: how long after a break a death still pays; ultCut: what it
  // takes off the R clock. seek: stake reach; leash: how close a tether is held; throw: metres
  // the expiry knocks a tether off the stake.
  surveyor: [
    slot('M1', 'tracerIndex', 'Tracer Index', 'Fire a seeking survey dart that steers onto the hostile nearest your cursor. A hit marks it; you hold one mark, and a new mark clears the old one.',
      { interval: 0.48, range: 29, speed: 64, damage: 21, lock: 4, turn: 6, marks: 1 }),
    slot('M2', 'offsetBreak', 'Offset Break', 'Break every mark: hostiles within 3.2 m of each are stunned for 1.2 s and slowed for 2 s. A marked hostile that dies breaks the same way. A hostile that dies inside a break pays a death mark and takes 3 s off Datum Stake.',
      { cd: 4, radius: 3.2, stun: 1.2, slow: 2, window: 1.2, ultCut: 3, pop: 0 }),
    slot('S', 'chainStep', 'Chain Step', 'Dash 5 m in your movement direction.',
      { cd: 4, distance: 5, duration: 0.24, iframes: 0.25 }),
    slot('R', 'datumStake', 'Datum Stake', 'Spend death marks to drive a stake here. It tethers one hostile within 12 m per mark, pays only for those it reaches and burns them for 5 s. A tethered death refunds its mark and breaks. When the stake lifts, tethers take 34 and are thrown clear.',
      { cd: 22, minCd: 10, seek: 12, life: 5, dps: 8, leash: 1.6, burst: 34, throw: 5 }),
  ],
  rifleman: [
    slot('M1', 'burstRifle', 'Burst Rifle',
      'Three-round bursts. Each hit adds Suppression (max 3); every 24 rounds that land load a cell (max 6).',
      { interval: 0.42, shots: 3, spacing: 0.07, spread: 0.022,
        damage: 9, range: 46, brandCap: 3, brandTime: 4, noise: 18, focusRounds: 0, roundsPerCell: CLASS_RESOURCE.rifleman.roundsPerCell }),
    // dischargeLength and dischargeWidth shape Line Discharge (tree); unused by the base shot.
    slot('M2', 'piercingLine', 'Piercing Line',
      'Piercing shot, +25% per Suppression stack. Each Suppressed body it hits bursts within 2.5 m. Free when ready; tap again during recovery to spend one cell without delaying the free shot.',
      { cd: 5, damage: 46, range: 42, width: 0.7, perStack: 0.25, ...markBurst, noise: 24, dischargeLength: 12, dischargeWidth: 1.2 }),
    // towardMul (within towardArc of a Suppressed enemy) equals remainingMul until a tree node changes it.
    slot('S', 'tacticalRoll', 'Tactical Roll',
      '5 m roll with invulnerability. Refunds 30% of M2 near suppressed enemies.',
      { cd: 5, distance: 5, duration: 0.26, iframes: 0.3, refundRange: 10, remainingMul: 0.7, towardMul: 0.7, towardArc: Math.PI / 3 }),
    slot('R', 'barrage', 'Suppressive Barrage',
      'Aim a 4 s barrage. Spend all cells for +10% direct round damage each. Spend six to paint visible hostiles in the final cone.',
      { cd: 24, duration: 4, moveMul: 0.5, interval: 0.08,
        seekRange: 28, halfArc: 0.75, spread: 0.2, damage: 11, range: 34, noise: 22, perCell: 0.1, pierce: 0 }),
  ],
  blade: [
    slot('M1', 'threeStrike', 'Three-Strike Combo',
      'Three melee hits, +9 momentum per enemy struck (two a swing). The third applies Exposed and knocks a plate fragment loose beyond a fresh target.',
      { interval: 0.3, finisherInterval: 0.5, damage: 22, finisherDamage: 36,
        gain: 9, builderTargets: 2, range: 3.4, closeRange: 1.1, halfArc: 1.05,
        brandTime: 6, comboTime: 1.3, stepSpeed: 9, stepTime: 0.07, noise: 8, soloGain: 0,
        fragDistance: 1.5, fragBehind: 2, fragLife: 6, fragMax: 3, fragBarrier: 0.15, fragBarrierTime: 4 }),
    slot('M2', 'latchcut', 'Latchcut',
      'Aim at an on-screen hostile in the fan along your cursor. The first leap can reach any such hostile. Each landing spends 20 momentum and deals 24 plus a quarter of your momentum before payment. Fresh targets come first; Lunge breaks the chain.',
      // The first-leap half-angle is a tuning guess, in radians.
      { cd: 0, cost: 20, range: 4, halfArc: 0.6, spacing: 0.2, damage: 24, perPoint: 0.25 }),
    slot('S', 'lunge', 'Lunge Dash',
      '6 m dash through enemies. A hit starts the next combo at strike 2. Crossing a plate fragment, on foot or lunging, gives a barrier of 15% health for 4 s.',
      { cd: 4, distance: 6, duration: 0.18, iframes: 0.28, radius: 1.4, damage: 30, comboTime: 1.6, exposeTime: 0, missMul: 1 }),
    slot('R', 'shearwake', 'Shearwake',
      'Carry a cutting ring for 5 s. Every half second and at each paid landing, a pulse that hits builds 8 momentum and refreshes Red Fray. Keep cutting between leaps.',
      { cd: 22, duration: 5, beat: 0.5, radius: 2.8, damage: 12, gain: 8, frayTime: 2, frayBeat: 0.5, frayDamage: 4 }),
  ],
  summoner: [
    slot('M1', 'markerGrenade', 'Marker Grenade',
      'Lob a grenade that Marks up to five survivors for 5 s. During a flight, a solid ground ring buys a follow-up bomb for 20 Radio, even on empty ground. After scanning, aim within 2 m and hold Use for a Breech Knock with the stock.',
      { interval: 0.62, range: 22, flight: 0.42, rise: 3.2, radius: 3, damage: 26, targets: 5, brandTime: 5, noise: 14 }),
    slot('M2', 'deploySentry', 'Deploy Sentry',
      'Spend 40 Reserve Power to post a gun for 42 s, facing along your aim. Aim at a gun to rebuild it; at capacity, replace the oldest. Each gun sweeps a dense spray across a 100° fan ahead of it, never behind. A sweep that hits restores Radio; guns also transmit Radio nearby.',
      { cd: 3, range: 12, footprint: 1.5, capacity: 2, cost: 40, duration: 42, ...SUMMON_SHOTS.sentry }),
    slot('S', 'tacticalHop', 'Tactical Hop',
      'Hop 4 m. On landing, guns within 8 m fire 40% faster for 3 s. Follow-ups called in those 3 s fall in 0.30 s instead of 0.55 s.',
      { cd: 5, distance: 4, duration: 0.22, iframes: 0.24, buffRange: 8, buffTime: 3, buffSpeed: 1.4 }),
    slot('R', 'switchyardFlight', 'Switchyard Flight',
      'Aim at occupied ground to spend 30 Radio: hit for 84 within 7 m and call five bombers for 9 s. The wing then bombs random ground within 20 m every 0.75 s at no Radio cost. Every 1.2 s, a grenade can designate a 56-damage bomb for 20 Radio. Each designated pass returns 12 Reserve Power.',
      // freeBeat, freeDamage and freeRadius shape the wing's own free bombing (t273u tuning guesses).
      { cd: 26, duration: 9, absent: 8, range: 22, count: 5, circuit: 16, area: 20, launch: 30, bomb: 20, beat: 1.2, opening: 84, openingRadius: 7, damage: 56, radius: 3.5, fall: 0.55, quickFall: 0.3,
        freeBeat: 0.75, freeDamage: 32, freeRadius: 4 }),
  ],
  toxic: [
    slot('M1', 'toxicSpit', 'Toxic Spit',
      'Short-range spit that applies Venom (max 5).',
      { interval: 0.3, spread: 0.04, speed: 32, range: 14, damage: 10, radius: 0.4, ...venom, noise: 9, dose: 1, splash: 0 }),
    slot('M2', 'witherCloud', 'Wither Cloud',
      'Lethal cloud, +20% per Venom stack. Its first tick on each Venomed host ruptures the Venom still to come into one burst.',
      { cd: 5, range: 16, flight: 0.4, radius: 4.5, duration: 5, dps: 14, ...wither, spreadRadius: 2.5 }),
    slot('S', 'acidSlide', 'Acid Slide',
      '5 m slide leaving an acid pool that slows and applies Venom.',
      { cd: 5, distance: 5, duration: 0.3, iframes: 0.22,
        radius: 3, poolTime: 5, slowTime: 0.5, ticksPerStack: 2, ...venom, landRadius: 0 }),
    slot('R', 'plagueBurst', 'Plague Burst',
      'Infect the aimed host for 6 s. Infection can hop eight times without Venom; each hop transfers one remaining dose from the living original host.',
      { cd: 20, aimRadius: 6, seekRange: 20, range: 26,
        duration: 6, dps: 18, hops: 8, hopTime: 0.5, hopRange: 12, moveStacks: 1, ...venom,
        cloudRadius: 3, cloudTime: 3, cloudDps: 10, ...wither }),
  ],
};

// ---- class trees (doc 64, Package 7; structure from doc 27) ----
// Four branches, one per button, opening at 0, 1, 3 and 5 points spent in earlier branches. A
// branch is an Enhancement, an exclusive pair that needs it, and a two-rank passive. A node changes
// where the operator aims, moves or spends with the same four buttons: no flat health or damage,
// nothing from another class, nothing paid for sitting at a full resource.
// Effects use the compiler's vocabulary (param, stat, trigger) plus `rule`, a named switch a
// behavior reads. Text placeholders come from the compiled build: {from} and {to} are the node's
// first numeric effect (or `show`) without and with it, other names the branch slot's params,
// and `vals(B, A)` adds or overrides values from the build with it (B) and without it (A).
export const TREE_GATES = [0, 1, 3, 5];
// Every switch a rule effect may set, with its allowed values.
export const TREE_RULES = {
  staple: [true], railRelay: [true], catchEdge: [true], crossStep: [true], rinse: [true], residue: [true],
  crowdSeam: [true], shortFuse: [true], scrapStep: [true], wireWalker: [true], backsight: [true],
  m2Burst: ['line'], roll: ['cover'], barragePaint: [true], fragment: ['ahead', 'behind'],
  ink: ['pin', 'fork'], swap: ['near', 'far'], parting: [true], cloud: ['spread', 'cultivate'],
};
const P = (slot, key, add) => ({ type: 'param', slot, key, add });
const rule = (key, value) => ({ type: 'rule', key, value });
const node = (id, name, desc, effects, o = {}) => ({ id, name, desc, effects, ...o });
const branch = (slot, name, enh, pair, passive) => ({ slot, name, enh, pair, passive });
const pct = (v) => Math.round(v * 100);
const sp = (B, slot) => B.slots[slot].params;

export const CLASS_TREES = {
  rifleman: [
    branch('m1', 'Fieldcraft',
      node('lingeringFire', 'Lingering Fire', 'Suppression lasts {to} s instead of {from} s: paint, fall back to cover, then spend it.', [P('m1', 'brandTime', 1.5)]),
      [node('returnCircuit', 'Return Circuit', 'Each Consume loads {rounds} rounds of cell progress, at most once every {icd} s: spending Suppression feeds the next cell.',
        [{ type: 'trigger', event: 'consume', action: 'resource', value: 1, icd: 1, id: 'returnCircuit' }],
        { vals: () => ({ rounds: CLASS_RESOURCE.rifleman.tickRounds, icd: 1 }) }),
      node('sweepingBursts', 'Sweeping Bursts', 'Rounds fan {to} rad either side instead of {from}: fewer hits on one body, Suppression across a pack.', [P('m1', 'spread', 0.078)])],
      node('quickLoad', 'Quick Load', 'Land all three rounds of a burst on one body to load {to} extra rounds of cell progress.', [P('m1', 'focusRounds', 2)], { ranks: 2 })),
    branch('m2', 'Conversion',
      node('broadAperture', 'Broad Aperture', 'Piercing Line hits bodies within {to} m of its line instead of {from} m.', [P('m2', 'width', 0.25)]),
      [node('crowdBurst', 'Crowd Burst', 'Each Suppressed body the line hits bursts within {to} m instead of {from} m: aim at the middle of the pack.', [P('m2', 'burstRadius', 1.5)]),
      node('lineDischarge', 'Line Discharge', 'No round bursts. Past the last Suppressed body the shot discharges {dischargeLength} m further down the line, striking every hostile within {dischargeWidth} m of it for that body\'s burst: roll for the angle that lines them up.', [rule('m2Burst', 'line')])],
      node('longRail', 'Long Rail', 'Piercing Line reaches {to} m instead of {from} m.', [P('m2', 'range', 4)], { ranks: 2 })),
    branch('s', 'Maneuver',
      node('wideSweep', 'Wide Sweep', 'The roll finds a Suppressed enemy for its M2 refund within {to} m instead of {from} m.', [P('s', 'refundRange', 4)]),
      [node('pressingRoll', 'Pressing Roll', 'Rolling toward a Suppressed enemy gives back {to}% of the M2 cooldown left instead of {from}%.', [P('s', 'towardMul', -0.2)],
        { vals: (B, A) => ({ to: pct(1 - sp(B, 's').towardMul), from: pct(1 - sp(A, 's').towardMul) }) }),
      node('coveringRoll', 'Covering Roll', 'A roll restores every Suppressed body within {refundRange} m to the full {brandTime} s, so the next Piercing Line still finds them.', [rule('roll', 'cover')],
        { vals: (B) => ({ brandTime: sp(B, 'm1').brandTime }) })],
      node('longRoll', 'Long Roll', 'The roll covers {to} m instead of {from} m.', [P('s', 'distance', 1)], { ranks: 2 })),
    branch('r', 'Doctrine',
      node('paintingBarrage', 'Painting Barrage', 'Paint bodies hit during Barrage instead of sweeping the final cone. These rounds never load cells.', [rule('barragePaint', true)]),
      [node('walkingFire', 'Walking Fire', 'You move at {to}% speed while the Barrage fires instead of {from}%.', [P('r', 'moveMul', 0.35)],
        { vals: (B, A) => ({ to: pct(sp(B, 'r').moveMul), from: pct(sp(A, 'r').moveMul) }) }),
      node('narrowCone', 'Narrow Cone', 'Focus your Barrage down a longer lane. Rounds reach {to} m instead of {from} m, with a narrower spread.', [P('r', 'range', 12), P('r', 'spread', -0.2 * 0.35 / 0.75)])],
      node('punchThrough', 'Punch Through', 'Each Barrage round passes through {to} bodies instead of {from}.', [P('r', 'pierce', 1)], { ranks: 2,
        vals: (B, A) => ({ to: sp(B, 'r').pierce + 1, from: sp(A, 'r').pierce + 1 }) })),
  ],
  blade: [
    branch('m1', 'Footwork',
      node('longCombo', 'Long Combo', 'The combo waits {to} s between strikes instead of {from} s: step out and back in without losing the third cut.', [P('m1', 'comboTime', 0.5)]),
      [node('crowdCutter', 'Crowd Cutter', 'Momentum counts {to} enemies a swing instead of {from}: cut into the pack.', [P('m1', 'builderTargets', 1)]),
      node('duelist', 'Duelist', 'A swing that strikes exactly one enemy pays {to} momentum more ({total} in all): isolate a target.', [P('m1', 'soloGain', 6)],
        { vals: (B) => ({ total: sp(B, 'm1').gain + sp(B, 'm1').soloGain }) })],
      node('reach', 'Reach', 'Cuts reach {to} m instead of {from} m.', [P('m1', 'range', 0.3)], { ranks: 2 })),
    { slot: 'm2', name: 'Guard', gate: 1, pair: [
      node('forwardGuard', 'Forward Guard', 'Cut three drops no fragment. The first Exposed body consumed in a Latchcut chain drops its fragment beyond the landing target.', [rule('fragment', 'ahead')]),
      node('exitGuard', 'Exit Guard', 'Protection on the way out: the third cut knocks its fragment {fragBehind} m behind you, to catch on the retreat.', [rule('fragment', 'behind')],
        { vals: (B) => ({ fragBehind: sp(B, 'm1').fragBehind }) })] },
    branch('s', 'Pursuit',
      node('longLunge', 'Long Lunge', 'Lunge dashes {to} m instead of {from} m.', [P('s', 'distance', 2)]),
      [node('openingLunge', 'Opening Lunge', 'The first enemy a Lunge strikes is Exposed for {to} s. A guard opened this way drops no fragment at the third cut.', [P('s', 'exposeTime', 3)]),
      node('cleanExit', 'Clean Exit', 'A Lunge that strikes nothing is ready again after {to} s instead of {from} s: an escape that costs less.', [P('s', 'missMul', -0.4)],
        { vals: (B, A) => ({ to: sp(B, 's').cd * sp(B, 's').missMul, from: sp(A, 's').cd * sp(A, 's').missMul }) })],
      node('wideLunge', 'Wide Lunge', 'Lunge strikes enemies within {to} m of its path instead of {from} m.', [P('s', 'radius', 0.3)], { ranks: 2 })),
    { slot: 'r', name: 'Shearwake', gate: 0 },
  ],
  summoner: [
    { slot: 'm1', name: 'Spotter', gate: 0, pair: [
      node('pinInk', 'Pin Ink', 'Mark only the survivor nearest impact. The Mark lasts until a gun consumes it or your next grenade lands.', [rule('ink', 'pin')]),
      node('forkInk', 'Fork Ink', 'Mark survivors in two strips flanking the impact. Leave the center unmarked; the blast and bomb ring stay centered.', [rule('ink', 'fork')])] },
    { slot: 'm2', name: 'Emplacement', gate: 0, pair: [
      node('forwardSwap', 'Forward Swap', 'When both sites are occupied, replace the gun nearest the new site. Aiming at a footprint still rebuilds it.', [rule('swap', 'near')]),
      node('rearSwap', 'Rear Swap', 'When both sites are occupied, replace the gun farthest from the new site. Aiming at a footprint still rebuilds it.', [rule('swap', 'far')])] },
    { slot: 's', name: 'Relay', gate: 0, tactics: [node('partingSignal', 'Parting Signal', 'Boost guns near takeoff instead of landing. The wing still receives its cue when you land.', [rule('parting', true)])] },
    { slot: 'r', name: 'Switchyard Flight', gate: 0 },
  ],
  toxic: [
    branch('m1', 'Dosing',
      node('longSpit', 'Long Spit', 'Toxic Spit flies {to} m instead of {from} m.', [P('m1', 'range', 4)]),
      [node('splatter', 'Splatter', 'A spit that strikes a host also Venoms the nearest other hostile within {to} m: seed a pack.', [P('m1', 'splash', 2)]),
      node('heavyDose', 'Heavy Dose', 'Each spit lands {to} Venom stacks instead of {from}, but spits come {interval} s apart: dose one host fast.', [P('m1', 'dose', 1), P('m1', 'interval', 0.15)])],
      node('fastSpit', 'Fast Spit', 'Toxic Spit flies at {to} m/s instead of {from} m/s: easier to land on a runner.', [P('m1', 'speed', 6)], { ranks: 2 })),
    branch('m2', 'Culture',
      node('wideCloud', 'Wide Cloud', 'Wither Cloud covers {to} m instead of {from} m.', [P('m2', 'radius', 1)]),
      [node('spreadingRupture', 'Spreading Rupture', 'Spend it now: each rupture puts a Venom stack on every other hostile within {spreadRadius} m, which ruptures in turn if the cloud reaches it.', [rule('cloud', 'spread')]),
      node('cultivate', 'Cultivate', 'Keep it: where the cloud overlaps your acid pool, its tick refreshes a host\'s Venom to the full {venomTime} s instead of rupturing; the host ruptures once it leaves the pool inside the cloud.', [rule('cloud', 'cultivate')],
        { vals: (B) => ({ venomTime: sp(B, 'm1').venomTime }) })],
      node('longLob', 'Long Lob', 'Wither Cloud lands up to {to} m away instead of {from} m.', [P('m2', 'range', 3)], { ranks: 2 })),
    branch('s', 'Ground',
      node('widePool', 'Wide Pool', 'Acid Slide\'s pool covers {to} m instead of {from} m.', [P('s', 'radius', 0.75)]),
      [node('standingPool', 'Standing Pool', 'The pool lasts {to} s instead of {from} s: hold the ground.', [P('s', 'poolTime', 3)]),
      node('dosingSlide', 'Dosing Slide', 'Landing puts a Venom stack on every hostile within {to} m: slide in, not only away.', [P('s', 'landRadius', 2)])],
      node('longSlide', 'Long Slide', 'Acid Slide covers {to} m instead of {from} m.', [P('s', 'distance', 1)], { ranks: 2 })),
    branch('r', 'Plague',
      node('longHops', 'Long Hops', 'Plague Burst hops up to {to} m instead of {from} m.', [P('r', 'hopRange', 3)]),
      [node('longChain', 'Long Chain', 'The plague hops {to} times instead of {from}: thin infection across a crowd.', [P('r', 'hops', 2)]),
      node('heavyHops', 'Heavy Hops', 'Each hop moves {to} of the leader\'s Venom stacks instead of {from}: fewer hosts, heavier doses.', [P('r', 'moveStacks', 1)])],
      node('seedingDeath', 'Seeding Death', 'The cloud a plague death leaves covers {to} m instead of {from} m.', [P('r', 'cloudRadius', 0.75)], { ranks: 2 })),
  ],
};

// Field modifications are optional one-point behavior swaps. The four trial-kit slots
// open independently; the established kits keep their existing branch gates and pairs.
const mod = (id, name, desc) => node(id, name, desc, [rule(id, true)]);
const trial = (slot, name, tactic) => ({ slot, name, gate: 0, tactics: [tactic] });
CLASS_TREES.seamwright = [
  trial('m1', 'Thrust work', mod('crowdSeam', 'Crowded Seam', 'Each hostile a thrust strikes adds a combo point, up to three, instead of one point a thrust.')),
  trial('m2', 'Fuse work', mod('shortFuse', 'Short Fuse', 'Traps fire 0.3 s after they land instead of 0.8 s, but hold only 1 s before they break.')),
  trial('s', 'Salvage work', mod('scrapStep', 'Scrap Step', 'Spend one trap charge as you dash to leave a piece of wreckage where you started.')),
  trial('r', 'Double work', mod('wireWalker', 'Wire Walker', 'Your double sets no trap. Instead it drags a live line from your newest trap wherever it goes.')),
];
CLASS_TREES.surveyor = [
  trial('m1', 'Field notes', node('secondIndex', 'Second Index', 'Hold {to} marks at once instead of {from}. A mark past the limit clears the oldest.', [P('m1', 'marks', 1)])),
  trial('m2', 'Breaks', node('wideBreak', 'Wide Break', 'Each break stuns and slows within {to} m instead of {from} m.', [P('m2', 'radius', 1)])),
  trial('s', 'Survey steps', mod('backsight', 'Backsight Step', 'Dash straight back from your aim instead of along your movement.')),
  trial('r', 'Stake work', node('longLine', 'Long Line', 'The stake reaches hostiles within {to} m instead of {from} m.', [P('r', 'seek', 4)])),
];
const fieldMods = {
  rifleman: [mod('staple', 'Staple Round', 'On an already Suppressed hostile, the last round of a burst slows instead of adding Suppression.'),
    mod('railRelay', 'Paired Relay', 'Consume two or more Suppressed bodies with one Piercing Line to ready your roll.')],
  blade: [mod('catchEdge', 'Catch Edge', 'Catching a plate fragment sets up the third cut of your next combo.'),
    mod('crossStep', 'Cross Step', 'Lunge along your movement instead of your aim. Travel across a lane while facing the next target.')],
  toxic: [mod('rinse', 'Rinse Needle', 'Spitting on a Venomed hostile slows it instead of adding a new dose. Fresh hosts still take Venom.'),
    mod('residue', 'Cold Residue', 'A ruptured host leaves a brief slowing patch on the floor where it stood.')],
};
for (const [id, [basic, other]] of Object.entries(fieldMods)) {
  CLASS_TREES[id][0].tactics = [basic];
  CLASS_TREES[id][id === 'blade' ? 2 : 1].tactics = [other];
}
export const branchGate = (classId, index) => CLASS_TREES[classId][index].gate ?? TREE_GATES[index];

// Barracks patterns use the same budget and gates as a hand-built tree. They are
// previews; applying one never changes the allocation of any other class.
export const FIELD_PATTERNS = {
  rifleman: { name: 'Relay Pair', desc: 'Pin a group with burst tails, then spend two marks in a line to ready your escape.', tree: { staple: 1, railRelay: 1 } },
  blade: { name: 'Running Catch', desc: 'Catch a plate for the third cut and lunge sideways while facing the fight.', tree: { longCombo: 1, catchEdge: 1, reach: 1, crossStep: 1 } },
  summoner: { name: 'Posted Watch', desc: 'Pin a survivor for the guns. Replace the near post as you advance and boost the one you leave when you Hop.', tree: { pinInk: 1, forwardSwap: 1, partingSignal: 1 } },
  toxic: { name: 'Cold Trail', desc: 'Slow a dosed host with spit, then rupture it to slow the pack behind it.', tree: { rinse: 1, residue: 1 } },
  seamwright: { name: 'Live Wire', desc: 'Tack short fuses under the pack, then let your double drag a live line from the newest trap through them.', tree: { shortFuse: 1, wireWalker: 1 } },
  surveyor: { name: 'Double Break', desc: 'Hold two marks and break them wider: two stunned pockets feed death marks to the stake.', tree: { secondIndex: 1, wideBreak: 1 } },
};

// Design catalog only. These B variants need new behaviors before they can be
// equipped. Omitted values are unspecified in doc 18, not zero-valued defaults.
export const PLANNED_VARIANTS = {
  rifleman: {
    m2: { name: 'Rail Slug', desc: 'Charge one guaranteed weak-spot shot and spend all Suppression.', params: { windup: 0.6, weakSpotMul: 2 } },
    r: { name: 'Overwatch Mark', desc: 'Mark targets for delayed detonation.', params: { targets: 5, delay: 3 } },
  },
  toxic: {
    m2: { name: 'Rot Mines', desc: 'Proximity mines release Wither clouds.', params: { mines: 3 } },
    r: { name: 'Epidemic Bloom', desc: 'A ground bloom infects every enemy in range.', params: { radius: 8, duration: 6 } },
  },
};

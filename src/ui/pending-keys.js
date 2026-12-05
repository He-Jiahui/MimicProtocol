// Shared English source keys for interface text selected by identifier. Keep the
import { TREE_REFUSAL_COPY } from '../sim/progress.js';
import { PIECES, STOCK, ADVANCED } from '../sim/accessory-data.js';
// source stable: both locales use these strings for lookup and interpolation.
// TODO(codex): X-I18N, MF4 card copy from DESIGN §6. The simulation catalog on this base
// predates MF3; these English display keys do not change draft, toast or combat data.
export const CARD_COPY = {
  trigger_cam: "M1 cast → +18 points",
  bore_tap: "M1 hit → +{n} points",
  breech_relay: "M2 cast → +30 points per second since the last (40–240)",
  charge_tap: "M2 hit → +{n} points",
  apex_switch: "R cast → +30 points per second since the last (300–900)",
  apex_tap: "R hit → +{n} points",
  slip_coil: "S cast → +30 points per second since the last (60–240); S hit → +{n}",
  scan_comb: "Scan → +350 points, +30 per target (8 max)",
  strike_plate: "Take a hit → +40 points, +8 per 1% max HP (20% max)",
  bleed_gauge: "Lose HP → +14 points per 1% max HP",
  mend_gauge: "Heal → +14 points per 1% max HP",
  ward_meter: "Gain shield → +14 points per 1% max HP",
  dose_latch: "Use a medkit → +900 points",
  near_miss: "Clean dodge → +260 points",
  stride_counter: "Walk → +6.5 points per m",
  surge_rail: "Dash or sprint → +40 points, +10 per m",
  still_anchor: "Stand still 0.5 s → +45 points per second",
  quiet_ear: "Unhurt for 3 s → +30 points per second",
  kill_tally: "Skill kill → +18 points (elite ×4)",
  salvage_loop: "XP shard picked up → +24 points",
  stock_trickle: "No sensor → +10 points per second in combat",
  needle_driver: "10 points → one fast needle",
  arc_splitter: "25 points → lightning that jumps to up to 3 more within 7 m",
  splash_jacket: "30 points → 2.5 m burst at the hit, up to 4 bodies",
  burn_thread: "40 points → burns the target for 4 s",
  pellet_fan: "45 points → 7-pellet cone",
  frag_lobber: "60 points → grenade with a 2.5 m blast, up to 5 bodies",
  pulse_ring: "70 points → 5 m ring around you, up to 6 bodies",
  orbit_saws: "80 points → 3 saws circle you for 5 s",
  seeker_rack: "90 points → 3 homing missiles",
  shock_lance: "120 points → 14 m piercing lance",
  plate_cutter: "50 points → armor break: +6% damage taken for 8 s (3 stacks)",
  weak_signal: "60 points → target deals 12% less damage for 4 s",
  frost_vent: "70 points → 4.5 m frost: 35% slow for 2 s",
  stall_pin: "100 points → 0.6 s stun (bosses: 20% slow)",
  drag_hook: "110 points → pulls up to 3 bodies up to 4 m",
  mend_draw: "50 points → heals 1% max HP",
  ward_cell: "60 points → 5 s shield of 1.8% max HP",
  thorn_shell: "70 points → attackers take thorn damage for 6 s",
  cloak_film: "100 points → 25% less damage taken for 1.5 s",
  cadence_spring: "40 points → +10% attack speed for 4 s",
  crit_lattice: "40 points → +8 crit chance for 4 s",
  coolant_spine: "60 points → −0.4 s on your longest cooldown",
  stock_needle: "10 points → half-strength needle (no effector)",
  cage_current: "Arc starts at the attacker, returns to you, knocks back 4 m",
  cold_bus: "Every scanned body vents its own frost",
  shatter_veil: "A breaking shield bursts for 5 m",
  tow_line: "The hook drags bodies along your walk",
  residual_grid: "Each grenade leaves a 2 s field at the M2 hit",
  banked_pulse: "The ring grows with healing, 5–8 m",
  open_interval: "Bodies you pass through during S get armor break",
  second_cycle: "R press: refunds 25% of other cooldowns, once",
  kiln_shell: "A burning body that dies passes its burn on",
  clear_band: "Lance +4 m per second standing still (26 m max)",
  orrery: "Dashing throws the saws forward and back",
  last_call: "Below 30% HP the next fire is doubled (once per 8 s)",
};
export const K = {
  // TODO(codex): X-I18N — MF5 field Bag badge and strip shortcut.
  bagRigChanged: 'Bag: rig changed', stripAdjust: '[Tab] adjust', bagChoosePieces: 'Tap Bag to choose pieces',
  // TODO(codex): X-I18N, phone landscape bag (MF2).
  bagLoad: '{used}/{total} cells · {kg} kg · {speed} m/s',
  bagPack: 'Pack', bagRig: 'Rig', bagNearby: 'Nearby', bagHelp: 'Bag help',
  bagFirstHint: 'Tap a piece, then a cell.', bagLiftSocket: 'Select a socket.', bagChooseSocket: 'Choose a marked socket.',
  bagSwapPause: 'Bindings {from} and {to} · reset charge · 8 s pause',
  bagStruck: 'Struck: {count}', bagMorePockets: 'Next pockets ({page}/{total})', bagRecipes: 'Recipes',

  // TODO(codex): X-I18N, inspect-card labels and secondary rules.
  sensor: 'Sensor', effector: 'Effector', assembled: 'Assembled',
  cardPartner: 'Binding {n} · with {mate}', cardFactor: 'Lv {n} · this class ×{factor} → ×{total}',
  cardRecipe: 'Recipe: {recipe} with {mate} · {n}/4', scanAlso: 'Also: hits each scanned target.',
  killAlso: 'Also: an effector kill can link 20% of its spent points.',
  skillWeight: '{n} × skill weight', slipCast: 'S cast → +30 points per second since the last (60–240)',
// TODO(codex): translate the MF7 quick-pick refusal in zh-CN.
  noTarget: 'No target',

  // V8 ending score names in the timeline selector (zh-CN filled with the merge).
  bossDefeat: 'Boss defeat', eliteDefeat: 'Elite defeat', operatorFall: 'Operator fall',

  // X-ITEM-RUNES-1 binding instruments and draft.
  emptySensor: 'Empty sensor slot', emptyEffector: 'Empty effector slot', saturatedPool: 'Pool saturated: excess charge is lost.', sensors: 'Sensors', effectors: 'Effectors', bindingRow: 'Binding {n}', emptyBinding: 'Empty binding',
  bindingLocked: 'Locked: this pair cannot be swapped.', advancedRecipes: 'Advanced recipes · both pieces need level 4',
  bindingStats: '{rate} points/s · cost {cost} · {fires} fires/min (last 30 s)',
  combatBinding: 'Swap two pieces in the same column. Both rows empty and stop for 8 seconds of raid time.',
  practiceBinding: 'Swap two pieces in the same column. Practice empties both rows with no waiting time.',
  placeBinding: 'Choose a marked destination, or select the lifted piece again to cancel.',
  landsWith: 'Lands in Binding {n}, with {name}.',
  landsNeedle: 'Lands in Binding {n}, alone: it fires the stock needle.',
  landsTrickle: 'Lands in Binding {n}, alone: it runs on the trickle.',
  levelInPlace: 'Adds 1 level where it is: Binding {n}.',
  levelsInPlace: 'Adds {gain} levels where it is: Binding {n}.',
  firstSensor: 'Lands in Binding {n}. First pick of the raid: a random starter effector comes with it.',
  firstEffector: 'Lands in Binding {n}. First pick of the raid: a random starter sensor comes with it.',
  starterSensor: 'Starter sensor: {name}', starterEffector: 'Starter effector: {name}',
  bindingRangeHint: '[F] refresh group · [Tab] bindings · [Esc] setup and leave',
  procEffects: 'Proc effects', bindingSummary: 'Level / pieces / advanced pairs',

  // X-MOBILE-CONTROLS-1 MC1 portrait gate and Settings.
  turnSideways: 'Turn your device sideways to play',
  portraitLockHint: 'If it does not turn, switch off Portrait Orientation Lock',
  fullScreen: 'Full screen', playFullScreen: 'Play full screen',

  // MC8 touch instructions for the floating sticks.
  touchFieldHelp: 'Drag on the left to move and on the right to aim. Hold Fire to shoot. In shoulder view, double-tap the same spot on the right to recenter.',
  touchTitleHelp: 'Drag on the left to move · Drag on the right to aim · Hold Fire to shoot · Menu for camera, map and bag',
  touchAnnexHelp: 'Relay: Drag on the left to move and on the right to aim. Hold Fire to shoot. Reach three markers, then open the menu and toggle camera.',
  touchPrologueHelp: 'Drag on the left to move and on the right to look',

  // X-ITEM-RUNES-2 backpack rig.
  signalRig: 'Signal rig', backpackRig: 'Backpack · Signal rig', rigSides: 'Sensors above · Effectors below', rigLift: 'Select a piece, then a socket on the same side.',
  rigPartner: 'Bind to {name} in Binding {n}.', rigPause: 'Bindings {from} and {to} lose their charge and pause for 8 s.',
  rigPractice: 'Bindings {from} and {to} lose their charge. No pause in practice.',
  rigSensorSide: 'Sensors go in sensor sockets.', rigEffectorSide: 'Effectors go in effector sockets.',
  rigEmpty: 'No piece to move from this socket.',

  // X-ITEM-RUNES-2 t531u
  removeAccessory: 'Remove an accessory',
  confirmRemove: 'Confirm removal',
  removeRedraw: 'Remove an accessory and redraw its side',
  struckNotice: 'Struck for this raid: {name} will not be offered again.',
  removePair: 'Remove {name} whole: {sensor} and {effector} are both lost and struck for this raid. A synthesized pair cannot be split.',
  removeEntry: 'Remove {name} (Lv {level}).',
  removeEndsReady: 'It ends readiness for {recipe}.',
  reservedEnds: 'It ends the reserved Assemble for {recipe}.',
  removeLimit: "Remove works only when a side holds all 6 types; removing a synthesized pair also removes its other half. One removal in the bag between rewards, and one in each reward. Removal empties that binding's charge but adds no pause.",
  donorStruck: 'The donor is struck for this raid.',

  typeCount: 'Sensors {s}/6 · Effectors {e}/6',
  sensorsCapped: 'All 6 sensor types owned: only owned sensors are offered. Remove one to make room.',
  effectorsCapped: 'All 6 effector types owned: only owned effectors are offered. Remove one to make room.',
  struckList: 'Struck this raid: {names}',
  recipeStruck: 'Unavailable this raid: {name} was struck',

  synthStep: 'Both pieces +1 level: {sensor} Lv {s} → {s2}, {effector} Lv {e} → {e2}. Cost ×0.8. It cannot be unbound, only removed whole.',
  synthSummary: 'Assemble: both pieces gain 1 level, the binding costs 20% less and gains its own verb. Permanent for the raid.',

  // G2: the level-up and cache cards.
  choiceKeys: 'Click a card, or press 1-3 or the arrows to pick one, then Enter to take it',
  choiceTouch: 'Tap a card to take it',
  // G3: drone recovery.
  liftRoom: '{count} more piece(s) would still fit the bay. Confirm again to leave them behind.',
  // G5: one size for the HUD and its text.
  uiScale: 'HUD and text size',
  // G6: door states on both maps, and the Deployment Lift step strip.
  doorClosed: 'Door: closed',
  doorOpen: 'Door: open',
  doorKeyed: 'Locked door: key in hand',
  doorJammed: 'Shutter: jammed, can be forced',
  doorDead: 'Lift door: out of service',
  stepAdvisory: 'Advisory: you can still deploy',

  // Per-mode HUD (t377u): the lesson card, the opportunity board, the
  // practice range's own HUD, the hub's deployment strip and each mode's pause sheet.
  lessonTag: 'LESSON',
  stepScan: 'Scan the contact',
  stepHack: 'Hack the terminal',
  stepTry: 'Try it',
  stepSpot: 'Spot another',
  stepTraffic: 'Traffic returns',
  board: 'OPPORTUNITIES',
  boardMore: 'More on the map · M',
  boardMoreTouch: 'More on the map',
  rangeNext: 'Setup changes start a fresh group.',
  rangeTemp: 'TEMPORARY · chest picks',
  rangeTempNote: 'Kept through refresh and respawn. Cleared when you leave.',
  rangeStanding: '{alive}/{total} standing',
  rangeDamage: 'Damage {total} · {rate}/s over 5 s',
  rangeAgain: 'Refresh group',
  rangeSetup: 'Change setup',
  rangeRefreshed: 'GROUP REFRESHED',
  rangeRespawned: 'RESPAWNED',
  rangeKept: 'Same setup. Chest picks kept.',
  rangeQuit: 'Leaving clears chest picks. Nothing from the range reaches your profile.',
  hintRange: '[F] refresh group · [V] shoulder view · [Esc] setup and leave',
  hintMainline: '[G] route to the lesson · [V] shoulder view · [M] map · [Tab] bag',
  quitRaid: 'Abandoning ends the raid as a death.',
  quitLesson: 'A lesson that has paid stays learned. One that has not runs again on your next mainline deployment.',
  exploreBrief: 'Carrying {value} value. Extract to keep it.',
  annexQuit: 'Leaving returns to the title.',
  nextDeployment: 'NEXT DEPLOYMENT',
  liftOpen: 'Lift open · north wall',
  liftShut: 'Lift locked · finish the checklist',
  // TE4 clip inspector.
  shakePeak: 'Shake peak (px)', particleLife: 'Particle life (frames)', trailSpeed: 'Travel speed',
  wobbleAmp: 'Wobble amplitude', wobbleHz: 'Wobble frequency (Hz)', dustDrift: 'Dust drift',
  trailAxis: 'Trail axis', bodyShape: 'Release shape', scoreDefault: 'Use score default',
  glintContactLife: 'Locked: the contact glint lasts one frame.', makeConstant: 'Make constant',
  emissionSpan: 'Birth span: {birth}f · Last particle fade: {fade}f',
  cutoffAdvice: 'Dissipation advice', cutoffGain: '{channel} at {frame}f cuts off at gain {gain}',
  // TE8 timeline preview controls.
  previewMode: 'Preview mode', previewAuthored: 'Authored', previewLive: 'Live', previewWarned: 'Warned',
  previewLoop: 'Loop', previewOnce: 'No loop', previewAll: 'Loop all', previewPhase: 'Loop phase',
  previewSpeed: 'Playback speed', liveWindup: 'live: {live}f of {wind}f',
  // TE5 particle emission timing.
  birthFrames: 'Birth frames (comma-separated)', birthEnd: 'Last birth: {last}f · Last particle ends: {end}f',
  birthHint: '1–{count} entries from 0 to {last}f. Repeat a frame for a burst; leave blank for even spacing.',
  // TE6 easing for the segment starting at the selected key.
  outgoingEase: 'Easing to the next key', clipEase: 'Use clip easing',
};
// X-MOBILE-FOLLOWUP-1 short copy
// TODO(codex): X-I18N owns this list. Read the actual catalog so new or changed
// descriptions cannot fall outside the translation gate or drift from the UI.
export const skillWeight = '{base} × skill weight';
export const SHORT_COPY_KEYS = [
  ...Object.values({ ...PIECES, ...STOCK, ...ADVANCED }).flatMap(piece =>
    [piece.desc, piece.castOnly, piece.also].filter(Boolean)),
  skillWeight,
];
// TODO(codex): X-I18N, X-BARRACKS-TREE-1. English source for the accepted vocabulary,
// including the labels reserved for later pages and the board. No layout is selected here.
export const BARRACKS_COPY = {
  ...TREE_REFUSAL_COPY,
  section: 'SKILL TREE', openTree: 'OPEN SKILL TREE', skillPoints: 'Skill points: {count} to spend',
  allSpent: 'All skill points spent', noneYet: 'No skill points yet', trainingPoints: 'Training points: {count} to assign',
  viewing: 'Viewing {class} · you deploy as {deployed}', chooseClass: 'Choose a class to view', classLevel: '{class} · Lv {level}',
  deploying: 'Deploying', options: 'TREE OPTIONS', about: 'About {key} {skill}',
  upgrade: 'Upgrade', pickOne: 'Pick one', fieldMod: 'Field mod', learned: 'Learned', canLearn: 'Can learn · 1 point',
  nextRank: 'Rank {rank}/{ranks} · next 1 point', rank: 'Rank {rank}/{ranks}', swap: 'Swap from {node}', parent: 'Needs {node}',
  gate: 'Opens after {slots}: {have}/{need} points', noneLeft: '1 point · none left', givesUp: 'Taking this gives up {node}:',
  fieldModReason: 'Changes how {skill} behaves. Costs 1 skill point.', parentReason: 'Learn {node} first.',
  gateReason: "This skill's tree opens after {slots}: {have}/{need} points.", learnedReason: 'Learned. REFUND returns its point.',
  rankReason: 'Rank {rank} of {ranks}. The next rank costs 1 point.', canLearnReason: 'Can learn. Costs 1 skill point.',
  swapReason: 'The point moves from {node}.', noneLeftReason: 'No skill points left. Level {class} to earn more, or refund another node.',
  partialReason: 'Rank {rank} of {ranks}. {reason}',
  preview: 'Not applied: {changes}', apply: 'APPLY · {count}', discard: 'DISCARD', leave: 'LEAVE · DISCARD {count}?',
  previewRule: 'Changes stay a preview until you apply them. Refunds are free.',
  earnRule: '{class} earns 1 skill point at each class level from 2 to {level}.', retired: 'Base kit: {skill} has nothing to learn.',
  trainingEarn: 'Training points arrive at class levels {levels}. Next at level {level}.',
  trainingRule: 'Training applies at once and is free to re-assign.', fieldPattern: 'Field pattern',
  reset: 'RESET · {count} back', cost: 'Skill points: {count}', trainingOptions: 'TRAINING OPTIONS',
  badgeLearn: '{key} {skill}: can learn', badgeLearned: '{key} {skill}: all learned', badgeLocked: '{key} {skill}: locked',
  badgeSpent: '{key} {skill}: {count} spent',
};
export const PENDING_KEYS = [...Object.values(K), ...Object.values(CARD_COPY), ...SHORT_COPY_KEYS, ...Object.values(BARRACKS_COPY)];


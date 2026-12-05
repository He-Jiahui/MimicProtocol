import { PIECES, STOCK, ADVANCED } from '../sim/accessory-data.js';

// Shared English source keys for interface text selected by identifier. Keep the
// source stable: both locales use these strings for lookup and interpolation.
export const K = {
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
export const PENDING_KEYS = [...Object.values(K), ...SHORT_COPY_KEYS];

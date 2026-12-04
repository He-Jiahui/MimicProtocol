// English-only interface keys added for the HUD gap items G1-G7 (t373u). The Chinese catalogue
// is not edited in that session: each key reaches the screen through t(), which falls back to
// the English text until a translator adds it to src/i18n/zh-CN.js. Once translated, a key can
// move back to a literal t() call, where the catalogue test will hold it.
export const K = {
  // TODO(codex): translate. X-ITEM-RUNES-1 binding instruments and draft.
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

  // TODO(codex): translate. X-ITEM-RUNES-2 backpack rig.
  signalRig: 'Signal rig', backpackRig: 'Backpack · Signal rig', rigSides: 'Sensors above · Effectors below', rigLift: 'Select a piece, then a socket on the same side.',
  rigPartner: 'Bind to {name} in Binding {n}.', rigPause: 'Bindings {from} and {to} lose their charge and pause for 8 s.',
  rigPractice: 'Bindings {from} and {to} lose their charge. No pause in practice.',
  rigSensorSide: 'Sensors go in sensor sockets.', rigEffectorSide: 'Effectors go in effector sockets.',
  rigEmpty: 'No piece to move from this socket.',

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

  // TODO(codex): translate. Per-mode HUD (t377u): the lesson card, the opportunity board, the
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
};
export const PENDING_KEYS = Object.values(K);

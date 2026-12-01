// English-only interface keys added for the HUD gap items G1-G7 (t373u). The Chinese catalogue
// is not edited in that session: each key reaches the screen through t(), which falls back to
// the English text until a translator adds it to src/i18n/zh-CN.js. Once translated, a key can
// move back to a literal t() call, where the catalogue test will hold it.
export const K = {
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

  // TODO(codex): translate. The prologue's pause sheet (t390u PR-O1, DESIGN 2.6).
  prologueQuit: 'Leaving returns to the title. The prologue resumes from your last checkpoint.',
};
export const PENDING_KEYS = Object.values(K);

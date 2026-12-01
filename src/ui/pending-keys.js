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
};
export const PENDING_KEYS = Object.values(K);

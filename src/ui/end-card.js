// The prologue's end card (t390u PR-O5; DESIGN 7.9, 2.10 decision 11). After the ending shot and
// its fade to black: one flat plate with mono type, a receipt of what was handed to Command, not a
// reward panel. It holds until a fresh press. A key, mouse button or pad button that was already
// down when the card appeared (the hold that skipped the ending shot, say) does not dismiss it.
// A key or a pointer dismisses on the release of its fresh press, so the release cannot reach a
// control the next screen focuses (a Space keyup would press the title's first button). A pad
// press arrives as an edge from main.js's padInput and dismisses at once; main.js blocks the
// held button afterwards, as it does for every menu press.
import { t } from '../i18n/index.js';

// The receipt's lines, as the page shows them.
export function endCardLines() {
  return [t('Handed to Command: Black Box · Organism Sample x2'), t('Dawn Squad: 4 alive')];
}

export function endCardHTML() {
  return `<div class="endCard" data-ui-mode="Read" role="status" aria-live="polite"><div class="plate">${endCardLines().map((l) => `<div>${l}</div>`).join('')}</div></div>`;
}

export class EndCard {
  // root: the element the card fills (#screen). held: codes of keys down as it appears (input.keys).
  // done(): called once, on the first fresh press.
  constructor({ doc = globalThis.document, root, held = [], done = () => {} }) {
    this.doc = doc; this.done = done; this.open = true;
    this.held = new Set(held);   // down before the card: they must be let go first
    this.armed = new Set();      // fresh presses waiting for their release
    root.innerHTML = endCardHTML();
    this.onKeyDown = (e) => {
      if (e.repeat || this.held.has(e.code)) return;
      this.armed.add('key:' + e.code);
      e.preventDefault?.();
    };
    this.onKeyUp = (e) => {
      this.held.delete(e.code);
      if (this.armed.has('key:' + e.code)) { e.preventDefault?.(); this.press(); }
    };
    this.onPointerDown = (e) => { this.armed.add('pointer:' + (e.pointerId ?? 0)); };
    this.onPointerUp = (e) => { if (this.armed.has('pointer:' + (e.pointerId ?? 0))) this.press(); };
    this.listeners = [['keydown', this.onKeyDown], ['keyup', this.onKeyUp], ['pointerdown', this.onPointerDown], ['pointerup', this.onPointerUp]];
    for (const [type, fn] of this.listeners) doc.addEventListener?.(type, fn, true);
  }
  // A fresh press (a pad edge, or the release of a fresh key or pointer press) leaves the card.
  press() {
    if (!this.open) return false;
    this.open = false;
    for (const [type, fn] of this.listeners) this.doc.removeEventListener?.(type, fn, true);
    this.done();
    return true;
  }
}

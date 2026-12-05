// Restart and Quit ask once more (mode-shell): the first activation relabels the button and a
// second, separate activation commits. Moving focus away, or a press anywhere else, disarms it.
// There is no modal "are you sure" dialog.
export const CONFIRM_GAP_MS = 350;   // a double click or a double tap is one press, not two

// state: { armedAt } — null at rest. Returns 'arm', 'wait' (too soon to count) or 'fire'.
export function confirmPress(state, now) {
  if (state.armedAt == null) { state.armedAt = now; return 'arm'; }
  if (now - state.armedAt < CONFIRM_GAP_MS) return 'wait';
  state.armedAt = null;
  return 'fire';
}
export function disarmConfirm(state) {
  const was = state.armedAt != null;
  state.armedAt = null;
  return was;
}

// Wire one button: label() is its resting text, armed() its second-ask text, fire() the action.
export function askOnce(button, { label, armed, fire, signal, now = () => performance.now() }) {
  const state = { armedAt: null };
  const paint = () => {
    const on = state.armedAt != null;
    button.textContent = on ? armed() : label();
    button.classList.toggle('armed', on);
  };
  const reset = () => { if (disarmConfirm(state)) paint(); };
  button.addEventListener('click', () => {
    const step = confirmPress(state, now());
    paint();
    if (step === 'fire') fire();
  });
  button.addEventListener('blur', reset);
  // A tapped button is not always focused (Safari), so a press anywhere else disarms it too.
  button.ownerDocument?.addEventListener?.('pointerdown', (e) => { if (!button.contains(e.target)) reset(); }, { capture: true, signal });
  return { state, paint, reset };
}

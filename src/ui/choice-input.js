// A digit (including the medkit shortcut) focuses; it cannot accept a reward.
// The card a key moves to, or null when the key is not one of the card keys.
export function choiceKey(code, at, count) {
  if (!count) return null;
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  if (digit) { const k = Number(digit[1]) - 1; return k < count ? k : null; }
  if (code === 'ArrowRight' || code === 'ArrowDown') return at < 0 ? 0 : (at + 1) % count;
  if (code === 'ArrowLeft' || code === 'ArrowUp') return at < 0 ? count - 1 : (at + count - 1) % count;
  return null;
}

// A press started on the playfield cannot finish on a newly drawn card. A fresh pointer
// press, native keyboard click, assistive activation or pad click needs no arming timer.
export function bindChoiceActivation(button, take) {
  let pointer = null, spaceDown = false;
  button.onpointerdown = e => { pointer = e.button === 0 ? e.pointerId : null; };
  button.onpointercancel = () => { pointer = null; };
  button.onkeydown = e => {
    if (e.code === 'Space' && !e.repeat) spaceDown = true;
    if (e.repeat && (e.code === 'Space' || e.code === 'Enter')) e.preventDefault();
  };
  button.onkeyup = e => {
    if (e.code !== 'Space') return;
    if (!spaceDown) e.preventDefault();
    spaceDown = false;
  };
  button.onblur = () => { spaceDown = false; };
  button.onclick = e => {
    const fresh = !e.detail || (pointer !== null && (e.pointerId == null || pointer === e.pointerId));
    pointer = null;
    // A language redraw can replace the button without replacing the underlying offer.
    if (fresh && button.isConnected) take();
  };
}

// Level-up and cache cards (mode-shell: the press that opened a surface must not confirm the
// next action). A number key or an arrow only moves the focus to a card; taking it needs Enter,
// Space, a click or a tap, and none of those count until the offer has been on screen briefly.
// Digit1 is also the medkit key, so a heal pressed as a kill lands can no longer take card 1.
export const CHOICE_ARM_MS = 600;

// The card a key moves to, or null when the key is not one of the card keys.
export function choiceKey(code, at, count) {
  if (!count) return null;
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  if (digit) { const k = Number(digit[1]) - 1; return k < count ? k : null; }
  if (code === 'ArrowRight' || code === 'ArrowDown') return at < 0 ? 0 : (at + 1) % count;
  if (code === 'ArrowLeft' || code === 'ArrowUp') return at < 0 ? count - 1 : (at + count - 1) % count;
  return null;
}
// A take counts only once the offer has been readable for CHOICE_ARM_MS.
export const choiceReady = (openedAt, now) => now - openedAt >= CHOICE_ARM_MS;

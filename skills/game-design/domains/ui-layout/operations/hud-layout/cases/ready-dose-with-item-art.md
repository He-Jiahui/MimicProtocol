# A slot can contain a label and still obscure the picture

X-REV-ACC-TEX-1 follow-up to §4 on the existing `hud-layout/cases/worked.md` shelf in X-SKILLS-RECONCILE-1. Event: changing the next ready kit. Channel: the action rail. Importance: a repeatable decision about healing under pressure. The measured object is the player-facing text ink, picture and binding together, not just the slot rectangle.

The original 52 px desktop button tried to fit a grade word over a colored kit, a pocket count, and the binding. “Standard” clipped. Replacing the name with a percentage helped, but an initial layout still overlapped at the narrow 150% setting. A test that merely finds the right cell, or checks that each element is within the button, passes this defect.

Show the next dose and count in the rail. Keep the full treatment name, changed application time and capacity in the detail; label the visible desktop group and the touch button. Give the picture its own space. Use Standard ×2, Field ×10, Trauma ×14, Stabilizer ×16, the prologue dose ×1, and empty as comparison states. Draw them at 1440×900 with mouse and at 844×390 and 390×844 with emulated touch, at both 100% and 150% scale.

**Reject** if any pair of text-ink, picture and binding rectangles intersects, any is clipped/off-screen, a named dose lacks the bonus sheet, or text exposes the bare grade instead of its effect. For a semantic negative control, apply Brittle and Quick Webbing to Stabilizer: 48%, ×16, 0.54 s; do not print the unmodified 80% or confuse pocket capacity with healing. Empty has a count of zero and no fictitious percentage.

**Receipt:** `node art-x-acc-tex/evidence/t457u-med-slot.mjs 43827` and `node --test test/raid-bonus-surfaces.test.js`. On runtime `292b3c54`, the saved `art-x-acc-tex/evidence/t457u-med-slot.json` measures 36/36 visible, contained cases with 0 px² overlap and art ≥18 px. Compare `art-x-acc-tex/evidence/review/01-before-med-slot.webp` with `01-raid-hud.webp` in the same folder. Desktop Chrome layout and emulated touch are E2; they do not certify human text recognition or a physical display.

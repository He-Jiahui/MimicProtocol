# The quick cast that needs a finger already on the button

Read at `d04e63f3` (E1); plan in `DESIGN-X-MOBILE-FOLLOWUP-1.md` section 3. Every "After" is E0. Continues [follow the release](touch-skill-release.md).

## Case A: two thumbs, one bracket

**Trigger.** Tactical view, a hostile inside the M1 lane. The right thumb holds the aim zone (auto-fire brackets the hostile), then lifts and taps M2 (a pick or ground skill).

**Observed (source).** The release keeps the held body only if `g.held.finger === this.aimFinger` (`src/ui/touch.js:190`), that is, only if the aim finger is *still down* when the skill finger lifts. One right thumb cannot be in both places, so the normal order drops the body and the cast goes along the old bearing at full range (`src/ui/skill-drag.js:58`). `test/skill-drag.test.js:88` pins this behavior.

**Rule.** Write the gesture as a sequence of thumb positions before you write the condition. If one thumb must leave A to press B, a rule that needs A to still be held at B's release is a two-handed rule. Keep a short memory (proposal: 600 ms) instead, and test the boundary at 600 and 601 ms.

## Case B: the dodge that goes toward the enemy

**Trigger.** Strafe with the left stick, let go, tap the dodge within a few frames.

**Observed (source).** The movement dodges use the move vector if it is longer than 0.1, otherwise the facing (`src/sim/raid.js:1885-1888`). The facing follows the aim every step (`:1740`), and the aim is usually on the enemy. The button casts on lift (`touch.js:191`), which adds the tap's own duration.

**Rule.** For a reaction verb, fire on press and remember the last stick direction briefly (proposal: 200 ms) before falling back to the facing. Change only the input layer: a one-step override that is restored afterwards, as the existing `skillStep.restore` already does for the sight.

**Check.** Stick 0.11 → facing, 0.12 → stick; memory 200 ms → stick, 201 ms → facing; desktop and pad `input` objects unchanged; `src/sim` untouched.

**What practice showed.** Read the label next to the code: Chain Step says "Dash 5 m in your movement direction", but its touch family sends it along the sight. A label is a cheap oracle for a family table.

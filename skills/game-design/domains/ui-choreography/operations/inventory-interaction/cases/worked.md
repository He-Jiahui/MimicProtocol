# Cases: Move, refuse or cancel an item without losing its identity

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [procedure](../SKILL.md)

These are worked design or review exercises. Existing behavior is identified by source; proposed timings and trial traces are not new game behavior or observed player sessions.

Study trail: t325u inventory-interaction; test/raid-bag.test.js; APG focus guidance. [External examples and transfer limits](../../../../../provenance/FIELDNOTES.md).

## 1. Atomic swap

**Set up.** Place cargo A and B in compatible occupied cells; record their IDs, original slots, value and weight. Move A over B in one drop, then repeat with keyboard select/confirm from the reset fixture.

**Work it.** Check intermediate selection does not remove an item from accounting. On accepted exchange B takes A's old slot and A takes B's. Attempt an incompatible footprint in a second fixture; show the outline and refusal reason before retry.

**Decide.** Two identities before and after; zero duplicates, lost items or weight drift. Both input methods produce the same positions. Failure leaves both starting positions intact.

## 2. Full kitbox

**Set up.** Fill the bag and med pockets so the fixture's medkit cannot fit. Try Take twice, free one compatible cell, try again. Use the existing full-kitbox scenario as the truth source.

**Work it.** Record fixture contents, bag counts and rejection after each tap. First two attempts leave the same kit in the case; the third transfers just that kit. Do not hide it merely because a reveal animation completed.

**Decide.** Exactly one inventory increase, zero rerolls and a legible no-room reason on the first two attempts; an item in a fixture is not already inventory.

## 3. Cancel carried cargo

**Set up.** From bag focus item A, start a carry and move the cursor two cells. First Back at 60 ms cancels the carry; second Back after release exits to the invoking mode.

**Work it.** Record focus and inventory after each input. Run with pointer-cancel during drag and with a pad button held across the exit. Briefly highlight the original cell instead of depending on a color-only validity signal.

**Decide.** First Back restores A once without closing bag; second Back closes with no world shot. Count the item across held, grid and ground representations; one semantic owner at every point.

**P3 — same bag, no new entrance.** Open the inventory with two items, select a move, cancel it, then dismiss. First Back belongs to the bag’s pending operation; subsequent Back can leave. Bind `panel` to the closed→open edge only; the selection and cancellation should cause zero plate starts. Check the items still occupy their expected cells and the control underneath receives no forwarded Back. If opening the bag is fine but each click fades the whole list, move the cue out of the render path. Owners: `src/ui/bag.js` and `hud.toggleInv` (inventory state), not the motion player.

**Package scope:** X-UI-CHOREO-1 `8bb5b1dfb241c30d2bcfd5fac2c36ffdcdfad450`; see `REPORT-X-UI-CHOREO-1.md` and the [timing/evidence rules](../../../rules/checks.md). R/P/F/H/I identifiers recover cases in that package. References to software owners, grades and observations below describe that revision.

## 4. Inspect through a repaint or a release

In the raid bag, tap a sensor, then an effector in a fresh trial. Measure the card against the **replacement** source button and every marked destination after the lift; a hidden card or five unmarked destinations cannot pass. At 568×320 repeat at 125% text size, where placing the card over the pack may be the only clear side. Back must cancel the lift before it can leave the bag.

Run the inverse on a real reward: hold for 400 ms, release, and check both the offer identity and the item count. A second finger must not consume the first finger's release; a fresh tap must still take the offer. On the field, repaint the charge strip during the 450 ms dwell, then press the same point: inspection should survive the repaint and the press should still reach the weapon. `test/inspect-card.test.js` exercises the timer and geometry; `tools/mobile-probe.mjs` exercises the browser dispatch and screen rectangles. Neither measures whether a new player discovers the gesture.

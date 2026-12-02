# Cases: Transfer input and return focus across modes

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [procedure](../SKILL.md)

These are worked design or review exercises. Existing behavior is identified by source; proposed timings and trial traces are not new game behavior or observed player sessions.

Study trail: t325u mode-shell; APG modal focus; src/ui/hud-modes.js. [External examples and transfer limits](../../../../../provenance/FIELDNOTES.md).

## 1. Lift selection vs deployment

**Set up.** From hub open the lift while holding confirm 250 ms. Treat selecting Mainline and deploying as distinct decisions. Record current lift selection before opening a details layer.

**Work it.** Release the opener at 250 ms; press Back once to return from details to the same lift selection, again to hub. Repeat with a fresh confirm after release. Budget zero accidental deploys; use a 100 ms decorative exit for the trial.

**Decide.** Fail if Back traverses two layers or held confirm starts a raid. APG return-to-invoker transfers to the selected lift control only while it still exists; otherwise designate its logical successor.

## 2. Range pad Back is not escape

**Set up.** src/ui/hud-modes.js assigns the pad's sector-map button to range refresh. Start with three stationary targets, then switch from an exploration raid to a fresh range through the normal hub route.

**Work it.** Press the mapped button once in play: record exactly one refresh and no map. Enter pause, select Leave range and use the proper dismissal path. Return to exploration and try the map button again.

**Decide.** In play, range and explore each have one receiver; leaving range never needs a second accidental refresh. Menu Back belongs to the menu while it has focus. A shared label alone does not prove shared intent.

## 3. Blur during an overlay

**Set up.** In a proposed paused inventory overlay hold a movement key, background the tab for 2 s, then refocus. Mark this clock policy on the worksheet; it is not a claim all current inventories pause.

**Work it.** One resume gesture dismisses the pause guard; sample world time at hide and return. Restore bag selection before re-enabling world input. Contrast an explicitly live overlay: simulate the same 2 s, show changed state, invalidate old selections.

**Decide.** For paused policy require zero hidden-time advancement and no phantom movement; for live policy require current values and zero stale commits. If the host policy is unknown, leave it pending until observed.

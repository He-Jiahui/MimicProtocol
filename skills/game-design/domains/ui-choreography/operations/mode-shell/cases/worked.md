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

**Package scope:** X-UI-CHOREO-1 `8bb5b1dfb241c30d2bcfd5fac2c36ffdcdfad450`; see `REPORT-X-UI-CHOREO-1.md` and the [timing/evidence rules](../../../rules/checks.md). R/P/F/H/I identifiers recover cases in that package. References to software owners, grades and observations below describe that revision.

## 4. P1: Pause a live raid

Trigger Pause with movement held. Commit pause state, make covered surfaces inert and focus Resume. Start `panel` on the existing plate once (160 ms); keep the scrim, hit targets and labels stationary. At 1 ms press Resume with fresh input. The world should resume on that action, not on the next tick of an opacity clock. Check that the old movement press does not activate a menu action. Repeat with the OS reduced-motion preference: the same state changes must occur with zero new decorative animations. Owner: `game.setPaused` in `src/main.js`.

## 5. P2: Reopen the full map

Open the map, close before 160 ms, immediately reopen; attempt to focus the Close control each time. Use synchronous show/hide for `mapModal` and cancel the old plate on hide. Route updates and zooming redraw content, never the root entrance. Expect two root enters across two opens, no exit delay, no focus on the hidden map and no late first-run callback hiding the second instance. A working third click is insufficient if the first was lost. Owner: `hud.toggleMap`.

## 6. I1: Practice setup dialog

Open setup from the pause sheet. Build the form and Back handler, call `showModal()` and let the dialog own input immediately; attach one 160 ms `panel` cue. Press Back before it finishes. The dialog should close and return focus to the opening control, leaving the paused underlying screen intact. Compare an empty/invalid spawn count to a valid count at 1 ms: only the invalid state can disable Start. Do not hide that distinction by holding every control while the sheet animates. Owner: `showPracticeSetup` in `src/ui/practice.js`.

## 7. I2: Informational banner during repeat

With keyboard focus on an existing control or the playfield, receive a range refresh banner. Install its title and subtitle now, one 160 ms cue if initially hidden; do not focus the banner or add an invisible input shield. Use the same control while the banner remains readable. Verify the action reaches its original owner and the visible copy still describes the latest group. Failure is an unexpected focus transfer, even if the motion is only 80 ms.

## 8. I3: Bestiary within the hub

Open the journal, choose two discovered targets, then Back. Only opening the native dialog earns `panel`; switching guide text in the existing `.rangeReading` should not restart the surface. Locked silhouettes have no guide action for game reasons, not because their reveal is unfinished. Test the first available guide with pointer and keyboard before 160 ms, and test a genuinely locked entry after 160 ms. Expect the two availability results to differ by knowledge, never by elapsed time.

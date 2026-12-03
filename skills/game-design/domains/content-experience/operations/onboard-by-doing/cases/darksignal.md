# Teach a verb by letting the player do it: DarkSignal cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## A. The prologue hides its control text for 45 seconds

**Before (D-E2, `756d4bc1`, 1600×757).** At "Follow the path 0/3" the card contains a control hint, but its computed style is `display: none`. It was still hidden 22 s later. At the same moment the Relay caption repeated the control, because the idle ladder fires at 20 s. `src/ui/style.css` hides `#lessonCard .hint:not(.hi)` and `.hi` arrives at 45 s. The existing script test reads HTML, not visibility.
**Attribution:** the space-saving HUD rule and the teaching rule both used `.hint`. Neither is wrong alone.
**After (E0).** The card shows `WASD · move` on one line from the first second of control and folds at first progress. If there is no progress it stays. The 20/45 s ladder is unchanged. No new card, no centre text, no prologue story change.
**Checks:** computed `display` is not none at t=1 s of control on desktop, pad and touch; card height stays inside the top-left slot; folded after first progress.
**Losing control:** a hint that never folds recreates the permanent panel.

## B. Chapter 1 uses Scan but never names it

**Partly solved on a sibling branch.** X-UI-PROMPT-1 (`1c2bdfc8`) puts local Scan prompts at Chapter 1 section 8 and at device targets, and labels them from the active device. Still open: the first-use memory (`taughtVerbs`) and the remaining eligible targets. Recheck on the integrated tip.

**Before (D-E1).** Beats 3, 4 and 8 rely on Scan. The key line "Press C to scan" is sent only in `raid` mode, `scanHint` is skipped in chapter, and the mark hint is hidden. Someone who skipped the prologue has only the title footer, the `C` slot label and Pause → Guide.
**After (E0).** At the first eligible scan target inside range, put one operation prompt at the reticle: `C · Scan the knot`. Use the active device's glyph. Remove it on first successful scan and store `taughtVerbs.scan`. It is an invitation: shooting, leaving or ignoring stays possible. A kill still does not count as a trace, as today, so the prompt must not imply that it does.
**Checks:** skipped-prologue profile reaches beat 3 and sees the verb; second target shows no prompt; ignoring it for 60 s locks nothing.

## C. First aid from world state (keep)

**Today (D-E1, tests in `test/prologue-script.test.js`).** The medical task completes when no treatment is needed and the heal has ended, so an early medkit credits the player and an empty pocket never strands them. This is the project's best example of rule 2. Any new lesson must match it: write the test with the action done *before* the card.

## D. A contextual class lesson instead of a class gate

**Before (D-E1).** Guided scripts use the Rifleman. Other classes have tooltips and Pause → Skill details.
**After (E0).** On the first deployment with a class, the first time its signature condition is true (for example, five cells banked), mark the skill slot once and say `R · spend cells`. Maximum one such mark per 20 s, never during a boss warning. If the player fires it unprompted, mark it known.
**Checks:** no mark when the condition is false; no repeat after use; deploying a new class needs zero lesson steps.

## E. Hub checklist: teach at the station, not at the Lift

**Before (D-E1, `756d4bc1`).** Seven checklist steps stood between a new profile and Deploy. **Solved on a sibling branch:** X-QUEST-FLOW-1 (`ce7d60e4`) lets every Lift tab deploy and makes the workshop checklist voluntary. Whether finishing that checklist should still reset Cash and samples is **John's open question 4**. **After (E0), what remains:** each station teaches its own verb on first approach with a one-line offer, and the Lift lists unfinished errands as *advisories*. Deploy is never disabled by them. The same rule applies to the [exploration gate](../../read-objective/cases/darksignal.md).
**Checks:** fresh profile can deploy with zero errands; doing an errand later still completes it once; an advisory disappears from state, not from a visit.

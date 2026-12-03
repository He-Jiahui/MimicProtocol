# Teach the answer, not the lore: DarkSignal cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## A. Eighteen good answers, rarely at hand

**Today (D-E1, `src/sim/bestiary.js`).** Entries already follow tell → answer, and many add the window: "Step across the charge lane. If it hits a wall, use the recovery to attack…". They unlock on sight, hit or being hit, and unlock range targets. This is *better* than the reference. Keep the text and the rule.
**Gap.** They can be read only from Barracks or the range. The previous toast said a guide was filed but not which.
**Shipped (D-E2, t492u).** The existing toast names the newly met kinds.
**Proposed (E0).** Pause gains `Last met` with that one line. The failure card reuses `guideFor` (see [explain-failure](../../explain-failure/cases/darksignal.md)).
**Checks:** toast uses existing lane and cap; Pause line is read-only; locked kinds remain anonymous.

## B. File a chapter sighting even after a replay

**Before (D-E1, rechecked).** `watchEncounters` arms only for `raid`, and for first-time `tutorial` and `prologue`. `chapter` is not in the list, so the first real enemies and the unfinished Matron never file. The test file does not list chapter as an intended exclusion.
**Accepted (t492u, D-E2).** The chapter has no replay of its own. It files encounters even when an earlier replay left the session flag set. A visible hostile files once; a disguised contact must reveal first. Re-entry with a reloaded profile does not file it twice. The staged nine-task test meets Mite and Husk and still pays no numeric reward. See `test/bestiary.test.js` and `test/chapter-flow.test.js`.

## C. What is this thing for?

**Before (D-E1).** Salvage says it sells to the Quartermaster. In-raid bag tips show size and worth, no purpose. `Power Cell` is both a contract piece and ordinary salvage.
**After (E0).** One purpose line chosen from live facts in this order: `Contract piece 2/3` → `Used by: <live consumer>` → `Sell · 40`. Same tooltip height.
**Checks:** carry a cell with and without the contract; text flips with the fact; pack geometry unchanged.

## D. The Matron rehearsal that does not exist yet

**Before (D-E1).** The guide line for the Matron tells the player to bait a slam toward a brood sac. The player can first *see* a sac only in that fight: sacs are spawned by `src/sim/boss.js` and `src/sim/brood.js`, and `sacBurst` in `src/sim/raid.js` requires a live boss.
**Rejected transfer.** Placing a working sac in an earlier beat would add a rule and an encounter. That is content and combat work, so it needs its own approved package.
**After (E0), legal today.** Show the same guide sentence in the existing boss tactic slot when the first sac is laid and no sac has been burst yet. Retire it on the first stagger. The fight is unchanged; advice arrives while the object is visible.
**Checks:** sentence appears once per attempt, never after a stagger, and never hides a warning. Open question for John: is a safe rehearsal wanted at all?

## E. First meeting, in the field

**After (E0).** On the first ever meeting with a kind whose attack has a telegraph, the existing threat caption may append the answer verb once: `Charge · step across`. Cap 1.8 s as today, off when captions are off, never over a boss tactic.
**Checks:** one time per profile per kind; muted run still conveys it; caption lane does not widen into the aim box.

# Keep every contract readable and reachable: DarkSignal cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## A. One word, two death rules

**Before (D-E1).** Hub contracts pay even if you die (`src/ui/hub.js`). Field contracts pay 100 × multipliers only on extraction and print `forfeit` on death. Both are "Contract".
**After (E0).** Keep ids and rules. Player-facing nouns: **Contract** for hub, **Field order** for the raid's own. Every row ends with `paid even if you fall` or `paid on extraction`.
**Checks:** string audit finds no unqualified use; debrief groups them under the two nouns; new English keys are listed for the translation package, not edited into `zh-CN.js`.

## B. The count that steers

**Before (D-E1).** Field order progress (`Kill 2 elites`, `Hack 1 terminal`, `Search 8 containers`) is map-only and is also what unlocks extraction.
**After (E0).** Use the explore [exit line](../../read-objective/cases/darksignal.md): it chooses the order closest to done. On increment, one routine receipt `Containers 6/8` in the toast lane, coalesced within 0.5 s.
**Checks:** the line and map read the same object; eight rapid searches produce ≤ 2 toasts and end at 8/8.

## C. Reachability from any profile

**E0 fixture set.** Fresh, skipped-prologue, mid-chapter, post-chapter, old save, each class. For every offered contract assert: site exists on this map, item can drop in this mode, count can reach need without another locked system. The chapter has no contracts today; that is legal, but the board must not offer ward work that only free exploration can progress without saying so.
**Checks:** `unsatisfiable = 0`; a pinned contract that becomes impossible is replaced and says why.

## D. Terms before acceptance (keep and complete)

**Today (D-E1).** `JOB_TERMS` in `src/sim/jobs.js` states the job and star thresholds before acceptance, and the Relay adds that a clean finish brings the horde forward. Keep. The amount is named only after the fact: three stars add 75 s with a banner, and two stars add 20 s (`JOB.SECOND_STAR`) with the PRESSURE ADVANCED banner.
**Complete (E0):** put both numbers in the terms line, read from the constants: `3 stars +75 s pressure · 2 stars +20 s`. No tuning change.
**Checks:** displayed pressure equals applied pressure for 1, 2, 3 stars.

## E. Chapter beats are not contracts

**Guard.** The nine beats keep their own card and facts. Do not add pay, pips or a "quest log" wrapper. An optional hub line may say `Spindle Ward · 4 of 9 · offered`. Completing it grants no numeric growth, as tested today.

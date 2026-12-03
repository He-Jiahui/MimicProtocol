# Let the player leave with the stakes in view: DarkSignal cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## A. The Lift never states what is at stake

**Before (D-E1).** SUMMARY has eight tiles and good advisories, but no tile says what is lost on death, and SUMMARY contains no extraction rule. In free exploration, MISSIONS does state on each contract that finished contracts pay even after death and partial progress needs extraction, and ROUTE says tiers open after an extraction. Mainline mode shows neither line. "It drops on death" is in a pack tooltip; drone terms are on a sub-tab. An uninsured drone prints "Uninsured" but is not an advisory.
**After (E0).** One SUMMARY tile, **If you fall**: `Lost: pack and cargo · Back: worn kit (wear −9, body up to −17, issue kit none), drone lifts up to N · Paid anyway: finished hub contracts`. Build it from `WEAR` in `src/sim/data.js` and the same constants as `raid.finish` and `profile` settlement. Uninsured drone joins advisories; it never blocks Deploy.
**Checks:** table test over the settlement function for extracted / dead / curfew; tile text changes when drone or pack changes.

## B. A live stake line while carrying

**Before (D-E1).** Pause says only `Carrying {value} value. Extract to keep it.`
**After (E0).** Pause and the Map exit list show `Leave: 500 value + bonus 125 · Fall: cargo lost, Courier may lift part`. The field keeps only the [exit line](../../read-objective/cases/darksignal.md). Bonus uses the live `value × (0.05·zone + 0.25·night)` so the number moves as the night does, which turns an invisible rule into a choice.
**Checks:** displayed leave value equals settlement at the same tick; chapter mode shows no bonus, because it pays none.

## C. Exits that explain themselves (keep, then extend)

**Today (D-E1).** Closed exits put their missing condition in the prompt, route chip and map; the 6 s wait is press-once. Keep. **Extend (E0):** the 22:30 Relay call uses the nearest exit *known*, not *boardable*. Say the condition in the call: `Gate 210 m, clear` or `Boat 140 m, needs the relay job`.
**Checks:** nearest known but closed exit, another open farther away: both facts are correct in the line.

## D. Two places, one word

**Before (D-E1).** The insertion "Shelter" and the exit "Shelter Gate" are different places far apart. Newcomers may run back to the start.
**After (E0).** Keep names in lore. On the exit mark, map and prompts use `EXIT · Shelter Gate`; the insertion mark uses `Arrival`. No world move.
**Checks:** grep every player-facing exit string; a fresh reader can point to the exit from the map text alone (**hypothesis until a person does it**).

## E. Chapter return is already humane (keep)

**Today (D-E1).** Pause → Return to stronghold keeps cargo and checkpointed beats. It is the model for "a way out that does not punish". The overhaul must not hide it behind beat completion. One unresolved fact to surface: opened ward containers stay opened in saved facts, so cargo lost to death does not respawn. Whether that is intended is **John's open question 2**. Until he answers, change neither loot nor text.

## F. If a "continue" offer is ever added

**E0 template, not a feature request.** Title = the action. Line 1 = leave now. Line 2 = what continuing changes in the world. Line 3 = next exit moment. Reject if `fail` is within 10% of `leave` (trial) or if the exit closes. It may not replace Chapter 1's voluntary return.

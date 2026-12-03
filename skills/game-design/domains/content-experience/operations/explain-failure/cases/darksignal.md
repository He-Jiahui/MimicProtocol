# Explain the failure and the assist: DarkSignal cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## A. Killed in action, by nobody

**Before (D-E2, `756d4bc1`, 1600×757).** A forced lethal hit in the ward: at +0.8 s the operator is gone, health reads 0, the mission card and lore line continue as if alive. Later (time not recorded) the card shows `KILLED IN ACTION`, sector, tier, class, `RETURN TO HUB`, `Carried value 0`, `Cash change +0`, and a closed `Field notes`. Visible without opening: cause 0, counter 0, lost 0, next action 1 (return only).
**Attribution (D-E1).** `hitSource()` already builds "Enemy · Strike". The meter, the car path and the venom drain label read it; the debrief does not. `raid.result` has no cause field.
**After (E0).** One recorder, called by *every* health-loss path, keeps a ring of three `{kind, source, amount, hpBefore, telegraphed, t}`. `damagePlayer` alone is not enough: `drain()` (venom) and falls reduce health and call `finish('dead')` themselves, and Pause → abandon calls `finish('dead')` with no hit. Give abandon its own cause, `Raid abandoned`. `finish()` copies the ring to `result.cause`. The debrief's first block becomes:

`Bloat · Spit pool` (the live source label)
`Keep moving across its aim as it spits. Leave the pool at the impact point and follow the Bloat as it changes position.` (the whole existing guide string; cutting it would need new keys and can lose the relevant half)
`Lost: 7 items, pack · Kept: worn kit, 1 contract paid`
`DEPLOY AGAIN` `REPAIR 25%` `RANGE: BLOAT` `HUB`

**P5 correction:** the Bloat counter above was a proposal. Its relocation claim does not hold on the implementation base; see the [attack-specific counter and recovery tests](settled-endings.md).

**Rules:** `RETURN TO HUB` keeps first focus and fresh-press safety; Deploy Again opens the Lift summary with the same loadout and never auto-spends; unknown source prints the source label only; when a drone lift is pending, `showLift` opens before the debrief, so print the cause line at the top of the lift sheet too; curfew and falls have their own sentences.
**Checks:** one lethal hit per `monsterKinds` entry, plus venom drain, fall, car, drone, curfew and abandon: cause non-empty and correct; `result` stays serialisable; card fits the existing debrief sheet without scrolling at 1280×720; 100% of losses visible with the disclosure closed.

## B. The headline that reads like a prize

**Before (D-E2, reader's probe).** On a death with cargo the card headline says `Carried value 500` while the word *lost* is in the closed section.
**After (E0).** On non-extracted outcomes: `Lost value 500`, or `Lost 340 · drone saved 160` after the lift choice.
**Checks:** three outcomes × drone none/Courier/Hauler; numbers equal settlement.

## C. A beat of truth before the card

**Before (D-E1/E2).** No `over` handler draws anything; the operator is simply not rendered.
**After (E0).** Keep the 2.2 s. Show one existing banner-lane line: `Down · Bloat, Spit pool`. Cancel queued Relay chatter. No slow motion, no camera retune.
**Checks:** banner exits with the mode; muted run still carries cause; replays unchanged.

## D. Next goals that know how I died

**Before (D-E1).** Goals vary with zone, survival time, stash, tier and contracts, but ignore the *cause* of death, and they sit inside the closed section; a sample with 0 Cash advised a 60-Cash purchase.
**After (E0).** One visible suggestion chosen by rule: affordable repair if condition ≤ 25 → range if same killer twice → nearest reachable contract → free issue kit. Never suggest what cannot be paid.
**Checks:** property test: every suggestion's precondition is true at display.

## E. Squad assist in the prologue and escorts

**Today (D-E1).** Revive exists only in prologue T6 (2.5 s, 2.3 m, restarts on leaving). Escort patients show safe / lost / time.
**After (E0).** While a teammate is down and it is the active or chosen task: one edge line `<teammate name> · down · 14 m ↗`, switching to `in reach` only when `findInteract` returns that revive offer. Same component for an escort in danger. Maximum two lines, then `+1`. It replaces the explore exit line while active, so the two never stack. Not in the aim box, not a centre card.
**Checks:** boundary sweep around 2.3 m; arrow at 8 headings in both cameras; text announces only state changes; completing or failing clears the line in the same frame batch.
**Do not:** add a downed state for the player; that is a combat-rule change.

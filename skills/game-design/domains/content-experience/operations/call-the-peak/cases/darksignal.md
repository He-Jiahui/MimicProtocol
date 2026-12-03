# Let the player call the peak: DarkSignal cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## A. Offers that already name the consequence (keep as the model)

**Today (D-E1, `src/sim/raid.js`, `src/sim/interact.js`).** The roof beacon reads "wakes the Finial Regent". The one-way passage names its district and added pressure seconds. Boss, roost, passage and flare starters need a second press within 3 s.
**Lesson:** this project already beats the reference here. Use these labels as the template for every other run-level starter.

## B. The Chapter 1 breach: say what the confirmation opens

**Before (D-E1, `src/sim/chapter-siege.js`).** Beat 8 ends with a confirm offer, "Focus the three spindles on the shell". The task line explains that it breaks the shell. The armed label only repeats the action, and the fight beyond is not named.
**After (E0).** Same step, same confirm, same story. The armed label adds the consequence: `Press again · breaks the shell, opens the hall`. Do not name the Matron: the beat text withholds what is inside until beat 9. Before confirming, the player may leave, resupply or put the beat aside, as today.
**Checks:** leaving at the armed state changes nothing; three bearings remain fixed after reload; no new requirement is added before the offer.
**Losing control:** forcing a supply checklist before the breach. That would be a gate.

## C. Curfew without a countdown

**Before (D-E1).** `raid.js` ends the raid when `raidTime` reaches `RAID_SECONDS` with a banner and an immediate finish. The Relay gives carried value, bonus and nearest exit at two decision gates, "facts only, no advice". No final countdown was found in the HUD.
**After (E0).** Two state-driven notices in the urgent lane: `Curfew in 3:00 · exit 210 m, clear` and `Curfew in 1:00`. After that, the existing clock position shows remaining time. No extension, no change to the limit.
**Checks:** notices use raid time; pausing in single player holds them; they report an exit's own condition; they never tell the player to leave.

## D. Release after a chosen peak

**E0 review rule.** For each run-level fight record the interval from last hostile death to next hostile spawn. Report the observed value first. Only then propose a window, because changing spawn timing is tuning and needs its own package.
**Checks:** [quiet-ward windows](../../../../narrative-causality/operations/mainline-pacing/cases/ward-close.md) remain the authority for the ward.

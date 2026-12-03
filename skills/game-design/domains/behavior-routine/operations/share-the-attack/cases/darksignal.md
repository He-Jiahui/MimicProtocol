# Show whose turn it is: DarkSignal cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [evidence](../../../../../provenance/presentation-and-routine.md) · [receipt](../../../../../practice/x-esc-skills-2/receipt-756d4bc1.json)

**Before** is measured (D-E2) or traced (D-E1) at `756d4bc1`. Every **After** is **E0**. Hit time, damage, range and random draws never change.

## G1. The crowd table

**Event × channel × importance:** group fight × wind-up count × routine and build.
**Before (D-E2, stationary operator, 60 s).**

| Group | Peak simultaneous wind-ups | Starts per minute | Starts within 200 ms of the previous |
|---|---|---|---|
| 8 Husks | 2 | 151 | 3 |
| 8 Mites | 3 | 196 | 86 |
| 8 Skitters | 8 | 158 | 82 |
| 6 Bloats | 5 | 86 | 18 |
| 6 Brutes | 6 | 81 | 34 |

Husks obey tokens and look orderly. Skitter, Hollow, Brute and Titan do not check tokens (D-E1).
**Reading.** A stationary target exaggerates all five rows. It does not exaggerate the difference between them.

## G2. Off-screen: nearest is not most dangerous

**Event × channel × importance:** bearing arrows × priority 3.
**Before (D-E1).** `hud.js` lists bodies within 34 m, sorts by distance, and draws the nearest twelve. Wind-ups get a white, larger arrow, but the thirteenth body is dropped even if it is winding up.
**After (E0).** Sort key: winding up (least `windupT` first), then big or elite, then distance. Cap stays 12. A wind-up arrow does not shrink with distance.
**Checks.** A fixture with 12 near idle Husks and one far charging Brute draws the Brute. Total arrows unchanged. **Entry:** `hud.js` at the threat-awareness block.
**Losing control:** 24 arrows.

## G3. Eighty-six starts inside 200 ms

**Event × channel × importance:** near-simultaneous calls × located sound × priority 3.
**Before (D-E2).** 8 Mites start 86 of 196 wind-ups less than 0.2 s after the previous one. All use the same call.
**After (E0).** Merge calls of the same answer within 120 ms into one voice at the nearest body. Every body still gets its own floor shape and arrow. Captions show one line with a count: "Step aside ×3".
**Checks.** No body loses its shape; the merged voice's position is the nearest; simulation events unmerged.

## G4. The queue exists but nobody stands in it

**Event × channel × importance:** token holders × posture × routine.
**Before (D-E1).** Husks use roles rusher 45, flanker 35, stalker 20 and wait 1.2 to 3.6 s. No cue shows the role or the wait.
**After (E0).** A token holder steps into an upright attack stance at the moment it takes the token. Waiting bodies use the low idle. Pose only, read from existing fields.
**Checks.** Stance equals the token on every frame; no new draws of `rAi`.

## G5. A real cap is a separate package

**Before (D-E2).** 8 Skitters all wind up at once; 6 Brutes all wind up at once.
**Not here.** Capping Skitter, Hollow, Brute and Titan changes how many blows land each minute. It is a balance change and belongs to John. The same list holds: an acquisition delay for Bloat, Mote, Rime Pump and Brute ([S1](../../stage-contact/cases/darksignal.md)); a true last-seen search ([S2](../../stage-contact/cases/darksignal.md)); what full awareness does ([S4](../../stage-contact/cases/darksignal.md)); stuns on fliers; the Bloat relocation fault below.
**The note to write.** Counts above, the kinds that skip tokens, three options (none, cap by weight, cap by family), and the expected change in blows per minute for each. Attach a run of the probe before and after. Do not pick one.

## G6. The Bloat never relocates

**Event × channel × importance:** post-shot movement × body × routine.
**Before (D-E2, 20 s).** 5 shots, 1101 frames in `approach`, 99 in `recover`, 0.00 m moved after the first shot. `enemyStrike` sets `relocate`; the caller then overwrites it with `recover`.
**The book promises it.** The Bloat's field-guide line (`src/sim/bestiary.js`) tells the player to follow the Bloat as it changes position. That makes it an [audit-promises](../../../../content-experience/operations/audit-promises/SKILL.md) case too: rule and text disagree.
**Verdict.** A real bug, and its fix changes how hard a Bloat is to hit. File it separately. **Test to file:** metres moved after the first shot are above zero, and shots per minute are reported beside it.

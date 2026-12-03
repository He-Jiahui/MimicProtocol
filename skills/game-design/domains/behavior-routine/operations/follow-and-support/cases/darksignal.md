# Let a follower say where it stands: DarkSignal cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [evidence](../../../../../provenance/presentation-and-routine.md) · [receipt](../../../../../practice/x-esc-skills-2/receipt-756d4bc1.json)

**Before** is measured (D-E2) or traced (D-E1) at `756d4bc1`. Every **After** is **E0**. Hit time, damage, range and random draws never change.

## P1. The patient who stopped 22 metres ago

**Event × channel × importance:** escort beyond range × edge chip, pose × priority 2.
**Before (D-E1).** In `src/sim/jobs.js` a patient follows between 2.6 m and `FOLLOW` (22 m) at 3.6 m/s, unless panicked. Beyond 22 m it stops, with no message.
**After (E0).** The evacuation edge line shows one chip for each patient: following, scared, waiting, down. At 17.6 m (80%) the chip turns amber; at 22 m it reads "Left behind · 24 m" and one located call plays. The patient turns its head to the operator.
**Player chooses** to go back, clear the threat or accept the loss. **Recovers:** inside 22 m it follows again by the rule that exists today.
**Checks.** Chip state equals the simulation branch on every frame; speed and range unchanged; one call per crossing with 1 m of hysteresis. **Entry:** `jobs.js` 262, the job panel in `mode-panels.js`.

## P2. A bitten patient looks like a stuck one

**Event × channel × importance:** patient mauled × pose, chip × priority 3.
**Before (D-E1).** A hostile in contact bites a patient every 0.8 s for `MAUL` damage and sets `panic` to 1.1 s, which stops the follow branch. The body flashes. Nothing at the edge says which patient is being bitten.
**After (E0).** A crouch with arms up while `panic` is above zero, and the P1 chip reads "Under attack · 14 m" with a bearing.
**Player chooses** to turn back and shoot, or to hold the crossing. **Recovers:** the patient walks again by the rule that exists today.
**Checks.** Pose and chip equal the flag on every frame; `MAUL`, the bite interval and patient health unchanged.

## P3. Two kinds of uniform, one vocabulary

**Event × channel × importance:** street soldier joins, fights, leaves × toast, pose × routine.
**Today (D-E1, `src/sim/lurkers.js`).** A street soldier within 12 m and in sight falls in, faces and shoots hostiles within 11 m, follows for 16 s and returns to patrol, with toasts for joining, leaving and dying. The end is not announced before it happens. The prologue's Dawn Squad is different: its source comment calls the survivors scenery with walking poses, never combat actors.
**Fault risk.** A player who learned "uniforms fight" or "uniforms only walk" in one place brings it to the other.
**After (E0).** Keep both behaviours. In the last 2 s before `escortUntil`, and only while the soldier has no target, it glances back along its patrol path, so the player can plan for losing the gun. It must not lower a rifle that is still firing: `soldierTick` shoots until the last moment. The Dawn Squad gets no weapon-ready pose at all.
**Checks.** Pose derives from `escortUntil` and `target` only, the same for a soldier and an impostor; no new shots; no new draws. **Not here:** commands, or a Dawn Squad that fights.

## P4. Arrival and loss already have receipts (keep)

**Event × channel × importance:** patient safe or killed × toast × build.
**Today (D-E1, `src/sim/jobs.js`).** "Patient safe: {n} of {total}" on arrival, and one warning toast on death. The job pays by arrivals and by the time of the third.
**After (E0).** Nothing new except the cause, taken from the biting body, for the death line: "A patient was killed · Husk". The centre stays empty.
**Checks.** Receipt count equals arrivals plus losses; the name equals the last biter.

## P5. The impostor who walks with you (guard)

**Event × channel × importance:** disguised mimic in uniform × follow behaviour × chapter and raid.
**Today (D-E1).** Comments in `raid.js` and `lurkers.js` state that an impostor walking with the operator has no rising awareness, that a uniform's bar and trace read the same for both kinds, and that an impostor fires the same tracer while nothing lands, "which is the only tell". That is the best routine in this shelf: the player learns the truth by watching *results*. Any follower chip or pose must therefore *not* be derived from `isMimic`.
**Checks.** Two followers, one mimic, same inputs: identical chip text, pose timing and calls until the simulation itself reveals one. **Losing control:** a "nervous" idle that only the mimic has.

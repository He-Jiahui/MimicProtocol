# Rank and release: reference cases

[Procedure](../SKILL.md) · [rules](../../../rules/ladder.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

Every row is **R-E1**: traced in the local reference's source, not run. "Shake" is its own 0 to 1.6 trauma scale. Methods only. Do not copy its effects, art, names or code.

## R1. An ordinary hit spends nothing on the camera (copy the method)

**Event × channel × importance:** one enemy hit × body, number × rank 1.
White body tint for 0.17 s, eleven small drops, one number, one sound. No shake and no stop. Camera cost is kept for kills and authored beats.
**Why it works.** Fast fire cannot accumulate into noise. **Theory bound:** VL-4, and the [frequent-feedback](../../../../ui-choreography/operations/frequent-feedback/cases/frequency-and-importance.md) rule that repeated events use static cues.

## R2. Ten hits, two accents (copy the method)

**Event × channel × importance:** multi-hit skill × lens pulse × rank 2.
A ten-wave skill, one wave each 0.11 s, pulses the lens on the first wave (0.25) and the last (0.52) only. Another skill accents only its last cut.
**Why it works.** Start and end are readable; the middle belongs to the world. **Theory bound:** VL-8.

## R3. One sweep, one kick (copy the method)

**Event × channel × importance:** area skill on many bodies × shake × rank 2.
Up to eight grabbed bodies give one shake at first contact. A burst on many marks gives one 0.32 shake for the cast.
**Theory bound:** VL-7 and [two contacts during one stop](../../score-impact/cases/worked.md).

## R4. Four small deaths outshout a boss (losing case)

**Event × channel × importance:** mass kill × shake × rank 1 against rank 4.
Each kill *adds* 0.4 to a 1.6 cap. Four at once reach 1.6. The first boss's death adds 1.4. The stop is safe because it takes the larger request instead of adding.
**Lesson.** Two channels on the same event used two merge rules, and only one was safe. **Test:** merge with `max`, then compare one kill, four kills and the boss.

## R5. The tier follows a name, not a role (losing case)

**Event × channel × importance:** boss defeated × stop and shake × rank 4.
One boss gets 0.30 s and 1.4. Every other boss gets 0.07 s and 0.4, because the code checks one type. Banner and gong still play.
**Test:** a table of every boss against every channel; an unexplained low cell fails. First filed in [call-the-peak 5](../../../../content-experience/operations/call-the-peak/cases/reference.md).

## R6. Charge is one scalar (copy the method)

**Event × channel × importance:** charged area skill × ground ring, plume, damage × rank 3.
A ring closes from 5 to 0.5 m over 1.1 s. The same charge value scales damage, radius and plume. It can be released after 0.18 s.
**Why it works.** Anticipation *is* the payoff preview, and the player may cash out early. **DarkSignal limit:** instant skills may not gain a wait. Use it only for existing channels and throw previews.

## R7. Whiff and hit (mixed)

**Event × channel × importance:** melee skill × shake, stop × rank 2.
One punch shakes 0.37 on air and 0.71 on contact, and stops time only on contact. Two other skills stop or shake fully on empty air.
**Lesson.** The first one teaches spacing. The others reward pressing. **Theory bound:** VL-6 and the competence study in the theory page.

## R8. The author's module sets the volume (losing case)

**Event × channel × importance:** equal-weight skills in two classes × lens × rank 2.
A 108-damage roll has no camera response. A 68-damage slam in another class has 0.95 shake and a full lens pulse.
**Test:** sort all skills by damage, control and risk, then look at load beside them. Any pair out of order needs a written reason.

## R9. The weak pulse erases the strong one (losing case)

**Event × channel × importance:** overlapping lens pulses × shared uniform × any.
A new pulse overwrites the timestamp and power. A 0.25 pulse can delete a fresh 1.36.
**Lesson.** This is DarkSignal's lens-owner question in another form. **Theory bound:** VL-3.

## R10. Parry is expensive because it is rare (copy the method)

**Event × channel × importance:** timed guard × stop, shake, sparks, lens, rumble × rank 3.
Stop 0.095 s, shake 1.25 (0.82 in first person), a spark fan, a ring, and a 0.29 s lens pulse. A plain block has 0.22 shake and no stop.
**Transfer:** DarkSignal's clean dodge is the same kind of event. Keep its ring and voice distinct from an ordinary dash.

## R11. A refusal that keeps talking (losing case)

**Event × channel × importance:** press with no stamina × toast × priority 1.
Each refused press raises a 3.5 s toast. A press on a cooling skill gives no answer at all. A skill with no cooldown raises the boss-style banner for 2.7 s on every cast.
**Lesson.** Three different answers to one question. **Theory bound:** VL-9; use the slot.

## R12. Big number, wrong colour (losing case)

**Event × channel × importance:** critical hit × damage number × rank 1.
The critical flag has no reader. Any hit of 80 or more turns orange, so a large normal hit looks critical and a small critical looks normal.
**Test:** assert the style from the flag. Same family as [audit-promises](../../../../content-experience/operations/audit-promises/cases/reference.md).

## R13. Reduced motion that reduces one thing (losing case)

**Event × channel × importance:** accessibility setting × all lens channels × all.
Its reduced-motion path sets shake to zero. Flash, zoom, colour split, blur and stops continue, and no slider covers them.
**Theory bound:** VL-12.

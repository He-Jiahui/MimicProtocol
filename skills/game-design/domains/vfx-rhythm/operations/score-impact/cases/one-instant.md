# Cases: one contact, one instant

[Procedure](../SKILL.md) · [rules VL-15 to VL-18](../../../rules/ladder.md) · [plan](../../../../../../../DESIGN-X-ESC-VFX-1.md) · [probe and receipts](../../../../../practice/x-esc-vfx-1/receipt-c1af95cb.json)

Tags: D-E2 measured at `c1af95cb`, R-E1 traced in the reference, R-E2 run offline on a practice dummy, E0 proposal. The original “After” entries are proposals; I1 has a measured V1 follow-up below.

## I1. The swing is heard after the hit is counted

**Before (D-E2).** Blade M1, one tap. Damage, number, hitmark and contact tick on the press frame. The attack voice is *asked* for on that frame and *heard* 50 ms later, because `LiveScores` hands the native sound to the score and the score's visual pickup is three to four frames. The first held picture arrives at the same 50 ms. Five classes of six do this. The Rifleman does not: its voice uses `nativeCue`.
**Trap.** Reading the sound request time. The request was early; the *claimed* voice was late. Log both times.
**What-if (D-E2, scratch copy, reverted).** `livePickup = 1` on the twelve already-resolved scores brings the voice to 0 ms for every M1. Damage times do not move. 46 tests in ten files pass with and without it.
**After.** Package V1. Keep actions whose release is a real later event (a cloud landing, a placed charge) at that event.
**Losing control.** Moving the *damage* later to match the voice. That is a combat retune.

**V1 landing (D-E2, 60 Hz).** The t511u trial was withdrawn: earlier pickup also moved four lens readings on the shared score clock. John accepted those four readings at t512u. The [V1 receipt](../../../../../practice/x-esc-vfx-1/receipt-v1.json) keeps the [V0 control](../../../../../practice/x-esc-vfx-1/receipt-7802ab81.json) separate. Four M1 voices and eight skill cues moved from 50 to 0 ms; no damage time moved. Summoner’s tap and hold lens peaks went from .10 to .08. Over ten seconds of held M1, time above the .05 lens threshold went from 22% to 23% for Blade and 18% to 19% for Seamwright.

**Placement rule.** Time the cue to the accepted placement when the footprint already exists. With the operator at (100,100), Fuse Tack and Deploy Sentry each dispatched one cue anchored at (106,100) on frame 0 instead of 3; an unpaid attempt produced none. An anchor does not establish spatial audio: Sentry’s deploy event has no coordinates. For a later release, keep the later clock: Latchcut, Offset Break and Wither Cloud still cue at 200, 500 and 400 ms in this fixture. These are dispatch measurements; perceived sync remains untested.

## I2. A miss that feels like a hit

**Before (D-E2).** Target moved 9 m aside. In all six classes the lens envelope and the hold equal the hit. Only damage, hitmark and tick differ.
**Reference (R-E1).** A miss has a smaller shake and no stop; a confirmed hit adds the stop.
**After.** Package V2 gives M1 no lens and no hold at all, so there is nothing to share. Package V5 adds the kick to confirmed events only.
**Check.** Play the hit and the miss with the sound off and the numbers hidden. A person must tell them apart by the body (E3, pending).

## I3. Held fire

**Before (D-E2).** Ten seconds of held M1 on an undying target: clock lost 53 to 107 ms per second, repeated pictures 1.6 to 3.6 per second, lens active 16 to 34% of the time. The Blade is the worst because its finisher has the invert, the lines and the 6 px shake on every third blow.
**After.** All zeros for the seven M1 scores.
**Trap.** Testing one press. The comfort problem is a *rate*.

## I4. A dummy is not an enemy

**What happened.** The reference was run offline: whoosh on the press, then damage, number and body flash together at 133 ms, about 40% into the swing. No second sound started and nothing was pushed. The cause is in the source: its practice dummy leaves the damage function early. The stack for a live enemy (spray, knockback, low voice) is R-E1 only.
**Rule.** Name the target type in every reference claim. DarkSignal's own range dummy also has `speed 0`, so knockback and stun do not run on it.

## I5. Two figures that look alike and are not

A whole-frame "changed pixels" figure counts the camera following a lunge, thin floor lines and smoke, so it rose on the DarkSignal *miss* too. A box brightness figure also contains whatever is drawn inside the box. Use them before and after in **one** game and one fixture. Never rank two games with them.

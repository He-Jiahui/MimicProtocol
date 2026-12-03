# Stage notice, search and leave: DarkSignal cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [evidence](../../../../../provenance/presentation-and-routine.md) · [receipt](../../../../../practice/x-esc-skills-2/receipt-756d4bc1.json)

**Before** is measured (D-E2) or traced (D-E1) at `756d4bc1`. Every **After** is **E0**. Hit time, damage, range and random draws never change.

## S1. The tell is the first notice

**Event × channel × importance:** first line of sight × body mark × priority 3.
**Before (D-E2, 20 seeds, a wall between).** Median seconds from simulation sight to wind-up: Husk 2.95, Mite 1.90, Skitter 0.88, Coilwick 0.63, Slabback 3.63. Bloat, Mote and Rime Pump 0.00 in all 20 seeds; the Brute under 0.25 s in 16. The Lobber begins before sight in 20 of 20.
**Limit.** Simulation sight is not what the camera shows, and the tell itself lasts 0.85 to 1.4 s.
**After (E0).** On the *first frame in which a body is in `state === 'hunt'` and truly sees the operator*, latched on the presentation side, the body plays one 0.3 s head turn and a soft located tick, limited to one per 0.6 s for the whole raid (N1). For ranged kinds the turn shares the tell's first frames. The wind-up does not move.
**Checks.** `windupT` start identical in 20 seeds; at most one tick per 0.6 s; the latch is per hunting spell; no cue for a disguised or suspicious mimic, a civilian or a patient; a body that commits without sight (the Lobber) is exempt and relies on its tell.
**Why `hunt` is required.** `raid.js` updates `los` for an unscanned disguised mimic near the operator and not for a civilian. A cue keyed on `los` alone would name the mimic, and it would be spent before the reveal.
**Why `los` is not enough even in `hunt`.** `raid.js` sets `e.los = !p.dead` when the body targets a sentry or a soldier, and a reveal frame can carry the value from the disguise. Read `operatorLos`, refreshed for hunters; give fliers their own test of sight against the operator. This applies to S2 as well.
**Extra tests.** A body attacking a post, a body attacking a soldier, a flier, and the reveal frame: no false cue. **Not here:** giving ranged kinds an acquisition delay is a balance package for John.

## S2. Ten seconds of the same pose behind a wall

**Event × channel × importance:** sight broken × pose × routine.
**Before (D-E2).** A Husk cut off by a wall stayed `hunt/approach` for 9.97 s, with no event, and walked to the true position. Skitter 5.42 s, Mote 10.40 s.
**After (E0).** Display only what is true. After 1.5 s without sight of the *operator*, the hunter's head scans left and right while it keeps walking, and its off-screen arrow becomes an outline. On reacquiring after at least 1.5 s without sight, S1's latch is re-armed and its tick plays once.
**Checks.** Path and timing identical. **Honesty rule:** the body really does know where you are, so do not draw "?" or a search cone. A real last-seen search is an AI change for John.

## S3. The hunter that was deleted

**Event × channel × importance:** recycled body × sound, marker × routine.
**Before (D-E2).** A Husk 75 m away was removed after 2.52 s with zero events. The horde recycles far bodies on purpose.
**After (E0).** No mark for an ordinary body beyond 62 m. If it carried a *tracked* fact (a contract target, a job body or a marked elite), emit `lostContact {kind}` and let the edge line say "Contact lost".
**Checks.** Recycle time and count identical. Elites, titans and grouped bodies use the existing exemptions. **Entry:** `raid.js` 2158 to 2160.

## S4. The neighbour who is already telling you (keep)

**Event × channel × importance:** disguised mimic's awareness × pose, body light, arc × priority 2.
**Today (D-E2 for times and events, D-E1 for the body).** At 3 m in sight, `suspicious` came at 6.67 s and awareness reached 1.0 at 11.95 s, with no event and no sound in 60 s. The *body does tell*: in `suspicious`, `raid.js` stops its walk and turns it to track the operator with no scan needed, and `scene.js` adds a 20 rad/s light pulse, a lean and a tilt. The awareness arc appears only with an open Resonance Link.
**Verdict.** This is a working deduction tell and must not be removed or quieted. The gap is small: no sound, and full awareness looks like `suspicious`.
**After (E0), only for a scanned mimic.** The existing link arc steps once at `suspicious` and once at full awareness, with one soft tick each. An unscanned body gets no *new* cue.
**Checks.** The existing pose, light, lean and turn are identical before and after. New cues for unscanned bodies over 60 s: zero. Arc value equals `aware`.
**For John, as its own package:** what 100% awareness should do, and whether the existing tell should be louder.

## S5. Arrival grace (keep)

**Today (D-E1).** New hostile arrivals wait 0.9 to 1.8 s before acting. Keep. Pair each arrival with its located sound, and never remove the grace to make room for a mark.

## S6. Shelter parking resets a wind-up

**Event × channel × importance:** body parked by Shelter rules × cancel × routine.
**Before (D-E1).** `shelterWait` and `shelterApproach` cancel wind-ups. The player sees an attack vanish.
**After (E0).** Reuse the interrupt mark from [F4](../../telegraph-intent/cases/darksignal.md), in the neutral colour, and show the body turning away.
**Checks.** The mark never plays for a killed body; Shelter rules are unchanged.

# State edges: refused, ready, cancelled

[Procedure](../SKILL.md) · [rules](../../../rules/checks.md) · [ladder rules](../../../../vfx-rhythm/rules/ladder.md) · [evidence](../../../../../provenance/presentation-and-routine.md)

Three events that the cue matrix usually omits because nothing was hit. **Before** is D-E2 or D-E1 at `756d4bc1`; **After** is E0.

| Event | Priority | Visual | Audio | Motion or haptic | Today | After |
|---|---|---|---|---|---|---|
| Press refused | 2 | Slot edge, 120 ms, with reason | One low tick | None: the body did nothing | 0 events in all six classes (D-E2) | [D7](../../../../vfx-rhythm/operations/rank-and-release/cases/darksignal.md) |
| R ready | 1 | Slot fills once, 160 ms | One soft tick, R only | None | Static class, no edge (D-E1) | [D8](../../../../vfx-rhythm/operations/rank-and-release/cases/darksignal.md) |
| Enemy wind-up cancelled | 2 | Broken line at the body, 350 ms | One dry click | None | Same three events as a plain hit (D-E2) | [F4](../../../../behavior-routine/operations/telegraph-intent/cases/darksignal.md) |

**Reference pair (R-E1).** No stamina raises a 3.5 s toast with a deny sound; a cooling skill gives nothing. One answer is too long and one is missing, for the same question. Neither is copied.

**Two independent ways.** Refused: slot edge and tick. Ready: filled slot and tick. Cancelled: mark and click. Test each with one channel off.

**Expected, observed, missed, duplicated.** Ten fresh refused presses → ten receipts. One held key → one. A refund from 2 s to 0 → zero ready ticks. Cancel on a Brute → zero.

**Losing control.** Use the central hit mark for the refusal. The mark then means both "you hit" and "you could not", and the [rank marks](rank-marks.md) rule is broken.

## V9a practice: a refusal tick is not an attack voice

At 60 Hz (Annex seed 7, raid seed 19), hold M2 on an eight-second Rifleman cooldown for 24 steps: one slot receipt. Alternate down/up ten times: ten receipts. The player, target, cooldown, combat RNG and world-grid trace match the no-press control. A fresh M1 with 120 ms left says `early`; at 121 ms it says `cooling`. Both use the same 120 ms slot treatment. Use the countdown rate: with venom numb slowing it to 70%, a remaining counter of 0.10 s still takes about 143 ms. None of these receipts saves a tap.

Keep the attack and feedback counters separate. A Summoner who cannot launch now has one low tick, zero attack voices and zero casts. Count the tick in VL-9 and exclude that named voice when comparing the attack sheet with its historical control. For VL-10, compare a naturally completed 26 s Summoner cooldown with 30 versus zero Radio: one R edge versus none. Compare the slot's 160 ms paint and the independent R voice; neither is evidence someone noticed it.

**Counterexample — input origin.** Press Shift during an 80 ms HitStop, release before the first simulation step, then compare available and cooling dodge. The available dodge must still cast. On a cooldown the queued press must give zero refusals; V9a's three-file candidate gives one. At the fixed-step call the queued and physical cases both carry `dodge: true`. Counting only rising simulation bits cannot tell them apart. Keep the actual frame adapter in the regression test; supplying a synthetic “buffered” flag in the test alone would give false evidence. See `test/feel-contact.test.js`, `test/hud-choreography.test.js` and `test/scan-audio.test.js`. Software evidence only; this failed integration has no waiver.

**Review inverses.** Let Numb expire during the window: with 100 ms left on M1, the next seven steps (116.7 ms) can finish the cooldown. The duration of a modifier matters as much as its rate. Reverse the case for a Surveyor whose existing stake outlives the cooldown: the counter is near zero, but R still cannot place another stake. With two simultaneous Summoner refusals, check that both the Reserve and Radio outlines survive until draw; counting two animation starts misses a cancellation on the same frame.

**V9a follow-up — separate admission from feedback.** On the port at `9c8b64b`, the released Shift still gave one unwanted denial. Sample whether the hold was active at the press, not when the simulation catches up: an 80 ms hold at 10% speed advances only 8 ms, less than one 60 Hz step. At 0 / 1 s of cooldown the replay now gives 1 / 0 casts, 0 / 0 denials and 0 / 0 low ticks. Reverse the origin: a fresh Shift gives the same casts but 0 / 1 denials and ticks, even on the step immediately after a replay with no intervening neutral step. Run two steps in that frame and continue holding: the second step and the next frame must not repeat the receipt. The original failure above remains evidence for the old candidate only.

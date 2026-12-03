# Show the decision: DarkSignal cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [evidence](../../../../../provenance/presentation-and-routine.md) · [receipt](../../../../../practice/x-esc-skills-2/receipt-756d4bc1.json)

**Before** is measured (D-E2) or traced (D-E1) at `756d4bc1`. Every **After** is **E0**. Hit time, damage, range and random draws never change.

## F1. One call for twelve different answers

**Event × channel × importance:** wind-up starts × located sound, caption × priority 3.
**Before (D-E2, one body, 60 s).** Of 16 kinds, 12 play `warn`, captioned "Incoming attack". Mote and Coilwick use `charge`, the Hollow `fuse`, the Shrike `wingbeat`. Brute and Titan add `charge` to `warn`. Tells run 0.5 s (Mite) to 1.4 s (Mote, Titan).
**After (E0).** Keep the event name `warn` and add one field: `raid.sfx('warn', x, z, {answer})`. Values: `aside` (Husk, Skitter, Slabback, Buffer, Rime Pump, Brute and Mite lines), `out` (Bellows, Spindle, Lobber, Titan), `out` also for the Coilwick and the Shrike. The Mote and the Bloat are `aside`, in line with their field-guide advice to move across the aim; the Mote's line is fixed when its charge starts, and cover cuts it only on maps with height. The Hollow's `fuse` is `run or kill`. `cover` is kept for a future attack that geometry really stops; no kind uses it today. `charge`, `fuse` and `wingbeat` take the same field, because the Mote's beam and the Coilwick's disc are captioned "Incoming charge" today, which is the Brute's word. One synth voice per answer, same loudness and length; caption is the verb ("Step aside"), English keys only, with translation left to X-I18N.
**Player notices** the same warning; **chooses** by its class, not its species; **recovers** because the next monster uses the same word.
**Checks.** Muted and captions-off runs each still carry the answer; event order identical apart from the field. **Losing control:** 12 voices, one per kind.
**Entry points** (line numbers at `756d4bc1`, search by symbol): `Raid.sfx` in `src/sim/raid.js`. `warn` callers: `behave.js` 188 (a helper shared by several kinds, so *each caller* passes the answer), 267, 313, 355; `roster.js` 106; `practice.js` 73. `charge` callers: `behave.js` 314, 324, 347; `roster.js` 32; `horde.js` 228; `fuse`: `behave.js` 334; `wingbeat`: `behave.js` 122; `boss.js` 123, 152, 179; `brood.js` 85; `raid.js` 2328. Then `src/ui/threat-sound.js`. **Do not tag `raid.js` 453**: it belongs to `giveOrder`, which nothing calls (F9).

## F2. A Mite's circle is a line

**Event × channel × importance:** pounce × floor shape × priority 3.
**Before (D-E2 for shape, D-E1 for motion).** The tell is a disc that follows the body for 0.5 s. The pounce then travels along a heading locked at the start of the crouch.
**After (E0).** The renderer draws a lane with the locked heading and real reach. `raid.areas` is also *simulation input*: `liveOK` in `src/sim/clerk.js` rejects a Clerk site near any `tele` by its `x`, `z` and `r`. So the area object keeps its position, radius and life, and only a presentation-side shape changes.
**Checks.** 100 seeds: the first contact point lies inside the drawn lane; lane start and end equal `leap` start and `v × t`; a Clerk visit in the same raid has identical sites with the change on and off. **Entry:** the `tele` drawing path in `src/render/scene.js`, fed by `e.atkAngle` and the `leap` values in `enemyStrike` case `mite`.

## F3. A stunned Brute swings with no warning on the floor

**Event × channel × importance:** slam during stun × floor shape × priority 3.
**Before (D-E2).** A 1.2 s stun at tell start: the shape is gone at 1.28 s and the blow lands at 2.50 s. Stun returns before `windupT` is decremented; the `tele` area keeps aging.
**After (E0).** While a stunned body still has a wind-up, the *renderer* keeps drawing the last geometry of its shape until the wind-up ends. Its fill follows `windupT / windupMax`, not the area's own age, or the shape would look ready for about 1.2 s before the blow. `raid.areas` is untouched, because freezing a `tele` would also move Clerk sites (F2). The blow still lands at 2.50 s.
**Checks.** Same stun at 0, 0.5 and 1.2 s: `drawn shape end − blow time` within one step, and the fill reaches its end at the blow. `raid.areas` content and Clerk sites identical. Blow time and damage identical. A cancelled tele still ends at once (`cancelTele`). **Entry:** the `tele` drawing path in `src/render/scene.js`; stun sources in `field-skills.js` and `accessory-combat.js` only to build the test.
**This is a display truth, not a retune.** It does not change which stuns delay a blow. Whether a stun *should* cancel a Brute's slam is John's balance question.

## F4. The interrupt that looks like any hit

**Event × channel × importance:** light body cancelled × world mark, click × rank 2.
**Before (D-E2).** A heavy hit on a Husk, Bloat or Skitter mid-tell cancels it. Events: `dmg`, `hit`, `sfx:contact`. Slabback and Brute do not cancel, and emit the same three. The player cannot learn which worked.
**After (E0).** On cancel emit `interrupted {id}`. The body shows a broken-line mark for 0.35 s and one dry click. The uncancelled case says nothing more.
**Checks.** One event for each cancel; zero for heavy bodies; damage identical. The mark is BR order 4, below an opening.

## F5. The opening nobody points to

**Event × channel × importance:** recovery × pose, label × priority 1.
**Before (D-E2 times, D-E1 marks).** Recovery averages 1.0 s (Husk) to 2.5 s (Shrike). Only "Overextended" (a blown Brute) and "Grounded" (Shrike) have a label. Buffer, Rime Pump, Coilwick and Mite were reported to have no distinct pose.
**After (E0).** Elite and heavy bodies with a recovery of at least 0.8 s show one thin bracket at the feet that shortens with `modeT`. Trash gets the pose only.
**Checks.** Bracket length equals `modeT` fraction; gone on the frame the body may act; no effect on target choice.

## F6. Two ranged kinds with no floor shape until the shot

**Event × channel × importance:** Bloat and Lobber wind-up × body, floor × priority 3.
**Before (D-E2).** The Bloat's tell is 0.9 s with no area; the Lobber's 1.0 s has none until the shell, whose ring then lasts 1.6 s. The Mote draws a beam line instead of an area.
**After (E0).** The Bloat gets a short muzzle glow that follows the operator, at half the Mote's line width. It must **track until release**, because `enemyStrike` aims at that moment; the Lobber also picks its landing point at release. The Lobber keeps its late ring; its long pre-ring time is readable from body scale only.
**Checks.** The line and the shot's first direction agree within one step at release; BR-2 holds for the ring.

## F7. Boss moves that do not speak

**Event × channel × importance:** Matron and Regent attacks × call, boss slot × rank 3.
**Before (D-E1).** Swipe has a wind-up but no call. Spit fan and spore rain have no `windupT` and use uncaptioned `spit`. The enrage after 5:00 is unannounced. `boss-readout.js` shows only stagger, swing, rush and burrow.
**After (E0).** Every boss move gets its answer call (F1) and one verb in the existing boss tactic slot, while the move is live and never in the centre. Enrage after 5:00 is **damage**, not speed: `boss.js` sets `rage` to +10% every 10 s. One call and the slot text with the live value, for example "Damage +20%", at the moment the rule turns on and at each step.
**Checks.** For each move in the `atkN` cycle: call time, slot text and damage time in one row. Slot rectangle unchanged.

## F8. Arrow, "!" and shape agree (keep)

**Today (D-E1).** A wind-up on screen draws a warning icon above the body, and off screen turns its bearing arrow white and larger. The charge lane equals its hit box, the cone, lane and pounce kinds lock their heading at the start of the tell (the Bloat and the Lobber do not), and the warning-length setting scales the tell. Keep all of it. New cues must not add a third icon.

## F9. A sentry order that nothing calls

**Event × channel × importance:** operator orders a sentry × located sound × priority 1.
**Today (D-E1).** `giveOrder` in `src/sim/raid.js` (448) plays `warn` at the ordered body, and `threat-sound.js` would caption that "Incoming attack". No code in the four revisions read here calls it, so **no player hears it**. It is an uncalled routine, not a live fault.
**After (E0).** Nothing in this plan. If orders come back, give them their own short voice and caption key. Decide "remove or revive" in the [claim audit](../../../../content-experience/operations/audit-promises/SKILL.md) (P11).
**Checks.** A search for callers on the tip. **Lesson:** trace the caller before you call a line of code a bug.

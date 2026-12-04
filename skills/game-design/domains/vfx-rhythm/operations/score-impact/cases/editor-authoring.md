# What the timeline editor shows and what a cast plays

X-TIMELINE-EDITOR-1, revision `7802ab8151df85da1b0e632d59f2fb75b0f14a8a`. Machine evidence (**E2**) from the [probe](../../../../../practice/x-timeline-editor-1/README.md); source readings are **E1**. No person or browser took part. The changes proposed for these cases are **E0** in [DESIGN-X-TIMELINE-EDITOR-1](../../../../../../../DESIGN-X-TIMELINE-EDITOR-1.md).

## A wind-up that looks long in the editor

**Symptom.** An author spends time on the 16-frame Barrage wind-up and sees four frames of it in a raid. **Trace.** `pickupFrames` gives a player cast at most 4 frames before contact (1 for `burstRifle`), and `Transport` plays the authored wind-up faster to fit. **Measured.** 21 of 25 player scores request a shorter wind-up. For 17 of them nothing else shows it; Piercing Line goes from 24 to 4. **Decision.** Put the readable part of such a skill in Impact and Dissipation, which always run at authored speed, and judge its wind-up at the live length. **Contrary case.** Hostile wind-ups, and four player skills that raise a warning (`seamThrust`, `offsetBreak`, `latchcut`, `witherCloud`), are drawn from the real warning timer, so their last authored frames are seen at authored speed.

## A rule that already protects a cue

**Question.** Could a sound placed in the wind-up be heard in the editor and lost in a fight? **Trace.** A marked or already wound-up attack starts its cast at `wind - 1`, and the transport fires only what the playhead crosses. Fed directly to the transport, a wind-up cue is heard from frame 0 and missed from `wind - 1` (E2). **But** `validate` refuses every cue except the contact and a recorded voice lead, so a valid edit cannot contain one. **Decision.** Keep that rule. If extra cues are ever allowed, keep them after contact.

## A second shake that passes the lock

**Symptom.** "Shake is locked" is repeated as a fact. **Trace.** The validator finds the *first* release shake and checks that one. **Measured.** A second shake of 11 px, or with `tau` 9, is accepted, and so is a 12 px shake in a player wind-up; moving the first by one frame is refused. No shipped score has two. **Decision.** Test a rule with a second instance, not only with a changed first one.

## A typing error that is accepted

**Measured.** An unknown clip field, an unknown score field and a meaningless third element in every key all pass `readEdit`. **Decision.** After an import, compare the effect and not only the "accepted" result. Before adding an optional field to the format, close the list of fields.

## Generation and disappearance have two owners

**Trace (E1).** A particle is born inside a `trail` or `dust` clip and ends at its `life`. A sentry, pool or summoned body is created and removed by the simulation; a score only draws an accent on that event ([Switchyard receipts](switchyard-receipts.md)). A cast cannot be stopped on its own; it plays out. All casts vanish together when play stops or the view is covered, and a warning vanishes when its timer returns 0. **Decision.** Ask which owner is wrong before editing a clip. A score that "does not disappear" may be a simulation object that still exists.

## A lifetime field can disagree with the picture (TE4)

On the TE4 branch from `1e08deca`, use two controls. On Barrage, shorten trail life from 8 to 6 in the 24-frame clip. Births then span 18 frames instead of 16; the right-hand shade contracts by exactly two frames and the clip still ends at the same time. Check the lane and stored `life` before playing. This is an emitter edit, not a change to the score clock.

Now import `brute.wall` with `life: 7` on its contact glint. That input passes the existing reader, yet a glint only draws during its one-frame clip; its renderer does not use the imported number. An early inspector showed a locked 7 next to a one-frame explanation. The control now shows the effective 1, leaves the imported value untouched, and stays absent when the optional field is missing. Reproduce with `node --test test/timeline-edit.test.js` (the permissive hostile glint case). **Rule:** for a locked readout, check what the consumer uses as well as what the importer accepts. E2 for the machine checks; whether an author understands the two shades without explanation still needs a person.

## Compare a live pickup to its fallback (TE8)

Keep the authored frames, clip data and elapsed seconds fixed; vary only the pickup the shipped library supplies. On TE4 parent `d0ce01a`, Barrage still has 16 authored frames, but its explicit pickup is **1**. A test copy without that override takes **4** frames, as in the earlier design measurement. From frame 7 of Marker Grenade, the corresponding intervals to contact are **1/8** and **1/2** of a reference frame. A test that checks only the fallback can pass while the editor misrepresents the shipped attack.

For a warned attack, compare a fractional frame against `LiveScores.windups` *before* the warning expires. Then step through expiry: the cast begins at `wind - 1`, and only the committed cast can sound the hit. Run `node --test test/timeline-preview.test.js` for both controls and the handoff. These are E2 timing measurements; whether a person can distinguish the handoff at normal speed is pending.

## Count births and survivors separately (TE5)

Keep Barrage's 24-frame trail and its 8-frame life. In an editor draft, enter `0, 0, 0, 6, 6`. At local frame 6 only **two** filaments are born, but **five** draw: the first three are still alive. At frame 8 only two remain; at frame 14 none do. The legal birth window still runs through frame 16. The two lane ticks mark actual onsets, and the height distinguishes the three births from the two. Clear the field to restore ten evenly spaced starts, including fractional frames; do not round those into a saved list.

Check the draw arguments as well as the counts. With a traced laser, a shorter list can have the right timing but still put every filament on the first segment if indexing assumes ten. Compare each endpoint with the assigned segment, including a very short one. Reproduce with `node --test test/timeline-births.test.js` (E2). Whether a person can read the multiplicity or likes the burst is pending.

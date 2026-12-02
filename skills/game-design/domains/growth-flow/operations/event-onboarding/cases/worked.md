# Cases: Measure recognition on a second opportunity

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [procedure](../SKILL.md)

These are worked design or review exercises. Existing behavior is identified by source; proposed timings and trial traces are not new game behavior or observed player sessions.

Study trail: t325u event-onboarding; src/sim/mainline-track.js and tutorial.js; GameForge playtest. [External examples and transfer limits](../../../../../provenance/FIELDNOTES.md).

## 1. Supply Drop, second crate

**Set up.** Use two crates in a legacy device-course exercise; first is marked and guided. Place the second where it can actually be found. In paper trial A give no invitation, marker or location hint; B acts only after the guided location hint at +30 s; C never has a second spawn. Merely acting before +30 s is insufficient if Relay already announced the second device.

**Work it.** Log spawn, line-of-sight opportunity, hint, first action and hold. Compare A vs B even if both earned a payout. Separate C as unavailable rather than “failed to learn.” Check the no-device route still hands off.

**Decide.** Only A supports unprompted recognition. One independent success in two available trials, not two in three and not a population estimate. An NPC or automatic payout cannot stand in for player action.

## 2. Suppression into Line

**Set up.** Annex teaches painting five dummies before firing Piercing Line. Count painted bodies and when M2 was pressed. In a proposed follow-up present a differently spaced pair, without repeating the instruction.

**Work it.** Let stationary targets pose no threat. First try teaches aim → paint → line; on the second observe whether the player repositions to put both marks on one line. Do not score hitting one accidentally as control of the sequence.

**Decide.** Both marked and one aligned shot is the criterion in the transfer trial. If the player needed the prompt again, record assisted. Keep this separate from whether the VFX felt satisfying.

## 3. Recognize the cost, not just the icon

**Set up.** Use Static Shrine as a safe briefing before its horde cost, then offer a later unmarked one when extraction is already viable. Accept deliberate avoidance as a possible informed decision.

**Work it.** First trial: note one interaction and visible cost. Second trial: observe approach/use or approach/leave; ask after the run what would have changed if activated. Include one pass where the shrine was never seen.

**Decide.** Correctly explaining the trade after choosing to leave can meet the understanding criterion; no sighting is unavailable, not evidence of refusal. Requires E3 for a learning claim; the paper paths only specify what to observe.

## 4. A green recognition test that rewards a supplied answer

`on_second_siren_use × field instruction/debrief × teaching progress`. On catalog start `d2685cd0`, run `node --test --test-name-pattern='guided lesson points to the second device' test/mainline-pacing.test.js`. The green test actually expects “You spotted that one yourself” **after Relay supplies the grid square**. The old code and test agree; neither proves independent discovery. This is the legacy device course, not a task in Spindle Ward.

**Sibling retest** at X-CONTENT-FIX-1 `083817f70744e5b8d34f16759d98f53f31096777`: `node --test --test-name-pattern='a used siren after the grid hint|an unannounced siren needs|a missed second device|teaches one marked siren lightly' test/mainline-pacing.test.js test/mainline.test.js`. Compare actual second-use events and their consumers:

| Conditions before activating | Required distinction |
|---|---|
| No second device available | Exclude from opportunity count; hand the district back. |
| Visible, no activation | No use and no recognition receipt. |
| No invitation, then actual use | `unannounced`; one recognition event. |
| Invited, but no location supplied | `invited`; credit may advance the legacy course, but exclude from the wholly unprompted numerator. |
| Location supplied, then actual use | `located`; advance the field instruction to “Traffic returns” without independent-discovery credit or self-discovery praise. |

Reject an attribution if it keys all three outputs (field instruction, recognition credit, debrief) off the same boolean: guided use can finish the task without earning independent credit. These were scripted comparisons. Whether people discover the second device without help is **PENDING**.

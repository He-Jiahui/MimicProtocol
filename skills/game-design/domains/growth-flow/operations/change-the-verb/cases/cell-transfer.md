# One cell, two legal second actions

X-CONTENT-FIX-1 · December 2, 2026. [Procedure](../SKILL.md) · [baseline exercise](worked.md) · [executable trial](../../../../../../../test/content-transfer.test.js) · [event opportunity rule](../../event-onboarding/cases/second-use.md).

**Decision.** After one safe, coached cell shot in Training Annex A5, spend another cell to fire Piercing Line during recovery **or** bank it for Suppressive Barrage. At `2e006837` both were legal combat verbs but only the second Line advanced the lesson. The HUD demanded “Repeat one cell shot”; firing a charged Barrage left the lesson waiting. Attribution: the tutorial's reader checked only `cellShots`, not the ultimate's captured `channel.cells`. Comparing resource loss alone would also accept the wrong action.

**Intervention and measure.** Retain the first coached input and the 24-round cell. On the next turn ask for use of a cell without prescribing its spender. Check a real cell shot or a Barrage that captured at least one cell. Track offer availability, idle hint and selected verb in the current Annex attempt only. The hint returns after the existing 20 active seconds; an empty Barrage, free Line or elapsed timer does not spend a second cell. The normal stage checkpoint still owns restart.

| Executed E2 input after coaching | Cell opportunity | Hint | Outcome |
| --- | --- | --- | --- |
| Load, activate Barrage | yes | no | bank snapshot 1, zero further cell shots, A6 after the channel |
| No second cell, activate an empty Barrage, wait >20 s | no | yes | A5 open, action absent; never count as a failed recognition |
| Recover in that attempt: load, use free Line then cell Line | yes | yes | free cast ignored; actual cell Line accepted, then ordinary R completes A5 |
| Interrupt the pending attempt, resume A5, complete coaching and cell Line | yes in fresh attempt | no | no carryover receipt, `line` observed and A6 reached after Barrage |
| Practice pair, six metres apart on one row, same no-counter setup twice | yes in both scripts | none: range has no lesson | line path +1 cell shot; bank path +0 cell shots and `channel.cells=1`; same original M2 cooldown continues |

The executable fixture accelerates resource income through the live 24-round accumulator, then sends real simulation input edges. The full A1–A8 scripted traversal also runs in `test/sim.test.js`. No damage, resource rate or cooldown changed. The stationary range pair differs from the Annex's staggered five and shows that the two actions remain usable outside the coach. **Human transfer remains PENDING.** The neutral objective still asks for a resource use; the trial measures an *unprescribed spender*, not spontaneous decision-making by a person. A future observer should log whether the operator revisited the radio or read a hint and ask what they saved the cell for after the run.

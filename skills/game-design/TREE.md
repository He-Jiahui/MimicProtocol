# Theory → operational rule → concrete operation

A leaf is a file with replayable cases. IDs are stable handles for a later design review. “Transfer” means the recipe applies to a neighboring situation; it is not a claim that new content was shipped there.

| Theoretical node | Decision rule | Operation and cases |
| --- | --- | --- |
| [Spine, pearl, beat](domains/narrative-causality/theory/world-remembers.md) | [Bound the segment, turn the player's action into the next situation](domains/narrative-causality/rules/acceptance.md) | [Author a segment](domains/narrative-causality/operations/author-segment/cases/spindle-ward.md): A1 street investigation, A2 civilian corridor, A3 shell and Matron. |
| [Causal identity across a join](domains/narrative-causality/theory/world-remembers.md) | [Compare at equal progress; restore the read on return](domains/narrative-causality/rules/acceptance.md) | [Carry a fact](domains/narrative-causality/operations/carry-through-return/cases/two-histories.md): B1 carrier choice, B2 interrupted choice, B3 prologue rescue transfer. |
| [Pacing as time-density](domains/narrative-causality/theory/world-remembers.md) | [Plan the event numerator, the clock and the job of the following valley](domains/narrative-causality/rules/acceptance.md) | [Shape density](domains/narrative-causality/operations/shape-density/cases/pressure-curve.md): C1 reveal into evacuation, C2 supply race into roof approach, C3 shell break into quiet return. |
| [Perceived cause and measured behavior](domains/narrative-causality/theory/world-remembers.md) | [Separate hard proof, persona hypothesis and independent review](pipeline/diagnose-through-review.md) | [Review a trace](domains/narrative-causality/operations/review-trace/cases/unequal-evidence.md): D1 skip-radio routing, D2 free explorer, D3 practice and growth isolation. |

Four operational leaves; twelve cases. To extend: add a case under the leaf that changes an author's decision, identify its game producer and observable reader, state whether it is an implemented trace or a design target, and index it here. Create a new rule only if the old one would give the wrong answer.

## Cases filed against the reconciled catalog

The four leaves above describe the original X-QUEST-STORY-1 checkout. For new cases, use the owning operation names from X-SKILLS-RECONCILE-1 (`d2685cd0`); the complete catalog's 19 leaves and 112 cases are not installed in this branch.

| Theory → rule | Operation → case to run |
| --- | --- |
| [Causal identity](domains/narrative-causality/theory/world-remembers.md) → [check the action, its forecast and its later reader](domains/narrative-causality/rules/acceptance.md) | `quest-consequences`: [First aid with or without an earlier treatment](domains/narrative-causality/operations/quest-consequences/cases/first-aid.md); [the tenth resident and the lethal hit](domains/narrative-causality/operations/quest-consequences/cases/ward-handoffs.md). |
| [Pressure and density](domains/narrative-causality/theory/world-remembers.md) → [sample the actual release](domains/narrative-causality/rules/acceptance.md) | `mainline-pacing`: [matched Matron and quiet-ward windows](domains/narrative-causality/operations/mainline-pacing/cases/ward-close.md), with executable replay and a routine-banner control. |

---
name: content-experience
description: Diagnose or design how Mimic Protocol content is taught, prompted, chosen, left, failed and remembered. Use when players miss a verb, cannot read a stake, gain something without feeling it, or fail without knowing why.
---

# Make content legible enough to matter

Content feels meaningful when a player can **notice** what is possible, **choose** with the price in view, and **recover** with a reason. Start at the [theory](theory/model.md), name the failing row in the [checks](rules/checks.md), pass the proposal through the [transfer gate](rules/transfer-gate.md), then copy the closest case.

| The player says or does | Load |
|---|---|
| "I finished the lesson but never did the thing" | [onboard-by-doing](operations/onboard-by-doing/SKILL.md) |
| "I did not see I could use that" / "E did something else" | [offer-interaction](operations/offer-interaction/SKILL.md) |
| "What am I meant to be doing, and where?" | [read-objective](operations/read-objective/SKILL.md) |
| "Should I leave now? What do I lose?" | [leave-with-stakes](operations/leave-with-stakes/SKILL.md) |
| "I bought it. What changed?" | [buy-and-specialise](operations/buy-and-specialise/SKILL.md) |
| "What is this thing and how do I answer it?" | [teach-counterplay](operations/teach-counterplay/SKILL.md) |
| "Is this contract done, worth it, or lost?" | [run-contract-line](operations/run-contract-line/SKILL.md) |
| "Is build B better than build A?" | [rehearse-and-compare](operations/rehearse-and-compare/SKILL.md) |
| "I died and learned nothing" / "Who needs help?" | [explain-failure](operations/explain-failure/SKILL.md) |
| "Text is sitting on my aim" | [clear-the-reticle](operations/clear-the-reticle/SKILL.md) |
| "The fight started before I agreed to it" | [call-the-peak](operations/call-the-peak/SKILL.md) |
| "The lock game punished me and I do not know how" | [stage-a-skill-check](operations/stage-a-skill-check/SKILL.md) |
| "The game told me something untrue" | [audit-promises](operations/audit-promises/SKILL.md) |

For *how strong* a moment is, use [rank-and-release](../vfx-rhythm/operations/rank-and-release/SKILL.md). For *what a body decided*, use [behavior-routine](../behavior-routine/SKILL.md).

This domain owns **what the player is told, offered and shown to have changed**. It does not own geometry ([hud-layout](../ui-layout/operations/hud-layout/SKILL.md)), timing and focus ([mode-shell](../ui-choreography/operations/mode-shell/SKILL.md), [reveal-choice](../ui-choreography/operations/reveal-choice/SKILL.md)), causality ([quest-consequences](../narrative-causality/operations/quest-consequences/SKILL.md)), range isolation ([practice-range](../growth-flow/operations/practice-range/SKILL.md)) or the verdict ([review-evidence](../evaluation-gates/operations/review-evidence/SKILL.md)). When two owners disagree, the older owner's measured contract wins and this domain files the conflict. One exception comes from John (t485u): a single live operation prompt with a size limit and an exit event may sit near aim, although the [layout contract](../ui-layout/rules/contract.md) counts a stationary proximity prompt as settled chrome. X-UI-PROMPT-1 (`1c2bdfc8`) amended that clause on its own branch; until it is integrated here, record both numbers.

Evidence tags on every case: **R-E2** the reference was run and measured; **R-E1** its source was traced; **D-E2 / D-E1** the same for DarkSignal at `756d4bc1`; **E0** a proposal nobody has built. No case here is E3. The reference is [ideas only](../../provenance/ESC-REFERENCE.md).

P5 implementation practice: [three ending cases](operations/explain-failure/cases/settled-endings.md) · [two receipt audits](operations/audit-promises/cases/receipt-readers.md).

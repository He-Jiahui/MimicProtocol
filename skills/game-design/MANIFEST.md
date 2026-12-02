# Mimic Protocol design field guide

**Later official sessions:** start with the symptom or operation below. Read its local SKILL, its linked rules, and two contrasting cases (including the failure case); open the theory when the attribution is uncertain. Use the [full tree](TREE.md) for direct shelf links. One operation owns each decision; do not load all the collections. The procedure and cases are design evidence, not permission to change content.

| When the task says… | Load the decision owner |
|---|---|
| Turn a complaint into a filed comparison | [diagnose-and-file](pipeline/operations/diagnose-and-file/SKILL.md) |
| Score a player or monster impact against contact | [score-impact](domains/vfx-rhythm/operations/score-impact/SKILL.md) |
| Reveal a reward without withholding the choice | [reveal-choice](domains/ui-choreography/operations/reveal-choice/SKILL.md) |
| Transfer input and return focus across modes | [mode-shell](domains/ui-choreography/operations/mode-shell/SKILL.md) |
| Move, refuse or cancel an item without losing its identity | [inventory-interaction](domains/ui-choreography/operations/inventory-interaction/SKILL.md) |
| Animate one changing HUD element or leave a frequent receipt static | [paint-hud-event](domains/ui-choreography/operations/paint-hud-event/SKILL.md) |
| Budget the Experience HUD around the aim point | [hud-layout](domains/ui-layout/operations/hud-layout/SKILL.md) |
| Fit a menu or offer and reach its controls with digital input | [layout-sheet](domains/ui-layout/operations/layout-sheet/SKILL.md) |
| Arrange a taught segment and hand it back to exploration | [mainline-pacing](domains/narrative-causality/operations/mainline-pacing/SKILL.md) |
| Prove a choice survives a join, interrupt or reload | [quest-consequences](domains/narrative-causality/operations/quest-consequences/SKILL.md) |
| Keep an enduring lesson and expire a stale instruction | [comms-delivery](domains/narrative-causality/operations/comms-delivery/SKILL.md) |
| Measure recognition on a second opportunity | [event-onboarding](domains/growth-flow/operations/event-onboarding/SKILL.md) |
| Repeat one variable and prove practice cannot settle | [practice-range](domains/growth-flow/operations/practice-range/SKILL.md) |
| Turn a numerical reward into a decision comparison | [change-the-verb](domains/growth-flow/operations/change-the-verb/SKILL.md) |
| Separate the price of entering from choices inside a reveal | [replay-choice](domains/growth-flow/operations/replay-choice/SKILL.md) |
| Score a cue, its rivals and a muted control | [cue-matrix](domains/feedback-juice/operations/cue-matrix/SKILL.md) |
| Seal a hard sheet with units, clock, denominator and controls | [measure](domains/evaluation-gates/operations/measure/SKILL.md) |
| Use a sealed sheet to compute named task hypotheses | [project](domains/evaluation-gates/operations/project/SKILL.md) |
| Decide pass, fail, pending or waiver against a frozen artifact | [review-evidence](domains/evaluation-gates/operations/review-evidence/SKILL.md) |

The [four hard checks](pipeline/rules/checks.md) each link to a losing fixture. For a cross-domain request, follow the first observable divergence: score timing belongs to VFX, visibility and focus to UI, remembered decisions to narrative, paid or taught verbs to growth, cue priority and release to feedback, and the strength of a verdict to evaluation. Review uses the owner's measurements without creating a second standard.

**Start with a live disagreement.** Trace [both carrier histories](domains/narrative-causality/operations/quest-consequences/cases/two-histories.md) before borrowing a paper route; compare [live contact with editor wind-up](domains/vfx-rhythm/operations/score-impact/cases/worked.md) before delaying a hit; distinguish [paying a stake](domains/growth-flow/operations/replay-choice/cases/wager.md) from picking a back. Before applying a finding, match the target revision in the [package ledger](provenance/PACKAGES.md). The original failures, later sibling repairs and human waivers answer different questions. For a claim of unique VFX authorship, start with the [SHEETS comparison](domains/vfx-rhythm/operations/score-impact/cases/sheets-1.md); the TL lookup is the earlier grammar.

Retrieve a technique and a contrary case before tuning. File the comparison and its smallest retest next to the owner. Numbers are either project constraints, observed outputs at a named revision, or trial settings. Link the source and keep the losing trial after a repair. See [external rights and notices](provenance/SOURCES.md) and [research by failure](provenance/FIELDNOTES.md).

**Evaluation review on this integration.** `npm run --silent eval:range` measures the current simulation, then projects four named hypotheses, then adjudicates new observations. A scoped human waiver can exit zero; FAIL and PENDING do not. [Independent X-REV-EVAL-1 review, final frozen receipts and claim limits](practice/x-rev-eval-1/REVIEW.md). The [approval counterexample](domains/evaluation-gates/operations/review-evidence/cases/05-break-an-approval.md) shows why an archived candidate cannot simply be promoted to a pass on newer checks. `node tools/design-eval/measure-surfaces.mjs` demonstrates the timing and HUD calculators on invented fixtures and the quest checks on a real simulation. Neither command measures physical devices or player behavior. Keep the original [X-EVAL-1 practice ledger](practice/x-eval-1/REVIEW.md) frozen.

**UI choreography package cases.** X-REV-CHOREO-1 also filed game-tested shelves used during that review: [open/close a panel](domains/ui-choreography/operations/panel/cases/open-close.md), [HUD cluster mode edges](domains/ui-choreography/operations/hud-cluster/cases/mode-edges.md), [frequent feedback](domains/ui-choreography/operations/frequent-feedback/cases/frequency-and-importance.md), [focus ownership](domains/ui-choreography/operations/focus-ownership/cases/modal-or-pop.md), and [reward score](domains/ui-choreography/operations/reward/cases/chest-score.md). See the [review loop](pipeline/ui-review.md), [prior routes](pipeline/prior-routes.md), and [choreography provenance](provenance/ui-choreography.md).

**UI layout package cases.** X-REV-LAYOUT-1 also filed game-tested field, browse, offer and read shelves: [field](domains/ui-layout/operations/field/README.md), [browse](domains/ui-layout/operations/browse/README.md), [offer](domains/ui-layout/operations/offer/README.md), [read](domains/ui-layout/operations/read/README.md). See [layout review](pipeline/layout-review.md), [layout practice](pipeline/layout-practice.md), and [layout provenance](provenance/layout.md).

**X-DEEP-OVERHAUL-1: follow one event past its apparent owner.** Start with [how to separate authored content from a live handoff](pipeline/operations/diagnose-and-file/cases/ward-owner.md). From there use [the survey's two routes](domains/narrative-causality/operations/quest-consequences/cases/first-record-reader.md), [scan recovery](domains/growth-flow/operations/event-onboarding/cases/ward-scanner-transfer.md), [the thrown marker and paid sentry](domains/vfx-rhythm/operations/score-impact/cases/switchyard-receipts.md), [a saved order on return](domains/ui-layout/operations/layout-sheet/cases/ward-return.md), or [a failing death receipt](domains/evaluation-gates/operations/review-evidence/cases/ward-settlement.md). The [package review and replay commands](practice/x-deep-overhaul-1/REVIEW.md) distinguish passing machine checks from the unanswered player questions.

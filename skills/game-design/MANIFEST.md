# Mimic Protocol design field guide

**Later official sessions:** start with the symptom or operation below. Read its local SKILL, its linked rules, and two contrasting cases (including the failure case); open the theory when the attribution is uncertain. Use the [full tree](TREE.md) for direct shelf links. One operation owns each decision; do not load all the collections. The procedure and cases are design evidence, not permission to change content.

| When the task says… | Load the decision owner |
|---|---|
| Turn a complaint into a filed comparison | [diagnose-and-file](pipeline/operations/diagnose-and-file/SKILL.md) |
| Combat, sustained fire or a finisher flashes, inverts, freezes or draws lines over the world | [Local contact without screen treatment](domains/vfx-rhythm/operations/score-impact/cases/unheld-contact.md) · [94-score before/after inventory](domains/vfx-rhythm/operations/score-impact/cases/timeline-optics-inventory.md) |
| Integrate a randomized launch under several live magnetic sources | [integrate-field](domains/physical-motion/operations/integrate-field/SKILL.md) |
| Make a dodge, lunge, pounce or charge carry momentum and respect its landing | [launch-burst](domains/physical-motion/operations/launch-burst/SKILL.md) |
| Align pulls, impacts, drops or guided rounds; decide when to retain a position write | [audit-motion](domains/physical-motion/operations/audit-motion/SKILL.md) · [site inventory](practice/x-physics-audit-1/inventory.md) |
| Score a player or monster impact against contact | [score-impact](domains/vfx-rhythm/operations/score-impact/SKILL.md) |
| Reveal a reward without withholding the choice | [reveal-choice](domains/ui-choreography/operations/reveal-choice/SKILL.md) |
| Transfer input and return focus across modes | [mode-shell](domains/ui-choreography/operations/mode-shell/SKILL.md) |
| Move, refuse or cancel an item without losing its identity | [inventory-interaction](domains/ui-choreography/operations/inventory-interaction/SKILL.md) |
| Animate one changing HUD element or leave a frequent receipt static | [paint-hud-event](domains/ui-choreography/operations/paint-hud-event/SKILL.md) |
| Budget the Experience HUD around the aim point | [hud-layout](domains/ui-layout/operations/hud-layout/SKILL.md) |
| Fit a menu or offer and reach its controls with digital input | [layout-sheet](domains/ui-layout/operations/layout-sheet/SKILL.md) |
| Remove a quest gate without losing its later consequence | [Mainline pacing: entry, detour and return](domains/narrative-causality/operations/mainline-pacing/cases/guidance-not-permission.md) · [Postpone prologue and practice](domains/narrative-causality/operations/mainline-pacing/cases/postpone-training.md) · [runtime probes](practice/x-quest-flow-1/README.md) |
| Arrange a taught segment and hand it back to exploration | [mainline-pacing](domains/narrative-causality/operations/mainline-pacing/SKILL.md) |
| Prove a choice survives a join, interrupt or reload | [quest-consequences](domains/narrative-causality/operations/quest-consequences/SKILL.md) |
| Keep an enduring lesson and expire a stale instruction | [comms-delivery](domains/narrative-causality/operations/comms-delivery/SKILL.md) |
| Measure recognition on a second opportunity | [event-onboarding](domains/growth-flow/operations/event-onboarding/SKILL.md) |
| Repeat one variable, prove practice cannot settle, or trace a range boss that never casts | [practice-range](domains/growth-flow/operations/practice-range/SKILL.md) · [Missing boss skills and false-positive Counterfire](domains/growth-flow/operations/practice-range/cases/boss-skills.md) |
| Turn a numerical reward into a decision comparison | [change-the-verb](domains/growth-flow/operations/change-the-verb/SKILL.md) |
| Bind an in-raid trigger to an effect, price its charge and bound it | [bind-trigger-effect](domains/growth-flow/operations/bind-trigger-effect/SKILL.md) |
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

## Content experience (X-ESC-SKILLS-1)

Use this shelf when the player cannot **notice** an option, **choose** with its price in view, or **recover** with a reason. Start at the [domain router](domains/content-experience/SKILL.md), then pass any borrowed idea through the [transfer gate](domains/content-experience/rules/transfer-gate.md). Earlier domains keep their measured contracts.

| When the task says… | Load the decision owner |
|---|---|
| Teach a verb by effect, on every device, without a gate | [onboard-by-doing](domains/content-experience/operations/onboard-by-doing/SKILL.md) |
| Offer a use/E action at the object with its true cost and refusal | [offer-interaction](domains/content-experience/operations/offer-interaction/SKILL.md) |
| Show verb, place and remaining count for an offered task | [read-objective](domains/content-experience/operations/read-objective/SKILL.md) |
| Frame extraction, return or continuing with settlement numbers | [leave-with-stakes](domains/content-experience/operations/leave-with-stakes/SKILL.md) |
| Sell or draft a change and land it on the affected control | [buy-and-specialise](domains/content-experience/operations/buy-and-specialise/SKILL.md) |
| Write a bestiary, item or boss line a player can act on | [teach-counterplay](domains/content-experience/operations/teach-counterplay/SKILL.md) |
| Author or retire a contract, job or quest line | [run-contract-line](domains/content-experience/operations/run-contract-line/SKILL.md) |
| Make a training range compare builds fairly | [rehearse-and-compare](domains/content-experience/operations/rehearse-and-compare/SKILL.md) |
| Explain a death, a loss or a downed ally | [explain-failure](domains/content-experience/operations/explain-failure/SKILL.md) |
| Decide whether a message lives in the world, near aim, at the edge or in a sheet | [clear-the-reticle](domains/content-experience/operations/clear-the-reticle/SKILL.md) |
| Start a boss or siege with consent and a release | [call-the-peak](domains/content-experience/operations/call-the-peak/SKILL.md) |
| Judge a lock, hack or timing test before building it | [stage-a-skill-check](domains/content-experience/operations/stage-a-skill-check/SKILL.md) |
| Find text with no live rule, or rules with no text | [audit-promises](domains/content-experience/operations/audit-promises/SKILL.md) |

Evidence, rights and the ideas-only restriction: [ESC-REFERENCE](provenance/ESC-REFERENCE.md). Independent review and open findings: [X-ESC-SKILLS-1](practice/x-esc-skills-1/REVIEW.md).

## Presentation ladder and routine feel (X-ESC-SKILLS-2)

Use these when the fight itself is hard to read. The first is about *how strong* a moment may be, the second about *what a body decided*. Both change display only; a number or AI change goes to John as its own package.

| When the task says… | Load the decision owner |
|---|---|
| Rank events that share a fight, budget the lens and holds, return to rest | [rank-and-release](domains/vfx-rhythm/operations/rank-and-release/SKILL.md) |
| Make an attack show its tell, lock and opening | [telegraph-intent](domains/behavior-routine/operations/telegraph-intent/SKILL.md) |
| Show first sight, lost sight and leaving play | [stage-contact](domains/behavior-routine/operations/stage-contact/SKILL.md) |
| Show whose turn it is in a pack, and off-screen danger | [share-the-attack](domains/behavior-routine/operations/share-the-attack/SKILL.md) |
| Show what a patient, soldier or follower is doing | [follow-and-support](domains/behavior-routine/operations/follow-and-support/SKILL.md) |
| Answer a refused press, a ready skill or a cancelled attack | [state-edges](domains/feedback-juice/operations/cue-matrix/cases/state-edges.md) |
| Decide whether a reference finding needs a new leaf | [theory-versus-reference](pipeline/operations/diagnose-and-file/cases/theory-versus-reference.md) |

Evidence and sources: [presentation and routine](provenance/presentation-and-routine.md). Probe, receipts and review: [x-esc-skills-2](practice/x-esc-skills-2/REVIEW.md).

## Hit feel (X-ESC-VFX-1)

| When the task says… | Load the decision owner |
|---|---|
| A swing feels late, a miss feels like a hit, or held fire is tiring | [one-instant](domains/vfx-rhythm/operations/score-impact/cases/one-instant.md), then [score-impact](domains/vfx-rhythm/operations/score-impact/SKILL.md) |
| A light hit feels weak, a burst flickers, or an early tap is lost | [light-hit-stack](domains/feedback-juice/operations/cue-matrix/cases/light-hit-stack.md) |
| Which small package does this? | [DESIGN-X-ESC-VFX-1](../../DESIGN-X-ESC-VFX-1.md) section 6 |

**X-ITEM-RUNES-1 implementation:** [Five live comparisons](domains/growth-flow/operations/bind-trigger-effect/cases/live-bindings.md) cover why a delayed hit, locked row or paid assembly disagreed with the previous system. [Implementation practice](practice/x-item-runes-1/implementation.md) binds the test paths, retuned model, model limits and next human questions.

**Players do not see the E / Use prompt:** [place the available operation beside the operator or reticle](domains/ui-layout/operations/field/cases/operation-at-hand.md). Includes the left-lane failure, seven named world/owner cases, scan priority and cinematic Hold. Start here before moving any settled HUD instruments.

**X-DEEP-OVERHAUL-1: follow one event past its apparent owner.** Start with [how to separate authored content from a live handoff](pipeline/operations/diagnose-and-file/cases/ward-owner.md). From there use [the survey's two routes](domains/narrative-causality/operations/quest-consequences/cases/first-record-reader.md), [scan recovery](domains/growth-flow/operations/event-onboarding/cases/ward-scanner-transfer.md), [the thrown marker and paid sentry](domains/vfx-rhythm/operations/score-impact/cases/switchyard-receipts.md), [a saved order on return](domains/ui-layout/operations/layout-sheet/cases/ward-return.md), or [a failing death receipt](domains/evaluation-gates/operations/review-evidence/cases/ward-settlement.md). The [package review and replay commands](practice/x-deep-overhaul-1/REVIEW.md) distinguish passing machine checks from the unanswered player questions.

## Skill timeline editor (X-TIMELINE-EDITOR-1)

| When the task says… | Load the decision owner |
|---|---|
| An edit in `?timeline` looks different in a raid, or an import accepts a mistake | [editor-authoring](domains/vfx-rhythm/operations/score-impact/cases/editor-authoring.md), then [score-impact](domains/vfx-rhythm/operations/score-impact/SKILL.md) |
| Which small package changes the editor? | [DESIGN-X-TIMELINE-EDITOR-1](../../DESIGN-X-TIMELINE-EDITOR-1.md) section 7 |

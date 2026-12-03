# Checks: what must be observable, with units

[Theory](../theory/model.md) · [promises](../theory/promises.md) · [transfer gate](transfer-gate.md)

Numbers marked **P** are existing DarkSignal project values. **G** is a published guideline. **T** is a trial setting from this study: use it to find failures, never report it as a proven threshold. Measure in CSS px at a stated viewport, seconds on a named clock, metres on the sim grid.

| ID | Check | Fails when | Operation |
|---|---|---|---|
| **CX-1 anchor** | Centre of the live operation prompt to the eligible object, operator or reticle ≤ 270 px at 1600 px wide (**T**, about 8° at native pixel size on a 27-inch 1080p display at 60 cm, about 9.6° if a 1600 px view is scaled to fill 1920 px) | Solely edge-anchored; off-screen; follows no object | [offer-interaction](../operations/offer-interaction/SKILL.md) |
| **CX-2 sentence** | `control · verb object · cost`, ≤ 8 words (**G**, a designer heuristic), one or two lines, width ≤ 40% of the viewport (**T**), glyphs ≥ 18 px at 1080p on PC (**G**, XAG 101; measure rendered glyph height, not font-size) | Prompt becomes a detail sheet; price hidden; other device's key | same |
| **CX-3 one resolver** | Prompted target key = executed target key, 100% of sampled overlaps | Nearest is shown but another is used, or an aimed target loses to a nearer one when a wrong pick costs | same |
| **CX-4 refusal** | A refused press answers in the same step with *what is missing and by how much*; state unchanged | Silence; greyed plate only; deny sound with no reason | same |
| **CX-5 commit point** | Cost is taken once, at completion. Cancel costs 0 and is visible. Leave range ≥ enter range + 0.3 m (**T**) | Pays on press; flickers at the boundary | same |
| **CX-6 semantic step** | A lesson step completes on the *effect* (sprinted, guarded, hit), and every supported device has a route to complete **and** skip it | Counts a key code; counts a cast that missed; a pad cannot finish | [onboard-by-doing](../operations/onboard-by-doing/SKILL.md) |
| **CX-7 help ladder** | Control named from the first second of a step; repeat at 20 s, highlight at 45 s idle (**P**) | Control text hidden until the player is already stuck | same |
| **CX-8 three answers** | At any time in a followed task: *verb*, *where*, *how many left*, from one owner, ≤ 2 lines | Lore precedes the order by more than 5 s (**T**; see the Chapter 1 exception below); count only in a map | [read-objective](../operations/read-objective/SKILL.md) |
| **CX-9 stake pair** | Before a run-level commit: *leave now gives X; failing gives Y; this is kept either way*. X, Y come from the settlement function | Excitement copy only; X ≥ Y by so little that the risk is false; no way out after accepting | [leave-with-stakes](../operations/leave-with-stakes/SKILL.md) |
| **CX-10 delta on the verb** | Every build gain shows `current → next`, its cap, and marks the control it changes | After-value only; no-op sold as a gain; silent cap | [buy-and-specialise](../operations/buy-and-specialise/SKILL.md) |
| **CX-11 tell, answer, window** | Entry names the cue, the response and the opening. Available before the second meeting | Lore only; unlocks only on victory | [teach-counterplay](../operations/teach-counterplay/SKILL.md) |
| **CX-12 live terms** | Each contract row: verb, have/need, where, pay, **on death**, deadline. Unsatisfiable rows = 0 | One word covers two death rules; pay arrives unlabelled | [run-contract-line](../operations/run-contract-line/SKILL.md) |
| **CX-13 fair comparison** | A and B use equal windows, same targets, same starting cooldowns; missing data reads "not measured" | Walking time in one window; invented baseline | [rehearse-and-compare](../operations/rehearse-and-compare/SKILL.md) |
| **CX-14 failure card** | Visible without opening anything: cause, one counter, kept/lost, next action. Next action ≤ 2 inputs away | Cause known to the sim but absent; losses inside a closed section | [explain-failure](../operations/explain-failure/SKILL.md) |
| **CX-15 assist truth** | Name, state, distance, direction. "Now" appears only when the action would succeed, same predicate | Rounded distance; mirrored arrow; live region spam | same |
| **CX-16 aim box** | Settled chrome ∩ middle-third box = 0 px² (**P**). Allowed inside: reticle, hit mark, world markers, **one** live operation prompt | A second card; prompt with paragraph; modal opened without a player action | [clear-the-reticle](../operations/clear-the-reticle/SKILL.md) |
| **CX-17 consent to peak** | The action that starts a run-level fight names what starts; cancel window exists; the quiet interval afterwards is reported (changing spawn timing is a separate package) | Teleport into a boss from an unlabelled prop | [call-the-peak](../operations/call-the-peak/SKILL.md) |
| **CX-18 honest clock** | Protection, receipts and teaching holds run on game time or say otherwise | Pausing burns protection or a receipt | [audit-promises](../operations/audit-promises/SKILL.md) |
| **CX-19 consumer** | Every player-facing claim in the changed surface has a live consumer and one witness test | Any orphan | same |

**CX-8 — Chapter 1 exception (opening survey):** an authored brief may precede the spoken order when the field card shows verb and count, and the route mark shows the place, from the first frame. This exception covers timing only. The card and route are separate owners: Chapter 1 does **not** pass the one-owner check. On small touch layouts the route may be a symbol or minimap mark; player readability is pending.

**Importance scaling.** Routine: CX-2, 4, 5. Build: add CX-10. Run: add CX-9, 14, 17. Chapter: add CX-8 and the [quest owner's](../../narrative-causality/rules/checks.md) re-entry rules.

**The four project hard checks still apply.** Empty growth node → CX-10 compares the delivered effect. Exploration without tradeoff → CX-9 and CX-17 need a real alternative. Juice that never rests → receipts and highlights name their release event. Feedback ignoring importance → a routine receipt never takes a run-level channel.

# Review the trace without upgrading the evidence

## D1 — The player skips every Relay line

**Procedure:** take two otherwise identical saves from before the carrier choice. In each, do not read the radio; use the objective, world and map. Record whether both offered alternatives communicate their future lane *before* selection. At T5 compare reachable crate targets and wrong-lane rejections. Report “2/2 histories changed the physical goal” only if both were exercised. Reading two entries in an authoring table is 0 executed routes.

**Persona probe:** June (skips text) should recover one clear next action from the quest card. Record missing information on a surface by name. Even if code exposes the right objective at 9/9 tasks, “June understood 9/9” is a hypothesis until a human does it. Add an accessibility or comprehension finding if the only usable forecast is a transient line that may already have expired.

## D2 — The explorer leaves the line

**Procedure:** at a safe street task, step off-route or voluntarily leave and take an eligible free deployment. Compare the active story target and branch receipt on return. Sample HUD, radio, map, next interactable and current target: unrelated guidance should be 0 across relevant surfaces; the story route should still be recoverable. Walking may offer positional freedom without a meaningful choice. In the authored carrier fork, choosing one lane forgoes the other when the later deadline starts. Test this at the real location; if two labels point to one active object, report a blocking empty choice.

**Persona probe:** Inez (explorer) values route freedom; Kai (impatient) values the shortest understandable route. Count return actions, routes offered, wrong-lane successes and forced lift visits separately. Do not infer either person's preferred lane from travel length alone.

## D3 — The completionist tries to farm the quest

**Procedure:** compare starting and ending profile values on a clean chapter trace with no voluntary pickup, wrong call or other activity. Distinguish required enemy death, objective settlement and debrief; leakage at any one of the three can award power. Trigger a duplicate completion and compare again. The practice-range transfer is the same boundary test: range-only chest bonuses can be meaningful during practice without writing those bonuses to the hub. Check chapter access/knowledge instead of inventing an empty gear node to fill the payout slot.

**Persona probe:** Marin (completionist) wants every resident and bearing counted once. Measure distinct accepted targets and duplicate commits, not the number of button presses. A free-mode character who already had better gear and a chapter character who just gained gear are different hypotheses; use a before/after diff on the same profile.

**Reporting discipline:** for all probes record mode, triggering input, compared outcomes, and what was *not* exercised. The three-layer [production review](../../../../../pipeline/diagnose-through-review.md) puts computable metrics first, then hypotheses for named personas, then an independent attempt to falsify the result.

## Independent review of the Chapter 1 application

**Hard cases first.** Run `node skills/game-design/domains/narrative-causality/operations/review-trace/cases/replay.mjs` at the repository root. The [fixture](replay.mjs) exercises three segments of three distinct verbs, both carrier branches, profile save/load and interactions at both correct and incorrect crate sites. It reports the actual deadlines for its controlled starting positions. It measures the two roof windows in C2; it relocates across long street legs and does not measure natural travel or combat duration. `test/chapter-flow.test.js` separately crosses all nine tasks, checks mode/route guidance at ten checkpoints including the close, and settles twice: zero class change, service XP, new tier, samples, cash or boss credit from the story. `test/chapter-siege.test.js` exercises the Arcade stairs with movement inputs and checks that three bearings alone cannot open the shell.

| Persona (simulated hypothesis; no E3 sessions) | What the evidence supports | What a human should try |
| --- | --- | --- |
| June, skips radio | 2/2 resumed carrier runs show one story route and reject the wrong claim site; 9/9 tasks have a quest card. | Ignore all speech and pick the lane that powers the lift *before* planting it. Record correct predictions out of two. |
| Inez, leaves the spine | 2/2 carrier choices survive a save before the next task. An interrupted profile can select free exploration and return to its story task without a second fine. | Wander from the route and time reacquisition; the tests do not establish whether detours are enjoyable. |
| Kai, impatient | 1/2 lanes offers a direct car; the other route's 20/20 floors are traversable. Four demands in 20 s at the roof drop to zero in the next 20 s if Kai stays. | Try both while moving at natural speed; record delay and whether the different demand was foreseeable. |
| Marin, completionist | Scripted checks count five identities, ten distinct valid dispatches and three distinct bearings; duplicate completion does not grant power. | Recall what changed after each of the three segments; an accurate objective count does not demonstrate narrative comprehension. |

**Independent counterexamples.** E1: the first implementation produced state for posts and beacons without a world renderer; `src/render/scene.js::drawChapter` now consumes the live props. E2: queued actionable orders were initially issued as lasting lessons. The repaired `makeChapter` binds a task-valid predicate to orders; the flow test keeps an old order and checks that the radio withdraws it at T2. The lesson for D1: compare the **lifetimes of the card, radio and world**; a fresh card alone would miss both problems.

**WAIVED — human observation:** no player participated in these persona probes. First-attempt prediction, enjoyment, difficulty, natural-time density across the full spine, and the unassisted route-finding rate remain unmeasured. The deterministic evidence cannot close those gates.

**D2 field correction, E2 (desktop WebGPU):** A passing `mapQuestHTML` check missed the enclosing map shell: it still advertised contracts, shrines and events. Open the actual map, expand the legend and inspect every visible heading and filter. The retest showed only the current objective, personal navigation and geography. `X-QUEST-STORY-1-map.png` and `X-QUEST-STORY-1-map-reviewed.png` in the package handoff preserve the before and after. This executed check says nothing about readability on a physical phone.

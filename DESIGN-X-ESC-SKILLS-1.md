# DarkSignal content experience: design guidance

Package X-ESC-SKILLS-1 (MB-197, t486u). Written 2026-12-02, America/Los_Angeles, for the official Astra session that will overhaul the content experience. **This is guidance only. Nothing here is implemented.** Start revision: `756d4bc1abaf0d6420b77e0ad8486657ed050eda`.

Links are relative to the worktree or repository root. In the handoff folder, read them inside the DarkSignal checkout that contains this catalog.

**How to use it.** Read sections 1, 4 and 5 first. For each capability you implement, open its operation leaf, one reference case and one DarkSignal case. Then rerun the "Before" observation on your own tip, because two sibling packages change the same surfaces.

Evidence tags: **E2** executed and measured, **E1** traced in source, **E0** proposal. No finding is E3, because no person played. Rights and the list of live and dormant reference surfaces: [ESC-REFERENCE](skills/game-design/provenance/ESC-REFERENCE.md).

## 1. Goals and non-goals

**Goal.** A player can always *notice* what is possible, *choose* with the price in view, and *recover* with a reason. The current game often holds the right fact and does not deliver it. Examples at the start revision:

- The world marks the ward post well, but the only operation text sits about 776 px from it (E2, positions read from a screenshot).
- The simulation can name an attack, but a forced death reached a debrief with no cause and a closed loss section (E2 for the card, E1 for the missing `cause` field).
- A prologue control hint exists in the page and was not displayed at first look or 22 s later (E2).

**Non-goals.**

- No new story, chapter structure or gate. Chapter 1 keeps its nine Spindle Ward tasks.
- No combat, price, drop, cooldown or timer retune. M1-FLASH stays closed.
- No copy of the reference: not its run skeleton, cast, words, screens, art or code.
- No new permanent HUD panel and no centre card stack.
- No edit to `src/i18n/zh-CN.js`. New English keys are listed for X-I18N.

## 2. Transferable methods

Each method is stated without the reference's fiction. The cases show where it works and where it fails.

| # | Method | Player gains | Reference case | DarkSignal case |
|---|---|---|---|---|
| M1 | Complete a lesson step on the effect; show live counters; give every device a finish and a skip | Notice, recover | [1 to 3](skills/game-design/domains/content-experience/operations/onboard-by-doing/cases/reference.md) | [A to E](skills/game-design/domains/content-experience/operations/onboard-by-doing/cases/darksignal.md) |
| M2 | World mark first, one short sentence second; price in the sentence; pay at completion | Notice, choose | [1 to 3](skills/game-design/domains/content-experience/operations/offer-interaction/cases/reference.md) | [A, B, D](skills/game-design/domains/content-experience/operations/offer-interaction/cases/darksignal.md) |
| M3 | One resolver for prompt, highlight and press | Choose | [5](skills/game-design/domains/content-experience/operations/offer-interaction/cases/reference.md) | [C](skills/game-design/domains/content-experience/operations/offer-interaction/cases/darksignal.md) |
| M4 | Verb, place and count from one owner; order before lore | Notice | [1 to 4](skills/game-design/domains/content-experience/operations/read-objective/cases/reference.md) | [A, C, D](skills/game-design/domains/content-experience/operations/read-objective/cases/darksignal.md) |
| M5 | Stake pair from the settlement function; always a way out | Choose | [1 to 4](skills/game-design/domains/content-experience/operations/leave-with-stakes/cases/reference.md) | [A, B](skills/game-design/domains/content-experience/operations/leave-with-stakes/cases/darksignal.md) |
| M6 | Current → next on a named control, and a lasting mark on the affected slot | Choose, remember | [1, 2, 6](skills/game-design/domains/content-experience/operations/buy-and-specialise/cases/reference.md) | [A to C](skills/game-design/domains/content-experience/operations/buy-and-specialise/cases/darksignal.md) |
| M7 | Tell, answer, window; unlocked by meeting; offered at the next decision | Recover | [1 to 3](skills/game-design/domains/content-experience/operations/teach-counterplay/cases/reference.md) | [A, B, E](skills/game-design/domains/content-experience/operations/teach-counterplay/cases/darksignal.md) |
| M8 | Contract row with pay, death rule and deadline; every row reachable | Choose | [2 to 4](skills/game-design/domains/content-experience/operations/run-contract-line/cases/reference.md) | [A to D](skills/game-design/domains/content-experience/operations/run-contract-line/cases/darksignal.md) |
| M9 | Practice answers one question with equal windows and "not measured" | Choose | [1, 2](skills/game-design/domains/content-experience/operations/rehearse-and-compare/cases/reference.md) | [A to C](skills/game-design/domains/content-experience/operations/rehearse-and-compare/cases/darksignal.md) |
| M10 | Cause, counter, lost and kept, next action, all visible first | Recover | [1](skills/game-design/domains/content-experience/operations/explain-failure/cases/reference.md) | [A, B, D](skills/game-design/domains/content-experience/operations/explain-failure/cases/darksignal.md) |
| M11 | Assist line outside the aim box; "now" uses the action's own predicate | Notice, choose | [2, 3](skills/game-design/domains/content-experience/operations/explain-failure/cases/reference.md) | [E](skills/game-design/domains/content-experience/operations/explain-failure/cases/darksignal.md) |
| M12 | Give each message a band; one near-aim sentence at a time | Notice | [1 to 4](skills/game-design/domains/content-experience/operations/clear-the-reticle/cases/reference.md) | [A, B, E](skills/game-design/domains/content-experience/operations/clear-the-reticle/cases/darksignal.md) |
| M13 | Player starts the peak; consequence named; arrival and release are real states | Choose | [1 to 4](skills/game-design/domains/content-experience/operations/call-the-peak/cases/reference.md) | [A to C](skills/game-design/domains/content-experience/operations/call-the-peak/cases/darksignal.md) |
| M14 | A skill check shows its tolerance and stake and has another route | Choose | [1 to 4](skills/game-design/domains/content-experience/operations/stage-a-skill-check/cases/reference.md) | [A, B](skills/game-design/domains/content-experience/operations/stage-a-skill-check/cases/darksignal.md) |
| M15 | Every sentence has a live rule, and every rule a sentence | All | [1 to 5](skills/game-design/domains/content-experience/operations/audit-promises/cases/reference.md) | [A to E](skills/game-design/domains/content-experience/operations/audit-promises/cases/darksignal.md) |

**Already better in DarkSignal. Keep it:** press-once reversible waits, the 3 s confirm, labels that name a boss or a pressure cost, the carrier trade told at the choice, First aid from world state, counter-attacking range targets, sight-based bestiary unlocks, equip comparison rows, the world route marks, and voluntary return to the stronghold.

## 3. What should change, by player capability

Each item says what the player can do after the change. File names are entry points at the start revision, not instructions to keep that structure.

### P1. "I can see what I can use, and E does that thing"
- The operation prompt sits with the object or beside the reticle (X-UI-PROMPT-1 owns geometry). Accept it at 270 px or less from object, operator or reticle, in both cameras. This distance is a trial value.
- Aim decides between overlapping offers inside reach. This matters most in Chapter 1 beat 4, where a nearer body can be chosen and fined.
- A refused press answers with the reason and the shortfall.
- Entry points: `src/sim/interact.js`, `src/sim/chapter-streets.js`, `src/ui/hud.js`. Leaf: [offer-interaction](skills/game-design/domains/content-experience/operations/offer-interaction/SKILL.md).

### P2. "I learn a control when I need it"
- The step's control is visible at the start of the step, folds after first progress, and returns on the 20 s and 45 s ladder.
- Chapter 1 names Scan at the first eligible target for players who have not used it.
- Labels come from the active device. Leaf: [onboard-by-doing](skills/game-design/domains/content-experience/operations/onboard-by-doing/SKILL.md).

### P3. "I know what I am doing, and that I may stop"
- One spoken order within 5 s of control (trial); the same lore lines follow, unchanged.
- The mainline card says whether the task is offered, followed or set aside.
- Free exploration gets one edge line for exit readiness and field-order progress. Leaf: [read-objective](skills/game-design/domains/content-experience/operations/read-objective/SKILL.md).

- **An existing gate to resolve with X-QUEST-FLOW-1:** a new profile cannot choose free exploration until the first Chapter 1 task is done (`src/sim/chapter-track.js`, `src/ui/elevator.js`). Under t484u that gate must go; the nine tasks stay as offered guidance.

### P4. "I know what I risk and what I keep"
- The Lift SUMMARY states what is lost, what returns and what is paid anyway.
- Pause shows leave and fall values from the settlement code. Curfew gives factual notice. Leaves: [leave-with-stakes](skills/game-design/domains/content-experience/operations/leave-with-stakes/SKILL.md), [call-the-peak](skills/game-design/domains/content-experience/operations/call-the-peak/SKILL.md).

### P5. "I know why I died and what to do next"
- Keep a small cause record on every health-loss path (hits, venom drain, falls) and give abandon and curfew their own cause. Carry it into `raid.result`. Show it on the drone-lift sheet too, because that opens before the debrief.
- The debrief shows cause, one counter, lost and kept, and one affordable next action without opening anything. Return to hub keeps first focus.
- Entry points: `src/sim/raid.js` (`damagePlayer`, `drain`, the fall path, `hitSource`, `finish`), `src/sim/bestiary.js`, `src/ui/hub.js` (`showDebrief`). Leaf: [explain-failure](skills/game-design/domains/content-experience/operations/explain-failure/SKILL.md).

### P6. "I feel what I gained"
- Draft, Enhance and Repair show current → next from the live consumer.
- A gain leaves a small static mark on the skill slot it changed. Leaf: [buy-and-specialise](skills/game-design/domains/content-experience/operations/buy-and-specialise/SKILL.md).

### P7. "I can look up the answer, and the book knows what I met"
- Chapter encounters file bestiary entries, if the chapter owner confirms that the omission was not intended.
- The toast names the monster; Pause shows the last one met. Items state one purpose. Leaf: [teach-counterplay](skills/game-design/domains/content-experience/operations/teach-counterplay/SKILL.md).

### P8. "I can read a contract's terms"
- Two nouns for two death rules: **Contract** (paid even if you fall) and **Field order** (paid on extraction).
- Star terms print both pressure costs. Leaf: [run-contract-line](skills/game-design/domains/content-experience/operations/run-contract-line/SKILL.md).

### P9. "I can test my own build"
- The range offers *Mine* (a frozen copy) and *Standard*, an equal-window measure, and a visible control line. It still writes nothing. Leaf: [rehearse-and-compare](skills/game-design/domains/content-experience/operations/rehearse-and-compare/SKILL.md).

### P10. "I know who needs help"
- One edge line for a downed teammate or an escort in danger, with name, state, distance and direction. It says "in reach" only when E would act. Leaf: [explain-failure](skills/game-design/domains/content-experience/operations/explain-failure/SKILL.md).

### P11. "The game does not tell me false things"
- Fix "E (hold)" in the guide. Give every field in the hidden `sheet` slot an owner sheet or remove it. Leaf: [audit-promises](skills/game-design/domains/content-experience/operations/audit-promises/SKILL.md).

## 4. Conflicts with standing rules, and how to keep them

| Reference form | Rule it breaks | Decision | Legal form that keeps notice, choose, recover |
|---|---|---|---|
| Staged run ladder in place of a campaign | Chapter 1 stays | **Reject** | Attach methods to the existing nine beats, sites and facts |
| Lesson that fixes a class and walks six steps | No forced prerequisite flow (t484u) | **Reject as a gate** | Optional steps, lessons at the point of use, skip on every device. Deploy, combat, the Lift and exploration are never locked by a lesson |
| Contract or quest that must finish before the next door | t484u | **Reject** | Offered rows; causal order applies only inside a beat the player chose; leaving keeps facts |
| Key hints only in a help panel or legend | Noticeable E/use prompts (t485u) | **Reject** | One prompt at the object or beside the reticle |
| Paragraph inside the near prompt (1866 px wide, E2) | No webpage-like HUD | **Reject** | Verb, object and cost near aim; detail in a sheet the player opens |
| Help panel open at run start; toasts that grow into the aim box | No webpage-like HUD | **Reject** | Pause → Guide for lists; receipts in the existing edge lane |
| Tutorial banner growing from 102 to 187 px at top centre | Settled chrome stays at the edge | **Reject** | Existing lesson card in its slot, one added control line |
| Lesson that counts only actions after its card appears | Medkit-lock fix stays | **Reject** | Complete from world state; keep `test/prologue-script.test.js` green |
| Boss health and damage scaled as part of "clarity" | No silent combat retune | **Reject** | Display what is true now. Any number change is a separate package |
| Longer holds for bigger consequences | Press-once waits (t298u) | **Reject** | Instant, press-once wait, or confirm |
| Centre lock dial | Aim box clear; press-once waits (t298u) | **Reject** | Judgement beats that already exist |
| Paper, seal and comic presentation | Technical flat UI | **Reject** | Flat plates, segmented bars, mono readouts |
| Continue offer with a nearly free gamble | None, but false choice | **Reject** | Only add a continue offer when the stake pair differs and an exit remains |

**Two rules that look opposed.** "Keep the centre clear" governs settled chrome. "Make the operation prompt noticeable" governs one live sentence. Both hold when the prompt is a separate class with a size limit and an exit event. The [layout contract](skills/game-design/domains/ui-layout/rules/contract.md) currently counts a stationary proximity prompt as settled chrome. John's t485u rule overrides that for one live prompt, so the clause needs an amendment. See [bands](skills/game-design/domains/content-experience/operations/clear-the-reticle/SKILL.md).

## 5. Recommendations for Astra

### Order
1. **Rebase knowledge, not code.** Read the final reports of X-QUEST-FLOW-1 and X-UI-PROMPT-1. Rerun each "Before" in the cases you will touch. Drop items they solved.
2. **P11 claim table** for the surfaces you will touch. Cheap, and it prevents rewriting false text.
3. **P5 cause record and debrief.** Highest value, mostly independent of the two siblings.
4. **P1 resolver and refusal**, then beat 4 aim selection. Coordinate with UI-PROMPT before editing `interact.js`.
5. **P2 and P3** teaching and order.
6. **P4 and P8** stakes and nouns.
7. **P6 and P7** growth marks and bestiary.
8. **P9 and P10** range and assist.

Ship these as separate small packages. A single overhaul commit could not be attributed when something regresses.

### Tests to write first
- **Resolver:** for every overlapping pair in beat 4 and at containers, shown key equals executed key; aiming selects either body.
- **Refusal:** state hash equal before and after; one event per fresh press.
- **Cause coverage:** one lethal hit per `monsterKinds` entry, plus venom drain, fall, car, drone, curfew and abandon, gives a non-empty, correct cause.
- **Settlement agreement:** displayed leave and fall values equal `finish()` results for extracted, dead and curfew, across drone states.
- **No gates:** a fresh profile with zero lessons and zero contracts can deploy, fight, choose free exploration, extract and return. This fails at the start revision.
- **Interrupt and return:** set aside at each of the nine beats, play free, return; facts unchanged.
- **Early medkit:** keep the existing prologue tests; add one more lesson with the action done before its card.
- **Range isolation:** profile object unchanged after a *Mine* session, including wear.
- **Layout:** settled intrusion in the middle third is 0 px² and near sentences are at most 1, at 1280×720, 1600×757 and the touch sample, at 75%, 100% and 150% HUD scale.
- **Combined HUD load:** measure all additions together (exit line, assist lines, range line, slot ticks, class-lesson mark, mainline state label, Scan prompt, curfew notice) against the 20% target and 25% failure line. The layout receipts show a settled maximum of 21.18% in X-UI-LAYOUT-1 and 19.68% in the later Spindle field study, with 24.48% in stress. There is little room, so each addition must name what yields. The assist line replaces the exit line; slot ticks stay inside existing slots; the curfew notice uses the urgent lane.
- **Visibility, not HTML:** read computed style. The hidden prologue hint passed a string test.

### What not to touch
`src/i18n/zh-CN.js`; combat numbers and M1-FLASH; the nine-beat texts and facts, except agreed delivery timing. Reuse the existing order string and do not name later reveals early; the wait and confirm semantics; the early-medkit logic; the once-only settlement; the range's zero-write rule; other packages' worktrees; the reference file.

### Open questions

| Question | Recommendation |
|---|---|
| Was leaving `chapter` out of `watchEncounters` intended? | Ask its owner. Default: file encounters, because knowledge is not numeric reward |
| Are ward containers meant to stay empty after a death that lost their cargo? | Ask John. Until answered, state the rule before the first loss; do not change loot |
| Should the hub checklist still reset Cash and samples? | Wait for X-QUEST-FLOW-1, then decide. If it stays, announce it before the first sale |
| May lore lines in Chapter 1 play after the first order? | Recommended. Same words, later start |
| Is a safe brood-sac rehearsal wanted? | Not in this overhaul. It adds a rule |
| Should an 18 px prompt guideline apply to the whole HUD? | Apply it to the near prompt first; measure rendered glyphs before widening |
| Which near-prompt distance is right? | 270 px is a trial. Use a person on a real display to decide |

## 6. Review of this guidance and the tree

Full record, commands and findings: [REVIEW](skills/game-design/practice/x-esc-skills-1/REVIEW.md).

**Overall: PENDING.** The document checks pass. The game effect is unproven because nothing is built and nobody has played it.

- **Hard checks on the documents:** PASS. 13 leaves, 128 case entries (65 reference, 63 DarkSignal; 13 of the latter have no observed state), no broken relative link, no 40-character run shared with the reference, no `src/`, test or `zh-CN.js` change.
- **Four project hard checks:** empty growth node and juice at rest are **WAIVED for runtime**, because this package is design-only. Exploration: the current game **FAILS** t484u on a new profile, and X-QUEST-FLOW-1 owns the fix. Importance: PASS as guidance only.
- **Named projections:** five proxies, all **hypothesis**. Examples: Nia's nearest prompt distance is 464 px beyond the trial band; Sana sees 1 of 4 failure facts. Tomas (gamepad) is **PENDING**.
- **Independent review:** 12 important and 10 minor findings, none blocking. The first verdict on "no retune" was FAIL as worded. All findings are repaired; the last small corrections had no third independent pass.
- **Final verdict on the guidance:** PASS for all eight binding rules, with runtime prompts, measured HUD load and medkit tests **PENDING**.
- **Human and device acceptance: PENDING.** It is not waived.

# DarkSignal content experience: design guidance

Package X-ESC-SKILLS-1 (MB-197, t486u), deepened by X-ESC-SKILLS-2 (t490u follow-up). Written 2026-12-02 and 2026-12-03, America/Los_Angeles, for the official Astra session that will overhaul the content experience. **This is guidance only. Nothing here is implemented.** Start revision of the first pass: `756d4bc1abaf0d6420b77e0ad8486657ed050eda`. The second pass starts from catalog commit `7bf187aae361729de03395a840688be614bde3b4`.

**What the second pass changed.** P1 to P11 and M1 to M15 keep their numbers. Items that sibling packages finished are marked **SOLVED** with their SHA. Section 4 is new: skill-presentation intensity (P12 to P14), enemy and NPC routine feel (P15 to P18), and a tighter theory-versus-case comparison. John's four open questions are now strictly open: no default is adopted anywhere. This file is the one complete plan; there is no separate addendum.

Links are relative to the worktree or repository root. In the handoff folder, read them inside the DarkSignal checkout that contains this catalog.

**How to use it.** Read sections 1, 5 and 6 first. For each capability you implement, open its operation leaf, one reference case and one DarkSignal case. Then rerun the "Before" observation on your own tip, because sibling packages changed the same surfaces and none of them is merged into this worktree.

Evidence tags: **E2** executed and measured, **E1** traced in source, **E0** proposal. No finding is E3, because no person played. Rights and the list of live and dormant reference surfaces: [ESC-REFERENCE](skills/game-design/provenance/ESC-REFERENCE.md).

## 1. Goals and non-goals

**Goal.** A player can always *notice* what is possible, *choose* with the price in view, and *recover* with a reason. The current game often holds the right fact and does not deliver it. Examples at the start revision:

- **History, SOLVED by X-UI-PROMPT-1 (`1c2bdfc8`).** The world marked the ward post well, but the only operation text sat about 776 px from it (E2, positions read from a screenshot). On that branch the plate sits 20 CSS px from the projected operator or reticle.
- The simulation can name an attack, but a forced death reached a debrief with no cause and a closed loss section (E2 for the card, E1 for the missing `cause` field).
- A prologue control hint exists in the page and was not displayed at first look or 22 s later (E2).
- The fight does not rank itself. A Matron slam has a larger lens peak than her phase change, and a Husk claw can own the lens for 16 frames of it (E2, Node).
- A refused skill press emits nothing in all six classes (E2, Node).
- Twelve of sixteen monster kinds play one warning call with one caption (E2, Node).

**Non-goals.**

- No new story, chapter structure or gate. Chapter 1 keeps its nine Spindle Ward tasks.
- No combat, price, drop, cooldown, timer or AI retune. **X-M1-FLASH-1 (`76f07f55`) is closed**: no M1 change is proposed. Anything that needs such a change is in [section 6, separate packages for John](#separate-future-packages-for-john).
- No behaviour tree. DarkSignal has state switches, and the plan shows their decisions better.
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
| M4 | Verb, place and count from one owner; order before lore (Chapter 1 waits for question 3) | Notice | [1 to 4](skills/game-design/domains/content-experience/operations/read-objective/cases/reference.md) | [A, C, D](skills/game-design/domains/content-experience/operations/read-objective/cases/darksignal.md) |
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
| M16 | Rank every event that can share a fight; reserve strength and tail for what matters | Notice | [R4, R5, R8, R9](skills/game-design/domains/vfx-rhythm/operations/rank-and-release/cases/reference.md) | [D1, D2, D5, D10](skills/game-design/domains/vfx-rhythm/operations/rank-and-release/cases/darksignal.md) |
| M17 | Spend strong channels on the confirmed result; answer a press that cannot act at the slot | Choose, recover | [R1, R7, R11](skills/game-design/domains/vfx-rhythm/operations/rank-and-release/cases/reference.md) | [D7, D8, D13](skills/game-design/domains/vfx-rhythm/operations/rank-and-release/cases/darksignal.md) |
| M18 | One budget for every reason the picture stops; first and last accents on a long skill | Notice | [R2, R3](skills/game-design/domains/vfx-rhythm/operations/rank-and-release/cases/reference.md) | [D3, D4, D6](skills/game-design/domains/vfx-rhythm/operations/rank-and-release/cases/darksignal.md) |
| M19 | Five beats: notice, tell, lock, commit, recover. The call names the *answer* | Choose, recover | [T1 to T6](skills/game-design/domains/behavior-routine/operations/telegraph-intent/cases/reference.md) | [F1 to F5](skills/game-design/domains/behavior-routine/operations/telegraph-intent/cases/darksignal.md) |
| M20 | Cue each transition once; the cue never lies about what the body knows | Notice | [N1 to N3](skills/game-design/domains/behavior-routine/operations/stage-contact/cases/reference.md) | [S1 to S4](skills/game-design/domains/behavior-routine/operations/stage-contact/cases/darksignal.md) |
| M21 | Show whose turn it is; count the crowd before arguing about it | Choose | [A1 to A4](skills/game-design/domains/behavior-routine/operations/share-the-attack/cases/reference.md) | [G1 to G4](skills/game-design/domains/behavior-routine/operations/share-the-attack/cases/darksignal.md) |
| M22 | A follower has five states and warns before its limit | Recover | [L1, L3](skills/game-design/domains/behavior-routine/operations/follow-and-support/cases/reference.md) | [P1 to P5](skills/game-design/domains/behavior-routine/operations/follow-and-support/cases/darksignal.md) |

**Status after the sibling packages.** M2 geometry is **SOLVED** (`1c2bdfc8`); the price and shortfall wording of M2 is open. M3 is open: at `1c2bdfc8` the resolver still takes the nearest offer. M12 is **SOLVED** for the operation prompt only. M4 keeps its open part (order, offered state, exit line).

**Already better in DarkSignal. Keep it:** the clean-dodge receipt, the locked charge lane that equals its hit box, the warning-length setting, the off-screen arrow ring, arrival grace, melee tokens for Husks, Mites, Motes and Shrikes, the impostor's blank shots, press-once reversible waits, the 3 s confirm, labels that name a boss or a pressure cost, the carrier trade told at the choice, First aid from world state, counter-attacking range targets, sight-based bestiary unlocks, equip comparison rows, the world route marks, and voluntary return to the stronghold.

## 3. What should change, by player capability

Each item says what the player can do after the change. File names are entry points at the start revision, not instructions to keep that structure.

### P1. "I can see what I can use, and E does that thing"
- **SOLVED by X-UI-PROMPT-1 (`1c2bdfc8`): geometry.** The plate sits 20 CSS px from the projected operator or reticle, with device badges, at least 14 px label and 16 px key, a 44×44 px touch target and at most one operation in the centre. Accept it after integration at 270 px or less in both cameras (trial value). Refusals and waits show a status without a key.
- **Open.** Aim decides between overlapping offers inside reach. This matters most in Chapter 1 beat 4, where a nearer body can be chosen and fined.
- **Open.** A refused press answers with the reason and the shortfall.
- Entry points: `src/sim/interact.js`, `src/sim/chapter-streets.js`, `src/ui/hud.js`. Leaf: [offer-interaction](skills/game-design/domains/content-experience/operations/offer-interaction/SKILL.md).

### P2. "I learn a control when I need it"
- The step's control is visible at the start of the step, folds after first progress, and returns on the 20 s and 45 s ladder.
- **Partly SOLVED by X-UI-PROMPT-1 (`1c2bdfc8`):** the Chapter 1 section 8 and device targets have a local Scan prompt. **Open:** the first-use memory, and any eligible target that the branch does not cover.
- Labels come from the active device: **SOLVED** for the operation prompt at `1c2bdfc8`. **Open** for lesson cards and the guide. Leaf: [onboard-by-doing](skills/game-design/domains/content-experience/operations/onboard-by-doing/SKILL.md).

### P3. "I know what I am doing, and that I may stop"
- **Undecided, John's question 3.** A spoken order within 5 s of control (trial) with the same lore lines after it, unchanged. Do not change the timing until he answers.
- **Open.** The mainline card says whether the task is offered, followed or set aside.
- **Open.** Free exploration gets one edge line for exit readiness and field-order progress. Leaf: [read-objective](skills/game-design/domains/content-experience/operations/read-objective/SKILL.md).

- **SOLVED by X-QUEST-FLOW-1 (`ce7d60e4`).** A new profile may choose free exploration at once. The six/seven-task Lift gate is gone, every Lift tab deploys, the title offers Deploy, Command Hub, prologue and practice, and the workshop checklist is voluntary. The nine tasks stay as offered guidance. It also restores the kit and funds brought in when training is left early. Whether *finishing* should still reset Cash and samples is **John's question 4** and is undecided here. That branch's own report lists 7 missing Chinese keys.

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
- **Undecided, John's question 1.** Whether Chapter 1 encounters file bestiary entries. If he says yes, add `chapter` to `watchEncounters` when not a replay. If no, change nothing.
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

## 4. Deepened areas

Evidence for this section comes from the reference by static reading (**R-E1**, no run) and from DarkSignal code by the [probe](skills/game-design/practice/x-esc-skills-2/measure.mjs) (**D-E2**, Node, `756d4bc1` and `76f07f55`, open yard, stationary operator, no browser or audio). Receipts: [756d4bc1](skills/game-design/practice/x-esc-skills-2/receipt-756d4bc1.json), [76f07f55](skills/game-design/practice/x-esc-skills-2/receipt-76f07f55.json). Details and sources: [presentation and routine](skills/game-design/provenance/presentation-and-routine.md). Every "After" is **E0**.

### 4A. Skill-presentation intensity

> **Newer detail:** [DESIGN-X-ESC-VFX-1](DESIGN-X-ESC-VFX-1.md) measures press to contact at `c1af95cb` and slices P12, P13 and part of P14 into small packages. For the player's M1 use its V2: main still holds the picture. P1 to P18 are unchanged.

**The finding.** DarkSignal already has the parts that the reference lacks: authored wind, hold and dissipation windows, a capped native hit-stop and a closed M1. What it lacks is a *rank*. Every score has good timing on its own, and the fight has no order. Theory: [intensity ladder](skills/game-design/domains/vfx-rhythm/theory/intensity-ladder.md). Rules: [VL-1 to VL-14](skills/game-design/domains/vfx-rhythm/rules/ladder.md). Operation: [rank-and-release](skills/game-design/domains/vfx-rhythm/operations/rank-and-release/SKILL.md), bound to [cue-matrix](skills/game-design/domains/feedback-juice/operations/cue-matrix/SKILL.md) for priority and [frequent-feedback](skills/game-design/domains/ui-choreography/operations/frequent-feedback/cases/frequency-and-importance.md) for repetition.

**The rank table to author first** (data only, no gameplay read):

| Event family | Priority | Rank | Anticipation | Contact | Sustain | Recovery to rest | Must not stay on screen |
|---|---|---|---|---|---|---|---|
| Hostile light contact (the eight scores listed in [D10](skills/game-design/domains/vfx-rhythm/operations/rank-and-release/cases/darksignal.md)) | 3 to find | 1 | Existing warning | Body and sound, no hold, no lens above a higher rank | None | Lens 0 by 8 frames | Tint, shake residue |
| Player M1 | 1 | 1 | — | Closed at `76f07f55` | — | — | — |
| M2, movement skill, elite body, every marked heavy attack (per-score list in D10), clean dodge | 1 | 2 | Compressed live pickup | One lens accent on a confirmed hit | Local trail | Lens 0 by 12 frames | A toast |
| R, boss attack, boss stagger | 1 to 3 | 3 | Charge or preview that already exists | First accent | World effect only, lens 0 between accents | Lens 0 by 18 frames, one rank 2 end beat | Full-screen colour |
| Phase change, boss defeat, operator fall, chapter close | 1 | 4 | Short warning or approach | The largest accent **that this owner makes**; a player's R is not compared | Local body change | Lens 0 by 30 frames, then a valley | Centre card during control |

### P12. "The big moment feels biggest, and then it lets go"
- **Notice:** a phase change reads as larger than a slam. **Choose:** the player can trust that a quiet screen means an ordinary blow. **Recover:** the lens returns to exactly 0 and controls never stop.
- **Today (D-E2, `76f07f55`).** Matron swing peak 1.76 and slam 1.62 against transition 1.58 and frenzy 1.43. offsetBreak 1.19 / 87 load-ms against datumStake 1.18 / 62. The claw takes the lens from `matron.transition` for 16 frames. 32 Husk slashes evict Shearwake and its cue plays 0 times.
- **Change (E0).**
  1. Add `rank` to the score definitions (`src/vfx/library.js` and the sheets that it composes). Start with the table above.
  2. `focusWeight` in `src/vfx/transport.js` compares rank while the higher rank's load is above 0.05, then today's weight. `LiveScores.draw` in `src/ui/live-scores.js` uses the same comparison for wind-up previews, which can take the foreground today; a preview with zero lens load may not.
  3. Queue overflow evicts the lowest rank, oldest first, and plays a claimed cue that has not played.
  4. Cut `matron.swing`, `matron.slam`, `matron.cyst`, `matron.roar`, `regent.slam` and `regent.roar` to a peak of at most 1.2 and 60 load-ms. Lower `offsetBreak` to about 0.8 / 50 load-ms. Trim 0.75 frame from `plagueBurst`'s lens tail. Do not raise the top. `regent.gale` is a phase score (phase 3), not a slam.
  5. Lengthen only the rank 4 lens tails, to rest between 18 and 30 frames. World shapes, warnings and hit frames do not move.
- **Limit.** The rule orders each owner's own events. The player's Rs (plagueBurst 2.17 / 220 load-ms, barrage 2.03 / 119) stay above a boss phase (1.58 / 82). Whether a phase needs more world and sound against an R is an open choice for a person.
- **Tests:** VL-1 to VL-5, VL-13, VL-14 in section `ladder` and `lens`; six overlap pairs at offsets 0, 6, 12 and 24 in both orders, plus a Matron slam wind-up preview over a fading R; the existing `vfx-*` suites, updated only where a rank is added on purpose. Leaf: [rank-and-release](skills/game-design/domains/vfx-rhythm/operations/rank-and-release/SKILL.md), cases [D1, D2, D4, D5, D10](skills/game-design/domains/vfx-rhythm/operations/rank-and-release/cases/darksignal.md).

### P13. "A press always answers, and I know when I am ready"
- **Notice:** a refused press flashes its own slot with the reason. **Choose:** wait, switch or reposition. **Recover:** the R has one quiet ready edge.
- **Today (D-E2).** Pressing M2, dodge and R on cooldown emits 0 events in six classes. Four M2s with an empty resource emit 0 events. Ready is a static class (D-E1).
- **Change (E0).** Emit `skillDenied {slot, why}` in `useSkills` (`src/sim/raid.js`) on a *fresh* press only; the simulation result is the same. `src/ui/hud.js` gives the slot one 120 ms edge and one low tick. A cooldown of at least 3 s ending with its resource gives the slot one 160 ms fill, and R alone a soft tick. `src/ui/audio.js` gets the two voices.
- **Must not:** open a toast, use the reticle, play on a held key, or fire on a press buffered by `HitStop`.
- **Tests:** VL-9 and VL-10; world hash equal with and without the press; ten presses give ten receipts, one held key gives one. Cases [D7, D8](skills/game-design/domains/vfx-rhythm/operations/rank-and-release/cases/darksignal.md), [state-edges](skills/game-design/domains/feedback-juice/operations/cue-matrix/cases/state-edges.md).

### P14. "Long skills and endings have a shape, and I can turn them down"
- **Notice:** a boss defeat is the largest event that this boss makes. **Choose:** the draft opens and grants exactly when it does today. **Recover:** *Effect intensity* at 0% keeps every warning.
- **Change (E0).** First and last accents for Barrage and Shearwake, lens 0 between. Scores `boss.defeat`, `elite.defeat` and `operator.fall`. The defeat's lasting emphasis lives in the world body, banner and sound, because a covered view must settle in its first frame (VL-5 **P**, [settle-motion F3](skills/game-design/domains/feedback-juice/operations/cue-matrix/cases/settle-motion.md)). Painting 18 frames under the draft was considered and **dropped**. One *Effect intensity* setting scales the sampled lens channels only. The low-health tick is limited to the first 5 s.
- **Today (D-E1).** No defeat scores; `HOLD.eliteKill` is used for a boss; no flash-intensity setting. That a draft may hide the kill kick is an **inference** and needs a capture.
- **Tests:** VL-5, VL-8, VL-12; a table of every boss against every channel with no unexplained blank; at 0% the lens load of every score is 0 and no warning shape changes. Cases [D6, D9, D11, D12](skills/game-design/domains/vfx-rhythm/operations/rank-and-release/cases/darksignal.md).

**The hold ledger (shared by P12 and P14).** D-E2: score holds alone remove 100 ms of the world-presentation clock in the worst second for 3 Husks, 200 ms for 8 Mites and 267 ms for 8 Skitters or a Titan. Repeated pictures alone are 50, 100 and 133 ms. The native `HitStop` beside them is capped at 100 ms. Change (E0): one ledger in `src/ui/hitstop.js`, which `src/ui/live-scores.js` and `Transport.advance` consult. The strongest request is served first, excess is dropped. Hostile rank 1 requests nothing. [Timing rule 2](skills/game-design/domains/vfx-rhythm/rules/checks.md) currently asks for a two-frame hold on ordinary casts. Changing it for hostile contacts is a **decision for the VFX owner or John**, so do this step last and file both numbers. `HOLD` values do not change.

### 4B. Enemy and NPC routine feel

**The finding.** The decisions exist and are mostly fair: a locked heading for cone, lane and pounce kinds (not for the Bloat or the Lobber), real hit boxes, tokens for some kinds, an arrow ring. The gaps are in what the player can *see*: one call for twelve kinds, no lock cue, few opening marks, no transition when a hunter loses sight, and no status for a follower. DarkSignal has no behaviour tree, and this plan does not add one. Theory: [routine](skills/game-design/domains/behavior-routine/theory/model.md). Checks: [BR-1 to BR-12](skills/game-design/domains/behavior-routine/rules/checks.md). Router: [behavior-routine](skills/game-design/domains/behavior-routine/SKILL.md).

### P15. "I can tell what it will do, and when it is open"
- **Notice:** the call and caption name the answer (aside, out, run or kill; `cover` is reserved). **Choose:** step, leave, hide, or interrupt. **Recover:** an elite or heavy body in recovery shows a shrinking bracket.
- **Today (D-E2).** 12 of 16 kinds use `warn` captioned "Incoming attack". The Mite's disc describes a pounce along a locked line. A Brute stunned for 1.2 s loses its ground shape at 1.28 s and strikes at 2.50 s. An interrupted Husk and a hit Brute emit the same three events. Bloat and Lobber wind up with no floor shape.
- **Change (E0), display only.** `answer` field on the `warn`, `charge`, `fuse` and `wingbeat` events and one synth voice per class (`src/sim/raid.js` `sfx`, `src/sim/behave.js`, `src/sim/roster.js`, `src/sim/horde.js`, `src/sim/boss.js`, `src/sim/brood.js`, `src/sim/practice.js`, `src/ui/threat-sound.js`; full caller list in case F1). Lane shape for the Mite from its real `leap`. The renderer keeps drawing a stunned body's last shape until the wind-up ends. **`raid.areas` is not touched**, because `clerk.js` reads `tele` areas to place Clerk sites. One `interrupted` event and a mark. A bracket for recoveries of at least 0.8 s on elites and heavies. Boss moves get a call and one verb in the existing boss slot. The 5:00 enrage raises **damage**, so its notice states the live percentage. An uncalled sentry-order routine is noted for the P11 audit only (F9).
- **Tests:** BR-1 to BR-6 and BR-12; one minute of simulation with cues on and off has the same event stream, positions and `rAi` draws; warned area equals hit area at 100 seeds; muted and colour-free runs still give the answer. Cases [F1 to F7](skills/game-design/domains/behavior-routine/operations/telegraph-intent/cases/darksignal.md).
- **English keys only.** Verbs for the five captions go under X-I18N. `zh-CN.js` is not touched.

### P16. "I know whether it noticed me, lost me or left"
- **Notice:** one 0.3 s head turn and soft tick at first sight, limited to one per 0.6 s in the whole raid. **Choose:** hide or fight. **Recover:** the arrow of a hunter without sight becomes an outline, and a lost tracked body says "Contact lost".
- **Today (D-E2).** Bloat, Mote and Rime Pump wind up 0.00 s after simulation sight in 20 of 20 seeds. The Lobber starts before sight in 20 of 20. A Husk cut off by a wall walks to the true position for 9.97 s with no event. A Husk 75 m away is removed in 2.52 s with zero events.
- **Change (E0).** Display only, and never a "?" or search cone: the body really does know where the operator is. The notice cue needs `state === 'hunt'` and `operatorLos` (fliers need their own sight test), latched on the presentation side. `los` alone would expose unscanned mimics and would fire falsely for a body that attacks a post or a soldier. The suspicious disguise **already** stops, tracks the operator, pulses and leans without a scan; keep that tell unchanged. Any *new* suspicion cue is limited to a *scanned* mimic.
- **Tests:** BR-7 and BR-8; `windupT` start identical over 20 seeds; zero *new* cues for an unscanned mimic, a civilian and a patient, and the existing mimic tell identical. Cases [S1 to S4, S6](skills/game-design/domains/behavior-routine/operations/stage-contact/cases/darksignal.md).

### P17. "I know whose turn it is"
- **Notice:** the off-screen arrow list puts wind-ups first. **Choose:** face the right body. **Recover:** one merged call says "Step aside ×3".
- **Today (D-E2).** 8 Husks: 2 simultaneous wind-ups. 8 Skitters: 8, with 82 of 158 starts within 200 ms of the previous one. 6 Brutes: 6. The arrow list sorts by distance and drops the 13th body even if it is winding up (D-E1).
- **Change (E0).** Sort key: least `windupT` first, then big or elite, then distance (`src/ui/hud.js`, threat block, cap stays 12). Calls of one answer within 120 ms merge into the nearest; shapes and arrows do not merge. Token holders stand upright, read from existing fields.
- **Tests:** BR-9 and BR-10, with the count table filed before and after. Cases [G1 to G4](skills/game-design/domains/behavior-routine/operations/share-the-attack/cases/darksignal.md).

### P18. "I know where my follower stands"
- **Notice:** a chip for each patient: following, under attack, left behind. **Choose:** go back or accept the loss. **Recover:** inside 22 m it follows again by today's rule.
- **Change (E0).** One edge line with amber at 17.6 m and a located call at 22 m; the bite case says which patient; the soldier glances back to its patrol path in the last 2 s of its 16 s escort, only while it has no target. The chip never reads `isMimic`.
- **Tests:** BR-11; chip state equals the simulation branch on every frame; a soldier and an impostor give identical output until the simulation reveals one. Cases [P1 to P5](skills/game-design/domains/behavior-routine/operations/follow-and-support/cases/darksignal.md). It shares the slot of P10 and adds no second line.

### 4C. Theory against case, module by module

"How it feels" is a design reading from traced or run evidence. It is **not** a player test. "Leaf" is the existing owner unless marked **new**.

| Module | Reference: how it plays | DarkSignal today | Theory leaf that decides | Verdict and plan item |
|---|---|---|---|---|
| Onboarding | Six counted steps in a fixed class; a cast that missed still counts | Optional; control text was hidden; First aid from world state is better | [onboard-by-doing](skills/game-design/domains/content-experience/operations/onboard-by-doing/SKILL.md), [event-onboarding](skills/game-design/domains/growth-flow/operations/event-onboarding/SKILL.md) | Keep ours. P2 open part |
| Use prompt | World light, then a paragraph near aim | Solved geometry; nearest-offer resolver | [offer-interaction](skills/game-design/domains/content-experience/operations/offer-interaction/SKILL.md), [ui-layout contract](skills/game-design/domains/ui-layout/rules/contract.md) | P1 resolver and refusal |
| Orders and pacing | Shuffled stages, paid crates, a bell, then a release after the boss | Nine authored beats, lore before the order, authored peak-to-valley pairs | [mainline-pacing](skills/game-design/domains/narrative-causality/operations/mainline-pacing/SKILL.md), [quest-consequences](skills/game-design/domains/narrative-causality/operations/quest-consequences/SKILL.md) | Keep the story. P3, with question 3 open |
| Stakes and leaving | A nearly free gamble, then no way out | Good rules, unstated | [leave-with-stakes](skills/game-design/domains/content-experience/operations/leave-with-stakes/SKILL.md) | P4 |
| Ordinary hits | Body tint, no camera | M1 clean at `76f07f55`; hostile contacts still hold | [rank-and-release](skills/game-design/domains/vfx-rhythm/operations/rank-and-release/SKILL.md) **new**, [frequent-feedback](skills/game-design/domains/ui-choreography/operations/frequent-feedback/cases/frequency-and-importance.md) | P12, hold ledger |
| Skill presentation | Strong accents, unequal between classes, stop on air | Good sheets, no rank, silent refusals | [rank-and-release](skills/game-design/domains/vfx-rhythm/operations/rank-and-release/SKILL.md) **new**, [score-impact](skills/game-design/domains/vfx-rhythm/operations/score-impact/SKILL.md), [cue-matrix](skills/game-design/domains/feedback-juice/operations/cue-matrix/SKILL.md) | P12 to P14 |
| Boss feel | Poster, then one boss with a special kill tier | Approach and phase scores; slam above phase; no defeat score | [rank-and-release](skills/game-design/domains/vfx-rhythm/operations/rank-and-release/SKILL.md) **new**, [call-the-peak](skills/game-design/domains/content-experience/operations/call-the-peak/SKILL.md) | P12, P14 |
| Enemy intent | Wind-ups from 0.24 s, some rings late | Real hit boxes; one call for twelve kinds | [telegraph-intent](skills/game-design/domains/behavior-routine/operations/telegraph-intent/SKILL.md) **new**, [teach-counterplay](skills/game-design/domains/content-experience/operations/teach-counterplay/SKILL.md) | P15 |
| Enemy state | Omniscient memory of 6 s, healing retreats | Omniscient hunters, no transition cue | [stage-contact](skills/game-design/domains/behavior-routine/operations/stage-contact/SKILL.md) **new** | P16 |
| Packs | No limit, hidden by invulnerability | Tokens for some kinds, none for Skitter, Hollow, Brute and Titan | [share-the-attack](skills/game-design/domains/behavior-routine/operations/share-the-attack/SKILL.md) **new** | P17, then John's package |
| Friendly NPC | Rescue pill names who and where; no ally AI | Soldiers fire for 16 s; patients stop silently | [follow-and-support](skills/game-design/domains/behavior-routine/operations/follow-and-support/SKILL.md) **new**, [explain-failure](skills/game-design/domains/content-experience/operations/explain-failure/SKILL.md) | P10, P18 |
| Growth and shops | Slot badges, silent caps | Draft shows values; no slot mark | [buy-and-specialise](skills/game-design/domains/content-experience/operations/buy-and-specialise/SKILL.md), [change-the-verb](skills/game-design/domains/growth-flow/operations/change-the-verb/SKILL.md) | P6 |
| Field layout | Six homes for text, a toast that grows into the aim box | Edge chrome, one near sentence on the sibling branch | [hud-layout](skills/game-design/domains/ui-layout/operations/hud-layout/SKILL.md), [clear-the-reticle](skills/game-design/domains/content-experience/operations/clear-the-reticle/SKILL.md) | Detailed already. Section 6 HUD budget |
| Menus and motion | Reveals and banners over play | Choreographed first-input rules | [mode-shell](skills/game-design/domains/ui-choreography/operations/mode-shell/SKILL.md), [reveal-choice](skills/game-design/domains/ui-choreography/operations/reveal-choice/SKILL.md) | Keep. P14 must obey reveal-choice |
| Stylization | Paper, wood, seals, comic cards | Technical flat | [transfer gate](skills/game-design/domains/content-experience/rules/transfer-gate.md) | **Reject** the reference form |
| Failure and truth | Named killer; codex with stale rules | Cause missing from the card | [explain-failure](skills/game-design/domains/content-experience/operations/explain-failure/SKILL.md), [audit-promises](skills/game-design/domains/content-experience/operations/audit-promises/SKILL.md) | P5, P11 |
| Evidence | Not studied in the reference | Machine receipts, no people | [review-evidence](skills/game-design/domains/evaluation-gates/operations/review-evidence/SKILL.md), [pipeline](skills/game-design/pipeline/operations/diagnose-and-file/SKILL.md) | Person-facing claims stay PENDING |

Why two areas needed new leaves and seven findings did not: [theory versus reference](skills/game-design/pipeline/operations/diagnose-and-file/cases/theory-versus-reference.md).

## 5. Conflicts with standing rules, and how to keep them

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
| Full-width boss poster for 2.8 s | No webpage-like HUD; settled chrome at the edge | **Reject** | World approach, boss bar in its own slot, rank 4 accent at the phase |
| Shake that adds per kill, up to a cap | Importance must be readable | **Reject** | Merge by rank, one lens event per cast (VL-7) |
| Stop or kick on a missed swing | Feedback tied to success | **Reject** | Cast body on a miss, lens only on a confirmed contact (VL-6) |
| Toast for a refused press, banner for each cast of one skill | No webpage-like HUD | **Reject** | Slot edge and one tick (P13) |
| Copied state names, timings, or a cloned behaviour tree | Licence rule; no silent combat retune | **Reject** | Five beats shown over DarkSignal's own state switches |
| "?" mark or search cone over an omniscient hunter | Display only what is true | **Reject** | Head scan and outline arrow (S2). A real search is John's package |
| A new, louder suspicion cue on an unscanned mimic | The deduction game stays fair | **Reject** | Keep the existing body tell; new arc steps only for scanned mimics (S4) |
| More damage or health so that enemies seem clever | No silent combat retune | **Reject** | Show decisions; toughness is John's number |

**Two rules that look opposed.** "Keep the centre clear" governs settled chrome. "Make the operation prompt noticeable" governs one live sentence. Both hold when the prompt is a separate class with a size limit and an exit event. The [layout contract](skills/game-design/domains/ui-layout/rules/contract.md) in this worktree still counts a stationary proximity prompt as settled chrome. **SOLVED by X-UI-PROMPT-1 (`1c2bdfc8`)**, which amended that clause and the matching checks on its branch; the amendment arrives here when that branch is integrated. See [bands](skills/game-design/domains/content-experience/operations/clear-the-reticle/SKILL.md).

## 6. Recommendations for Astra

### Order
1. **Rebase knowledge, not code.** Read the final reports of X-QUEST-FLOW-1 (`ce7d60e4`), X-UI-PROMPT-1 (`1c2bdfc8`) and X-M1-FLASH-1 (`76f07f55`). Rerun each "Before" in the cases you will touch, and run `measure.mjs` on your tip. Drop what is already solved.
2. **P11 claim table** for the surfaces you will touch.
3. **P5 cause record and debrief.** Mostly independent of the other packages.
4. **P15 display truths first** (F3 stunned shape, F2 Mite lane), with a Clerk fixture. They are small and have exact tests.
5. **P12 steps 1 to 3** (rank, lens owner, queue), then steps 4 and 5 (gains and tails).
6. **P13** refusal and ready edges.
7. **P15 answer calls, interrupt and opening marks; P17 arrow order.**
8. **P1** resolver and refusal, then beat 4 aim selection.
9. **P2 and the open part of P3.** Do not start the order timing before question 3 is answered.
10. **P4 and P8.**
11. **P16 and P18**, then P10 in the same line.
12. **P6 and P7** (P7's chapter filing only after question 1).
13. **P14** defeats, sustain and the intensity setting. **The hold ledger last**, after the VFX owner amends timing rule 2 or John decides.
14. **P9.**

Ship each as a small package. A single overhaul commit could not be attributed when something regresses.

### HUD budget
The 25% failure line is close. X-UI-PROMPT-1 measured a peak occupied area of **24.82%** including the cue, and the earlier stress figure is 24.48%. Every addition must name what yields: the P18 chip shares the P10 line; the exit line yields to it; slot edges stay inside slots; boss verbs use the existing boss slot; the bracket and marks live in the world and not in the HUD. Measure all additions together before merging any.

### Separate future packages for John
None of these is a display change. They are **not** part of the overhaul, and no default is adopted.

| Candidate | Why it is separate | Evidence to attach |
|---|---|---|
| Caps or weights for Skitter, Hollow, Brute and Titan wind-ups | Changes blows per minute | Section `crowd`, before and after |
| Acquisition delay for Bloat, Mote, Rime Pump, Lobber and Brute | Changes damage taken at first sight | Section `sight` |
| Bloat relocation bug: `enemyStrike` sets `relocate` and the caller overwrites it (0.00 m moved in 20 s) | The fix changes how hard it is to hit. The field guide already promises the movement, so leaving the text as it is keeps a false claim (P11) | Section `faults` |
| True last-seen search and leash behaviour | New AI behaviour | Section `contact` |
| What an unscanned mimic's suspicion, or 100% awareness, should do | Deduction rules | Section `contact` |
| Stun rules for fliers, and whether a stun should cancel a heavy's slam | Combat rule | Section `faults` |
| Removing hostile rank 1 holds | Amends an accepted VFX rule | Section `holds` |
| Any change to `HOLD`, warnings, recoveries, cooldowns or boss numbers | Balance | — |

### Tests to write first
- **Resolver:** for every overlapping pair in beat 4 and at containers, shown key equals executed key; aiming selects either body.
- **Refusal:** state hash equal before and after; one event per fresh press.
- **Cause coverage:** one lethal hit per `monsterKinds` entry, plus venom drain, fall, car, drone, curfew and abandon, gives a non-empty, correct cause.
- **Settlement agreement:** displayed leave and fall values equal `finish()` results for extracted, dead and curfew, across drone states.
- **No gates:** a fresh profile with zero lessons and zero contracts can deploy, fight, choose free exploration, extract and return. This failed at `756d4bc1` and is **SOLVED at `ce7d60e4`**; keep it as a regression test after integration.
- **Interrupt and return:** set aside at each of the nine beats, play free, return; facts unchanged.
- **Early medkit:** keep the existing prologue tests; add one more lesson with the action done before its card.
- **Range isolation:** profile object unchanged after a *Mine* session, including wear.
- **Layout:** settled intrusion in the middle third is 0 px² and near sentences are at most 1, at 1280×720, 1600×757 and the touch sample, at 75%, 100% and 150% HUD scale.
- **Combined HUD load:** measure all additions together (exit line, assist lines, range line, slot ticks, class-lesson mark, mainline state label, Scan prompt, curfew notice) against the 20% target and 25% failure line. The layout receipts show a settled maximum of 21.18% in X-UI-LAYOUT-1 and 19.68% in the later Spindle field study, with 24.48% in stress. There is little room, so each addition must name what yields. The assist line replaces the exit line; slot ticks stay inside existing slots; the curfew notice uses the urgent lane.
- **Visibility, not HTML:** read computed style. The hidden prologue hint passed a string test.
- **Ladder:** per class and per boss, each higher rank beats the lower on peak and load-ms; the six overlap pairs give 0 lower-rank frames; rest within 8 / 12 / 18 / 30 frames.
- **Refusal and ready:** ten fresh presses give ten receipts; a held key gives one; hash equal.
- **Display truth:** warned area equals hit area; `raid.areas` and Clerk sites are identical with the change on and off; shape end equals blow time within one step for stuns of 0, 0.5 and 1.2 s.
- **Simulation unchanged:** for every cue, one minute with and without it has the same positions, health, event order and random draws.
- **Hidden information:** scanned and unscanned mimics, and soldier and impostor, give identical output where the rule says so.

### What not to touch
`src/i18n/zh-CN.js`; combat numbers; X-M1-FLASH-1 and everything it changed; `HOLD` values; the order and draws of `rAi` and `rSpawn`; `atkN` and token logic; the draft's grant time; the nine-beat texts and facts, except agreed delivery timing. Reuse the existing order string and do not name later reveals early; the wait and confirm semantics; the early-medkit logic; the once-only settlement; the range's zero-write rule; other packages' worktrees; the reference file.

### Open questions

**John's four. They stay open. This plan adopts no default, and no item above may be built on an assumed answer.**

| # | Question | What waits for the answer | If yes / if no |
|---|---|---|---|
| 1 | Should Chapter 1 encounters file bestiary entries? | P7, teach-counterplay B | Yes: add `chapter` when not a replay. No: leave `watchEncounters` alone |
| 2 | Are ward containers meant to stay empty after a death that lost their cargo? | Any text about that loss, and any loot change | Yes: text may say so. No: a loot package |
| 3 | May the Chapter 1 lore lines play after the first order, with the same words? | First bullet of P3 | Yes: re-time, delete nothing. No: keep today's order |
| 4 | Should the hub checklist still reset Cash and samples at the end? | Any text about the reset, and that rule | X-QUEST-FLOW-1 describes its own accounting. It does not decide this |

**Other open points, for the named owner**

| Question | Owner | Status |
|---|---|---|
| Does timing rule 2 still want a hold on hostile ordinary casts? | John or the VFX owner | Open. Hold ledger waits |
| Is a safe brood-sac rehearsal wanted? | John | Not in this overhaul. It adds a rule |
| Should an 18 px prompt guideline apply to the whole HUD? | Layout owner | Apply to the near prompt first. Sibling branch uses 14 px label and 16 px key, so record both |
| Which near-prompt distance is right? | A person on a real display | 270 px is a trial value |
| Which answer does each kind's call name? | Combat owner | The mapping in telegraph F1 is a proposal |

## 7. Review of this guidance and the tree

Full record, commands and findings: first pass [REVIEW 1](skills/game-design/practice/x-esc-skills-1/REVIEW.md), second pass [REVIEW 2](skills/game-design/practice/x-esc-skills-2/REVIEW.md).

**Overall: PENDING.** The document checks pass. The game effect is unproven, because nothing is built and nobody has played it.

- **Hard checks on the documents:** PASS. 13 content-experience leaves with 128 entries, five new leaves with 74 cases, and three single cases. No 40-character run shared with the reference in any changed file. No `src/`, test or `zh-CN.js` change. One old anchor in `narrative-causality/rules/acceptance.md` was already broken and is reported.
- **Four project hard checks:** growth and juice at rest are **WAIVED for runtime**, because this package is design only. The current game **FAILS** two: small events own the lens and holds exceed 100 ms in a crowd (D2, D3), and some ranks are inverted (D1, D5). Exploration: the t484u failure is **SOLVED** at `ce7d60e4`, not merged here.
- **Named projections:** ten proxies over two passes, all **hypothesis**. Examples: Ola loses 267 ms of world clock in the worst second of 8 Skitters against a band of 100; Mira has 0 of 16 captions that name an answer.
- **Independent review:** a separate agent, three passes. Pass 1 found 3 blocking, 12 important and 7 minor issues. Pass 2 found one new blocking issue. Pass 3 found none blocking and four small errors. The author repaired those four at source **after** the last pass, so they had no independent recheck.
- **Standing rules:** kept in the text. Runtime prompts, HUD load, medkit tests and the new tests stay **PENDING**.
- **Human and device acceptance: PENDING.** It is not waived.

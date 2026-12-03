# X-ESC-SKILLS-1 review: content-experience tree and guidance

Study and review date: 2026-12-02, America/Los_Angeles. Start revision `756d4bc1abaf0d6420b77e0ad8486657ed050eda`. Scope: [domain](../../domains/content-experience/SKILL.md), [provenance](../../provenance/ESC-REFERENCE.md) and `DESIGN-X-ESC-SKILLS-1.md` at the repository root of this branch.

**Overall disposition: PENDING.** The document checks pass. Of the four project hard checks, two are waived for runtime, and one fails in the current game. No person has played anything, and no proposal is implemented. A document review cannot pass the player-effect claims.

## Layer 1: hard checks

| Check | Result | Disposition |
|---|---|---|
| Three levels navigable (theory → rules → operations → cases) | All 552 relative links and anchors resolved in the reviewer's check; the author's script also covers 52 files with none broken | PASS |
| Cases per leaf | 13 leaves, each with at least 4 reference and 4 DarkSignal entries: 65 + 63 = 128 entries. Thirteen DarkSignal entries have no observed DarkSignal state (rules, templates, fixtures or pure proposals); TREE names them | PASS |
| Pasted reference text | No shared run of 40 characters with the blob-stripped reference (whitespace collapsed). 22 Chinese characters in total, all short surface labels. This check cannot detect a paraphrase or a translation; the reviewer read for those | PASS |
| Reference file or images in git | None added | PASS |
| Files outside the catalog and guidance | None: no `src/`, test, `index.html` or `zh-CN.js` change | PASS |
| Evidence tags | Every "Before" names E1 or E2; every "After" is E0 | PASS |
| Existing catalog tests | `design-eval-personas` and `design-eval-review` run by the author in a scratch `git archive` export with `node_modules` present and this tree copied in (`node --test test/design-eval-personas.test.js test/design-eval-review.test.js`): 11 passed, 0 failed. The reviewer could not reproduce it in this worktree, which has no `node_modules`. The full suite was not run, because this package changes no code | PASS for those two files |

**The four project hard checks, applied to the proposals**

| Hard check | Finding |
|---|---|
| Empty growth node | No growth node is added. CX-10 requires delivered effect to equal the displayed effect. **WAIVED for runtime**, because nothing was implemented |
| Exploration without tradeoff | No optional route is added. The known T1 exploration gate is recorded as a **FAIL of the current game** against t484u, owned by X-QUEST-FLOW-1 |
| Juice that never rests | Slot ticks, refusal flash and receipts name a release. **WAIVED for runtime**, same reason |
| Feedback ignoring importance | Theory ranks routine, build, run and chapter; every reference case names its event, channel and importance. **PASS as guidance only** |

## Layer 2: five named task projections (hypothesis)

These are invented probes, not people. "Today" comes from E1 or E2 evidence. "After" is a hypothesis that only holds if the proposal is built as written. Bands are declared here for this study.

| Proxy | Task | Band | Today | Distance from band | After (hypothesis) |
|---|---|---|---|---|---|
| **Nia**, skipped the prologue, keyboard and mouse | Find the operation at the ward post | Prompt centre ≤ 270 px from object, operator or reticle | 734 px to the nearest of the three (reticle), positions read from a screenshot | 464 px too far | Inside the band if X-UI-PROMPT-1 meets the check |
| **Sana**, just died with cargo | Say why, what was lost and what to do | 4 of 4 facts visible before opening anything (cause, counter, lost, next) | 1 of 4 in the forced-death run: only the return action | 3 facts short | 4 of 4 |
| **Oren**, wants to ignore the story | Choose free exploration on a new profile | 0 required tasks | 1 required task (E1) | 1 gate too many | 0, if X-QUEST-FLOW-1 removes it |
| **Wei**, build veteran | Compare drafts and test a build | Both numbers on a draft card; range uses gear, tree and training | 1 of 2 numbers; 0 of 3 inputs (E1) | 1 number and 3 inputs short | 2 of 2 and 3 of 3 |
| **Tomas**, gamepad only | Complete or skip every lesson step | No blank cell in the device matrix | Not measured on DarkSignal | Undefined | **PENDING** until the matrix is filled on the target tip |

The gains favour newcomers and players who just failed. Wei gains the least from the first packages. No projection is evidence that a person will understand, enjoy or learn anything.

## Layer 3: independent review

A separate read-only reviewer received the rules and the artifacts, not an expected verdict. It checked more than 40 DarkSignal claims and more than 20 reference claims against source, recomputed the arithmetic and judged each binding rule. It reported **no blocking finding, 12 important and 10 minor**.

| Finding | Evidence and repair |
|---|---|
| F1 Two-star pressure called silent | `jobs.js` raises a banner. Corrected |
| F2 Lift said to have no extraction rule | Free exploration does show one. Claim narrowed |
| F3 Wear −9 wrong for body and issue kit | Read from `WEAR`. Corrected |
| F4 Cause record missed venom, falls and abandon; drone sheet opens first | Recorder widened; both added to the case and tests |
| F5 Counter example did not match the guide string or source label | Uses the whole live string and `Spit pool` |
| F6 Existing exploration gate not named | Added to the objective case, guidance P3 and the no-gates test |
| F7 Precedence rule could cancel the near prompt | t485u exception written; layout clause flagged for amendment |
| F8 No combined HUD budget | Combined load test added, with what yields |
| F9 Numbered residents would leak the answer | Numbers removed |
| F10 Proposals altered chapter wording | Existing order string reused; reveal withheld |
| F11 Generic steps invited retunes | Marked as report-only, separate package |
| F12 Reference hold advice conflicted with press-once waits | Mapped to commitment modes; rejection row added |
| F13 to F22 | Payout maximum 900, loot-card condition, goal wording, `hitSource` readers, kill is not a trace, one folding rule, one price format, counted templates, display scaling, confirm exception removed |

**Author's own correction.** The reviewer could not recompute three prompt distances. The coordinates had not been recorded. They were read back from the run's screenshots (post 800, 325; operator 800, 370; top-down reticle 800, 450; ±5 px) and the distances hold. The same audit found a wrong map dock width in one area sum (now 14.9%, not 14.7%) and a debrief time with no record, which was removed.

**First verdicts, before repair:** rule 6 (no retune) **FAIL as worded in the leaves**; rules 2, 3 and 4 **PENDING**; rules 1, 5, 7 and 8 PASS, with F10 to F12 to fix. The table below is the final verdict after the repairs. It covers documents only.

### Verdict by binding rule

| Rule | Design verdict | Why |
|---|---|---|
| Chapter 1 stays | PASS | Nine beats kept; no text or fact replaced |
| No forced prerequisite flow | PASS for the guidance; **the current game FAILS** until X-QUEST-FLOW-1 lands | No new gate proposed; the current game still has one |
| Noticeable operation prompts | PASS for the guidance; runtime and layout-clause amendment PENDING | Method and checks exist; geometry is X-UI-PROMPT-1's |
| No webpage-like HUD | PASS for the guidance; measured load PENDING | No centre stack; combined load must be measured on a build |
| Medkit-lock fix | PASS for the guidance; test execution PENDING | Kept and cited; its tests were not run here |
| No silent combat retune | PASS | Number and timing changes excluded in leaves and guidance |
| No clone, no pasted body | PASS | Overlap check and reading; transfer gate rejects accumulation |
| Leaves imitable | PASS | Steps and checks in each leaf, and at least one labelled losing reference case in each |

**Recheck.** The same reviewer reread the files on disk after the repairs: 21 of 22 findings fixed, F20 partly (the count of entries with no observed state was seven, and is now thirteen). It found four overstatements in this record and four minor gaps. They were then corrected: overall wording, event labels on all 65 reference cases, first verdicts recorded, test provenance, HUD load list and CX-17. Those last corrections were checked by the author's script and reading, not by a third independent pass.

## Waived, pending and unknown

| Item | State |
|---|---|
| Human play, comprehension, comfort | **PENDING, E0.** John's human and device acceptance is outstanding. Not waived |
| Gamepad, touch, phone, audio | **PENDING.** Neither game was run on them |
| Every DarkSignal "Before" on the integrated tip | **PENDING.** Recheck after X-QUEST-FLOW-1 and X-UI-PROMPT-1 |
| Runtime growth and rest checks | **WAIVED** for this package only. Reason: design-only scope in the t486u brief |
| External figures | Read through page extraction. Reopen before quoting |
| Forced reference states (gate, quest tab, death, downed allies) | Show what renders, not how often players meet it |

Thin spots the reviewer named: `call-the-peak` has no measured release interval, and `stage-a-skill-check` is mostly a rejection plus a form. Both are stated honestly and need an observed run to grow.

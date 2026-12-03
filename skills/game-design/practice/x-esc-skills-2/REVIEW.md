# X-ESC-SKILLS-2 review: presentation ladder, routine feel, theory comparison

Study and review dates: 2026-12-02 and 2026-12-03, America/Los_Angeles. Start revision `7bf187aae361729de03395a840688be614bde3b4`; game evidence at `756d4bc1abaf0d6420b77e0ad8486657ed050eda` and `76f07f55`. Scope: [rank-and-release](../../domains/vfx-rhythm/operations/rank-and-release/SKILL.md), [behavior-routine](../../domains/behavior-routine/SKILL.md), [state-edges](../../domains/feedback-juice/operations/cue-matrix/cases/state-edges.md), [theory-versus-reference](../../pipeline/operations/diagnose-and-file/cases/theory-versus-reference.md), [evidence](../../provenance/presentation-and-routine.md) and `DESIGN-X-ESC-SKILLS-1.md`.

**Overall disposition: PENDING.** Nothing here is built and nobody played it. Document checks are reported below; human and device acceptance is **PENDING** and is not waived.

## Replay

```sh
# In a checkout with node_modules installed. Optional second argument: one section name.
node skills/game-design/practice/x-esc-skills-2/measure.mjs . > out.json
```

[Receipt at 756d4bc1](receipt-756d4bc1.json) holds all sections. [Receipt at 76f07f55](receipt-76f07f55.json) holds `ladder`, `lens` and `holds`; every other section matched 756d4bc1. Seeds, positions and 60 Hz are in the script. The operator is stationary and healed on every step, so these are stress numbers.

## Layer 1: hard checks

| Check | Result | Disposition |
|---|---|---|
| Three levels navigable | `vfx-rhythm` (theory, ladder rules, rank-and-release) and the new `behavior-routine` domain (theory, checks, four operations), all linked from MANIFEST and TREE | PASS |
| Links | Author's script over the whole catalog and DESIGN: every relative link and anchor resolves except one, in `narrative-causality/rules/acceptance.md` → `TREE.md#cases-filed-against-the-reconciled-catalog`. It was already broken in the start commit and is outside this package | PASS for this package; the old anchor is reported, not fixed |
| Cases per leaf | Five leaves, 74 cases: 35 reference or external and 39 DarkSignal, plus three single cases. `follow-and-support` has only three reference cases, and L3 repeats A5 | PASS, thin spot disclosed |
| Pasted reference text | No shared run of 40 characters, whitespace removed, with the blob-stripped reference in any changed file. This cannot detect paraphrase or translation; the independent reviewer looked for those | PASS |
| Reference file or images in git | None added | PASS |
| Files outside catalog and guidance | None. No `src/`, test, `index.html` or `zh-CN.js` change | PASS |
| Evidence tags | Every "Before" or "Today" names D-E1 or D-E2, and every "After" is E0, undecided or "keep" | PASS |
| Probe receipts | Reviewer reran all sections at `756d4bc1` in pass 1; `holds` and `contact` again after the probe changed | PASS |
| Existing catalog tests | `design-eval-personas` and `design-eval-review`, in a scratch copy of `756d4bc1` with this tree copied in: 11 passed, 0 failed. Run again on the final text. The full suite was not run, because no code changed | PASS for those two files |
| Standing rules | Nine Chapter 1 tasks, optional flow (t484u), near prompt (t485u), edge chrome, medkit fix, M1 closed, no combat retune | PASS after repairs |
| John's four questions | Strictly open in DESIGN and in teach-counterplay B, read-objective A, leave-with-stakes E, buy-and-specialise D and CX-8 | PASS after repairs |
| Comparisons cite existing leaves | DESIGN 4C and theory-versus-reference cite all eight earlier domains | PASS |

**The four project hard checks, applied to the proposals**

| Hard check | Finding |
|---|---|
| Empty growth node | No growth node is added. **WAIVED for runtime**, nothing was built |
| Exploration without tradeoff | No optional route is added. The earlier FAIL of t484u is solved at `ce7d60e4` on its own branch and is not merged here |
| Juice that never rests | VL-5, the hold ledger and every mark name a release. **WAIVED for runtime**, nothing was built. Today's game still lets small events own the lens (D2) and lets holds exceed 100 ms (D3): **FAIL of the current game** |
| Feedback ignoring importance | Ranks and priorities are separated. Today D1 and D5 invert the order: **FAIL of the current game**. The proposals: **PASS as guidance only** |

## Layer 2: five named task projections (hypothesis)

Invented probes, not people. The bands are declared here for this study. "Today" is D-E1 or D-E2. "After" holds only if the proposal is built as written.

| Proxy | Task | Band | Today | Distance from band | After (hypothesis) |
|---|---|---|---|---|---|
| **Mira**, deaf, keyboard, captions on | Pick an answer from the caption for 16 kinds | 16 of 16 captions name an answer | 0 of 16: twelve read "Incoming attack", Mote and Coilwick "Incoming charge", the Hollow "Armed fuse" and the Shrike "Shrike wingbeat" | 16 kinds short | 0 short if F1 ships |
| **Ola**, sensitive to stutter, mouse | Aim through a crowd of 8 Skitters | At most 100 ms of world-presentation clock lost to holds in any second | 267 ms (repeated pictures alone 133 ms), score holds only | 167 ms over | 0 over if the ledger ships |
| **Kei**, Blade veteran, pad | Notice the Matron's phase change over her slam | Slam peak at most 0.80 of transition peak | 1.62 / 1.58 = 1.03 | 0.23 over | At most 1.20 / 1.58 = 0.76, inside, if P12 step 4 ships |
| **Bo**, first week, touch | Learn that a press was refused | 1 receipt for each refused press | 0 | 1 short | 0 short if P13 ships |
| **Rae**, escort runner, muted | Turn back before the patient stops | At least 4 m of warning before the 22 m limit | 0 m | 4 m short | 4.4 m, inside, if P18 ships |

Not covered: reading enjoyment, comfort, recognition, or whether a voice class can be told from another. Those need people.

## Layer 3: independent review

A separate read-only agent, not told the expected verdict, read the changed files and the four code archives, reran the probes and checked the reference text. Three passes.

**Pass 1: NOT READY.** 3 blocking, 12 important, 7 minor. The most important:

| # | Severity | Finding | Repair |
|---|---|---|---|
| 1 | Blocking | S4 called suspicion silent; the unscanned body already stops, tracks, pulses and leans | S4 is a *keep*; limits apply to new cues |
| 2, 3 | Blocking | Wording adopted a default on John's questions 4 and 3 | Conditional everywhere; Chapter 1 exempt in CX-8 and the order rule |
| 4 | Important | Enrage text said "Faster"; the rule raises damage | Live damage percentage |
| 5, 14 | Important | Bloat and Lobber do not lock; F1's caller list was wrong | Corrected |
| 6 | Important | `tele` areas are simulation input for Clerk sites | Presentation-side shapes only, Clerk fixture |
| 7 to 11 | Important | Previews own the lens; the plan could not pass its own VL-2 or VL-5; ranks across owners; 18 frames under a draft | Extra entry point, exact score list, narrowed claim, idea dropped |
| 12, 13, 15 | Important | S1's check suppressed its own cue; a soldier lowered a firing rifle; a stale layout clause | Repaired |
| 16 to 22 | Minor | Hold units, unreceipted numbers, captions, wording, placeholders, the old anchor, thin follower cases | Repaired or disclosed |

**Pass 2: NOT READY, but close.** 15 of 19 repaired, 4 partly; new: one blocking (a cue keyed on `los` would expose an unscanned mimic) and two important (F9 called a dead routine live; rank definitions disagreed). The reviewer also withdrew one point: `regent.gale` is a phase score.
**Pass 3: no blocking finding remains.** Ten points rechecked, nine repaired, N6 partly. Four small text errors: the Mote's answer, `operatorLos` instead of `los`, the caller list, a TREE note. **The author repaired these after pass 3 and checked them at source. They had no fourth independent pass.** The reviewer's verdict on accuracy, consistency and implementer safety therefore stays **FAIL as last seen by the reviewer**, and "repaired, unreviewed" since.

**WAIVED or PENDING, with reasons**
- Runtime effect: **WAIVED for this package**, because it is design only.
- Human, device, audio and listening acceptance: **PENDING**, not waived.
- Reference runs: none were made for this study, so those rows are R-E1.
- Persona Kei's band moved from 0.70 to 0.80 when the target moved from 1.1 to 1.2. It was set by the author after the reviewer's finding, so it is not independent evidence.

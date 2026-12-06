# REVIEW X-BARRACKS-TREE-1: independent review of the design

Package X-BARRACKS-TREE-1 (MB-223, John t557u). Branch `claude/mimic-barracks-tree-opus-t557u-20261205`, parent `a1e92108ed14dc7274fa1560ee536b8db6ca9145`. Subject: `DESIGN-X-BARRACKS-TREE-1.md`. **Design only.** Nothing here is accepted by John. Human and device acceptance is **PENDING**. No E3 or E4 evidence exists. No waiver is used anywhere in this package, so nothing is reported as WAIVED, and nothing is reported as PASS for product behavior.

## Method

1. **Independent reviewer.** I used a separate Claude Opus 5.5 subagent that did not write the design. It was strictly read-only: no edits, no state-changing git, no servers or browsers. It got the t557u brief, the eight required sections, the out-of-scope list and six hard checks (A to F below). Round 1: 96 tool calls, 20 findings (1 blocker, 12 should-fix, 7 nits; one should-fix was classed as a gap). It wrote one scratch counting script in the session scratchpad and nothing in the repository or the handoff.
2. **Lead fixes.** I checked each finding against the source myself before editing. For example, `.hub { padding: 12px 4px }` is at `style.css:478`, `treeReason` "points" is at `progress.js:119`, and the receipt's control bounds are visual px. I revised the design for each one.
3. **Round 2.** The same reviewer, read-only again, re-verified all 20 dispositions and looked for problems the edits introduced. Result: 18 resolved, 2 partly resolved, and 8 new items (4 should-fix, 4 nits). I fixed all 8, plus one I found myself (L3 below).
4. **Suite.** `npm test` on this branch with the design file in place: 1,801 tests, 1,799 pass, **2 fail**. Both failures are i18n tests: "shared interface keys render in the selected language with their supplied values" and "literal messages have Chinese translations". The failing keys are English short-copy strings from the merged mobile follow-up (MF3 and MF4 card copy, for example "M1 cast → +18 points"). They are already on `a1e92108`, and a Markdown file cannot affect them. They are **pre-existing red, recorded here, not caused by this package, not PASS, and not waived by this package**; they belong to X-I18N.

## Hard checks

| Check | Result | Evidence |
|---|---|---|
| A. Brief coverage (8 items) | All 8 covered after fixes | Round 1: 7 covered, item 3 partial (Training page and extra lines not budgeted). Round 2: all resolved. Sections 1–8 map one-to-one to the brief |
| B. Factual claims (≥ 15) | 40+ confirmed; 2 wrong in round 1, 1 wrong in round 2; all corrected | Every receipt number in table 1.2; node counts 18/18/12/5/4/4; longest descriptions; points per class; `TREE_GATES`; the citations in `hub.js`, `style.css`, `short-sheet.js`, `escape.js`, `main.js`, `progress.js`, `confirm.js`, `elevator.js`, `mf9-station-probe.mjs`, `barracks.test.js` and `i18n.test.js`; "no class is locked"; LB/RB step controls (`main.js:634`). Wrong and fixed: "1.9 to 3.1 screens" (now 1.6 to 2.5, units labelled), "glyphs follow the lift" (the lift uses ✓ and !), and `hub.js:663` (now `:664`) |
| C. Space budget arithmetic | Pass after fixes | 5T + H + 28 gives 266 px (T = 44) and 223 px (T = 36). The reviewer confirmed `--sheet-target` gives 36 layout px at 125% and that the receipt's clientHeight and clientWidth are layout px. The blocker (Training page 244–260 of 240 px; `.hub` padding uncounted) was fixed by giving the Training page the same shape as a skill page and by requiring a 4 px vertical padding override in pages mode |
| D. Internal consistency | Pass after fixes | Copy table vs key list, decisions vs body, package dependencies (BT1 → BT2 → BT3; U4 in BT2; G6 and G7 in BT3), and the glyph meanings (◆ done or deploying, ▶ can act, ◇ not yet, ⊘ locked, ⇄ swap) now agree |
| E. Feasibility gaps | Closed in the design text | Reopening the card after a redraw (4.4), the UI-scale-aware mode rule (3.4), tab memory and when a visit ends (4.1), `showStation({ pane, focus })` (4.4, 6), Escape/B arming of `askOnce` (4.4), digit keys vs the raid's Digit1 medkit (5.3), and `treeReason` building `{slots}` without importing UI code (2.5) |
| F. Project conventions | Pass | Flat technical style; `askOnce`, no modal; English keys only, `zh-CN.js` untouched, i18n via `pending-keys.js` TODO(codex); English documents |

## Round 1 findings and dispositions

| # | Severity | Finding (short) | Disposition |
|---|---|---|---|
| 1 | blocker | The Training page exceeds 240 px at 568×320 and 125%; `.hub` padding is not counted | **Fixed:** the Training page has a heading line plus 3 rows (same height as a skill page); RESET TRAINING moves to TRAINING OPTIONS; pages mode overrides the padding to 4 px; the formula is explicit (3.3) |
| 2 | should-fix | The armed BACK label overflows row 1 | **Fixed:** the class button shrinks to a 36 px plate while armed; 398 of 438 px (3.3) |
| 3 | should-fix | The viewing sentence and the no-points empty state have no slot | **Fixed:** `title`/`aria-label` and the picker; the readout and the options card (2.2, 2.4) |
| 4 | should-fix | Mixed units in table 1.2; wrong "1.9 to 3.1" | **Fixed:** columns labelled; 1.6 to 2.5 with the method stated |
| 5 | should-fix | Removing the exemption gives only the 1.5 check | **Fixed:** an explicit 1.00 barracks threshold in the probe (6, G1) |
| 6 | should-fix | Missing simulation keys; "No tree points left" contradicts the new vocabulary | **Fixed:** both `treeReason` strings change and both are listed (2.2, 2.5, 6) |
| 7 | should-fix | Reused keys break the plural-free rule | **Fixed:** "RESET · {count} back" and "Skill points: {count}" |
| 8 | should-fix | Package split leaves the wide layout undefined; BT1 omits test updates | **Fixed:** BT2 uses pages everywhere; G7 moves to BT3; BT1 lists the pinned test lines (round 2 added `:97` and the `barracksSummary` copy) |
| 9 | should-fix | The card cannot "stay open" through `replaceScreen` | **Fixed:** reopen by node id, keyed by `game.barracksCard`, cleared only by a user close (4.4) |
| 10 | should-fix | "First ▶" beat tab memory; a visit was undefined | **Fixed:** memory first; a visit ends at `closeStation` or deployment (4.1, BT-D9, U4) |
| 11 | should-fix | BT-D13 gave no mechanism | **Fixed:** `showStation` `{ pane, focus }`; citation corrected to `:664` in round 2 |
| 12 | gap | `askOnce` does not see Escape or B; the count was undefined | **Fixed:** `confirmPress`, then `paint`, then focus on BACK; the count sums every class's draft (4.4, U7) |
| 13 | gap | A media query cannot divide by the UI scale | **Fixed:** `resize` and UI-scale listeners recompute `treeMode()` (3.4) |
| 14 | nit | Glyph source; × as a fallback clashes with close | **Fixed:** the hub checklist (`hub.js:598`); with a missing glyph the word stands alone |
| 15 | nit | "Rounded up after zoom"; `style.css:402` must go | **Fixed** (5.1, 6) |
| 16 | nit | Missing partial-refused state; keys without a place; reuse list gaps | **Fixed** (2.3, 2.5) |
| 17 | nit | The 28-character cap and the glyph | **Fixed:** the glyph is not counted; the longest is 27 (U10) |
| 18 | nit | "Levels 2 to 17" holds for only two classes; the 125% shrink figure; the card estimate | **Fixed** (1.3, 3.3) |
| 19 | nit | "Free" survives in other senses and in `barracksSummary` | **Fixed:** the rule applies to the currency label only; the summary copy changes (2.1, 6) |
| 20 | nit | Citation drift (stub lines, `nodeCard` end) | **Fixed** |

## Round 2 new items and dispositions

| # | Severity | Item | Disposition |
|---|---|---|---|
| N1 | should-fix | The 4.4 table was split by the inserted paragraph | **Fixed:** one table; the paragraph follows it |
| N2 | should-fix | 5.4 focus order still ended at RESET TRAINING | **Fixed:** reached through ⋯ (TRAINING OPTIONS) |
| N3 | should-fix | `hub.js:663` → `:664`; `barracksSummary` copy and `test/barracks.test.js:97` not assigned | **Fixed:** in BT1's scope |
| N4 | should-fix | BT-D6 wording contradicted 2.2 | **Fixed** |
| N5 | nit | The no-points sentence was assigned twice | **Fixed:** added under the card state only while nothing has been earned |
| N6 | nit | ◇ and ◆ carried several meanings | **Fixed:** viewed class has no lead glyph; partial-refused shows rank pips; ◇ means only "not yet" |
| N7 | nit | Duplicate key in 2.5 | **Fixed** |
| N8 | nit | `treeReason` cannot call UI `gateSlots` | **Fixed:** builds `{slots}` from `CLASSES[cid].skills[j].key` (adding `CLASSES` to `progress.js:4`'s `data.js` import); U2 checks that the two agree |

Lead finding beyond the reviewer:

- **L1.** Keyboard digits 1–5 would collide with the raid's Digit1 medkit (`input.js:328`). They are limited to the hub tree surface (5.3).
- **L2.** The training refusal at `test/barracks.test.js:93` already says "training points" and does not change.
- **L3.** The 1.3 shrink estimate at 125% was restated with 36 px rows (about 4.1 screens).

## Scope (t557u prompt and standing rules)

| Rule | Result |
|---|---|
| Starting HEAD exactly `a1e92108…` | Yes (`git rev-parse HEAD` at start) |
| Design only; no `src/**`, CSS, test, tool, catalog or `zh-CN.js` change | Yes: the commit adds only DESIGN, REPORT and REVIEW |
| No merge to official main, no push, no force-push, no implement session | Yes |
| V9a/V9b, hold ledger, V10, ZE/SOP, X-I18N, MF6 walk, Bag overflow, strip exceedance not started | Yes. The strip exceedance at 568×320, the 16 Bag overflow samples and the MF6 0.10 m walk are named in DESIGN §9 as open, recorded and not waived |
| No other tmux session touched; no f2; no `claude -p` or `codex exec` | Yes |
| `/tmp/tmux-501/zb-post-restart` left in place; `~/.codex/config.toml` untouched | Yes |
| Evidence grades | E1 source; E2 one run of the unmodified repository probe on this tip; E0 every recommendation; no E3 or E4 |

One local action outside the documents: `npm ci` was run once in this worktree so that `tools/serve.mjs` (which needs `esbuild`) could serve the probe. It changed only `node_modules/`, which is git-ignored (`.gitignore`: `/node_modules/`), and `git status` stayed clean apart from the design files.

## Verdict

The design covers every item of the brief. It changes the approach from one tall tree to one page per skill slot with a node card, and it is not a shrink. It is ready for John's review. It is **not accepted**, not implemented and not measured on a device. G1 to G9 and U1 to U11 can only be judged after a later implement, by an Independent Review of that implement.

# REPORT X-BARRACKS-TREE-1 (MB-223, t557u): official Claude Opus, design only

## Identity

| Item | Value |
|---|---|
| Package | X-BARRACKS-TREE-1 (MB-223; brief John t557u, about 11:47 PM PST on 4 December 2026) |
| Session | Official Claude Opus 5.5 (`claude-opus-5-5`), effort high, on Johns-Mac-Mini as `johnhe`; **design only** |
| Worktree | `/Volumes/Ext/worktrees/mimic-barracks-tree-opus-t557u-20261205` |
| Branch | `claude/mimic-barracks-tree-opus-t557u-20261205` |
| Starting HEAD | `a1e92108ed14dc7274fa1560ee536b8db6ca9145`, verified with `git rev-parse HEAD` before any work (matches the handoff's `tip-at-start-barracks-tree-opus.txt`) |
| Commits on this branch | One design commit on top of the start (subject "Design X-BARRACKS-TREE-1: barracks skill tree language and paged layout"). Its SHA is in the handoff file `tip-final-barracks-tree-opus.txt`, because a file cannot name the commit that contains it |
| Official `main` | Still `a1e92108…`, checked read-only with `git --git-dir=/Users/johnhe/Documents/git/DarkSignal/.git rev-parse main`. Not merged, not moved |
| Origin | Nothing pushed. `origin/main` in the official checkout reads `d04e63f3…`, unchanged by this session |
| Handoff | `/Volumes/Ext/worktrees/_handoff/mb223-barracks-tree-opus-t557u-20261205/` |

## Deliverables

| File | Where | Content |
|---|---|---|
| `DESIGN-X-BARRACKS-TREE-1.md` | Branch root and handoff (byte-identical) | Problem with E2 measurements; UI language, vocabulary, states, empty states and the candidate key list; layout options and the chosen skill pages + node card (board on wide screens); wireframes and the space budget for 8 phone rows; information architecture; touch, pad, mouse and keyboard input; file map; unit cases U1–U11 and probe gates G1–G9; 13 decisions with defaults; packages BT1–BT4; PENDING list |
| `REVIEW-X-BARRACKS-TREE-1.md` | Branch root and handoff | Independent review (separate read-only Opus subagent, two rounds): 20 + 8 findings, all dispositioned |
| `REPORT-X-BARRACKS-TREE-1.md` | Branch root and handoff | This file |
| `mobile-probe-mf9-a1e92108.json` | Handoff only | Raw receipt of the unmodified `node tools/mobile-probe.mjs . 5297 --mf9` on this tip (Chrome 159 headless, touch emulation, 844×390, 740×360, 667×375, 568×320 × 100% and 125%; source digest `45a4432b3af8cb4049d68b352d2f108aba618dc3a30c824aeedd11c18872238e`; `failures: []`) |
| `tree-content-a1e92108.json` | Handoff only | Per-class, per-branch node counts, kinds, gates and description lengths, read from `src/sim/skill-data.js` and `progress.js` |
| `SHA256SUMS`, `tip-final-barracks-tree-opus.txt` | Handoff only | Hashes of the three documents in both places, and the final branch SHA |

## Findings in brief

- On this tip the barracks tree needs **7.56 to 19.69 screens** at the eight phone rows (568×320 at 125%: 4,726 / 240 px). **None of the 18 LEARN buttons** is on screen when it opens, and the first sits 1.6 to 2.5 screens down. All barracks *station* panes measure 1.00. The tree is the only one exempt in the MF9 probe (`tools/mf9-station-probe.mjs:57`). (E2)
- Shrinking cannot reach 1.0 screen. One 44 px line per node with no text still needs about 4.0 screens (100%) and about 4.1 (125%) for the Rifleman's 18 nodes, training and header. One page holds about five tile rows, which is exactly one branch (≤ 5 nodes in every class). (E1 + E0 arithmetic)
- The screen mixes four jobs (viewing another class, a draft skill-point spend, a preset pattern, immediate training) and two currencies both called "points"/"free". Its copy speaks of "earlier branches", and leaving drops an unapplied draft silently. (E1)

## Recommendation (E0, not accepted)

Replace the tall tree with **one page per skill slot (M1, M2, S, R) plus TRAINING** behind one tab row. Each page shows its ≤ 5 nodes as 44 px tiles in prerequisite order. A tile opens a **node card** (the existing `inspectSheet`), which holds the description, the cost and the actions. Use **Skill points** and **Training points** as separate names. **APPLY · n / DISCARD** commit or drop the draft, and leaving with a draft takes **two presses** (`askOnce`). Wide screens (≥ 900 × 560 layout px) show the same tiles as a four-column **board** with the card docked. Arithmetic puts every page at 223 to 266 px against 240 to 370 px of content: at most 1.0 screen at all eight phone rows. The decisions are BT-D1 to BT-D13, and the packages for official Astra are BT1 (model and copy) → BT2 (skill pages) → BT3 (board and leave), plus BT4 (catalog).

## What I inspected

- **UI:** `src/ui/hub.js` (Barracks station, `barracksSummary`, `trainingPanel`, `nodeCard`, `showBarracks`, `stationBody`, `showStation`), `short-sheet.js`, `elevator.js` and `elevator-short.js` (tab and short-page patterns), `layout-focus.js`, `pad.js`, `escape.js`, `confirm.js`, `pending-keys.js`, `style.css` (tree, training, touch sheet, short-landscape, `sheetCard` rules).
- **Simulation (read only):** `src/sim/skill-data.js` (`CLASS_TREES`, `TREE_GATES`, `FIELD_PATTERNS`), `progress.js` (`TREE_NODES`, `treeIssue`, `treeReason`, `treeTake`, `treeBudget`, training), `profile.js` (`setClass`, `setTree`, `trainingState`).
- **Main and input:** `src/main.js` (`padInput`, `menuBack`), `src/ui/input.js` (Digit1).
- **Tests and tools:** `test/barracks.test.js`, `test/escape.test.js`, `test/i18n.test.js`, `tools/mobile-probe.mjs`, `tools/mf9-station-probe.mjs`, `tools/layout-sheet-check.mjs`.
- **Prior design:** `DESIGN-X-MOBILE-FOLLOWUP-1.md` (S-D1, MF9, evidence conventions) and the ui-layout catalog's `layout-sheet` operation and its `short-touch-sheet` case.

## Commands run that touched anything outside the documents

| Command | Effect |
|---|---|
| `npm ci --no-audit --no-fund` (once, in this worktree) | Installed 6 packages into the git-ignored `node_modules/`, so `tools/serve.mjs` could load `esbuild` for the probe |
| `node tools/mobile-probe.mjs . 5297 --mf9` | Disposable local server on port 5297 and a throwaway Chrome profile, both stopped by the tool. Output to the session scratchpad, then copied to the handoff. No checkout file written |
| `npm test` (twice) | 1,801 tests, 1,799 pass, **2 fail** (i18n: "shared interface keys render…" and "literal messages have Chinese translations"). The failing keys are pre-existing English short-copy strings from the merged mobile follow-up, already present on `a1e92108`. **Recorded, not caused by this package, not PASS, not waived here**; they belong to X-I18N |
| Read-only subagent (Claude Opus 5.5), two rounds | Independent Review; it wrote no repository or handoff file |

`git status` before the commit showed only the three new documents.

## Evidence grades

- **E1:** source on `a1e92108` with file:line.
- **E2:** one run of the unmodified repository probe (layout and input routing under emulation, fresh profile).
- **E0:** every recommendation, wireframe and space budget figure.
- **No E3 or E4.** No phone, tablet, Safari or player was used. Human and device acceptance is **PENDING** (DESIGN §8.2).

## Out of scope, left alone

- No product, CSS, test, tool, catalog or `zh-CN.js` edit. No merge, no push, no implement session started.
- Not started: V9a/V9b, the hold ledger, V10, ZE/SOP leftovers, X-I18N, the MF6 0.10 m walk, Bag overflow and strip exceedance fixes. The occupied accessory strip at 568×320, the 16 pre-existing Bag overflow samples and the MF6 0.10 m walk remain **open, recorded and not waived**.
- `/tmp/tmux-501/zb-post-restart` is still present (inode 23283780). `~/.codex/config.toml` was not touched. No other tmux session was typed into. New Bot `nb-*` and `default` were not touched. f2, `claude -p` and `codex exec` were not used.
- No Unreal Engine source was referenced.

## State at finish

The design commit is on this branch only. The three documents are copied to the handoff with matching SHA-256 (`SHA256SUMS`). The TUI is left idle for John's review.

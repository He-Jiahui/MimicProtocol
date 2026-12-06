# DESIGN X-BARRACKS-TREE-1: barracks skill tree, UI language and paged layout

Package X-BARRACKS-TREE-1 (MB-223, John t557u, about 11:47 PM PST on 4 December 2026). Branch `claude/mimic-barracks-tree-opus-t557u-20261205`, starting tip and parent `a1e92108ed14dc7274fa1560ee536b8db6ca9145` (official local `main` after the t556u mobile follow-up merge). **Design only.** No game, UI, CSS, test, tool or `zh-CN.js` change is made on this branch. Every recommendation here is **E0** and **not accepted by John**. Human and device acceptance is **PENDING**.

**Binding brief (t557u).** After the mobile follow-up merge, redesign the barracks tech tree's UI language and layout. A tabbed or paged design is allowed. The approach must change: shrinking the current tall tree is not enough. John reviews this design before any implementation.

**Evidence.** I read the source on this tip (**E1**, cited by file and line). I ran the repository's own `tools/mobile-probe.mjs . 5297 --mf9`, unmodified, on this tip (**E2**). It uses headless Chrome 159 with touch emulation in a disposable profile, four phone viewports and UI scales of 100% and 125%. Its source digest is `45a4432b…72238e`, it reported no failures, and it left the worktree clean. The raw receipt and a per-class content count are in the package handoff only: `mobile-probe-mf9-a1e92108.json` and `tree-content-a1e92108.json`. No phone, tablet, Safari or person was used, so no **E3** or **E4** evidence exists.

## 1. Problem

### 1.1 What the screen is today (E1)

`showBarracks` (`src/ui/hub.js:924-1001`) renders one tall page, in this order:

1. A head with BARRACKS, the class, its level and BACK TO HUB (`:952-957`).
2. Six class tabs (`:937`, `:958`). They choose which class's tree is *viewed*, not the class you deploy as. That choice is made by the station's CLASS pane through `setClass` (`hub.js:707`, `profile.js:547`).
3. A point bar: earned, spent and unspent; the preview diff or a rules sentence; APPLY, CANCEL and RESET (`:960-967`).
4. The class's field pattern with PREVIEW PATTERN (`:968-969`).
5. Four branch boxes, one per skill slot (M1, M2, S, R), each holding every node as a full card with kind, name, compiled description, "Gives up" text, state and buttons (`nodeCard`, `:903-920`; branches `:939-950`).
6. TRAINING: three aptitude cards, each with −/+ and a training-versus-gear table (`trainingPanel`, `:871-897`).

The tree has 4 columns on desktop, 2 below 1100 px and 1 below 740 px (`style.css:364-402`). On a short touch landscape the page is a grid that pins BACK, APPLY and CANCEL to the top (`style.css:2329-2335`). The whole `.barracks` page is a single scroller (`style.css:2111`).

**Content per class (E1, from `CLASS_TREES`, `src/sim/skill-data.js:156-267`).**

| Class | Nodes | Per branch (M1 / M2 / S / R) | Points through level | Longest description |
|---|---|---|---|---|
| Rifleman | 18 | 5 / 5 / 4 / 4 | 16 (level 17) | 226 characters (Line Discharge) |
| Toxic Handler | 18 | 5 / 5 / 4 / 4 | 16 (level 17) | 191 |
| Blade | 12 | 5 / 2 / 5 / 0 (retired R) | 11 (level 12) | 126 |
| Summoner | 5 | 2 / 2 / 1 / 0 (retired R) | 3 (level 4) | 115 |
| Seamwright, Offset Reader | 4 each | 1 / 1 / 1 / 1 | 4 (level 5) | 163 / 83 |

A branch holds **at most five nodes**: one field modification, one enhancement, a pair of which you pick one, and a two-rank passive. Branches open by gates: M2, S and R need 1, 3 and 5 points spent in the branches before them (`TREE_GATES`, `skill-data.js:141`). The two trial kits and the Summoner's branches are open from the start.

### 1.2 Measured on this tip (E2, `barracks-tree` row of the MF9 probe, fresh profile, Rifleman)

| Viewport | Scale | Screens (scrollHeight / clientHeight) | scrollHeight / clientHeight (layout px) | First LEARN top (visual px) | LEARN buttons in view on open | RESET TRAINING top (visual px) |
|---|---|---|---|---|---|---|
| 844×390 | 100% | **7.56** | 2,798 / 370 | 589 | 0 of 18 | 2,375 |
| 844×390 | 125% | **9.63** | 2,849 / 296 | 699 | 0 of 18 | 2,996 |
| 740×360 | 100% | **13.42** | 4,564 / 340 | 567 | 0 of 18 | 3,739 |
| 740×360 | 125% | **16.41** | 4,464 / 272 | 700 | 0 of 18 | 4,605 |
| 667×375 | 100% | **13.17** | 4,674 / 355 | 572 | 0 of 18 | 3,836 |
| 667×375 | 125% | **15.96** | 4,532 / 284 | 700 | 0 of 18 | 4,690 |
| 568×320 | 100% | **15.97** | 4,792 / 300 | 605 | 0 of 18 | 3,955 |
| 568×320 | 125% | **19.69** | 4,726 / 240 | 753 | 0 of 18 | 4,843 |

On the same rows every barracks *station* pane (CLASS, SELECTED, SERVICE RECORD) measures 1.00 screen. The tree is the only barracks surface left above budget, and the probe exempts it by name: `if(name==='barracks-tree') return [];` (`tools/mf9-station-probe.mjs:57`). S-D1 in `DESIGN-X-MOBILE-FOLLOWUP-1.md` (lines 230, 247 and 431) records the tree as waiting for "its own layout sheet". This document is that sheet. On open, focus lands on the selected class tab (`hub.js:976`; the receipt's focus field). The first decision is 1.6 to 2.5 screens below it (first LEARN top ÷ visible content height, both in visual px; at 125% the layout clientHeight × 1.25). The receipt mixes units: scrollHeight and clientHeight are layout px inside the zoomed sheet, while control bounds are visual px from `getBoundingClientRect`.

### 1.3 Why shrinking is not enough

- **The arithmetic does not close.** Even reduced to one 44 px line per node with no description, the Rifleman's 18 nodes need 18 × 44 + 17 × 4 = 860 px. Two rows of class tabs add about 92 px, the point bar 44, the pattern 44 and training about 160, for about 1,200 px. That is 4.0 screens at 568×320 and 100% (300 px of content). At 125% (36 px targets, 240 px of content) it is about 1,000 px, or 4.1 screens. To fit the 1.0-screen budget (S-D1), a page can hold two rows of controls and **about five 44 px rows** of tiles. That is exactly one branch. Paging by branch is required by the numbers, not chosen for taste.
- **The screen mixes four jobs.** It views another class, spends skill points as a draft, previews a preset pattern, and assigns training points, which apply at once. Two point currencies share the words "points" and "free" ("Free points" for training at `hub.js:891` against "Points … unspent" for the tree at `:961`). One currency is a draft and the other is immediate, and nothing on screen says which.
- **The copy speaks the data model, not the player's skills.** Branch gates say "earlier branches" (`hub.js:946`; `progress.js` `treeReason` "gate"). Branches are titled by flavor names (FIELDCRAFT, CONVERSION) with the skill demoted to a small line. Kinds read "Enhancement", "Choose one" and "Field modification" (`hub.js:899`). A gate refusal prints "needs 1 points" (`test/barracks.test.js:32` pins it).
- **"Class tabs" look like class selection.** Six colored tabs at the top read as "pick your class", but they only change which tree is viewed. The deploying class is chosen elsewhere.
- **Leaving drops the draft silently.** BACK TO HUB clears every draft (`hub.js:997`) with no warning when the preview is unapplied.

**Scope of "unlock" on this tip (E1).** No class is locked: `setClass` accepts any of the six (`profile.js:547-552`). What a player experiences as an unlock is three things: a **branch opening** at its gate, a **node becoming learnable** (its parent learned and a point available), and **points arriving** with class levels. Skill points arrive at levels 2 up to the class's last tree level: 17 for Rifleman and Toxic Handler, 12 for Blade, 4 for Summoner and 5 for the trial kits (`treeLastLevel`, `progress.js:52`). Training points arrive at 3, 6, 9, 12, 15 and 18 (`progress.js:190`). The language below names those three things directly.

## 2. UI language

### 2.1 Principles

1. **Name the skill, not the branch.** A branch is one skill slot, and the player already knows the slots (M1, M2, S, R) and the skills' names from the HUD. Tabs and headings lead with "M1 Burst Rifle". The flavor name (Fieldcraft) moves to a subtitle.
2. **Two currencies, two names, two rules.** *Skill points* are spent in the *skill tree*, held as a preview, and kept with APPLY. *Training points* are assigned in *training* and apply at once. "Free" is no longer used as a currency label ("Free points", and `{count} free` in `barracksSummary`, `hub.js:855-856`). It stays only in the sense "costs nothing" ("Refunds are free").
3. **Every state is a glyph and a word.** Color is never the only cue (the G4 and G6 rule already in `style.css`). The glyphs follow the hub checklist (`hub.js:598`): ◆ done, ▶ next, ◇ not yet.
4. **Say what blocks, in the player's terms.** "Needs Broad Aperture", "Opens after M1 + M2: 1/3 points" and "No skill points left" replace "earlier branches".
5. **Avoid count grammar.** The i18n layer has no plural forms (`src/i18n/index.js`), so the copy uses "{have}/{need} points" and "Skill points: {count} to spend". Those read correctly for 1 and for many.
6. **Technical and flat.** Plates, 1 px edges, mono numbers, segmented rank pips, and the class color as an edge accent. No ornament (standing style rule).

### 2.2 Vocabulary (current → proposed)

| Where | Current (E1) | Proposed | Why |
|---|---|---|---|
| Screen and section | BARRACKS; "Class tree · {class}"; OPEN CLASS TREE | BARRACKS stays the screen title; section SKILL TREE; button OPEN SKILL TREE | Matches the four skill tabs |
| Branch title | "M1 · Burst Rifle" small, FIELDCRAFT large | Tab: **M1** plus a state glyph (skill name added when there is room). Page heading: **BURST RIFLE · Fieldcraft** | The skill is the anchor |
| Tree currency | "Points {earned} earned · {spent} spent · {unspent} unspent" | **Skill points: {count} to spend** · All skill points spent · No skill points yet | One number the player acts on; the others go to the options card |
| Training currency | "Free points {free} earned · {assigned} assigned · {left} left" | **Training points: {count} to assign** | Distinct from skill points |
| Kinds | Enhancement / Choose one / Passive / Field modification | **Upgrade** / **Pick one** / **Passive** / **Field mod** | Short (≤ 9 characters) for tiles; the card explains each |
| Learned | Owned | **Learned** | Matches LEARN |
| Learnable | Available · 1 point | **Can learn · 1 point** | |
| Partial rank | Rank {rank} of {ranks} · next rank costs 1 point | **Rank {rank}/{ranks} · next 1 point** | Fits one tile line |
| Pair swap | Swap: the point moves from {node} | **Swap from {node}** (tile); the card keeps the full sentence | |
| Pair cost | Gives up **{node}**: … | **Taking this gives up {node}:** … | Says when it applies |
| Parent missing | (refusal text from `treeReason` "parent") | **Needs {node}** | |
| Gate | Opens at {need} points in earlier branches ({have} spent) | **Opens after {slots}: {have}/{need} points**, where `{slots}` is "M1", "M1 + M2" or "M1 + M2 + S" | Names the tabs to spend in |
| Gate open | Open: {have} of {need} points spent in earlier branches / Open from the start | (nothing; an open branch needs no sentence) | Fewer words |
| No points | "No tree points left ({have} earned)" (`treeReason` "points", `progress.js:119`) | **No skill points left** | Second simulation string (BT-D4) |
| Preview | Preview, not applied: {changes} | **Not applied: {changes}** | |
| Commit pair | APPLY / CANCEL | **APPLY · {count}** / **DISCARD** | CANCEL reads as "close"; DISCARD names what is lost |
| Reset | RESET · {count} POINTS BACK | **RESET · {count} back**, moved into the options card | Rarely used; plural-free |
| Pattern cost | {count} tree points | **Skill points: {count}** | One currency name; plural-free |
| Leave with a draft | (silent) | first press relabels BACK to **LEAVE · DISCARD {count}?**; the second press leaves. While BACK is armed, the class button shrinks to a 36 px plate in the class color (◆ when it is the deploying class) so that row 1 still fits (3.3) | Project `askOnce` convention (`src/ui/confirm.js`); no modal |
| Viewing another class | (nothing) | The class button leads with ◆ for the deploying class and has no lead glyph for a class only being viewed. The sentence **Viewing {class} · you deploy as {deployed}** is its `title`/`aria-label` and the class picker card's first line | Separates viewing from choosing without spending a row |

### 2.3 States (tile glyph and word; the card gives the full reason)

| Model state (from `treeTake`) | Tile line 2 | Edge | Card state line |
|---|---|---|---|
| rank = ranks | ◆ Learned | green | Learned. REFUND returns its point. |
| 0 < rank < ranks, next rank allowed | ▶ Rank 1/2 · next 1 point | green, amber pips | Rank 1 of 2. The next rank costs 1 point. |
| 0 < rank < ranks, next rank refused (no points) | ▮▯ Rank 1/2 (rank pips, no state glyph) | green | Rank 1 of 2. No skill points left. Level {class} to earn more, or refund another node. |
| rank 0, allowed | ▶ Can learn · 1 point | amber | Can learn. Costs 1 skill point. |
| rank 0, allowed as a swap | ⇄ Swap from {node} | amber dashed | The point moves from {node}. |
| parent missing | ⊘ Needs {node} | dim | Learn {node} first. |
| branch gate shut | ⊘ Locked | dim | This skill's tree opens after {slots}: {have}/{need} points. |
| no points left | ◇ 1 point · none left | normal | No skill points left. Level {class} to earn more, or refund another node. |

If a glyph is missing from the mono font, the tile shows the word alone, since the word always carries the meaning. × is never a fallback because it is the card's close button. The copy test checks this (section 7).

**Branch tab badge** (one glyph): ▶ when any node in the branch can be learned; ◆ when every node is learned; ⊘ when the gate is shut; nothing otherwise. The spent count follows in mono ("M1 ▶ 2"). **Training tab badge:** ▶ when training points are unassigned.

### 2.4 Empty states

- **No skill points yet:** row 1's readout says "No skill points yet". The sentence "{class} earns 1 skill point at each class level from 2 to {level}." is the first line of the options card and, only while nothing has been earned, is added under the state line of every node card. Here `{level}` is `treeLastLevel`; `treePoints` gives level 2 its first point (`progress.js:52-60`). No extra row is added to the page.
- **Retired R** (Blade, Summoner): "Base kit: {skill} has nothing to learn." The tab stays and opens. Disabling it would leave a target that does nothing (no dead zones).
- **Training with none earned:** the Training page's heading line reads "Training points arrive at class levels {levels}. Next at level {level}." in place of the rule.
- **Training rule:** the Training page's one-line heading reads "Training applies at once and is free to re-assign." RESET TRAINING moves into the options card, which on the Training page lists training options.
- **Tree rule** (options card): "Changes stay a preview until you apply them. Refunds are free."

### 2.5 Candidate keys (English source; a later implement adds them to `src/ui/pending-keys.js` under a new `// TODO(codex): X-I18N, X-BARRACKS-TREE-1` block; `zh-CN.js` is not edited)

New:
```
'SKILL TREE'  'OPEN SKILL TREE'  'Skill points: {count} to spend'  'All skill points spent'
'No skill points yet'  'Training points: {count} to assign'  'Viewing {class} · you deploy as {deployed}'
'Choose a class to view'  '{class} · Lv {level}'  'Deploying'  'TREE OPTIONS'  'About {key} {skill}'
'Upgrade'  'Pick one'  'Field mod'  'Learned'  'Can learn · 1 point'  'Rank {rank}/{ranks} · next 1 point'
'Rank {rank}/{ranks}'  'Swap from {node}'  'Needs {node}'  'Opens after {slots}: {have}/{need} points'
'1 point · none left'  'No skill points left'  'Taking this gives up {node}:'
'Changes how {skill} behaves. Costs 1 skill point.'  'Learn {node} first.'
'This skill\'s tree opens after {slots}: {have}/{need} points.'  'Learned. REFUND returns its point.'
'Rank {rank} of {ranks}. The next rank costs 1 point.'  'Can learn. Costs 1 skill point.'
'The point moves from {node}.'  'No skill points left. Level {class} to earn more, or refund another node.'
'Not applied: {changes}'  'APPLY · {count}'  'DISCARD'  'LEAVE · DISCARD {count}?'
'Changes stay a preview until you apply them. Refunds are free.'
'{class} earns 1 skill point at each class level from 2 to {level}.'
'Base kit: {skill} has nothing to learn.'
'Training points arrive at class levels {levels}. Next at level {level}.'
'Training applies at once and is free to re-assign.'  'Field pattern'
'RESET · {count} back'  'Skill points: {count}'  'TRAINING OPTIONS'
'{branch} opens after {slots}: {have}/{need} points'   (simulation message, treeReason "gate")
(the existing entry 'No skill points left' above is also the treeReason "points" message)
'{key} {skill}: can learn'  '{key} {skill}: all learned'  '{key} {skill}: locked'  '{key} {skill}: {count} spent'
```
The last four keys are tab `aria-label` and `title` text, so the full name is spoken even when the tab shows only "M1 ▶ 2". Where the less obvious keys appear: TREE OPTIONS is the options card's title; Choose a class to view is the class picker card's title; "Changes how {skill} behaves. Costs 1 skill point." is a Field mod card's kind line; TRAINING OPTIONS is the options card's title on the Training page. Reused as they are: LEARN, NEXT RANK, SWAP, REFUND, APPLY, Passive, TRAINING, RESET TRAINING, PREVIEW PATTERN, Locked, BACK TO HUB, or, primary, Close, Lv {level}.

Out of use on the tree after the change (left in `zh-CN.js` for X-I18N to clean up): 'Class tree · {class}', 'OPEN CLASS TREE', 'Enhancement', 'Choose one', 'Field modification', 'Owned', 'Available · 1 point', 'Gives up', 'Swap: the point moves from {node}', 'Rank {rank} of {ranks} · next rank costs 1 point', 'Open: {have} of {need} points spent in earlier branches', 'Opens at {need} points in earlier branches ({have} spent)', 'Open from the start', '{count} spent here', 'Preview, not applied: {changes}', 'One point per level gained up to level {level}. Changes stay a preview until you apply them; refunds are free.', 'Free points', 'RESET · {count} POINTS BACK', '{count} tree points', '{count} free' (in `barracksSummary`), and the two old `treeReason` strings. CANCEL, Points, earned, spent and unspent stay in use elsewhere and are not removed. The gate refusal in `progress.js` `treeReason` ("{branch} needs {need} points in earlier branches ({have} spent)") becomes "{branch} opens after {slots}: {have}/{need} points", and "No tree points left ({have} earned)" becomes "No skill points left" (BT-D4). These are two simulation message strings (`progress.js:118-119`), both collected by `test/i18n.test.js` through `message(`. `treeReason` builds `{slots}` itself from the skills' keys (`CLASSES[cid].skills[j].key` for each earlier branch, adding `CLASSES` to the existing `data.js` import at `progress.js:4`), so the simulation never imports UI code. The UI model's `gateSlots` uses the same rule, and U2 checks that the two agree. `test/barracks.test.js:32` changes with them.

## 3. Layout: from one tall tree to skill pages with a node card

### 3.1 Options considered

| Option | What it is | 568×320 at 125% (240 px) | Verdict |
|---|---|---|---|
| A. Shrink | Compact the current page: one line per node, smaller type | About 4 to 5 screens (1.3) | Rejected: fails the arithmetic; this is what t557u rules out |
| B. Accordion | Four branch sections, one open at a time, under the full header | Header + 4 closed rows (4 × 36) + the open branch's 5 tiles: about 400 px, 1.7 screens | Rejected: closed headers spend the space a page needs; opening one pushes the others off screen; order shifts under the thumb |
| C. **Skill pages and a node card** | One page per skill slot (M1, M2, S, R) plus TRAINING behind a tab row. Each page shows its ≤ 5 nodes as tiles laid out in prerequisite order. A tile opens the node card | About 223 px (section 3.3): **1.0 screen** | **Recommended** for short or narrow screens |
| D. Hub → detail | An overview of four branch summaries; a tap opens the branch full screen | Overview fits; each step costs a screen change and a Back | Rejected as primary: one more level of Back, and the overview duplicates the tab row's badges |
| C+ **Board on wide screens** | The same tiles, all four branches side by side, with the node card docked on the right | Not a phone layout | **Recommended** at ≥ 900 × 560 px of layout space (desktop, tablet) |

Option C uses patterns that already pass the same gates: the station pane row (`stationPanes`, `hub.js:617`), the lift's role="tablist" steps (`elevator.js:68-70`), and the short-touch inspect card with a single scrolling body and sticky actions (`inspectSheet`, `short-sheet.js:27-45`; `style.css:2709-2725`). A tree is spatial, so each page keeps its spatial order (upgrade, then the pair below it, then the passive) instead of turning into a flat list.

### 3.2 Wireframes (layout px; T = touch target: 44 at 100%, 36 at 125%)

**Skill page, 568×320 at 100% (548 × 300 of content).**
```
┌──────────────────────────────────────────────────────────────────────────────┐
│[‹ BACK] [◆ RIFLEMAN · Lv 7 ▾]  Skill points: 3 to spend            [⋯]       │ row 1, T
│[ M1 ▶ 2 ][ M2 ▶ 1 ][ S ⊘ 0 ][ R ⊘ 0 ]  ┊  [ TRAINING ▶ ]                     │ row 2, T  (role=tablist)
│ BURST RIFLE · Fieldcraft                                                     │ 18 px, one line
│┌─────────────────────────────┐ ┌─────────────────────────────┐               │
││UPGRADE  Lingering Fire      │ │FIELD MOD  Staple Round      │               │ tile row, T
││◆ Learned                    │ │▶ Can learn · 1 point        │               │
│└─────────────────────────────┘ └─────────────────────────────┘               │
│┌ PICK ONE ─────────────────────────────────────────────────────┐            │
││ Return Circuit  ▶ Can learn │ or │ Sweeping Bursts ▶ Can learn │            │ tile row, T
│└───────────────────────────────────────────────────────────────┘            │
│┌─────────────────────────────┐                                              │
││PASSIVE  Quick Load   ▮▯     │                                              │ tile row, T
││▶ Rank 1/2 · next 1 point    │                                              │
│└─────────────────────────────┘                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```
With a draft open, row 1 becomes `[‹ BACK] [◆ RIFLEMAN · Lv 7 ▾] [APPLY · 3] [DISCARD] [⋯]`. The "Not applied: …" list goes to the options card and the APPLY button's `aria-describedby`; the count is visible on APPLY. A page with fewer nodes (Summoner, trial kits) shows fewer tiles; the rows do not stretch.

**Node card** (short touch: the existing `inspectSheet` dialog; board: the docked right pane):
```
┌ Line Discharge ──────────────────────────────────── [×] ┐  header, T
│ PICK ONE · M2 Piercing Line · Conversion                 │
│ No round bursts. Past the last Suppressed body the shot  │  description, compiled numbers
│ discharges 6 m further down the line, …                  │  (body is the one scroller)
│ Taking this gives up Crowd Burst: Each Suppressed body … │
│ ⇄ The point moves from Crowd Burst.                       │  state line
│ [ SWAP ]  [ REFUND ]                                      │  .acts, sticky bottom, T
└───────────────────────────────────────────────────────────┘
```

**Training page** (same rows 1 and 2; row 1 reads "Training points: 1 to assign" while it is open; the page has the same height as a skill page):
```
│ Training applies at once and is free to re-assign.                          │ heading, one line
│ ▣ Handling   PRIMARY   7     [−] [+]      │ tile row, T; the name part opens the aptitude card
│ ▣ Conditioning         3     [−] [+]      │   (description and the training vs worn gear table)
│ ▣ Systems              4     [−] [+]      │
```
RESET TRAINING is in the options card (TRAINING OPTIONS) on this page.

**Class picker card** (opened from `[◆ RIFLEMAN · Lv 7 ▾]`): six T-high rows, "◆ Deploying" on the deploying class, "▶ 3" on each class with skill points to spend. Selecting a row closes the card and shows that class's tree. The class's role, health and skill list (the hover tip today, `hub.js:574`) appear under the selected row.

**Options card** (`[⋯]`, title TREE OPTIONS): the no-points sentence (when nothing has been earned); Not applied: {changes} (when a draft exists); Field pattern: name, "Skill points: {count}", description, PREVIEW PATTERN; RESET · {count} back; "About {key} {skill}" (the skill's own description for the open page); the tree rule sentence. On the Training page it is titled TRAINING OPTIONS and holds RESET TRAINING and the conversion rule ("Converted once at deployment …", today at `hub.js:895`).

**Board, at ≥ 900 × 560 px of layout space** (desktop and tablets): row 1 as above, with the "Not applied: …" text inline. Row 2 becomes two tabs, SKILL TREE and TRAINING. Under SKILL TREE, the four branch columns sit side by side, each with its heading and tiles, plus a docked node card at the right (min(22rem, 30%)). Clicking a tile selects it into the card. With no tile selected, the card shows the class summary (role, health, skills). The pattern and reset stay in `[⋯]` so that phone and desktop share one menu.

### 3.3 Space budget (E2 clientHeight and width from the receipt; E0 arithmetic)

Page height = 4 padding + row 1 (T) + 4 + tabs (T) + 4 + heading H (18 px at 100%, 15 at 125%) + 4 + 3 tile rows (3T + 8) + 4 padding = **5T + H + 28**. The receipt's clientHeight includes the sheet's padding, so the page **must override `.hub { padding: 12px 4px }` (`style.css:478`, inside the ≤ 1100 px block at `:469`) with 4 px top and bottom in pages mode**. With today's 12 px the tightest row would be 239 of 240 px. The **Training page** has the same shape (heading line + 3 aptitude rows), so it has the same height. The four rows that would otherwise add height (no-points explanation, viewing sentence, RESET TRAINING, training rule) are placed in row 1, the heading or the options card (2.2, 2.4).

| Viewport | Scale | Content (w × h) | T | Page height | Spare | Result |
|---|---|---|---|---|---|---|
| 844×390 | 100% | 824 × 370 | 44 | 266 | 104 | ≤ 1.0 |
| 844×390 | 125% | 659 × 296 | 36 | 223 | 73 | ≤ 1.0 |
| 740×360 | 100% | 720 × 340 | 44 | 266 | 74 | ≤ 1.0 |
| 740×360 | 125% | 576 × 272 | 36 | 223 | 49 | ≤ 1.0 |
| 667×375 | 100% | 647 × 355 | 44 | 266 | 89 | ≤ 1.0 |
| 667×375 | 125% | 518 × 284 | 36 | 223 | 61 | ≤ 1.0 |
| 568×320 | 100% | 548 × 300 | 44 | 266 | 34 | ≤ 1.0 |
| 568×320 | 125% | 438 × 240 | 36 | 223 | **17** | ≤ 1.0, tightest |

All widths and heights in this table are layout px (inside the zoomed sheet), as the receipt reports clientWidth and clientHeight. Widths: the tab row needs 4 tabs plus TRAINING. At 438 px that leaves about 84 px a tab with 4 px gaps. Labels are "M1 ▶ 2" (≤ 7 characters); the skill name is added only when a tab gets ≥ 120 px. Row 1 at 438 px with a draft: ‹ (36) + class (≤ 140, ellipsis) + APPLY · n (≤ 76) + DISCARD (≤ 84) + ⋯ (36) + 4 gaps = 388 px. With BACK armed: "LEAVE · DISCARD {count}?" (≤ 150) + class glyph (36) + APPLY (76) + DISCARD (84) + ⋯ (36) + 4 gaps = 398 px, which fits 438. **Rule for the tightest row:** the page heading is one line with ellipsis. It must never wrap, because a second line (+15 px) would leave 2 px. The full heading text is in the options card and the tab's `title`.

**Node card:** at 568×320 and 125% the dialog has 240 px. Header (36) + kind line (15) + the longest description (226 characters, about 4 lines, 60) + the longest gives-up text (about 3 lines, 45) + state (15) + actions (36) + padding comes to about 215 to 240 px, depending on the card's final width. Its body is the one scroller and the actions are sticky (`style.css:2724-2725`), so a longer future description scrolls inside the card and never pushes the actions out.

### 3.4 Which layout when

- **Pages** (option C) when `isShortTouch()` (`short-sheet.js:6-8`) **or** the layout space is under 900 × 560, that is `innerWidth / s < 900 || innerHeight / s < 560`, where `s` is the effective `--ui-scale`. A narrow desktop window therefore also gets pages.
- **Board** (C+) otherwise.
- The mode is picked at render time by `treeMode()` and re-picked on change. `watchShortTouch` (`short-sheet.js:9-23`) covers the short-touch flag. For the size rule, a single media query cannot divide by the UI scale, so the implementer listens to `resize` and to the UI-scale change, recomputes `treeMode()`, and re-renders through `showBarracks` only when the mode flips. The draft, the open tab and the selected node survive a re-render.
- Inactive pages are **not rendered** (as on the compact station panes), so hidden tiles cannot take focus or pad steps.

## 4. Information architecture

### 4.1 First screen (pages)

The first screen answers four questions without scrolling:

1. **Which class?** The class button, with its level, in the class color.
2. **What can I spend?** The skill points readout, or APPLY · n when a draft exists.
3. **Where?** Tab badges (▶ ◆ ⊘ plus a spent count) for all four skills and training.
4. **What next?** The tiles of the opening page, each with a state line.

**Opening page (BT-D9).** (1) The tab last used for this class in this visit (`game.barracksTab[cid]`, new and not saved). Otherwise (2) the first skill tab with a ▶ badge, (3) TRAINING if training points are unassigned, (4) M1. Memory comes first, so coming back never moves the player; the badges still point to what can be spent. A **visit** starts when the Barracks station opens and ends at `closeStation` or a deployment, both of which clear `game.barracksTab`. The same rule applies when the class picker switches class. OPEN SKILL TREE still sets the viewed class to the deploying class and clears drafts (`hub.js:779`), so a fresh entry views the class you deploy as.

### 4.2 Secondary (one tap away, never in flow)

| Content | Where |
|---|---|
| Node description with compiled numbers, gives-up text, full state reason, LEARN / NEXT RANK / SWAP / REFUND | Node card |
| Pending change list, field pattern, reset, skill description, tree rule | Options card (`[⋯]`) |
| Class role, health and skill list; other classes | Class picker card |
| Aptitude description and the training vs worn gear table | Aptitude card (Training page) |

### 4.3 Locked nodes, costs, prerequisites

- **Locked tiles are visible and tappable.** They open the card, which says why and what to do. Every tile is a real button, so there are no dead zones.
- **Cost** is always 1 point a rank in this design (`treeTake` takes one rank). The tile says "1 point" only where it can be spent, which keeps the line short.
- **Prerequisite** (parent): the pair row sits directly under the upgrade tile in a bracketed frame titled PICK ONE. A missing parent reads "⊘ Needs {upgrade}" on both pair tiles.
- **Gate:** the tab carries ⊘ and the page heading reads "⊘ Opens after M1 + M2: 1/3 points" in place of the branch flavor line.

### 4.4 Returning and leaving without losing place

| From | Action | Lands on | Kept |
|---|---|---|---|
| Node card | ×, Escape, pad B, or a tap outside | The tile that opened it (`inspectSheet` restores focus, `short-sheet.js:41`) | Draft, tab |
| Node card | LEARN / REFUND / SWAP / NEXT RANK | **The card stays open for the same node (BT-D5)**, redrawn with its new state; focus on the same action if it is still enabled, else on × | Draft, tab, node |
| Skill page | Another tab | The new page, focus on that tab | Draft (per class, `game.treeDrafts` already) |
| Class picker | Another class | That class's opening page (4.1) | Every class's draft, as today |
| Tree | BACK with no draft, Escape, pad B | The Barracks station, **SELECTED pane, focus on OPEN SKILL TREE** (BT-D13). Today it opens the CLASS pane, because the return counts as fresh (`hubView !== 'station'`) and `hub.js:636` resets `stationPane`; on desktop it focuses `FIRST_CONTROL` (`:664`). The implement adds an optional `{ pane, focus }` argument to `showStation`, applied after `:636` and used in place of the default focus | Tab memory for this hub visit |
| Tree | BACK with a draft | First press: BACK relabels to "LEAVE · DISCARD {count}?" and stays (`askOnce`). Second, separate press: leave and drop the drafts. `{count}` is the number of changed nodes summed over **every** class's draft, because leaving clears them all (`hub.js:997`) | |
| Tree | Escape or pad B with a draft | `askOnce` wires only click, blur and pointerdown (`confirm.js:28-35`), so the tree's leave entry arms the same state itself: `confirmPress(state, now)`, then `paint()`, then focus moves to BACK. A second Escape or B at least `CONFIRM_GAP_MS` later fires. Moving focus away disarms, as for a click | |
| Station | OPEN SKILL TREE | The opening page (4.1) | |

**How the card survives a redraw (BT-D5).** Every action re-renders the screen with `replaceScreen`, which removes both the dialog and the tile that opened it. `inspectSheet` restores focus by element reference (`short-sheet.js:39-41`), so the card cannot just stay. Instead: (1) opening a card stores `game.barracksCard = nodeId`; (2) after `showBarracks` renders, if `barracksCard` is set and the mode is pages, it finds the new tile by `[data-node="<id>"]`, calls `inspectSheet` with that tile as the trigger, and focuses the action with the same `data-act` if it is enabled, else ×; (3) only a user close (×, Escape, B, a tap outside) clears `barracksCard`. Removing an open dialog from the DOM fires no `close` event, so a redraw does not clear it. On the board the docked card is ordinary markup that `showBarracks` draws from `barracksCard`.

## 5. Input

### 5.1 Touch

- Every tab, tile, header button and card action is at least `--sheet-target`: 44 px divided by the UI scale and rounded up *before* zoom, so it renders at ≥ 44 visual px (`style.css:2099-2101`; 36 layout px at 125%). The old `.touchUI .barracks button { min-height: 44px }` (`style.css:402`) must go; at 125% it would force T = 44 layout px (266 > 240).
- A tile is one button covering its whole plate. The gaps between tiles are 4 px, and the bracket of a pair is decoration (`pointer-events: none`). The "or" between pair tiles is text inside the pair row, not a target.
- The page itself does not scroll on the eight phone rows (budget 3.3). Only the node card's body may scroll.
- Long-press does nothing new. The node card *is* the inspect, so the floating `#tooltip` card is not used on the tree.

### 5.2 Pad (`main.js:606-636`, `layout-focus.js`)

- The geometric d-pad and stick (`padNavigate`), A activates, B backs out one layer. **LB and RB keep stepping every control** (`stepSurface`, `main.js:634`). No new shoulder or trigger mapping (BT-D10).
- On open, focus goes to the **selected tab**. Down reaches the first tile, Up from row 1 of the tiles returns to the tab row, and Left and Right walk the tabs. Tabs use **manual activation**: A switches the tab. Moving focus does not, because each switch re-renders.
- A on a tile opens the card with focus on its primary action. So A, A learns, and B closes the card back onto the tile.
- B on the page goes through `escapeAction` → `barracksTree` (`escape.js:15`), with the two-step leave when a draft exists.

### 5.3 Mouse and keyboard

- Click a tab, a tile or a button. On the board, clicking a tile selects it into the docked card. There is no hover-only information.
- Tab and Shift+Tab step every control (`installLayoutKeys`); arrows move geometrically; Enter and Space activate; Escape follows the Back ladder.
- Optional keyboard accelerators, keyboard only and never shown on touch: **1–4** open M1, M2, S and R; **5** opens TRAINING. Recommended but not required (BT-D10b). Digit1 is also the raid medkit key (`input.js:328`), so the tree handles digits only while it is the top surface in the hub (`state === 'hub'` and `hubView === 'barracks'`), never during a raid, and not while a card or the settings sheet is open.

### 5.4 Focus order (DOM order = Tab order)

BACK → class → readout or APPLY → DISCARD → ⋯ → tabs, left to right → page tiles in prerequisite order (upgrade, field mod, pick A, pick B, passive), or on Training each aptitude's name, −, +. RESET TRAINING is reached through ⋯ (TRAINING OPTIONS). Board: tabs → column M1 tiles → M2 → S → R → docked card actions.

### 5.5 ARIA

`role="tablist"` on row 2, `role="tab"` with `aria-selected` and `aria-controls`, one `role="tabpanel"` labelled by its tab (as the lift and quartermaster already do). Tiles have `aria-haspopup="dialog"` on pages and `aria-pressed` on the board. The state glyphs are `aria-hidden`; the state word is real text.

## 6. File map (later implement; nothing here is changed by this package)

| File | Change |
|---|---|
| `src/ui/barracks-model.js` (new) | Pure view model: `nodeState(cid, draft, id, points)` → {state, glyph, line, reason, action}; `branchBadge`; `gateSlots(cid, i)` → "M1 + M2"; `openingTab(p, cid, memory)`; `treeMode(env)`. No DOM. It wraps `treeTake`, `treeBudget`, `branchSpent`, `branchGate` and adds no rule of its own |
| `src/ui/barracks.js` (new) | `showBarracks` moved out of `hub.js` (lines 862-1001: training, `nodeCard` and the screen): header, tab row, page, board, tiles, node, class, options and aptitude cards, the click handler, the leave confirm, mode watch. `hub.js` re-exports `showBarracks` so `main.js:57` and the tests keep their import |
| `src/ui/hub.js` | `barracksSummary` copy (OPEN SKILL TREE and "Skill points: {count} to spend" in place of `{count} free`, `:855-857`); `showStation` gains an optional `{ pane, focus }` argument so the tree's BACK lands on the SELECTED pane with focus on OPEN SKILL TREE (`:636`, `:661-665`) |
| `src/ui/short-sheet.js` | Reuse `inspectSheet` as is. Reopening after a redraw (4.4) is done by the tree, keyed by node id, and needs no change here |
| `src/ui/confirm.js` | Reuse `askOnce` for the two-step leave |
| `src/ui/escape.js` | No new action. `barracksTree` calls the tree's leave, which arms first when a draft exists. Comment updated |
| `src/main.js` | `menuBack` `barracksTree` case (`:541`) calls the new leave entry instead of `showStation` directly |
| `src/sim/progress.js` | `treeReason` "gate" and "points" message text only (`:118-119`, BT-D4); no rule change |
| `src/ui/style.css` | Replace lines 364-402 (tree and training, including `.touchUI .barracks button` at 402) with tab, tile, pair-bracket, board and docked-card rules; replace 2329-2335 (short-touch pinned commands) with the two-row header; pages mode overrides `.hub` padding to 4 px vertical (`:478`); keep `.touchUI .barracks` overflow (2111) as a safety net only. Flat style |
| `src/ui/pending-keys.js` | New `TODO(codex): X-I18N, X-BARRACKS-TREE-1` block (2.5) |
| `test/barracks.test.js` | Rewrite against the model and the page DOM (section 7) |
| `test/barracks-model.test.js` (new) | Pure state tests |
| `test/escape.test.js` | Leave with and without a draft |
| `tools/mf9-station-probe.mjs` | Delete the exemption at `:57` **and** add an explicit `depth > 1.00` failure for every `barracks-tree:*` row (the generic check at `:59` is 1.5); sample each tab page, the node card for the longest node, the class picker and the options card; add a board row |
| `tools/mobile-probe.mjs`, `tools/layout-sheet-check.mjs` | Update the `barracks-tree` sample's required controls (`:517`, `:191`) to the tab row, BACK and the first tile |
| `skills/game-design/domains/ui-layout/operations/layout-sheet/cases/` | New case "a spatial tree on a short sheet" (pages by slot, card per node, the arithmetic in 1.3), filed by the implementing package |

## 7. Tests, gates and evidence

### 7.1 Unit (`node --test`, stub DOM as in `test/barracks.test.js:11-22`)

| Case | Asserts |
|---|---|
| U1 node states | For Rifleman at level 7 and level 17, and Blade, Summoner and Seamwright: every node's model state matches `treeTake` (learned, partial, can learn, swap, needs parent, gate, no points). Each state has a glyph and a non-empty word |
| U2 gate copy | M2, S and R gates read "M1", "M1 + M2" and "M1 + M2 + S" with {have}/{need}. No string contains "earlier branches" or "1 points" |
| U3 tabs | Pages mode renders 5 tabs with `role=tab`, exactly one `aria-selected="true"` and one `role=tabpanel`. The panel holds only the open branch's node ids (Rifleman M1: 5 tiles, M2: 5, S: 4, R: 4; Blade R: 0 tiles and the base-kit line) |
| U4 opening page | Fresh visit, level 7 with 6 unspent → M1 (first ▶); all spent with training unassigned → TRAINING; nothing to do → M1. Within a visit, after opening S and leaving to the station and back → S (memory first). After `closeStation` → memory cleared |
| U5 draft | LEARN in M1, switch to M2 and to another class and back: the draft keeps every change. APPLY saves once (`game.saved` +1); DISCARD restores the saved tree; nothing is saved before APPLY |
| U6 card | A tile click opens a card holding the description with compiled numbers (`Piercing Line hits bodies within 0.95 m`, already pinned at `:31`), the gives-up line and the action. After LEARN the card is reopened for the same node |
| U7 leave | No draft: BACK lands on the station's SELECTED pane with focus on OPEN SKILL TREE. Draft: the first BACK arms (label "LEAVE · DISCARD 3?", still on the tree); a second press after `CONFIRM_GAP_MS` leaves; focus moving away disarms. Escape arms the same state and moves focus to BACK. With drafts in two classes, `{count}` is their sum |
| U8 escape | `escapeAction` unchanged; the tree's leave is called for `barracksTree` |
| U9 training | − and + apply at once and save; the readout says "Training points"; no "Free points" text remains |
| U10 copy keys | Every literal the tree passes to `t()` or `message()` is either already in `zh-CN.js` or listed in the new pending block. No tile second line is over 28 English characters, not counting the glyph (the longest today is "Swap from Spreading Rupture", 27). No tile, tab or card string uses "free" as a currency label, "earlier branches", or "1 points" |
| U11 Chinese screen | The existing test (`:102`) still passes for the strings that have translations. New keys fall back to English (see 7.3) |

### 7.2 Probe and layout gates (E2 after implement; `node tools/mobile-probe.mjs . <port> --mf9`)

| Gate | Rows | Threshold |
|---|---|---|
| G1 depth | Each of M1, M2, S, R and TRAINING, Rifleman at level 17 with a draft open and with BACK armed, at 844×390, 740×360, 667×375, 568×320 × 100% and 125% | scrollHeight / clientHeight ≤ **1.00**, enforced by the probe's own barracks threshold; no sideways overflow; row 1 does not wrap |
| G2 one owner | Same rows | No vertical scroller inside the page; the node card's body is its only scroller |
| G3 targets | Every tab, tile and header button, hit-tested at its center after zoom | ≥ `--sheet-target` in both axes; `elementFromPoint` hits the control |
| G4 first decision | On open | The tab row, BACK and at least one tile are in view and hit-test; focus is on the selected tab |
| G5 card | The longest node (Line Discharge) at 568×320 at 125% | Card ≤ 1.0; actions and × in view and hit-test |
| G6 board | 1180×820 at 100% (touch) and a 1280×720 desktop row | Board shown; four columns; depth ≤ 1.00; docked card in view |
| G7 mode switch | Rotate 568×320 ↔ portrait gate ↔ landscape; desktop window 1280 → 860 wide | Mode re-picked; draft, tab and node kept |
| G8 pad walk | Synthetic pad: from the tab, Down, A, A, B, Right, A | Visits tile, opens card, learns, closes to the same tile, switches tab; every tile on every page reachable by d-pad and by RB |
| G9 no exemption | `mf9-station-probe.mjs` | The `barracks-tree` exemption line is gone and the probe reports no failures |

### 7.3 Evidence rules

- **Independent Review** of the implement against this design, the gates and t406u scope is required **after** the implement, by a reviewer who did not write the code.
- `test/i18n.test.js` ("literal messages have Chinese translations", `:136-150`) will fail for the new English keys until X-I18N translates them. The implementing package reports that one test as **WAIVED** (reason: translation routed to Codex and X-I18N; key list attached; owner X-I18N), **never PASS**, unless John accepts BT-D12b. Every other test must pass.
- The probe gives **E2** (layout and routing in emulation). It does not give thumb comfort, reading comfort, Safari toolbars or real safe areas. **No E3 or E4** may be claimed without a real device or a real player.

## 8. Recommended decisions (defaults John can accept or reject)

| # | Decision | Recommended default | Alternative |
|---|---|---|---|
| BT-D1 | Primary layout | **Skill pages + node card** on short or narrow (< 900 × 560 layout px); **board + docked card** on wide | Pages everywhere (simpler; desktop loses the overview) |
| BT-D2 | Tab set | **M1 · M2 · S · R ┊ TRAINING** in one row | A SKILL TREE / TRAINING switch plus a second row of skill tabs (+1 row; fails 568×320 at 125% by about 20 px) |
| BT-D3 | Tab and heading anchor | **Skill slot and skill name**; branch flavor name as subtitle | Keep the flavor names as titles |
| BT-D4 | Vocabulary | Section 2.2 in full, including the two `treeReason` strings (gate and points) | Copy unchanged, layout only |
| BT-D5 | Where actions live | **Only in the node card**; the card **stays open** after an action | Quick LEARN on tiles (faster on desktop; risks mis-taps on phones) |
| BT-D6 | Class switching | **Class picker card; no deploy action in the tree**; the class button leads with ◆ only for the deploying class, and "Viewing X · you deploy as Y" is its `title`/`aria-label` and the picker card's first line | Add "Deploy as this class" to the picker |
| BT-D7 | Pattern, reset, change list | **Options card ⋯** on both layouts | Inline on the board |
| BT-D8 | Leaving with a draft | **Two-step BACK (askOnce)**; Escape and pad B follow it | Silent discard (today) or auto-apply on leave |
| BT-D9 | Opening page | **Last tab used this visit, else first ▶ skill, else ▶ training, else M1**; a visit ends at `closeStation` or deployment | Always M1; or ▶ before memory |
| BT-D10 | Pad mapping | **No new mapping**; LB/RB keep stepping controls | LT/RT turn tabs (a new convention used nowhere else) |
| BT-D10b | Keyboard 1–5 for tabs | **Yes**, keyboard only, unadvertised on touch | No |
| BT-D11 | Depth budget | **≤ 1.00 per page and card** at the eight phone rows; remove the probe exemption | ≤ 1.25 (S-D1 sheet budget) |
| BT-D12 | i18n | **English keys in `pending-keys.js` TODO(codex); `zh-CN.js` untouched; i18n test WAIVED with key list** | BT-D12b: John allows the implementer to add Chinese for these keys |
| BT-D13 | Back target | **Barracks station SELECTED pane, focus on OPEN SKILL TREE** | Station opens on CLASS (today) |

### 8.1 Packages for official Astra (small, tests first, each independently reviewable)

| Package | Scope | Gates | Depends on |
|---|---|---|---|
| **BT1 Model and copy** | `barracks-model.js` (pure), the two `treeReason` strings, pending keys; the current render switches to the model's strings; **`test/barracks.test.js` updated for every pinned string that changes (`:30`, `:32`, `:36`, `:46`, `:48`, `:56`, `:79`, `:97`; the training refusal at `:93` already says "training points" and stays)**, and the `barracksSummary` copy in `hub.js:855-857` (OPEN SKILL TREE, "Skill points: {count} to spend" in place of the compact `{count} free`, and "Training points: {count} to assign" in place of the training line's `· {count} free`, which `:97` pins). No layout change | U1, U2, U10; i18n WAIVED as 7.3 | BT-D3, D4, D12 |
| **BT2 Skill pages** | `barracks.js` split, tab row, tiles, node card through `inspectSheet` with reopen by node id, class picker, options card, training page, opening-page rule, `style.css`. **Pages on every screen size in this package** (no legacy page and no board), so nothing between BT2 and BT3 is undefined. Delete the probe exemption and add the 1.00 threshold | U3, U4, U5, U6, U9; G1-G5, G8, G9 | BT1; BT-D1 (pages half), D2, D5, D6, D7, D9, D11 |
| **BT3 Board and leave** | Wide board with docked card and the `treeMode()` switch; two-step leave including Escape and B; `showStation` `{ pane, focus }` so Back lands on the SELECTED pane; keyboard 1–5 | U7, U8; G6, G7 | BT2; BT-D1 (board half), D8, D10, D10b, D13 |
| BT4 Catalog | The layout-sheet case and its link (docs only) | None | BT2 |

BT1 is safe to land alone because it changes strings and adds no layout. BT2 is the largest; if it runs long it splits into BT2a (pages and tiles and card) and BT2b (class picker, options and training page) along the same gates.

### 8.2 PENDING (human and device; not claimable from this package)

- Whether "M1 ▶ 2" tabs are understood without the skill name on the smallest phones (player test).
- Thumb reach to ⋯ and the class button at the top corners beside a notch; iOS Safari toolbars, `dvh` and safe areas; Android gesture navigation along the top band.
- Whether the card staying open after LEARN feels right, or gets in the way of tapping the next tile (player test; BT-D5 can flip).
- Glyph legibility (▶ ◆ ⊘ ⇄ ◇) at the 12 px text floor on real screens.
- Whether players still want a whole-tree overview on phones (a possible later "map" button that shows the board scaled down for reading only).

## 9. Out of scope and unchanged

- No product code, CSS, test, tool, catalog or `zh-CN.js` change on this branch. Only this file, the REPORT and the REVIEW are committed.
- Tree rules, gates, costs, node data, field patterns, training math and saved data are unchanged. `treeReason` gets new wording only (BT-D4).
- The occupied accessory strip at 568×320, the 16 pre-existing Bag overflow samples and the MF6 0.10 m walk stay **open, recorded and not waived**. They are not part of this package.
- No merge, no push, no implement session.

## 10. Provenance and limits

- E1 line numbers are on `a1e92108`. E2 is one run of the unmodified repository probe (Chrome 159 headless, touch emulation, fresh profile, level 1 on every class). Level changes only the button states, not the 18 rendered nodes, so the depths stand for a levelled profile. The probe sets no safe-area insets and emulates no browser toolbars.
- The space budget in 3.3 is arithmetic from the measured content boxes and the shipped `--sheet-target` rule. It is not a measurement of the new layout, which does not exist yet; G1 to G6 measure it after the implement.
- I referenced no Unreal Engine source.

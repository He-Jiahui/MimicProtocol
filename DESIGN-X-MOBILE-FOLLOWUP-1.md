# DESIGN X-MOBILE-FOLLOWUP-1: mobile control feel, the backpack bug, scroll comfort, short trigger and effector copy, a HUD Bag button and floating inspect

Package X-MOBILE-FOLLOWUP-1 (MB-213, John t543u–t552u, 4 December 2026). Branch `claude/mimic-mobile-followup-opus-t547u-20261204`, start and parent `d04e63f3eeec7523c3b854973618cbcc512044b0` (official `main` and `origin/main` at launch). **Design and research only.** No game, input, HUD, CSS, audio, orientation, test, map-zoom or full-screen code changed, and `src/i18n/zh-CN.js` is untouched. Every recommendation is **E0** and **not accepted by John**. Human and device acceptance is **PENDING**.

**Binding briefs.** t543u (feel: dodge follows the movement stick; skills auto-seek and auto-place toward enemies), t544u (the mobile backpack does not display normally), t548u (too much vertical scrolling), t549u/t550u (effectors say only the points they consume and the effect; triggers say only what causes them and the points they generate), t551u (a direct Bag button on the HUD; backpack, trigger and effector adjustments directly enterable; PC hover shows a floating panel), t552u (mobile uses the same floating panel, never long text under the item). **D1 stays binding:** touch auto-fire presses the trigger only and never turns the aim. Map zoom and auto-full-screen belong to a separate official Astra package and are not designed here.

**Evidence.** A new probe, [measure-bag.mjs](skills/game-design/practice/x-mobile-followup-1/measure-bag.mjs), and its [receipt](skills/game-design/practice/x-mobile-followup-1/receipt-bag-d04e63f3.json): headless Chrome 159 with touch emulation, a seeded explore raid with six sensors and six effectors bound, five viewports, UI scale 100%, 125% and 150% (**E2**, machine). The repository's own `tools/mobile-probe.mjs`, run unmodified on this tip, gives the [scroll depth of every surface](skills/game-design/practice/x-mobile-followup-1/receipt-surfaces-d04e63f3.json) (**E2**). Source readings are **E1** with file and line. No phone, tablet, Safari or person was used: no E3 or E4 exists. Catalog cases filed by this package: [the bag that opens at its bottom](skills/game-design/domains/ui-layout/operations/browse/cases/mobile-bag.md), [the quick cast that needs a finger already on the button](skills/game-design/domains/ui-layout/operations/field/cases/one-thumb-quick-cast.md) and [cause, points, effect](skills/game-design/domains/ui-layout/operations/offer/cases/trigger-effector-copy.md).

## 1. Findings in eight sentences

1. **The mobile bag opens scrolled to its bottom.** On every landscape phone the sheet opens scrolled about 330 px down (the content top sits 260 to 394 px above the sheet top), so the title, the load line, the top of the pack grid and the whole signal rig are above the fold, and the player sees only medkit pockets and three grey buttons (E2, all four phone sizes). The cause is the opening `focus()` call at `src/ui/bag.js:160` → `:180`: forcing `preventScroll` in the page brings the open position from 329 px to 0 (E2, cause check).
2. **On the shortest phone the rig does not fit its column.** At 568×320 the six bindings need 279 px and the column is 227 px: the sixth binding is cut off, the sheet scrolls sideways by 40 px, and names break inside words ("Trigge r Cam", "Breec h Relay") (E2, screenshot). At 667×375 the overflow already starts: 9 px past its column at 100%, past the sheet edge at 125% (740×360 still fits).
3. **The pack grid is taller than any phone screen.** The smallest pack is 8×8; at the 44 px touch floor it is 373 to 389 px tall, about the whole height of the 320 to 390 px viewport before the header, the load line and the pockets are counted. Bigger packs are 12×12 and 16×16 (`src/sim/data.js:270-272`).
4. **Everything a tap explains is written under the item.** Selecting a socket writes 176 characters into a status line below the rig, which is off-screen at six of the eight phone configurations measured (E2). Opening the recipe ledger adds 1,151 to 2,014 px (4.4 to 7.8 screens).
5. **Scrolling is the norm on phones, not the exception.** Of 20 measured surfaces at 844×390, 17 need more than 1.05 screens and the worst are the barracks tree (7.6), the lift (4.3), the map side pane (3.0) and the Graphics pane (2.7); at 568×320 the liaison reaches 6.6 and the barracks tree 16 (E2).
6. **A touch dodge fires when the finger lifts, and without a stick it goes where the aim faces.** The S button is a skill-drag trigger that casts on release (`src/ui/touch.js:36`, `:191`); the movement dodges then use the movement vector, falling back to the facing, which follows the aim (`src/sim/raid.js:1885-1888`, `:1740`). Chain Step says "Dash 5 m in your movement direction" (`src/sim/skill-data.js:56`) yet is in the touch "direction" family and dashes along the sight (`src/ui/skill-families.js:4`, `src/ui/skill-drag.js:94`).
7. **A quick skill tap almost never auto-targets.** Pick and ground skills use the auto-fire body only if the aim finger is still down when the skill finger lifts (`src/ui/touch.js:190`), and direction skills never do (`src/ui/skill-drag.js:58`); with the usual two thumbs, the right thumb has left the aim zone to press the skill, so the cast goes along the old bearing at full range (`src/ui/skill-drag.js:58`). Doc 04 line 31 also says "The player sets the bearing", so auto-seek is a rule change John must accept, as D1 was.
8. **The copy is long because it mixes four things.** The current sensor and effector strings mix cause, points, geometry and exceptions. In the t550u format the 22 effectors drop from 1,392 to 899 characters (longest 154 → 60), the 20 sensors from 880 to 710 (longest 96 → 68), and the two description lines of a draft card from up to 250 to at most 128 characters.

## 2. Evidence and method

| Grade | Source | What it supports |
|---|---|---|
| E1 | Source at `d04e63f3` with file:line | Input paths, families, dodge and seek rules, layout rules, copy inventory |
| E2 | `measure-bag.mjs` receipt: 844×390, 667×375, 740×360, 568×320, 1180×820 at 100/125/150% | Bag open position, columns, rig overflow, grid size, status line position, ledger height, the Bag-button slot, the open-scroll cause |
| E2 | `tools/mobile-probe.mjs` receipt (unmodified tool): 7 viewports × 2 scales × 36 surfaces | Scroll depth per surface (section 5), no control under 44 px and no text under 11.5 px on this tip |
| E0 | Everything marked recommended, every trial number, every persona row | Not accepted; not measured on a device |

Limits: the bag probe shows the debug FPS line at the top of its screenshots (the `&debug` switch it needs). Screenshots stay in the package handoff (`shots/`), not in the repository. Neither probe sets safe-area insets or emulates Safari toolbars. The 150% rows equal the 125% rows on phones because the shipped D12 cap applies below 430 px of height.

## 3. Control feel (t543u)

### 3.1 Today's path (E1)

| Step | Where | Behavior |
|---|---|---|
| Press a skill button | `touch.js:26-41` | Arms a skill drag (`armSkill`, `skill-drag.js`) holding `this.lastAuto`, the last auto-fire sample. A second skill press while one is armed is ignored (`touch.js:29`) |
| Lift | `touch.js:184-193` | Queues a release; keeps the auto-fire body only if `g.held.finger === this.aimFinger` (`:190`), that is, only if the aim finger is still down |
| Next render | `input.js:284-326` | `resolveSkill` gives a one-step aim override; `skillStep.restore` puts the ordinary sight back after one simulation step (`consumedStep`) |
| Movement and self families | `skill-drag.js:50` | No aim override; the simulation uses `input.mx/mz` |
| Movement dodges in the simulation | `raid.js:1885-1888`, `skill-movement.js:20` | Move vector if its length > 0.1, else the facing; the facing is set from the aim every step (`raid.js:1740`) |
| Lunge (Blade S) | `skills.js:258` | Along the facing (the aim); Cross Step uses the move vector |
| Chain Step (Offset Reader S) | `field-skills.js:400-402` | `input.skillDodgeDir` if set, else the move vector; touch sets `skillDodgeDir` to the drag or sight bearing (`skill-drag.js:94`) |
| Quick tap of pick and ground skills | `skill-drag.js:56-58` | The held body if one survived the lift rule; else the sight bearing at full range; an empty pick suppresses the press |
| Quick tap of direction skills (Piercing Line, Barrage) | `skill-drag.js:58` (`family!=='direction'`) | Always the sight bearing; the held body is never used |

### 3.2 What is wrong, attributed

| ID | Symptom a player meets | Cause | Grade |
|---|---|---|---|
| F1 | A dodge waits for the finger to lift | All S kits are skill-drag triggers; the cast is queued on `pointerup` | E1 |
| F2 | Let go of the stick and dodge: the operator dashes toward the enemy being shot | Fallback is the facing, and the facing follows the aim | E1 |
| F3 | Chain Step ignores the stick on touch | Family "direction" sets `skillDodgeDir` from the sight; its own text says movement | E1 |
| F4 | A quick skill tap goes along an old bearing past the enemy | Pick and ground skills drop the held body when the aim finger lifts first, which is the normal two-thumb order; direction skills never use it | E1, pinned by `test/skill-drag.test.js:88` |
| F5 | A tap on a pick skill with no body under the bearing does nothing, silently | `empty` suppresses the press (`skill-drag.js`, `test/skill-drag.test.js:73`) and nothing is shown | E1 |

### 3.3 Recommended input → simulation mapping (touch only; desktop, mouse and pad unchanged)

| S kit (class) | Press | Direction, in order |
|---|---|---|
| Slip Step (Seamwright), Tactical Roll (Rifleman), Tactical Hop (Summoner), Acid Slide (Toxic Handler), **Chain Step (Offset Reader)** | **Casts on press** (F-D1). No drag, no Cancel (D13 already said no drag for movement dodges) | 1. Live movement stick if its length ≥ 0.12 (the stick dead zone). 2. The last stick direction if the left thumb lifted ≤ 200 ms ago (F-D2). 3. The facing, as today. Backsight still reverses Chain Step in the simulation |
| Lunge Dash (Blade) | Arms as today; a quick tap (< 180 ms, ≤ 12 px) casts on release; a drag still aims and can cancel | Quick tap: 1. live stick (≥ 0.12); 2. stick within 200 ms; 3. the seek target (3.4) if it is within 6 m plus its 1.4 m radius; 4. the facing. Drag: the drag bearing, as today. Cross Step keeps its own movement rule (F-D4) |

How: for the movement dodges the input layer gives the dodge step a one-step override of `s.mx/s.mz` (stick or remembered stick), restored after the step exactly as `skillStep.restore` restores the sight today. During the dash `p.dash` owns travel, so one step of overridden movement has no other effect. **Lunge is different:** without Cross Step it dashes along `aimDir(p)`, the facing (`skills.js:258`, `skill-movement.js:3`), so its override is a one-step `aimX/aimZ` (player position + 6 m along the chosen direction), restored the same way; that turns `p.face` for that one step (`raid.js:1740`), exactly as a quick cast does today. Nothing in `src/sim` changes. Chain Step moves from `direction` to `movement` in `skill-families.js`, which also removes its `skillDodgeDir` override. **Backsight** (the Offset Reader tree rule "Dash straight back from your aim instead of along your movement", `field-skills.js:401-402`) keeps its own rule: it never reads the stick, and touch does not change that.

### 3.4 Skill auto-seek and auto-place (F-D5 to F-D8)

**Scope.** A *quick tap* (not aimed: lifted before 180 ms and within 12 px of touchdown, today's threshold, `skill-drag.js:14`) of a **pick**, **ground** or **direction** skill picks a target by rule. A *drag* stays exact and manual, with its preview and Cancel. **Self** and **manual** skills are unchanged. The override lasts one simulation step (the existing `skillStep.restore`); it never moves the camera, the shoulder yaw or pitch, or the tactical bearing `touch.direction`. **D1 is unchanged:** auto-fire still only presses M1. Seek is a separate rule for a deliberate skill tap and needs John to amend doc 04 line 31 ("The player sets the bearing") for touch quick taps.

**Eligible body** (the auto-fire filter, reused): `raid.isTarget(e)` (never a civilian, a disguised or suspicious body, a patient or a fleeing figure), visible from chest height (`raid.seesBody`), same level or aloft under D8, on screen, and within the skill's own range (`params.range`, or `distance` for dashes; Latchcut keeps its on-screen fan reach).

**Priority** (F-D6):
1. The body auto-fire held most recently, if **≤ 600 ms** passed between the aim finger's lift and the skill finger's press, and it is still eligible. Implementation: when the aim finger ends (`endField('aim')`) while auto-fire holds a body, store `touch.recentAuto = {target, liftedAt}`; `armSkill` reads it (it is not cleared by the skill press, unlike `lastAuto` at `touch.js:37`, and it does not depend on auto-fire running while a drag is armed, `input.js:285`). This fixes F4: the bracket survives the thumb's trip from the aim zone to the button. Today's rule (finger still down) is the 0 ms special case.
2. Otherwise the nearest eligible body within **±35°** of the current sight bearing.
3. Otherwise the nearest eligible body in range.
4. Ties: smaller angle to the bearing, then distance, then lower `id` (deterministic for tests).

**Per family:**

| Family (behaviors) | With a target | With none |
|---|---|---|
| pick (Latchcut, Plague Burst) | Aim at the target's position and height (`aimPick` = id) | As today the press is not sent, but the button flashes "No target" for 400 ms (F5) |
| direction (Piercing Line, Suppressive Barrage) | Bearing to the target; for Barrage, to the cluster centre (below) | The sight bearing at full range, as today |
| ground: Wither Cloud (r 4.5, range 16), Fuse Tack (r 5.2, range 7), Switchyard Flight (opening r 7, range 22) | **Densest cluster** (F-D7): for each eligible body *c* in range, count eligible bodies within the skill radius of *c* (clamped to range); take the maximum, tie-break as above; place at *c* | As today |
| ground: Deploy Sentry (range 12) | Toward the densest cluster at **half its distance**, at least 3 m (trial), then `sentrySite` as today. A gun dropped into the crowd is a gift to the crowd | As today |

**Shoulder view** (F-D8): the camera is the aim. A quick tap uses the centre pick if it is eligible; otherwise seek only among bodies whose screen point is within 12% of the viewport width of the centre; otherwise the current centre ray. The camera never turns.

**Camera.** The shoulder camera reads `c.yaw` and `c.pitch`, which seek never writes. The **tactical** camera is different: its target leans 12% toward `input.aimX/aimZ` with no smoothing (`src/render/scene.js:773-774`), and `updateCamera` receives the same `sim` object that carries the one-step override. A seek override could therefore jolt the camera target by up to about 12% of the aim change for one frame (about 2 m for a 16 m swing). Today's drag and quick casts already do this for one frame; seek would make it larger and more frequent. MF7 therefore has input also write the ordinary sight as `s.viewAimX/viewAimZ`, and `scene.updateCamera` leans toward `viewAimX ?? aimX` (a two-line render change). The D1 guard test asserts that `c.yaw`, `c.pitch`, `touch.direction` and the tactical camera target are unchanged on the override step, and that `s.aimX/aimZ/aimY/aimPick` are restored after `consumedStep`.

**"No target" flash.** The pressed button gets a `refused` class for 400 ms: an amber outline (`--amber`) and a short "No target" label under the face (new key). No sound is added.

**Show it.** The chosen body gets the existing auto-fire bracket for 300 ms after the cast, so the player can see what was chosen. A ground cast shows its footprint for the same 300 ms through `drawSkillRange`.

### 3.5 Edge cases

| Case | Rule |
|---|---|
| No enemies anywhere | Dodges: stick, remembered stick, facing. Skills: today's behavior; the pick family flashes "No target" |
| Several equal targets | Deterministic tie-break (angle, distance, id) |
| The aim finger is still down and holding a body | Priority 1 applies with age 0 (today's behavior) |
| A skill drag is in progress | Seek does not apply; the drag owns the aim. A second skill press is ignored, as today |
| The target dies or turns invalid between press and step | Re-seek on the step that consumes the release; if nothing is left, use the "With none" column |
| Driving, a sheet open, dead, in the air, hidden, channelling or chained | Unchanged: `discardSkills` and the simulation's own refusals apply; the "No target" flash is not shown for a refusal that is not about targeting |
| Cooldown or no resource | Unchanged simulation refusal; the button flashes its existing cooldown state (no new rule) |
| A human-looking body in front of a hostile | Not eligible (`isTarget`); Piercing Line still lights only for what it can reach (`skill-drag.js` `piercingContacts`) |
| A flier aloft | D8: the four ground-projecting classes take the target's height |
| Prologue and tutorial scripts | They read the same input; seek uses `isTarget`, so scripted non-targets stay out |
| Input buffering | **Not added.** A press during cooldown is not stored; buffering belongs to the separate V9b decision (F-D9) |

### 3.6 Tests and gates for feel

- `test/skill-drag.test.js`: change the family expectation for `chainStep` to `movement` (`:34`); replace "quick-cast remembers whether the aim finger was down" (`:88`) with "a body held when the aim finger lifted is the quick-cast target if the skill press comes ≤ 600 ms later; at 601 ms it is not".
- New `test/skill-seek.test.js` (pure `seekTarget` and `clusterPoint`): priority 1 to 3; ±35° boundary; tie-break; never a civilian, disguised, wrong-level or off-screen body; a wall blocks; cluster picks 3 bodies over 1 nearer body; Sentry at half distance and ≥ 3 m; shoulder 12% band; the persistent `touch.direction`, camera yaw and pitch are byte-identical before and after a seek cast (D1 guard).
- New dodge cases: a movement dodge casts on the press step; stick at 0.11 uses the facing, at 0.12 the stick; a remembered direction at 200 ms is used, at 201 ms the facing; Chain Step follows the stick on touch, and with Backsight still dashes straight back from the aim; Lunge quick tap with a stick follows the stick, without one goes to a seek target within 7.4 m, else the facing; desktop Shift and pad paths produce identical `input` objects before and after.
- The tactical camera target is unchanged on any one-step override step (Lunge quick tap in MF6, seek in MF7).
- Must not change: `src/sim` rules, costs, cooldowns, ranges, damage, scores, V1/V2 timing, `test/auto-fire.test.js` (all green), `test/aim.test.js`, `test/touch-zones.test.js`.

## 4. The backpack does not display normally (t544u)

### 4.1 Measured symptoms (E2, six bindings filled)

| Viewport @ scale | Content top above the sheet top (px) | Sheet depth (screens) | Sideways scroll (px) | Columns (px) | Rig inside its column | Status line after a socket tap | Ledger opened (screens) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 844×390 @100% | 260 | 1.89 | – | 414 / 345 | yes | on screen | 4.39 |
| 844×390 @125% | 364 | 2.31 | – | 328 / 273 | yes | **off screen** | 6.15 |
| 667×375 @100% | 311 | 2.17 | grid 51 | 323 / 270 | **no** (links 279 px in a 270 px column; 9 px into the gap) | on screen | 5.06 |
| 667×375 @125% | 367 | 2.46 | sheet 2,grid 55 | 255 / 213 | **no** | **off screen** | 7.7 |
| 740×360 @100% | 318 | 2.16 | grid 13 | 361 / 301 | yes | **off screen** | 5.21 |
| 740×360 @125% | 374 | 2.57 | grid 25 | 285 / 238 | yes | **off screen** | 7.84 |
| 568×320 @100% | 353 | 2.62 | sheet 40,grid 101 | 273 / 227 | **no** | **off screen** | 6.05 |
| 568×320 @125% | 394 | 2.98 | sheet 36,grid 95 | 215 / 179 | **no** | **off screen** | 7.14 |
| 1180×820 @100% | -72 | 1 | – | 473 / 395 | yes | on screen | 1.94 |
| 1180×820 @125% | -80 | 1.07 | – | 450 / 375 | yes | on screen | 2.38 |

(From `receipt-bag-d04e63f3.json`. "Content top above the sheet top" is the sheet's top edge minus the top of `.bagMain`; at rest on the tablet the content sits 72 to 80 px *below* the sheet top, under the title, so a phone value of 260 means about 330 px scrolled. The cause check measured `scrollTop` 329 at 844×390.) No control is under 44 px and no text is under 12 px: the floors from MC7 hold. What fails is **where** things are.

### 4.2 Causes

| ID | Cause | Evidence |
|---|---|---|
| B1 | `open()` calls `render(true)` and then `restoreFocus()`, which calls `el.focus()` on the first `.piece`. With an empty grid that is a medkit in the pocket row under the 8×8 grid, and focus scrolls the sheet to it (`bag.js:160`, `:176-181`) | Cause check: 329 px plain, 0 px with `preventScroll` (E2) |
| B2 | `.touchUI .rigLinks` asks for six columns of at least 44 px (`style.css:1946`) inside the right column of a 1.2fr / 1fr grid (`:2211`) | 279 px needed vs 227 px at 568×320 (E2) |
| B3 | The whole bag is one scroller holding a grid as tall as the screen (373 to 389 px at 100%, 386 to 409 px at 125%). The touch cell floor is the 44 px `--sheet-target` (`style.css:2073`, `:253`) | Grid 373 to 389 px tall vs 320 to 390 px viewports (E2) |
| B4 | Explanations are appended in flow: `rigStatus` writes the description under the rig (`accessories.js:43`); the recipe ledger is an inline `<details>` whose `readScroll` cap is removed on touch (`style.css:2069-2072`) | 176-character status off-screen at 6 of 8 phone rows; ledger 4.4 to 7.8 screens (E2) |
| B5 | Names in 44 px sockets wrap anywhere (`.bindPiece` column flex, inherited `overflow-wrap`) | "Trigge r Cam" at 568×320 (screenshot) |
| B6 | The gate that should have caught B1 and B2 does not look: `tools/binding-layout-check.mjs:45` measures touch landscape only at 844×390 (plus a portrait row behind the gate) and asserts `scrollTop === 0` only for desktop (`:91`) | Source (E1) |

### 4.3 Recommended fix: two steps

**Step 1, the bug fix (MF1, small, can ship alone):**
- B1: open with `focus({ preventScroll: true })` and set the sheet's `scrollTop = 0` on every open. On touch, focus the dialog itself rather than the first piece; give a cell or piece focus only when the last input was keyboard or pad (`padNav` / not `touchUI`). Later focus moves may scroll as they do today.
- B2: under `.touchUI` only, when the rig column is narrower than six sockets need (6 × 44 + 5 × 3 = 279 px; use a container query at 280 px), lay the rig out as **two rows of three bindings** (bindings 1–3, then 4–6), each binding still a sensor socket over an effector socket. That needs 3 × 44 + 2 × 3 = 138 px. Desktop and tablet columns (345 to 469 px in the receipt) never switch.
- B5: socket names on one or two lines with `overflow-wrap: normal; hyphens: none; -webkit-line-clamp: 2` and an ellipsis; the full name lives in the inspect card (section 8).
- B6: `binding-layout-check.mjs` adds 568×320, 667×375 and 740×360 at 100% and 125%, asserts `openedAt === 0` on touch, and asserts that no rig element extends past the sheet's right edge.

**Step 2, a phone-landscape bag (MF2), for touch when the viewport height is ≤ 500 CSS px.** Desktop and tablets keep today's two columns.

```
┌ CARRIED · 12/64 cells · 3.4 kg · 4.6 m/s ───── [Pack][Rig][Nearby 3] ─ [Close] ┐  44 px header, sticky
│ ┌ grid frame (pans; 44 px cells) ┐ │ Rig: 2 rows × 3 bindings, or 1 row × 6 when it fits │
│ │                                │ │ [Recipes] [Remove]      (open floating panels)      │
│ │                                │ │ one live line: "Choose a marked socket · 8 s pause" │
│ └────────────────────────────────┘ │                                                      │
│ [Rotate][Drop][Sort][Sell]  Value 340 · pockets ▣▣□□□□□□                                   │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

- **Two panes at ≥ 700 CSS px of width** (844, 740): the left pane is the pack; the right pane has **tabs** Rig | Nearby. **One pane with three tabs below 700** (667, 568): Pack | Rig | Nearby (B-D1).
- **The sheet itself never scrolls.** The grid frame is the only scroller in the Pack pane and pans on both axes (B-D2: cells stay 44 px). During a drag, a 24 px band at each frame edge auto-pans by 6 px a frame. A tap-then-tap move works with manual panning. A pane list (Nearby) may scroll; that is its one scroller.
- **Tools and pockets.** On two panes, one 44 px strip under the grid holds Rotate, Drop, Auto-sort, Sell when legal, the carried value and the medkit pockets. On one pane, the tools stay in that strip and the pockets stand in a two-wide column beside the grid frame.
- **Nothing explanatory is written in flow.** The selected piece's facts (`bagInfo`), a socket's description, a recipe and a removal consequence open the floating inspect card (section 8). The long help paragraph (`bagNote`) becomes a one-line hint shown on the first open of a raid, then hidden behind a 44 px "?" in the header.
- **Opening tab:** the last tab used this raid; the Rig tab when the HUD Bag button shows its badge (section 7).

Height check at 844×390: 370 px inside the safe insets, minus the 44 px header, minus the 44 px tool strip, leaves a 282 px frame for a 373 px 8×8 grid: the frame pans 91 px vertically and nothing else moves. At 568×320 the one-pane Pack tab puts the pockets in a two-wide column beside the grid frame (373 + 96 px fits in 548 px), so only the tool strip sits below it and the frame keeps 212 px: an 8×8 grid pans 161 px; a 16×16 grid pans on both axes.

### 4.4 File map (bag)

| File | Step | Change |
|---|---|---|
| `src/ui/bag.js` | 1, 2 | `open()` focus and scroll rule; tab state; edge auto-pan in `move()`; `bagHtml` header and strip markup; `bagInfo` and `bagNote` moved to the card and hint |
| `src/ui/accessories.js` | 1, 2 | `rigLinks` markup unchanged except a row class; `rigStatus` returns one line without the description; `recipeLedger` and `discardControls` become buttons that open panels |
| `src/ui/style.css` | 1, 2 | Narrow rig rows; name clamp; phone-landscape bag grid (`#invModal` under `.touchUI` and `(max-height: 500px)`); grid frame scroller |
| `index.html` | 2 | None expected (the bag body is generated) |
| `tools/binding-layout-check.mjs` | 1 | New viewports and assertions (B6) |
| `tools/mobile-probe.mjs` | 2 | Bag rows: fill the rig as in `measure-bag.mjs` |
| `test/accessory-rig.test.js`, `test/raid-bag.test.js` | 1, 2 | Keep green; extend: `rigStatus` has no description; Back still unwinds selection then sheet |

### 4.5 Gates (bag)

- Step 1: open position 0 px at every touch viewport and scale; all 12 sockets and Remove pass the centre hit test after `scrollIntoView` (today's check). Step 2: the same hit test with no scroll on two panes, or after one press of the Rig tab on one pane.
- No element past the sheet's right edge; no sideways scroll of the sheet; at most one scroller per pane.
- Sheet depth 1.0 (Step 2) at 844×390, 740×360, 667×375 and 568×320, at 100% and 125%.
- The existing B2 assertions in `binding-layout-check.mjs` (12 sockets, ≥ 44 px, copy lines, order) still pass; desktop 1920×1080 and 1280×720 rows unchanged.

## 5. Scroll comfort (t548u)

### 5.1 Measured depth on this tip (E2, `tools/mobile-probe.mjs`, unmodified)

Screens = scroll height ÷ visible height of the surface's main scroller; ↔ = also scrolls sideways.

| Surface | 844x390 | 740x360 | 667x375 | 568x320 | 568x320 @150% (eff. 125%) | tab 1024x768 |
| --- | --- | --- | --- | --- | --- | --- |
| bag | 1.9 | 2.2 ↔ | 2.2 ↔ | 2.6 ↔ | 3.0 ↔ | 1.0 |
| stall | 2.1 | 2.5 | 2.3 | 4.4 | 6.2 | 1.0 |
| pause | 1.3 | 1.4 | 1.3 | 1.6 | 1.9 | 1.0 |
| pause:Guide | 1.5 | 1.7 | 1.6 | 1.9 | 2.3 | 1.0 |
| pause:SETTINGS | 1.9 | 2.0 | 1.9 | 2.3 | 2.7 | 1.0 |
| pause:GRAPHICS | 2.7 | 2.9 | 2.8 | 4.6 | 5.2 | 1.3 |
| pause:COMBAT | 1.8 | 2.0 | 1.9 | 2.8 | 3.2 | 1.0 |
| map | 3.0 | 4.2 | 4.3 | 6.1 | 7.6 | 1.2 |
| offer | 1.0 | 1.0 | 1.0 | 1.1 | 1.6 | 1.0 |
| range-setup | 2.0 | 2.1 | 2.1 | 2.8 | 2.8 | 1.0 |
| bestiary | 2.9 | 3.2 | 3.0 | 3.6 | 3.6 | 1.5 |
| station:barracks | 1.8 | 2.6 | 2.5 | 3.4 | 4.4 | 1.2 |
| station:armory | 2.3 | 2.6 | 2.4 | 2.9 | 3.6 | 1.1 |
| station:quartermaster | 2.6 | 2.9 | 2.8 | 3.3 | 4.0 | 1.3 |
| station:elevator | 4.3 | 9.1 | 8.2 | 8.8 | 9.5 | 2.2 |
| station:liaison | 3.0 | 3.8 | 4.0 | 6.6 | 16.7 | 1.4 |
| station:dispatch | 1.7 | 2.8 | 2.0 | 4.5 | 7.6 | 2.0 |
| barracks-tree | 7.6 | 13.4 | 13.2 | 16.0 | 19.7 | 3.4 |
| debrief | 1.0 | 1.1 | 1.1 | 1.3 | 1.7 | 1.0 |
| lift-confirm | 1.0 | 1.1 | 1.1 | 1.5 | 2.0 | 1.0 |

The title, offered choice, debrief, cutscene, chapter, prologue and end cards, ward return and lift choice are at or near 1.0 and are not scheduled.

### 5.2 Operational rules (touch landscape)

- **S1. Open at the top.** A sheet, pane or tab opens with its scroller at 0. Initial focus uses `preventScroll`. Only a later focus move by keyboard or pad may scroll, and only its own pane.
- **S2. Depth budget.** At phone-landscape heights (≤ 500 CSS px) and an effective scale ≤ 125%: each primary pane ≤ 1.0 screen; a whole sheet ≤ 1.25 screens; anything more goes behind a tab or into the floating inspect card. Named exceptions at ≤ 1.5 (S-D1): the Graphics pane, the map side pane, range setup, the bestiary, the hub stations and the lift. The barracks tree is recorded and waits for its own layout sheet. A long list (contracts, steps, stash, filters) may be the one scroller of its pane, provided each row is one 44 px line.
- **S3. No explanation under an item.** On touch no description, consequence or recipe text is appended in flow under the thing it explains. It opens in the floating card (section 8). A `<details>` that expands more than two lines of text under a control is replaced by a tab or the card.
- **S4. List-detail for long rows.** A row is name + one value + one action. The detail (a contract's terms, a lift step's checklist, a stash piece's facts) opens beside the list on two panes, or in the card.
- **S5. Two lines at most in a cell.** Any cell text on touch is clamped to two lines with an ellipsis, and the full text is in the card.
- **S6. Primary action always visible** (MC7 rule 6, kept).

### 5.3 Per-surface plan (targets for 844×390 and 568×320 at 100% and 125%)

| Surface | Now (844 / 568 @100%) | Approach | Target | Package |
|---|---|---|---|---|
| Bag | 1.9 / 2.6 ↔ | Section 4 | 1.0 | MF1, MF2 |
| Margin Clerk stall | 2.1 / 4.4 | One-line offer rows with a price; terms in the card; sticky Close | ≤ 1.25 | MF8 |
| Pause root and panes | 1.3–2.7 / 1.6–4.6 | The pane list becomes a left rail of tabs; Graphics (`.pauseRack` 1.5 / 3.1 screens) splits into two columns of switch rows; Guide tables stay a Read pane (an S2 exception: reading) | ≤ 1.25 (Graphics ≤ 1.5) | MF8 |
| Map side pane | 3.0 / 6.1 | Filters become a grid of 44 px chips; quests stay a tab; marker legend in the card | ≤ 1.5 | MF8 (after the separate map-zoom package lands, to avoid collisions) |
| Range setup, bestiary | 2.0–2.9 / 2.8–3.6 | List-detail | ≤ 1.5 | MF9 |
| Hub stations: liaison (rows 0.4–1.1 screens each at 568), quartermaster (stash box 1.9–2.4), armory, barracks, dispatch | 1.7–3.0 / 2.9–6.6 | List-detail; contract and stash rows to one line; terms in the card | ≤ 1.5 | MF9 |
| Lift (elevator) | 4.3 / 8.8 | Step strip with one step per page (MC8 started this); checklist in the card | ≤ 1.5 | MF9 |
| Barracks tree | 7.6 / 16.0 | Needs its own layout sheet first (a tree is spatial; tabs per branch and a node card are the starting idea) | Recorded, not scheduled | MF9 waits for a sheet |

In-raid surfaces come first (bag, stall, pause, map pane) because they cost the player time while the raid runs. Hub surfaces follow.

## 6. Short trigger and effector copy (t549u / t550u)

### 6.1 The rule, made operational

- **Trigger (sensor):** `<cause> → +<points>`. Only the event that charges it and how many points it gives. Nothing about how points are spent, caps per second, links or what the points do.
- **Effector:** `<points> points → <effect>`. Only what one fire costs and what it does: shape, count, size, duration and the one number that defines the effect. Damage magnitude is left out because it is set by the cost (every effector pays the same value per point, `accessory-effects.js` `resolve`).
- **Numbers are level 1 and class-neutral.** The inspect card (section 8) adds the live multiplier line for the owned piece: level scale and class affinity, for example "Lv 2 · this class ×1.25 → ×1.53".
- **Weight-based sensors** (Bore Tap, Charge Tap, Apex Tap, the hit part of Slip Coil) show the number for the current class's main hit of that slot (C-D2): `{n}` = base × `WEIGHTS[skill name]`, the value of a first hit on an ordinary body (`accessory-combat.js` also applies ×0.5 and ×0.25 to the second and third body from the same source in a step, ×1.5 on big bodies and ×0.4 on copies). Without a raid (for example in the Practice Range journal) they read "+18 × skill weight". Slip Coil's "S hit" clause is hidden for a class whose S has no hit (Rifleman, Summoner, Seamwright, Offset Reader; Toxic Handler's pool Venom is shown as its own number only if John wants it).
- **What leaves the copy** (C-D3): "derived included", Kill Tally's 20% link, Scan Comb's own hit on scanned bodies, token caps, "a refire refreshes it". Of these, only Scan Comb's hit and Kill Tally's link change play; the inspect card shows them as one "Also:" line. The rest is in Practice Range numbers.
- **Not a full X-I18N pass.** English only. Each short string is a new English source key; in the implement package they go to `src/ui/pending-keys.js` under a new "X-MOBILE-FOLLOWUP-1 short copy" block and into the `TODO(codex)` i18n list. `src/i18n/zh-CN.js` is not edited here. In the implement package it is edited only if John accepts C-D6, and then only for these description keys. Otherwise `test/i18n.test.js` ("literal messages have Chinese translations") will stay red until Codex translates. MF3 then reports that one test as **WAIVED** (reason: translation routed to Codex / X-I18N; the key list attached; owner X-I18N), never as PASS, and every other test must pass. No ZH draft is given: the project routes translation to Codex.

### 6.2 Triggers (sensors): the 20 on this tip and the stock trickle

| Sensor (trigger) | Current EN on tip | Shortened EN | Chars now → short |
| --- | --- | --- | --- |
| Trigger Cam `trigger_cam` | M1 press succeeds: 18. | **M1 cast → +18 points** | 22 → 20 |
| Bore Tap `bore_tap` | M1 deals damage, derived included: 18 × weight. | **M1 hit → +{n} points** | 47 → 20 |
| Breech Relay `breech_relay` | M2 press succeeds: 30/s elapsed, 40–240. | **M2 cast → +30 points per second since the last (40–240)** | 40 → 55 |
| Charge Tap `charge_tap` | M2 deals damage, derived included: 24 × weight. | **M2 hit → +{n} points** | 47 → 20 |
| Apex Switch `apex_switch` | R press succeeds: 30/s elapsed, 300–900. | **R cast → +30 points per second since the last (300–900)** | 40 → 55 |
| Apex Tap `apex_tap` | R deals damage, derived included: 30 × weight. | **R hit → +{n} points** | 46 → 19 |
| Slip Coil `slip_coil` | S press succeeds, or S deals damage: 30/s elapsed, 60–240; damage 20 × weight. | **S cast → +30 points per second since the last (60–240); S hit → +{n}** | 78 → 68 |
| Scan Comb `scan_comb` | Scan completes: 350 + 30 per legal target, 8 at most. | **Scan → +350 points, +30 per target (8 max)** | 53 → 42 |
| Strike Plate `strike_plate` | A hit lands on the player: 40 + 8 per 1% max HP, 20% at most. | **Take a hit → +40 points, +8 per 1% max HP (20% max)** | 61 → 51 |
| Bleed Gauge `bleed_gauge` | Lose health to damage or drain (voluntary costs excluded): 14 per 1% max HP. | **Lose HP → +14 points per 1% max HP** | 76 → 34 |
| Mend Gauge `mend_gauge` | HP is actually recovered: 14 per 1% max HP. | **Heal → +14 points per 1% max HP** | 43 → 31 |
| Ward Meter `ward_meter` | Shield is gained: 14 per 1% max HP. | **Gain shield → +14 points per 1% max HP** | 35 → 38 |
| Dose Latch `dose_latch` | Medkit used: 900. | **Use a medkit → +900 points** | 17 → 26 |
| Near Miss `near_miss` | Clean dodge: 260. | **Clean dodge → +260 points** | 17 → 25 |
| Stride Counter `stride_counter` | Distance walked: 6.5 per m. | **Walk → +6.5 points per m** | 27 → 24 |
| Surge Rail `surge_rail` | Dash or sprint displacement: 40 + 10 per m. | **Dash or sprint → +40 points, +10 per m** | 43 → 38 |
| Still Anchor `still_anchor` | Still for at least 0.5 s: 45 per s. | **Stand still 0.5 s → +45 points per second** | 35 → 41 |
| Quiet Ear `quiet_ear` | Unhurt for at least 3 s: 30 per s. | **Unhurt for 3 s → +30 points per second** | 34 → 38 |
| Kill Tally `kill_tally` | Skill kill: 18 points, quadrupled for elites. An effector kill can link 20% of its spent points. | **Skill kill → +18 points (elite ×4)** | 96 → 34 |
| Salvage Loop `salvage_loop` | XP shard picked up: 24. | **XP shard picked up → +24 points** | 23 → 31 |
| Stock Trickle `stock_trickle` (empty sensor socket) | An effector without a sensor receives 10 points per engaged second. | **No sensor → +10 points per second in combat** | 67 → 43 |

Weight-based numbers for `{n}` at level 1 (E1, `WEIGHTS` × base; the main hit of each slot):

| Class | M1 hit (Bore Tap, base 18) | M2 hit (Charge Tap, base 24) | R hit (Apex Tap, base 30) | S hit (Slip Coil, base 20) |
|---|---|---|---|---|
| Rifleman | Burst Rifle 0.35 → +6.3 | Piercing Line 1.5 → +36 | Suppressive Barrage 0.35 → +10.5 | Tactical Roll: no hit |
| Blade | Three-Strike Combo 1 → +18 | Latchcut 0.5 → +12 | Shearwake 0.5 → +15 | Lunge Dash 1 → +20 |
| Summoner | Marker Grenade 0.8 → +14.4 | Deploy Sentry 0.2 → +4.8 | Switchyard Flight 1.5 → +45 | Tactical Hop: no hit |
| Toxic Handler | Toxic Spit 0.65 → +11.7 | Wither Cloud 0.15 → +3.6 | Plague Burst 0.12 → +3.6 | Acid Slide: pool Venom only |
| Seamwright | Seam Thrust 1 → +18 | Fuse Tack 0.75 → +18 | Pattern Double thrust 0.5 → +15 | Slip Step: no hit |
| Offset Reader | Tracer Index 1.2 → +21.6 | Offset Break 1 → +24 | Stake pulse 0.75 → +22.5 | Chain Step: no hit |

A slot's secondary sources (Suppression burst, Venom rupture, Fuse Tack link and others) also charge these sensors at their own weights; the copy names the main hit only.

Totals: 880 → 710 characters in total (19% shorter); longest 96 → 68.

### 6.3 Effectors: the 22 on this tip and the stock needle

| Effector | Current EN on tip | Shortened EN | Chars now → short |
| --- | --- | --- | --- |
| Needle Driver `needle_driver` (10) | One fast needle | **10 points → one fast needle** | 15 → 27 |
| Arc Splitter `arc_splitter` (25) | Lightning: primary 70%, then up to 3 others within 7 m at 40% each (190% in all) | **25 points → lightning that jumps to up to 3 more within 7 m** | 80 → 59 |
| Splash Jacket `splash_jacket` (30) | Burst of 2.5 m: 50% to each body, up to 4 | **30 points → 2.5 m burst at the hit, up to 4 bodies** | 41 → 50 |
| Burn Thread `burn_thread` (40) | 130% over about 4 s, held as a pool on the target | **40 points → burns the target for 4 s** | 49 → 36 |
| Pellet Fan `pellet_fan` (45) | 7 pellets in a 40° cone, 20% each | **45 points → 7-pellet cone** | 33 → 25 |
| Frag Lobber `frag_lobber` (60) | Thrown grenade, 0.45 s flight, 2.5 m: 40% each, up to 5 | **60 points → grenade with a 2.5 m blast, up to 5 bodies** | 55 → 54 |
| Pulse Ring `pulse_ring` (70) | Ring from the player, 5 m: 33% each, up to 6 | **70 points → 5 m ring around you, up to 6 bodies** | 44 → 47 |
| Orbit Saws `orbit_saws` (80) | 3 blades circle the player, paying a 160% pool over 5 s; each body is cut at most once per 0.5 s | **80 points → 3 saws circle you for 5 s** | 96 → 37 |
| Seeker Rack `seeker_rack` (90) | 3 homing missiles, 40% each, different targets when possible | **90 points → 3 homing missiles** | 60 → 29 |
| Shock Lance `shock_lance` (120) | Piercing line of 14 m: 100% to the first body, 50% to each of the next two | **120 points → 14 m piercing lance** | 74 → 32 |
| Plate Cutter `plate_cutter` (50) | Armor break: +6% damage taken, 3 stacks, 8 s; further fires only refresh | **50 points → armor break: +6% damage taken for 8 s (3 stacks)** | 72 → 60 |
| Weak Signal `weak_signal` (60) | Target deals 12% less damage for 4 s | **60 points → target deals 12% less damage for 4 s** | 36 → 48 |
| Frost Vent `frost_vent` (70) | 4.5 m, 35% slow for 2 s | **70 points → 4.5 m frost: 35% slow for 2 s** | 23 → 41 |
| Stall Pin `stall_pin` (100) | 0.6 s stun; the same body cannot be stunned again for 4 s; bosses take a 20% slow instead | **100 points → 0.6 s stun (bosses: 20% slow)** | 89 → 42 |
| Drag Hook `drag_hook` (110) | Pulls up to 3 bodies by up to 4 m; only movable bodies | **110 points → pulls up to 3 bodies up to 4 m** | 54 → 43 |
| Mend Draw `mend_draw` (50) | Restores 1% of maximum health, scaled by piece level and enemy strength | **50 points → heals 1% max HP** | 71 → 27 |
| Ward Cell `ward_cell` (60) | Gain a 5 s shield worth 1.8% of maximum health, scaled by level and enemy strength. Stacks up to 40% of maximum health. | **60 points → 5 s shield of 1.8% max HP** | 119 → 37 |
| Thorn Shell `thorn_shell` (70) | A pool that lasts 6 s after the last fire. Each attacker takes 35% of what remains, 4 hits at most per fire. It does not pay out over time like the others | **70 points → attackers take thorn damage for 6 s** | 154 → 47 |
| Cloak Film `cloak_film` (100) | 25% damage reduction for 1.5 s; a refire refreshes it | **100 points → 25% less damage taken for 1.5 s** | 53 → 44 |
| Cadence Spring `cadence_spring` (40) | +10% attack speed for 4 s; a refire refreshes it | **40 points → +10% attack speed for 4 s** | 48 → 37 |
| Crit Lattice `crit_lattice` (40) | +8 crit chance for 4 s; a refire refreshes it | **40 points → +8 crit chance for 4 s** | 45 → 34 |
| Coolant Spine `coolant_spine` (60) | −0.4 s on the longest running skill cooldown, at most 1 s removed per real second | **60 points → −0.4 s on your longest cooldown** | 81 → 43 |
| Stock Needle `stock_needle` (empty effector socket) | A sensor without an effector fires a half-strength needle. | **10 points → half-strength needle (no effector)** | 58 → 46 |

Totals: 1392 → 899 characters in total (35% shorter); longest 154 → 60.

### 6.4 Advanced pairs (recommended, beyond the binding rule; C-D4)

An Assembled pair costs 80% of its effector and adds one verb. t550u does not name them, but they sit in the same ledger and draft cards, so the same brevity is recommended. The card header already shows the pieces and the cost.

| Advanced pair | Pieces | Current EN on tip | Recommended short EN | Chars |
| --- | --- | --- | --- | --- |
| Cage Current `cage_current` | Strike Plate + Arc Splitter | The arc starts at the attacker and returns to the player, with 4 m of knockback to movable bodies at the end | **Arc starts at the attacker, returns to you, knocks back 4 m** | 108 → 59 |
| Cold Bus `cold_bus` | Scan Comb + Frost Vent | Every scanned body vents its own frost | **Every scanned body vents its own frost** | 38 → 38 |
| Shatter Veil `shatter_veil` | Quiet Ear + Ward Cell | The raid tags the latest effector shield. If the shield breaks while that tag is live, it bursts for 5 m | **A breaking shield bursts for 5 m** | 104 → 32 |
| Tow Line `tow_line` | Stride Counter + Drag Hook | The hook drags bodies along the player's walking direction | **The hook drags bodies along your walk** | 58 → 37 |
| Residual Grid `residual_grid` | Charge Tap + Frag Lobber | Each grenade leaves a 2 s field at the M2 hit point | **Each grenade leaves a 2 s field at the M2 hit** | 51 → 45 |
| Banked Pulse `banked_pulse` | Mend Gauge + Pulse Ring | The ring widens with the amount healed, from 5 to 8 m | **The ring grows with healing, 5–8 m** | 53 → 34 |
| Open Interval `open_interval` | Slip Coil + Plate Cutter | Passing through bodies during S applies the break to each | **Bodies you pass through during S get armor break** | 57 → 48 |
| Second Cycle `second_cycle` | Apex Switch + Coolant Spine | Pressing R also refunds 25% of every other skill's remaining cooldown, once per press. Points above that spend as ordinary fires, which the 1 s per second limit mostly wastes, so this pair is worth more to a class with short cooldowns than its points suggest | **R press: refunds 25% of other cooldowns, once** | 258 → 45 |
| Kiln Shell `kiln_shell` | Bore Tap + Burn Thread | A burning body that dies passes its remaining burn to one neighbor | **A burning body that dies passes its burn on** | 66 → 43 |
| Clear Band `clear_band` | Still Anchor + Shock Lance | The lance grows by 4 m for each second spent still, up to 26 m. 3 s in total is enough, firing does not reset it, and the length is read when the lance fires. It resets after 2 s of movement, so it is never permanent | **Lance +4 m per second standing still (26 m max)** | 216 → 47 |
| Orrery `orrery` | Surge Rail + Orbit Saws | Dashing throws the blades forward, then they return | **Dashing throws the saws forward and back** | 51 → 40 |
| Last Call `last_call` | Bleed Gauge + Mend Draw | Below 30% HP, the next fire is doubled; at most once per 8 s | **Below 30% HP the next fire is doubled (once per 8 s)** | 60 → 52 |

Totals: 1120 → 520 characters in total (54% shorter); longest 258 → 59.

### 6.5 Where the copy is shown (file map)

| Surface | Today | After |
|---|---|---|
| Draft card body, `hud.js:109-119` `draftView` | Sensor description + effector description + landing line | Sensor short + effector short + landing line (two short lines, at most 128 characters instead of up to 250) |
| Draft "first pick" | Description + starter line | Short + starter line |
| Bag rig status, `accessories.js:43` | Place prompt, stats and the description under the rig | One line (prompt or partner and pause); the description moves to the card |
| Recipe ledger, `accessories.js:83` | Every recipe's long text inline | A Recipes button; each recipe row opens the card with its short line |
| Item toast, `hud.js:487` | Name + long `desc` in `<small>` | Name + short |
| Draft "Accessories" details, `hud.js:558` | Full rig grid in an expanding `<details>` | A read-only one-line rig strip; tap or hover a binding to open the card |
| Data, `src/sim/accessory-data.js` | `desc` | `desc` replaced by the short string (one source of truth); weight sensors take a `{n}` template and a `weightBase` |
| Keys, `src/ui/pending-keys.js` | – | The new English keys, plus the "No target" flash and the Bag button label |
| `hud.js:95` | "Menu / Bag to choose pieces" | "Bag to choose pieces" once the HUD button exists (new key) |

Tests: `test/accessory-synthesis.test.js:96` (asserts the recipe `desc` in HTML) and `test/accessory-art.test.js:28` follow the data; `test/i18n.test.js` lists the keys (see C-D6); a new check asserts every sensor string matches `/^.+ → \+/` and every effector string `/^\d+ points → /`, with the effector cost equal to the data `cost`.

## 7. A direct Bag button on the HUD (t551u)

- **Touch.** A 44×44 Bag button in the top band, directly **left of Menu**: 4 px gap, same top. Measured on this tip (E2): at every viewport, in the seeded explore raid with six bindings, the slot overlaps no visible HUD element and lies above the aim zone's top edge (`aimTop` = bottom of Menu and minimap), so it takes no press away from aiming or moving (receipt `field.candidate`). Transient top-band items (boss bar, banners, the chapter card) were not present in that state; MF5 must re-check them. Today the bag is Menu → Bag in the pause sheet: two taps, and the field disappears behind Pause between them (`main.js:862`).
- **Desktop.** The same button, 32×32 with a [Tab] key hint, left of the minimap ring (H-D3). Tab is unchanged. The desktop bag already shows the rig beside the pack, so Tab or the button lands on it. For a direct adjustment from the field, pressing Tab while a strip hover card is showing opens the bag with that binding's socket focused (lifted on Enter), and the strip card says so in its last line ("[Tab] adjust").
- **Availability** equals Tab's: shown when `hud.layout.bag` is true; hidden in the hub, under `controlsBlocked`, and during an offered choice (`toggleBag` refuses a choice today, `main.js:506-508`). Whether it should also hide while driving is left to MF5 to measure (the drive controls share the right side).
- **Badge and direct rig entry** (H-D2). A 10 px dot shows when the rig changed since the bag was last opened (a new piece or level, a recipe ready, a binding lock ended). Opening with the dot goes straight to the Rig tab; otherwise the last tab used this raid. That makes trigger and effector adjustment one tap from the field.
- **Coverage effect, recorded and not waived.** The button adds 1,936 px²: +0.59 points of coverage at 844×390, +0.73 at 740×360, +0.77 at 667×375, +1.07 at 568×320 and +0.20 at 1180×820. With six bindings shown the settled field already measures 18.34%, 21.98%, 23.77% and 28.44% at those four phone sizes (100% scale) and 32.40% at 568×320 at 125% (E2). So the **occupied accessory strip exceedance at 568×320 stays open, recorded, not waived**, and the button raises it to about 29.5%. MF5 must report its own before and after numbers.

## 8. Inspect: PC hover and the mobile floating card (t551u / t552u)

**One card, two ways to open it.** A new pure module `src/ui/inspect-card.js` builds the card and places it. The card has at most five lines and no scroller:

1. Icon, name, "Sensor"/"Effector"/"Assembled", level
2. The short copy (section 6)
3. For an owned piece: "Binding 2 · with Arc Splitter" and the live stats (`K.bindingStats`)
4. The multiplier line: "Lv 2 · this class ×1.25 → ×1.53"
5. "Also:" (Scan Comb, Kill Tally) or the recipe it completes ("Recipe: Kiln Shell with Burn Thread · 3/4")

Width ≤ 280 CSS px (≤ viewport − 16), text ≥ 12 px after scale.

**Placement** (pure `placeCard(anchor, size, safeRect, avoid[])`): try above the anchor, then below, then right, then left; clamp along the cross axis into the safe rect; reject a side that leaves the safe rect on its main axis or covers the anchor or any `avoid` rect; if none fits, take the least overlap with `avoid`, never covering the anchor. This also fixes today's `showTip`, which places a tall tip at `max(8, top − h − 10)` and so covers its anchor near the top edge (`hud.js:220`).

| Input | Opens on | Rule | Closes on |
|---|---|---|---|
| Mouse (PC) | Hover on a rig socket, a draft card's pieces, a recipe row, a strip cell, a bag piece | 300 ms dwell in sheets (I-D1). On the field strip: **450 ms** dwell computed by hit-testing the strip rectangles on `mousemove` (the strip keeps `pointer-events: none`, `style.css:1910`, so clicks still fire the weapon), only with no mouse button held and never under pointer lock | Pointer leaves (120 ms grace), a click, Esc |
| Keyboard or pad | Focus on any of the above | Immediate, the same card | Focus leaves, Back |
| Touch (bag) | Tap a rig socket | Selects (lifts) it as today **and** shows the card. The `avoid` set is the socket row of the *same side* (sensors or effectors), which holds every marked destination (I-D3). On two panes the card lands over the pack pane; on one pane (the Rig tab below 700 px) it may cover the other side's row and the action buttons, never the destinations. With the full-width one-pane rig as one row of six bindings (548 px fits six 85 px bindings), the pane at 568×320 has 256 px: 114 px of rig, 44 px of actions and about 98 px left for the card | Selection ends (placed, cancelled, refused), the 44 px ×, a tap outside, Back |
| Touch (anywhere inspectable) | Long press ≥ 400 ms without moving 8 px: a socket, a recipe row, a draft card, a bag piece, the read-only draft rig strip | Card only, no selection; the press does not also take a draft card (I-D2) | Lift, then a tap outside, ×, Back |

What leaves the flow: the description in `rigStatus`; the inline recipe ledger; the removal consequence lines (`discardControls`), which become a small confirm panel with the same lines and Confirm and Cancel buttons; the bag's `bagInfo` line; and the draft panel's expanding rig. The HUD charge strip on touch stays non-interactive in the field: it straddles the movement zone (x 324 to 520 of 844 at the bottom), and making it tappable would take stick presses. Touch players inspect bindings through the Bag button's Rig tab.

**Tests:** `test/inspect-card.test.js` (placement: all four sides, clamping, avoid rects, never covering the anchor; content: five lines at most, the short copy, live stats for an owned piece); `test/accessory-rig.test.js` keeps "mouse, drag, keyboard and gamepad settle identically" and adds "a socket tap shows the card and leaves all marked destinations unoccluded"; a probe row asserts the card lies inside the safe rect at all four phone sizes.

## 9. Decisions for John (recommended defaults)

| ID | Question | Recommendation |
|---|---|---|
| F-D1 | Movement dodges cast on press instead of release on touch? | Yes |
| F-D2 | Dodge direction without a live stick | The last stick direction within 200 ms, then the facing |
| F-D3 | Chain Step follows the movement stick on touch, as its text says? | Yes (moves to the movement family) |
| F-D4 | Lunge quick tap | Stick, then remembered stick, then a seek target within 7.4 m, then the facing; drag unchanged |
| F-D5 | Allow skill quick-tap auto-seek and auto-place on touch, amending doc 04 line 31 for touch quick taps only? D1 stays binding | Yes |
| F-D6 | Seek priority and memory | The recent auto-fire body (≤ 600 ms), then ±35° of the bearing, then the nearest |
| F-D7 | Ground placement | Densest cluster; Sentry at half the distance, ≥ 3 m |
| F-D8 | Shoulder-view seek | Centre pick, else within 12% of the width from the centre; never turn the camera |
| F-D9 | Add an input buffer for refused presses? | No; it belongs to V9b |
| B-D1 | Phone-landscape bag: two panes from 700 px, three tabs below | Yes |
| B-D2 | Pack cells on phones: keep 44 px and pan the grid, or shrink to fit? | Keep 44 px and pan |
| B-D3 | Bag opening: top, no focus scroll; touch focuses the dialog | Yes |
| C-D1 | Copy format "cause → +N points" and "N points → effect" | Yes |
| C-D2 | Weight sensors show the current class's number | Yes |
| C-D3 | Drop non-format clauses from the copy; keep "Also:" in the card for Scan Comb and Kill Tally | Yes |
| C-D4 | Shorten the 12 Assembled pairs the same way | Yes |
| C-D5 | Replace the long `desc` strings rather than keep both | Replace |
| C-D6 | In the copy package, add zh-CN entries for these description keys only, or leave `test/i18n.test.js` red for Codex? | Leave it to Codex (project rule); list the keys |
| H-D1 | Touch Bag button left of Menu, 44 px; coverage effect recorded | Yes |
| H-D2 | Badge and opening on the Rig tab when the rig changed | Yes |
| H-D3 | Also a desktop Bag button with a [Tab] hint | Yes |
| I-D1 | PC hover dwell: 300 ms in sheets, 450 ms on the field strip without pointer events | Yes |
| I-D2 | Mobile: a tap selects and shows the card; a long press shows the card only | Yes |
| I-D3 | The card never covers the swap destinations | Yes |
| S-D1 | Depth budget on phones: pane ≤ 1.0, sheet ≤ 1.25 screens; named exceptions at ≤ 1.5: the Graphics pane, the map side pane, range setup, the bestiary, the hub stations and the lift; the barracks tree recorded, pending its own layout sheet | Yes |

## 10. Packages for official Astra (small, separate, tests first)

Order: **MF0 → MF1 → MF3 → MF4 → MF2 → MF5 → MF6 → MF7 → MF8 → MF9.** MF1 is the t544u bug fix and can go first on its own. MF6 and MF7 do not depend on the UI packages and can run in parallel with them. Each package ends with the probe and the full suite. English source strings only; new keys go to `src/ui/pending-keys.js` and the TODO(codex) list.

| Package | Files | Tests first | Must not change | Waits for |
|---|---|---|---|---|
| **MF0** Probe | `tools/mobile-probe.mjs` (fill the rig; bag open position; card and button checks), port `measure-bag.mjs` | None in the suite (tool); the receipt equals this package's numbers within 1 px | Any `src/` file | – |
| **MF1** Bag bug fix | `src/ui/bag.js` (`open`, `restoreFocus`), `src/ui/style.css` (narrow rig rows, name clamp), `tools/binding-layout-check.mjs` | Open position 0 at all touch rows; no element past the right edge at 568×320 and 667×375 @125%; 12 sockets hit | Desktop bag, keyboard and pad order, `test/accessory-rig.test.js` | B-D3 for the touch focus target; the `preventScroll` half is a plain bug fix and can ship without it |
| **MF3** Short copy | `src/sim/accessory-data.js`, `src/ui/hud.js` (`draftView`, item toast, `:95`), `src/ui/accessories.js` (`rigStatus`, ledger), `src/ui/pending-keys.js` | Format regex and cost check; `{n}` per class from `WEIGHTS`; the two short lines of every draft card, with `{n}` filled and the landing line and tags excluded, ≤ 130 visible characters (the worst pair today is the Blade's Slip Coil with Plate Cutter at 128); `test/i18n.test.js` red is reported WAIVED with its key list unless C-D6 says otherwise | Effect numbers, costs, gains (the copy must match `accessory-effects.js`) | C-D1 to C-D6 |
| **MF4** Inspect card | New `src/ui/inspect-card.js`; `src/ui/hud.js` (`showTip` via `placeCard`; strip hover hit test); `src/ui/bag.js`; `src/ui/accessories.js` (ledger and remove as panels); `src/ui/style.css` | `test/inspect-card.test.js`; destinations unoccluded; long press does not take a draft card | Strip `pointer-events: none`; firing under the strip; Back order | I-D1 to I-D3, MF3 |
| **MF2** Phone-landscape bag | `src/ui/bag.js`, `src/ui/style.css`, `tools/binding-layout-check.mjs` | Depth 1.0, one scroller per pane, edge auto-pan, tab memory, Back unwinds selection, then tab, then sheet | Desktop and tablet bag; grid semantics (`test/raid-bag.test.js`) | B-D1, B-D2, MF1, MF4 |
| **MF5** HUD Bag button | `index.html`, `src/ui/hud.js`, `src/main.js` (handler and badge), `src/ui/style.css`, `tools/layout-probe.js` (instrument list) | Availability states; no overlap; above the aim zone; coverage before and after recorded; badge opens Rig | Menu, minimap, aim zone, `test/hud-modes.test.js` | H-D1 to H-D3, MF2 |
| **MF6** Dodge feel | `src/ui/touch.js` (press-cast for the movement family), `src/ui/input.js` (one-step `mx/mz` override, 200 ms memory, Lunge's one-step aim, and `viewAimX/Z`), `src/render/scene.js` (camera lean reads `viewAimX ?? aimX`; see 3.4 "Camera"), `src/ui/skill-families.js` (Chain Step) | Section 3.6 dodge cases; desktop and pad input identical | `src/sim`, D13, `test/auto-fire.test.js` | F-D1 to F-D4 |
| **MF7** Skill seek | New `src/ui/skill-seek.js` (pure); `src/ui/skill-drag.js` (`resolveSkill` quick path); `src/ui/touch.js` (600 ms memory); `src/ui/input.js` (reuses MF6's `viewAimX/Z`); HUD bracket for 300 ms; docs 04 and 33 amended | `test/skill-seek.test.js`; D1 guard (camera and bearing unchanged); `test/skill-drag.test.js` updates | `src/sim`, auto-fire, drag behavior and Cancel, V1/V2 timing | F-D5 to F-D8 |
| **MF8** In-raid scroll | `src/ui/style.css`, small markup in `index.html` (pause rail), `src/ui/hud.js` (stall rows), `src/sim/clerk.js` read-only | Probe: stall ≤ 1.25, pause panes ≤ 1.25 (Graphics ≤ 1.5), map pane ≤ 1.5 at the four phone sizes | Desktop sheets; pad focus order | S-D1; the map pane waits for the map-zoom package |
| **MF9** Hub scroll | `src/ui/hub.js`, `src/ui/style.css` per station | Probe per station ≤ 1.5 | Hub economy and flows | S-D1; the barracks tree needs its own layout sheet |

## 11. Personas (layer 2; **hypothesis**, not player evidence)

| Persona | For whom it works | By how much (from measured or computed deltas; the felt effect is hypothesis) |
|---|---|---|
| Mei, plays mobile MOBAs daily, 844×390 phone | Quick-tap seek and press-cast dodges match her habits | Dodge without waiting for the lift; quick casts that today go along an old bearing take a body when one was held in the last 600 ms or is within ±35° |
| Ravi, new to mobile shooters, 667×375 | The Bag button and the card | Bag in 1 tap instead of 2; the bag opens at its top instead of about 380 px down; descriptions in a card instead of 2.2 screens of sheet |
| Lena, small phone, 568×320 | The bug fix and tabs | Sixth binding visible; no sideways sheet scroll (−40 px); depth 2.6 → 1.0 (target); but the field budget gets worse by 1.07 points (recorded) |
| Tom, PC mouse player | Hover cards | Descriptions without clicking; the strip hover never blocks a shot; nothing changes in his bag layout |
| Ana, rebinds mid-raid | Rig tab, badge and short copy | One tap from the field to the rig when it changed; each effector line ≤ 60 characters; destinations never covered by the card |

Who it may not work for: a player who expects a quick tap to go exactly along the bearing (the drag keeps that), and a player who wants the whole 16×16 pack on one phone screen (B-D2 keeps 44 px cells and pans).

## 12. Evidence grades and what remains PENDING

- **E2 (machine):** every bag and surface number in sections 1, 4, 5 and 7, from the two receipts on `d04e63f3`.
- **E1 (source):** every input-path and copy statement with a file:line.
- **E0:** every recommendation, trial number (200 ms, 600 ms, ±35°, 12%, 3 m, 300 and 450 ms, 400 ms long press, 24 px auto-pan band) and persona row.
- **PENDING human and device:** thumb comfort of press-cast dodges; whether seek feels like help or theft; long-press discoverability; card legibility over a moving scene; the Bag button's reach beside the notch; iOS Safari (toolbars, `dvh`, safe areas, the long-press callout, which must be suppressed with `-webkit-touch-callout: none` on inspectables); Android gesture navigation near the top band. No E3 or E4 exists, and none is claimed.
- **Recorded, not waived:** the occupied accessory strip exceedance at 568×320 (28.44% at 100%, 32.40% at 125%), +1.07 points with the Bag button.

## 13. Provenance and limits

Method references only: the public, general patterns of current mobile action games including 王者荣耀 (Honor of Kings) and 原神 (Genshin Impact): a quick tap of a skill picks a nearby enemy, a drag aims exactly, a dodge goes where the movement stick points and otherwise forward, an item's details appear in a floating panel next to it. Nothing else was taken: no story, prose, art, icon, UI chrome, layout, coordinate, number or expressive structure. Every number above comes from this project's code, parameters and measurements. No Unreal Engine source, Theatre.js, `esc.html` or third-party asset was opened or added. The probe launch code is adapted from this repository's `tools/mobile-probe.mjs`.

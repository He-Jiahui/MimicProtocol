# REPORT X-HILL-1: relief and a dense, irregular forest on the prologue hill

Branch `claude/mimic-xhill1-t408u-20261201`, worktree `/Users/johnhe/Documents/git/worktrees/mimic-xhill1-t408u-20261201`.
Parent tip `66833e34454bf092a9abcbc1f703b11552eeec2c`. Local only: not pushed, not merged, no PR. Local `main` is still
`474dceff18e4dd48375caf560eefd10f9e227b94`, and `claude/mimic-xint1-t390u-20261201` is still at the parent tip.

This follows John's t408u note: from a high camera the hill read as a smooth sheet, with the forest in sparse rectangular clumps on bare ground.

## Result in one paragraph

The hill now has relief off the route:
- knolls, long swells, east-west folds across the flanks, small lumps, and a gully that runs north-east from W2 toward the city;
- the flanks fall away to either side;
- the relief spans 26 m from -11.5 m to +14.9 m (it was -7.4 m to +8.8 m).

The forest covers the whole hill:
- it is a random scatter whose spacing, age and card mix change from stand to stand;
- it has a ragged outer margin, two open meadows round the cabins, and low growth only under P-C2's long-lens sight lines and the two kept views;
- each canopy's tone and lighting follow the ground's slope, so the relief shows through the trees from above;
- far from the route the mist banks lie lower, so the forest stands out of them instead of drowning.

What does not change:
- the route's floors, the teaching flats, the 9 m rise, every anchor and the crown rule are bit-for-bit the same;
- the worst p99 frame time is 10.9 ms (10.6 ms before), against a 16.7 ms budget, so I did not thin the outer belt.

## Counts (seed 20261201)

| | before (parent tip) | after |
|---|---:|---:|
| trees, total | 1,379 | **4,422** |
| trees within 12 m of the playable edge | 814 | 833 |
| trees 12–30 m | 565 | 934 |
| trees past 30 m | 0 | **2,655** |
| of which saplings (4–9 m) | 167 | 736 |
| specimens / arch trees | 20 / 7 | 20 / 7 (unchanged) |
| shrubs | 1,877 | 2,107 (36 of them meadow brush) |
| grass tufts | 8,354 | 8,354 |
| belt ground per tree (≤ 12 m) | about 10 m² | 9.6 m² |
| crowns covering plantable ground | n/a | 99.6% of 37,445 m² |
| canopy tops past 30 m (ground + tree), lowest to highest | n/a | -5.7 m to 28.5 m (std 6.4 m) |
| off-route drawn ground (≥ 25 m from the route) | -7.4 to 8.8 m | **-11.5 to 14.9 m** |
| world generation (Node) | 96 ms | 158 ms |

`plantForest` reports `dense` / `thin` / `outer` by planting band. Above, trees are counted by distance from the playable edge, so the arch, specimen and sapling trees fall into their own distance bands.

## How the relief was added (`src/sim/prologue-world.js`)

- `relief(x, z)` is laid over the existing `hillside()` and made of:
  - two swells (44 m and 17 m);
  - a ridged fold field stretched east-west (70 × 19 m), so crests and gullies run across the slope and grow with distance from the route's axis;
  - 7 m lumps;
  - seven authored knolls (4–8 m);
  - the W2 gully (10 m deep, opening 22–75 m out along bearing 0.9);
  - a fall of 3.5 m on the far flanks.
- It fades in from 3 m to 25 m from the playable edge, through the same `distanceTo` field the route blur already uses. The route, its flats and the ground just beside them keep PR-F3's shape.
- `reliefKeep()` also fades the relief out within 12–28 m of each cabin and 6–20 m of P-C2's two sight lines. The cabin sections lie where PR-F4 set them, and the cut cameras' eyes are exactly as before (west eye 7.84 m, east eye 1.37 m, checked against the parent tip).
- Blocked cells are clamped to [-11.5, 23.5] m, inside the widened mist encode range. Only 5 cells reach the clamp.
- No `slope()` bands, terraces, planes or ramp/stair marks: `w.planes` is still `[]`, and no cell is RAMP or STAIR.

## How regularity was broken (`src/sim/prologue-forest.js`)

- **No grid.**
  - Before: two jittered grids (2.45 m and 4.2 m).
  - After: darts on a 1.1 m jittered lattice, shuffled, then taken band by band (dense, thin, outer).
  - A dart is kept only if no trunk stands within its stand's spacing: 1.6–2.5 m in the dense belt, 2.0–3.2 m in the thin belt, 2.0–3.5 m in the outer forest.
  - A 4 m spatial hash replaces the old O(n²) crowding check.
  - The new test checks that trunks do not line up on either old pitch.
- **Stands.** Slow noise fields set three things per stand, each varying over 15–40 m:
  - age: young growth with saplings and low trees, up to old stands with the tallest;
  - spacing;
  - broad-crown share: 12–82%.
  - On top of that, 5% of trees are emergents, 3 m taller.
  - The test requires stand mean heights to differ by > 3 m and broad-crown shares by > 0.3.
- **Ragged edges.**
  - Crown clearance from the route wanders between 0.15 m and 3.15 m, so the canopy edge over a clearing is not a ruled line.
  - The outer forest stops 4–40 m inside the sheet's edge, along a two-scale noise margin.
- **Meadows** of about 19 m radius, with ragged rims, round the two cabins (DESIGN 7.3, "more open ground"): brush near the rim and the odd young tree.
- **Kept views and sight lines** carry only low growth, under each eye's line:
  - Before: no tree at all in the views; the bare wedge read as a cleared strip from above.
  - After: in a view (W2, pad north) or within 8.5 m of a P-C2 sight line, saplings may stand only if the top stays 1.2 m under the view line or 1 m (plus 6 cm per metre) under the sight line. 254 such trees stand in the views.
- **Canopy shading.**
  - Each tree's tone is computed from crest/hollow (the ground against a 12 m ring) and from how squarely the slope faces the Lantern in the north.
  - The slope gradient goes into the instance's two spare floats (10, 11).
  - `render/vegetation.js` tilts the canopy normal by it. Districts write 0 there, so nothing else changes.
- **Mist banks** (`render/mist-banks.js`):
  - from 30 to 60 m out, bank tops sink to 0.4 of their height;
  - the encode range is widened to -12..24 m for the new relief, and the march ceiling is raised from 26 m to 30 m;
  - `look.mistMul` is not touched, density and sigma are unchanged, and the first 6 m of a full bank behind the playable edge is as before.

## What did not change (checked)

- **Route floors:** all 5,157 playable cells have the same floor values as the parent tip (hash-compared), and `w.prologueData` (anchors, gates, the fallen-tree gap, the rock cut, the pockets, the pad, the wrecks) serializes identically.
- **Teaching flats** stay level at their floors: hollow 0, glade 5, clearing and pockets 6, east ground 6, pad 9, trunk 4.5. The existing PR-F3 test asserts this unchanged.
- **9 m hatch-to-pad rise, no step over `STEP` (2 units, 0.5 m), no drop cell:** asserted by the unchanged PR-F3 test; `w.drop` has no non-zero cell.
- **Crown rule:** the unchanged tests "no crown over a playable cell except the three arches" and "a scripted walk of the route in the tactical view is never under a crown outside the arches" pass with 4,422 crowns. The 13 tactical walk frames (`desktop/probes-walk/w01–w13`) show the operator clear of canopy.
- **Twenty belt probes** (PR-F3 `p01–p20`, re-run): every one still faces brush and trunks.
- `w.look` / `prologueLook()` and H2 are not touched.
- No change to `src/i18n/`; no new display keys.

## Frame time (headless Chrome, WebGPU/Metal, 1600×900, `game.tick` plus `onSubmittedWorkDone`, 120 frames)

| view | before p50 / p99 (ms) | after p50 / p99 (ms) | instances before → after |
|---|---|---|---|
| a01 aerial over the hill from the south | 5.4 / 7.9 | 7.0 / 10.0 | 6,374 → 9,235 |
| a02 aerial from the P-C2 shot 1 position | 4.7 / 7.3 | 5.9 / 8.2 | 6,374 → 9,235 |
| g01 god view over the glade | 4.1 / 5.9 | 4.5 / 7.2 | 10,626 → 13,826 |
| g02 god view over the clearing | 4.1 / 5.7 | 4.6 / 7.0 | 9,584 → 12,700 |
| f01 hatch, up the trail | 5.5 / 8.0 | 6.2 / 7.8 | 6,374 → 9,235 |
| f02 W2, north | 8.3 / 10.6 | 8.9 / **10.9** | 6,985 → 9,429 |
| f03 W2, tactical | 4.8 / 7.5 | 5.9 / 8.5 | 8,803 → 11,937 |
| f04 clearing, tactical | 4.7 / 6.3 | 5.5 / 7.6 | 10,771 → 13,917 |
| f05 pad, north | 6.5 / 8.8 | 7.1 / 8.7 | 4,489 → 5,793 |
| f06 hillside, west | 6.7 / 9.7 | 7.9 / 10.0 | 5,503 → 7,650 |

- Worst p99: 10.9 ms after, 10.6 ms before (PR-F3 recorded 10.2 ms), against a 16.7 ms budget. No thinning was needed.
- The game's own on-screen counter in the cutscene frames reads 16.7 ms only because it is vsync-capped at 60 fps.

## Tests

- **Full `npm test`:** 978 tests, 978 pass, 0 fail, 0 skipped, 0 cancelled. That is 975 inherited plus 3 net new. i18n tests are green, and `src/i18n/zh-CN.js` is not edited.
- **`test/prologue-forest.test.js`:**
  - **Replaced:** "the belts are dense, … nothing past 30 m". Old values: about 1,379 trees, about 1,877 shrubs, no plant past 30 m. New: "very dense, on the budget of 7.4 inside 30 m, on over the whole hill past it":
    - ≤ 12 m band: at least 800 trees;
    - 12–30 m band: at least 500;
    - outer band: at least 2,000, and at least 2,400 trees past 30 m;
    - at least 4,000 trees and 1,800 shrubs in total;
    - belt ground per tree under 10.5 m²;
    - heights 4–16 m;
    - plants inside the sheet: at least `FOREST.edge[0]` (4 m) from the edge past 30 m, at least 1 m inside it.
  - **Replaced:** "no tree in the kept views". New: "the two kept views hold nothing over the eye line": every tree in a view stays under its cap and is no taller than 9 m, and more than 100 low trees stand there. PR-F3's edge brush is still allowed, as before.
  - **New:** "from the air, a broken canopy over closed ground, stand by stand, never a grid".
  - **New:** "P-C2 sees each cabin over low growth only, and the cabins lie in open ground". The eyes are checked to match `CUTS`.
- **`test/prologue-world.test.js`:** new test "from the air the hill has relief, rises, folds and hollows, off the route":
  - span over 20 m at ≥ 25 m from the route;
  - every 30 m off-route square has a range of at least 2 m (348 squares);
  - flank north-south runs of 40 m have a range of at least 3 m in more than 80% of runs;
  - all heights inside the mist encode range.
- **Unchanged and passing:** every existing terrain test, including the 9 m rise, STEP and drop, flats, rolling rows, drawn-ground-meets-floor, no planes, the crown rule and the tactical walk. No unrelated test was weakened.

## Shots (`shots-x-hill-1/` in the handoff)

- `t408u-reference-aerial.jpg`: John's t408u still, copied for comparison.
- `desktop/before/` and `desktop/after/`: the same 27 jobs (`jobs-main.json`):
  - aerials `a01–a05`;
  - P-C3-style god views `g01–g04`;
  - trail and belt ground views: `f01`, `f02`, `f06`, `f07`, `f09`, `f10`, `f12`, `f17`, `f18`, `f19`;
  - teaching flats: `f13` hollow, `f14` glade, `f15` clearing, `f16` pad, plus `f03`/`f04` tactical;
  - `f11` wide.
  - `log.txt` in each folder has the timings.
- `desktop/before-cine/` and `desktop/after-cine/`: the real P-C1 → P-C2 cutscene, one frame every 2 s:
  - `cine-014` is P-C2 shot 1, the same view as the t408u still;
  - `cine-022` and `cine-026` are the two long-lens cabin cuts.
- `desktop/probes-walk/`: the twenty PR-F3 belt probes and 13 tactical walk frames.
- `touch/after/`: six views at 844×390, DPR 2 (aerials, god view, trail, belt, clearing).
- Drivers: `live.mjs` (`ROOT`, `STAGE`, `TOUCH` env) and `cine.mjs`.

### Before/after against the t408u still

- **t408u / before (`desktop/before-cine/cine-014.jpg`, identical framing):**
  - a cross of trees about 30 m wide along the route, with straight outer edges;
  - flat blue-grey mist sea and bare ground on all sides;
  - the two cabins sitting on empty ground;
  - the ground reads as a smooth sheet.
- **After (`desktop/after-cine/cine-014.jpg`, `desktop/after/a01`, `a02`):**
  - the forest reaches the edge of the sheet, with a ragged margin;
  - the canopy rises and falls, with lit crests and slopes facing the Lantern and darker hollows and gullies;
  - stands of different height and texture;
  - the cabins sit in small meadows that open out of the trees;
  - the W2 gully reads as a fold in the hill toward the city.
- **What still reads as a straight edge:** the playable teaching spaces themselves (the clearing with the teammates' camp, the glade). These are level, open playable ground that the crown rule must keep clear of canopy (7.4), so their outline is the route's outline and was not changed.

## Files touched

- `src/sim/prologue-world.js`: relief, its fade near the cabins and sight lines, ground clamp.
- `src/sim/prologue-forest.js`: the planter rewrite, meadows, sight and view caps, canopy tone and slope.
- `src/render/mist-banks.js`: lower banks far out, wider encode range, march ceiling raised to 30 m.
- `src/render/vegetation.js`: canopy normal follows the slope floats (one line, zero effect in districts).
- `test/prologue-forest.test.js`, `test/prologue-world.test.js`.
- Not touched: `src/i18n/*`, `look-profile.js`, DESIGN.md, ALLOC.md, REPORT-PR-F3.md, REPORT-X-INT-1.md, JOHN-SCRIPT*, and every earlier REPORT or IMPLEMENT-PROMPT file.

## Leftovers (recorded, not fixed)

- **Named X-INT-1 leftovers**, all left as they are:
  - west-pocket third rescue blast / "group in front";
  - hatch-in-hull: visible again in the touch `f01` frame, where the camera sits inside the armory hull;
  - PR-F5 rain from high cameras: rain streaks in the god views and `cine-034`;
  - PR-O5 replay end-card;
  - hub Annex checklist.
  - None of their files was edited. The terrain and planting edits do not touch the hatch, hull, rain or pocket code.
- **Red/brown vignette** at the frame edges of some ground shots (`f02`, `f06`, `f09`, probes): it is also in the before frames, so it comes from the harness or game state (operator HP/vignette with the clock frozen), not from this change.
- **P-C1 frame `cine-012`** (a dark disc filling the frame) is the falling hull passing the camera in the authored cutscene. It is the same in the before run.
- **Five off-route cells** reach the low ground clamp (-11.5 m), on the far east and west flanks. They sit under the outer mist and forest and are not visible as a flat.

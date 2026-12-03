# Report: X-ITEM-RUNES-1 (MB-192, t469u to t479u)

**Status: design delivered, with open findings.** Design only. Not reviewed by a human. No play test exists.

- **Branch and starting tip:** `claude/mimic-item-runes-t469u-20261202`, `756d4bc1abaf0d6420b77e0ad8486657ed050eda`.
- **Design document:** `DESIGN-X-ITEM-RUNES-1.md` in the worktree; copied to this handoff folder under the same name.
- **Not done:** no code, icons, tests or HUD widgets. No Astra session started. `src/i18n/zh-CN.js` not edited. No merge, push or pull request. No new i18n keys.

## What the design says

1. Goals and non-goals, with the evidence for why the system changes.
2. Every hit carries an explicit origin, so derived attacks (traps, sentries, Venom, stake pulses, copies) count for the skill that caused them.
3. 20 sensors, with fixed, value, elapsed and time-based charge, a context for each event, and the bot-measured charge per class.
4. 22 effectors, a 200% area budget per fire, targeting rules and a fallback.
5. Six sensor slots and six effector slots, one to one, with stock partners, a paired first card, an 8-second swap cost, and 12 level-4+ locked advanced pairs.
6. Formulas, class affinity, caps, links, catch-up, growth against monster HP, a flood bound and a frequent-against-rare example.
7. Combat strip and item screen: charge bar, `×N` fires, remaining percent.
8. Scan damage, 3-second and 0.5-second conditions, a feedback ladder and synergies.
9. Migration: one cut, no parallel system, with every old piece mapped and five passives retired.
10. Open questions for John (8) and a build order, icon plan, test list and data layout for Astra.
11. Hard metrics, four hard checks, five personas (hypothesis) and waivers.
12. Sources.

## Evidence, by kind

| Kind | What |
|---|---|
| Bot, measured | 24 raids for damage and item share; 48 runs for sensor charge per class |
| Model, paper | 2,000 drafts per profile for growth; a 30-minute flood for the cap |
| Independent review | One other agent, three read-only passes. It found 6 blocking faults, then 1 more, then none |
| Human | **None.** Waived for this handoff because nothing exists to play |

## Findings still open

- **Growth, early:** at minute 2 the 40% and 60% pace profiles are 2–11% behind monster HP. From minute 5 every median is ahead, 1.03 at the lowest in arrival order.
- **Growth, weakest tenth:** the weakest tenth of simulated 40%-pace drafts stays behind, down to 0.65 at 30 minutes in arrival order.
- **Catch-up flattens extra picks** (MAJOR). 16, 24 and 41 random picks give a median of 33, 34 and 45 levels. This is question 8 for John.
- **Empty growth nodes: FAIL** in the independent review, for the reason above and for sensors the bot starved.
- **Not checked:** combat with the new system, HUD area, frame cost, VFX, audio, and the external sources beyond what a fetch tool extracted. Chapter and prologue accessory access was not traced.
- The three text fixes made after the third pass (`thorn_shell`, Clear Band, Assemble) were not retested by the reviewer.

## Sources

Risk of Rain 2 wiki pages (proc coefficient, damage, stacking, difficulty, Runic Lens), Diablo IV patch notes and player threads, Path of Exile and Path of Exile 2 notes, a Guild Wars 2 preview, a WoW RPPM analysis, WCAG 2.3.1, Xbox Accessibility Guidelines 101, 102, 117 and 118, and papers on crowding and subitizing. Full links are in section 12 of the design and in the catalog's `provenance/FIELDNOTES.md`. Ideas only; nothing copied. Community pages are reported, not verified.

## Catalog changes

- New operation leaf `skills/game-design/domains/growth-flow/operations/bind-trigger-effect/` with 12 worked cases (4 worked, 4 losing, 4 transfer). `TREE.md` now counts 20 leaves and 133 cases.
- New practice ledger `skills/game-design/practice/x-item-runes-1/` with probes, results and `REVIEW.md`.
- Updated `MANIFEST.md`, `TREE.md`, growth-flow theory and rules, `FIELDNOTES.md`, `PACKAGES.md`.
- Relative links in the new and changed files resolve. With the final catalog overlaid on a clean export of the tip, the two design-eval test files and the i18n test file passed (21 of 21). The full game test suite was not run.

## Constraints

- Primary checkout `/Users/johnhe/Documents/git/DarkSignal` was only read. It was at the starting tip with `?? .claude/` when last checked.
- Earlier files in this handoff folder were not changed. Only new files were added.
- No other tmux session, sibling worktree or unrelated number was touched. The one withdrawn claim (a 2.0×/1.8× ceiling in `accessory-budget.mjs`) is noted in section 9.

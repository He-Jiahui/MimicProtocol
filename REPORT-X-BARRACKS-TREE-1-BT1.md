# X-BARRACKS-TREE-1 BT1 — model and copy

The existing Barracks now distinguishes skill points that a player spends in a draft from training points that apply immediately. A branch leads with its slot and skill name, followed by its flavor name. A closed gate names the slots to spend in and shows progress (for example, `Opens after M1 + M2: 1/3 points`). An open gate has no explanatory sentence. No layout or navigation work was included.

- Authorization: John t559u, accepted BT-D1–D13; this package implements BT-D3, BT-D4 and BT-D12 under design §8.1.
- Repository: `He-Jiahui/MimicProtocol`, host `Johns-Mac-Mini`, branch `codex/mimic-barracks-tree-bt1-t559u-20261205`.
- Verified clean starting HEAD, `main` and `origin/main`: `14fbc03afc1ead2f0644ee6c17582f0810e03db5`. Local implementation: `6f577b8a450798e08b6bf34dc5fb66cd3d48c638` (direct child). Reviewed code and tests: `579554468e1b40049f0f47c06b4a613a57d075f7` (one-line test follow-up).
- Read-only design: `8933e4fbc00c3fbf6f5175a5eb30eca1786e0627`, `DESIGN-X-BARRACKS-TREE-1.md`, SHA-256 `0e8bb4066f0a6bbc5f1dcecffacecb6cff2d4031700176cad37a52fdf08cc277`. The Git blob and supplied handoff copy matched. The design tip was not merged.

## Changes

`src/ui/barracks-model.js` produces short state lines, full card reasons, glyphs and action availability from `treeTake`. The existing inline cards use the full reasons; the short lines are tested for later use. The model returns translation keys or messages and has no DOM, save or input dependency. `treeReason` retains its validation order and now says which earlier slots open a gate or `No skill points left`.

The current tree and station summary use the new currency names, including the compact station entry. Draft changes appear under `Not applied` and the apply button counts changed nodes. The class tabs, all four branch columns/sections, compiled descriptions, inline buttons, field pattern, training panel and return behavior retain their existing roles. No CSS, profile schema, tree rules, training refusal or translation catalog changed.

## Verification and independent review

**Final full `npm test` at `5795544`: 1,804 tests, 1,803 passed, 1 failed, 0 cancelled, 0 skipped, 0 todo; process exit 1.** The sole failure was `test/i18n.test.js` / `literal messages have Chinese translations`. Its reported key set exactly matched the 52 entries in the waiver. Independent Review: **WAIVED**, solely for these missing translations under BT-D12/§7.3. Every other test passed.

The first two ordinary runs at `6f577b8` each recorded 1,802 passed, 2 failed, exit 1: the translation gate and Chrome's teardown watchdog in the field-layout test. That browser test passed unchanged in isolation. For the next two full `npm test` runs (at `6f577b8`, then `5795544`), `CHROME` pointed to the handoff's `chrome-local-profile.sh`, which moves only the disposable Chrome profile to `/private/tmp`. The real Chrome binary, fixture, assertions and browser exit status were preserved. Both full runs recorded 1,803 passed and the single i18n failure, exit 1. No browser failure is waived. The final receipt is `npm-test-5795544.log` plus `npm-test-5795544.exit`.

U1 covered every node of all six classes at levels 1, 2, 7 and 17 across draft purchases. It checked learned, partial (with and without another point), learnable, swap, missing parent, gate and no-point states against the simulation. U2 compared M2, S and R copy across the branch heading, node reason and simulation; e.g. `0/1 points` is the specified ratio, with no standalone `1 points` count. U10 checked the 28-character English limit, meaningful state glyphs and words, registered keys and retired wording. The current-render tests still exercise draft, refund, swap, apply, reset, immediate training, station return and localization for every class.

The Chinese-screen test permits registered fallback phrases with localized arguments and still rejects unexpected English in existing skill descriptions. All runtime tree refusals and the entire pending block are checked together by the strict literal-message translation test. The comparison still expects zero missing keys; it has no skip or allowlist.

See `REVIEW-X-BARRACKS-TREE-1-BT1.md` for the independent verdict and explicit translation inventory. The handoff also contains the full-suite logs and exit codes, the focused model/render and field-layout receipts, and `pending-keys-bt1.json`.

## Open items

BT2 pages, tabs, cards, class picker, options, training layout and mobile probe thresholds remain open. BT3 board, mode switch, keyboard shortcuts and leave/return behavior remain open. BT4 catalog, V9a, the MF6 0.10 m walk, the 16 Bag overflow samples, occupied accessory strip and MF5 coverage remain outside this package and are not waived. X-I18N owns the missing Chinese translations. Human and physical-device acceptance are PENDING; this package has no E3 or E4 evidence. No merge, push or PR.

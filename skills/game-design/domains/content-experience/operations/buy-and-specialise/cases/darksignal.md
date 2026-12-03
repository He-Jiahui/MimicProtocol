# Land every gain on the verb it changes: DarkSignal cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## A. Draft cards show where you land, not where you are

**Before (D-E1).** Cards show grade, `Lv a → b`, the resulting number, description and link partner. The current number is absent; the 6+6 grid shows names and levels with effects only on hover.
**After (E0).** Same card footprint: `Cooldown 8.0 s → 7.2 s`, beneficiary glyph `R`, track `3/6`. Both numbers from the same function the sim uses. Hovered or focused grid entries show the same pair in the existing detail line.
**Checks:** for every accessory × level, displayed next equals delivered effect after `giveItem`; a no-op level is never offered or is labelled `no change for this class`; cards stay within the reviewed offer geometry.

## B. The rail remembers

**Before (D-E1).** A gained accessory has a receipt and a bag entry. No lasting mark ties it to the skill slot it changed.
**After (E0).** A flat 1-line tick under affected slots (`+1`, `−10%`), static after one ≤ 200 ms entry, removed only when the effect ends. Maximum two per slot; more collapse into the skill detail. No pulse.
**Checks:** affected set equals consumer set for each accessory; settled HUD area stays within the 20% target or records the margin; interrupted entry ends at rest.
**Losing control:** a tick on all five slots for a health item.

## C. Enhance sells a level, not an effect

**Before (D-E1).** `src/ui/hub.js` prints `ENHANCE +n · price`. Each level is +8% base in `src/sim/loot.js`. Equip comparison is already from → to rows; Enhance and Repair are not.
**After (E0).** Reuse `compareHtml` rows: `Damage 41 → 44`, `Condition 25 → 100 · armour ×0.75 → ×1`. At max level the button explains, not only disables.
**Checks:** row equals recomputed gear after a dry-run enhance; price and effect unchanged from tip (no retune).

## D. A wallet that empties itself

**Before (D-E2 under a stubbed test dependency, reader's probe).** Selling the two checklist cases raised cash to 500 and then completion set cash and samples to 0. The warning is on one Relay panel.
**After: undecided. John's open question 4** (should the hub checklist still reset Cash and samples at the end?). X-QUEST-FLOW-1 (`ce7d60e4`) describes its own training accounting and does not decide it. *If* John keeps the reset, state it before the sale on the selling station and the Lift. *If* he removes it, no text is needed. No default is adopted.
**Checks, only if a reset stays:** string present in both states; balance event has one labelled receipt.

## E. Specialisation that steers, stated

**E0 pattern for existing class trees.** On a node that changes later offers or disables another node, add one line: `Steers drafts toward charge` or `Closes: <the named exclusive node>`. Trees already state what they give up; extend the same honesty to offer weighting if and only if the sim has such weighting. If it does not, do not write it.

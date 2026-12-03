# Audit what the game says: DarkSignal cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## A. "E (hold)" in the guide

**Before (D-E1, `index.html` guide table, `src/ui/pad.js` comment).** The table says hold E. `src/sim/interact.js` states that nothing needs a held key, and held E never repeats.
**Status:** stale. **Witness:** hold E through two containers; only the first starts.
**After (E0).** `E · press once` plus a short note that a wait continues in reach. A new English key is needed; leave `src/i18n/zh-CN.js` to X-I18N.
**Checks:** grep for "hold" beside interact verbs returns only the real hold (aim view, for example).

## B. Labels that live in a hidden slot

**Before (D-E1, `src/ui/field-layout.js`).** `camHint`, `credits`, `carry`, `load`, `itemRow`, `xpRow`, `rangeBar` and `rangeCard` are assigned to the on-demand `sheet` slot. Code keeps writing them; in play they are not on screen unless their sheet is open.
**Status:** for each, decide *owner sheet exists* (true) or *no reader* (orphan).
**After (E0).** A table in the layout review: element → sheet that shows it → input that opens it. Worked row to copy (check on your tip): `rangeBar → Pause sheet in range mode → Esc / pad Start → status: true but hard to discover`. No row may be blank. Do not bring them all back to the field.

## C. A bestiary that does not count the chapter

**Before (D-E1).** The codex says monsters are filed on encounter; `watchEncounters` omits `chapter` mode. **Status:** silent exclusion. Repair in [teach-counterplay](../../teach-counterplay/cases/darksignal.md).

## D. Refusals without the number

**Before (D-E1, `src/sim/jobs.js`).** The flare label shows its cost and "(not enough)". It does not show what the player has. **Status:** true but incomplete.
**After (E0).** `Flare 60 Credits · have 38`. The same rule covers every priced offer.

## E. Overhaul exit audit

**E0 requirement for Astra.** Every surface changed by the overhaul ships with its claim table in the implementation REPORT: `claim · consumer · witness test · status`. Merge reviewers reject a blank consumer. The four live packages (quest flow, UI prompt, M1 flash, this one) touch the same strings, so rerun the table after integration, not before.

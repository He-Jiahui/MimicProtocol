# Offer one operation at the thing it acts on: DarkSignal cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## A. The ward post and the far-left plate

**Before (D-E2, `756d4bc1`, 1600×757, beat 1, top-down).** The post is marked superbly: a ring and beam in the world. The operation plate `E · Read the ward post` measured 163×34 px at (10, 626), 13 px type. Its centre is (91.5, 643). Positions read from the screenshot, ±5 px: post (800, 325), operator (800, 370), reticle (800, 450). Distances: **776 px** to the post, 759 px to the operator, 734 px to the reticle. In shoulder view the rectangle is the same; the reticle is at (800, 378), 756 px away.
**Attribution:** edge parking in `src/ui/style.css` (`#hud[data-mode] #prompt`), chosen to keep the centre clear. The central-third rule was read as "no prompt near the action".
**Solved on a sibling branch (D-E2 there, not in this worktree).** X-UI-PROMPT-1 (`1c2bdfc8`) places the plate 20 CSS px from the projected operator or reticle, with device badges and a 44×44 touch target. The "776 px" row above is history. **Original After (E0; acceptance here).** Plate centre ≤ 270 px from post, operator or reticle in both cameras; type meets the 18 px guideline or the package records why not; vitals and rail unmoved.
**Losing control:** moving the whole mission card to the centre "passes" distance and fails CX-16.

## B. A blocked press says nothing

**Before (D-E1).** `src/sim/interact.js` acts only when `shown.ok !== false && pressed`. There is no other branch. A blocked plate is drawn at 60% opacity with its reason in the label; the press itself is silent.
**After (E0).** On a pressed, blocked offer emit one `interactDenied {key, reason, need, have}`. The prompt plate flashes its reason segment once (≤ 150 ms exit, no loop) and adds the shortfall: `Boat · finish the relay job`. Repeat presses within 0.6 s refresh, they do not stack toasts.
**Checks:** world state hash equal before and after; one event per fresh press; held key produces one.

## C. A fine decided by who stood nearer

**Still open after X-UI-PROMPT-1.** At `1c2bdfc8` `src/sim/interact.js` still chooses the nearest offer.

**Before (D-E1).** In beat 4, 13 people stand at least 2.3 m apart while each offer reaches 2.8 m, so offers overlap. Every label is the same "Give directions to the Shelter", `need` is 0 (instant), and directing a mimic adds 30 Cash to the fine, as the task line warns. Selection is nearest, not aimed.
**Why this is a content fault, not difficulty.** The beat asks "who is human?" The player can answer correctly and still be fined for standing between two bodies.
**After (E0).** Same people, reach, fine and facts. The resolver prefers the body nearest the aim ray inside reach; the chosen person gets a thin outline; the prompt leader line ends on that body. Do not number the residents: cast slots are fixed (`resident-0` to `resident-12`) and the mimics always hold the same slots, so a stable number would leak the answer. If two candidates are within 0.3 m and neither is aimed, show "aim at one person" and do not act. This keeps the offer instant and leaves confirm semantics alone.
**Checks:** for each overlapping pair, aiming at either selects it; a mimic ruled out by scan stays out of the offers, as today; a wrong directed choice still fines. **Do not** reduce the fine: that would be a retune standing in for readability.

## D. Confirm already exists; state the stake in it

**Before (D-E1).** Caches, shrines, brokers, boss starts and flares need a second press within 3 s. The armed label repeats the action.
**After (E0).** The armed label states the irreversible part once: `Press again · wakes the Matron`, `Press again · 60 Credits`. Keep 3 s, keep press-once waits, keep reversible progress.
**Checks:** letting 3 s pass changes nothing; the armed text exists for every `confirm` type; a container stays a one-press wait.

## E. Guide contradicts the verb

**Before (D-E1).** `index.html` still says `E (hold)`, while interaction is one press with a continuing wait. Fixed under [audit-promises](../../audit-promises/cases/darksignal.md). An operation prompt must never teach "hold" for a wait type.

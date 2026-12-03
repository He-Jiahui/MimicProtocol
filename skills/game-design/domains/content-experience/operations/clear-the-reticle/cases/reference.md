# Keep information off the aim, not out of sight: reference cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## 1. Six fixed homes

**Event × channel × importance:** steady play × whole HUD × routine.
**Observed (R-E2, 1600×757).** Wallet and map dock top-left (225×199), pressure clock top-centre (344×75), zone sign top-right (128×96), vitals bottom-left (356×88), skills bottom-centre (544×104), item shelf bottom-right (152×64). All are outside the middle third (x 533 to 1067, y 252 to 505).
**Summed rectangles (R-E2 arithmetic, no overlaps among these six):** 44,775 + 25,800 + 12,288 + 31,328 + 56,576 + 9,728 = 180,495 px², **14.9%** of 1,211,200. The help panel (282×79) adds 1.8%. The map dock and shelf grow by up to 10 px and 35 px as values change.
**Transfer:** stable homes by question. Not the positions or art.

## 2. Assistance outside the box

**Event × channel × importance:** ally downed × edge pills × run.
See the [assist pills](../../explain-failure/cases/reference.md): 0 px² in the aim box with two allies down. They sit 31 px above its top edge. This is the proof that "urgent" does not require "central".

## 3. The toast that crept into the aim box (losing case)

**Event × channel × importance:** routine hint × toast lane × routine.
**Observed (R-E2).** One toast: 254×44 px at (673, 238). The box starts at y=252, so 30 px intrude: **7,620 px²** for 3.5 s. With two, the stack reaches y=332 and intrudes 80 px × 256 px = **20,480 px²**. Content was a routine hint.
**Attribution:** the lane has a fixed top and grows downward toward the aim.
**Repair to imitate:** anchor the lane to grow away from the box, cap the count, coalesce repeats.

## 4. The prompt is the exception, and the stall prompt broke it (losing case)

**Event × channel × importance:** upgrade choice × projected plate × build.
The 272×41 px crate prompt is a fair near sentence. The [1866 px stall prompt](../../offer-interaction/cases/reference.md) uses the same exemption for a paragraph. **Rule:** an exemption carries a size limit.

## 5. Details on request, with the world still running

**Event × channel × importance:** inspecting skills × held ledger × routine.
**R-E2 / R-E1.** Holding Tab shows the skill ledger without pausing; hovering shows one skill. **Good:** deliberate, releases at once. **Flaws:** pad has no binding; overflow cannot scroll; the list silently truncates at four rows.
**Transfer:** hold-to-read is an option for short facts. DarkSignal's Pause and Bag remain the owners for long ones.

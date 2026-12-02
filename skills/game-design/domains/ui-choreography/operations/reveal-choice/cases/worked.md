# Cases: Reveal a reward without withholding the choice

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [procedure](../SKILL.md)

These are worked design or review exercises. Existing behavior is identified by source; proposed timings and trial traces are not new game behavior or observed player sessions.

Study trail: John t439u; W3C APG dialog example; practice chest in src/sim/practice.js. [External examples and transfer limits](../../../../../provenance/FIELDNOTES.md).

## 1. Practice chest: take before the glow settles

**Set up.** An interaction opens three offered item cards. Trial: from t=0 focus the first legal card; container fades/slides 8 px over 140 ms. A border glint at 16/32 ms is the only stagger.

**Work it.** Put final hitboxes under the cards from first visibility; animate backdrop/decoration rather than moving actionable geometry away from it. New tap on card 2 at 20 ms accepts once. Remove handlers at commit, let the old panel fade for 90 ms; suppress the opener's held confirm.

**Decide.** Repeat at 0/20/140 ms relative to first visibility and with motion disabled. Each fresh press gives one practice pick and zero shots into the range. A held opener alone gives no item.

## 2. Reset inside the same chest

**Set up.** Choose Reset; the new decision is Confirm reset or Keep everything. Place focus on Keep, render the intact inventory count before any fade. Treat this as replacement content in the existing container.

**Work it.** Do not replay the outer entrance. Crossfade a noninteractive title over 80 ms; both choices work on frame one. At 40 ms choose Keep; compare with a fresh Confirm in a second trial. Use APG's replaced-dialog example to trace focus back to the invoker when it still exists.

**Decide.** Keep changes zero items; Confirm clears once, even if pressed twice 25 ms apart. First post-replacement focus is visible, and no stale underlying card receives the press.

## 3. Interrupted reward

**Set up.** Open a reward with pointer, dismiss at t=45 ms mid-enter, reopen at t=80 ms before an old 120 ms exit would finish. Use a single container lifecycle per open.

**Work it.** Route Back to the active reward until dismissal, then restore the valid invoking control. On reopen, give the new container ownership immediately. Compare with 0 ms reduced-motion path and a pad direction at t=85 ms.

**Decide.** No closing callback hides the newer panel, exactly one focus owner at every boundary, final pad focus follows the new panel. If cancel is forbidden for a specific reward, test its documented refusal instead of discarding the pick.

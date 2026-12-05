# Bag on a phone: the sheet that opens at its own bottom

Measured at `d04e63f3` with [measure-bag.mjs](../../../../../practice/x-mobile-followup-1/measure-bag.mjs) ([receipt](../../../../../practice/x-mobile-followup-1/receipt-bag-d04e63f3.json)); plan in `DESIGN-X-MOBILE-FOLLOWUP-1.md` section 4. Every "After" is E0.

## Case A: the first focus scrolls the sheet

**Trigger.** Touch landscape, an 8×8 pack with nothing packed, two medkits in pockets, six bindings filled. Open the bag.

**Observed (E2).** The sheet opens scrolled about 330 px: the title, load line, top of the grid and the whole rig are above the fold; the player sees pockets and three grey tools. Content top above the sheet top: 260 (844×390) to 394 px (568×320 at 125%). Zero the scroll, close and reopen: 329 px again. Force `focus({preventScroll:true})` in the page: 0 px.

**Attribution.** `open()` → `restoreFocus()` → `el.focus()` on the first `.piece`, here a pocket medkit under a grid as tall as the screen. Nothing else scrolls.

**Rule.** An opening focus never scrolls a sheet (scroll rule S1). On touch, focus the dialog; give a cell focus only when the last input was a keyboard or pad. Then **check the gate itself**: `binding-layout-check.mjs` asserted `scrollTop === 0` for desktop only and measured touch only at 844×390, so it could not see this.

**Check.** At every touch viewport and scale: open position 0; reopen after a scroll: 0; keyboard Enter on a cell still scrolls that cell's pane into view.

## Case B: six 44 px sockets in a 227 px column

**Trigger.** The same bag at 568×320 (and 667×375 at 125%).

**Observed (E2).** `.touchUI .rigLinks` wants 6 × 44 + 5 × 3 = 279 px; the right column of the 1.2fr / 1fr body is 227 px (179 px at 125%). The sixth binding is cut off; the sheet scrolls 40 px sideways; names break inside words ("Trigge r Cam").

**Rule.** When a fixed count of minimum-size targets cannot fit, change the arrangement (two rows of three), not the target size or the word breaks. Clamp names to two lines with an ellipsis and put the full name in the inspect card.

**Check.** No rig element past the sheet's right edge at 568×320 and 667×375 at 100% and 125%; 12 of 12 socket centres hit their own socket.

## Case C: the explanation written where it cannot be seen

**Trigger.** Tap a sensor socket to lift it.

**Observed (E2).** The 176-character description is appended to the status line under the rig: off-screen in 6 of 8 phone configurations. Opening the recipe ledger adds 1,151 to 2,014 px (4.4 to 7.8 screens), because the touch rule removes the Read region's height cap.

**Rule.** On touch, a tap's explanation opens in a floating card placed beside the anchor and clear of the targets the tap just marked (here the other sockets on the same side). Text under an item is only for one line of state.

**Check.** After a socket tap, the card lies inside the safe rect, all marked destinations stay unoccluded, and the sheet depth does not change.

**What practice showed.** The 44 px floors from MC7 all held (no control under 44 px, no text under 12 px), yet the bag was still broken: the failures were *where* things are. A floor check says nothing about the open position, column fit or what a tap reveals. Measure those three separately.

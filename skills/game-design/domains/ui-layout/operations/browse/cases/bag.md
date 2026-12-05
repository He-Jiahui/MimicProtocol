# Bag: move one piece without losing its place

**Trigger:** deliberately open the bag (Tab / D-pad Down) with a multi-cell item, an occupied neighbor and one empty region. The old `src/ui/bag.js` already has a spatial pack and separate action tools. Preserve their spatial semantics; a column of product cards cannot express packing.

| IA class | Information while operating Bag |
|---|---|
| Must Show | Pack cells/occupants, pockets, current load and a reachable close path |
| Contextual | Selected piece facts and valid actions; no-fit state; broker action only when legal |
| On Demand | Enter bag from the field; choose an item for its details or rotate/move it |
| Hidden | Secret attributes of sealed gear, practice settings, field teaching panel as an input target |

**Copy:** place the pack grid beside its companion information where width permits. Put item commands in a horizontal row near the selection. Let a narrow screen scroll the real grid without redistributing occupied cells; arrow down in a pack means the next row, not the next HTML block. After rendering new cells, focus the corresponding selection/coordinate or explicit close fallback. A glyph must still have the item's name for keyboard/touch inspection.

**Check:** select → rotate → attempt occupied position → cancel → close. Reject losing or duplicating the item, moving a background actor on the same press, or Escape leaving the sheet before cancelling a held selection. For the simple selected case, exactly two Back actions unwind selection then sheet. Verify the public facts and placement match pointer input; orientation is not a free extra pack slot.

**What practice changed.** Keep one Close in the sheet header. Preserve focus when replacing `invBody` by resolving the selected action/item/cell again; a reference to the old DOM node is stale. A configured bag in Chrome exposed 4/4 controls to the synthetic shoulder cycle; a four-step placement moved an item and kept focus inside. Repeat with a full pack when changing the grid. Neither that sample count nor a count of DOM nodes establishes physical device usability.

**Counterexample: hover is not inspection.** Populate six weapon accessories, use shoulders to reach Bag → Accessories, open it, scroll the named Read region, then Back to its summary. Require all six actual equipped-value readouts and an unchanged inventory. Test the corresponding effect separately before saying a paid upgrade works: Second Skin’s eighth rank once printed 10.32% but paid only 10%. On a 100 HP operator a 10.2 follow-up hit must reach health at rank 7 and be absorbed at rank 8 (`test/accessories.test.js`).

**Accessory draft: measure what the class can read.** Hold the layout, partner, level and landing row fixed. At `d04e63f3`, Kill Tally with Thorn Shell needed 250 visible characters across its two rule lines. MF3's longest pair is now the Blade's Slip Coil with Plate Cutter: 127 characters, or 128 if the line break counts. Try the same pair on Rifleman: the cast still grants points, but the S hit must disappear. Run `node --test test/accessory-short-copy.test.js` to check both offer directions and the stock partners. Count the two rendered rules, excluding the quality tag and landing prompt. This tests decision text; it does not measure whether the occupied HUD strip fits on a 568×320 screen.

**Phone landscape: count what still moves.** At 667×375, select an item, pan a 16×16 pack with fresh horizontal and vertical swipes, then tap a cell. Repeat at 568×320 by holding a drag at a frame corner for eight animation frames. Check the two frame offsets, the sheet offset, and the original item's final address and count. A stationary pointer must continue to pan; a passing final screenshot alone cannot establish that. In Nearby, select a floor item and press Back three times with real input: selection → Nearby, Nearby → Pack, Pack → field. Calling the bag's cancel helper misses a keyboard event which changes the layout before Back is consumed.

Stress the controls independently of the grid: equip a sixteen-pocket belt and select a saleable piece at the broker. Check the price and carried value alongside every button and both pocket pages. Open the *last* removal entry after scrolling its list; its confirmation and Cancel must still receive a center hit. A fixed card nested under a transformed scroller can follow the list offscreen even when the sheet depth is exactly one. These are browser checks; they do not demonstrate thumb reach or reading comfort.

On the Rig tab, compare an early pair with six occupied bindings and both cap notices. At 568×320 and 125%, tap sensors **and** effectors with long readouts; a zero-size hidden card overlaps no destination but shows nothing. Require positive card area, readable text, safe bounds, and zero overlap with the lifted socket and every legal partner. A short phone can reserve space beside six 44 px sockets and reflow the card there without changing text size or moving targets under a finger.

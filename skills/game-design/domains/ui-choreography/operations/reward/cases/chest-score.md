# Score the practice chest, with no dead first frame

**R1 — Fresh offer, choose immediately.** At the practice chest, `PracticeSession.openChest` constructs the current options; `Raid.offerChoice` owns pending choice state. Build all labels, bind card inputs, focus the first eligible option and expose the complete offer in the same interaction. The user can *choose* a grant now; this is not a timer-based auto-grant. The choice and simulation's modal rules stay unchanged. Use the `reward` score:

| Track | Owner | Start → end, ms | Input consequence |
| --- | --- | --- | --- |
| Commit | offer state and buttons | 0 → 0 | Fresh input may confirm immediately; focus or a held opener alone does not pick. |
| Enter | choice plate, once | 0 → 160 | Opacity 0.90 → 1, no movement of the card’s hit box. |
| Ink | visible decorative glyphs only | 0→200, 24→224, 48→248, 72→272 | Up to four; no glyph required. Excess items and all text/actions are static. |
| Claim/leave | sim callback and visibility | action time → same time | Cancel tracks, hide the resolved offer, invoke the existing game action exactly once. |

Try the first option immediately, then try the fourth after 25 ms in another offer. Neither waits for the last glyph. Verify at most 72 ms of stagger and complete rest by 272 ms. If there are no glyphs, only the root runs. Reduced motion or no animation API: zero paints, identical choice. A valid one-time claim proves the action, not whether anyone found it rewarding.

**R2 — Reset with a follow-up offer.** Open the range chest, press Reset, then test its child offer. An old held activation must not confirm destructive reset; a *new* Keep input should work at once, despite the preceding run being interrupted. Verify the session still has its picks after Keep, and one fresh Confirm reset in a separate run clears only session accessories. No stale promise may settle the next offer. If a release from the opening surface activated the next card, fix ownership at the activation boundary; do not reinstall the blanket 600 ms gate.

**R3 — Rerender without a second ceremony.** With a choice still displayed, change a view setting that redraws the offer (e.g. language), then use the intended card. Check stable text, one grant, no new plate entrance, no pending decoration on detached glyphs after the recipe ends. Fresh input still works with 0 elapsed motion time. Changing the offer description is not a gameplay reward and must not execute `pickChoice`.

**R4 — Already-granted loot, transfer case.** For a future receipt surface, grant via the simulation first, then display an optional acknowledgment. Show all item names and Dismiss at 0 ms, select `panel` or, only for an infrequent high-value grant, `reward`. Close at 1 ms and verify exactly one item remains in inventory; reopening a history receipt must not regrant. Ordinary repeated pickups already use the toast case F2 instead. This is an application recipe, not a claim that the game has a new receipt screen.

**R1, shoulder-view regression.** Repeat the same test with the GPU canvas holding pointer lock. Focus on card one is insufficient evidence: the browser can still route every mouse event to the canvas. Release on offer open, suppress only that intentional lock loss, keep the cursor free across a queued second offer, and re-arm shoulder aim on the next scene click after the final offer. Freeze the animation clock before dispatching an actual click through browser hit testing. In the practice case, five controls were immediately available, three had item glyphs, clicking one granted exactly one item, and the game did not pause. Test the non-locked and reduced-motion paths separately.

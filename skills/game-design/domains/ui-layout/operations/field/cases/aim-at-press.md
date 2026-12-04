# Field input: the same drag in two cameras

On the MC2 field a right-thumb press on empty ground missed the fixed aim button. Changing class range or target height would not repair that missed start. Compare inputs at the field owner first; then check the camera or tactical direction that consumes them.

| Situation | Observable and inverse |
|---|---|
| A tactical press lands near a guarded edge | Clamp the painted base inside the viewport. Keep the actual landing as the neutral input origin: a stationary thumb must preserve its last bearing even if it is not over the drawn centre. |
| The thumb drags 6 px right and 8 px down | For a 64 px old button, the original full throw is `64 × .34 = 21.76 px`. The direction must be `(0.6, 0.8)` at `10 / 21.76` reach. At a viewport height of 390 px, the new base radius is 62.4 px. Using that radius as the input denominator would silently shorten the world aim by almost two thirds. Test partial deflection; a full-throw test alone hides the change. |
| A shoulder swipe travels 35 px right and 12 px up | Measure a yaw change of +0.1575 rad and a pitch change of −0.054 rad away from the stops, including motion delivered on lift. Holding still for ten more frames must add zero turn; the ray stays at screen centre and Fire stays released. |
| A second shoulder tap returns to its landing | Prime one tap, move out 20 px and back during the second, then lift at the start. Test both separate moves and a single coalesced event. The endpoint is valid for net look but insufficient for deciding whether it was a tap: the maximum excursion must stay within 8 px. |
| An aim press is interrupted | Open Pause or enter a vehicle between drag and frame consumption. Require zero pending look, no release cast, and a fresh aim press after resume. On an ordinary lift, preserve the tactical bearing. |

Run `node --test test/aim.test.js test/touch-zones.test.js`. Separately use browser touch input to compare the old button hit count against eligible new starts on a 24 × 16 right-half grid. Exclude the top row of instruments, the safe edges and current skill bar, and check the topmost target. At 844 × 390 and 100% the seed-12 sample went from 7 old button hits to 204 eligible points out of 384. These counts describe opportunities to start, not thumb accuracy, discoverability or comfort. Those still need players and hardware.

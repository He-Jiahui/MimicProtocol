# Measure the fight and the quiet close on the same operator

The source case C3 required a quiet end but its timed trace measured the roof. A roof valley cannot prove that the works fell silent. Count the Matron's distinct attack decisions in two adjacent 20-second windows. Count frames with hostile ground areas or projectiles as a separate measure of exposure; do not add those frames, pellets, sound cues or banners to the decision count.

Run the adjacent [ward-close.mjs](ward-close.mjs) using Node. On the Chapter 1 sheet, raid seed 4, the operator is placed at the breached works and kept stationary at 24 Hz. Player death is disabled during the fight. At the boundary the fixture deals lethal damage, restores normal mortality and waits another 480 frames without choosing Return. Require a positive combat sample, zero new attacks and zero active threat frames after death, a live player with a voluntary destination, and exactly one completion banner. The importance control reads one street record through the regular interact wait: one acknowledged fact but zero banners. This tests the banner channel and attack producers, not visual perception, listening, or natural combat duration.

| Observed on the review branch | Attack decisions | Decisions / active minute | Frames with hostile areas or projectiles | Frames with a live hostile |
| --- | ---: | ---: | ---: | ---: |
| Matron present | 4 | 12 | 367/480 | 480/480 |
| After her defeat | 0 | 0 | 0/480 | 0/480 |

For an inverse, park a hostile and its hazard on a different storey before the kill. A clean sample from the street cannot detect a threat that returns only when the player revisits a floor. The parked-storey test in `test/chapter-siege.test.js` checks this separately. Keep these rates separate from the 1–10 pressure sketch in the [original segment case](../../shape-density/cases/pressure-curve.md).

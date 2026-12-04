# One cast, one camera answer (X-ESC-VFX-1 V5)

**Question.** If four bodies fall on one pulse, can the camera confirm the result without moving the player's aim or treating the pulse as four attacks? Use VL-6, VL-7, VL-8 and VL-17. Inspect the cast, the C1 `hit` bearing, the confirmed `hitmark`, and the body's `kill` separately. A large body alone does not identify an elite death. A marked civilian can confirm a crit without emitting a C1 `hit`; use its ID without inferring its allegiance.

**Controls.** Hold the camera, target bearing and cast fixed; move the target just out of reach for the miss. Measure a stationary world landmark through the drawn view-projection matrix in CSS pixels and independently sample `aimPoint`. A camera moving toward a hit scrolls the landmark in the opposite direction. Use both axes, normalize the measured bearing for the angle comparison, and do not mistake foreshortening or backing-buffer pixels for extra strength.

| Confirmed result | Lens budget | Observed hit / matched miss (CSS px) |
| --- | ---: | ---: |
| Third Blade strike | 1.2 | 1.141 / 0 |
| Critical first strike | 2 | 1.902 / 0 |
| Elite killed by first strike | 4 | 3.803 / 0 |

These are E2 observations of a seeded tactical camera at 800 × 450, independent of score playback. The three native kicks had no sampled remainder at 90 ms. No human recognition or comfort follows from those numbers.

**Try to break the result.** Deliver four elite kills with conflicting bearings in one drain; compare every sampled frame with the first kill alone. Then insert a stronger event at 40 ms: compare against the stronger spring already aged 40 ms, not a fresh peak. Repeat a named source at 499 and 500 ms. Cover a pending contact and resume: a stale impulse must not play, and a fresh event cannot bypass the source limit. See the [camera tests](../../../../../../../test/contact-camera.test.js) for both views, including off-center aim and a renderer whose backing resolution differs from its CSS size.

# Field input: starting a movement stick is different from painting one

**Decision:** begin moving from the spot where the left thumb lands. On the fixed-stick field a press on empty ground between the lower-left button and the operator never reached movement. The simulation already accepted a two-axis vector: changing steering or camera rates would not repair that lost press.

| Field information | Owner and lifetime |
|---|---|
| Must show | An idle lower-left ring identifies movement. It has no hit target. |
| Contextual | While one finger owns movement, show its base and knob and hide the idle ring. Zero both axes at the end; allow only the paint to fade for 120 ms. |
| On demand | Pause, the minimap and contextual actions keep their own controls, even when they lie inside an eligible movement region. |
| Hidden | The movement visuals leave with the field during a sheet or a cinematic. A fresh right-half press has no movement owner. |

**Repeatable comparison.** In a seed-12 landscape field, sample 24 × 16 points in each half. First hit-test the actual topmost element. A point over the field canvas is a *candidate*, not a successful start: exclude edge guards and points above the lower of the mission bottom and the quarter-height line. At 844 × 390 and 100%, the old button owned 7 of 384 left points; 270 now meet the start rule. At 568 × 320 the counts were 8 and 239. These are grid counts, not estimates of thumb accuracy. Sample accepted **and** rejected points with browser touch events; a screenshot or a count of canvas hits cannot distinguish them.

**Inverse:** start at (200, 180) in eligible open field and cross the midline. The same finger must keep movement at unit length after reaching the rim. A second left finger must not change its base or end it. Start anew on the right and no movement may begin. Open Pause during a drag and keep the thumb down through Resume: zero movement until a new eligible press. Count active owners and pending actions, not just whether the ring disappeared.

**Two coordinate spaces:** the ghost may follow HUD zoom, but the active radius is measured in viewport CSS pixels. At 844 × 390 the diameter is 124.8 px at both 100% and requested 150% (effective 125%). Compare the rendered ring and knob centers with client coordinates and use different safe insets on each edge. Count the visible ring in field occlusion, never the unpainted full-screen capture layer. Actual thumb reach, system-gesture competition and grip comfort still require hardware and players.

**Review found two misleading passes.** A normal cancel passes even if a layer loses *pending* capture before its first move: there may be no loss event for that layer, and the lift can hit Fire with movement still nonzero. Release or transfer capture before the first drag, lift on a different target, and require zero owners, axes and taps. A base-only rectangle also undercounts paint when the knob is on the rim. At 844 × 390, drag from (200, 195) to (264, 195): the base ends short of the center third but the knob enters it. Measure their union; this is transient player-controlled occupancy, distinct from settled coverage.

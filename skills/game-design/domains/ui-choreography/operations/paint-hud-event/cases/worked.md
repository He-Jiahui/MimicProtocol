# Cases: Paint a HUD state change without replaying routine updates

[Procedure](../SKILL.md) · [rules and evidence](../../../rules/checks.md).

**Package scope:** X-UI-CHOREO-1 `8bb5b1dfb241c30d2bcfd5fac2c36ffdcdfad450`; see `REPORT-X-UI-CHOREO-1.md` and the [timing/evidence rules](../../../rules/checks.md). R/P/F/H/I identifiers recover cases in that package. References to software owners, grades and observations below describe that revision.

## 1. H1: Mainline → exploration

Start while `lessonCard` owns the objective, then let the normal traffic handoff select `explore`. Install the new mode, show its current data now and run `hudCluster` on `questPanel` alone (140 ms, no delayed rows). Minimap, loot lane, action slots and reticle do not participate. Apply `explore` again or update a quest count: no second entrance. The operation advertises the place to look; it does not grant new objectives, alter their consequences or decide the next beat.

## 2. H2: Enter range vs repeat the same group

Switch into `range` and give `rangeCard` one 140 ms cue. Refresh the manual group twice with the repeat control while the banner is still visible. The group should refresh each time; replace the banner text in place, leaving the 160 ms banner entrance only for hidden→shown. Keep chest picks and omit map/quest chrome as the existing mode requires. Check two retries do not replay two objective entrances, even if the target list is rebuilt. A changed row count is not a mode switch.

## 3. H3: Return from a prologue shot

Inspect the HUD and overlay **separately** from the shot’s own fade. The starting chrome rules spent 350 ms disappearing and 1,200 ms returning, although the camera owns its own timeline. Switch only eligible HUD visibility when the shot releases it; 0 ms is valid. Check the accessible Pause path during the shot and verify no incoming widget waits a second after handback. Do not borrow a control early from the director to satisfy a paint timer. The camera’s fade/skip timings belong to the cinematic owner, not the UI profile.

## 4. F1: Four meter samples

Enable the operator meter; deal damage from two sources and allow four draws in a second. `MeterView.rows` replaces its children. Update the values and shares in their fixed slots immediately; do not attach CSS entrance selectors to each new row. Expect zero stagger, zero restarted tracks on four samples, and the sum still calculated against the full category. Pausing to inspect detail changes the shell once; the meter still owes no show. This is a preserve-static case.

## 5. F2: Pickup pile under a wave warning

Insert seven routine pickups and an incoming wave during one burst. The old lane gave each item a 30 px slide lasting 200 ms. Use static ordinary rows, newest urgent first with one local `urgentToast` ink cue (200 ms, step 0); a new warning can cancel previous emphasis. The protected warning’s eight visible seconds and an ordinary item’s 4.2 seconds are reading lifetimes. Text must exist before the paint starts, and no announcement moves focus. Fail if the last item waits six offsets or routine loot removes the warning, even when the total motion budget passes.

## 6. F3: Cell gain beside a low-health state

Trigger a cell gain twice while health remains low. The transient gain is a `hudFeedback` ink change for 220 ms, no delay; replace the previous run, do not enqueue. Keep the health indication as steady state while low and remove it when recovered. At 221 ms after the final event there should be no running gain track; health may still be visibly low. This distinguishes “returns to rest” from “clear the actual warning.” Never alter resource gain or health to make the signal decay.

## 7. F4: Relay over a threat warning

During a mainline lesson, deliver an eligible Relay line while threat is high. Use existing text/portrait/label and warning border; neither needs an infinite noise or blink loop to remain distinguishable. Wait longer than two old blink periods (2 × 600 ms), then clear the condition. Check that meaning persists without oscillation and clearing does not require one more loop. Repeat with motion reduced; durable labels must survive. Do not shorten the lesson's reading window or resurrect muted chatter in exploration.

**Transfer within F4: audit the canvas, too.** Let a danger or help marker and the minimap antenna remain on screen without a fresh event. Sample at two timestamps: anchor size/alpha should stay stable. Trigger a scan, then compare after its bounded active echo: the moving signal should have finished and the idle antenna should again be static. A CSS-only keyframe scan cannot detect a sine-wave-driven icon drawn on canvas; inspect the draw loop before claiming the HUD is at rest. Simulation timing is independent.

**F4, measured repair.** A stationary danger bearing keeps its angle and size between scene timestamps; wind-up adds 5 px and a white fill without oscillation. A real scan has a 240 ms HUD paint budget and an idle minimap has no decorative sweep; the check advances wall time while the simulation clock is stopped. A floating damage readout can rise for 200 ms, remain readable, then fade for its last 120 ms. With reduced motion, retain the reading window and remove travel and fade. This UI budget does not shorten scan range, cooldown, contact validity or a skill's world effect.

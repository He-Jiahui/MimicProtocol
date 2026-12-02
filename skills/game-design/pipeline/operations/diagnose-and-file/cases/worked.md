# Cases: Turn a complaint into a filed comparison

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [procedure](../SKILL.md)

These are worked design or review exercises. Existing behavior is identified by source; proposed timings and trial traces are not new game behavior or observed player sessions.

Study trail: Studios, GameForge, gd-skills, agentic; Web Audio §AudioParam; project t443u/t450u. [External examples and transfer limits](../../../../provenance/FIELDNOTES.md).

## 1. Silent on_hit

**Set up.** “Not juicy enough” after a Piercing Line. Hypothetical trace: 10 confirmed single-target contacts, 10 body flashes, 0 recorded audio starts. First check mute, asset readiness and event dispatch separately; play a known-good cue on the same output.

**Work it.** Search “Web Audio setTargetAtTime time constant attack” and the pinned audio-design skill. If no source starts, fix the proposed trigger before tuning amplitude. If a source starts but is masked, compare an isolated transient with a 5 ms attack time constant: after 15 ms it is ~95% of target. File the A/B under feedback-juice → cue-matrix; this value is a trial, not a W3C game target.

**Decide.** Demand 10/10 intended starts within a one-reference-frame scheduling window, 0/10 on misses, no duplicated hit. Require output capture for onset and listening for audibility. If dispatch was already correct, reject the trigger hypothesis.

## 2. Flat escort

**Set up.** Five proposed mainline beats require defend, defend, defend, defend, claim; four holds all score 4, despite changing enemy labels. Alternate cause: one long hold accidentally counted as four beats.

**Work it.** Search pinned gd-pacing-progression for novelty versus pressure; inspect Supply Drop versus Swarm Siren in src/sim/mainline-track.js. Count decisions, not waves. Trial sketch: scout 1 → decide start 2 → defend 4 → choose reward 2 → navigate 3. File both traces under narrative-causality → mainline-pacing.

**Decide.** If these are four independent mandatory decisions with span 0, flag. If there is just one sustained hold, relabel the unit and measure time spent under pressure. Neither drawing proves enjoyment.

## 3. Aim blocked only when the meter is on

**Set up.** At 844×390 trace the crosshair when threat, a lesson and the opt-in meter are present. Compare the exact same frame with meter off; a total coverage budget alone can miss a single central strip.

**Work it.** Search “HUD union area safe inset center obstruction”, audit agentic screen-readability, then inspect REPORT-X-METER-1c.md for actual device class and row pruning. File two masks in hud-layout, with mode, viewport and all visible clusters; do not infer physical touch from emulation.

**Decide.** Reject a candidate with 19% total but 1 px of persistent overlap in the aim rectangle. Recheck meter-off frame before blaming it. Held-out review uses portrait and an expanded label.

## 4. Filing a new touch-spacing counterexample

**Set up.** A reviewer reports two edge controls that visually fit but are hard to separate. Retrieve W3C Understanding SC 2.5.8, study its spacing diagram, then inspect the current project hitboxes. A 22 px painted icon may have a different interactive rectangle; do not measure just its art.

**Work it.** Compare two 22×22 actual boxes separated by 1 px (23 px between centers) with the same icons on 44×44 nonoverlapping targets. File this transfer in ui-layout → hud-layout, case “A thin HUD can still fail”, and the source, date and transfer limit in provenance/FIELDNOTES.md. Keep the existing HUD owner rather than starting a second accessibility layout skill.

**Decide.** Ask Review to calculate whether the two 24 px test circles intersect and then test activation on hardware. First fixture fails the spacing alternative; this E1 result neither establishes a field defect nor passes the revised controls for physical touch. Replace the trial geometry with measured bounds when a later official capture arrives.

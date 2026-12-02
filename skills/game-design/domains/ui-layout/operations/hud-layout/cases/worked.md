# Cases: Budget the Experience HUD around the aim point

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [procedure](../SKILL.md)

These are worked design or review exercises. Existing behavior is identified by source; proposed timings and trial traces are not new game behavior or observed player sessions.

Study trail: t325u hud-layout; awesome UI, Studios UX, agentic readability; W3C target-size example; REPORT-X-METER-1c.md. [External examples and transfer limits](../../../../../provenance/FIELDNOTES.md).

## 1. Experience-mode landscape study

**Set up.** “Experience” is the requested design scenario, not a HUD_MODES key: use explore for a busy trial. At 1280×720 reserve center x384–896, y216–504. Try top-left navigation 260×100, top-right objective 260×100, bottom-left status 300×112, bottom-center actions 440×100 and bottom-right tools 280×112.

**Work it.** Draw nonoverlapping rectangles flush to their named edges with safe insets. Area 160,960 / 921,600 ≈17.5%. Keep a short objective verb at an edge, horizontal bars and distinct silhouettes; move the explanatory paragraph to the map. Add the visible optional meter and warnings before remeasuring.

**Decide.** Fail on >25% union, any persistent central overlap, or a focus loop that cannot return from an edge button. A 17.5% sketch is not a measured shipping HUD. Capture actual rectangles after wrapping text.

## 2. Touch landscape with meter

**Set up.** Use the 844×390 emulated landscape still and 390×844 portrait in REPORT-X-METER-1c.md. The historical study trims small views to two sources and ≤370 px height to one. Why: a fourth stat row costs aiming and thumb space.

**Work it.** Select the strongest source, then switch Damage → Healing → Taken. Draw the thumb controls on the same mask; force a long source name and one threat caption. At 844×390 the 25% ceiling is 82,290 px². Test a 44×44 candidate tap region without widening the visible bar.

**Decide.** Count simultaneous area, not sums across screenshots. Require zero overlap with thumb actions and zero aim-mask intrusion. The still supplies a past layout reference, not an E3 claim about finger reach.

## 3. A thin HUD can still fail

**Set up.** At 1000×600, one proposed center strip 300×24 occupies just 1.2%; a separate 22×22 edge control has a neighbor 1 px away. A total-area score would approve both.

**Work it.** Move the strip below y420 (central keep-out ends there). For touch try 44×44 targets, or evaluate the documented W3C spacing exception using 24 px circles around undersized controls. Loop pad focus from first action to map to return, ensuring hidden controls are skipped.

**Decide.** Recompute central intersection = 0 and check actual target geometry. A 23 px center-to-center spacing for the two small targets fails the circle test; decorative padding without a larger hitbox does not fix it.

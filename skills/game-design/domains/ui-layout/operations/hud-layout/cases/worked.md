# Cases: Budget the Experience HUD around the aim point

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [procedure](../SKILL.md)

These are worked design or review exercises. Existing behavior is identified by source; proposed timings and trial traces are not new game behavior or observed player sessions.

Study trail: t325u hud-layout; awesome UI, Studios UX, agentic readability; W3C target-size example; REPORT-X-METER-1c.md. [External examples and transfer limits](../../../../../provenance/FIELDNOTES.md).

## 1. Experience-mode landscape study

**Set up.** “Experience” is the requested design scenario, not a HUD_MODES key: use explore for a busy trial. In this optional 40% stress study only, at 1280×720 reserve center x384–896, y216–504. Try top-left navigation 260×100, top-right objective 260×100, bottom-left status 300×112, bottom-center actions 440×100 and bottom-right tools 280×112.

**Work it.** Draw nonoverlapping rectangles flush to their named edges with safe insets. Area 160,960 / 921,600 ≈17.5%. Keep a short objective verb at an edge, horizontal bars and distinct silhouettes; move the explanatory paragraph to the map. Add the visible optional meter and warnings before remeasuring.

**Decide.** Fail on >25% union, any persistent central overlap, or a focus loop that cannot return from an edge button. A 17.5% sketch is not a measured shipping HUD. Capture actual rectangles after wrapping text.

## 2. Touch landscape with meter

**Set up.** Use the 844×390 emulated landscape still and 390×844 portrait in REPORT-X-METER-1c.md. The historical study trims small views to two sources and ≤370 px height to one. Why: a fourth stat row costs aiming and thumb space.

**Work it.** Select the strongest source, then switch Damage → Healing → Taken. Draw the thumb controls on the same mask; force a long source name and one threat caption. At 844×390 the 25% ceiling is 82,290 px². Test a 44×44 candidate tap region without widening the visible bar.

**Decide.** Count simultaneous area, not sums across screenshots. Require zero overlap with thumb actions and zero aim-mask intrusion. The still supplies a past layout reference, not an E3 claim about finger reach.

## 3. A thin HUD can still fail

**Set up.** At 1000×600, one proposed center strip 300×24 occupies just 1.2%; a separate 22×22 edge control has a neighbor 1 px away. A total-area score would approve both.

**Work it.** Move the strip below y400 (package central-third box ends there), or y420 for the separate, stricter 40% stress mask. For touch try 44×44 targets, or evaluate the documented W3C spacing exception using 24 px circles around undersized controls. Loop pad focus from first action to map to return, ensuring hidden controls are skipped.

**Decide.** Recompute central intersection = 0 and check actual target geometry. A 23 px center-to-center spacing for the two small targets fails the circle test; decorative padding without a larger hitbox does not fix it.

**Package scope for the five following cases:** X-UI-LAYOUT-1 `4f65b159d1df86e654f9389a9ab57c7a059a929e`, `REPORT-X-UI-LAYOUT-1.md`. Implementation names and fixture results refer to that revision; they do not assert an integrated runtime on this catalog branch. [Geometry and waivers](../../../rules/checks.md).

## 4. Exploration: survive first, choose a route second

**Trigger:** `hudModeOf(raid)` changes from a quiet raid to `explore`; there is no taught step. A tracker with every contract, job and offer uses vision needed for dodging. Reproduce with a populated board, a loaded pack and both ready and cooling skills, not an empty raid mockup.

| IA class | Information in Experience |
|---|---|
| Must Show | Operator health, actionable skills/readiness and compact orientation; edge controls for current input |
| Contextual | Press-to-use prompt in interaction range; threat when urgent; destination if following one |
| On Demand | Full contract/route comparison in Map; item identities and weights in Bag; prior speech in Pause |
| Hidden | Range switches, prologue lesson and unchosen reward cards |

**Copy the operation.** Put intent/orientation in opposing upper slots and operator status in a lower horizontal instrument strip. Show a short symbol/name or bar for immediate decisions. Put the route explanation on Map. Mark art decorative only if the action has a readable name elsewhere. The action strip is a readout plus direct bindings: medkit = X, ultimate = Y on a standard pad, map = Back, bag = D-pad Down; do not make the left stick browse the HUD during combat. Scope a deliberate menu open to its own focus owner.

**Check:** with the operator stationary, measure clipped rectangle union ≤25% and **0 px²** intrusion into the central third box; repeat while all persistent options are enabled. Verify one-shot pickup and urgent warning can coexist without replacing health. Compare inputs before/after returning from Map. Reject a clean-looking layout if the only remaining way to inspect a contract is hover. Geometry and the ability to choose profit versus detour are different checks.

**What practice changed.** The deadline plate now chooses a positive clock from jobs/events and ignores the followed site, which already has its own clock. A landed crate's `Hold` can sit at the same value indefinitely outside the ring: remaining work is not a deadline. Keep it out of that competition. The pressure cue must compare eligible wave and surge timers before choosing text: at wave=20 s and surge=1.9 s it says `Surge 2 s`, even on a floor with its own label. Full floor/heat context remains in Map. See `src/ui/field-layout.js` and `test/field-layout.test.js`. Reproduce both mistakes before copying a “nearest timer” shortcut.

The medkit's next dose is another example of compressing by decision: the narrow rail split the word “Standard” across lines. Display the configured percentage of maximum health restored by the next dose next to the remaining count. Keep the full name and time in the skill detail. The value comes from `medSpec(kit)` with the active healing factor; do not invent a new healing rule to fit the label.

## 5. Mainline: one lesson during the quiet window

This is the layout package’s legacy event lesson. Use case 9 below for the public Spindle Ward chapter on the later content-fix tree.

**Trigger:** first deployment teaches the street contact and marked terminal. `src/ui/mode-panels.js` has both a field rendering and a pause brief; the same explanation need not occupy both. The failure is two or more competing reading tasks while steering.

| IA class | Information in Experience |
|---|---|
| Must Show | Operator instruments and a short current objective identifying the next action |
| Contextual | One in-range instruction, progress or valid relay cue while the step is active |
| On Demand | Longer instruction in Pause; route details in Map when the mode permits |
| Hidden | Free-traffic opportunity board before handoff; range controls throughout |

**Copy:** keep an upper-edge objective slot and show the current beat and progress. The field does not need a multi-step article. Keep complete instruction accessible outside combat; preserve the backing mode state when switching attention. Pick the current lesson from the raid state rather than assuming a static title means the tutorial is still active.

**Reproduce/check:** inspect before scanning, after scanning, and after the handoff to normal traffic. At each transition count active objective owners, retiring the old one on the same transition. Open Pause and recover the instruction without moving; close it and verify the same current step. Check the three states at high UI scale with a long objective; truncation is acceptable only for a redundant label with a discoverable full version. This test does not authorize changing the order or duration of the lesson.

## 6. Range: repeat the encounter without a settings wall

**Trigger:** the player wants to compare two casts against the same dummy group. The original renderer can enumerate movement, retaliation, mortality, target configuration and bonuses alongside active combat instruments. Separate the act of configuring from the act of casting.

| IA class | Information in Experience |
|---|---|
| Must Show | Operator instruments and current target count/plates; direct retry binding remains active |
| Contextual | Active target state and health while there are targets; nearby practice actions |
| On Demand | Pause for retry/configure; exact setup switches/counts and temporary bonus detail |
| Hidden | District clock, contract economy, extraction objective and mainline lesson |

**Copy:** place restart and setup next to each other as related operations. Reserve stable edge space rather than adding a platform settings form above the aiming point. On a standard pad the range overrides the field's Back/map binding with retry (`HUD_MODES.range.pad` → `KeyF`); ensure configuration is reachable separately in Pause. The primary decision is repeat *or* configure; returning from setup is not a fresh campaign deployment.

**Check:** configure one moving and counterattacking setup, repeat it twice and compare its switches/count. Make sure the map action was not advertised for this mode. Test center occupancy with maximum current target plates and normal instruments; a target list that is always drawn belongs in the persistent budget even if it looks like a diagnostic. Do not mark range profile isolation verified from geometry; the range owner tests that separately.

**Layout package implementation.** The field keeps target count/health in the navigation slot. F or the range pad override repeats directly. Pause groups `rangeAgain` and `rangeConfig`, and the range brief's disclosure exposes switches and temporary bonuses. The old `rangeBar` and permanent configuration card are sheet-class information. For touch, the route to repeat/configure starts at the pause control; do not reserve another permanent action row merely to mirror the keyboard shortcut.

## 7. Optional operator meter: budget the state people actually use

**Trigger:** enable the operator meter, fight until sources populate, then wait for the encounter to settle. Unlike a flash or a held prompt, opted-in live telemetry can occupy a corner long enough to steer around it. The previous meter already has iconography and a detailed pause sheet; preserve their meanings.

| IA class | Information from the default field |
|---|---|
| Must Show | Normal action/health/orientation instruments; meter is not mandatory by default |
| Contextual | A live source/rate display only under its existing enable and encounter policy |
| On Demand | Enable/disable setting, category selection and full ranked breakdown in Pause |
| Hidden | Other operators' statistics and any meter surface when disabled |

**Copy:** fit the optional readout to an edge slot; the label, asset and number should refer to the same category. Use a ranked vertical list only where ranking is the operation. Do not alter the denominator or heal/damage accounting to make shorter bars. If the compact field view omits rankings at narrow sizes, preserve the full sheet and its category selector.

**Check:** at a fixed viewport capture disabled, enabled with sources, and paused-expanded. Report both field percentages and the difference in percentage points. Only the paused-expanded surface is excluded. On a pad reach the full category selector without clicking the corner. Return while a nearby prompt is active and check the prompt remains reachable; record a separate touch case if suppression is conditional. Never claim a lower all-options budget using only the disabled capture.

## 8. Transfer stress case: rotate between a tall and a short touch viewport

**Trigger:** a player rotates while holding the phone. The touch layer adds Move, Aim, Fire, pause and skill targets that a desktop screenshot cannot price. Measure these even if their paint is translucent.

| IA class | Information in touch Experience |
|---|---|
| Must Show | Active movement/aim, attack and pause access, health and active skill state |
| Contextual | Use target within reach; rare urgent notice only during its event |
| On Demand | Navigation/skill details in the paused touch menu; map and bag when available |
| Hidden | Desktop keycaps, mouse hints and mode-ineligible actions |

**Copy:** reserve safe lower corners for sticks; allocate the remaining edge span among skills and health. Keep touch icons named. Reflow rows if the count no longer fits; a new unanchored top-left offset is not a rotation policy. Use environmental safe insets plus scale-aware lengths so rotated controls remain reachable without touching the system gesture area.

**Check:** use e.g. 390×844 and 844×390 CSS px, touch enabled, 100% and 150% game scale. Report actual bounds, overlapping hit rectangles and center intersection. At 844×390 the center box starts at (281⅓,130) and ends at (562⅔,260); a stick wholly below y=260 cannot invade it. An invisible full-width touch-controls wrapper should not count, but each visible button does. Simulated screenshots establish geometry only; finger reach and grip comfort need people.

**What practice changed.** A settled raid at the common phone sizes fit while the *same UI* could exceed the budget on a 568×320 landscape viewport with a populated meter, a live job deadline, open links and urgent pressure. Add a 320/568 rotation pair, three scale settings (75%, 100%, 150%), actual meter rows and two simultaneous clocks. Pairwise intersection of different slots is a separate metric from center intersection. Clip scroll content to its visible viewport, inspect each overlapping interactive target using hit testing, and distinguish an invisible wrapper from a target that actually steals a touch.

## 9. Spindle Ward: budget the real task and the populated meter

**Trigger:** “Mainline fits” relied on the old terminal lesson. On X-CONTENT-FIX-1 `083817f70744e5b8d34f16759d98f53f31096777`, assert a live `raid.chapter` and task number before measuring. At T2 show the current carrier decision on the field; open Pause and Map and verify both costs (Well: +15 s and two scouts; Arcade: no scouts and stairs). At T5 compare `9 s` to claim with `Replacement in 4 s`: showing a bare countdown for both would invite a claim before a replacement exists. `test/chapter-field.test.js` exercises those actual readers. The [quest owner](../../../../narrative-causality/operations/quest-consequences/cases/two-histories.md) checks what the handset does, separately from whether the terms are visible.

**Try to break the geometry claim.** From that tip use `skills/game-design/practice/x-content-fix-1/meter-first-port.json`. Take the 390×844 and 320×568 *explore* rows with meter on at 150%. Both fit below 25% and clear the middle third. Against the wider stress box compare the meter's right edge to `0.3 × width`: 118.6875 − 117 = **1.6875 px** and 97 − 96 = **1 px** intrusion. A passing area percentage cannot erase either collision. Keep the two mask verdicts separate.

**Decide.** From the content-fix checkout run `node tools/content-review/check-layout.mjs` over the stored rectangles: 36 settled (3.09–19.68%), 21 populated stress (5.39–24.48%), 18 additional high-scale rows (7.62–19.51%). Both centers clear on all 75; target centers hit in the recorded fixtures. These E2 results belong to the integrated content-fix revision. They do not upgrade the layout-only tree's central-third receipt to a 40% result or settle its E3/physical waiver.

## 10. Price a shortcut with six bindings in the field

For the MF5 Bag shortcut, start with the integrated MF2 field (`de3ca5a`), seed six occupied rows in free exploration, and keep the same safe insets, FPS and debug readout on both sides. Run `node tools/mobile-probe.mjs . 5197 --hud-bag` on the candidate. Measure the union of visible instruments divided by the viewport area. Sample the control against a real boss, banner, chapter card and boarded drive controls as well as the settled field.

A center hit can conceal a painted overlap: the initial 568×320 button still accepted taps while the debug readout crossed its left edge. Give that readout its share of the remaining band and check intersections as well as nine hit points. The cleared 44×44 control adds 1,936 CSS px². With the strip occupied at 568×320, coverage rises from 28.44% to 29.51% at 100% and from 32.40% to 33.46% at 125%. **The exceedance stays open.** Removing the button would recover its own area, not resolve the existing strip footprint. These emulated measurements do not establish thumb reach near a physical notch.

# Transfer stress case: rotate between a tall and a short touch viewport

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

**MC1: test ownership before geometry.** In 390×844 portrait touch, the only active decision after boot is to rotate (or retry full screen on Android). The gate must own the entire 48 × 16 hit grid, including over an already-open native sheet. The title, hub, raid and range share that rule; the loader and fatal message keep their own screen. At 844×390 the gate must release the same sheet. For a raid or range, also check the simulation: Pause is still open, time stays stopped, and only Resume returns control. A refusal from the browser must not change those observations. Preserve the pre-gate inventory as a baseline; measuring a button behind a modal does not establish that a player can press it. Hardware lock, safe areas and player comprehension need separate witnesses.

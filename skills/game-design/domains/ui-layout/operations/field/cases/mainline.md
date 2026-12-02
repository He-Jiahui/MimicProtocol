# Mainline: one lesson during the quiet window

**Trigger:** first deployment teaches the street contact and marked terminal. `src/ui/mode-panels.js` has both a field rendering and a pause brief; the same explanation need not occupy both. The failure is two or more competing reading tasks while steering.

| IA class | Information in Experience |
|---|---|
| Must Show | Operator instruments and a short current objective identifying the next action |
| Contextual | One in-range instruction, progress or valid relay cue while the step is active |
| On Demand | Longer instruction in Pause; route details in Map when the mode permits |
| Hidden | Free-traffic opportunity board before handoff; range controls throughout |

**Copy:** keep an upper-edge objective slot and show the current beat and progress. The field does not need a multi-step article. Keep complete instruction accessible outside combat; preserve the backing mode state when switching attention. Pick the current lesson from the raid state rather than assuming a static title means the tutorial is still active.

**Reproduce/check:** inspect before scanning, after scanning, and after the handoff to normal traffic. At each transition count active objective owners, retiring the old one on the same transition. Open Pause and recover the instruction without moving; close it and verify the same current step. Check the three states at high UI scale with a long objective; truncation is acceptable only for a redundant label with a discoverable full version. This test does not authorize changing the order or duration of the lesson.

**Review counterexample (t457u).** Switching to touch used to disclose “Spot another” even at a stage where Command withholds the second device. Use the same lesson state on both inputs. A known Siren says `Use · Swarm Siren`; an active one says `Hold · 30 m`. Pause retains the complete action and payoff. If no second device exists or disclosure is forbidden, neither the field nor the steps in Pause may advertise it. See `test/field-decisions.test.js`; an icon does not exempt a hint from the simulation's disclosure rule.

# Exploration: survive first, choose a route second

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

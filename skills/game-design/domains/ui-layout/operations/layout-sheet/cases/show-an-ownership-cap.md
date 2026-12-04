# Explain an ownership cap at the next pick

When six sensors stop a seventh from appearing, the player deciding between cards needs the reason before choosing. The inventory still needs to answer a different question: which missing pieces have I deliberately removed for this raid? Use the same socket counts for both surfaces and give the history to the bag.

| Information | Bag | Reward |
|---|---|---|
| Must show | Number of sensor and effector types out of six | Cards and their landing previews |
| Contextual | One explanation per full side; removal history in order if present | The same explanation once per full side, outside the folded rig |
| On demand | Open Advanced recipes to see which ingredient made a recipe unavailable | Open Accessories to inspect the six links |
| Hidden | Unavailable recipes need no field reminder | No list of previous strikes |

**Control.** Fill five sensor sockets and four effector sockets. Increase a sensor's level: the type count should not move. Fill the sixth sensor socket instead: exactly one explanation should appear even with the reward's Accessories disclosure closed. Fill the sixth effector socket too: expect two explanations, not two copies of each. Remove a sensor: the other side's explanation survives. Read the affected recipe to distinguish a strike from a type that simply did not roll.

**Two ways to get a false pass.** Looking for the sentence anywhere in the reward HTML accepts text inside a closed disclosure; opening the disclosure can also reveal a duplicate. Check both the material outside the disclosure and the total occurrences. Measuring only a header container's width accepts clipped glyphs and controls covered by another panel. In the actual browser, measure text fragments and their relation to the sockets. Scroll each target into view and hit-test its center; measure the full target dimensions separately. Keep an orientation gate in the receipt: isolating the underlying sheet answers a geometry question, not whether a player can operate it in portrait.

**Replay.** `node --test test/accessory-caps.test.js` compares all twelve draft sources, mirrored by side, with actual offers. `tools/binding-layout-check.mjs` measures the settled bag and a destination preview at the four B2 viewports. These checks can disprove the display and source contracts; they cannot tell whether a person understands why leveling is still possible or finds the notice comfortable to read.

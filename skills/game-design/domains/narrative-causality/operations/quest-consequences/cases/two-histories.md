# Equal progress, unequal histories

[Procedure](../SKILL.md) · [all nine tasks](spindle-ward.md) · [pinned replay and source key](../../../../../provenance/narrative-sources.md). Use these X-QUEST-STORY-1 cases to distinguish a real choice from two descriptions of the same opportunity.

## B1. Two carriers, one investigation

At T2 choose Pilot Well in one seed-matched run and Vane Arcade in the other. Keep the later task index equal. The routes rejoin while finishing the network; both do T3 and T4. At T5 **attempt the ordinary Use action on the unchosen crate site first**, then on the chosen site. At T6 try the same lobby plate on each history before visiting the roof.

| T2 commitment | T5 cost and affordance | T6 consumer |
|---|---|---|
| Pilot Well | Well drop, +15 s on top of its route-based initial claim window, two advance scouts | Powered direct car to floor 20 |
| Vane Arcade | Arcade drop, no extra margin and no advance scouts | Ascend by the twenty storeys of stairs |

Trace the two saved facts, not just the lane label: T5 reads `facts.carrier` for the crate and writes `facts.supply` on a successful claim; T6 reads `facts.supply` for the actual car. Seeing pilot instructions or the correct crate marker is not evidence that Use wrote the handset. These readers in `src/sim/chapter-{streets,siege}.js` are unchanged on the later content-fix revision `083817f70744e5b8d34f16759d98f53f31096777` (its `handoff/content-fix/chapter-replay.json` records both lanes).

The source replay accepted only the correct site on both histories. It displayed 90 s at (35,376) and 72 s at (91,377) in its fixture; **the 18 s difference is not a universal margin**. Source computes a base from route length. The siege test also checks the plate on both branches and walks the Arcade stairs. Both reach the same defense, street nest and ending. Two markers backed by one usable crate or two identical call plates would falsify the readback.

## B2. The non-default lane after interruption

Take the Arcade socket, save immediately, reconstruct the raid from the saved profile and finish the other two relays. Compare T5 location and T6 access with an uninterrupted Arcade run and a Well control. Pause the intercept, miss the crate, and try an eligible intervening free deployment as separate interruption tests: compare each to its own uninterrupted control rather than treating every retry as a new story branch. Failure is a correct objective label with a default Well crate, a rerolled carrier or a second settlement. The frozen replay exercised **save/load after the socket on 2/2 histories**; the source street and flow tests separately cover retries and mode/settlement behavior.

## B3. Transfer from the third distinct prologue rescue

At the frozen quest revision `src/sim/prologue.js` checks teammate identity before the third-rescue reaction. Try the same teammate twice, then three different teammates; resume beyond that checkpoint and distinguish a rebuilt squad from a repeated explosion. Transfer the *distinct identities plus interruption* check to three beacon sites or spindle bearings. This does not add a beacon/battery fork to the prologue. The [earlier crash-site worksheet](worked.md) is a counterfactual; use this carrier case when describing the authored chapter.

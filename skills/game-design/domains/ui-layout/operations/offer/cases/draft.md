# Level-up: choose the outcome, not the decoration

**Trigger:** a level-up opens while the operator is holding a combat key. Use the existing `#choiceCards` and `src/ui/choice-input.js` policy. The Persuade layer presents the alternatives; it must not turn into a title, paragraph and call-to-action repeated down a page.

| IA class | Information while considering the offer |
|---|---|
| Must Show | Available choices, short comparable effects, selection state and claim path |
| Contextual | Discard/resolve capacity conflict when required by the specific draft |
| On Demand | Deliberate focus/inspect on an option; supplementary ownership detail where applicable |
| Hidden | Field interaction targets and unavailable choices; do not advertise an unsupported skip |

**Copy:** use a coherent row of peers with consistent order and icon+label. Numbers and direction keys move selection; separate activation takes the card. For a short viewport preserve reach, even if the row must wrap. On a forced choice, leave policy is governed by the game; do not add a fake dismiss. A new press on the active option can claim it immediately. Match the pointer that went down on the card, ignore held activations and invalidate detached buttons on redraw.

**Check:** trigger the draft while pressing Digit1 (also medkit), ensure it cannot commit a reward by itself, visit each offered card by direction, then activate at zero elapsed presentation time. Count reachable legal choices / all legal choices and observe the selected result once. Inspect each option's actual simulation effect before claiming no empty reward nodes. If a later choreography blocks an already-legal claim, file the measured delay with that owner; do not redesign its presentation timing here.

**Worked inverse (t457u).** Start with the canvas holding pointer lock. Let go of the held field mouse button over a newly presented card: zero claims. Fresh click: one grant; the next click on the scene can reclaim aim. Repeat with a held Space release, Digit2 then fresh Enter, held pad A then fresh A. The 600 ms wall on the source layout branch failed the fresh-input half of this test. No change of animation timing is needed. For a paid blind wager there is one resolver and one reveal; exercise declines before payment, one debit and the publicly guaranteed third draw after two misses. Three focusable copies of the same resolver are not three decisions. See `test/hud-gap.test.js` and `test/events.test.js`.

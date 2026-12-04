# Removing a synthesized pair from a full side

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [inventory procedure](../SKILL.md)

A full sensor column and a partly empty effector column can share one locked pair. The inventory has two pieces, but the player has only one decision. Compare identities at three moments: opening the confirmation, canceling it, and accepting it. Merely counting empty sockets afterward misses both premature loss and a surrendered piece coming back in the next reward.

**Bag case.** Assemble Cage Current in a reward, fill the sensor side to six and leave the effector side below six. The bag must present one entry naming Strike Plate and Arc Splitter. Inspect and cancel: credits, sockets, levels and strikes must match the starting ledger. Confirm: both halves disappear, both enter the strike list, and all other levels and credits stay put. Repeat through the uncapped half at the simulation entry point. As a control, an unsynthesized binding loses only the chosen piece; its partner and any running lock remain.

**Counterexample from review.** Reserve an unrelated Assemble, then open a two-card Supply Cache with only an effector in its ordinary offers. An early candidate correctly struck a removed sensor, but rolled zero sensors because it counted the cards present rather than the sides lost. Require at least one roll per touched side, keep unaffected offers and the unrelated reservation, and settle only one pick. Repeat with a whole pair: neither original half can return. If an invalid ID resolves to any row, fail before updating the ledger.

Reproduce the ledger with `node --test test/accessory-remove.test.js` (narrow redraw and cap gate cases). The seed-12 `tools/binding-input-check.mjs` probe exercises the bag cancellation and confirmation in the browser. These fixtures measure transaction behavior; whether players understand or accept losing a pair needs a human session.

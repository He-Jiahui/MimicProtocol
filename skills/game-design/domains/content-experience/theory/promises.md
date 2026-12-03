# Every sentence is a promise with a consumer

Interface copy, banners, quest rows and codex lines are claims about the simulation. A claim has a **producer** (the string), a **consumer** (code that makes it true) and a **witness** (a player action that would reveal a lie). Delete or replace any one and the sentence keeps shipping. Nothing crashes.

The reference shows the mechanism at scale because it changed genre during development. It grew from a carry-loot-out game into a staged arena game. Systems were switched off; sentences were not. Traced examples (all **R-E1**): a shop subtitle still speaks of carried goods that no longer exist; a quest asks for contracts that can never be generated; a hazard banner recommends cover that the new room builder never places; the career desk names one key while another key works; a hidden quest tab still pays money that no screen explains.

Three consequences matter for DarkSignal, which also changes fast:

1. **Hiding is not removing.** A hidden panel whose rules still run produces unexplained rewards. A visible panel whose rules stopped produces impossible goals.
2. **Advice decays faster than numbers.** Nobody tests advice. A player who follows false advice and dies blames themselves once, then stops reading.
3. **Predicates must be shared.** If a cue says "press now" from one distance test and the action uses another, the promise fails at the boundary. The reference's rescue cue turns green on a *rounded* 4 m with no sight test; the rescue needs under 4.0 m *and* sight.

The remedy is cheap: derive the sentence from the same function the simulation calls, or test that they agree. Operation: [audit-promises](../operations/audit-promises/SKILL.md).

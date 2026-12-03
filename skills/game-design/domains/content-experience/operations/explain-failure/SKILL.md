---
name: explain-failure
description: "Show cause, counter, loss and next action after failure, and truthful assist state for a downed ally."
---

# Explain the failure and the assist

[Theory](../../theory/model.md) → [checks](../../rules/checks.md) → [transfer gate](../../rules/transfer-gate.md) → cases: [reference](cases/reference.md) · [DarkSignal](cases/darksignal.md)

**Use when** a run ends, an attempt fails, an ally needs help, or a player cannot say why.

1. Record the **cause record** at the hit: source kind, attack, amount, health before, whether it was telegraphed, time. Keep the last three hits. Never reconstruct it on the screen.
2. Lead the card with one sentence: *who did what*. Follow with one counter from the [counterplay entry](../teach-counterplay/SKILL.md) for that source. If none exists, say nothing rather than generic advice.
3. Show **lost** and **kept** side by side before statistics.
4. Offer the next action that fits the failure: same loadout again, repair, range with this attacker, change route. First focus goes to the safest common one.
5. Put detail behind disclosure. Put *cause, counter, lost, next* in front of it.
6. Keep the world visible for a beat with a named state. Do not remove the operator silently.
7. For allies: one line each, outside the aim box: `name · state · distance · direction`; change shape *and* text when help is possible now; same predicate as the action.
8. Match tone to importance. A failed drill is one line; a lost run is a card; a lost chapter attempt names the kept facts.

**Checks:** CX-14, CX-15. Kill the operator once per enemy kind and once per environment source; cause coverage must be 100%.

**P5 practice:** Keep the terminal cause separate from recent injuries. For a recovery picker, carry that cause across reload and read the final cargo disposition only after confirmation. [Worked cases](cases/settled-endings.md).

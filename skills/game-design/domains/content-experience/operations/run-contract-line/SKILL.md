---
name: run-contract-line
description: "Give each contract live terms, a reachable state, one death rule and an attributable payout."
---

# Keep every contract readable and reachable

[Theory](../../theory/model.md) → [checks](../../rules/checks.md) → [transfer gate](../../rules/transfer-gate.md) → cases: [reference](cases/reference.md) · [DarkSignal](cases/darksignal.md)

**Use when** authoring, reviewing or retiring a contract, job, quest line or goal.

1. Write the row in a fixed order: **verb + count · where · pay · on death · deadline**. If one is "none", write it.
2. Prove reachability from a fresh profile *and* from an old save. Count unsatisfiable rows; require 0.
3. Give the live count a field reader. A count that exists only in a menu cannot steer the next minute.
4. Use one word per death rule. Different rule, different noun.
5. Completion shows three receipts in order: the world fact, the count reaching its end, the payout with the contract's name.
6. Failure and abandonment say what is kept. Partial progress has a stated rule.
7. Unlock claims name a lock that exists. No "opens the cold store" without a door.
8. Offer, do not owe: accept, set aside and abandon are available at the same place.

**Checks:** CX-12, CX-19; [audit-promises](../audit-promises/SKILL.md) for retirements; [quest-consequences](../../../narrative-causality/operations/quest-consequences/SKILL.md) for story facts. Contracts never gate deployment, exploration or leaving.

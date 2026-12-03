---
name: leave-with-stakes
description: "Frame leaving, continuing and losing with numbers taken from settlement, and always keep a way out."
---

# Let the player leave with the stakes in view

[Theory](../../theory/model.md) → [checks](../../rules/checks.md) → [transfer gate](../../rules/transfer-gate.md) → cases: [reference](cases/reference.md) · [DarkSignal](cases/darksignal.md)

**Use when** a run can be ended by choice, extended for more, or lost.

1. Build the **stake pair** from the settlement function: `leave now`, `fail from here`, `kept either way`. Show what the player would care about, not every term.
2. Place it at three moments only: before deploying (what is at risk), when leaving first becomes possible (the choice exists), and at each *continue* offer (what changes). Keep one compact live line between them.
3. Make continuing cost something real and bounded. If failing pays about the same as leaving, the choice is theatre.
4. Continuing must never remove the exit. State the next time the player can leave.
5. State exit conditions on the exit itself, with progress, in the same words everywhere.
6. Make quitting never pay worse than deliberate death, and never better than leaving properly.
   Steps 3 and 6 are audit questions. Report a failing ratio; changing settlement is a separate approved package.
7. After return: show the world or wallet change, then one next step.

**Checks:** CX-9, CX-17. Compute leave and fail at five moments of a seeded run and compare with the displayed pair. A ratio near 1 at a "big decision" is a finding, not a pass.

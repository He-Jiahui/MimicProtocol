---
name: inventory-interaction
description: "Move, refuse or cancel an item without losing its identity in Mimic Protocol design or review."
---

# Move, refuse or cancel an item without losing its identity

[Theory](../../theory/model.md) → [rules and units](../../rules/checks.md) → [worked cases](cases/worked.md).

Start with the decision: inspect, take, move or cancel. Preserve spatial placement when occupied cells actually matter; a list is sufficient for choosing a bonus without packing it. Specify how click/tap selection, keyboard focus and drag arrive at the same placement result. Show the carried item, valid cells and why a placement failed without relying on color alone.

Walk a failed placement and a cancellation: the item must still be accounted for, the first Back cancels the carry, and a later Back returns to the invoking mode. Keep gameplay input from acting on the same press. Read the [inventory grid recipe](https://github.com/rbergman/dark-matter-marketplace/blob/9c1ba3ac7313cf8468eebe457dbd755cdf724bd9/plugins/game-dev/skills/situational-ui/SKILL.md); the shell owner decides whether the world is live, and the range owner decides whether a pick can persist.

Ported from the locally authored t325u brief; reading links point to the original pinned sources.

Start with an item ledger by identity and slot. Walk invalid and valid moves using drag and focus; inspect the multiset after every interruption. A choice list is not a packing grid.

Study trail: t325u inventory-interaction; test/raid-bag.test.js; APG focus guidance. See [source decisions](../../../../provenance/SOURCES.md).

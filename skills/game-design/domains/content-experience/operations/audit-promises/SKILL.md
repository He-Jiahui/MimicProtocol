---
name: audit-promises
description: "Find sentences with no live consumer, then repair, derive or remove them together with their rules."
---

# Audit what the game says

[Theory](../../theory/model.md) → [checks](../../rules/checks.md) → [transfer gate](../../rules/transfer-gate.md) → cases: [reference](cases/reference.md) · [DarkSignal](cases/darksignal.md)

**Use when** a system was removed or changed, content is merged from several packages, or a player reports "it said X". Read [promises](../../theory/promises.md) first.

1. Collect claims from prompts, cards, tooltips, banners, codex, settings, guide table, debrief. Scope to the surface you are changing.
2. For each claim write: **producer** (file), **consumer** (function that makes it true), **witness** (player action that would expose it), **status**.
3. Status is one of: *true* · *stale* (rule changed) · *orphan* (no consumer) · *silent* (rule runs, nothing says so) · *unreachable* (consumer exists, player cannot trigger it).
4. Repair in this order: derive the sentence from the rule → test that they agree → rewrite → remove sentence **and** rule together. Never hide only one half.
5. Check both languages' keys exist. Hand translation to its owner.
6. Run the same audit for clocks: does the claim's timer stop when the game stops?
7. Record what you removed, so that nobody re-adds it from an old document.

**Checks:** CX-18, CX-19. Exit condition: zero orphan, stale or silent rows in the changed surface; others are listed with an owner.

**P5 practice:** Repeat the audit across the boundary where a figure changes owners: selection is provisional; the confirmed receipt is final. Test paid advice at its price and one unit below. [Worked cases](cases/receipt-readers.md).

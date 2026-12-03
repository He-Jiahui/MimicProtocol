---
name: bind-trigger-effect
description: "Design or review a trigger-and-effect item pair: who owns the damage, how much charge an event pays, what the effect spends, and what bounds it, in Mimic Protocol."
---

# Bind a trigger to an effect without a runaway

[Theory](../../theory/model.md) → [rules and units](../../rules/checks.md) → [worked cases](cases/worked.md).

Use this for an in-raid item that reacts to something the player does. It owns four decisions: attribution, charge, spend and bound. Placing the meter on screen belongs to [hud-layout](../../../ui-layout/operations/hud-layout/SKILL.md). Its flash belongs to [paint-hud-event](../../../ui-choreography/operations/paint-hud-event/SKILL.md).

## Work in this order

1. **Follow the cause.** List every delivery of the skill: direct hit, later tick, trap, summon, echo. Give all of them one origin. Do not use the printed damage label as identity.
2. **Measure the event rate per class** before choosing a number. Count merged simulation steps, not raw hits.
3. **Price the event.** Frequent events pay little, rare events pay a lot. Aim every sensor at 20–45 points per engaged second at level 1, then let class affinity shift it.
4. **Price the effect in points.** One point has one value. Area, delay and control come out of the same budget.
5. **Bound it three ways.** A token bucket limits intake. No effect feeds the sensor kind that started it. A link pays 20% from the receiver's own bucket, to one receiver.
6. **Attack the bound.** Flood every sensor for a whole raid at several levels. Spending must equal the sum of the caps, plus stored bursts if buckets start full. Then state what area, pool and zone add to the damage.
7. **Simulate growth against the monster curve** for a fast planner and a slow random drafter. Put both curves on one baseline, minute 0, and check the level gain per pick against the code. Read the 10th percentile, not only the median.
8. **Look for a cheap swap.** If rebinding is nearly free while the bag freezes the game, one strong effect will serve every sensor in turn. If the cost is a closed combat gate, rebinding is unavailable for most of a raid. Charge the swap in simulation time.
9. **Try the first item alone.** If it changes nothing, the design has an empty growth node.

| Copy a case | Why this fixture? |
|---|---|
| [Worked pairs](cases/worked.md) | Multi-fire, frequent against rare, late derived hits, and an event with no target |
| [Losing settings](cases/losing.md) | Half a pair, no catch-up, a cast-ticket rule, a link with several receivers |
| [Transfer from other games](cases/transfer.md) | Lost overflow, flat grants that overfire on weak enemies, chain masks, hidden cooldowns |

Evidence ends at E2. Bot and paper results are not human sessions. Full design: [DESIGN-X-ITEM-RUNES-1](../../../../../../DESIGN-X-ITEM-RUNES-1.md). Probes: [practice ledger](../../../../practice/x-item-runes-1/README.md).

**When the system exists**, copy [five live comparisons](cases/live-bindings.md): bind/reload, delayed attribution, capped charge and batching, paid Assemble, and migration to equipment. Report the receiver's token debit separately from damage. A zero-cost station interaction must not become a second upgrade receipt. See the [retuned model and live fixtures](../../../../practice/x-item-runes-1/implementation.md).

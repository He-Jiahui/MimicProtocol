---
name: mimic-ui-layout
description: Choose a screen's attention mode, classify its content, fit the field HUD to safe edges, and prove controller access against actual game decisions.
---

# Lay out one game decision

Start with one failure in a reproducible state: for example, **explore + urgent surge + populated operator meter on a 320px-wide touch display**. Determine whether it is missing information, competing information, off-screen controls, wrong input ownership or stale feedback. A redesign that only reduces a screenshot's pixel count may actually make the game harder to operate.

1. Decide who needs to aim, compare, command or read using [attention theory](theory/attention.md). Write the four IA rows before choosing a slot.
2. Apply [the eight rules](rules/contract.md). Search the [source ledger](../../provenance/layout.md) from a concrete failure tag; upstream layout samples are not project requirements.
3. Imitate a [field](operations/field/README.md), [command](operations/browse/README.md), [reading](operations/read/README.md), or [offer](operations/offer/README.md) case. Preserve that case's constraints; e.g., a pack's move grid is a meaningful layout, whereas all skills do not belong in a permanent vertical list.
4. Run the actual game at the affected scale and input. Use `tools/layout-probe.js` to measure visible instrument bounds. Record world mode, attention mode, active data, viewport and scale; measure before and after. Test navigation separately from geometry.
5. Use the [review pipeline](../../pipeline/layout-review.md). Append a reasoned change to the relevant case when practice exposes a counterexample. See the [X-UI-LAYOUT-1 review](../../pipeline/layout-practice.md) for an example of reporting progress without claiming human evidence.

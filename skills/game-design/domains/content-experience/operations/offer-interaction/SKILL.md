---
name: offer-interaction
description: "Offer one operation at the object, with its control, cost, eligibility and recovery."
---

# Offer one operation at the thing it acts on

[Theory](../../theory/model.md) → [checks](../../rules/checks.md) → [transfer gate](../../rules/transfer-gate.md) → cases: [reference](cases/reference.md) · [DarkSignal](cases/darksignal.md)

**Use when** a player misses a usable object, presses E and gets something else, or pays by accident. Placement and size are implemented by X-UI-PROMPT-1; this leaf owns *what the offer says and whether it is true*. If that package's final placement differs, its measured receipt wins for geometry.

1. **Before range: the object speaks.** Give every usable object one shared world mark (floor ring, outline or light) that says "usable", differing by *shape* for take / pay / danger. No text yet.
2. **In range: one sentence.** `glyph · verb object · cost`. Eight words is a working ceiling. Detail belongs to an inspect action or the receipt.
3. **Resolve once.** One function returns the target; prompt, highlight and press all read it. Order: continuing operation → rescue → aimed object inside reach → nearest. Hold the choice until another wins by 0.3 m or by aim (trial).
4. **Say the cost in its state.** Affordable, unaffordable and free each differ in text as well as colour: `60 Credits`, `60 Credits · have 38`, `key: free`.
5. **Answer a refusal in the same step:** reason plus shortfall, one short sound, no state change.
6. **Take payment at completion.** Show progress inside the prompt. Cancel is free. Resume is stated if it exists.
7. **Clear** on leave, completion, death, mode change. No idle pulse.

**Checks:** CX-1 to CX-5, CX-16. Sample overlaps: two equal objects, aimed-far versus unaimed-near, object behind a wall, object on another floor, offer lost mid-progress.

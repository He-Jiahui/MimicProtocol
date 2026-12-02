# Rules: Reserve the playfield for looking and aiming

[Theory and rationale](../theory/model.md)

1. Sketch landscape first. Use edge anchors and horizontal strips, short labels/icons/bars rather than paragraph cards. Count the union of visible HUD cluster bounding boxes (including backdrop, touch controls and optional meter; exclude transient world markers, log them separately) divided by viewport area in CSS px. Aim ≤20%; 20–25% requires naming the necessary clusters; >25% fails this design budget. On a separate mask, reserve the centered 40% width × 40% height for aim: zero persistent cluster intersection. Sparse views need not fill the budget.

2. Test 1366×850, 844×390 and 390×844; subtract safe insets for placement, retain full viewport for the denominator. Show the longest label, alert and optional meter together. Every interactive item must have reachable, visible gamepad focus; numeric fit does not prove recognition. Project try-size 44×44 CSS px for touch controls; the W3C 24×24 minimum has exceptions and is not a touch comfort guarantee.

Apply these rules:

- [Budget the Experience HUD around the aim point](../operations/hud-layout/SKILL.md) → [case shelf](../operations/hud-layout/cases/worked.md)

Before accepting a compact layout, verify the actor is in the requested world and the current task has a reachable complete readout. Recompute both the source package’s central third and this shelf’s 40% mask on populated rows. [Measured counterexample](../operations/hud-layout/cases/spindle-field.md).

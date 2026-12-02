---
name: hud-layout
description: "Budget the Experience HUD around the aim point in Mimic Protocol design or review."
---

# Budget the Experience HUD around the aim point

[Theory](../../theory/model.md) → [rules and units](../../rules/checks.md) → [worked cases](cases/worked.md).

Take the visible information set from the mode owner. Sketch its highest-priority decision at a narrow touch viewport and a wide desktop viewport. Protect the aiming area, account for safe insets and expanded labels, and make focus and critical status legible without relying on color. Check a real mode switch: the incoming surface must show current values immediately and the outgoing controls must stop receiving focus.

Read the [upstream skill](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/93d39af1870675611f2542b4aa417cd42b2314a0/skills/disciplines/game-ui-ux/SKILL.md) and its [layout and flow guide](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/93d39af1870675611f2542b4aa417cd42b2314a0/skills/disciplines/game-ui-ux/references/layout-and-flow.md) for the relevant layout problem. Use the design checks in the browser; the Godot and Unity examples are reference only. This skill does not decide which events, inventory actions or messages exist.

Ported from the locally authored t325u brief; reading links point to the original pinned sources.

Identify the actual play mode behind the design label, draw persistent cluster rectangles, union the clipped masks and test the central keep-out separately. Then walk focus on real input hardware when available.

Study trail: t325u hud-layout; awesome UI, Studios UX, agentic readability; W3C target-size example; REPORT-X-METER-1c.md. See [source decisions](../../../../provenance/SOURCES.md).

Retrieve the [field cases](cases/worked.md): distinguish a budget sketch from the package fixtures for exploration deadlines, a lesson handoff, range retry/configure, enabled meter or touch rotation. Switch to [layout-sheet](../layout-sheet/SKILL.md) once the player opens a map, bag, reader or offer.

Integrated comparison: [Measure the occupied union and both central masks with the requested world, objective and populated meter actually visible.](cases/spindle-field.md)

[Measure the active boss and range slots](cases/occupied-navigation.md). Confirm the threat is active, both vitals have a readable span, and all painted text fits. A thin or collapsed rectangle is not a successful control.

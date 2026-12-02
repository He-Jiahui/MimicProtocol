---
name: mode-shell
description: "Transfer input and return focus across modes in Mimic Protocol design or review."
---

# Transfer input and return focus across modes

[Theory](../../theory/model.md) → [rules and units](../../rules/checks.md) → [worked cases](cases/worked.md).

Describe the transition before laying out the screen. For each affected mode, record its player decision, what can interrupt it, who receives input, whether world time advances, and where Back, death or interrupted entry returns. Reuse components when those answers agree. A shared HUD with extra panels does not define a mode.

| Mode | Decision the surface must support |
| --- | --- |
| Hub | Choose preparation or a destination; identify where Back returns. |
| Mainline | Read the one current event and act on it without competing invitations. |
| Free exploration | Choose among available opportunities without a mandatory lesson. |
| Training range | Choose a repeatable practice setup; distinguish retry from leaving. |
| Elevator | Select or confirm a destination; account for cancel and arrival. |
| Inventory | Inspect or move an item; explicitly decide whether the underlying world continues. |
| Comms | Read or dismiss a message; distinguish opening the comms view from a radio line during action. |

For an overlay mode, keep the return mode and selection. Check that the press that opened a surface cannot confirm the next action, Back unwinds one decision, and leaving a hidden tab does not silently resume danger. Read the [browser shell recipe](https://github.com/rbergman/dark-matter-marketplace/blob/9c1ba3ac7313cf8468eebe457dbd755cdf724bd9/plugins/game-dev/skills/game-shell/SKILL.md) for examples; its pause policy is a design choice, not a platform requirement.

Ported from the locally authored t325u brief; reading links point to the original pinned sources.

Use the ported mode table. For each crossing write the two owners, clock policy, return target, held input and interruption. Do the return journey before specifying the transition art.

Study trail: t325u mode-shell; APG modal focus; src/ui/hud-modes.js. See [source decisions](../../../../provenance/SOURCES.md).

Use [P1/P2 and I1–I3](cases/worked.md) for pause/map open-close and moving focus into a decision versus leaving it alone for an information banner. Move/cancel inside an already-open bag belongs to [inventory-interaction](../inventory-interaction/SKILL.md).

[On leaving a sheet, compare the world ray with screen center and verify a stationary edge pointer causes zero rotation. Also check the viewing direction after a deliberate recenter.](cases/shoulder-center.md)

# Rules: Who owns input while the surface changes?

[Theory and rationale](../theory/model.md)

1. Container enter ≤200 ms, exit ≤150 ms; one entrance per container. Optional child accent may stagger by 12–20 ms if it never delays selection. Bind focus, hit targets and action before first visibility. A fresh press during entrance works; the opener held across the boundary does not count as a fresh press. On dismissal transfer ownership once; fading ghosts never receive hits. In reduced motion make the state change immediate (0 ms) and keep the same focus path.

2. Measure from state change to settled container using wall time; separately log first visible, first accepted fresh input, action count and return focus. Probe at first visible frame, midway and after settle; repeat with keyboard, pointer and pad and with two quick presses. Zero visible dead controls, duplicate commits or leaked gameplay actions. A carry cancel unwinds one decision; it is not a panel exit.

Apply these rules:

- [Reveal a reward without withholding the choice](../operations/reveal-choice/SKILL.md) → [case shelf](../operations/reveal-choice/cases/worked.md)
- [Transfer input and return focus across modes](../operations/mode-shell/SKILL.md) → [case shelf](../operations/mode-shell/cases/worked.md)
- [Move, refuse or cancel an item without losing its identity](../operations/inventory-interaction/SKILL.md) → [case shelf](../operations/inventory-interaction/cases/worked.md)

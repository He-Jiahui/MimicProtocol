---
name: clear-the-reticle
description: "Assign each message to world, reticle, edge, transient or sheet so the aim stays clear and the verb stays visible."
---

# Keep information off the aim, not out of sight

[Theory](../../theory/model.md) → [checks](../../rules/checks.md) → [transfer gate](../../rules/transfer-gate.md) → cases: [reference](cases/reference.md) · [DarkSignal](cases/darksignal.md)

**Use when** a message needs a home. Geometry limits belong to [hud-layout](../../../ui-layout/operations/hud-layout/SKILL.md). This leaf decides *which band* a message deserves.

| Band (trial distances at 1600 px wide) | Belongs here | Never here |
|---|---|---|
| **World** on the object | usable mark, exact place, danger area, path | paragraphs |
| **Reticle** 0 to 60 px | aim, spread, hit mark, class pips | any sentence |
| **Near** 60 to 270 px from reticle, operator or object | the **one** live operation prompt and its progress; damage direction; route tick | status, lore, rewards, second prompt |
| **Edge** | vitals, skills, task, map, assist lines, receipts | the only copy of an operation prompt |
| **Transient lane** | urgent warnings, coalesced receipts | anything that must be read to continue |
| **Sheet** opened by the player | comparison, detail, history, rules | live danger |

1. Ask: *what is the next input this changes, and within how many seconds?* Under 2 s → world, reticle or near. Under 30 s → edge. Otherwise sheet.
2. One near sentence at a time. A new one replaces or waits; it never stacks.
3. Compute occupancy of the middle third for settled chrome (0 px²), and for transients separately: *px² × seconds*.
4. Declare the exception for the prompt: kind, maximum size, exit event. Exceptions without an exit are panels.
5. Move words to marks when the position is the information; move marks to words when the cost is the information.

**Checks:** CX-16, CX-1. Test shoulder and top-down; test 75%, 100%, 150% HUD scale.

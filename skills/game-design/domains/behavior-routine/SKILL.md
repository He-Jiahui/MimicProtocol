---
name: behavior-routine
description: Diagnose or design how enemies, bosses and friendly NPCs show what they are doing, what they decided, and when the player has an opening, in Mimic Protocol. Use when attacks feel unfair, bodies feel random, or a follower silently stops.
---

# Make the routine readable

A routine feels alive when a player can **notice** the state, **predict** the next decision, and **recover** with a known answer. Intelligence the player cannot observe does not exist. Start with the [theory](theory/model.md), name the failing row in the [checks](rules/checks.md), then copy the closest case.

| The player says or does | Load |
|---|---|
| "I could not tell what it was about to do" / "when do I hit back?" | [telegraph-intent](operations/telegraph-intent/SKILL.md) |
| "It saw me out of nowhere" / "did it lose me?" / "is that one on to me?" | [stage-contact](operations/stage-contact/SKILL.md) |
| "They all hit me at once" / "something off screen got me" | [share-the-attack](operations/share-the-attack/SKILL.md) |
| "Where did my escort go?" / "what is the ally doing?" | [follow-and-support](operations/follow-and-support/SKILL.md) |

**Owns** the visible form of a decision: state marks, calls, shapes, recovery marks, off-screen priority, follower status. **Does not own** the decision itself. Changing who may attack, how fast, how far or how hard is combat work and needs John's own package ([list](operations/share-the-attack/cases/darksignal.md#g5-a-real-cap-is-a-separate-package)). It also does not own the advice text ([teach-counterplay](../content-experience/operations/teach-counterplay/SKILL.md)), the strength of an impact ([rank-and-release](../vfx-rhythm/operations/rank-and-release/SKILL.md)), or the geometry of the HUD ([hud-layout](../ui-layout/operations/hud-layout/SKILL.md)).

DarkSignal has no behaviour tree. `updateEnemies` in `src/sim/raid.js` switches on `e.state`, and `hunterBrain` in `src/sim/behave.js` switches on `e.kind`. Do not add one to satisfy this shelf, and do not copy the reference's state names, timings or code. The [transfer gate](../content-experience/rules/transfer-gate.md) applies to every borrowed method.

Evidence tags: **R-E1** traced in the reference, **D-E2** run in Node by the [probe](../../practice/x-esc-skills-2/measure.mjs) at `756d4bc1`, **D-E1** traced, **E0** proposal. No case is E3.

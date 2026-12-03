---
name: comms-delivery
description: "Keep an enduring lesson and expire a stale instruction in Mimic Protocol design or review."
---

# Keep an enduring lesson and expire a stale instruction

[Theory](../../theory/model.md) → [rules and units](../../rules/checks.md) → [worked cases](cases/worked.md).

Classify each line by what makes it useful: a lesson the player needs time to read, an instruction valid only while an event is active, or optional chatter. Derive eligibility from the active mode and world state. When the player resolves or abandons an event, withdraw stale directions from the queue as well as the screen. Do not replay muted side-event chatter in a burst when the player enters free exploration.

Give urgent information precedence without stealing input. Keep deliberate reading in the comms view distinct from delivery during action. Check a lesson interrupted by combat and an event that ends before its line appears. Read the [radio recipe](https://github.com/rbergman/dark-matter-marketplace/blob/9c1ba3ac7313cf8468eebe457dbd755cdf724bd9/plugins/game-dev/skills/in-play-comms/SKILL.md) for the distinction between an enduring lesson and a momentary instruction; quest and onboarding owners decide what is taught.

Ported from the locally authored t325u brief; reading links point to the original pinned sources.

Classify the line by what would invalidate it. Track queued, visible and historical copies separately. Use a scripted timeline that interrupts one line and invalidates another.

Chapter order changing while the old radio call survives? Retrieve [D1: skip the radio](../../../evaluation-gates/operations/review-evidence/cases/chapter-probes.md); compare the stale order, the fresh card and the visible prop at the same step transition.

Study trail: t325u comms-delivery; src/ui/hud-modes.js relayHold; test/speakers.test.js. See [source decisions](../../../../provenance/SOURCES.md).

For a worked comparison on the integrated ward, follow [expiry inside one numbered task](cases/spent-survey-order.md).

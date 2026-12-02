---
name: launch-burst
description: Convert a self-propelled dash, lunge or charge into a calibrated momentum impulse and verify the actual swept footprint.
---

# Launch a burst from force

[Theory](../../theory/model.md) → [rules](../../rules/checks.md) → [operator](cases/operator.md), [aimed and mirrored](cases/footing.md), [hostile](cases/hostiles.md).

1. Trace the release **and every update**. Search for kit-owned dash objects, absolute interpolation/landing snaps, copied summon commands and attacks whose names never mention a dash. Record units and the independent force/collision owner before editing. A warning line is evidence of intent, not a motion source.
2. Keep the kit's existing release. Pass its direction, authored distance, duration and body mass to `launchBurst`. This applies one instantaneous force impulse to a momentum contribution. `advanceBurst` consumes `min(dt, remaining)`, reads velocity from live momentum, and plants at expiry. Do not assign a dash velocity, call the launcher per tick, or turn a disappearing target into a new endpoint.
3. Combine loads over their **overlapping time**, then pass integrated displacement through the actor's normal locomotion boundary. In a batched frame sweep at the actor's clearance (the Double already samples at 0.25 m). Run contact at resolved positions; a path hit is not the same callback as a landing. Keep collision views private to their approved move. Stop or continue against a wall according to that attack's existing rule.
4. Replay fine, irregular and full-window ticks. Apply a known second impulse to catch a stale cached velocity; inject a separate shove to challenge the stop. When an old timer overran by a fraction of a frame, compare its shipped fixed-clock endpoint and a whole encounter before choosing the new duration. Keep the failed comparison and send the frozen files to an independent reviewer. Use the [practice ledger](../../../../practice/x-dash-impulse-1/REVIEW.md) as a model for the next handoff.

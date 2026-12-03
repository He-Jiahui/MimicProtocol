# Prove the cause, then inspect its presentation

1. **Release.** Name the event, the owner of its charge, and the unit of count. Sample the spray at the emitter before applying any field. Hold the random sample fixed while changing receivers: the number of launches and their initial velocities must stay fixed. Then hold receivers fixed and change the sample. Count launches, not points still visible from prior pulses.
2. **Field.** Store position (m) and velocity (m/s) on the particle. At its current position, compute each live source's force in the same coordinates; exclude the emitter by identity, not by zero distance. Sum the signed vectors, divide by mass to obtain acceleration (m/s²), then integrate velocity and position on the simulation clock. Mirror a source to expose a sign error. Remove it to expose a cached destination. A coincident source must be finite; a distant source must obey the declared range law.
3. **Time and space.** Document the largest integration interval and the exact age at expiry. Sweep for contact along the small segment actually traveled on each step. A line between trap centers can hit an enemy the spark never approached; an endpoint-only check can miss a body it crossed. In variable-rate simulations compare the same elapsed time under different step partitions; specify a distance tolerance before tuning. A bounded variable step is not a mathematical guarantee of identical paths.
4. **Feedback and rest.** Sample render geometry and damage against the same world positions and floor heights. Compare the routine particle with the larger trap blast; measure finite lifetimes and count residual geometry after the emitter stops. At higher trap counts compare simultaneous heads and eligible hit frequency per hostile separately. Human recognition of the bend should have its own playtest: a numerically curved trajectory need not be perceptible at the current zoom.

Use the [worked release, field and interruption cases](../operations/integrate-field/SKILL.md) for setups, including counterexamples that should stay straight.

# Conditions for an authored burst

| At this event | Record this evidence | Reject the candidate if… |
|---|---|---|
| Release, high priority | Mass, normalized heading, target open-ground distance D and duration T; position immediately before and after. For the current drag-free burst component, J=mD/T. | Cast already moved the body, set its velocity, or reapplied launch on a second tick. With drag or another sustained force on this component, do not reuse D/T without remeasuring the trajectory. |
| Transit, high priority | Sample half-time, last partial tick and first inactive tick; change the sampling interval. Include a perpendicular shove with a longer lifetime. | A stored endpoint takes over, the footing skips a wall, or ending the launch steals the rest of the shove. |
| Contact/cancel, critical | Sweep accepted footprints, then strike; try a midpath body, wall, closed arena, disappearing/moving target, and drop. Record hit count, cooldown, payment and landing calls. | A rejected position pays, a final callback fires twice, an untraveled path hits, a return warp occurs, or a fall resumes a stale attack. |
| Return to rest and feedback | Sample after the timer and after outside forces end. Compare an M1 stride with a true dodge; inspect their cue/iframe producers. | Zeroing the body makes the rest result pass, or a small M1 step acquires S protection/sound. |

Use fixed simulation seconds, metres and game-mass N·s. Keep a control with the real class build: direction variants, hit/miss refunds, landing effects and distance upgrades read more than the base coefficients. Grade machine traces E2; ability to recognize or time a dodge on a device needs a human witness.

# Trace the event, its budget, and its cancellation

1. Record units at release, not just the endpoint. A producer writing two metres now is measurably different from a consumer reaching two metres after 240 ms. Count the cast separately from the first tick.
2. Use an impulse for a single blow, sustained acceleration when the field still acts, and braking when energy is lost. Decide whether the source is the original contact or a moving target. Measure the first sample, a reversal, the terminal sample and a later zero-input sample. Measure existing damage and range separately from timing.
3. If a cast promises a contact time, solve the trajectory within that time. If it promises gravity instead, derive the landing time from the release height. An analytic position can already be the integral of acceleration: check its second difference before replacing it.
4. Trace the legal path, not just start and end. Ask the floor, walls, low props, shelter and receiver eligibility separately. Bound the active part of a tick by the event's remaining life. Keep at least one inverse where contact must fail. Reaching a reward volume and resolving the reward can be two different ticks: check the order against a second reward queued in the same scene.
5. Test the actual consumer: collision body for a projectile, event resolver for a damaging drop, pose root for a corpse. A changed sprite does not prove changed collision. Keep authored movement if the intermediate positions have no gameplay meaning or change an unrelated priced decision; name the owner and reopening trigger.

[Run the operation](../operations/audit-motion/SKILL.md).

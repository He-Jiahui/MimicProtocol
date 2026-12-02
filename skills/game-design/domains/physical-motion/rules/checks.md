# Conditions for an authored burst

| At this event | Record this evidence | Reject the candidate if… |
|---|---|---|
| Release, high priority | Mass, normalized heading, target open-ground distance D and duration T; position immediately before and after. For the current drag-free burst component, J=mD/T. | Cast already moved the body, set its velocity, or reapplied launch on a second tick. With drag or another sustained force on this component, do not reuse D/T without remeasuring the trajectory. |
| Transit, high priority | Sample half-time, last partial tick and first inactive tick; change the sampling interval. Include a perpendicular shove with a longer lifetime. | A stored endpoint takes over, the footing skips a wall, or ending the launch steals the rest of the shove. |
| Contact/cancel, critical | Sweep accepted footprints, then strike; try a midpath body, wall, closed arena, disappearing/moving target, and drop. Record hit count, cooldown, payment and landing calls. | A rejected position pays, a final callback fires twice, an untraveled path hits, a return warp occurs, or a fall resumes a stale attack. |
| Return to rest and feedback | Sample after the timer and after outside forces end. Compare an M1 stride with a true dodge; inspect their cue/iframe producers. | Zeroing the body makes the rest result pass, or a small M1 step acquires S protection/sound. |

Use fixed simulation seconds, metres and game-mass N·s. Keep a control with the real class build: direction variants, hit/miss refunds, landing effects and distance upgrades read more than the base coefficients. Grade machine traces E2; ability to recognize or time a dodge on a device needs a human witness.

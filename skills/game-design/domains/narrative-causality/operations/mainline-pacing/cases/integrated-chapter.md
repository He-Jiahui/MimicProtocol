# Cases: Arrange a taught segment and hand it back to exploration

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [procedure](../SKILL.md)

These are worked design or review exercises. Existing behavior is identified by source; proposed timings and trial traces are not new game behavior or observed player sessions.

Study trail: t325u mainline-pacing; src/sim/mainline-track.js and src/sim/mainline.js; gd-pacing-progression; GameForge; ink; AISkills topic only. [External examples and transfer limits](../../../../../provenance/FIELDNOTES.md).

## 1. T5 intercept → shared roof → street nest

**Set up.** Both carriers have completed the street survey and evacuation. The interception clock at T5 makes the handset urgent. Once claimed, the car (Well) or stairs (Arcade) leads to the same T6 pad. Make no separate visit to the Deployment Lift between these tasks.

**Work it.** Compare the [two physical histories and costs](../../quest-consequences/cases/integrated-chapter.md). On a controlled Well ascent at 24 simulation steps/s, count distinct new demands from the roof arrival in each of two 20 s windows. Do not count each shot as a task or report test relocations as natural travel times.

**Decide.** The [combined-tip replay](../../quest-consequences/cases/replay.mjs) recorded three waves and the T7 direction in the first window (12 demands/min), zero in the second. The operator can remain on the roof. T7 then asks for a street nest, not normal traffic or another deployment. Cases 2–3 below exercise the retired event-course fixture, not the public Chapter 1.

## 2. Crate to siren

**Set up.** Use existing ordinary terms: Supply Drop holds within 5 m for 30 s; Swarm Siren asks the player to trigger a fight and stay within 30 m for three waves. Guided terms can be lighter. Draw the transitions across deployments, not three waves as three new verbs.

**Work it.** Locate crate [1] → hold [3] → choose pick [2] → later choose siren start [3] → defend [4] → recover [1]. Mark side calls held during lessons and sample immediately before/after NORMAL TRAFFIC. Do not promise ordinary timers for guided first attempts.

**Decide.** Require one explicit start decision at siren, zero new instructions in the reward valley and normal events restored after the actual handoff. If both require only standing on a marker, the intended increase in agency is absent.

## 3. Missed second device

**Set up.** After first payout let the operator search independently; the guided stage hints at 30 s, linked at 60 s, full gives no location hint. Test one run that finds a second device early and another with no available second device.

**Work it.** Trace first payout [2] → quiet observation [1] → recognize or time out [2] → resume free exploration [2]. In the no-device fixture skip the ordinary 90 s search window: the no-device path in src/sim/mainline.js waits for SETTLE (5 s) and no open choice. Do not treat a timeout as a successful recognition.

**Decide.** No repeat payout merely for time passing, no mandatory wait for absent device, and one handoff per run. A returned minimap alone does not prove suppressed opportunities returned to the world.

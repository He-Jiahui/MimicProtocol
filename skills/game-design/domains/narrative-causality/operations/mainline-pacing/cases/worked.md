# Cases: Arrange a taught segment and hand it back to exploration

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [procedure](../SKILL.md)

These are older event-lesson exercises from the catalog base `286db54863667a16bcce7f6fd6b41d0537814925`, not the public Chapter 1 at `55e36c509cfdd91a377127aca9abdb49bc08f017`. The covered/exposed approach is a paper variant; crate/siren and the second-device handoff test legacy lessons. Use the [ward peak and release](pressure-curve.md) for authored chapter pacing. Existing behavior is identified by source; proposed timings and trial traces are not new game behavior or observed player sessions.

Study trail: t325u mainline-pacing; src/sim/mainline-track.js and src/sim/mainline.js; gd-pacing-progression; GameForge; ink; AISkills topic only. [External examples and transfer limits](../../../../../provenance/FIELDNOTES.md).

## 1. Contact to clearance, with a route choice

**Set up.** Anchor to the first deployment's scan and terminal. Proposed variant, not current script: (1) orient at Shelter [1], (2) scan contact [2], (3) choose a covered long approach or exposed short one [3], (4) hack under pressure [4], (5) read the unlocked exit and travel [2].

**Work it.** Both routes reach the terminal. Record approach once: covered route keeps a safe return marker but costs a trial 12 s; short route saves that time but requires crossing the exposed lane on exit. Step 5 must read the approach and mark the corresponding return. Hold unrelated jobs through the hack; restore normal traffic at the shared handoff.

**Decide.** Walk each route twice from checkpoint. Same clearance once, different actionable exit traversal, no side invitation before handoff. Erase approach and require the two resulting exit tests to disagree. If only narration changes, the choice fails.

## 2. Crate to siren

**Set up.** Use existing ordinary terms: Supply Drop holds within 5 m for 30 s; Swarm Siren asks the player to trigger a fight and stay within 30 m for three waves. Guided terms can be lighter. Draw the transitions across deployments, not three waves as three new verbs.

**Work it.** Locate crate [1] → hold [3] → choose pick [2] → later choose siren start [3] → defend [4] → recover [1]. Mark side calls held during lessons and sample immediately before/after NORMAL TRAFFIC. Do not promise ordinary timers for guided first attempts.

**Decide.** Require one explicit start decision at siren, zero new instructions in the reward valley and normal events restored after the actual handoff. If both require only standing on a marker, the intended increase in agency is absent.

## 3. Missed second device

**Set up.** After first payout let the operator search independently; the guided stage hints at 30 s, linked at 60 s, full gives no location hint. Test one run that finds a second device early and another with no available second device.

**Work it.** Trace first payout [2] → quiet observation [1] → recognize or time out [2] → resume free exploration [2]. In the no-device fixture skip the ordinary 90 s search window: the no-device path in src/sim/mainline.js waits for SETTLE (5 s) and no open choice. Do not treat a timeout as a successful recognition.

**Decide.** No repeat payout merely for time passing, no mandatory wait for absent device, and one handoff per run. A returned minimap alone does not prove suppressed opportunities returned to the world.

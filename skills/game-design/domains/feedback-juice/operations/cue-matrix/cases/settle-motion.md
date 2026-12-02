# Operation: test the valley at the interrupt

X-DIAGNOSE-1: measurements compare launch `2e0068373f29a48ac6af8a05b38de5370fe49c71` with package `a3cf8bc6d58a260e04729dc1f65c08b91082027e`. Run named probes at the indicated source revision. No sibling gameplay fixes are included here.

### F3 · Map, bag or pause covers a live impact

At launch `Scene.updateCamera` sampled three random offsets whenever shake was positive. Covering the game set `dt=0`; the random sampling continued but the decay term became zero. Trigger `kick(.22)` on a steady pose, cover, render 120 frames; a deterministic four-value random sequence generated 360 draws, four poses, final strength .22. Do not diagnose this as a long dissipation tail: there is no working clock at all. Search `pause animation stopped while paused G4`; the testable technique is to observe more than one covered render. Local budget: zero displacement **from the first covered frame**, and no old shake on resume. Both gameplay and hub frame callers settle the camera before the covered build. See `test/diagnose-visual.test.js`, “opening a modal…”. The fixture exercises the scene; verify the actual `frozen` callers in `src/main.js` separately. Neither a human comfort claim nor a full modal UI replay follows from this probe.

### F4 · The active view still reacts and releases

Reject the alternative fix “disable shake whenever dt is zero”: a camera/aim inspection can legitimately evaluate a live pose at exactly the same timestamp. In the active camera, .22 trauma decays by 1.6 per second: budget .1375 s to zero; after nine 1/60 s steps no strength remains and the following draw has no random offset. Compare drawn eye vs steady eye during the impulse and aim before/after; see `test/cutscene.test.js` (shake never moves gameplay aim) and the modal fixture. Trigger another impact after uncovering: it must be eligible to shake. The transfer case from juicy-motion uses a decaying residual with an explicit endpoint; it does not prescribe this camera's magnitude or clock.

**Review correction:** the same stopped clock could preserve a kill mark and spread throughout a long pause. Both frame callers now use `settleCoveredFeedback` (`src/ui/play-states.js`) to clear camera trauma, hit rank, lifetime and spread before drawing. Test cover immediately after a kill, hold for 120 frames, resume with no contacts: no stale mark may return. Hold input fixed when claiming zero *trauma displacement*; rotation from live input is a different channel.

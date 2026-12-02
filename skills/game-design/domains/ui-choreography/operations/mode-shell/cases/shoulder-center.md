# Shoulder aim after a menu returns the mouse

[Operation](../SKILL.md) · [Input ownership rules](../../../rules/checks.md) · [Regression](../../../../../../../test/aim.test.js)

**Trigger.** Return from a sheet with the OS cursor near its corner. The player reported the sight leaving center and difficulty restoring the view (t459u). The same unlocked path is available during temporary Left Alt aim. A reticle painted in the middle alone cannot verify where a shot will go.

**Reproduce.** Set up the flat Annex yard at (60, 100), a settled shoulder camera at yaw/pitch zero, pointer lock off and a stationary pointer at (1520, 135) in a 1600 × 900 CSS viewport. Build input for 60 frames at 1/60 s. On `083817f7` the simulation's world aim reprojected to (1520.0001, 135.0000), **785.89 px** from center; the camera rotated by +1.76 rad yaw and −0.32 rad pitch with no device movement. Covering play for another second rotated it a further +1.76 rad. The old unlocked path used absolute position both to select the ray and to drive a continuous edge turn.

**Apply.** In shoulder mode pick from the steady screen-center ray for every input method. Use mouse movement, arrow keys or sticks to rotate the camera. Preserve free pointing on the tactical map view. When a panel owns input, discard pending mouse motion and suppress gameplay look. Home, right-stick click or a released tap inside the aim stick’s dead zone restores normal pitch and heading; dragging the stick and returning to the dead zone does not issue that command.

**Decide.** The same replay must reproject within **0.01 CSS px** of (800, 450), with zero idle change in yaw or pitch, including behind a panel. A fresh 100/−50 px mouse sweep must turn +0.24/−0.10 rad. Fire the primary at a body on that new ray while the OS cursor remains at the old edge: the body must lose HP. Recenter must work in one press without firing. On this branch the idle reprojection was (799.99999, 450.00000), and both idle yaw deltas were zero. These are automated input, projection and simulation checks. Physical comfort and human reacquisition speed remain unmeasured.

[Browser replay](../../../../../../../tools/content-review/shoulder-center.mjs) and [measured ray after moving the real page pointer, Pause, resume and Home](../../../../../../../handoff/rev-content/shoulder-browser.json). Use `CDP_PORT` and `LAYOUT_TAB` for a disposable localhost game. These are browser-generated input events, not a physical-device session.

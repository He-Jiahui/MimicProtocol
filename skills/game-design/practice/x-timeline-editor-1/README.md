# X-TIMELINE-EDITOR-1 measurements

What the skill timeline editor and its score format can express at `7802ab8151df85da1b0e632d59f2fb75b0f14a8a`. Plan: [DESIGN-X-TIMELINE-EDITOR-1](../../../../DESIGN-X-TIMELINE-EDITOR-1.md). Case: [what the timeline editor shows and what a cast plays](../../domains/vfx-rhythm/operations/score-impact/cases/editor-authoring.md).

| File | What it is |
|---|---|
| `measure.mjs` | Node probe. Sections `census` (clips, keys, fields, lifetimes), `validator` (edits the importer accepts or refuses) and `live` (overlap, a wind-up cue fed to the transport, cast limit, live wind-up length, skills warned by a timer) |
| `receipt-7802ab81.json` | Its output on an export of the untouched tip |

Run: `node skills/game-design/practice/x-timeline-editor-1/measure.mjs <checkout root>`. The probe imports the score library and calls pure functions. It writes nothing.

**Limits.** No browser, GPU, audio device or person was used. `playerWindUp.live` is `pickupFrames(score)`, the length that `LiveScores` requests; a cast that starts at `wind - 1` (a marked attack, or `markerGrenade`) plays less than that. `warnedByTimer` is a text scan of `src/sim` for `onVfxWarning?.('<id>'`. "Accepted" means that `readEdit` did not throw; it does not mean that the result looks right. The plan's recommendations are E0 and not accepted by John.

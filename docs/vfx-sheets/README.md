# X-VFX-SHEETS-1: editor evidence

Open `?timeline` in the dev server to play any of the 92 sheets. The three [player](../../src/vfx/player-sheets.js), [hostile](../../src/vfx/hostile-sheets.js) and [boss](../../src/vfx/boss-sheets.js) books describe phase-relative rows. A row can supply intermediate keys, a recovery body shape, particle lifetime, trail bearing or dust drift. `compose` only adds the shared clock and the maximum-emphasis accent to a shipped sheet. The [committed registry](../../src/vfx/edits.js) accepts full editor JSON exports as before. The new sheets have their own local draft bank; old drafts remain stored at their original keys.

[Worked score-impact cases](../../skills/game-design/domains/vfx-rhythm/operations/score-impact/cases/sheets-1.md) · [measurements](editor.json) · [finisher in motion](finisher-native.webm) · [original catalogue storm](catalogue-storm.webp).

To reproduce with the project's dependencies installed, run the server and probe in separate shells:

```sh
node tools/serve.mjs 5197
node tools/capture-vfx-sheets.mjs http://localhost:5197 /tmp/vfx-sheet-evidence
```

The driver uses an isolated Chrome profile (set `CHROME` to override the Mac executable). It selects real editor options, moves the playhead, waits for submitted WebGPU work, and records the scene that the editor built. Every score is sampled at last preparation, first contact, first release and terminal rest. Four scores also play from zero with controlled 30/120 Hz callback timestamps. `pixels` hashes a lossless 600 × 450 world crop outside the moving editor panel. The WebP stills are for inspection; do not hash their lossy pixels to reproduce those digests.

The WebM records the real canvas under native browser callbacks, separately from clock injection. It has no audio track. `video` gives its dimensions, playback duration and observed video callbacks during a decode check; these are not physical display or GPU performance measurements. The `?vfx` smoke is the original native Storm Lance/Shearwake sample. `roundTrip` describes editing, validation, full JSON export and reset in the timeline. Neither the editor nor the recording represents an exhaustive live raid or human playthrough.

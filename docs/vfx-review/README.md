# X-REV-VFX-1 evidence

Runtime under review: `33af9f79fe64eb8e0e563cc0fff789465b14ec91`. Start: `b5efb6299db3df8cec75539bb5ee2a0f43a78580`. [Filed score-impact cases](../../skills/game-design/domains/vfx-rhythm/operations/score-impact/cases/review-1.md).

- [Editor and range](editor.json): each of 94 real editor options at last prep, contact, release, release+1, release+9 and end. Six scores also ran under both 30 and 120 Hz **injected** callback clocks. The lossless viewport hashes compare three successive held finisher frames with release. See the [native canvas recording](finisher-native.webm), [Frenzy secondary stroke](matron.frenzy-f16.webp), [Gale release](regent.gale-f7.webp) and [original catalogue storm](catalogue-storm.webp). The WebM has no audio track; neither capture method measures physical refresh. The range record is a separate live cast driven through the game’s debug tick, including pausing, resuming and checking the rendered uniforms.
- [Cadence and inventory](cadence.json): player and hostile score IDs, windows, recovery kick and body strokes for every entry. `layout` hashes sorted phase/lane/offset/duration tuples. `cadence` hashes ordered five-method command counts sampled every quarter frame: no color, radius, family name or intensity in the fingerprint. This distinguishes measured arrangements but does not test human identification.
- [Combat trace](combat-parity.json): 24 matched reference/candidate class-slot experiments, 120 fixed steps each. The trace includes position, floors, i-frames, resources, cooldowns, target health, areas, projectiles, summons, selected native event fields, and combat RNG state. One Blade M2 attempt was declined by both builds; the dedicated live-release fixture covers a successful Latchcut. This is not a full encounter replay.
- [Full suite](npm-test.txt): 1,062 passed / 1,063 total; the inherited Chinese literal failure remains open. [Focused VFX](focused-test.txt): 35/35. [Catalog transfer controls](sentinels.txt): 4/4.

Reproduce from this checkout with local dependencies available. Start `node tools/serve.mjs 52457` in a separate shell for the WebGPU run. For the parity tool, pass the unchanged X-VFX-SHEETS-1 worktree as the reference.

```sh
node tools/capture-vfx-sheets.mjs http://localhost:52457 output-dir
node tools/audit-vfx-cadence.mjs
node tools/compare-vfx-combat.mjs ../mimic-vfx-sheets-t455u-20261202
node --test test/vfx*.test.js
npm test
```

# X-ESC-VFX-1 measurements

One operator action, from press to rest. Revision `c1af95cb875baf5cddde03987353f308ee427862`. Plan: [DESIGN-X-ESC-VFX-1](../../../../DESIGN-X-ESC-VFX-1.md).

| File | What it is |
|---|---|
| `measure.mjs` | Node probe: real `Raid`, `LiveScores`, `HitStop` and transport in the order of `src/main.js`, 60 Hz, crit 0. Sections `press`, `skills`, `hold`, `whiff`, `buffer`, `react` |
| `receipt-c1af95cb.json` | Its output on the untouched tip |
| `whatif-live-pickup.json` | The V1 experiment in a scratch export, reverted. No game file in this repository changed |
| `browser-receipt.json` | Figures from an offline headless browser run of both games, clock stepped by hand, with its limits |

Run from the repository root with `node_modules` present: `node skills/game-design/practice/x-esc-vfx-1/measure.mjs . press`.

**Limits.** The skills fixture could not make the Summoner R act; its row is empty. A null damage time means that no damage was seen in the window, not that the skill does nothing. The target of `hold` never dies, so no kill effect is in those figures. There is no GPU, audio device, gamepad or person in any file here. The browser capture harness, screenshots and the reference are not in the repository.

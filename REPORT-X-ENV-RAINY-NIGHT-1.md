# REPORT X-ENV-RAINY-NIGHT-1

Package X-ENV-RAINY-NIGHT-1 (MB-226, John t566u, 5 December 2026). Design only. Official Opus session. Evidence: E0 to E2 only. **E3 and E4 are PENDING. Not accepted by John.**

## 1. Identity

| Item | Value |
|---|---|
| Host | Johns-Mac-Mini |
| Worktree | `/Volumes/Ext/worktrees/mimic-env-rainy-night-opus-t566u-20261205` |
| Branch | `claude/mimic-env-rainy-night-opus-t566u-20261205` |
| Starting tip and parent | `acf3f25f2ea2f5d61d6da9fa628c8f23e063b440` (checked: `git rev-parse HEAD` at start; same as `tip-at-start-env-rainy-night-opus.txt` in the handoff) |
| Official `main` / `origin/main` | `acf3f25f2ea2f5d61d6da9fa628c8f23e063b440` at start and at close (read with `git rev-parse` only; the official checkout was not touched) |
| Origin | `https://github.com/He-Jiahui/MimicProtocol.git`. Not pushed |
| Reference (read only) | `/Volumes/Ext/worktrees/_ref/rainy-night-webgpu` at `dd2594bc35ded70594ef6aa2a8505230123871ef` (yisky, last commit 23 November 2026). Not modified, not added to DarkSignal |
| Handoff | `/Volumes/Ext/worktrees/_handoff/mb226-env-rainy-night-opus-t566u-20261205` |
| Final commit | Recorded in `tip-final-env-rainy-night-opus.txt` in the handoff (a report cannot name its own commit) |

## 2. Deliverables

| File | Where | What |
|---|---|---|
| `DESIGN-X-ENV-RAINY-NIGHT-1.md` | Branch root and handoff | The design: problem (F1 to F11), methods map, target look and guardrails, decisions ENV-D1 to ENV-D22, packages ENV0 to ENV9, file map, budgets and tiers, tests and gates, i18n, provenance. Recommended package title inside: "Weather layer: rain on surfaces, storm and air" |
| `REPORT-X-ENV-RAINY-NIGHT-1.md` | Branch root and handoff | This file |
| `REVIEW-X-ENV-RAINY-NIGHT-1.md` | Branch root and handoff | The independent two-round review and hard checks |
| `captures-acf3f25/` | **Handoff only** | 16 PNG captures, 4 crops, job files, perf log, the black-frame probe |
| `SHA256SUMS`, `tip-final-env-rainy-night-opus.txt` | Handoff only | Checksums of the three documents; final tip |

The commit on the branch contains only the three Markdown files. No `src/**`, `test/**`, `tools/**`, asset, `zh-CN.js`, `pending-keys.js`, `node_modules` or `.claude/` change.

## 3. Findings in brief

1. **The rain does not land.** Splash crowns read as white icons (F1); ground rings are identical "o" marks (F10); pools have noise, not impact rings.
2. **Signs are not doubled as streaks.** Half-resolution SSR shows a pink and teal checkerboard on wet asphalt (F2), and the reflection blurs make diagonal X crosses (F9).
3. **The canal reads as a cellular pattern** with sparkle crosses, not as black water (F3).
4. **Rain meets no light.** Near drops are few, grey and unlit (F4).
5. **The air has amount but no shape** (F5). Stars show as blocky quads in a downpour (F6). Large blank walls read dry (F11).
6. **The storm has no event.** It is a flat ambient pulse, with no bolt and no thunder (F7). Grain speckles the darks (F8).
7. **The capture tool is stale on this tip** (section 4).

The design answers these with nine small packages (ENV0 to ENV8; ENV9 optional and deferred). Each is tests first, has its own gates, and gets an independent review. There is no new render pass or texture binding, and the total frame budget is binding: ≤ +0.8 ms p50 on high on this Mac.

## 4. Capture tool regression (E2)

`tools/shots.mjs` writes all-black frames on this tip. Its setup hides every `body` child whose id is not `gpu`. Since the mobile follow-up, `index.html:33` wraps `canvas#gpu` in `div#fieldTouchLayer`, so the wrapper, and the canvas inside it, are hidden. A probe read `draws: 288` with a black frame (`captures-acf3f25/probe/`).

Every E2 capture in this study adds one page-side statement to its own job `eval` to make `#fieldTouchLayer` visible again. The tool file was not edited. ENV0 fixes it (ENV-D18).

A second observation: at `nl: 1` the tool sets the raid clock to 1800 s, and a probe read `state: "debrief"` a few seconds after setup. The frames still show the full raid scene, but the frame-time table is marked provisional, and ENV0 re-baselines at nl 0.995.

## 5. Evidence (E2 on `acf3f25`)

**Run:** `npm ci` into this worktree's git-ignored `node_modules`; `npm run dev` on port 5266; headless Chrome 159 over CDP on an Apple M6 (Metal through ANGLE); 1600×757; seed 3 (city) and the prologue world. The server was stopped after capture.

**Captures** (`captures-acf3f25/`): `T-tac-nl1`, `F-street-nl0.5`, `F-street-nl1`, `F-street-nl1-norain`, `wetW-nl1`, `canyon-nl1`, `E-shoulder-nl1`, `G-shoulderB-nl1`, `X-cross-nl1`, `cover-nl0.5`, `skyHW-nl1`, `P-hatch-shoulder`, `P-trail-w2`, `H-hub`, `K-canal-nl1`, `K-canal-shoulder-nl1`. Crops: `splash`, `ssr-mosaic`, `canal`, `stars`. The job files are `jobs-captures.json` and `jobs-perf.json`.

**Frame times** (p50 / p90 ms, 120 frames, two interleaved runs; `perf-runs.txt`):

| Camera / preset | p50 r1 / r2 | p90 r1 / r2 |
|---|---|---|
| F-street high | 5.6 / 5.5 | 6.1 / 6.2 |
| F-street low | 2.8 / 2.8 | 3.1 / 3.2 |
| F-street ultra | 6.0 / 5.9 | 6.3 / 6.4 |
| F-street high, rain 0 | 5.6 / 5.4 | 5.8 / 5.9 |
| F-street high, rain 1.5 | 5.7 / 5.4 | 6.2 / 6.0 |
| F-street high, SSR off | 4.9 / 4.8 | 5.2 / 5.1 |
| F-street high, haze off | 5.6 / 5.4 | 6.1 / 6.0 |
| T-tac high | 5.9 / 5.8 | 6.3 / 6.4 |
| T-tac low | 3.3 / 3.3 | 4.0 / 3.6 |
| K-canal shoulder high | 6.0 / 6.1 | 6.5 / 6.6 |

**Readings:**
- Rain from 0 to 1.5 stays inside the noise (0.1 to 0.2 ms).
- SSR costs about 0.7 ms.
- p99 is 64 to 90 ms on high, from headless hitches, and is not used.
- This is a desktop measurement, **not** a phone measurement.

**Tests.** `npm test` passed 1,806 / 1,806 on this tip. It was re-run after the design was written and passed again: 1,806 / 1,806, 0 failed, about 119 s. The commit touches only Markdown at the branch root, so no test exercises it.

## 6. Reference licence and credit facts (E1)

- **No licence.** `rainy-night-webgpu` has no `LICENSE` file; `package.json` is `"private": true` with no `license` field. No licence is granted, so the code, shaders and structure are treated as all rights reserved.
- **City model.** `README.md:36` credits it as Sketchfab "Tanabata evening - Kyoto inspired city scene" by Mathias Tossens, CC-BY-4.0. Not used.
- **Rain and ripples.** `README.md` says they follow ektogamat/threejs-conference. Not consulted.
- **Textures.** `public/textures/README.md` says the splash, wet-puddle and noise textures were copied from another private repository under an internal approval. That is no licence to anyone else. Not used.
- **Night sky.** `src/atmosphere/createNightSky.ts` states it was migrated verbatim from that repository. Not used.
- **Audio.** `public/audio/*.mp3` carry no credit or licence. Not used.

**What this study did with it.** It read all 29 `.ts` and 2 `.tsx` files for methods only, and did not run, build or install the reference. Nothing from it was copied into DarkSignal or into the design: no code, shader text, asset, material, numeric table or scene layout. The design describes methods in its own words and in DarkSignal's terms.

**Existing DarkSignal prior art.** The drop field and canal already adapt MIT recipes credited at `assets/CREDITS.md:239-242` (RainSystemThreeJS, WaterThreeJS, OceanThreejs). No new credit is needed for a design document. If John picks the ENV-D13 alternative (an Earshot thunder render), ENV6 adds a CREDITS entry.

**Unreal Engine.** No Unreal Engine source was opened.

## 7. Process and limits

- **Who did what.** The lead wrote the design. Two separate read-only Opus subagents ran the independent review over five rounds. Neither was told to edit. The final round left no BLOCKER or SHOULD-FIX (see REVIEW).
- **Limits.**
  - One seed and one GPU.
  - Lightning was not captured (F7 is from source).
  - The proposed image metrics are uncalibrated.
  - Phone cost is unknown.
- **PENDING (human and device):**
  - E3: a desktop player judging rain, reflections, storm, sound and readability over a full raid.
  - E3: the prologue and the Hub with sound.
  - E4: a phone on the low and medium presets.
  - E4: a compat-path device.
  - John's acceptance of the target look and of decisions ENV-D1 to ENV-D22.

## 8. Publication statement

- **Not pushed.** No branch was pushed and no pull request was opened.
- **Not merged.** Nothing was merged, and official `main` is unchanged at `acf3f25`.
- **Not touched:**
  - The official checkout at `/Users/johnhe/Documents/git/DarkSignal`, other tmux sessions, the official socket and `~/.codex/config.toml`.
  - V9a `48a23cf`, X-I18N, MF6, Bag overflow, strip, MF5, ZE and Fable work.
- **Not started:** no implement session.

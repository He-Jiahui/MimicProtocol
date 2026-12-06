# REVIEW X-ENV-RAINY-NIGHT-1

Independent review of `DESIGN-X-ENV-RAINY-NIGHT-1.md` (package X-ENV-RAINY-NIGHT-1, MB-226, John t566u) on branch `claude/mimic-env-rainy-night-opus-t566u-20261205`, parent `acf3f25f2ea2f5d61d6da9fa628c8f23e063b440`.

## Summary

The design is reviewed and ready for John. After four rounds, no BLOCKER or SHOULD-FIX remains open. Its evidence is E0 to E2 only. **E3 and E4 are PENDING. Not accepted by John.**

## 1. Reviewers and method

| Round | Reviewer | Scope | Outcome |
|---|---|---|---|
| 1 | A separate Opus subagent, read-only, not the author. It had the brief verbatim, the DarkSignal tip, the reference (read only), the handoff receipts, and the t374u and t383u reports | Hard checks A to F, at least 20 factual claims checked against source | 0 BLOCKER, 16 SHOULD-FIX, 8 NIT. 28 of 36 claims confirmed, 6 wrong, 2 unverifiable |
| 2 | A second, fresh Opus subagent, read-only | Status of the 24 round-1 items; new problems; new citations | 19 fixed, 3 partly, 2 BLOCKER, 6 SHOULD-FIX, 11 NIT |
| 3 | Round-2 reviewer, continued | The round-2 items; new contradictions | 1 BLOCKER (NB-3), 5 NIT. It retracted its own N-1 line shifts after re-checking with `sed -n` |
| 4 and 5 | Round-2 reviewer, continued | NB-3 and the nits; then the tier-derivation fix | Round 4: 1 SHOULD-FIX (where the tier is derived). Round 5: fixed; **no BLOCKER or SHOULD-FIX remains**; one citation nit, fixed |

**Read-only rules.** Each reviewer was told not to edit, create or delete files (scratch only), not to change git state, not to start servers or browsers, and not to push or open PRs. Both reported that git showed only the untracked design document at the time.

**Who decided.** The lead (author) applied every fix. Where the author disputed a finding (round-2 N-1), the reviewer re-checked and agreed with the source.

## 2. Hard checks (lead, before commit)

| Check | Result |
|---|---|
| HEAD is the required parent `acf3f25f2ea2f5d61d6da9fa628c8f23e063b440` | PASS |
| Official `main` and `origin/main` | PASS: both at `acf3f25` (read with `git rev-parse` only) |
| Working tree before commit | PASS: only the three new Markdown files at the branch root |
| No change under `src/`, `test/`, `tools/`, `assets/` | PASS: `git diff --stat HEAD` is empty for those paths |
| No `zh-CN.js` or `pending-keys.js` edit | PASS |
| `npm test` on this tip | PASS: 1,806 / 1,806, 0 fail (re-run during review, about 119 s) |
| Reference repository untouched | PASS: `dd2594bc35ded70594ef6aa2a8505230123871ef`, `git status --porcelain` empty |
| No reference code, shader text, asset or layout in the design | PASS: zero code fences; method prose only, as confirmed by rounds 1 and 2 (C) |
| Brief coverage: nine required sections; ENV-D* each with a default and an alternative | PASS: ENV-D1 to ENV-D22, each with an alternative |
| WAIVED ≠ PASS stated; no E3 or E4 claim | PASS: §7.2, §8.2 P-all and §8.3 |
| i18n: no new strings by default; candidates listed for `src/ui/pending-keys.js` under `TODO(codex)` | PASS: §9 |
| Not pushed, not merged, no PR, no implement session | PASS |

**Nothing in this review was WAIVED.** Lightning frames were not captured; that is a stated limit of the study (F7 is from source), not a waived gate.

## 3. Round-1 findings and how they were resolved

| # | Finding | Severity | Resolution |
|---|---|---|---|
| 1 | Splashes on cover tops used the cover map's height, which is the underside of the lowest overhang and also covers slabs, crowns and towers; "car roofs" are never in the map | SHOULD-FIX | A CPU-only list of thin overhang tops from the same bake; car roofs dropped; limits stated (ENV1, ENV-D3, U1-2) |
| 2 | "Rain share" had no uniform; `misc.w` is the textures flag | SHOULD-FIX | ENV-D22 Globals vec4 added in ENV1; Globals growth restated |
| 3 | Storm and overcast followed the Rain density slider | SHOULD-FIX | ENV-D21: `look.rain` gates the storm, the weather share scales it, the slider scales density only |
| 4 | Lit rain assumed a per-drop sorted light list | SHOULD-FIX | Walk `G.lights` with a reach test as `fsHaze` does; the list order is described exactly |
| 5 | The surface buffer has no rain-haze channel | SHOULD-FIX | Streak length from roughness and mirror weight |
| 6 | The streak gather would bleed onto walls and legs | SHOULD-FIX | Mirror-weight and depth test; U3-2, G3-4 |
| 7 | F9's X crosses match the diagonal SSR blur taps | SHOULD-FIX | F9 re-diagnosed; the `fsSSR` blur is in ENV3 scope; SSR-off captures in ENV0 |
| 8 | Per-package budgets summed above the total; sub-noise budgets cannot be measured | SHOULD-FIX | The total is binding; allocations sum to it; at least 5 runs; sub-noise checks are WAIVED, not PASS |
| 9 | The nl 1 baseline may be from the debrief state | SHOULD-FIX | §7.1 marked provisional; ENV0 re-baselines at nl 0.995 |
| 10 | Rain-loop gain does not follow wetness; the Hub and Annex play at a 20 % floor | SHOULD-FIX | §1.1 corrected; ENV-D14 keeps the Annex floor unless John decides otherwise |
| 11 | The sRGB encode was already settled by t383u | SHOULD-FIX | "Step 9 remainder" throughout; the encode stays `pow(1/2.2)` |
| 12 | The canal-axis table had no stated storage | SHOULD-FIX | A capped Globals extension of 16 vec4 |
| 13 | No path for tier flags into WGSL | SHOULD-FIX | ENV-D22 (see round 2 to 4 below) |
| 14 | Phones without MSAA force SSR, haze and AO off | SHOULD-FIX | Note under the tier table |
| 15 | 11-A-02 was gated only on flash frames | SHOULD-FIX | G2-2 and G3-3 on t383u's `read` cameras |
| 16 | No flash-rate limit | SHOULD-FIX | Guardrail 5; U5-4, U6-4 |
| 17 to 24 | Guardrail wording; no tactical gate; tap and wave counts close to the reference; Karis dims the bolt; mist stepping; citations; doc 11 §7 "rare and subtle"; façade read | NIT | All applied: guardrail 2 reworded; G-T; DarkSignal's own `ign()` and counts left to tuning; G6-1; fixed-distance sample; citations; per-strike bolt distance; F10, F11 and G5-2 |

## 4. Rounds 2 to 5

| ID | Finding | Severity | Resolution |
|---|---|---|---|
| NB-1 | ENV-D16 still tied lightning to the slider, against ENV-D21 | BLOCKER | ENV-D16 reworded |
| NB-2 | The `custom` preset (any slider move) had no tier | BLOCKER | ENV-D22 defines it |
| NB-3 | The first fix mapped `custom` by rain density, which made the slider a hidden quality switch, undefined below 0.3 | BLOCKER | `custom` keeps the last named tier (high by default) |
| R4 | The tier was stored only on a preset click, which missed saved settings and `tools/shots.mjs` | SHOULD-FIX | The tier is derived inside `applySettings` (`main.js:125-132`); U1-4 cases added |
| NS-1 | ENV-D19 contradicted the tier table | SHOULD-FIX | "Exactly as the §7.2 table"; streak taps keyed to `r.opts.ssr` |
| NS-2 | Rings would keep landing with the slider at 0 | SHOULD-FIX | Rings × min(1, slider density); U1-1 |
| NS-3 | ENV-D21 removed early-raid lightning and ignored dry worlds | SHOULD-FIX | Eligibility reads `look.rain` and `look.dry`; the share is 0 when dry |
| NS-4 | Sampling the mist noise at the ray midpoint still steps | SHOULD-FIX | Sampled at min(depth, 30 m) along the ray; limit stated |
| NS-5 | The ultra budget had no gate | SHOULD-FIX | P-all covers low, high and ultra |
| NS-6 | The low-tier canal contradicted ENV4's tests | SHOULD-FIX | Low gets 3 new-style waves with no fold; U4-2 aligned |
| N-1 | `main.js` line shifts | NIT | **Rejected, then retracted by the reviewer.** `sed -n` confirms `:111` low, `:114` ultra, `:129-130` the fx gate, `:161` steady. The `cover.js` range was widened |
| N-2 to N-11, R3 nits | F9 texel size; `lightingK` has no wetness input; light-list order; canal-table arithmetic; read jobs; guardrail order; G-T placement; counts as caps; F11 decision; awning under a balcony; storm frequency per share; "indoors" | NIT | All applied |

## 5. What the review did not cover

- No product code exists yet; every gate in DESIGN §8 runs in the later implement packages, each with its own independent review.
- The image metrics in §8.2 (checkerboard, cellular, splash cap, star quads) are proposals and are not calibrated.
- **PENDING (human and device), not claimable here:**
  - E3: a desktop player over a full raid.
  - E3: the prologue and the Hub with sound.
  - E4: a phone on the low and medium presets.
  - E4: a compat-path device.
  - John's acceptance of the target look and of ENV-D1 to ENV-D22.

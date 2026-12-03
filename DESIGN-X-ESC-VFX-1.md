# DESIGN X-ESC-VFX-1: VFX staging, hit impact and first-minute comfort

Design and research only. No gameplay, effect, HUD or audio code is changed by this package. Everything under "Change" is **E0**: a recommendation that John has not accepted. Human and device acceptance is **PENDING**.

**Revision.** DarkSignal main `c1af95cb875baf5cddde03987353f308ee427862` (official trunk). **Reference.** `/Users/johnhe/Documents/git/worktrees/_handoff/esc-t486u-20261202/esc.html` (逃离虾科夫), SHA-256 `a8866f4b851b608c91b1bdddd0275a730112c5054e191098bfeb5eca0f6b45b3`, read and run offline. Methods only: no source, art, text or tables are copied here or into the game.

**Evidence tags.** **D-E2 / R-E2** measured here in DarkSignal / the reference. **D-E1 / R-E1** traced in source. **E0** proposal. Nothing is **E3**: no person played either game for this study, and no audio device was used. A measurement finds a cause; it does not prove comfort.

**Read first.** Sections 1 and 2, then section 6 for the packages. This plan refines [DESIGN-X-ESC-SKILLS-1](DESIGN-X-ESC-SKILLS-1.md) sections P12 to P14. It does not replace P1 to P18 or M1 to M22.

**Receipts.** [probe](skills/game-design/practice/x-esc-vfx-1/measure.mjs), [c1af95cb](skills/game-design/practice/x-esc-vfx-1/receipt-c1af95cb.json), [browser](skills/game-design/practice/x-esc-vfx-1/browser-receipt.json), [V1 what-if](skills/game-design/practice/x-esc-vfx-1/whatif-live-pickup.json). The older probe (`practice/x-esc-skills-2`) was rerun on this tip: all nine sections equal the 756d4bc1 receipt, so cases D1 to D8 still hold.

## 1. The finding in five sentences

1. In DarkSignal one basic attack is **told in two pieces**: damage, number, hitmark and tick come at 0 ms, while the swing voice and the freeze come at 50 ms (D-E2).
2. The strong channels are tied to the **press**, not to the hit: a miss gets the same lens and the same freeze as a hit in all six classes (D-E2).
3. Those channels repeat with every basic, so holding fire loses 53 to 107 ms of picture clock per second and keeps the lens active for 16 to 34% of the time (D-E2).
4. The confirmed hit itself is quiet: the struck body keeps its colour, leans about 8 degrees, and the receipt tick lasts 35 ms. The reference spends its budget the other way round: a near-white body, directional spray, knockback and one low voice, and **no freeze and no shake on an ordinary hit** (R-E1; body flash and timing R-E2 on a dummy).
5. Taps made slightly early are dropped in every class (D-E2).

This is a plausible explanation for John's feeling, not a proven one. Finding 1 is the cheapest to fix and is measured (V1). Findings 2 and 3 are the deepest (V2). Finding 4 is what makes hits readable (V3, V4).

## 2. Dimension 1: VFX presentation

How effects are staged, layered, ranked, started and released.

**Reference, methods (R-E1).** Each skill has a thin bright edge inside a longer, duller body, so the bright part leaves first. Wakes are sampled from the moving weapon rather than played as a clip. A detonation is two layers plus a plume that cools and fades in about one second. Counts are capped per family, not globally. Lens effects are timestamped, centred on the contact point and end within about half a second. Known faults that must not be copied: shake that adds per kill, colour by damage threshold, reduced motion that cuts only shake.

**DarkSignal (D-E2 unless marked).** Every score has authored anticipation, impact and release, and a validator enforces them. That is stronger discipline than the reference. Problems:

| Problem | Evidence |
|---|---|
| The player's M1 is a full score with a two-frame hold (three for the Blade finisher) and lens, at rank 1 frequency | held picture on every press, 33 ms lost; Blade finisher lens peak 1.74 |
| The voice of a resolved action waits for the score's visual pickup | heard at 50 ms, asked at 0, in blade, seamwright, surveyor, summoner, toxic |
| A lower event can own the lens, and an overflow can drop an ultimate and its cue | cases [D1 to D4](skills/game-design/domains/vfx-rhythm/operations/rank-and-release/cases/darksignal.md), unchanged on this tip |
| Long skills have one accent and no end beat | case D6 (D-E1) |
| Lens shake is fast sine or white noise, not related to the hit direction | `writeScorePost` in `src/render/score-effects.js`; `kick` in `src/render/scene.js` (D-E1) |

**Player terms.** The picture is busy when nothing important happened, so a quiet screen never means "ordinary". **Technical terms.** `onPresentation` starts a score at the press, and `Transport` cannot tell a hit from a miss.

**Change.** V1, V2, V5, V7, V8. **Must not change:** hit frames, damage, cooldowns, warnings, world warning shapes, `HOLD` values, the score editor's identity checks.

## 3. Dimension 2: hit impact (打击感)

**Reference, methods (R-E1 except where marked).** Contact is one instant. The whoosh belongs to the press; damage, number, flash and voice resolve together about 40% into the swing (133 ms in the run, **R-E2**). The stack for an ordinary enemy hit is: near-white whole body, immediate knockback that scales with attack weight, a directional spray, a number with a short pop, a hit marker and a low voice with small pitch changes. There is **no freeze and no camera shake on an ordinary hit**. A kill gets a short stop and added shake. A guard has its own sparks, sound and word. A miss gives a smaller shake than a hit.

**One limit of the run.** The practice dummy returns early from the damage function. It shows a number and a flash and has *no* voice, spray or knockback (R-E1 for the code path, R-E2 that no second sound started). The live-enemy stack is therefore R-E1 only.

**DarkSignal (D-E2).** The same click, walker target, crit 0, top view:

| Class | Damage and number | Attack voice | First held picture | Body reaction |
|---|---|---|---|---|
| Blade | 0 ms | 50 ms | 50 ms | focal parts brighten, about 8 degrees of lean, pushed 0.7 to 1.9 m |
| Seamwright | 0 | 50 | 50 | same |
| Rifleman | 67 ms, three rounds | 0 | **0**, before the first hit lands | a brute keeps its place |
| Surveyor | 67 | 50 | 50 | |
| Summoner | 417 (flight) | 50 | 50 | no contact tick |
| Toxic | 133 | 50 | 50 | |

**Why the body looks unchanged (D-E1).** `drawEnemy` adds the flash to the *emissive* input. The organic material multiplies emissive by a vein and edge mask (`shaders.js`, about line 1143), so the skin itself barely changes. In the browser montage the reference body turned near-white and the DarkSignal body stayed maroon beside a pink puff (read by eye, two fixtures, not a metric). Damage-over-time ticks set the same `hitFlash` as a hit, so the flash cannot mean "you hit it".

**Player terms.** The freeze says "something happened" on every swing, so it stops meaning "you hit". **Technical terms.** `hit`, `dmg` and `hitmark` events carry no body id and no direction, so the renderer cannot place a flash, a lean or a kick on the right body.

**Change.** V1 (one instant), V3 (body answer), V4 (contact voice), V5 (directed kick), V6 (numbers). **Must not change:** knock distance, stun rule, hit results, the aim ray, the 100 ms native budget, the 80 ms contact limiter.

## 4. Dimension 3: pick-up comfort (上手感受)

This is the first minutes of *combat*. It is not the P2 lesson plan.

**Reference, methods (R-E1).** The body snaps to the aim on the press frame. A short buffer (about 0.1 s) keeps an attack press made near the end of recovery, and an interruption clears it. The first training step gives still dummies that flash and show numbers, HP refills, and a readout of total, hits and DPS. A built-up comparison follows the bare one. The pad assists aim when the stick is neutral.

**DarkSignal.**
- **Early taps are lost (D-E2).** A one-frame M1 tap 50, 100 or 150 ms before ready never acts in any class. 17 ms early works for four classes and fails for Blade and Toxic. Only a Shift press is kept, and only through a native hold.
- **The first class is the Rifleman** (`profile.js`, D-E1), so the first impression is the burst. It holds the picture on frames 1 and 2, before its first round lands at 67 ms, and prints one number per round.
- **Cooldown is in the slot.** The round does not come back in the world, so ready has no edge (D8).
- **No pad vibration** was found in `src/ui` or `src/main.js` (D-E1). `rumble` is an audio or score channel only.
- **The Range exists** and needs no change here. The reference comparison step belongs to P9.

**Player terms.** A new player taps, gets nothing, and learns "it feels late". **Change.** V2 and V3 help most in the first five minutes. V9a (P13) answers refusals. V9b (the buffer) is **John's decision** because it changes which inputs reach the simulation.

**Must not change:** t484u (no gates), the medkit-lock fix, `E` and use prompts near the object (t485u), the aim box.

## 5. Budgets and channels (E0, trial figures)

Rank is decided by what was **confirmed**, not by what was pressed. VL rules are in [the ladder](skills/game-design/domains/vfx-rhythm/rules/ladder.md).

| Rank | Confirmed event | Picture hold (score) | Native HitStop | Camera | Body | Voice | Number | Light / post |
|---|---|---|---|---|---|---|---|---|
| 0 | Miss, cast body only | none | none | none | none | attack voice at press | none | local muzzle or slash light |
| 1 | Ordinary hit, M1 and finisher | **none** | none (crit .03 stays) | none; Blade finisher ≤ 1.2 px only when confirmed | flash 0.55, rest ≤ 150 ms; lean ≤ .2 rad, heavy ≤ .07 | attack voice at press, contact receipt at contact | 13 px, pop ≤ 1.2 × for 90 ms | none |
| 2 | M2, movement skill, crit, elite body | per current score, confirmed only, gated by V7 | as today | directed kick ≤ 2 px, rest ≤ 12 frames | flash 0.7 | + low body layer | 17 px if crit | score's own, owner rules apply |
| 3 | R first and last accent, elite kill, boss stagger | today's, inside the ledger | as today | directed kick ≤ 4 px, rest ≤ 18 frames | per body | + low body layer | as today | 1 large light per second |
| 4 | Phase, boss defeat, operator fall | today's, inside the ledger | as today | ≤ 7 px, rest ≤ 30 frames | world collapse | + sub layer | none | 1 change, then a valley |

**Sequence budgets.** Player M1 held for 10 s: clock lost 0 ms/s and lens on 0% (today 53 to 107 ms/s and 16 to 34%). Score and native holds together: at most 100 ms in any second, only after the ledger decision. Flash: no body area may change luminance more than three times in any second at full contrast; a burst refreshes instead of restarting (VL-12).

## 6. Packages for Astra

Small and separate. Each ends with its own probe run. **Order:** V0, V1, V2, V3, V4, V5, V7, V6, V8, V9a, V10. V9b and the hold ledger wait for John. V5 to V8 can swap if V7's rank table lands first. Do not combine packages: a combined change cannot be attributed if something regresses.

**Shared data contract C1 (made in V3, used by V5 and V6).** `damageEnemy` in `src/sim/raid.js` already emits `{t:'hit', x, z, col, big}`. Add `id: e.id, dx, dz, frac, heavy`, where `(dx,dz)` is the unit vector from the attacker to the body (it already exists as `kx/kl, kz/kl`), `frac = impact/e.maxHp` (after guard, before flooring) and `heavy = mass > 1`. `playerHit` extends `hitmark` with `id, type, m2, proc: !!o.noProc, source: o.source, finisher: !!o.finisher`, and `threeStrike` in `src/sim/skills.js` (the `playerHit` call near line 224) passes `finisher: step === 2`. The rank is derived: 1 if `proc` or `type==='summon'`; otherwise 2 if `type==='skill'`, `m2` or `crit`; otherwise 1. Also add `id: e.id` to the `dmg` event (V6). Do **not** use `raid.ticket` for this: it is restored after the cast and projectiles land later. Events are presentation input; a state-hash test must show that adding the fields changes nothing in the simulation.

### V0. Port the probe and lock the baseline
- **Files:** `test/feel-contact.test.js` (new), using `skills/game-design/practice/x-esc-vfx-1/measure.mjs` as the source of the fixture. No game file.
- **Tests first:** pin the *current* numbers as documentation (blade voice heard at 50 ms, holds 33 ms per press, miss equals hit). Mark each pinned row with the V-package that flips it.
- **Done when:** the suite passes on an untouched `c1af95cb` and fails if any pinned figure moves.

### V1. One instant: the voice and the accent start at the real contact
- **Goal.** Remove the 50 ms gap without touching simulation time.
- **Change.** `src/vfx/library.js` only: `livePickup = 1` for every template A score whose authoritative effect is already resolved when `castSkill` starts the score. Trial list: `threeStrike` (the finisher copies it), `seamThrust`, `tracerIndex`, `markerGrenade`, `toxicSpit`, `burstRifle` (already 1), `piercingLine`, `shearwake`, `patternDouble`, `barrage`, `plagueBurst`, `datumStake`.
- **Measured what-if (D-E2, scratch export only, reverted).** With that list the voice is heard at 0 ms and the score cue at 0 ms in every M1, and in blade R, seamwright R, rifleman M2 and R, surveyor R and toxic R. Damage times are unchanged. 46 of 46 existing tests in ten files pass before and after. `fuseTack` and `deploySentry` were **not** tried and are still 50 ms late; try them in this package and keep them only if the cue stays at the placement. Leave `latchcut` and `offsetBreak` alone: they already align at 200 and 500 ms. Leave `witherCloud` alone: its cue belongs to the cloud, not to the throw.
- **Side effect to judge by eye.** The four-frame breath before a blow collapses to one frame. The swing pose (`swingT` .2 s) stays. If the blow looks abrupt, the remedy is *not* to delay the voice: it is John's option B below.
- **Tests first:** `attackVoiceHeardMs <= 17` for each class and `damageMs` unchanged. Extend `vfx-live-release` with one case: a resolved action's cue is heard no later than its `dmg` event.
- **Acceptance:** probe sections `press` and `skills`; full suite; a side-by-side capture of one Blade M1.
- **Relation:** new, refines P12 and M17. Independent of the ledger.

### V2. Frequent basics stay local
- **Goal.** M1 costs the picture nothing. It is specified fresh against main. The closed branch `76f07f55` did a similar job and is context only; do not merge or cherry-pick it.
- **Change.**
  1. `src/vfx/library.js`: mark every template A, slot M1 spec and the finisher `local: true`. Set the finisher's `max` to false.
  2. `src/vfx/score.js`: for a local score, `compose` writes an Impact window of one moving frame, no `clock` hold, and drops the lens family (`radial, color, distortion, vignette, blur, zoom, negativeLines, shake`). `sample` never returns `held`. `validate` requires both: its hold length `h` is 1 for a local score, the minimum channel count for template A drops from 10 to 5 for local scores only, and every other rule stays.
  3. `src/vfx/player-sheets.js`: delete the M1 rows' lens clips. Do not lengthen anything to compensate. The arrangements of the seven M1 scores must still differ from each other (`vfx-score-families`, `vfx-sheets`).
  4. `readEdit`: add `local` to the identity fields so that a saved edit cannot turn it off.
- **Do not** change the Blade finisher's damage, range, `slash3` voice or strike geometry. Its identity moves to body, ribbon and the confirmed kick in V5.
- **Tests that must change on purpose:** `vfx-sheets` line 16 (negative lines follow `max`) and line 28 (held frames), `vfx-timeline` lines 35 to 37 (finisher holds three frames; use another `max` score such as `barrage`), `vfx-render-review` lines 45 to 57 and 72, `vfx-foreground` first test. Change each to a `max` score that stays `max`, or to "a local score never holds".
- **Tests first:** for all seven M1 scores over 10 s: 0 repeated pictures, 0 ms clock lost, lens load 0. For one hit and one miss: body, voice and lens each name their allowed difference (see VL-6).
- **Acceptance:** probe `hold` and `whiff`; a 10 s M1 recording at 60 Hz from John.
- **Relation:** **supersedes the thin row** "Player M1: closed at `76f07f55`" in the rank table of section 4A, which no longer describes main. Keep everything else in P12.

### V3. The body answers
- **Goal.** A struck body is the loudest thing after a hit, and only for a real hit.
- **Change.**
  1. C1 in `src/sim/raid.js` (`damageEnemy` and `playerHit`), with no new state.
  2. `src/render/scene.js`: display memory `hits: Map<id, {t, level, dx, dz, heavy}>`, filled from `hit` events (so damage-over-time no longer flashes). Remove it at 180 ms. A second hit within 120 ms sets `t` back and `level` to at most the starting level; it never drops to 0 and restarts, so a burst is one steady glow.
  3. A whole-body response: in `emit()`, while `drawEnemy` draws a revealed hostile, mix `col` toward `[.92,.9,.86]` by `0.55 × level` (0.7 at rank 2) and leave `emis` alone. Do not change the WGSL. Set the mix *after* the `if (showCiv)` early return and back to 0 at every exit of the same call; wrapping the body in a small method with `finally` is the simplest form. Any non-DoT hit flashes, sentry hits included, as today.
  4. A directional flinch: keep the existing pitch; add a roll of the same size from the sign of the contact's side (`dx,dz` against `e.face`). Total at most .2 rad for `mass ≤ 1`, .07 for heavy bodies. Boss and `packSlot` bodies stay at today's values.
  5. Steady setting (`scene.opts.steady`): half the mix and no roll.
- **Must not.** Human-looking bodies (`drawCivilian`, `disguised`, `civ`, `suspicious`, `flee`, `patient`, `revealing`) keep exactly today's drawing, so an unscanned mimic never shows a tell. Ghosts and the mimic outline are untouched.
- **Tests first:** `diagnose-visual` gets: flash level 0 for a `dot` hit; `0.55` at contact, 0 by 180 ms; the same trace for a civilian before and after; hits at 0, 70 and 140 ms never bring the mix below half its peak. State-hash test: the simulation is identical with the new fields.
- **Acceptance (trial).** Browser capture of one walker hit, shoulder and top: mean body luma in a box on the skin only rises by at least 25 of 255 at contact and is under 3 after 180 ms. Report figures, not a pass on comfort.
- **Relation:** new. Serves M17 and VL-6.

### V4. The contact has a voice
- **Goal.** A hit can be told from a miss with the eyes closed.
- **Change.** `src/ui/audio.js` case `contact` only: keep the 820 to 440 Hz receipt and its 80 ms limiter. Add a second layer, one short low-passed noise of 45 ms (about 260 Hz, gain ≤ .07 × the distance factor), and ± 4% pitch on the triangle (audio already uses `Math.random`; the simulation RNG is never touched). `play()` already takes one voice per name per interval, so the extra layer counts as the same voice. Kill, guard and plate break keep their own cases; the kill suppresses nothing.
- **Do not** raise attack voice gain, and do not add a voice for ticks, summons, areas or human-looking bodies (`diagnose-contact` stays green).
- **Tests first:** one oscillator plus one noise per admitted receipt; both stop by 90 ms; the limiter's two edges still hold at 0.1, 16 and 123.4 s; disguised bodies give 0. The audio stub in `diagnose-contact` may need `createBufferSource` and `createBiquadFilter`.
- **Acceptance:** two listeners compare ten hits and ten misses over the same rain clip with the reticle hidden. Record the count and do not infer comfort.
- **Relation:** extends `confirm-contact` F1 and F2.

### V5. The camera answers once, in the direction of the hit
- **Goal.** A kick means "confirmed and heavy", and it points somewhere.
- **Change.** `src/render/scene.js`: `impulse(dx, dz, px)`, fed from `hitmark` events of rank ≥ 2 and from kills of elites. The camera offset is a critically damped spring of 90 ms along the attacker-to-body vector, at most the px in section 5. Merge by **max within 100 ms** (VL-7), never by sum, and allow one impulse per `source` every 500 ms, so Barrage rounds and Shearwake pulses do not become a continuous shake (VL-8). Apply it after the steady frame, like `shake`, so the aim ray does not move. The white noise in `kick()` stays for explosions and hurt; its three-axis jitter is not extended.
- **Rank 1:** none, except a 1.2 px impulse for a `hitmark` with `finisher` true, which exists only when a hit was confirmed.
- **Must not:** move `c.steady`, work while covered (`settleCamera` also clears the spring), or run when shake is 0%.
- **Tests first:** the impulse is along (dx,dz) within 1 degree, is 0 for a miss and for rank 1, four simultaneous kills give one impulse of one body's strength, `aimPoint` is identical with and without it.
- **Acceptance:** the Blade finisher, a crit and an elite kill, each recorded beside its own miss.
- **Relation:** refines VL-7 and VL-12 for P12. It replaces nothing in the score sheets.

### V6. Numbers that read at a glance
- **Change.** `src/ui/hud.js` `nums`: scale 1.2 to 1.0 over 90 ms, off under reduced motion. Merge rounds from the same body within 120 ms into one label that shows the **sum** and remembers the crit flag, so the Rifleman's burst prints one number instead of three. Keep the 60-number cap and the DoT style. Dots and credits do not merge.
- **Must not** change `dmg` events, the meter or any total.
- **Tests first:** three `dmg` events on one id in 120 ms give one label with the sum; the two on either side of the window stay separate; a crit round keeps the crit style; reduced motion gives a static label.
- **Relation:** new, small. It needs C1's `id` on `dmg` (add `id: e.id` there too).

### V7. Rank, lens owner and queue
- **This is P12 steps 1 to 3, unchanged**, with two additions from this study: the rank table of section 5 is the source for ranks (confirmed class), and a score on an unconfirmed action never takes rank from the press. Files: `src/vfx/library.js`, `src/vfx/transport.js`, `src/ui/live-scores.js`. Budgets VL-1 to VL-5, VL-13.
- **Tests:** the six overlap pairs at 0, 6, 12 and 24 frames in both orders, plus the preview case, from `DESIGN-X-ESC-SKILLS-1` P12. V2 removes the M1 rows from these overlap pairs on purpose; record which pairs disappear.
- **Dependency:** after V2, so that M1 cannot compete at all.

### V8. Long skills, tails and residual light
- **This is P12 steps 4 and 5 and the first item of P14** (first and last accents for Barrage and Shearwake, lens 0 between them, lens tails, defeat scores). Add one check from this study: in each score's tail, the **bright** layer ends before the **dull** layer (the reference's order, R-E1). The authored sheets in `src/vfx/player-sheets.js`, `hostile-sheets.js` and `boss-sheets.js` already carry separate light and body tracks; the check is on their end frames.
- **Tests first:** `vfx-sheets`: for every score with both, last frame of the light track is at least 2 frames before the last frame of the dust or body track. Cut only tails that fail. The budget is VL-5.
- **Dependency:** V7.

### V9a. A press always answers (P13, unchanged)
- `skillDenied {slot, why}`, slot edge and ready edge as in P13 and cases D7 and D8. Add one line: when the press was a tap made within 120 ms of ready, `why` is `early`, and the slot's edge is the same. That lets John decide about V9b from real counts.

### V9b. Early press buffer. **John's decision, not started**
- A fresh M1 or M2 press within 110 ms before ready is kept once and used on the first allowed step. It changes which input the simulation sees, so it is a combat-input package and not a display package. If John agrees: hold it in `src/ui/input.js` beside `usePending` (not in `Raid`), clear it on dodge, modal, vehicle, death, class or weapon change, and keep only **one** press. DPS must be identical for held fire; a tester who mashes is the only one who can tell the difference. Cost: a mashing player gets the next attack, not the one they imagined.
- **Evidence to attach:** section `buffer` before and after, and the `early` counts from V9a.

### V10. Comfort controls
- **Effect intensity** (P14): one scale, 0, 50, 100%, on the sampled lens channels in `LiveScores.draw`, plus V3's mix and V5's impulse. Warnings, world shapes, numbers and sounds ignore it. The setting goes in the existing combat settings group of `src/main.js` beside `steady` and `hitStop`; strings are new English keys under the `TODO(codex)` block, and `zh-CN.js` is not edited.
- **Optional pad pulse:** `src/ui/pad.js` `pulse(kind)` through `Gamepad.vibrationActuator?.playEffect('dual-rumble', …)`, at most 80 ms, at least 180 ms apart (the project's own value, not the reference's), for confirmed rank ≥ 2 and for damage taken only. Off by default, with its own setting. Nothing depends on it.
- **Tests first:** at 0% every score's lens load is 0, warning geometry is unchanged, pulse count is 0 with the setting off and is bounded by 180 ms with it on.

### The hold ledger. Last
Unchanged from P12 and P14: one budget for native and score holds, strongest first, excess dropped, hostile rank 1 holds nothing. It amends timing rule 2 and stays a **decision for John or the VFX owner**. V2 removes only the player's M1 holds and does not decide it.

## 7. What each package maps to

| Existing item | Status in this plan |
|---|---|
| P12 rank, owner, queue | Kept; V7. Order changed: after V2 |
| P12 steps 4 and 5 | Kept; V8 |
| P13 refusal and ready | Kept; V9a adds `early` |
| P14 accents, defeats, intensity | Kept; V8 and V10 |
| Rank table row "Player M1 closed at 76f07f55" | **Replaced by V2** for planning. Main is not closed |
| M16, M17, M18 | Still valid. V1 to V5 give M17 its data (confirmed contact) and V2 gives M18 its largest saving |
| Hold ledger | Untouched. Still a decision |
| X-M1-FLASH-1 `76f07f55` | Closed and unmerged. Its idea is the same as V2. Nothing is taken from it |
| P9 range comparison, P2 lessons | Not here |

## 8. Order, gates and estimate of size

| Package | Depends on | Size | Gate before the next |
|---|---|---|---|
| V0 | none | tests only | suite green |
| V1 | V0 | one data list | `press` shows 0 ms voice, full suite |
| V2 | V1 | score, library, player sheets, five test files | `hold` shows 0 |
| V3 | V0 | raid events, scene | hash test, civilian test |
| V4 | V0 | one audio case | voice count test |
| V5 | V3 (C1) | scene | aim ray unchanged |
| V6 | V3 (C1) | hud | merge tests |
| V7 | V2 | as P12 | overlap sheet |
| V8 | V7 | sheets | VL-5 and layer order |
| V9a | none | raid event, hud, audio | P13 tests |
| V10 | V2, V3, V5 | settings, pad | 0% test |
| V9b, ledger | John | | |

After V1 to V4, let John play ten minutes before starting V5. That is the first useful human check: **E3**. Ask only three things: did each hit land with the sound, could you tell a miss from a hit, did anything stop you. Change order if the answers say so.

## 9. Decisions for John

None of these is a default here.
- **A. Early press buffer (V9b).** Yes or no, and the window.
- **B. Contact at part of the swing.** The reference resolves melee damage about 40% into the swing. Moving the Blade or Seamwright damage frame is a combat retune (it changes hits per second and dodge timing). V1 gets one instant **without** this.
- **C. Hostile rank 1 holds and the shared ledger.**
- **D. The Blade finisher after V2.** It loses the freeze, the invert and the 6 px shake. The plan replaces them with a confirmed kick and the strike body. Keep more only if John misses it.
- **E. The flash and kick sizes.** They are trial figures chosen to be testable.

## 10. Out of scope

Damage, cooldown, knockback, stun, warning or boss numbers. Class or skill design. New art or sound assets. HUD layout changes beyond section V6. Any new quest, story or chapter work. The reference's own content, staging or code. Merging `76f07f55`. The aim ray. Public pages, pushes or pull requests.

## 11. What remains unknown

- **No person compared the games.** The order of section 8 follows measured causes, not felt ones.
- **No live-enemy run of the reference.** The practice dummy path is shorter than the enemy path.
- **No audio was heard.** Levels are figures in the code, not loudness.
- **No GPU cost was measured** for the per-body mix. It adds two multiplications per instance written; check with `tools/shots.mjs` frame timing at 8 Skitters before and after.
- **No pad was connected.**
- **The box luma of the two games is not comparable** (different lighting, sizes and contents), so V3's acceptance uses DarkSignal before and after only.

# Contact now, release on the unscaled clock

> **Note added 2026-12-02 (X-ESC-SKILLS-2, D-E1).** At `756d4bc1`, `drawRaid`, the only caller of `RailContact`, is reached only from a test and a tool. This case remains a valid worked study, but it does not describe the live game at that revision. Recheck the caller before citing it as runtime behaviour.

X-CONTENT-FIX-1, 2026-12-02. Owner: combat presentation. Retrieve [prior cases 3–4](worked.md) before using this one. The actual motion was captured in Chrome, with fixed **render steps**, not on measured 60/120 Hz displays.

**Decision and diagnosis.** Should an instant rail shot borrow the timeline's anticipation, or enter at contact? At `2e006837`, seed 5, stationary Rifleman at (100,100), firing east: both empty and occupied lanes produced the same 0.22 s beam from x101 to x142 and one rail sound. Targets 1/2 before the cast had 1,000 HP each; the fixtures yielded 0/1/2 hits of 46 on the cast tick, cooldown 5 s, no contact hold. A cast is priority 1; confirmed contact owns one priority-2 world-picture hold, regardless of body count. Only the real bodies get hit marks. A rejected hit, copy or still-human-looking identity must not earn a tell.

**Search.** The settled `28592f16` report and `src/vfx/{score,transport}.js` give a 60 Hz reference, GlobalTimeScale 1→0→1, two reference frames ordinary versus three for a finisher, recovery at 6 px with a 2.2-frame time constant and 12-frame cutoff. Its 24-frame authored Anticipation has a four-frame live pickup. That is still *after* damage for this instant cast. Keep any prior aim outside the receipt, enter Impact on the cast tick; use unchanged traced geometry during Dissipation. Do not fit a four-frame breath between damage and the contact picture. No other score or combat clock changes.

| Render step | Witness | Damage / IDs | Identical contact frames | Release frame; displacement | Rest frame |
|---|---|---|---|---|---|
| 1/60 s | Empty | 0 | none | no impulse | always |
| 1/60 s | One / two | 46 on 1 / 46 on each of 1,2 | 0–1 | 2; 6 CSS px | 14 |
| 1/120 s | Empty | 0 | none | no impulse | always |
| 1/120 s | One / two | same IDs, same deltas | 0–3 | 4; 6 CSS px | 28 |

**Validation.** Chrome 159 WebGPU, 480×270 CSS pixels, assets ready. Move an off-axis witness once per fixed tick while stepping the renderer. One-hit [60-step clip](../../../../../../../handoff/content-fix/feedback/rail-60.webp) and [120-step clip](../../../../../../../handoff/content-fix/feedback/rail-120.webp) contain actual GPU captures: the encoded picture is identical across each hold, and differs at release. Zero/two-body runs bind to [all six traces](../../../../../../../handoff/content-fix/feedback/frames.json). During hold both scene clock and local beam life remained 0 / 0.22 s. Hold and shake disabled: full directional beam immediately, world clock advances, no offset. On either clock, covering the picture cancels the scored hold; no old impulse returns on resume. The [behavior tests](../../../../../../../test/content-rail-contact.test.js) and existing wall-clipping test preserve target and geometry ownership. No finisher was changed or evaluated here.

**Grade.** PASS/E2 for measured timing, return to rest and cast outcomes. PENDING for physical refresh capture (including dropped frames), muted recognition and comfort. Browser clips are not player playthroughs. Reproduce the sampled GPU clips and data with `node tools/content-feedback/capture.mjs` after `npm ci`.

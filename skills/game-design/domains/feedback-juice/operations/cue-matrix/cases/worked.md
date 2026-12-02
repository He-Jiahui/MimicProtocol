# Cases: Score a cue, its rivals and a muted control

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [procedure](../SKILL.md)

These are worked design or review exercises. Existing behavior is identified by source; proposed timings and trial traces are not new game behavior or observed player sessions.

Study trail: awesome audio-design and game-feel; agentic maximizing-game-feel; Web Audio AudioParam; Xbox XAG 103; test/scan-audio.test.js. [External examples and transfer limits](../../../../../provenance/FIELDNOTES.md).

## 1. A valid contact in a noisy street

**Set up.** Piercing Line baseline exercise: hit (priority 2) = local body stroke at contact / dry transient / ordinary 2-frame hold; miss (1) = cast trail / cast sound only / no contact hold. Keep the rain bed constant. This is an illustrative presentation score, not an observed defect. An ordinary combat HitStop request is 0 ms; on X-VFX-TL-1 the two-frame picture hold belongs to an accepted cast, **even on a miss**. Never count the hold or the rail sound as a hit receipt. Compare [live acceptance vs rejection](../../../../vfx-rhythm/operations/score-impact/cases/worked.md) before using this paper exercise against the actual adapter. At the separate CONTENT-FIX pin `083817f7`, the live rail adapter instead gates the picture hold on confirmed contact; `handoff/content-fix/feedback/` holds the hit/miss evidence. Neither adapter defines a universal rule for every cast. For measured collision receipts, use [confirm-contact](confirm-contact.md).

**Work it.** Make ten single-target hits and ten deliberate misses. Timestamp authoritative contact, audio dispatch and captured waveform; for a proposed 5 ms attack time constant, 1−exp(−15/5)≈95% at 15 ms. Compare with no bus ducking, then a trial −3 dB ambience dip for 80 ms to distinguish masking from late scheduling.

**Decide.** All ten valid contacts get one local cue; no miss emits contact sound. Report scheduling skew and speaker output delay separately. In mute condition the distinct contact stroke remains. A correctly scheduled inaudible sample needs a different fix.

## 2. Counterfire vs pickup

**Set up.** Build three rows: counter warning (3) = ground ring plus warning tone, no impact shake yet; ordinary pickup (1) = edge icon plus quiet tick, no shake; resolved blast (2) = footprint contraction plus impact, optional recovery shake. Schedule pickup within 50 ms of warning.

**Work it.** Hold the pickup at low priority, preserve warning radius and time, and compare sound muted vs shake disabled. XAG 103's multi-channel guidance transfers to direction: a centered caption saying only danger loses the location the ring supplied; test a directional edge indicator.

**Decide.** On 6 scripted overlaps, never replace or postpone warning with a pickup animation. Record detection window with and without sound, then request actual player localization. Two channels firing is not evidence both convey the same information.

## 3. Full-category denominator

**Set up.** Historical reference: REPORT-X-METER-1c.md records 72 Shearwake out of 144 total. Trial: show only two leading sources in landscape; let the second contribute 30 and the hidden remainder 42. Add a 0-effective-damage hit.

**Work it.** Draw first bar at 72/144=50%, second at 30/144≈20.83%; the two displayed rows must not renormalize to 100%. Advance 8 simulation seconds since the last effective change. Contrast pause (simulation stays fixed) with a live quiet window.

**Decide.** No zero delta changes total or extends the segment; the first bar stays half its track when hiding rows. An overkill against 5 remaining HP contributes at most 5. This verifies numeric honesty, not visual preference.

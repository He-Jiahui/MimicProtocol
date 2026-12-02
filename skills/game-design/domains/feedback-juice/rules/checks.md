# Rules: Which channel tells the player that an event happened?

[Theory and rationale](../theory/model.md)

1. Make an event × visual/audio/motion or tactile matrix: give each cell an onset in ms, intensity or explicit none with reason. Tag priority 1 routine, 2 actionable, 3 urgent. For each actionable row specify two independent ways to recognize it; test one channel disabled. Count expected/observed hits, misses and duplicates in the same window; a silent intentional miss is a negative control, not a defect. Acoustic onset, dispatch and sample scheduling are different timestamps.

2. Use effective health deltas for damage feedback and full-category totals for meter fractions. Seed one large, one zero and one overkill event. For any proposed presentation change compare identical input traces for unchanged targets, damage and cue attribution. Report equipment and capture method; the existence of an audio node never proves it was audible or comfortable.

3. For a hit-only sound under a sampled bed, render a miss at the identical loop offset and subtract the two PCM traces. Report the threshold, sample rate, samples ready, compressor path and difference onset before changing gain. Digital discrimination is still not listener recognition. [Measured case](../operations/cue-matrix/cases/paired-rail-pcm.md).

Apply these rules:

- [Score a cue, its rivals and a muted control](../operations/cue-matrix/SKILL.md) → [case shelf](../operations/cue-matrix/cases/worked.md)

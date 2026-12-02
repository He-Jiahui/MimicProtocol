# Rules: Timing an effect against the action that caused it

[Theory and rationale](../theory/model.md)

1. At a 60 Hz reference, one frame is 16.67 ms. Author phase-tagged segments; split a continuing motif at a boundary. Use GlobalTimeScale 1→0→1 for 2 reference frames at ordinary contact, 3 at finisher emphasis; release off an unscaled clock so the stopped clock can restart. Sample world and effect together, preserve input, emit the contact once. Do not add a wind-up that delays authoritative damage: align to an existing tell, or shorten the presentation. Do not shorten a real monster warning to the squash interval.

2. Player template: 0–40% Anticipation, 40–43% Impact, 43–100% Dissipation (43–55% early decay); ≥10 staggered tracks. Monster template: 0–10%, 10–13%, 13–100% (13–25% early decay); ≥5 tracks, one post treatment. Ratios are authoring guides; when integer frames conflict, preserve contact and the 2–3 frame hold, report the rounded windows. Particles ease out with residual wobble; a 100 ms burst wants ≥300 ms residue. Default player recovery envelope 6 exp(−f/2.2) px, clamp to rest at frame 12; maximum emphasis invert ends on frame 4. Reduced motion/flash proposes a stable outline and sound, never a shorter gameplay warning.

3. An instant attack starts its two-frame hold on confirmed damage, once per cast. Compare submitted world pictures and beam life across refresh steps; counting animation callbacks alone can miss a moving background. Separate physical refresh from controlled step captures. [Measured case](../operations/score-impact/cases/instant-rail.md).

Apply these rules:

- [Score a player or monster impact against contact](../operations/score-impact/SKILL.md) → [case shelf](../operations/score-impact/cases/worked.md)

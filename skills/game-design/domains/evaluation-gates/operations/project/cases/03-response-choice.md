# Ren: count an effective choice by comparing outcomes

X-EVAL-1: frozen practice at `fd454b60bd8791567d893a750ac36bc51c719b2b`; launch comparator `2e0068373f29a48ac6af8a05b38de5370fe49c71`. Any replay command here targets the source package.

**Hypothesis.** Freeze seed, target kind, visibility, movement, observer and duration. Compare counter ON to passive OFF. The [baseline](../../../../../practice/x-eval-1/baseline.json) has 9 warnings ON, 0 OFF and 1 live target at the end of *each* trace. Ren's difference is `9−0=9 extra cues`; his lower band edge is 1 extra cue, so outside-band distance = 0 cues. The effect is 9 cues, not “nine choices.” The lower bound would fail by one cue if both arms were silent. If OFF silently deletes the target, the control is invalid even though it suppresses every warning.

This tests a useful drill tradeoff: practicing dodges versus studying a target uninterrupted. It does not establish that Ren discovers the toggle or prefers the range to free exploration. For an actual session hand a participant the idle range, request each drill in turn, and log setting discovery, target persistence and first warning relative to their input.

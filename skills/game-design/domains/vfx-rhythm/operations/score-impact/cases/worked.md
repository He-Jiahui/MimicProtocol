# Cases: Score a player or monster impact against contact

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [procedure](../SKILL.md)

These are worked design or review exercises. Existing behavior is identified by source; proposed timings and trial traces are not new game behavior or observed player sessions.

Study trail: juicy-motion t436u; awesome game-feel and camera-systems; agentic visual/feel techniques; src/sim/skills.js. [External examples and transfer limits](../../../../../provenance/FIELDNOTES.md).

## 1. Piercing Line, charged presentation study

**Set up.** For a hypothetical 100-frame authored cue with a known impact at f40, reserve [0,40) for preparation. In live Piercing Line do not insert 40 frames of latency: use only available pre-contact material or treat this as a charged-variant study.

**Work it.** Score animation wind-up f0, low SFX f4, dolly f8, constricting orbit f12, telegraph f20, VO f37; at f40 hold pose and beam body, peak impact SFX/radial curve, flash once. For finisher only: GlobalTimeScale 0 on f40–42; unfreeze and remove invert f43. Trail and dust emit at release, shake 6 px with τ=2.2 frames, radial falls first, optional tail color eases to baseline by f100. Split animation/audio/camera into phase-local segments.

**Decide.** At f42 background and beam still match f40; f43 motion resumes, no second damage or flash. Shake magnitude at recovery +6 is ~0.39 px and +12 is clamped to zero. Compare 60/120 Hz captures by wall time. Fail if a trail fires before release or a non-finisher receives three frozen frames.

## 2. Counterfire pressure at the range

**Set up.** Use the existing range counter warning as the outer tell. For a compressed 30-frame presentation keep f0–2 as final squash; the global hit stop cannot fit a literal 3% of 30 frames. Round Impact to f3–4, then f5–29 Dissipation.

**Work it.** Five lanes: animation compresses f0–2 and holds at contact; body resolves at f3; one dry impact sound at f3; one color pulse only at f3–4; camera kicks at f5 (trial 7 px, τ=2.5 frames). Retract body by f10, end residual dust by f29. Preserve the already-signaled blast radius and warning duration.

**Decide.** Freeze two reference frames, shake ≤0.06 px twelve recovery frames later, no extra radial pulse. Overlay the real warning footprint on the first active frame. Fail if the preparation starts the damage early or a shake moves the authoritative target.

## 3. Two contacts during one stop

**Set up.** Normal cast hits two collinear dummies with one Piercing Line; compare simultaneous contacts with separately timestamped casts 30 ms apart. The special effect represents the cast; target-specific indicators represent each contact.

**Work it.** For simultaneous hits start one 2-frame hold, keep two local target marks and one camera envelope. For distinct eligible casts in this stress study, use the later real-time deadline: deadlines at ~33 and ~63 ms. Do not add durations or let the first release unlock the second prematurely. Reduced shake/flash: retain anchored stroke and audio, amplitude 0.

**Decide.** Check world position at 32/40/65 ms in the staggered trace: stationary, stationary, advancing after release. A press during the hold is handled once; both target identities and damage match the baseline. File a later runtime trace when the official timeline settles.

## 4. Instant Piercing Line with no charge window

**Set up.** At the baseline, piercingLine traces and applies playerHit during the cast. Put two eligible non-human-looking targets in line, then compare one wall-blocked target and an empty shot. If there is no authored wind-up, log Anticipation as zero available pre-contact frames; a sustained aiming cue can precede contact, but a new mandatory wait cannot.

**Work it.** Ordinary contact is f0. Hold world and beam on f0–1 (33.3 ms at reference 60 Hz); one local flash at f0, one transient on contact, one per-target mark on each real hit. Release f2; draw the taper and anchored trail across f2–19, local dust falls behind it, shake decays from f2 for 12 frames. Preserve the preexisting aim bearing, clip to the actual end of the trace. A miss retains cast feedback, no contact stop. This is a fit decision for an instant action; if a full charged template is required, choose a cast with an actual anticipation cue.

**Decide.** Compare baseline vs proposed cast: identical first damage tick, target IDs, hit count and clipped end. At 120 Hz expect ~4 display intervals of hold, not 2, for the same wall time. On reduced motion choose a stable line/marks, no shake; measure recognition separately. Fail if a player can see a hit through a wall or one cast freezes once per dummy.

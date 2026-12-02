# Cases: Score a player or monster impact against contact

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [procedure](../SKILL.md)

Cases 1–4 are design controls from X-DESIGN-SKILLS-1 `286db54863667a16bcce7f6fd6b41d0537814925` on runtime baseline `2e0068373f29a48ac6af8a05b38de5370fe49c71`. Their proposed settings are not measurements. Cases 5–7 are bound to X-VFX-TL-1 `28592f16057c935b27377ac679c860d643695e1a`. Compare the [92-score lookup and report pin](../windows.md) before using a baseline study as a current score.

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

**Decide.** Check world position at 32/40/65 ms in the staggered trace: stationary, stationary, advancing after release. A press during the hold is handled once; both target identities and damage match the baseline. This deadline arithmetic is a design stress control. Case 7 gives the actual transport fixture; it does not claim a physical 60/120 Hz capture.

## 4. Instant Piercing Line with no charge window

**Set up.** At the baseline, piercingLine traces and applies playerHit during the cast. Put two eligible non-human-looking targets in line, then compare one wall-blocked target and an empty shot. If there is no authored wind-up, log Anticipation as zero available pre-contact frames; a sustained aiming cue can precede contact, but a new mandatory wait cannot.

**Work it.** Ordinary contact is f0. Hold world and beam on f0–1 (33.3 ms at reference 60 Hz); one local flash at f0, one transient on contact, one per-target mark on each real hit. Release f2; draw the taper and anchored trail across f2–19, local dust falls behind it, shake decays from f2 for 12 frames. Preserve the preexisting aim bearing, clip to the actual end of the trace. A miss retains cast feedback, no contact stop. This is the baseline proposal: its zero pickup and no-stop-on-miss policy are not #1 behavior. Case 5 binds the actual presentation to the accepted cast.

**Decide.** Compare baseline vs proposed cast: identical first damage tick, target IDs, hit count and clipped end. At 120 Hz expect ~4 display intervals of hold, not 2, for the same wall time. On reduced motion choose a stable line/marks, no shake; measure recognition separately. Fail if a player can see a hit through a wall or one cast freezes once per dummy.

## 5. Piercing Line: 24-frame editor breath, four-frame live pickup

**Set up.** Compare `piercingLine` in the editor to an accepted Rifleman M2 on #1. Use a terrain-clipped trace as the control and a rejected Blade Latchcut as the no-cast control. Distinguish a missed target on an accepted shot from a rejected cast.

**Work it.** At 60 Hz the editor windows are `[0,24)`, `[24,26)`, `[26,64)`. In live play the ray has already resolved: compress only the pickup to four reference frames. Keep the two-frame visual hold and 38-frame tail. Draw the actual traced segments at their terrain heights, retain contact marks, and let the score own the beam and rail sound once. Preserve the original events for HUD/captions. Reject a beam extending past cover, a second hit/rail cue, or an adapter that delays damage by 400 ms.

**Evidence.** `test/vfx-timeline.test.js` binds the accepted cast's segments and tests a rejected Latchcut. The #1 REPORT records Chrome WebGPU editor samples and a live Rifleman cast during advancing raid time; `shots-x-vfx-tl-1/line-{windup,contact,afterglow}.png` in its handoff are editor stills. These support the package execution (E2), not every cast live or perceived latency. Physical low/high-refresh input comparisons remain PENDING.

## 6. Ordinary contact vs R/finisher: the fourth frame and the return to rest

**Set up.** Put `threeStrike` (7/2/19) beside `threeStrike.finisher` (10/3/31) and `barrage` (26/3/46). Mark the contact frame `h` and release `r`. Use `mite.pounce` (2/2/18) as the short pressure control. This compares event importance and recovery on the same ruler.

**Work it.** At `h+2` the ordinary strike is already recovering; the finisher still holds the pose, full world picture and negative/lines. At `h+3` finisher motion returns, the accent clears and shake starts at 6 CSS px. At `r+2.2` its envelope has fallen to `6/e`; at `r+12` shake is absent. The mite gets one radial family and 7 px / τ 2.5 recovery; never stack invert, radial and color for its routine pounce. Reject an ordinary strike rendered like a finisher or a camera that remains displaced after the lane ends.

**Evidence.** The #1 finisher sampler and all-score geometry checks are in `test/vfx-timeline.test.js`; the REPORT names consecutive `shots-x-vfx-tl-1/barrage-{third,fourth}-frame.png` in the handoff. E2 supports the bounded release. Compare sustained M1, multiple nearby enemies, comfort with R, and competing camera anchors with a real player: PENDING, not implied by a duration or screenshot.

## 7. Boss warning and overlapping casts: only a committed release can lead

**Set up.** Compare cancelled and committed `regent.draft` at a locked floor point. Contrast a late sample during `mite.pounce` while `piercingLine` advances. A warning predicts a possible release; another cast's impact owns the shared picture only while its conductor holds.

**Work it.** Use the final four warning frames for Downdraft prep; a cancellation submits zero releases. When committed, anchor at the recorded target/floor, not the moving boss. In the transport fixture, begin the laser, advance ten frames, start the mite, then advance three frames at once. Assert a single `dive` cue and laser frame 12 on impact. A pause and half-frame sample do not advance the laser. After the remaining interval it reaches 13; a subsequent advance emits `rail` once. Reject a lost cue on a late sample, or a lens/shake duplicated for every overlapping cast.

**Evidence and transfer.** Named warning, late-render and retained-picture tests at the #1 pin supply E2; `regent-downdraft.png` and `regent-portrait.png` in the report's still directory show editor samples, the latter emulated. Apply the same ownership question to confirmed Coilwick arcs (use the mark), Bellows skim (existing flight transition, no new damage), real vs disguised escort rifles (same cue; avoid disclosing identity), or chain/rain (one score per committed area release). Matron/Regent phase changes share their respective transition score with the existing phase effect. Continuous Silt Field gets no synthetic impact. Live score rendering was bounded at 38 m and 32 simultaneous releases; the report did not test device performance at that limit.

**Self-diagnosis at #1.** A/B cover 92 selectable presentations, and Chrome sampled Impact and Dissipation for all 92. It did not play every attack live. For instance `tracerIndex` and `burstRifle` both score 6/2/18 with 30 clips/19 channels; distinct bolt/salvo bodies do not demonstrate distinct timing. Across the 67 monster presentations there are only three duration triples, all with 11 clips/eight channels. Treat these as starting grammar. The #1 report also left human audiovisual/input-feel review, full live roster, Safari, physical mobile and device performance open. Its 1,038/1,039 suite result included the inherited Chinese `VFX catalogue` failure. Do not upgrade any of these claims on this branch. The [four authored-sheet comparisons](sheets-1.md) cite the later sheets revision separately. Use them for current sheet parameters on that tree; retain the TL rows above as historical controls.

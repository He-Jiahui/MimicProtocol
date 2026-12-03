# Rank and release: DarkSignal cases

[Procedure](../SKILL.md) · [rules](../../../rules/ladder.md) · [evidence and limits](../../../../../provenance/presentation-and-routine.md) · receipts: [`756d4bc1`](../../../../../practice/x-esc-skills-2/receipt-756d4bc1.json), [`76f07f55`](../../../../../practice/x-esc-skills-2/receipt-76f07f55.json)

**D-E2** rows were computed by the [probe](../../../../../practice/x-esc-skills-2/measure.mjs) from live simulation and score code in Node, with no browser and no listener. **D-E1** rows were traced in source. Every **After** is **E0**: nobody has built it. Load is `peak / load-ms / frames from release to rest`. The player's M1 is closed by X-M1-FLASH-1 at `76f07f55` and no case here changes it.

## D1. The boss's routine slam is louder than the boss changing

**Event × channel × importance:** Matron slam, swing, cyst (rank 3) against transition and frenzy (rank 4) × lens.
**Before (D-E2, `76f07f55`).** swing 1.76/80/11.25, slam 1.62/76/11.25, transition 1.58/82/10.75, cyst 1.57/78/10.75, roar 1.37/68/10.5, frenzy 1.43/67/10.75. Regent: slam 1.63/74 and roar 1.33/64 against its two phase scores, transition 1.47/70 and gale 1.55/76 (`boss.js` plays gale at phase 3, so it is rank 4).
**Breaks** VL-2 and VL-5: the larger event ends sooner than the smaller.
**After (E0).** Every rank 3 score of a boss stays at a peak of at most 1.2 and 60 load-ms. Six scores need a cut: `matron.swing`, `matron.slam`, `matron.cyst`, `matron.roar`, `regent.slam` and `regent.roar`. `matron.rush` (1.20/55) and `matron.lastBrood` (1.13/54) already pass. Leave all four rank 4 peaks alone and lengthen only their lens tails, to rest between 18 and 30 frames. World shapes, warnings, hit frames and damage are untouched.
**Player notices:** the third slam is a blow; the phase change is an event. **Losing control:** raising transition to 2.5. The slam is then "small" only until the next boss is louder.

## D2. A trash claw cuts in front of an ultimate

**Event × channel × importance:** Husk slash (rank 1) over datumStake, barrage, transition × lens owner.
**Before (D-E2).** A slash started 12 frames into `matron.transition` owns the lens for 16 frames; into `datumStake`, 16. `elite.trail` takes `barrage` for 11. `mite.pounce` takes `barrage` for 4. `burstRifle` over the transition takes 18 frames at `756d4bc1` and 12 at `76f07f55`.
**Second path.** `LiveScores.draw` in `src/ui/live-scores.js` also lets a *wind-up preview* replace the focus by the same weight. A preview with rumble and no lens channels can therefore take the foreground from a fading higher rank.
**Attribution.** `focusWeight` in `src/vfx/transport.js` adds 3 for a held cast (6 if `max`) and then compares strength. It has no rank, so the newest held routine wins.
**After (E0).** Each score has `rank`. Focus compares rank first while the higher-ranked cast has load above 0.05, then today's weight. The same comparison replaces the preview loop in `LiveScores.draw`; a preview counts with its score's rank and may not own the lens if its lens load is 0. Bodies, cues and poses of the loser still play.
**Checks.** Six pairs above at offsets 0, 6, 12 and 24, both orders: 0 frames owned by the lower rank, including one case with a Matron slam wind-up preview over a fading R. A rank 1 alone is unchanged, frame for frame.

## D3. Nobody is pressing anything and the picture keeps stopping

**Event × channel × importance:** hostile routine contacts × picture hold × rank 1 and 2.
**Before (D-E2, stationary operator, 60 s, identical at both revisions).** Two measures. *Clock lost* is world-presentation time that score holds removed, mean per second and worst second: 3 Husks 32 / 100 ms; 8 Husks 81 / 100; 8 Mites 105 / 200; 8 Skitters 81 / 267; 6 Brutes 41 / 200; 1 Titan with its accumulating brood 168 / 267. *Repeated picture* counts only frames that resubmit the previous picture, worst second: 50, 50, 100, 133, 100 and 133 ms. The first frame of a hold is a new picture, so the two differ. The native `HitStop` beside it is capped at 100 ms in any second; score holds have no budget.
**Limit.** The fixture is a stationary target. A moving player sees fewer contacts, so this is a stress number and not a typical one.
**After (E0).** Hostile rank 1 requests no hold. All remaining score holds and native holds draw on one 100 ms ledger, strongest first, excess dropped.
**Checks.** Same six groups: clock lost, score and native together, at most 100 ms in any second. Hit times, damage and event order identical. Option off: zero holds, as today.

## D4. Thirty-two claws delete an ultimate

**Event × channel × importance:** queue overflow × cue and body × rank 3.
**Before (D-E2).** Shearwake plus 32 Husk slashes started together: Shearwake is evicted and its cue plays 0 times. The native sound was already claimed by the score, so the result is silence.
**After (E0).** Evict the lowest rank, oldest first. If a claimed cue has not played, play it at eviction.
**Checks.** `shearwake` survives; its cue plays once; memory stays at 32 casts. **Losing control:** raising 32 to 64, which moves the failure to a bigger fight.

## D5. The M2 outperforms the R

**Event × channel × importance:** Surveyor offsetBreak (M2, rank 2) against datumStake (R, rank 3) × lens.
**Before (D-E2, `76f07f55`).** offsetBreak 1.19/87/8.5; datumStake 1.18/62/9. The peaks are equal and the M2 spends 40% more time on the lens. Rifleman reads correctly on the sum (piercingLine 1.45/106, barrage 2.03/119), but per channel piercingLine has more radial, vignette and distortion (D-E1).
**After (E0).** Cut offsetBreak's lens to about 0.8 / 50, and give datumStake a local long body (ground stake, ring) rather than more lens. Leave Rifleman until a person compares them.
**Checks.** VL-2 per class table passes; DPS, hit frames and cooldowns identical.

## D6. A five-second ultimate with one accent

**Event × channel × importance:** Barrage rounds after the first, Shearwake pulses × body, sound × rank 3.
**Before (D-E1).** The score covers the first contact. Later rounds and pulses have native effects only, and there is no end beat.
**After (E0).** Copy reference R2: first and last accents, nothing on the lens between. The middle belongs to muzzle, shells and marks. End beat is rank 2: a short smoke and a settle of the pose, inside the existing channel time.
**Checks.** Lens load exactly 0 between accents; cancelling early plays the end beat once; DPS identical.

## D7. A press that cannot act says nothing

**Event × channel × importance:** refused skill press × slot, sound × priority 1.
**Before (D-E2, section `refuse`).** All six classes: pressing M2, dodge and R on cooldown yields 0 events. Blade, Seamwright, Surveyor and Summoner M2 with an empty resource: 0 events. Rifleman and Toxic M2 do not need the resource and fire.
**After (E0).** On a fresh press that cannot act, emit `skillDenied {slot, why}` with `why` = `cooling`, `empty`, `blocked`. The slot answers with one 120 ms edge flash and one short low tick. `empty` also outlines the resource pip. A held key answers once. No toast, no reticle text.
**Player chooses** to switch, wait or reposition instead of pressing again.
**Checks.** Simulation hash equal with and without the press; one event for each fresh press; 0 for a held key or a press buffered by `HitStop`.

## D8. Ready without an edge

**Event × channel × importance:** R becomes usable × slot, sound × priority 1.
**Before (D-E1).** `src/ui/hud.js` toggles a static `.ready` class. There is no sound and no edge event.
**After (E0).** When a cooldown of at least 3 s ends and the resource is present, the slot fills once over 160 ms and plays one soft tick for R only. M1 and refunds under 3 s stay silent.
**Checks.** One edge per completed cooldown; a refund that skips from 2 s to 0 is silent; nothing pulses afterwards. **Losing control:** every slot pops after every cooldown, so the R's edge means nothing.

## D9. The same 80 ms for an elite and the Matron

**Event × channel × importance:** boss defeat × hold, light, shape × rank 4.
**Before (D-E1).** No score belongs to the defeat of a boss, an ordinary elite or the operator (`elite.death` is the Blazing affix's delayed burst, not a defeat). A boss kill uses the 80 ms elite hold plus a 0.9 kick, one wide light and a 3 s banner. A reward draft opened by the same kill sets covered feedback to rest in `settleCoveredFeedback(frozen || !!raid.choice)`; the kick may be cut before it is seen (**inference**, needs a capture).
**After (E0).** Add `boss.defeat`, `elite.defeat` and `operator.fall` scores at rank 4, 2 and 4. Keep `HOLD.eliteKill` as is. Defeat uses a body collapse and a long, dim, local tail. The emphasis that must survive a cover lives in the world body, the banner and the sound, and not in the camera.
**Conflict, not resolved here.** An earlier idea was to paint 18 frames of the kill under the draft. That breaks VL-5's project value (a covered view settles in the first covered frame) and [settle-motion F3](../../../../feedback-juice/operations/cue-matrix/cases/settle-motion.md) with its held-out chest case, so it is **dropped**. Whether the draft should *open later* is a question for the owner of that draft and changes its timing, so it is a separate package.
**Checks.** A table of every boss against every channel has no unexplained blank (compare reference R5). With a draft open, camera trauma, hit rank and hit time are 0 at the first covered paint, as today. The draft's first input is accepted at the same simulation time as today, so the reveal contract in [reveal-choice](../../../../ui-choreography/operations/reveal-choice/SKILL.md) holds.

## D10. Every monster rests alike

**Event × channel × importance:** hostile residuals × all.
**Before (D-E1, checked in part by D-E2).** Hostile scores end between 13.25 and 17.75 frames whether the event is a Husk claw or a phase change. The lens part of a claw rests 7.25 frames after release; the transition rests at 10.75.
**Ranks used by every rest figure. This list is authoritative.** Rank 1 is only the eight light scores `walker.slash`, `mite.pounce`, `spitter.spit`, `spitter.pool`, `skitter.leap`, `bellows.drop`, `bellows.skim` and `lurker.rifle`; they rest at 4.75 to 7.5 frames and already pass 8. The marked heavy attacks (`brute.*`, `mote.beam`, `coilwick.arc`, `hollow.burst`, `lobber.*`, `titan.*`, `bellows.landing`, `spindle.field`, `rimepump.shot`, `shrike.dive`, `slabback.slash`, `buffer.slash`, `elite.*`, the other `lurker.*`) are rank 2; they rest at 11.25 or less and pass 12.
**After (E0).** Use VL-5's four caps. One score needs a trim: `plagueBurst` rests at 18.75 against 18 and loses 0.75 frame of lens tail. Only the rank 4 tails lengthen.

## D11. Low health has a colour but no voice

**Event × channel × importance:** health under 30% × post, sound × priority 3.
**Before (D-E1).** A red post pulse at about 0.95 Hz. No audio cue was found.
**After (E0).** One low heartbeat tick per pulse for the first 5 s, then silence until health crosses the line again. The tint remains the only continuous state. Muted or colour-reduced runs keep the vitals bar and its text.
**Checks.** VL-12: 0.95 Hz stays below three large changes a second. **Losing control:** a loop that plays until healed.

## D12. Comfort settings do not reach every lens channel

**Event × channel × importance:** accessibility × all lens channels.
**Before (D-E1).** There is a camera-shake slider (0 to 150%) and switches for hit-stop, steady warning edge and shock distortion. There is no flash intensity. Scores do not read reduced motion, and distortion off leaves radial, zoom and blur.
**After (E0).** One *Effect intensity* scale (0, 50, 100%) applied to every lens channel at the sampled result. World shapes, warnings and sounds ignore it.
**Checks.** At 0%, lens load is 0 for every score and every warning shape is unchanged.

## D13. The clean dodge already speaks (keep)

**Event × channel × importance:** avoided telegraphed strike × number, ring, voice × rank 2.
**Today (D-E1).** `raid.js` detects the avoided blow once per 0.5 s, refunds 40% of the running S cooldown, and emits `dodged` with the class gain. `hud.js` prints "CLEAN DODGE" and the gain at the operator, `scene.js` adds one ring, and the `clean` sound plays. Pools and fire trails never pay.
**Why it is the model for this shelf.** It confirms a *success*, names what it paid, sits at the body and ends by itself. It maps to reference R10 without a timed-guard mechanic.
**After (E0).** Nothing new. Only guard it: the D3 ledger and the D2 lens owner must not delay or hide these three outputs.
**Checks.** `dodged` event count, refund and gain identical; number and ring visible with effect intensity at 0%.

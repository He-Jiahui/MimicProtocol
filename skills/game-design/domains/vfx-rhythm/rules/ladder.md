# Ladder rules: rank, budget, release

[Theory](../theory/intensity-ladder.md) · [timing rules](checks.md) · [operation](../operations/rank-and-release/SKILL.md)

**t496u takes precedence over an older ladder experiment.** The table below records that experiment's tests and trial values. VL-1/2/3/4/8/12 do not permit a score to grade, invert, flash, freeze, zoom, distort or draw lines on the world today. For scoring, compare local bodies, timing, sounds and bounded recoil; a higher rank may get more of those channels and must still settle. `barrage` went from 3f hold, 1/1 invert/lines, radial .73 to 0f, 0/0 and no radial lane. Its .97 one-frame local glint and 5.3 px recovery remain. The old `flash` wrote no white quad. [Contact and overlap comparisons](../operations/score-impact/cases/unheld-contact.md).

**P** existing project value, **G** published guideline, **T** trial setting from this study. A trial setting finds failures; it is never reported as a proven threshold. Frames are 60 Hz. **Lens load** at a frame = `shake/7 + radial + color + distortion + vignette + blur`. Report `peak / load-ms / frames from release to rest`. The [probe](../../../practice/x-esc-skills-2/measure.mjs) computes it (section `ladder`).

| ID | Check | Fails when |
|---|---|---|
| **VL-1 rank** | Every event that uses the lens, a picture hold or a full-screen tint has one rank, 1 to 4, in one table | An emitter picks strength with no rank; two emitters disagree |
| **VL-2 order** | For **one owner** (one class, one boss), each higher rank beats every lower rank on peak load *and* on load-ms. It does **not** order different owners: a Rifleman's R and a boss phase are not compared. Arrival cards are anticipation and are exempt | A routine boss slam beats that boss's phase change |
| **VL-3 lens owner** | While a higher rank has load above 0.05 (**T**), a lower rank owns the lens for 0 frames. Its body, sound and warning shape still play | A trash contact cuts the release of an R |
| **VL-4 hold budget** | All reasons to stop the world-presentation clock together: ≤ 100 ms in any 1 s (**T**; the 100 ms `HOLD_BUDGET` is a project value **P** for `HitStop` alone). Excess is dropped, not queued. Rank 1 requests 0 (**P** for the player's M1, **T** for hostile contacts) | Staggered contacts each obtain a hold |
| **VL-5 rest** | Lens is exactly 0 after release by 8 / 12 / 18 / 30 frames for rank 1 / 2 / 3 / 4 (**T**). Covered views settle in the first covered frame (**P**) | Same tail for every rank; any residual; a low rank outlasting a high one |
| **VL-6 confirm** | A miss may play the cast body. Only a confirmed contact may use the hold, the heavy recoil or the break body | Whiff and hit are indistinguishable with sound off |
| **VL-7 one per cast** | Many victims, one lens event. Each body keeps its own local mark | Four deaths add four shakes |
| **VL-8 sustain** | A channel longer than 0.5 s has a local sustain, no lens between beats, and one end beat of a lower rank than its contact | Five seconds of tint; or silence after the first frame |
| **VL-9 answer the press** | A fresh press that cannot act answers in the same step with the reason at the *slot*. A held key answers once. No toast | Nothing at all; a 3.5 s message for each tap |
| **VL-10 ready edge** | One quiet edge when a skill with a cooldown of at least 3 s (**T**) becomes usable. M1 and refunds under 3 s have none | Pop and sound for every slot; or no edge |
| **VL-11 separate sources** | Native lights, ripples, kicks and `HitStop` are listed beside the score in one row per event | "The score is quiet" while a native light fires |
| **VL-12 flash and comfort** | No more than 3 large light changes in any 1 s (**G**, WCAG 2.3.1, XAG 118). Shake, hold, distortion and tint each have a working reduction; information survives at zero | Reduced motion changes only shake |
| **VL-13 bounded queue** | Overflow evicts the lowest rank first and never swallows a cue whose native sound was already claimed | Oldest dies first, even an ultimate |
| **VL-14 no number changes** | Hit, damage, cooldown, warning and `HOLD` values are identical before and after | "Clarity" that delays a hit |
| **VL-15 one instant** | For an action whose effect is already resolved when its score starts, the attack voice is heard no later than the first damage event of that action, and within one 60 Hz frame of the press (**T**) | The number is shown at 0 ms and the swing is heard at 50 ms |
| **VL-16 body before lens** | On a rank 1 hit the struck body is the largest visible change and the lens load is 0. Damage over time does not use the hit response | Every basic freezes the picture and the body keeps its colour |
| **VL-17 one kick, with a direction** | A camera kick exists only for a confirmed event of rank 2 or more (a named rank 1 exception is listed), points along attacker to body, merges by max, and leaves the aim ray alone | White noise for every swing; four kills add four kicks |
| **VL-18 bright leaves first** | In a tail with a light layer and a body or dust layer, the light layer ends at least 2 frames earlier (**T**) | A glow outlives its smoke |

**VL-3 and warnings.** In today's code a wind-up preview *can* own the foreground (`LiveScores.draw`). Under this rule a preview carries its score's rank and may not own the lens when its lens load is 0; its floor shape, arrow, icon and voice always play. So the rule can dim a warning's optics and cannot hide its meaning. If a threat is missed, strengthen its shape, voice or bearing (see [behavior-routine](../../behavior-routine/SKILL.md)).

**Historical conflict, resolved.** TL froze normal casts and X-M1-FLASH-1 experimented on a separate branch. The t496u rule starts from `c1af95cb` and applies equally to hostile contacts, every player slot, the third Blade swing and boss phases. A frequency guideline cannot grant a rare score one flash. The underlying combat HitStop has a different owner; keep its pacing independent from the VFX picture.

**Reading a failure.** VL-2: change the *lower* event first. Raising the top makes the next inversion. VL-4: count the sequence, not one cast. VL-5: sample one frame before and after the limit; a zero last frame can hide a jump.

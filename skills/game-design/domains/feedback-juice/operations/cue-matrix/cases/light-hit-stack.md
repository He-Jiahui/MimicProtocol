# Cases: the light hit, its stack and its early press

[Rules](../../../rules/checks.md) · [confirm-contact](confirm-contact.md) · [one-instant](../../../../vfx-rhythm/operations/score-impact/cases/one-instant.md) · [plan](../../../../../../../DESIGN-X-ESC-VFX-1.md)

Tags as in the plan. "After" is E0.

## H1. Where does an ordinary hit spend its budget?

| Channel | Reference, live enemy (R-E1) | DarkSignal `c1af95cb` | After |
|---|---|---|---|
| Body | Whole body near-white, about .17 s | Emissive on focal parts and veins; skin keeps its colour; same flag for damage over time (D-E1) | Whole-body mix, rest by 180 ms, not for DoT |
| Motion | Knockback by weight | Pushed .7 to 1.9 m, lean about .15 rad (D-E2) | Same push; lean follows the side of the hit |
| Debris | Directional spray, small ground marks | Directional spray and mist already exist (D-E1) | Unchanged |
| Number | Short pop | Static 13 px, one per round | Short pop, rounds merged |
| Voice | Low, small pitch changes | 35 ms tick at .055 gain, 80 ms limiter | Tick plus a short low layer, same limiter |
| Camera, freeze | **None** | Hold and lens on every press | None |

**Lesson.** The reference is not stronger. It spends in a different place: on the body that was hit, and not on the player's picture.

## H2. One flag, two meanings

**Before (D-E1).** `damageEnemy` sets `hitFlash = .12` for a round and for a venom tick. A body burning in the dark blinks like a struck one.
**After.** Drive the response from the `hit` event, which already excludes damage over time, and add the body id and direction to it.
**Must stay.** A body that still looks human shows no new response. A brighter tell would reveal an unscanned mimic.

## H3. A burst is one flash

**Trap.** Restarting the flash at each of three rounds 70 ms apart gives a flicker. **After.** A hit inside 120 ms refreshes the level and never drops it to zero, which also keeps the area under the three-changes-a-second guideline (VL-12).

## H4. The early press

**Before (D-E2).** A one-frame M1 tap 50, 100 or 150 ms before ready acts in no class. At 17 ms it acts in four classes and fails for Blade and Toxic.
**Reference (R-E1).** One short buffer near the end of recovery, cleared by an interruption.
**Decide.** Keeping the press changes simulation input, so it belongs to **John**. Measure first with the refusal event of [state-edges](state-edges.md): `why: 'early'` gives a count from real play.
**Losing control.** Queuing more than one press. The character then performs attacks nobody asked for.

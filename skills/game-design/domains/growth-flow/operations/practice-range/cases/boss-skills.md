# A practice boss appears, but its skill never starts

[Theory](../../../theory/model.md) · [range rules](../../../rules/checks.md) · [range procedure](../SKILL.md) · [fixed-clock source and rights](../../../../../provenance/FIELDNOTES.md)

## 1. The dummy warning is a false positive

At `756d4bc1`, build `PracticeSession` with `generateWorld(7,{annex:true})`, one known body, default class and chest position, manual refresh and warning scale 1. Run 480 calls to `stepRaid(raid,1/60)` with no input. Record the source on every `enemyBlast` call; one-based ticks start at the first step after build. Do not press an ability or start an encounter from the test.

| Selected body | Initial state | Counter off: boss warnings | Counter on: blast sources and ticks |
|---|---|---:|---|
| Matron | static | 0 | Counterfire 121, 242 |
| Regent | static | 0 | Counterfire 121, 242 |
| Dummy | static | 0 | Counterfire 121, 242 |
| Walker | hunt | 0 | none in this fixture |

The visible ring proves a warning producer works. The matching dummy trace identifies **which** producer: in `practice.js` the `dummy || boss` branch assigned `homeX`; the range counter selected from those targets in sight and within 40 units. Neither boss had an encounter clock. The high-importance event (boss winds up, then releases) was absent on both the warning and combat channels. Raising Strength, shortening cooldowns or making the ring bigger would exercise the wrong system. Walker can still attack through ordinary AI; the last row makes no claim that Walker was harmless.

**After X-RANGE-BOSS-1, same eight-second trial.** At the default chest `(100.5,68.5)`, each of the two bosses warned on tick 278, released its own Slam on 362, and had no first warning or positive busy time by 393. Switching Counter on changed none of those readings. The dummy retained its two Counterfires with Counter on, zero with it off; the Walker released `walker.slash` on ticks 292 and 435 in both settings. A live boss thus supplied a 1.4 s Slam warning; it did not inherit the dummy’s 1.0 s warning, strength or rhythm. These are simulation observations, not evidence that anyone saw the cue.

## 2. Compare the same decision at the same distance

Build a reference `Raid` in sandbox mode on the same annex. Set the site to `{x:100,z:100,hx:12,hz:12,r:12}`, put the player at `(100,97)`, then use the normal `startBoss` entry for `works` or `finial`. The opening body is three units away. Leave intro, HP, movement and attack timer alone. Step at 60 Hz. Register `onVfxWarning` and `onPresentation` **as observations**; for recovery also inspect the warning area and the owner's busy clock.

In this reference fixture on `756d4bc1`, both bosses started their own Swipe on tick 278 (after 2.6 s intro and 2.0 s attack clock), released on 320, and had neither the first area nor positive busy time by 338. The 42-tick warning is not 42 ticks of damage. At tick 477 the second move distinguishes the close-contact fixtures: three `matron.fan` marks versus four `regent.draft` marks. In the range, build the selected target through the normal setup and match this distance before making an exact timing comparison. At a different distance, compare the move the actual kit chooses; a different target position can correctly select a different opening.

**After X-RANGE-BOSS-1, four-unit close trial.** Start at `(body.x+4, body.z)`. Both range bosses now match the close Swipe timing above. With warning scale 1.5 the warning still begins at 278, releases at 341 instead of 320, and recovers by 359 instead of 338: 21 more ticks of warning (0.35 s). Their distinct next moves both begin at 498 instead of 477. The component identities matter: an unbound `swipe` string or an unchanged timer does not tell you which actor released it. The automated positive control is [practice-boss.test.js](../../../../../../../test/practice-boss.test.js).

Use one negative control with a sidestep or kill in the warning interval. A disappearing ring alone also occurs after cancellation: for the untouched fixture require a **release**, and for the cancelled fixture require none. Only a human session can establish whether the operator recognized the opening or read the warning in time.

## 3. Kill one caster, refresh the group, preserve the next attempt

Use count two, the same known boss kind twice, `counter:false`, `mortal:true`, automatic refresh. One body per selection is insufficient evidence for a repeated kind. Wait for two warnings, record each actor ID and area, then kill one owner during wind-up. Keep the other alive past its warning expiry. Inspect releases by actor, remaining targets, and any boss bounty, cache choice or pickups. Expect exactly one surviving caster from the original pair; none of the killed actor's pending releases may deal damage. Now kill the survivor. Require fresh owners on the replacement wave; they must earn their own first casts through simulation time. Do not infer absence of stale hazards from an empty HUD or an unchanged profile balance.

Repeat with one boss plus a dummy and one ordinary hunter. Killing the boss must not remove these neighbors. The dummy may cast Counterfire only when enabled; the ordinary hunter keeps its own behavior. A direct field encounter start clears bystanders and assumes a single active arena, so calling it unchanged for every range selection is not a valid fix. These are separate checks from the first-cast comparison; a pass on the single boss cannot establish mixed-line ownership or campaign isolation.

**After X-RANGE-BOSS-1, duplicate Regent trial.** Use the same seed and default chest as case 1 with two Regents and make the observer invulnerable for this lifecycle probe. Bodies 1 and 2 warned on tick 278. Kill body 1 immediately: only body 2 released Slam on tick 362. Kill body 2 after release: the auto-replacement pair (5 and 6) both warned on tick 641. At the 700-tick cutoff there were zero pickups, zero boss cash and no cache choice. The new warning was observed; the cutoff precedes the new pair’s release. Live combat phases and parts belong to each selected owner; a shared bay supplies placement, not a single shared boss clock. Arena retreat, gate sealing and the campaign bounty are not prerequisites for a practice cast.

**Two ways to break a passing kill test.** First, kill a boss with a projectile landing or a player area on its last pulse, while Matron fan projectiles and warnings are live. Removing the boss's hazards replaces the arrays being visited. Review observed the spent player lob landing twice; after removing the spent effect from the surviving queue, the lob landed once and the expiring area ended once. Second, push all eight Matrons across the 70% notch together. Independent clocks alone originally yielded eight burrowed bodies at one center and 32 cysts on four spots. Give each encounter a nest center on the same six-metre grid, fitting its bounds inside the open bay. Require eight distinct centers and 32 distinct, unobstructed cyst positions, not just 32 object IDs. These checks measure ownership and placement; they do not certify how easily people can read an eight-boss fight.

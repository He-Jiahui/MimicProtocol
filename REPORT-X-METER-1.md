# X-METER-1 · Operator damage meter

Local branch: `codex/mimic-meter-t409u-20261201`, based on `474dceff18e4dd48375caf560eefd10f9e227b94`. This package adds an observer to the existing simulation; it does not change attack, mitigation, healing or encounter rules.

Worktree and screenshot location: `/Users/johnhe/Documents/git/worktrees/mimic-meter-t409u-20261201/`.

## Using the meter

**Settings → Combat → Operator damage meter** controls `damageMeter` in `mimicprotocol.settings.v1`. The default is `false`, including for older settings without the key. Enabling it starts a fresh ledger for the current operator. Disabling immediately hides both views and discards the ledger. There is no meter in the hub, on the title screen or in the debrief. The old always-visible five-second practice readout is gone; target health plates remain.

Click the live category name to cycle through damage dealt, healing done and damage taken. Desktop shows the rate, total and up to three leading contributors. The short-screen HUD trims the list. On touch, the rate doubles as a category switch beneath Pause. The full list and a category selector are under Combat in the pause sheet on both layouts, including when the camera has the pointer locked.

## Segment and amounts

- A positive effective damage or healing event starts a segment. After eight simulated seconds without another such event, the segment freezes and remains readable. The next event replaces it. Entering a new raid, retrying the range or enabling the setting starts empty. A pause costs no time.
- DPS, HPS and DTPS use the same denominator: time since the first event, capped at the last event plus eight seconds, with a one-second minimum. The quiet tail counts. Regen or a medkit that still restores health extends the window; overhealing does not. The ledger keeps full precision; the HUD rounds to one decimal.
- Damage is health actually removed, capped at health remaining. Absorbed hits, dodges, overkill and invulnerability add nothing beyond the HP that was lost. Disguise damage counts the apparent body's health; an immortal dummy's refill does not erase the damage that broke it. Healing counts HP restored after modifiers and the maximum-health cap. A max-HP recalculation or practice respawn is not a heal.

## Application paths and ownership

| Category | Where the amount comes from | Source examples |
| --- | --- | --- |
| Damage dealt | `Raid.playerHit` carries the source to `damageEnemy` / `hitHuman`. The debit is observed after recipient modifiers, armor and nonlethal caps, before kill callbacks or dummy refill. `cars.js` carries operator credit through hull damage, rammed obstacles and explosion chains. | Named kit attacks and distinct follow-ups such as Suppression burst, Venom rupture and Line Discharge; Venom, Red Fray, plague, bleeding, thermite, trap links and stake burn; sentry, drone and double; item and aspect effects; vehicle ram and explosion. Copies of the same attack contribute to that attack. |
| Healing done | `Raid.heal` measures the difference between the operator's HP before and after application. `useMedkit` retains the kit name for each application tick. | Standard, Field, Trauma and Stabilizer Medkits; Second Wind on a clean dodge; Mimic Heart on a qualifying kill; gear regeneration; level-up healing. The existing healer-summon branch is tagged if invoked. |
| Damage taken | `Raid.damagePlayer` observes damage after defenses. `drain`, `fall` and the Blood Shrine have separate HP debits. Melee contacts, projectiles, blasts and persistent areas carry the attacker and attack through to application. | Husk slash, Brute charge, Coilwick chain arc, Bloat spit and its pool, elite affixes, boss and brood attacks, practice counterfire, training strike, falling debris, falls, vehicle blasts and shrine health loss. Enemy-triggered car explosions retain the initiating attack. |

The ledger belongs to one `Raid` and does not credit allied rifle fire, unoccupied traffic, enemy self-destruction or damage received by a vehicle in place of the operator. A status shared across multiple applications (for example, outgoing Venom) is one effect. Incoming venom is a single stacked drain in the sim: its row retains the distinct enemy/attack origins of the active stacks rather than guessing a per-caster split. Enemies of the same type using the same attack share a row.

There is no player damage-proportional lifesteal or environmental healing volume on this base. The `leech` method heals an enemy; the Siphoning aspect pays class resource. Neither is operator healing. Mimic Heart is credited by its real on-kill heal. No synthetic source was added to fill those categories.

## Verification

- `npm test`: 802 passed, 0 failed, 0 skipped, 0 cancelled. Five focused tests cover the opt-in HUD and settings ledger, direct skill and bleed breakdowns, shielded enemy damage, actual medkit ticks and overhealing, friendly-fire exclusion, dummy overkill, quiet-window reset, delayed sac/pool/venom attribution and ownership through vehicle explosion chains. The pre-existing range-panel assertion now verifies that its independent damage readout is absent; target plates and range-control assertions remain.
- Chrome/WebGPU, fresh temporary profile: off by default in title, hub, annex, first deployment and range. The real checkbox enabled the meter, survived a reload into the annex, and disabled it again in free exploration. The hub stayed quiet with the preference enabled. The live category switch and the paused full breakdown were checked.
- [Stills](shots-x-meter-1/): 01–02 show the checkbox off and on; 03–05 show all three live categories in one four-second Blade range fixture; 06–07 show the compact landscape touch HUD and full touch breakdown. The fixture used real attacks, Anticoagulant, a counterattacking target dummy, a Husk, gear regen and a Standard Medkit. Results: 144 dealt (36 DPS), 19.78125 healed (4.9 HPS displayed), and 26.4 taken (6.6 DTPS). Desktop was 1366 × 850; touch was emulated at 844 × 390.

English meter text only. Physical-device touch playtesting and translation remain for later. No production build, push or merge was performed.

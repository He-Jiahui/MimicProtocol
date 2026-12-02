# X-ITEM-RUNES-1: in-raid sensor and effector accessories

MB-192, t469u to t479u. Design only. No game code, icons, tests or HUD widgets exist for this yet.
Branch `claude/mimic-item-runes-t469u-20261202`, starting tip `756d4bc1abaf0d6420b77e0ad8486657ed050eda`.

**How to read the numbers.** Three kinds appear, and each is labeled.
- *Bot*: the scripted test bot at the starting tip. Damage and item-share figures come from 24 raids (seeds 1001 and 1003). Sensor rates come from 48 (four seeds, invulnerable and mortal). Not human play.
- *Model*: a paper calculation with no combat (`growth.mjs`, `bounds.mjs`).
- *Trial*: a starting setting I chose. It needs play testing.

All probes and frozen results are in [skills/game-design/practice/x-item-runes-1](skills/game-design/practice/x-item-runes-1/README.md).

---

## 1. Goals and non-goals

### Why change

| Finding | Evidence |
|---|---|
| The current effects start once per cast "ticket". Copies, later ticks, sentries and late trap blasts do not start them. | Code: `src/sim/accessory-combat.js` (`beginCast`, `contact`). This contradicts "all derived attacks count". |
| Items contribute little. The median share of player damage from accessories was 4% in minutes 1–5, 10% in 6–15 and 15% in 16–30. | Bot, 12 invulnerable runs; 10 in the last window. Range in the last window: 0–46%. |
| Bot damage did not clearly lag. Median kit plus item damage per second grew 3.9× (96 to 370) from the first to the last window. Normal-enemy HP grew 4.2× between the midpoints of those windows. | Bot and model. Larger crowds inflate the damage figure, because more bodies are hit, so it overstates single-target growth. The stated requirement that players keep up remains the target; this does not prove they fall behind today. |

### Goals

1. Every class and every skill slot can drive in-raid effects, including through derived attacks.
2. Modeled median offense, from a raid's minute 0, stays at or above monster HP growth from minute 5 onward for a slow, unplanned drafter as well as a fast, planned one. At minute 2 the four profiles at 60% and 40% pace are below it, by 2% to 11% (section 6).
3. Every fire is visible and audible. The first item picked is a complete working pair.
4. Points spent per second have a hard ceiling (the sum of the six caps) that does not depend on how many events occur.
5. Players shape the build by choosing pieces, rebinding them, and deciding when to lock an advanced pair.

### Non-goals

- No change to out-of-raid equipment, Aspects, Latents or skill trees, except where section 9 names a consumer.
- No copy of another game's names, numbers, art, interface or runes. The sources in section 12 supply ideas and failure reports only.
- No random proc chance. Charge is deterministic, so players can learn it.
- No second system beside the old one (section 9).

---

## 2. Damage-source attribution

### The rule

> A hit belongs to the skill whose press started the chain of causes. This holds however late the hit lands and whatever delivers it.

Reading the printed `source` label is not enough. Two cases are ambiguous today: Surveyor stake pulses print as `Offset Break` with `m2:false`, and Venom can come from M1, a pool, a dodge or a cloud. The engine must therefore carry an explicit origin.

```js
// created once, when a press succeeds; every child object stores the same reference
origin = { slot: 'm1' | 'm2' | 's' | 'r' | 'none', behavior, castId, kind: 'skill' | 'item', pair: null }
```

| Carrier | Rule |
|---|---|
| Projectile, area, trap, sentry, stake, summon, `raid.after` callback | Stores `origin` at creation and passes it to every `playerHit`. |
| Damage over time and statuses | Stores the origin of the application that added it. When a status has several appliers, the newest application owns the ticks from then on. |
| Twinned or echoed copy | Inherits the origin. Its charge is multiplied by 0.4. |
| Rending, Hollow Heart and similar passives | If a skill hit caused it, it inherits that hit's origin. The trial weight is 0.1. (The replay scored these at 0, so it slightly understates charge.) |
| Melee strike | Not a class skill. It has `slot:'none'` and charges only sensors that do not name a skill. |
| Vehicle, allied soldier | `slot:'none'`. No charge. |
| Effector damage | `kind:'item'` with its pair index. It never charges a damage sensor. |

### Attribution table

| Class | M1 | M2 | S | R |
|---|---|---|---|---|
| rifleman | Burst Rifle | Piercing Line, Suppression burst, Line Discharge | Tactical Roll (no damage) | Suppressive Barrage |
| blade | Three-Strike Combo | Latchcut, its echo | Lunge Dash | Shearwake, Red Fray |
| summoner | Marker Grenade | Deploy Sentry and all sentry fire | Tactical Hop (none) | Switchyard Flight: opening, designated and free bombs |
| toxic | Toxic Spit and the Venom it applies | Wither Cloud, its Venom, Venom rupture | Acid Slide pool and its Venom | Plague Burst and its ticks, Plague death cloud |
| seamwright | Seam Thrust | Fuse Tack blasts and link sparks | Slip Step (none) | Pattern Double thrust and trap |
| surveyor | Tracer Index | Offset Break, marked-death blast | Chain Step (none) | Datum Stake burn **and stake pulses** |

S skills without damage still charge `slip_coil` from the cast, and `surge_rail` from the movement.

### Charge from damage

```
charge = gain × weight(source) × tier × crowd × copy × affinity × S(L)
```

- `weight(source)` equalizes fast and slow attacks: Burst Rifle 0.35, Toxic Spit 0.65, Tracer Index 1.2, Venom tick 0.08, sentry shot 0.2, and so on. The whole table is `weights` in [econ.json](skills/game-design/practice/x-item-runes-1/econ.json). No skill source has weight 0.
- `tier` is 1 for normal enemies and 1.5 for elites, bosses and other large enemies.
- `crowd`: in one simulation step, the first three targets hit by the same source count 1, 0.5 and 0.25. Further targets count 0. Crowds help, but cannot multiply charge.
- `copy` is 0.4 for echoes and 1 otherwise.

**Who must never be hit.** Sensors and effectors act only on bodies where `raid.isTarget(e)` is true. They never damage, mark, move, reveal or identify anyone who looks human. Scan damage follows the same rule.

---

## 3. Sensor catalog (传感配件)

A sensor is any event the raid can observe, an amount, and a context. The catalog is open: a new sensor is one data row plus, if needed, one emit point. The first set has 20.

### How charge amounts work

- **Fixed**: a set number per event (`trigger_cam`).
- **Value-scaled**: depends on what the event supplies, such as percent of max HP lost, meters moved or targets scanned.
- **Elapsed-scaled**: for casts, 30 points per second since the last cast of that slot, clamped to a range. A long cooldown pays more per press. Pressing again quickly pays the minimum.
- **Time-scaled**: points per second while a condition holds.

Every sensor has a token bucket. `cap` is the refill in points per second and `burst` is the most it can accept at once. Charge above the available tokens is discarded, so a rare event can pay a large lump while a flood of events cannot exceed `cap`.

Values are for level 1 (*trial*). `gain`, `cap` and `burst` all multiply by S(L) from section 6.

| Sensor | Family | Event | Charge | cap / burst | Context emitted |
|---|---|---|---|---|---|
| `trigger_cam` | fire | M1 press succeeds | 18 | 60 / 60 | cast point, aim direction |
| `bore_tap` | fire | M1 deals damage, derived included | 18 × weight | 60 / 60 | source, target, amount, skill, hit point |
| `breech_relay` | tool | M2 press succeeds | 30/s elapsed, 40–240 | 60 / 240 | cast point, aim direction |
| `charge_tap` | tool | M2 deals damage, derived included | 24 × weight | 60 / 120 | as `bore_tap` |
| `apex_switch` | apex | R press succeeds | 30/s elapsed, 300–900 | 60 / 900 | cast point, aim direction |
| `apex_tap` | apex | R deals damage, derived included | 30 × weight | 70 / 240 | as `bore_tap` |
| `slip_coil` | motion | S press succeeds, or S deals damage | 30/s elapsed, 60–240; damage 20 × weight | 60 / 240 | start, direction, distance; or hit target |
| `scan_comb` | sense | Scan completes | 350 + 30 per legal target, 8 at most | 60 / 600 | scan point, scanned targets, targets in range |
| `strike_plate` | guard | A hit lands on the player | 40 + 8 per 1% max HP, 20% at most | 60 / 200 | attacker, amount, hit direction |
| `bleed_gauge` | guard | HP falls for any reason | 14 per 1% max HP | 60 / 200 | amount, attacker if known |
| `mend_gauge` | guard | HP is actually recovered | 14 per 1% max HP | 60 / 200 | amount, player position |
| `ward_meter` | guard | Shield is gained | 14 per 1% max HP | 60 / 200 | amount, player position |
| `dose_latch` | guard | Medkit used | 900 | 60 / 900 | player position |
| `near_miss` | motion | Clean dodge | 260 | 60 / 260 | attacker, dodge direction |
| `stride_counter` | motion | Distance walked | 6.5 per m | 45 / 60 | distance, direction, speed |
| `surge_rail` | motion | Dash or sprint displacement | 40 + 10 per m | 60 / 140 | distance, direction, speed |
| `still_anchor` | sense | Still for at least **0.5 s** | 45 per s | 45 / 45 | player position, facing |
| `quiet_ear` | sense | Unhurt for at least **3 s** | 30 per s | 30 / 30 | player position, facing |
| `kill_tally` | sense | Enemy dies to a skill origin (effector kills pay only the 20% link of section 6) | 18, ×4 for elites | 60 / 150 | death point, victim, killing origin |
| `salvage_loop` | sense | XP shard picked up | 24 | 60 / 120 | pickup point |

**Combat gate.** Sensors charge only while the gate is open. It opens for 3 s after the player deals or takes damage, or while a *hostile, moving* enemy (`isHostile`, not a static cyst or dummy) is within 35 m and in line of sight. `scan_comb` is the exception: it charges from any completed scan that finds at least one legal target, and so opens the gate. Pressing skills in an empty street charges nothing.

**Trickle.** Every pair receives 10 points per second while the gate is open, inside its own token bucket (60 points per second and 60 at once when no sensor is bound). It keeps a starved sensor from being worse than an empty slot, and it is what an unmatched half runs on (section 5).

**Exact cases.**
- A copy fired by a skill does not count as a press for `trigger_cam`, `breech_relay`, `apex_switch` or `slip_coil`.
- `strike_plate` counts every hit that reaches the player, including the part a shield absorbs. `bleed_gauge` counts only HP actually lost, and not HP paid by choice (a Signal Shrine, for example).
- `mend_gauge` and `ward_meter` ignore heals and shields that come from an effector. Those can pay only through a link (section 6). The level-up heal does not count.
- Every sensor event has a context listed above. Anything missing uses the fallback list in section 4.

**The next sensors to add**, each with an obvious emit point: skill copy fired, enemy stunned or slowed, status applied, elite first seen, reload or ammunition spent, station used, ally hit, level gained.

**Bot-granted charge per engaged second at level 1.** Each cell is the median and the lowest–highest of four seeds (1001, 1003, 1005, 1007), so 48 runs in all. Offensive, motion and sense rows use minutes 6–15 of invulnerable runs. Guard rows and `near_miss` use whole mortal runs. The bot only scans when ready and rarely dodges, stands still or uses Summoner's R, so those rows are bot-starved and not human rates. `mend_gauge` and `ward_meter` include heals and shields from today's accessories, which section 9 excludes; they overstate slightly.

| Sensor | rifle | blade | summ | toxic | seam | surv | median |
|---|---|---|---|---|---|---|---|
| `trigger_cam` | 50 (49–58) | 42 (33–48) | 29 (26–31) | 66 (65–75) | 35 (33–37) | 35 (34–40) | 38 |
| `bore_tap` | 55 (45–59) | 41 (37–48) | 38 (27–41) | 64 (62–64) | 31 (26–35) | 49 (46–54) | 45 |
| `breech_relay` | 33 (33–34) | 44 (41–45) | 23 (14–26) | 38 (38–38) | 38 (37–40) | 49 (44–52) | 38 |
| `charge_tap` | 26 (23–30) | 34 (28–44) | 45 (39–52) | 47 (44–54) | 44 (40–55) | 59 (52–66) | 45 |
| `apex_switch` | 33 (31–39) | 30 (30–31) | 2 (0–3) | 30 (30–31) | 31 (30–33) | 38 (37–40) | 31 |
| `apex_tap` | 20 (19–22) | 24 (19–30) | 0 (0–1) | 24 (23–24) | 48 (43–54) | 58 (49–61) | 24 |
| `slip_coil` | 24 (21–27) | 48 (46–51) | 15 (10–21) | 21 (16–22) | 31 (29–34) | 19 (17–22) | 22 |
| `scan_comb` | 34 (31–38) | 20 (20–20) | 30 (29–31) | 25 (24–25) | 24 (23–24) | 25 (25–37) | 25 |
| `strike_plate` | 11 (6–14) | 40 (31–47) | 12 (9–13) | 15 (12–19) | 20 (17–27) | 9 (9–12) | 13 |
| `bleed_gauge` | 10 (7–12) | 20 (18–23) | 11 (9–13) | 14 (12–15) | 18 (15–28) | 9 (8–12) | 13 |
| `mend_gauge` | 7 (5–8) | 15 (13–17) | 9 (8–10) | 9 (8–10) | 11 (10–12) | 6 (6–7) | 9 |
| `ward_meter` | 0 (0–0) | 35 (29–36) | 0 (0–0) | 0 (0–0) | 0 (0–0) | 0 (0–0) | 0 |
| `dose_latch` | 8 (6–9) | 16 (12–22) | 9 (6–13) | 10 (8–11) | 14 (13–17) | 7 (6–9) | 9 |
| `near_miss` | 2 (1–4) | 6 (3–9) | 1 (0–2) | 1 (0–1) | 0 (0–2) | 1 (0–2) | 1 |
| `stride_counter` | 20 (16–29) | 11 (8–14) | 21 (20–24) | 18 (17–22) | 28 (26–34) | 23 (22–26) | 21 |
| `surge_rail` | 8 (8–9) | 75 (74–76) | 6 (4–8) | 7 (5–10) | 48 (42–54) | 7 (6–9) | 8 |
| `still_anchor` | 7 (1–12) | 0 (0–0) | 2 (1–5) | 5 (3–8) | 3 (0–4) | 3 (3–5) | 3 |
| `quiet_ear` | 18 (15–21) | 2 (0–6) | 16 (11–27) | 11 (9–16) | 15 (11–20) | 18 (12–22) | 15 |
| `kill_tally` | 36 (32–41) | 29 (23–31) | 46 (37–56) | 32 (29–36) | 37 (33–42) | 37 (28–41) | 36 |
| `salvage_loop` | 16 (13–23) | 20 (19–21) | 21 (12–24) | 18 (14–20) | 25 (24–28) | 14 (13–18) | 19 |

`ward_meter` is offered only to a player with a current shield source: the class, an Aspect such as Bulwark, or an owned effector that grants a shield. For five classes the bot never had one, so they read 0.

---

## 4. Effector catalog (效果配件)

Each effector spends a fixed `cost` per fire. **V** is the value of one point, defined in section 6. A fire has a damage budget of `cost × V`, and no row may spend more than **200%** of it across all bodies. All values are *trial*.

**Lasting effects hold a pool.** `burn_thread`, `orbit_saws` and similar add their budget to a pool instead of restarting. (`thorn_shell` has its own rule in the table.) The pool pays out at half its content per second, so a frequent sensor makes a fast burn and a rare one makes a slow one. It holds at most 10 fires' worth, above which the HUD shows the pair as saturated. The fastest sensors can exceed it at high levels (`apex_tap` reaches about 225 points per second at level 20 on a cost-40 effector), and so can one large lump such as an `apex_switch` press. That overflow is lost. The growth model ignores it. The pool belongs to the target for burns and to the player otherwise.

| Effector | Cost | What it does | Target |
|---|---|---|---|
| `needle_driver` | 10 | One fast needle | hit target |
| `arc_splitter` | 25 | Lightning: primary 70%, then up to 3 others within 7 m at 40% each (190% in all) | hit target |
| `splash_jacket` | 30 | Burst of 2.5 m: 50% to each body, up to 4 | hit point |
| `burn_thread` | 40 | 130% over about 4 s, held as a pool on the target | hit target |
| `pellet_fan` | 45 | 7 pellets in a 40° cone, 20% each | toward target |
| `frag_lobber` | 60 | Thrown grenade, 0.45 s flight, 2.5 m: 40% each, up to 5 | target position when thrown |
| `pulse_ring` | 70 | Ring from the player, 5 m: 33% each, up to 6 | player |
| `orbit_saws` | 80 | 3 blades circle the player, paying a 160% pool over 5 s; each body is cut at most once per 0.5 s | player |
| `seeker_rack` | 90 | 3 homing missiles, 40% each, different targets when possible | nearest three |
| `shock_lance` | 120 | Piercing line of 14 m: 100% to the first body, 50% to each of the next two | toward target |
| `plate_cutter` | 50 | Armor break: +6% damage taken, 3 stacks, 8 s; further fires only refresh | hit target |
| `weak_signal` | 60 | Target deals 12% less damage for 4 s | hit target or attacker |
| `frost_vent` | 70 | 4.5 m, 35% slow for 2 s | event point |
| `stall_pin` | 100 | 0.6 s stun; the same body cannot be stunned again for 4 s; bosses take a 20% slow instead | hit target |
| `drag_hook` | 110 | Pulls up to 3 bodies by up to 4 m; only `movable` bodies | cluster near the event |
| `mend_draw` | 50 | Heals 1% max HP × E × G | self |
| `ward_cell` | 60 | Shield of 1.8% max HP × E × G for 5 s; later fires add to it up to the 40% limit | self |
| `thorn_shell` | 70 | A pool that lasts 6 s after the last fire. Each attacker takes 35% of what remains, 4 hits at most per fire. It does not pay out over time like the others | attackers |
| `cloak_film` | 100 | 25% damage reduction for 1.5 s; a refire refreshes it | self |
| `cadence_spring` | 40 | +10% attack speed for 4 s; a refire refreshes it | self |
| `crit_lattice` | 40 | +8 crit chance for 4 s; a refire refreshes it | self |
| `coolant_spine` | 60 | −0.4 s on the longest running skill cooldown, at most 1 s removed per real second | self |

Level raises control and buff *duration* by at most 50%, never their percentages. Effector damage does not crit, so it must use a no-crit option on `playerHit` rather than the current accessory helper, which rolls crit.

**Defense limits.** All effectors together can add a shield of at most 40% of max HP and heal at most 6% of max HP per second. The existing 75% mitigation cap still applies.

### Targeting and fallback

Every rule below requires a body that is alive, passes `raid.isTarget`, is on the same level, and has line of sight from the point the effect starts. Anything that displaces a body (hooks, knockback, thrown blades) also requires `movable`. The effector reads the context of the event that pushed the meter over its cost and uses the first rule that applies:

1. The hit target or attacker, if alive and legal.
2. The event's own point (scan point, death point, landing point): the nearest legal enemy within 12 m of it.
3. The nearest legal enemy within 12 m of the cast point or player, with line of sight. Ties are broken by the seeded raid RNG.
4. A random direction from the seeded raid RNG. The effect plays, can hit whatever legal body it meets, and the points are spent.

Self effects skip this list. When one charge causes several fires, each fire picks its target again, so the second fire does not hit a corpse.

| Event | What the effector learns |
|---|---|
| Damage | Source, hit target, amount, skill. Clear target. Frequent, so less charge per event. |
| Cast | Cast point and aim only. Uses rule 3. Rare, so more charge per event. |
| Movement | Distance, direction, speed. A cone or line fires along the direction. |
| Scan | Scan point and the scanned bodies. Multi-fire spreads over them. |

---

## 5. Binding: six sensors, six effectors, one to one

- Six sensor slots and six effector slots. Row *i* binds sensor *i* to effector *i*.
- Each pair has one meter. On every grant, while `meter ≥ cost`: subtract `cost` and fire. The remainder stays.
- Your example works as written. A level-4 `trigger_cam` grants 30 per M1 press with a cap of 100 per second. Bound to a 10-point effector, it fires three times.
- **An unmatched half still works.** A sensor without an effector drives a *stock needle* at half strength (E = 0.5, cost 10). An effector without a sensor runs on the 10 points/s trickle alone. An owned sensor always adds to that trickle, so no pick makes a pair slower.
- **The first item of a raid is a complete pair.** Each first-draft card grants a **damage** effector and a sensor with a median bot rate of at least 30 points/s for that class, taken from `pooled` in `charge-result.json`. Both are level 1. The lists today are: rifleman: `trigger_cam`, `bore_tap`, `breech_relay`, `apex_switch`, `scan_comb`, `kill_tally`; blade: `trigger_cam`, `bore_tap`, `breech_relay`, `charge_tap`, `apex_switch`, `slip_coil`, `strike_plate`, `surge_rail`; summoner: `bore_tap`, `charge_tap`, `scan_comb`, `kill_tally`; toxic: `trigger_cam`, `bore_tap`, `breech_relay`, `charge_tap`, `apex_switch`, `kill_tally`; seamwright: `trigger_cam`, `bore_tap`, `breech_relay`, `charge_tap`, `apex_switch`, `apex_tap`, `slip_coil`, `surge_rail`, `kill_tally`; surveyor: `trigger_cam`, `bore_tap`, `breech_relay`, `charge_tap`, `apex_switch`, `apex_tap`, `kill_tally`. Regenerate them if the sensor table changes.
- Duplicate pieces level the one you own. Neither row can hold the same piece twice.

### Rebinding

The player can swap two sensors or two effectors in the bag **at any time**, including in a fight. A swap costs:

- Both rows take no charge, refill no tokens and fire nothing for **8 s of simulation time**. Opening the bag freezes the simulation, so pausing does not shorten the wait.
- Both meters and both token buckets empty, and the elapsed timer of any cast sensor involved restarts.
- Pools and timed effects from those rows end at once.

*Why this cost.* If swapping were nearly free, one strong effector could be moved under each rare sensor in turn, pause by pause. With R about every 25 s, two swaps per cycle block two rows for 16 of those 25 s. An earlier version of this design allowed swaps only out of combat, which made them unavailable for most of a raid. The independent review caught both mistakes. The practice range has no lockout.

**A new piece chooses its row.** It lands in the first empty row of its side, unless the player picks another empty row on the draft card. That choice is free. Locked advanced pairs refuse, and say why. Section 7 describes the flow.

### Advanced pairs

When a listed sensor and effector are **both at level 4 or higher**, the next draft includes an *Assemble* card. Taking it uses that draft pick and does three things:

1. It binds the two pieces into one row and **locks** them. They can no longer be swapped. The pieces they displace move to free rows, and those rows pay the same 8 s cost as a swap, so Assemble is not a free rebind.
2. It reduces the effector's cost by 20%. The fire's budget still uses the **original** cost, so each point deals 1.25 times the damage. The model and the flood bound include this.
3. It adds the behavior in the table. This is a new verb, not only a larger number.

Later copies of either piece still add levels. The player can decline the card. It returns while the pair stays eligible.

| Advanced pair | Sensor + effector | New behavior |
|---|---|---|
| Cage Current | `strike_plate` + `arc_splitter` | The arc starts at the attacker and returns to the player, with 4 m of knockback to `movable` bodies at the end |
| Cold Bus | `scan_comb` + `frost_vent` | Every scanned body vents its own frost |
| Shatter Veil | `quiet_ear` + `ward_cell` | The raid tags the latest effector shield. If the shield breaks while that tag is live, it bursts for 5 m |
| Tow Line | `stride_counter` + `drag_hook` | The hook drags bodies along the player's walking direction |
| Residual Grid | `charge_tap` + `frag_lobber` | Each grenade leaves a 2 s field at the M2 hit point |
| Banked Pulse | `mend_gauge` + `pulse_ring` | The ring widens with the amount healed, from 5 to 8 m |
| Open Interval | `slip_coil` + `plate_cutter` | Passing through bodies during S applies the break to each |
| Second Cycle | `apex_switch` + `coolant_spine` | Pressing R also refunds 25% of every other skill's remaining cooldown, once per press. Points above that spend as ordinary fires, which the 1 s per second limit mostly wastes, so this pair is worth more to a class with short cooldowns than its points suggest |
| Kiln Shell | `bore_tap` + `burn_thread` | A burning body that dies passes its remaining burn to one neighbor |
| Clear Band | `still_anchor` + `shock_lance` | The lance grows by 4 m for each second spent still, up to 26 m. 3 s in total is enough, firing does not reset it, and the length is read when the lance fires. It resets after 2 s of movement, so it is never permanent |
| Orrery | `surge_rail` + `orbit_saws` | Dashing throws the blades forward, then they return |
| Last Call | `bleed_gauge` + `mend_draw` | Below 30% HP, the next fire is doubled; at most once per 8 s |

The first ten reuse the theme and name of today's ten unions. Two of them were redesigned after review because their old wording could not work at the real rates. The last two are new. Extra hits from an advanced behavior share the fire's budget, unless the table says otherwise.

---

## 6. Accrual, caps and scaling

### Formulas

For piece level *n*, `curve(n, c)` is `c[n−1]` up to 4. Above 4 it is `c[3] + (c[3] − c[2]) × log2(n − 3)`. This is the same shape the current items use, so growth continues but slows.

```
S(L) = curve(L, [1, 1.222, 1.444, 1.667])     sensor gain, cap and burst
E(L) = curve(L, [1, 1.35, 1.70, 2.10])        effector strength
F    = min(8, (hpMul(player zone, now) / 0.78) ^ 0.65)     offense follows monster HP, partly
G    = min(4, (dmgMul(player zone, now) / 0.72) ^ 0.65)    defense follows monster damage, partly
V    = 0.6 × E(L) × F                                      base damage per point, then playerHit once
```

- `hpMul` and `dmgMul` come from `scaleAt` for a normal enemy at the player's position, including zone, night, tier and heat. Dividing by the global 0.78 and 0.72 makes F and G equal 1 at minute 0 in the first zone at T1, where heat is 0.
- **F has its own cap of 8.** `scaleAt` clamps only zone × night × tier at 8. Heat is applied after that clamp and has no limit, so the review was right that the old F had no bound. At 30 minutes F is 4.3 in the first zone at T1 and 8 (the cap) in the deepest zone at T3.
- The exponent of 0.65 carries part of monster growth. Choices and levels carry the rest. An exponent of 1 would make the choice of items irrelevant.
- Player level bonuses apply once, inside `playerHit`.

### Class affinity

Affinity multiplies a sensor family's gain, cap and burst. It makes accrual differ by role without a separate rule per item.

| Class | 1.25 | 0.80 |
|---|---|---|
| rifleman | fire, sense | guard |
| blade | guard, motion | sense |
| summoner | tool, sense | motion |
| toxic | fire, tool | motion |
| seamwright | tool, motion | fire |
| surveyor | apex, tool | guard |

### Cap by sensor level, for a cap of 60 and neutral affinity

| L1 | L2 | L3 | L4 | L5 | L8 | L10 | L16 | L20 |
|---|---|---|---|---|---|---|---|---|
| 60 | 73 | 87 | 100 | 113 | 131 | 137 | 149 | 155 |

### Links between pairs

Items can feed each other, with a bound on the loop, by arithmetic and not by simulation.

- Item-sourced heals, shields and kills never charge a sensor directly. The only path from an item effect to a sensor is this link. An effector that grants a shield, heals, or kills may charge **one** other pair whose sensor reads that event (`ward_meter`, `mend_gauge`, `kill_tally`). The receiver is the first such pair in slot order, and never the pair that fired.
- It receives **20% of the points that were spent**. Level, F and affinity do not multiply this.
- The points come out of the receiver's own token bucket. Links therefore cannot raise any ceiling.
- Each fire has exactly one receiver, so a loop returns at most 20% each time around. The total is at most 1 / (1 − 0.2) = 1.25 times the original charge. This is arithmetic, not a measured loop. Without the rule above, `mend_gauge` + `mend_draw` would return 1.9 points per point spent (first-draft numbers, level 4, 30 minutes), and the pair would feed itself to its cap.
- Effector damage never charges `bore_tap`, `charge_tap`, `apex_tap` or `slip_coil`.

### The catch-up rule

If the player's total accessory levels, including the new pick, are below 0.85 × the number of picks a full-pace raid would have had by now, the pick grants one extra level. It applies only to a piece card, so an Assemble card never gets it. It stops at the line, so fewer picks never mean more levels. The catch is that extra picks are worth less than they look: 16 picks gave a median of 33 levels, 24 gave 34 and 41 gave 45 (random picks). An earlier setting of 1.05 made them worth even less. The reference line is the median of 10 invulnerable bot runs that reached 30 minutes: 2 picks by minute 1, 4 by 2, 13 by 5, 22 by 10, 29 by 15, 33 by 20 and 41 by 30. Invulnerable bots are the upper bound on pace, so "40% of the line" is a slow player on this scale. A catch-up level is separate from the pick's grade. A normal pick gives 1 level, or 2 for the top grade (`accessory-draft.js`).

### Does growth keep up?

*Model*: 2,000 simulated drafts per row, no combat, kit growth limited to +2% per level and gear at zero. Both curves start at minute 0 (heat 0) in the first zone at T1, with the bots' median heat afterwards. Offense is relative to the kit with no items. An advanced pair deals 1.25 times the damage per point, because the 20% cost cut does not shrink the fire's budget. Each cell is the median, then the median divided by monster HP growth.

| Profile | 2 min | 5 | 10 | 15 | 20 | 30 |
|---|---|---|---|---|---|---|
| Monster HP | 1.55 | 2.14 | 3.23 | 4.71 | 6.13 | 9.40 |
| Full pace, plans recipes | 1.75 (1.13) | 3.47 (1.62) | 5.67 (1.75) | 8.59 (1.82) | 11.08 (1.81) | 17.27 (1.84) |
| Full pace, random picks | 1.75 (1.13) | 3.34 (1.56) | 5.50 (1.70) | 8.15 (1.73) | 10.49 (1.71) | 16.28 (1.73) |
| 60% pace, plans recipes | 1.50 (**0.96**) | 2.70 (1.26) | 4.71 (1.46) | 6.84 (1.45) | 8.47 (1.38) | 13.39 (1.42) |
| 60% pace, random picks | 1.52 (**0.98**) | 2.65 (1.24) | 4.56 (1.41) | 6.63 (1.41) | 8.16 (1.33) | 12.56 (1.34) |
| 40% pace, plans recipes | 1.38 (**0.89**) | 2.40 (1.12) | 3.86 (1.19) | 5.92 (1.26) | 7.68 (1.25) | 11.74 (1.25) |
| 40% pace, random picks | 1.39 (**0.89**) | 2.48 (1.16) | 3.94 (1.22) | 6.10 (1.29) | 7.90 (1.29) | 12.04 (1.28) |

The table assumes the player keeps the best sensor on the best effector. Keeping pieces in the order they arrived, with no swaps, gives these medians divided by monster HP growth:

| Profile | 2 min | 5 | 10 | 15 | 20 | 30 |
|---|---|---|---|---|---|---|
| Full pace, plans recipes | 1.11 | 1.44 | 1.53 | 1.59 | 1.64 | 1.69 |
| Full pace, random picks | 1.12 | 1.45 | 1.49 | 1.47 | 1.43 | 1.41 |
| 60% pace, plans recipes | **0.96** | 1.15 | 1.26 | 1.25 | 1.19 | 1.24 |
| 60% pace, random picks | **0.98** | 1.18 | 1.27 | 1.22 | 1.14 | 1.11 |
| 40% pace, plans recipes | **0.89** | 1.03 | 1.04 | 1.06 | 1.06 | 1.05 |
| 40% pace, random picks | **0.89** | 1.09 | 1.12 | 1.14 | 1.12 | 1.09 |

Weakest tenth of simulated drafts, best pairing, divided by monster HP growth:

| Profile | 2 min | 5 | 30 |
|---|---|---|---|
| Full pace, plans recipes | 1.02 | 1.23 | 1.13 |
| Full pace, random picks | 1.03 | 1.26 | 1.20 |
| 60% pace, plans recipes | 0.92 | 1.00 | 0.90 |
| 60% pace, random picks | 0.92 | 0.98 | 0.91 |
| 40% pace, plans recipes | 0.86 | 0.89 | 0.80 |
| 40% pace, random picks | 0.86 | 0.90 | 0.86 |

Weakest tenth of simulated drafts, arrival-order pairing, divided by monster HP growth:

| Profile | 2 min | 5 | 30 |
|---|---|---|---|
| Full pace, plans recipes | 1.01 | 1.13 | 0.96 |
| Full pace, random picks | 1.02 | 1.16 | 0.96 |
| 60% pace, plans recipes | 0.92 | 0.94 | 0.74 |
| 60% pace, random picks | 0.92 | 0.95 | 0.75 |
| 40% pace, plans recipes | 0.86 | 0.85 | 0.65 |
| 40% pace, random picks | 0.86 | 0.87 | 0.71 |

Rejected settings, kept as losing controls (40% pace, random picks, best pairing):

| Variant | Ratio at 30 min | Offense at 2 min |
|---|---|---|
| Neither catch-up nor trickle and paired first card | 0.45 | 1.00× |
| No trickle, first card not paired | 0.73 | 1.00× |
| No catch-up | 0.83 | 1.39× |
| All of them (chosen) | 1.28 | 1.39× |

**Known limits of this result.**
- At 2 minutes the 40%-pace profiles are 11% behind, and the 60%-pace profiles 2–4% behind. From minute 5 every median is ahead under best pairing. With pieces left in arrival order, the weakest profile reads 1.03 at minute 5 and 1.05 at 30. The weakest tenth of slow runs stays behind, down to 0.65 at 30 minutes in arrival order. These are open findings, not passes.
- The weakest tenth is a spread of simulated luck at a fixed pace. It is not a group of real players.
- The model ignores deeper zones and tiers. F grows there, but ratios fall, because the model's answer only covers the first zone at T1.
- Planning recipes gains little over random picks, because the model scores the advanced pair's cost cut but not its new behavior or synergy. It says nothing about whether recipes are worth pursuing.
- First advanced pair, planned: median 8.75 min at full pace (95% of runs), 12.75 at 60% (90%) and 13.5 at 40% (81%). Doc 19 proposes a first *two-tag* synergy by minute 8, which is a different kind of synergy.
- The sensor rates are bot medians. `near_miss`, `still_anchor` and `ward_meter` are under-measured.

### Long raid: bounded, with the limits stated

*Model*, adversarial: six pairs, best affinity, and more events than any bucket can hold, for 30 minutes. Cast sensors use their real bursts.

| Level of every piece | Points spent per s | Sum of caps | Most fires from one event | Damage per s, zone 1 T1 | Deepest zone T3 |
|---|---|---|---|---|---|
| 1 | 450 | 450 | 112 | 9,159 | 17,076 |
| 4 | 750 | 750 | 187 | 32,056 | 59,768 |
| 10 | 1,031 | 1,031 | 257 | 67,611 | 126,060 |
| 20 | 1,159 | 1,159 | 289 | 88,085 | 164,233 |

Buckets start empty, at raid start and after a swap. Spending equals the sum of the caps and does not grow with the number of events. Links cannot change it: they draw from the receiver's own bucket. This is an argument from the bucket rule; the current probe does not simulate links.

**Damage is finite but large.** The damage columns assume every point hits the full 200% area budget, with the maximum damage pool (gear at its +150% cap, and level 10), armor break at 3 stacks (×1.18), advanced pairs everywhere (×1.25) and no misses. The "most fires from one event" column is the worst burst: an `apex_switch` lump (900 × level and affinity) into the cheapest effector. These numbers are a bound on finiteness, not a balance target. The modeled full-pace median at 30 minutes is about 17 times a kit of 100, or roughly 1,700 damage per second before gear. F is at most 8, and uncapped it would be 9.1 in the deepest zone at T3.

The merge rule below limits drawing. It does not limit damage.

### Frequent against rare

*Model*, both halves at the stated level, 30 engaged minutes, first zone at T1. Base damage before the damage pool.

| | `trigger_cam` + `needle_driver` | `apex_switch` + `shock_lance` |
|---|---|---|
| Event | M1 every 0.45 s, 18 points | R every 25 s, 750 points |
| Cost | 10 | 120 |
| L1: points/s, fires/min | 40.0, 240 | 30.0, 15 |
| L1: most fires from one event | 2 | 7 |
| L1: damage per fire at 0 / 15 / 30 min | 6.0 / 16.4 / 25.7 | 72 / 197 / 309 |
| L4: points/s, fires/min | 66.7, 400 | 50.0, 25 |
| L4: damage per fire at 0 / 15 / 30 min | 12.6 / 34.5 / 54.1 | 151 / 414 / 649 |

The frequent pair is steady and small. The rare pair pays about 75% of the points per second, but as one visible volley after a deliberate press.

### Merging, for frame cost and readability

- Within one simulation step, one pair resolves at most 6 separate effects. Any further fires add their damage to the sixth, and the HUD still shows the true count.
- At most 24 live effector objects at once. Beyond that, a fire resolves as an immediate hit with no projectile.

---

## 7. Combat HUD and item screen

This section specifies behavior. It builds on the field and bag rules in the [UI layout skills](skills/game-design/domains/ui-layout/rules/checks.md). It is a game instrument panel, not a web card grid: flat plates, segmented bars and mono readouts. No ornament, no rounded cards, no shadows.

### Combat strip

A single row of six cells directly above the action bar, replacing `#itemRow`.

| Part of a cell | Content | Size at 1080p (*trial*) |
|---|---|---|
| Left | Sensor glyph above effector glyph | 18 and 24 px |
| Center | **Charge progress**: a bar with a notch at the cost | 8 px high |
| Right, top | **Fires from the last charge**: `×3` | 18 px mono |
| Right, bottom | **Remaining charge**: `40%` of one cost | 18 px mono |
| Plate | Near-opaque, so contrast holds over bright scenes | 84 × 44 |

- Six cells with 6 px gaps take 534 × 44 px. That is 1.1% of a 1080p screen and about 2.5% at 1280 × 720 without scaling. Whether the settled HUD union stays at or under 20% is **not measured** here. Astra must measure it.
- The cells are grouped 3 + 3, with a wider gap in the middle. On touch and narrow screens they become two rows of three.
- The `×N` count stays bright for 1.2 s, then dims. The meter returns to its resting look. A locked advanced pair has a double border, so state never depends on color alone.
- Numbers change at most 10 times per second. Bars update within 100 ms.
- **Flash budget for the whole strip**: at most 2 highlights per second, at least 500 ms apart. If several pairs fire together, the most expensive one gets the highlight.
- Field table: charge strip **Must Show** in combat; names and levels **On Demand** (bag); full effect text **Hidden** in the field.

### Item screen and rebinding

1. The bag (Tab or D-pad Down) shows two columns of six: sensors left, effectors right. A straight line joins each pair, so binding is visible without reading.
2. Select a piece to lift it. The legal destinations light up with the 8 s cost stated before the player commits. The panel shows each destination's points per second over the last 30 s, its cost and its fires per minute. Values come from this raid, so the prediction is the player's own.
3. Select a destination in the same column to swap. Focus stays on the moved piece. Back, Escape or B cancels and restores focus.
4. A pair that completes a recipe shows its name and **what is missing**, for example `trigger L3 of 4`.
5. A locked row shows a lock and the sentence that it cannot be swapped. It stays readable and focusable.
6. Every target is at least 24 × 24 px, and 44 px on touch. Pad, keyboard, mouse and touch use the same path.

### Draft card

A card states three things in this order: when it charges, what it does, and what it would pair with now. A small row picker shows the empty rows for the piece; the default is the first empty one. Cards never block the first input longer than the existing reward timing.

---

## 8. Scan damage, shorter conditions, VFX and synergy

### Scan damage

Owning `scan_comb` makes the scan itself deal damage. When the scan completes, each scanned legal body, up to 8, takes `30 × S(L) × F`. It is item damage, so it charges no damage sensor, and it does not crit. The charge from `scan_comb` is granted in addition. Chapter and script scans that return before the scan completes give neither damage nor charge. Without the sensor, scanning is unchanged.

### Shorter conditions

| Condition | Old value | New value | Why |
|---|---|---|---|
| Barrier regrowth (`hardlight_weave` → `quiet_ear` + `ward_cell`) | 8 s without damage | 3 s | The brief asks for shorter conditions |
| `quiet_suture` → `quiet_ear` + `mend_draw` | 10 s without damage | 3 s | Same |
| Standing still | no such item | 0.5 s | Long stillness conflicts with the movement the game asks for |
| `rime_plate` → `frost_vent` | fixed timer, 6 to 4.5 s | fires on charge | Timers become sensors |

### Feedback by importance

| Class of fire | Cost | Anticipation | Impact | Fade | Opacity |
|---|---|---|---|---|---|
| Light | up to 30 | 0 ms | 50–80 ms | 150–250 ms | 20–35% |
| Medium | 31–79 | 60–120 ms | 80–100 ms | 200–300 ms | 35–50% |
| Heavy | 80 and over | 100–250 ms | 80–120 ms | 250–400 ms | 50–70% |
| Advanced pair | any | as its cost class | +1 distinct silhouette | as above | up to 70% |
| Enemy telegraph | – | always drawn above all of these | | | 90–100% |

- **Prominent does not mean opaque.** Each effector has its own silhouette and motion: line, arc, ring, orbit, cone, lob. Shape, not hue, identifies it.
- Every fire returns to rest. No effector leaves a permanent glow.
- No full-screen flash and no camera shake from effectors. A *Proc effects* slider, 0 to 100%, never affects enemy telegraphs.
- Audio: at most 3 voices per effector and 8 across all of them, an 80–120 ms repeat gap, and 6 dB under threat cues.
- Damage numbers merge per target and pair over 150 ms.

### Synergies worth steering toward

- `plate_cutter` on a frequent sensor, with `shock_lance` on a rare one: shred first, then spend the volley.
- `drag_hook` with `splash_jacket` or `pulse_ring`: gather, then burst.
- `ward_cell` feeding `ward_meter` + `thorn_shell`: defense that answers back, through the 20% link.
- `scan_comb` with `seeker_rack`: the scan picks the targets.

---

## 9. Migration: one cut, no parallel system

The weapon and armor accessory rows are **removed**, not hidden. One package must make the whole change. Saved raids are discarded or converted before play, never read through the old path. Meters, buckets and the elapsed timers are never saved. They restart empty.

### Pieces

| Old piece | New form |
|---|---|
| split_filament | `arc_splitter` |
| follow_charge | `splash_jacket` |
| aftershock_lattice | `frag_lobber` |
| return_draw | `mend_draw` |
| scoring_bit | `plate_cutter` |
| stall_pin, drag_hook, cadence_spring, coolant_spine, crit_lattice | Effectors of the same name |
| meridian_pulse | `pulse_ring` |
| thermite_thread | `burn_thread` |
| hardlight_weave | `quiet_ear` + `ward_cell` |
| quiet_suture | `quiet_ear` + `mend_draw` |
| thorn_mesh | `strike_plate` + `thorn_shell` |
| slip_ward | `near_miss` + `ward_cell` |
| stride_capacitor | `stride_counter` + `ward_cell` |
| rime_plate | `strike_plate` + `frost_vent` |
| second_skin | `bleed_gauge` + `ward_cell` |
| echo_step | `slip_coil` + `splash_jacket` |
| salvage_hem | `salvage_loop`. Its pickup range (25–70%) and credits (2–8%) are removed. |
| ghost_veil | `cloak_film` |
| **Retired passives** | reach_collar (5–15%), impact_reserve (3–10%), plate_reserve (5–14%), stride_oils (2–7%), ablative_film (2–7) |

The five retired passives have no trigger, so they fit neither half. Their old values are listed so the loss is explicit. **John should confirm this** (section 10). Number changes to kept names, for example `cadence_spring` from a permanent 5–15% to 10% for 4 s, follow from moving passives to triggered effects.

### Systems

| Area | Change |
|---|---|
| `src/sim/accessory-data.js` | Replace `ITEMS` and `UNIONS` with `SENSORS`, `EFFECTORS`, `ADVANCED`. Keep the curve above level 4. |
| `src/sim/accessory-draft.js` | Offers draw from both sides, the emptier side first; partner weight stays 2×; keep today's grades (1 level for the first two, 2 for the top grade) and the 50% owned rule; add the first-card pair, catch-up and Assemble card. |
| `src/sim/accessory-combat.js` | Remove the ticket. Add the event bus, buckets, meters, the fire loop and the link rule. Keep `movable`, `bodies` and the `isTarget` filter. |
| `raid.js` and skill files | Carry `origin` on projectiles, areas, summons, statuses and timers. `accessoryRows`, `links`, `ready` become `pairs[6]`. |
| `skill-build.js` | Remove the passive reads of cadence_spring, coolant_spine and reach_collar. Read the timed buff instead. |
| Stations | Reprinter works on one piece at a time, and refuses a locked row. The Compactor's fuse option links a pair without a draft pick today. Keep it as a *free Assemble* for a pair that already meets level 4 on both halves, or remove it. This design keeps it; see question 6. The Press step keeps its donor rule. |
| Discard | Discarding one half leaves the other with a stock partner. A locked pair is discarded whole. |
| `events.js`, `practice.js`, `mainline-track.js`, `ground-loot.js` | Grant pieces from either side. The practice chest offers prepared pairs. |
| UI, meter and art | `accessories.js`, `hud.js`, `bag.js`, `hub.js` debrief, `meter-art.js`, `raid-bonus-art.js`. |
| `render/scene.js` | `inKiln` becomes a burn check or is removed. |
| `tools/accessory-budget.mjs`, `tools/accessory-pace.mjs` | Both read the old pieces and unions. `accessory-budget` prints ratios and asserts nothing, so no ceiling changes there; port it to pairs. (An earlier draft of this design cited a 2.0× and 1.8× ceiling. I could not find where it came from, so it is withdrawn.) |
| `raid.js` `recalc` (about lines 343–367) | Remove reads of `impact_reserve`, `plate_reserve`, `hardlight_weave`, `crit_lattice`, `ablative_film`, `stride_oils`, `salvage_hem` and `ghost_veil`. `raid.js` line 2630 also reads `salvage_hem` for pickup pull. |
| `cars.js` | Calls `leaveFootCombat`. Vehicle entry must also clear meters and buckets, and leave the gate closed. |

Removal is complete when a search for `accessoryRows`, `UNIONS` and the retired ids finds only migration code and history.

---

## 10. Open questions and recommendations for Astra

### For John

1. **Retired passives.** Is it right to drop the five listed in section 9? My recommendation is yes, since they do nothing a player can see. The alternative is to add them to gear.
2. **Rebinding in combat.** The design allows it any time for an 8 s cost. A stricter rule would allow it only out of combat, which was the earlier version and made it nearly unavailable.
3. **Melee strikes** charge no skill sensor. They could count as M1 instead.
4. **How far should power exceed monsters?** The full-pace median is 1.7–1.8× monster HP growth from minute 10, with best pairing. Lower κ from 0.6 to lower everything evenly, and raise it if slow players still lag.
5. **Deeper zones** are harder than the model shows. Is that the intended risk?
6. **Compactor.** Should it keep fusing a ready pair without a draft pick?
7. **Modes.** The table below is a proposal. I did not trace whether every chapter or prologue path can grant accessories.

| Mode | Drafts | F and catch-up | `scan_comb` | Saved |
|---|---|---|---|---|
| Raid | Level drafts and devices, as today | Both on | Charge and damage | No meters or timers |
| Chapter, prologue | Only if the script grants a piece | F on, without heat where the mode ignores it; catch-up off | Only if the scan completes; none if the script returns early | Pieces only, if the mode saves them |
| Practice range | Chest and prepared pairs | F as the range sets it; catch-up off | Charge and damage on range targets | Pairs and binding order with `items` and `links`; meters start at 0 |

8. **Catch-up flattens extra picks.** With the catch-up line at 0.85, 16 random picks give a median of 33 levels, 24 give 34 and 41 give 45. From 16 to 24 picks, offense at 30 minutes moves only from 12.0 to 12.6. The alternative is a smaller bonus, which lowers the weakest profiles (to 0.97–1.04 at 30 minutes with a line of 0.7, arrival order). This is a real tradeoff between rewarding extra picks and protecting slow players. Which matters more?

### For Astra (not started by this session)

**Build order.** Origin carrying → event bus and buckets → meters and fire loop → three effectors → the rest → draft → migration cut → UI → art.

**Icons.** 20 sensors, 22 effectors, 12 advanced pairs, 2 stock partners: 56. Today's atlas is 8 × 8, or 64 cells, and is already partly used, so plan for a second atlas. Sensors and effectors need different frames that are readable at 18 px in one color.

**Tests.**
1. Each row of the attribution table: the origin slot is right, including late trap, sentry, Venom and stake hits.
2. The token bucket: with more events than it can hold for 30 minutes, granted points are at most cap × time + burst.
3. The fire loop: 30 points at cost 10 fires three times and leaves 0; 35 leaves 5.
4. Links settle, use the receiver's tokens, and never feed a damage sensor.
5. No effect touches anyone who fails `isTarget`, scan damage included.
6. A locked pair refuses rebinding by every input path. A swap resets both meters.
7. The same seed and inputs give the same fires and fallback directions.
8. Every class has at least one sensor that charges from each of its four slots.
9. A swap blocks both rows for 8 s of simulation time, and a pair cannot be refilled by pausing the game.
10. A meter never goes negative. A burst of 289 fires in one step draws at most 6 effects per pair and resolves all 289.
11. Shots and lasting effects cannot hit a body behind a wall, on another level, or that fails `isTarget`.
12. Item heals, shields and kills charge a sensor only through the 20% link, and never their own pair.
13. No old piece id can be drafted, found, crafted or loaded.

**Data layout.**

```js
SENSORS  = { bore_tap: { family: 'fire', event: 'skillDamage', slot: 'm1', gain: 18, cap: 60, burst: 60, scale: 'weight' } }
EFFECTORS = { needle_driver: { cost: 10, kind: 'damage', target: 'hit', shape: 'needle', split: [1] } }
ADVANCED = { kiln_shell: { sensor: 'bore_tap', effector: 'burn_thread', costMul: .8 } }
p.pairs  = [{ s: { id, n }, e: { id, n }, meter: 0, tokens: 0, lastFires: 0, adv: null }]
```

`lastFires` and `meter / cost` are all the HUD needs, so the interface reads state and never computes it.

**Text.** English keys only. Untranslated keys go under the existing TODO block for Codex. This session added none and did not touch `zh-CN.js`.

---

## 11. Review of this design

This section holds the author's hard checks and persona projections. An independent agent reviewed the first draft and found six blocking faults. A second independent pass on the revision found one more blocking fault and several majors. Every finding and its disposition is in [REVIEW.md](skills/game-design/practice/x-item-runes-1/REVIEW.md), including the findings left open.

### Hard metrics

| Check | Result | Evidence level |
|---|---|---|
| Every damaging skill source has a positive weight | 28 of 28 mapped skill sources | E2, `econ.json` |
| Points spent equal the sum of caps | 4 of 4 levels (buckets start empty) | E2, `bounds-result.txt`; links argued, not simulated |
| Median offense is at least monster HP growth, from minute 5 | 30 of 30 cells with best pairing, 30 of 30 with arrival order (lowest 1.03) | E2, *paper model only* |
| The same at minute 2 | 2 of 6 with best pairing; the 40% and 60% profiles read 0.89–0.98 | E2, *paper model only*. **Open** |
| Weakest tenth of slow runs keeps up | **No**: see section 6 | E2. **Open** |
| First item changes offense by minute 2 | Median at least 1.38× at every pace | E2, *paper model only* |
| HUD union at or under 20% | Not measured | PENDING |
| Real combat, frame cost, VFX legibility | Not built | PENDING |

### Four hard checks

| Check | Author's answer |
|---|---|
| No empty growth nodes | **The independent review marks this FAIL** (question 8 and starved sensors). Author's answer: every pick works at once, through stock partners. Risk: a low-value level on a starved sensor, such as `near_miss` for a player who does not dodge. |
| Exploration has a tradeoff | Locking an advanced pair costs a draft pick and the freedom to swap. A swap blocks both rows for 8 s of simulation time and empties their meters, buckets and pools. |
| Juice returns to rest | Every row in the feedback table has a fade. The `×N` count dims after 1.2 s. |
| Feedback scales with importance | Three cost classes, plus advanced pairs, all below enemy telegraphs. |

### Personas (simulated, **hypothesis**, not human sessions)

| Persona | Works for them? | By how much (*model* or *bot*) | Where it could fail |
|---|---|---|---|
| **Mara**, new, slow, picks by name | Uncertain | 40% pace random: 0.89× monsters at 2 min, then 1.16–1.29× at the median with best pairing, 1.09–1.14× in arrival order | The weakest tenth stays behind. Two new nouns at once. |
| **Ilya**, plans builds | Probably | First advanced pair at a median of 8.75 min at full pace | May find the best recipes obvious after a week; the model cannot say recipes are worth it |
| **Sana**, Summoner, lets sentries work | Probably, unlike today | `charge_tap` 45 points/s (39–52, four seeds) | `apex_switch` was 2 for the bot, which seldom uses R |
| **Tomas**, Blade, always moving | Probably | `surge_rail` 75 (74–76), `strike_plate` 40 (31–47, mortal runs) | High guard income may reward being hit |
| **Wen**, low vision, distracted by flashes | Uncertain | 18 px numbers, 2 highlights per second | Six meters may be too many to read in a fight |

### Waivers

Human sessions, real hardware, VFX perception and audio masking are **WAIVED** for this design handoff only. The reason is that nothing exists yet to play. They are not passes, and the implementation package must not inherit them.

---

## 12. Sources

Community wikis, forums and guides unless marked official. Pages were read through an extracting fetch tool, so treat quoted numbers as reported, not verified. Ideas only: nothing was copied.

| Source | What it contributed |
|---|---|
| RoR2 wiki: [Proc Coefficient](https://riskofrain2.wiki.gg/wiki/Proc_Coefficient), [Damage](https://riskofrain2.wiki.gg/wiki/Damage), [Item Stacking](https://riskofrain2.wiki.gg/wiki/Item_Stacking), [Difficulty](https://riskofrain2.wiki.gg/wiki/Difficulty) | Per-hit weights, loop masks, slowing curves, time-scaled enemies |
| [Runic Lens](https://riskofrain2.wiki.gg/wiki/Runic_Lens), [ProcLimiter](https://thunderstore.io/package/DrinkableWater/ProcLimiter/), [ProcSolver](https://thunderstore.io/package/RiskOfBrainrot/ProcSolver/) | What an infinite loop looks like; chain limits |
| ["Plays itself" thread](https://steamcommunity.com/app/632360/discussions/0/599659549028387905/), [AV options mod](https://github.com/tlsJP/ror2-av-effect-options) | Risk of automation and visual clutter (opinion) |
| Diablo IV: [2.1.0 notes](https://news.blizzard.com/en-us/article/24171214/diablo-iv-patch-notes-2-1) and [2.0.x notes](https://news.blizzard.com/en-us/diablo4/24140808/diablo-iv-patch-notes) (official), [Maxroll overview](https://maxroll.gg/d4/resources/runewords-overview), [overflow thread](https://us.forums.blizzard.com/en/d4/t/runes-dont-accumulate-overflow/216769), ["zero control" thread](https://us.forums.blizzard.com/en/d4/t/rune-words-are-awful/188755) | Harder triggers pay more; lost overflow and lack of control are the complaints to avoid |
| Path of Exile: [2.4.0](https://www.pathofexile.com/forum/view-thread/1716228) and [PoE2 0.1.1](https://www.pathofexile.com/forum/view-thread/3695606) (official), [energy change report](https://comicbook.com/gaming/news/path-of-exile-poe-2-update-patch-notes-cast-on-freeze/) | Rate limits; effects must not feed their own trigger; weight by enemy strength |
| [Guild Wars 2 sigil preview](https://www.guildwars2.com/en/news/runes-sigils-and-balance-updates/) (official) | Remove hidden cooldown rules |
| [WoW RPPM analysis](https://gist.github.com/Dorovon/74c4fcf49ae799d92066b3266dcdcebc) | Normalizing rate across attack speeds; the reason to prefer a meter over chance |
| [WCAG 2.3.1](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html) (official), Xbox guidelines [101](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101), [102](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102), [117](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/117), [118](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/118) (official) | Flash limit, 18 px text, contrast, sliders |
| [Crowding](https://www.cns.nyu.edu/~msl/courses/2223/Readings/Pelli-NatNeurosci2008.pdf), [subitizing](https://en.wikipedia.org/wiki/Subitizing), [response times](https://www.nngroup.com/articles/response-times-3-important-limits/) | 3 + 3 grouping, glance-only meters, 100 ms updates |
| [GDC 2022 VFX talk](https://media.gdcvault.com/GDC+2022/Speaker+Slides/VFXasagamedesignlanguage_Nguyen_An-Tim.pdf), [LoL VFX guide summary](https://gdad.wiki/wiki/sources/source-lol-vfx-style-guide), [VFX timing guide](https://vfxdoc.readthedocs.io/en/latest/vfx/authoringvfx/) | Threats first, opacity ladder, timing shape |

The opacity, timing and voice numbers in section 8 are my own starting values. No source publishes them for this case.

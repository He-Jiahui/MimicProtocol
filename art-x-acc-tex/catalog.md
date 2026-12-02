# X-ACC-TEX-1 · Source inventory

Source audited: `2e0068373f29a48ac6af8a05b38de5370fe49c71`, December 2, 2026. 52 identities: 27 held accessories, 10 unions, five treatment doses, three descent supplies, three field packs, two class remnants, one XP pickup and one still-closed accessory case. IDs for supplies and pickups below are stable art keys; the original source identities are noted.

## Accessories · 14 weapon, 13 armor

`src/sim/data.js` re-exports the live `ITEMS` from `accessory-data.js`. `accessory-draft.js` filters those IDs for offers; `Raid.giveItem` updates the two six-slot rows. Four entries in a numerical sequence below refer to accessory levels 1–4 respectively. Levels continue beyond four; `value()` extends each curve. Damage amounts are base, before applicable damage pools. Checked against `accessory-combat.js`, `Raid.recalc`, `Raid.damagePlayer`, `Raid.playerHit`, `Raid.updatePickups`, and `skill-build.js:compileSkills`.

| ID | English name | In-game description | Mechanical effect on this tip |
| --- | --- | --- | --- |
| `split_filament` | Split Filament | M1 chains to distinct nearby hostiles in sight. Never returns to the first target. | 12/16/16/20 damage · 1/1/2/2 secondary targets · 7 m. At most once per 0.6 s; each wire needs sight, stays on level and cannot revisit a target. |
| `follow_charge` | Follow Charge | M2 bursts around its first contact. | 24/30/36/44 damage · 2.5 m. Burst on M2 contact, at most once per second. |
| `aftershock_lattice` | Aftershock Lattice | R leaves delayed aftershocks. Overlapping sites hit each body once. | 30/36/42/50 damage · 2/3/4/5 sites · 0.6 s delay. Sites within 10 m of contact; each is a 1.6 m burst and overlapping sites cannot hit the same victim twice. |
| `return_draw` | Return Draw | M1 restores a fraction of maximum health every two seconds. | 0.4/0.6/0.8/1% maximum health · 2 s recovery. Heals the operator on eligible M1 contact, including a killing contact. |
| `scoring_bit` | Scoring Bit | M1 scores its target for four seconds. Subsequent direct operator hits deal more damage. | 4/6/8/10% direct vulnerability · 4 s. Scores the contacted recipient; no amplification of subsequent accessory/tick damage. |
| `stall_pin` | Stall Pin | Combat arms one M1 pin. Stuns a hostile or slows a boss. | Arms in 8/7/6/5 combat seconds · 0.5/0.6/0.7/0.8 s disable. One pin banked; stun, or slow against bosses and Titans. |
| `drag_hook` | Drag Hook | M2 pulls movable neighbors toward the contact. | Pull 2/3/4/5 neighbors up to 2 m. Up to the listed number of other movable hostiles within 5 m, moved toward the first contact. |
| `meridian_pulse` | Meridian Pulse | Close-range damage ring on its own combat timer. | 16/20/24/28 damage · every 4/3.6/3.2/2.8 combat seconds · 5 m. Centers on the operator by default. Timer advances while primed by successful contact. |
| `thermite_thread` | Thermite Thread | M1 lays a burning patch. Three patches can cover separate sites; overlapping burns do not stack. | 12 damage/s · 2.5/3/3.5/4 s patch · three sites. 1.6 m ground patches, up to one new patch every 1.5 s; overlapping patches hit a given body once per quarter-second. |
| `cadence_spring` | Cadence Spring | Increases operator M1 attack rate. | +5/8/12/15% M1 rate. Divides operator M1 interval, including a finisher interval, by the combined attack rate. |
| `coolant_spine` | Coolant Spine | Increases M2, dodge and ultimate cooldown rates. | +4/7/10/12% cooldown rate. Raises cooldown rate, after the gear rate cap. Native minimum cooldowns still apply. |
| `reach_collar` | Reach Collar | Expands the listed dimensions of this kit after training. | +5/8/12/15% listed dimensions. Selected M2/R dimensions only; see the class-specific offer text below. |
| `crit_lattice` | Crit Lattice | Adds critical chance to the existing roll. | +2/4/5/7 critical chance points. Added to base/gear chance, limited to 100%. |
| `impact_reserve` | Impact Reserve | Adds damage to the Run damage pool. | +3/5/8/10% damage. Adds to the Run damage term, without changing critical chance or attack rate. |
| `hardlight_weave` | Hardlight Weave | Regrowing barrier. Recovery begins after eight quiet seconds. | 5/8/10/12% maximum health as barrier. Absorbs after granted shields, before health. After the eight-second damage timer, recovers 50% of barrier capacity per second. |
| `thorn_mesh` | Thorn Mesh | A surviving direct hostile hit releases a short retaliation ring. | 16/20/26/32 damage · 3 m · 2 s recovery. Triggers only if a direct hostile hit is survived (including absorption). |
| `slip_ward` | Slip Ward | A clean dodge reduces damage for two seconds. | 12/16/20/25 reduction points · 2 s. Clean dodge grants the reduction briefly. Mitigation still caps at 75%. |
| `stride_capacitor` | Stride Capacitor | Walk or dodge to store protection against one direct hostile hit. | 24/21/18/15 m to charge · 20/25/30/35 reduction points. Accumulate actual distance walked or operator-dodged. Bank one charge and consume on a direct hit. |
| `plate_reserve` | Plate Reserve | Increases maximum health and preserves your health fraction when refitted. | +5/8/11/14% maximum health. Recalculates maximum health, carrying the current fraction across accessory refits. |
| `stride_oils` | Stride Oils | Increases walking speed. | +2/4/5/7% walk speed. Adds to walking speed, not attack or recovery rate. |
| `ablative_film` | Ablative Film | Adds permanent damage reduction. | 2/4/5/7 permanent reduction points. Adds to the ongoing damage-reduction pool, capped at 75% with other applicable effects. |
| `rime_plate` | Rime Plate | Slows nearby hostiles on its own combat timer. | Every 6/5.5/5/4.5 combat seconds · 1.2 s slow · 4.5 m. Timer advances while primed by contact. Slows; does not itself deal damage. |
| `second_skin` | Second Skin | Survive a direct hit to gain a four-second shield. | 4/5/7/8% maximum health · 4 s shield · 8 s recovery. The review branch pays the displayed rank percentage, including 10.32% at rank eight. Triggered by a surviving direct hit, up to once every eight seconds. Temporary shield, not continuous regeneration. |
| `quiet_suture` | Quiet Suture | After ten quiet seconds recover health up to 70%. | 0.4/0.6/0.8/1% maximum health/s after 10 quiet seconds. Restores only the missing portion below 70%, after ten seconds quiet. |
| `echo_step` | Echo Step | A clean dodge damages and shoves nearby hostiles. | 18/24/30/38 damage · 2.5 m · 1.5 m shove. Clean dodge, no more than once a second. Shove applies to movable targets. |
| `salvage_hem` | Salvage Hem | Increases pickup range and Credits earned. Cases and cargo stay on the ground. | +25/40/55/70% pickup range · +2/4/6/8% Credits. Extends existing magnet reach for eligible drops; boosts normal Credit earnings. Does not vacuum floor gear, kits or cases. |
| `ghost_veil` | Ghost Veil | Linked disguises take longer to react to scans. | +8/14/20/25% linked reaction time. Multiplies scan-linked disguise reaction timing; does not conceal the operator from every hostile. |

Reach Collar substitutes these literal class-specific offer descriptions: “M2 mark burst or discharge width; R acquisition cone.” “M2 subsequent leap reach; R ring radius.” “M2 post range; R opening blast. A paid post arms M2 for your next new grenade hit within five seconds.” “M2 cloud radius; R hop distance.” “M2 operator trap radius. Double arms R for your next new thrust hit within five seconds.” “M2 manually armed blast radius; R stake pulse radius.”

## Unions · 10

A union spends a draft pick (or uses the Compactor), links two owned halves at level four or higher and changes their behavior. It occupies no additional bag slot. Checked `accessory-draft.js:fuse` and `accessory-combat.js` for each source.

| ID | English name | In-game description | Mechanical effect on this tip |
| --- | --- | --- | --- |
| `cage_current` | Cage Current | Retaliation redirects the next wires from you for three seconds, reaching one extra neighbor. A linked wire reaches at most three secondary targets. | Split Filament + Thorn Mesh. A retaliation can arm redirection every 10 s; wired attacks within the three-second window start at the operator and reach an extra target, capped at three secondary targets. |
| `cold_bus` | Cold Bus | Both rings center on the last visible contact within 15 m. Each keeps its own timer. | Meridian Pulse + Rime Plate. Valid target must still be visible, alive and within 15 m. Otherwise the pulses fall back to the operator. |
| `shatter_veil` | Shatter Veil | A direct Hardlight break stores one wider M2 burst with a shove. | Follow Charge + Hardlight Weave. Direct break can arm every 15 s. Next Follow Charge expands from 2.5 m to 4 m and pushes other movable bodies out by 2 m. |
| `tow_line` | Tow Line | Dodge with a stored stride to trade its protection for a pull along your path. | Drag Hook + Stride Capacitor. Stride charge buys a tow instead of protection. At the end of the dodge, pull up to four movable path neighbors up to 3 m. |
| `residual_grid` | Residual Grid | Aftershocks leave slowing fields for four seconds. | Aftershock Lattice + Rime Plate. Each aftershock site leaves a 1.6 m field lasting 4 s; renews a short slow on visible occupants. |
| `banked_pulse` | Banked Pulse | Store unused M1 healing. A surviving direct hit under 35% health can release it. | Return Draw + Plate Reserve. Bank unused Return Draw healing up to 8% of max HP. A surviving direct hit below 35% can release the bank, at most once per 45 s. |
| `open_interval` | Open Interval | Dodge shoves and scores nearby hostiles. Move that damage pulse to one of them with M1 within four seconds. | Scoring Bit + Echo Step. A clean dodge shoves without immediate pulse damage, marks nearby hostiles and arms one M1 opportunity for 4 s; hitting a stored target discharges the pulse there. |
| `second_cycle` | Second Cycle | Delay dodge protection until your next successful M2 within five seconds. | Coolant Spine + Slip Ward. Dodge stores a five-second opportunity. Successful M2 in time starts the two-second Slip Ward mitigation. |
| `kiln_shell` | Kiln Shell | Stand in your patch to widen its footprint and reduce damage from burning attackers. | Thermite Thread + Ablative Film. In the normal footprint (1.6 m) of an owned patch, widen patches to 2.6 m and add 10 reduction points against attackers inside a burning patch. |
| `clear_band` | Clear Band | An M2 or R contact near a completed scan retains its last scanned position for three additional seconds. | Reach Collar + Ghost Veil. M2/R contact close to a stored, unexpired scan (5 m scaled by Reach Collar) extends the stored last-known position by 3 s. It does not track the moving body. |

## Treatment and field utility

The medkit row uses the unmodified English HUD tooltip at default modifiers. These are five distinct doses, not a rarity tint applied to one interchangeable heal. All consume the first ready kit and restore health over the application, with no overheal. `src/sim/meds.js`, `prologue-items.js`, `Raid.useMedkit` and the operator update implement the doses. Quick Webbing shortens the four ordinary applications by 40%; the case dose is exempt. The prologue horde’s first drop is an ordinary `standard` dose named “Medkit”, not the case dose.

| ID | English name | In-game description | Mechanical effect on this tip |
| --- | --- | --- | --- |
| `med_standard` | Standard Medkit | Restores 35% of maximum health over 2 s. | Quality `standard`; heals at 17.5% of maximum health per second during application, subject to healing modifiers. |
| `med_field` | Field Medkit | Restores 45% of maximum health over 1.5 s. | Quality `field`; heals at 30.0% of maximum health per second during application, subject to healing modifiers. |
| `med_trauma` | Trauma Medkit | Restores 60% of maximum health over 1.2 s. | Quality `trauma`; heals at 50.0% of maximum health per second during application, subject to healing modifiers. |
| `med_stabilizer` | Stabilizer Medkit | Restores 80% of maximum health over 0.9 s. | Quality `stabilizer`; heals at 88.9% of maximum health per second during application, subject to healing modifiers. |
| `med_prologue` | Medkit | Restores 85% of maximum health over 2 s. | `quality: prologue`, `uid: prologue-medkit`. Case treatment also covers the whole-HP rounding difference from the starting 15% wound. |
| `spindle_reel` | Spindle Reel | Spindle Reel clipped on: press Interact while falling | `reelBox` increments `reels`. Deploy one manually during a fall to limit descent to 3.5 m/s and reduce landing damage by 85%. |
| `wickerbrace_ampoule` | Wickerbrace Ampoule | Wickerbrace active: 35% less landing damage for 30 s | `braceKit` sets `braceUntil = time + 30` on application. Reduces only landing damage, by 35%; duration resets on a fresh dose. |
| `descent_line` | Clip-on descent line | Your next drop of up to 12 m costs nothing. | Evacuation cabinets or Clerk stock `line` give `descentLines`. Automatically consumes one on a drop above the step threshold and up to 12 m inclusive, avoiding landing damage. |

Field utility sources: `containers.js:kindContents`, `clerk.js:buy`, `height.js:FALL_KIT`, `Raid.fall` and the airborne `deployReel` interaction.

## Capacity and combat pickups

Packs are equipment, but live ground swaps immediately change current-raid capacity. The issue pack is the baseline member of the same swappable family. `data.js:PACKS`, `pack.js`, `Raid.swapPack`, `Raid.dropXp`, `Raid.addXp`, `Raid.updateFragments`, `field-skills.js:collectWreck` and the class definitions in `skill-data.js` establish the following effects.

| ID | English name | In-game description | Mechanical effect on this tip |
| --- | --- | --- | --- |
| `pack_issue` | Issue Field Pack | Field pack · 8x8 cells · 1 kg empty | Type `issue`. Provides 64 cells while active; requires threat tier 1 or higher. Empty mass counts toward load, with no change to the free-carry threshold. |
| `pack_patrol` | Patrol Pack | Field pack · 12x12 cells · 1.4 kg empty | Type `patrol`. Provides 144 cells while active; requires threat tier 2 or higher. Empty mass counts toward load, with no change to the free-carry threshold. |
| `pack_ranger` | Long-Range Pack | Field pack · 16x16 cells · 1.8 kg empty | Type `ranger`. Provides 256 cells while active; requires threat tier 3 or higher. Empty mass counts toward load, with no change to the free-carry threshold. |
| `blade_fragment` | plate fragment | Crossing a plate fragment, on foot or lunging, gives a barrier of 15% health for 4 s. | A Blade remnant (source: `raid.fragments`) from opening a guard; confers a timed shield at the player’s floor, not health. With Catch Edge it also prepares the next combo’s third cut. |
| `seam_wreckage` | Wreckage | Each piece of wreckage carried or collected adds 1.5 s and a trap. Its traps leave no wreckage. | Expired operator Fuse Tacks drop `kind: wreck`. Bank up to six, or spend immediately on a live Pattern Double: one trap plus 1.5 s × summon-duration factor. Scrap Step can convert a charge to one; no wreckage from double-owned traps. |
| `xp` | XP shard | No standalone item card: source calls the drops “XP shards”. | `kind: xp`. Credits its stored XP amount (nearby drops can merge); reaching a level threshold heals 12% max HP and offers a draft in raid, up to level 60. No guaranteed immediate heal or accessory on collecting a single shard. The pickup dispatches `shard`, but there is no live skill or gear registration listening for it at this tip. |
| `accessory_case` | Accessory Case | {grade} Accessory Case | Physical `kind: case` pickup; starts one choice with base offer width three and captured quality/grade floor. Wanted or unmasked elites and wave nests supply an Enhanced minimum; a Titan supplies a Prototype minimum and advances director pressure by 75 s once on collection. The closed case cannot identify its eventual selection. |

## Adjacent definitions checked

- `loot.js:rollGear` seals every field gear drop, including Hollow Heart. Worn slot statistics, affixes, Aspects and Latents are properties of identified persistent equipment fitted in the hub, not separate collectible buffs in the field. A sealed drone box also cannot insure the present raid.
- The portable Accessory Case is included above. Fixed supply caches, shrines, wave/event rewards, stations and level rewards offer transactions or drafts and are not additional carried or collected bonus items. Negative Cursed Cache choices, a cash stipend, Credits, Boss Cores, Lab Samples and sellable cargo do not themselves grant a positive operator buff.
- `items.js:ITEM_KINDS`, `prologue-items.js`, `contracts.js`, `jobs.js`, `doors.js` and `clerk.js`: door keys, probes, relay cells, radios, float boxes, communicator, signal point and black boxes operate objectives, navigation, sales or later settlement. They do not modify the operator’s statistics, active abilities or protection. A Medical Crate and Ration Pack are sellable cargo; neither heals.
- Other class resources (death marks, Momentum, Reserve, Radio and cells), summon buffs, skill training, hostile statuses, curses, XP level bonuses and sector modifiers are state or effects, not additional collectible items. Practice uses the live accessory/union catalog. The previous 21 run IDs, including Anticoagulant Rounds, are retired; a retained meter label or atlas cell does not make one a live draft item.

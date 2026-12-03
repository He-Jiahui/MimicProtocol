# English fallback inventory

The translation tests stop at their first missing key. This separate inventory enumerates untranslated catalog and binding UI strings for the localization owner. Keys already translated are omitted. No Chinese catalog changes were made.

## Pieces

- `trigger_cam`: `Trigger Cam`; `M1 press succeeds: 18.`
- `bore_tap`: `Bore Tap`; `M1 deals damage, derived included: 18 × weight.`
- `breech_relay`: `Breech Relay`; `M2 press succeeds: 30/s elapsed, 40–240.`
- `charge_tap`: `Charge Tap`; `M2 deals damage, derived included: 24 × weight.`
- `apex_switch`: `Apex Switch`; `R press succeeds: 30/s elapsed, 300–900.`
- `apex_tap`: `Apex Tap`; `R deals damage, derived included: 30 × weight.`
- `slip_coil`: `Slip Coil`; `S press succeeds, or S deals damage: 30/s elapsed, 60–240; damage 20 × weight.`
- `scan_comb`: `Scan Comb`; `Scan completes: 350 + 30 per legal target, 8 at most.`
- `strike_plate`: `Strike Plate`; `A hit lands on the player: 40 + 8 per 1% max HP, 20% at most.`
- `bleed_gauge`: `Bleed Gauge`; `Lose health to damage or drain (voluntary costs excluded): 14 per 1% max HP.`
- `mend_gauge`: `Mend Gauge`; `HP is actually recovered: 14 per 1% max HP.`
- `ward_meter`: `Ward Meter`; `Shield is gained: 14 per 1% max HP.`
- `dose_latch`: `Dose Latch`; `Medkit used: 900.`
- `near_miss`: `Near Miss`; `Clean dodge: 260.`
- `stride_counter`: `Stride Counter`; `Distance walked: 6.5 per m.`
- `surge_rail`: `Surge Rail`; `Dash or sprint displacement: 40 + 10 per m.`
- `still_anchor`: `Still Anchor`; `Still for at least 0.5 s: 45 per s.`
- `quiet_ear`: `Quiet Ear`; `Unhurt for at least 3 s: 30 per s.`
- `kill_tally`: `Kill Tally`; `Skill kill: 18 points, quadrupled for elites. An effector kill can link 20% of its spent points.`
- `salvage_loop`: `Salvage Loop`; `XP shard picked up: 24.`
- `needle_driver`: `Needle Driver`; `One fast needle`
- `arc_splitter`: `Arc Splitter`; `Lightning: primary 70%, then up to 3 others within 7 m at 40% each (190% in all)`
- `splash_jacket`: `Splash Jacket`; `Burst of 2.5 m: 50% to each body, up to 4`
- `burn_thread`: `Burn Thread`; `130% over about 4 s, held as a pool on the target`
- `pellet_fan`: `Pellet Fan`; `7 pellets in a 40° cone, 20% each`
- `frag_lobber`: `Frag Lobber`; `Thrown grenade, 0.45 s flight, 2.5 m: 40% each, up to 5`
- `pulse_ring`: `Pulse Ring`; `Ring from the player, 5 m: 33% each, up to 6`
- `orbit_saws`: `Orbit Saws`; `3 blades circle the player, paying a 160% pool over 5 s; each body is cut at most once per 0.5 s`
- `seeker_rack`: `Seeker Rack`; `3 homing missiles, 40% each, different targets when possible`
- `shock_lance`: `Shock Lance`; `Piercing line of 14 m: 100% to the first body, 50% to each of the next two`
- `plate_cutter`: `Plate Cutter`; `Armor break: +6% damage taken, 3 stacks, 8 s; further fires only refresh`
- `weak_signal`: `Weak Signal`; `Target deals 12% less damage for 4 s`
- `frost_vent`: `Frost Vent`; `4.5 m, 35% slow for 2 s`
- `stall_pin`: `0.6 s stun; the same body cannot be stunned again for 4 s; bosses take a 20% slow instead`
- `drag_hook`: `Pulls up to 3 bodies by up to 4 m; only movable bodies`
- `mend_draw`: `Mend Draw`; `Restores 1% of maximum health, scaled by piece level and enemy strength`
- `ward_cell`: `Ward Cell`; `Gain a 5 s shield worth 1.8% of maximum health, scaled by level and enemy strength. Stacks up to 40% of maximum health.`
- `thorn_shell`: `Thorn Shell`; `A pool that lasts 6 s after the last fire. Each attacker takes 35% of what remains, 4 hits at most per fire. It does not pay out over time like the others`
- `cloak_film`: `Cloak Film`; `25% damage reduction for 1.5 s; a refire refreshes it`
- `cadence_spring`: `+10% attack speed for 4 s; a refire refreshes it`
- `crit_lattice`: `+8 crit chance for 4 s; a refire refreshes it`
- `coolant_spine`: `−0.4 s on the longest running skill cooldown, at most 1 s removed per real second`
- `stock_needle`: `Stock Needle`; `A sensor without an effector fires a half-strength needle.`
- `stock_trickle`: `Stock Trickle`; `An effector without a sensor receives 10 points per engaged second.`

## Advanced recipes

- `cage_current`: `The arc starts at the attacker and returns to the player, with 4 m of knockback to movable bodies at the end`
- `cold_bus`: `Every scanned body vents its own frost`
- `shatter_veil`: `The raid tags the latest effector shield. If the shield breaks while that tag is live, it bursts for 5 m`
- `tow_line`: `The hook drags bodies along the player's walking direction`
- `residual_grid`: `Each grenade leaves a 2 s field at the M2 hit point`
- `banked_pulse`: `The ring widens with the amount healed, from 5 to 8 m`
- `open_interval`: `Passing through bodies during S applies the break to each`
- `second_cycle`: `Pressing R also refunds 25% of every other skill's remaining cooldown, once per press. Points above that spend as ordinary fires, which the 1 s per second limit mostly wastes, so this pair is worth more to a class with short cooldowns than its points suggest`
- `kiln_shell`: `A burning body that dies passes its remaining burn to one neighbor`
- `clear_band`: `The lance grows by 4 m for each second spent still, up to 26 m. 3 s in total is enough, firing does not reset it, and the length is read when the lance fires. It resets after 2 s of movement, so it is never permanent`
- `orrery`: `Orrery`; `Dashing throws the blades forward, then they return`
- `last_call`: `Last Call`; `Below 30% HP, the next fire is doubled; at most once per 8 s`

## Binding UI and settlement

- `Empty sensor slot`
- `Empty effector slot`
- `Pool saturated: excess charge is lost.`
- `Sensors`
- `Effectors`
- `Binding {n}`
- `Empty binding`
- `Locked: this pair cannot be swapped.`
- `Advanced recipes · both pieces need level 4`
- `{rate} points/s · cost {cost} · {fires} fires/min (last 30 s)`
- `Swap two pieces in the same column. Both rows empty and stop for 8 seconds of raid time.`
- `Swap two pieces in the same column. Practice empties both rows with no waiting time.`
- `Choose a marked destination, or select the lifted piece again to cancel.`
- `Choose the binding for {name}`
- `Pairs with {name}`
- `[F] refresh group · [Tab] bindings · [Esc] setup and leave`
- `Proc effects`
- `Level / pieces / advanced pairs`
- `{sensor} + {effector}`
- `Assemble · spends this pick`
- `Reserve next Assemble card`
- `Reserve {name} for the next draw. Picking Assemble spends that card.`
- `Discard locked pair: {name}. Both pieces will be lost.`
- `Compactor: reserve Assemble or Press`
- `Reserve a ready Assemble card for the next draw, or Press a donor into another piece on its side. One use.`
- `Assemble`

Inventory entries: 123.

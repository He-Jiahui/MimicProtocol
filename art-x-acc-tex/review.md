# X-ACC-TEX-1 · Independent art and identity review

Historical receipt for `5d6aecf`. See the [subsequent independent review](review-t457u.md) for the superseding decisions and revised atlas.

The reviewer did not generate or pack the pictures, write the prompts, or implement the wiring. Criteria: can the pictured object and its most salient effect be reconciled with the English description **and** the live mechanic? A picture need not encode numerical caps, durations, prerequisites or class-specific dimensions; the labels and readouts carry those. A strong symbol for a different effect is a mismatch. This is code and image inspection, not evidence from a player or physical device.

Compared the accessory and union tables with `src/sim/accessory-combat.js` (contact, dispatch, clean dodge, mitigation, survived, walked and timer updates), `accessory-data.js:READOUT`, the individual player-stat consumers, the treatment specifications in `meds.js`, and the supply, pack, remnant and case producers identified in [the inventory](catalog.md). The same inventory supplies the complete display names, descriptions, and numerical effects. The observations below describe the **pixels**, not the generation instructions.

| Art/item ID | Final verdict | Observed picture and comparison with the mechanic |
| --- | --- | --- |
| `split_filament` | PASS | Three separate contacts form a single zigzag chain with no loop back. |
| `follow_charge` | PASS | A charge hits a dot at the center of an orange radial blast; the explosion is at contact. |
| `aftershock_lattice` | PASS | Three connected sites carry separate rings, suggesting multiple aftershocks instead of a beam between enemies. |
| `return_draw` | PASS | Contact spark points backward along a green curve into a heart: attacking returns health. |
| `scoring_bit` | PASS | A pointed bit cuts through a target marking. The scored target, rather than the operator, receives the vulnerability. |
| `stall_pin` | PASS | The pin meets a cog carrying a pause sign; temporary disable reads without a damage motif. |
| `drag_hook` | PASS | Two hooked lines meet a central dot; arrows on the neighboring dots point inward. |
| `meridian_pulse` | PASS | Concentric warm rings cross a central pulse trace; depicts a periodic local pulse. |
| `thermite_thread` | PASS | Thread runs from a spool into a low bed of flames, distinguishing a burning patch from a launched fireball. |
| `cadence_spring` | PASS | Spring between metal stops with paired forward motion arrows, consistent with repeating the basic attack faster. |
| `coolant_spine` | PASS | Finned hardware, snowflake and a circular arrow describe cooling and recycling abilities. |
| `reach_collar` | PASS | A metal collar with arrows pointing away from both sides clearly widens. |
| `crit_lattice` | PASS | A bright impact star sits inside a geometric targeting lattice, a precise critical hit. |
| `impact_reserve` | PASS | A piston slams a surface at a gold burst, emphasizing impact damage without a crit reticle or a speed mark. |
| `hardlight_weave` | PASS | Shield made of cyan hexagons, with separate tiles at the gap in the upper edge. Reads as a renewable barrier; no health cross. |
| `thorn_mesh` | PASS | Thorn-studded woven center is surrounded by outward spikes, fitting area retaliation. |
| `slip_ward` | PASS | Moving boot overlaps a cyan shield. This reads as defense during a dodge, not forward damage. |
| `stride_capacitor` | PASS | Boot wired to a partly filled defensive battery. Movement stores protection. |
| `plate_reserve` | PASS | A heart fills the chest of a layered armor plate, signaling vitality capacity. No projected shield or treatment instrument. |
| `stride_oils` | PASS | Large oil drop and ordinary boot with trailing speed marks: faster walking. |
| `ablative_film` | PASS | A hit peels the top layer off a stack of protective film, consistent with mitigating incoming damage. |
| `rime_plate` | PASS | Snowflake on a plate surrounded by blue circular ripples: local slowing field, not a projectile. |
| `second_skin` | PASS | A hit spark outside a curved skin with a cyan shield inside depicts hit-triggered protection. |
| `quiet_suture` | PASS | Heart stitched closed with needle and green thread, flanked by low quiet marks. Fits gradual recovery. |
| `echo_step` | PASS | Boot, ghost footprint and outward ripples visualize a dodge with a local shove. |
| `salvage_hem` | PASS | Two gold disks with arrows curving toward fabric: currency attraction and pickup reach. No cargo or combat target is depicted. |
| `ghost_veil` | PASS | Veiled face beside scan arcs and a clock. Captures delayed scan reaction rather than attack or immunity. |
| `cage_current` | PASS | Thorn cage takes a hit at its edge; wires extend from its central node to separate contacts. Fits redirection after retaliation. |
| `cold_bus` | PASS | Cold outer and gold inner rings share a target reticle apart from the small emitter. Fits both effects centering on last contact. |
| `shatter_veil` | PASS | Blue barrier visibly cracks inside a wider gold ring pushing out in multiple directions. |
| `tow_line` | PASS | A moving boot tows marked contacts toward the boot along its path. The arrows face the pull, not outward. |
| `residual_grid` | PASS | Icy ground disk, grid markings and concentric bands: a slowing field left on the floor. |
| `banked_pulse` | PASS | A separate medical reservoir releases along an arrow into a partly depleted heart, not a resurrection glyph. |
| `open_interval` | PASS | Moving footprint stands in a ring and an arrow leads to a marked aimpoint: relocate the pulse after a dodge. |
| `second_cycle` | PASS | Boot, timer curve, subsequent hit spark and shield read as delayed protection following another action. |
| `kiln_shell` | PASS | Armored body stands inside a wide flame bed. The shell and the burning footprint match a defensive effect linked to standing in one's patch. |
| `clear_band` | PASS | Fixed position pin on a scan sweep with a clock; reads as retention of a position, not continuous tracking. |
| `blade_fragment` | PASS | Broken plate in front of a broken-line shield depicts collecting a fragment for temporary defense. |
| `seam_wreckage` | PASS | A damaged wire spool leads to a trap below a ghost operator. Connects salvage to the double placing a trap, not an ordinary repair. |
| `med_standard` | PASS | Simple pouch with a broad strap and medical cross: basic treatment. |
| `med_field` | PASS | Strapped green field dressing with visible roll and cross, distinct from the basic pouch. |
| `med_trauma` | PASS | Blue-green cross, rugged case and strapped dressing distinguish the rapid trauma treatment. |
| `med_stabilizer` | PASS | Twin medical cartridges, purple case trim and healing cross: highest ordinary treatment grade. |
| `med_prologue` | PASS | Orange hinged rescue case open on a cross-marked dressing. Distinct from every ordinary dose even though the printed name is just “Medkit”. |
| `spindle_reel` | PASS (revision 2) | Off-white cable reel feeding a vertical rope through an orange lever and pinching brake; no cold or health symbol. Fits a manually braked descent. |
| `wickerbrace_ampoule` | PASS | An ampoule is tucked into a woven ankle brace above landing ripples. The combination ties the dose to impact protection rather than healing. |
| `descent_line` | PASS | Climbing clip, rope, checked shield and down chevrons indicate protected descent, distinct from a reel. |
| `pack_issue` | PASS | Plain single-compartment pack with two shoulder straps: baseline capacity. |
| `pack_patrol` | PASS | Squat pack with added side pouches: greater capacity than the issue pack. |
| `pack_ranger` | PASS | Large rucksack with a roll lashed above its side pouches: largest capacity. |
| `xp` | PASS | Cyan shard beside rising chevrons represents progress. No healing or guaranteed item is promised. |
| `accessory_case` | PASS | Closed latched case with three blank front tabs: a choice is inside, no specific bonus revealed. |

**Recorded mismatch:** `spindle_reel`, [first provider sheet](originals/descent.png), top right: **FAIL**. Large literal snowflake over down-chevrons describes a cold/slow status. Its actual effect is pulling a mechanical brake while falling. Correct reel silhouette does not excuse that competing effect. Requested one fresh replacement without ice. No waivers.

**Recheck and evidence:** The first [packed sheet](evidence/plates-initial.png) records the rejected snowflake at row 6, column 5 (one-based). Its fresh [standalone replacement](originals/spindle-reel-r2.png) occupies that same cell in the [final labeled sheet](evidence/plates.png). The labeled sheet is decoded from the shipped WebP, showing each 96 px cell beside its 24 px reduction. On visual inspection all 52 match the rows above; no clipped neighbor, rotation error, or cell drift. The silhouette and color family survive reduction; small union arrows and secondary motifs need the adjacent name and description. The browser [carried panel](evidence/02-raid-bag.webp) also shows the distinct treatment pictures at bag size and [narrow offer](evidence/05-narrow-offer.webp) shows larger cards and miniature owned items in context.

**Wiring check:** Independently constructed the ID set from `ITEMS`, `UNIONS`, `MEDS`, `PACKS` and the individually traced pickups. All 52 resolve to `artCell(id).sheet === 'bonus'`, eight columns, 52 different positions agreeing with `crops.json`; `icon(id)` renders that sheet. Draft, station/practice, held slots, union recipes and toast code pass the corresponding item/union ID. Treatment and pack routes use the grade/type, including a Standard dose displayed as “Medkit” in the horde and the distinct prologue case dose. `Raid.useMedkit` records the spec name/label rather than the cargo label, so the meter can correctly tell those two apart. The full-color ground label uses the matching source crop. `Scene` sends the same `(x,y)` cell as sprite instance data into the WebGPU pickup shader for XP, packs, medkits, closed cases and the two class remnants; the shader samples the HUD WebP, flipping local vertical coordinates for the upright billboard. Ordinary ground gear and hostile falling debris retain their distinct non-bonus identities. Empty supply slots and generic missing-equipment warnings do not stand in for a known item.

**Final totals:** 52 final PASS, 0 final FAIL, 0 WAIVED. One recorded initial FAIL and one corrected, independently rechecked cell. Final WebP SHA-256 `a47afef09e3dc6366ed2c29a6ac0249a80bbe7f5df865320fd30473bc3c15d1f`; labeled final pixels SHA-256 `7a50308f34129af1f7d4ffe9343536f23f488e13a2ed5eb57ff7d4c636559822`. The review does not claim real-player recognition rates, a human playthrough, or physical-device acceptance.

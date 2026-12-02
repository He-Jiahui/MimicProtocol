# Bonus texture review · X-REV-ACC-TEX-1

The original [inventory](catalog.md) binds each ID to its public English name, description and mechanical consumer. An examiner who neither generated nor packed the replacements compared the decoded shipping cells with those consumers, then repeated the comparison after both revisions. The [final contact sheet](evidence/plates.png) pairs each 96 px cell with its 24 px reduction; the [starting sheet](evidence/review/before.png) and [rejected intermediate](evidence/review/hem-r2.png) preserve the failures. This is an inspection verdict about what the art depicts. It does not establish that a player could infer an ability from its 18 px HUD icon alone.

| ID | Verdict | Depicted effect checked against the live item |
|---|---|---|
|split_filament|PASS|An open zigzag of three contacts; wire continues to other targets without returning.|
|follow_charge|PASS|A charge bursts at one contact point, consistent with a local M2 blast.|
|aftershock_lattice|PASS|Rings at three separate sites; multiple delayed areas, not a chain shot.|
|return_draw|PASS|The contact spark feeds a heart; an eligible hit returns health.|
|scoring_bit|PASS|Bit cuts into a marked target; the target is made vulnerable.|
|stall_pin|PASS|Pin and pause bars stop a cog; the effect is a disable.|
|drag_hook|PASS|Hook arrows pull neighboring contacts toward the middle.|
|meridian_pulse|PASS|An oscillator with concentric rings represents recurring close damage.|
|thermite_thread|PASS|A spool feeds low flames along the ground, matching the burning patch.|
|cadence_spring|PASS|Spring and speed strokes indicate a quicker attack cycle.|
|coolant_spine|PASS|Fins and recharge arrow accompany cold hardware; ability cooldown rate changes.|
|reach_collar|PASS|Opposed arrows widen the collar; the readout specifies which kit dimensions grow.|
|crit_lattice|PASS|An impact star in a precision lattice; consistent with critical chance.|
|impact_reserve|PASS|A piston strikes a plate; ordinary damage increases, without critical-hit marks.|
|hardlight_weave|PASS|Missing shield tiles and a return arrow depict a barrier that regrows.|
|thorn_mesh|PASS|Outward spikes on a woven surface show close retaliation.|
|slip_ward|PASS|A moving boot behind a guard represents mitigation after a clean dodge.|
|stride_capacitor|PASS|A boot charges a battery; distance stores one-hit protection.|
|plate_reserve|PASS|Heart inside plate armor depicts health capacity rather than a healing dose.|
|stride_oils|PASS|Oil drop and a boot in motion indicate walking speed.|
|ablative_film|PASS|A strike peels the top film; consistent with incoming damage reduction.|
|rime_plate|PASS|Frost plate with encircling bands; a local slow rather than a fired projectile.|
|second_skin|PASS|Impact outside the skin and a shield inside depict the surviving-hit trigger. Rank payout checked separately.|
|quiet_suture|PASS|A stitched heart, needle and calm trace support quiet healing.|
|echo_step|PASS|A ghost foot and ring place the shove around a clean dodge.|
|salvage_hem|PASS, R3|Flared folded hem; cyan XP shard is pulled in. Three stationary gold coins show increased credit income separately. No healing cross.|
|ghost_veil|PASS|Disguised face, scan sweep and clock support slower scan-linked reaction. The face is not identified as the operator or shown immune.|
|cage_current|PASS|A struck thorn cage redirects wire to multiple contacts.|
|cold_bus|PASS|Cold and warm rings meet on a remote reticle. Each pulse retains its own timer.|
|shatter_veil|PASS|Broken barrier and a wide ring of outward arrows depict the stored burst and shove.|
|tow_line|PASS|Moving boot and arrows towing other contacts match the path pull.|
|residual_grid|PASS|The frost-marked ground grid depicts lingering slowing fields.|
|banked_pulse|PASS|A separate reservoir releases into a partly empty heart; no revival depicted.|
|open_interval|PASS|Footprint and a ring point toward a scored target; damage can relocate there.|
|second_cycle|PASS, R2|Boot and clock lead through a button press to a guard. Activation does not require contact with a hostile.|
|kiln_shell|PASS|Armored body stands in its flame bed; no incoming fireball or immunity mark. Copy specifies protection against burning attackers.|
|clear_band|PASS|Clock and stationary pin inside a scan sweep; the position is retained.|
|blade_fragment|PASS|Broken plating in front of a shield; a physical remnant grants timed protection.|
|seam_wreckage|PASS|Broken spool leads to a trap below a double, matching the wreckage consumer.|
|med_standard|PASS|Plain cross-marked pouch identifies basic treatment.|
|med_field|PASS|Rolled field dressing and cross distinguish this treatment from the basic pouch.|
|med_trauma|PASS|Clamped hard case with dressing depicts trauma treatment.|
|med_stabilizer|PASS|Twin medical cartridges distinguish the stronger, faster ordinary dose.|
|med_prologue|PASS|Opened orange rescue case with dressing distinguishes the special 85% dose.|
|spindle_reel|PASS, inherited R2|Vertical cable passes through a lever brake; the rejected cold symbol is absent.|
|wickerbrace_ampoule|PASS|Ampoule within woven ankle support above a landing ripple; reduced landing damage.|
|descent_line|PASS|Carabiner, rope, down chevrons and guard read as safe descent.|
|pack_issue|PASS|Plain pack with one front flap matches baseline capacity.|
|pack_patrol|PASS|A wider pack adds side pockets, consistent with more room.|
|pack_ranger|PASS|Larger rucksack and bedroll distinguish the largest field pack.|
|xp|PASS|A cyan shard and rising chevrons show progress, without promising immediate healing.|
|accessory_case|PASS|Case is closed. No eventual pick or contents appear prematurely.|

**Failed candidates.** The starting `salvage_hem` pulled coins rather than XP. Its R2 replacement separated the income but put a prominent equal-arm cross on a rectangular cloth wrap, reading as a dressing when compared with `med_field`. Neither version ships. Starting `second_cycle` showed a contact star between the dodge and protection; a successful cast against empty space suffices. Both original FAILs and the rejected intermediate are retained as such.

**Freeze:** atlas SHA-256 `38192e69c700e4af1aff3be4a5c7c6fa0abc87d5d707a95342f5c83f712ecb77`. Compared with `5d6aecf`, exactly cells 25 and 34 changed (zero-based row-major). All other 50 active and 12 unused cells have identical decoded RGBA pixels. All 52 identities map to unique positions. [Mechanics probe and boundary data](evidence/review/causal-probe.json) · [source/prompt ledger](ledger.md). 52 final art PASS, 0 unresolved art FAIL and 0 art waivers. No player or device was observed.

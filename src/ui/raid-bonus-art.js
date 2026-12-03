// Explicit row-major order in raid-bonuses.webp. New catalog entries must get their own cell.
export const BONUS_PATH = 'assets/ui/raid-bonuses.webp';
export const BONUS_GRID = 8;
// Cells 0–36 belonged to the previous bag. Keep the surviving supplies in place.
export const BONUS_IDS = [...Array(37).fill(''), ...[
  'blade_fragment seam_wreckage med_standard med_field med_trauma med_stabilizer',
  'med_prologue spindle_reel wickerbrace_ampoule descent_line',
  'pack_issue pack_patrol pack_ranger xp accessory_case',
].join(' ').split(' ')];
// Second 8 × 8 sheet, independent of the positions of supplies on the first one.
export const RUNE_PATH = 'assets/ui/raid-bindings.webp';
export const RUNE_IDS = [
  'trigger_cam bore_tap breech_relay charge_tap apex_switch apex_tap slip_coil scan_comb',
  'strike_plate bleed_gauge mend_gauge ward_meter dose_latch near_miss stride_counter surge_rail',
  'still_anchor quiet_ear kill_tally salvage_loop needle_driver arc_splitter splash_jacket burn_thread',
  'pellet_fan frag_lobber pulse_ring orbit_saws seeker_rack shock_lance plate_cutter weak_signal',
  'frost_vent stall_pin drag_hook mend_draw ward_cell thorn_shell cloak_film cadence_spring',
  'crit_lattice coolant_spine cage_current cold_bus shatter_veil tow_line residual_grid banked_pulse',
  'open_interval second_cycle kiln_shell clear_band orrery last_call stock_trickle stock_needle',
].join(' ').split(' ');
const known = new Set([...BONUS_IDS.filter(Boolean),...RUNE_IDS]);
export const raidBonusArt = (id) => known.has(id) ? id : null;

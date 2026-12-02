// Explicit row-major order in raid-bonuses.webp. New catalog entries must get their own cell.
export const BONUS_PATH = 'assets/ui/raid-bonuses.webp';
export const BONUS_GRID = 8;
export const BONUS_IDS = [
  'split_filament follow_charge aftershock_lattice return_draw scoring_bit stall_pin drag_hook meridian_pulse thermite_thread',
  'cadence_spring coolant_spine reach_collar crit_lattice impact_reserve hardlight_weave thorn_mesh slip_ward stride_capacitor',
  'plate_reserve stride_oils ablative_film rime_plate second_skin quiet_suture echo_step salvage_hem ghost_veil',
  'cage_current cold_bus shatter_veil tow_line',
  'residual_grid banked_pulse open_interval second_cycle',
  'kiln_shell clear_band blade_fragment seam_wreckage',
  'med_standard med_field med_trauma med_stabilizer',
  'med_prologue spindle_reel wickerbrace_ampoule descent_line',
  'pack_issue pack_patrol pack_ranger xp',
  'accessory_case',
].join(' ').split(' ');
const known = new Set(BONUS_IDS);
export const raidBonusArt = (id) => known.has(id) ? id : null;

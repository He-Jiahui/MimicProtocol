// Percentage curves are in percentage points. Dimensions and intervals use meters and seconds.
const piece = (name, category, desc, curve, extra = null) => ({ name, category, desc, curve, extra });
const w = (name, desc, curve, extra) => piece(name, 'weapon', desc, curve, extra);
const a = (name, desc, curve, extra) => piece(name, 'armor', desc, curve, extra);
export const ITEMS = {
  split_filament: w(
    'Split Filament',
    'M1 chains to distinct nearby hostiles in sight. Never returns to the first target.',
    [12, 16, 16, 20],
  ),
  follow_charge: w('Follow Charge', 'M2 bursts around its first contact.', [24, 30, 36, 44]),
  aftershock_lattice: w(
    'Aftershock Lattice',
    'R leaves delayed aftershocks. Overlapping sites hit each body once.',
    [30, 36, 42, 50],
    [2, 3, 4, 5],
  ),
  return_draw: w('Return Draw', 'M1 restores a fraction of maximum health every two seconds.', [0.4, 0.6, 0.8, 1]),
  scoring_bit: w('Scoring Bit', 'M1 scores its target for four seconds. Subsequent direct operator hits deal more damage.', [4, 6, 8, 10]),
  stall_pin: w('Stall Pin', 'Combat arms one M1 pin. Stuns a hostile or slows a boss.', [8, 7, 6, 5], [0.5, 0.6, 0.7, 0.8]),
  drag_hook: w('Drag Hook', 'M2 pulls movable neighbors toward the contact.', [2, 3, 4, 5]),
  meridian_pulse: w('Meridian Pulse', 'Close-range damage ring on its own combat timer.', [16, 20, 24, 28], [4, 3.6, 3.2, 2.8]),
  thermite_thread: w(
    'Thermite Thread',
    'M1 lays a burning patch. Three patches can cover separate sites; overlapping burns do not stack.',
    [2.5, 3, 3.5, 4],
  ),
  cadence_spring: w('Cadence Spring', 'Increases operator M1 attack rate.', [5, 8, 12, 15]),
  coolant_spine: w('Coolant Spine', 'Increases M2, dodge and ultimate cooldown rates.', [4, 7, 10, 12]),
  reach_collar: w('Reach Collar', 'Expands the listed dimensions of this kit after training.', [5, 8, 12, 15]),
  crit_lattice: w('Crit Lattice', 'Adds critical chance to the existing roll.', [2, 4, 5, 7]),
  impact_reserve: w('Impact Reserve', 'Adds damage to the Run damage pool.', [3, 5, 8, 10]),
  hardlight_weave: a('Hardlight Weave', 'Regrowing barrier. Recovery begins after eight quiet seconds.', [5, 8, 10, 12]),
  thorn_mesh: a('Thorn Mesh', 'A surviving direct hostile hit releases a short retaliation ring.', [16, 20, 26, 32]),
  slip_ward: a('Slip Ward', 'A clean dodge reduces damage for two seconds.', [12, 16, 20, 25]),
  stride_capacitor: a(
    'Stride Capacitor',
    'Walk or dodge to store protection against one direct hostile hit.',
    [24, 21, 18, 15],
    [20, 25, 30, 35],
  ),
  plate_reserve: a('Plate Reserve', 'Increases maximum health and preserves your health fraction when refitted.', [5, 8, 11, 14]),
  stride_oils: a('Stride Oils', 'Increases walking speed.', [2, 4, 5, 7]),
  ablative_film: a('Ablative Film', 'Adds permanent damage reduction.', [2, 4, 5, 7]),
  rime_plate: a('Rime Plate', 'Slows nearby hostiles on its own combat timer.', [6, 5.5, 5, 4.5]),
  second_skin: a('Second Skin', 'Survive a direct hit to gain a four-second shield.', [4, 5, 7, 8]),
  quiet_suture: a('Quiet Suture', 'After ten quiet seconds recover health up to 70%.', [0.4, 0.6, 0.8, 1]),
  echo_step: a('Echo Step', 'A clean dodge damages and shoves nearby hostiles.', [18, 24, 30, 38]),
  salvage_hem: a(
    'Salvage Hem',
    'Increases pickup range and Credits earned. Cases and cargo stay on the ground.',
    [25, 40, 55, 70],
    [2, 4, 6, 8],
  ),
  ghost_veil: a('Ghost Veil', 'Linked disguises take longer to react to scans.', [8, 14, 20, 25]),
};
export const ITEM_IDS = Object.keys(ITEMS);
export function value(items, id, extra = false) {
  const n = items[id] || 0,
    c = ITEMS[id][extra ? 'extra' : 'curve'];
  if (!n) return 0;
  if (n <= 4) return c[n - 1];
  const delta = c[3] - c[2],
    steps = Math.log2(n - 3);
  return delta >= 0 ? c[3] + delta * steps : c[3] / (1 + (steps * -delta) / c[3]);
}
const link = (name, weapon, armor, desc) => ({ name, weapon, armor, desc, optIn: [] });
export const UNIONS = {
  cage_current: link(
    'Cage Current',
    'split_filament',
    'thorn_mesh',
    'Retaliation redirects the next wires from you for three seconds, reaching one extra neighbor. A linked wire reaches at most three secondary targets.',
  ),
  cold_bus: link(
    'Cold Bus',
    'meridian_pulse',
    'rime_plate',
    'Both rings center on the last visible contact within 15 m. Each keeps its own timer.',
  ),
  shatter_veil: link(
    'Shatter Veil',
    'follow_charge',
    'hardlight_weave',
    'A direct Hardlight break stores one wider M2 burst with a shove.',
  ),
  tow_line: link(
    'Tow Line',
    'drag_hook',
    'stride_capacitor',
    'Dodge with a stored stride to trade its protection for a pull along your path.',
  ),
  residual_grid: link('Residual Grid', 'aftershock_lattice', 'rime_plate', 'Aftershocks leave slowing fields for four seconds.'),
  banked_pulse: link(
    'Banked Pulse',
    'return_draw',
    'plate_reserve',
    'Store unused M1 healing. A surviving direct hit under 35% health can release it.',
  ),
  open_interval: link(
    'Open Interval',
    'scoring_bit',
    'echo_step',
    'Dodge shoves and scores nearby hostiles. Move that damage pulse to one of them with M1 within four seconds.',
  ),
  second_cycle: link(
    'Second Cycle',
    'coolant_spine',
    'slip_ward',
    'Delay dodge protection until your next successful M2 within five seconds.',
  ),
  kiln_shell: link(
    'Kiln Shell',
    'thermite_thread',
    'ablative_film',
    'Stand in your patch to widen its footprint and reduce damage from burning attackers.',
  ),
  clear_band: link(
    'Clear Band',
    'reach_collar',
    'ghost_veil',
    'An M2 or R contact near a completed scan retains its last scanned position for three additional seconds.',
  ),
};
export const REACH = {
  rifleman: 'M2 mark burst or discharge width; R acquisition cone.',
  blade: 'M2 subsequent leap reach; R ring radius.',
  summoner: 'M2 post range; R opening blast. A paid post arms M2 for your next new grenade hit within five seconds.',
  toxic: 'M2 cloud radius; R hop distance.',
  seamwright: 'M2 operator trap radius. Double arms R for your next new thrust hit within five seconds.',
  surveyor: 'M2 manually armed blast radius; R stake pulse radius.',
};

// Localizable quantitative readouts use the same curves as delivery and the same count rounding.
export const READOUT = {
  split_filament: '{n} damage · {count} secondary targets · 7 m',
  follow_charge: '{n} damage · 2.5 m',
  aftershock_lattice: '{n} damage · {extra} sites · 0.6 s delay',
  return_draw: '{n}% maximum health · 2 s recovery',
  scoring_bit: '{n}% direct vulnerability · 4 s',
  stall_pin: 'Arms in {n} combat seconds · {extra} s disable',
  drag_hook: 'Pull {count} neighbors up to 2 m',
  meridian_pulse: '{n} damage · every {extra} combat seconds · 5 m',
  thermite_thread: '12 damage/s · {n} s patch · three sites',
  cadence_spring: '+{n}% M1 rate',
  coolant_spine: '+{n}% cooldown rate',
  reach_collar: '+{n}% listed dimensions',
  crit_lattice: '+{n} critical chance points',
  impact_reserve: '+{n}% damage',
  hardlight_weave: '{n}% maximum health as barrier',
  thorn_mesh: '{n} damage · 3 m · 2 s recovery',
  slip_ward: '{n} reduction points · 2 s',
  stride_capacitor: '{n} m to charge · {extra} reduction points',
  plate_reserve: '+{n}% maximum health',
  stride_oils: '+{n}% walk speed',
  ablative_film: '{n} permanent reduction points',
  rime_plate: 'Every {n} combat seconds · 1.2 s slow · 4.5 m',
  second_skin: '{n}% maximum health · 4 s shield · 10% shield limit',
  quiet_suture: '{n}% maximum health/s after 10 quiet seconds',
  echo_step: '{n} damage · 2.5 m · 1.5 m shove',
  salvage_hem: '+{n}% pickup range · +{extra}% Credits',
  ghost_veil: '+{n}% linked reaction time',
};
export const wireTargets = (level) => Math.ceil(level / 2);
export function readout(id, level) {
  const items = { [id]: level },
    n = value(items, id),
    extra = ITEMS[id].extra ? value(items, id, true) : 0;
  const fmt = (v) => Number(v.toFixed(2));
  return {
    source: READOUT[id],
    values: {
      n: fmt(n),
      count: id === 'split_filament' ? wireTargets(level) : Math.floor(n),
      extra: id === 'aftershock_lattice' ? Math.floor(extra) : fmt(extra),
    },
  };
}

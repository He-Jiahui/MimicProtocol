// Atlas slots are explicit so reordering a kit or inventory table cannot change its art.
export const HUD_ATLASES = { kit: 'assets/ui/kits.webp', signal: 'assets/ui/signals.webp', item: 'assets/ui/items.webp', gear: 'assets/ui/gear.svg', stores: 'assets/ui/stores.svg' };
export const RELAY_AVATAR = 'assets/ui/relay-avatar.webp';
// Preserved artwork; inventory continues to use the stores and gear sheets.
export const FIELD_CARGO = 'assets/ui/field-cargo.webp';
const sheets = {
  stores: [4, 'cash sample_vial boss_core power_cell medical_crate chip_stack optics sensor ration data_case ledger intel_shard radio sealed_gear drone_case salvage'],
  kit: [4, 'burstRifle piercingLine tacticalRoll barrage threeStrike latchcut lunge shearwake markerGrenade deploySentry tacticalHop switchyardFlight toxicSpit witherCloud acidSlide plagueBurst'],
  signal: [4, 'scan menu credits carry level penalty elite sample core complete host gear unknown loot warning link'],
  // Hand-drawn vector sheet: the six worn slots, pack, drones, aptitudes and hub tools.
  gear: [4, 'slot_weapon slot_head slot_body slot_hands slot_waist slot_shoes pack drone_courier drone_hauler handling conditioning systems key descent_line repair sealed'],
  // Cells 18 to 23 held the retired Charge items; three are reused: the lead cable for Arc Lead,
  // the amber ampoule for Anticoagulant Rounds and the glowing canister for Thermite Tips.
  item: [5, 'hair_trigger spike_gloves plating coolant salvage_eye static_coil venom_sac overwatch hardlight hive_core mimic_heart ghost_signal piercer magnet frag_rounds orbit_blades arc_emitter nova_core capacitor overflow arc_lead anticoagulant thermite echo medkit'],
};
const cells = Object.fromEntries(Object.entries(sheets).flatMap(([sheet, [size, keys]]) => keys.split(' ').map((key, i) =>
  [key, { sheet, size, x: i % size, y: Math.floor(i / size) }])));

// The field instruments use engraved line symbols, tinted by the same kit palette.
const fieldGlyphs = {
  seamThrust: 'M3 8h3 M3 12h5 M3 16h3 M9 12h8 M17 9l4 3-4 3z',
  fuseTack: 'M3 19h18 M6 19a6 4 0 0 1 12 0 M12 15V9 M10 5l2 4 2-4 M9 3h6',
  slipStep: 'M3 7l5 5-5 5 M10 7l5 5-5 5 M19 6v12',
  patternDouble: 'M6 3h3v3H6z M4 21l1-7-2-3 3-3h3l3 3-2 3 1 7 M15 3h3v3h-3z M14 8h3l3 3-2 3 1 7 M15 21l1-4',
  // Offset Reader: a curving dart onto a ringed mark, a mark breaking outward, a plain step, a
  // stake with tether lines.
  tracerIndex: 'M3 20c4-1 7-5 9-11 M10 8l2 1 1-2 M17 7a3 3 0 1 0 0.01 0 M17 4v1.5 M17 8.5V10 M14 7h1.5 M18.5 7H20',
  offsetBreak: 'M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M12 3v4 M12 17v4 M3 12h4 M17 12h4 M5.5 5.5l2.8 2.8 M15.7 15.7l2.8 2.8 M18.5 5.5l-2.8 2.8 M8.3 15.7l-2.8 2.8',
  chainStep: 'M4 18h5 M7 14h4 M13 12h7m-3-3l3 3-3 3 M4 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  datumStake: 'M12 3v15 M9 18l3 3 3-3 M12 8L3 12 M12 8l9 4 M12 8l-6 9 M12 8l6 9',
};

export function icon(key) {
  if (Object.hasOwn(fieldGlyphs, key)) return `<svg aria-hidden="true" class="art" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="${fieldGlyphs[key]}"/></svg>`;
  const cell = cells[key];
  if (!cell) return '';
  const { sheet, size, x, y } = cell;
  return `<i aria-hidden="true" class="art art-${sheet}" style="--pos:${100 * x / (size - 1)}% ${100 * y / (size - 1)}%"></i>`;
}

// The same signal silhouettes are used for world-space warnings on the HUD canvas.
export function drawSignal(ctx, image, key, x, y, size) {
  if (!image.naturalWidth) return;
  const cell = cells[key], side = image.naturalWidth / cell.size;
  ctx.drawImage(image, cell.x * side, cell.y * side, side, side, x, y, size, size);
}

import { BONUS_IDS, BONUS_GRID, BONUS_PATH, RUNE_PATH, RUNE_IDS, raidBonusArt } from './raid-bonus-art.js';

// Atlas slots are explicit so reordering a kit or inventory table cannot change its art.
// Two kinds of sheet: picture sheets (items, gear, stores) are full-colour and keep their own
// colours, with quality shown by the plate around them; mask sheets are white silhouettes on
// transparency, tinted with currentColor in the DOM and with drawArt on canvas.
export const HUD_ATLASES = {
  bonus: BONUS_PATH, rune: RUNE_PATH,
  bestiary: 'assets/ui/bestiary.webp', kit: 'assets/ui/kits.webp', signal: 'assets/ui/signals.webp', item: 'assets/ui/items.webp', gear: 'assets/ui/gear.webp', stores: 'assets/ui/stores.webp',
  status: 'assets/ui/status.webp', effect: 'assets/ui/effects.webp', mark: 'assets/ui/marks.webp', field: 'assets/ui/field-skills.webp', meter: 'assets/ui/meter-sources.webp',
};
export const MASK_SHEETS = ['kit', 'signal', 'status', 'effect', 'mark', 'field', 'meter', 'rune'];
export const RELAY_AVATAR = 'assets/ui/relay-avatar.webp';
// Preserved artwork; inventory continues to use the stores and gear sheets.
export const FIELD_CARGO = 'assets/ui/field-cargo.webp';
// Slot order in the baked creature sheet. Keep portrait keys separate from map pins.
export const portraitKinds = 'dummy walker mite spitter skitter brute mote lobber titan hollow shrike coilwick slabback buffer rimepump bellows spindle matron regent'.split(' ');
const sheets = {
  bestiary: [5, portraitKinds.map(id => `portrait-${id}`).join(' ')],
  stores: [4, 'cash sample_vial boss_core power_cell medical_crate chip_stack optics sensor ration data_case ledger intel_shard radio sealed_gear drone_case salvage'],
  kit: [4, 'burstRifle piercingLine tacticalRoll barrage threeStrike latchcut lunge shearwake markerGrenade deploySentry tacticalHop switchyardFlight toxicSpit witherCloud acidSlide plagueBurst'],
  signal: [4, 'scan menu credits carry level penalty elite sample core complete host gear unknown loot warning link'],
  // The six worn slots, pack, drones, aptitudes and hub tools, drawn as the objects themselves.
  gear: [4, 'slot_weapon slot_head slot_body slot_hands slot_waist slot_shoes pack drone_courier drone_hauler handling conditioning systems key archived_descent_line repair sealed'],
  // Statuses on the operator, one picture each (hud.statusChips).
  status: [4, 'web numb traffic heelprint sapped venom_drain slowed susceptible curse elevation reel parachute wickerbrace wreckage descent hourglass'],
  // Statuses on hostiles, the people a scan reads, and base-map places.
  effect: [4, 'suppressed exposed marked offset_mark venom plague fray bleed stunned tethered human mimic task scene tower map_key'],
  // Map and world pins: a boss gate is a demon, a broker an offered coin, and so on.
  mark: [4, 'boss broker nest shrine terminal passage cache spindle comm event job extract door pin underground lift'],
  meter: [4, 'clawCut groundImpact returnFire spitSplash secondWind hollowPulse ramImpact blastFragments swoop beamEmitter sporePod pressureWave arcJump fireTrail iceShard medicalDrone'],
  bonus: [BONUS_GRID, BONUS_IDS.join(' ')],
  rune: [8, RUNE_IDS.join(' ')],
  // Seamwright and Offset Reader instruments.
  field: [3, 'seamThrust fuseTack slipStep patternDouble tracerIndex offsetBreak chainStep datumStake survey'],
};
const cells = Object.fromEntries(Object.entries(sheets).flatMap(([sheet, [size, keys]]) => keys.split(' ').map((key, i) =>
  [key, { sheet, size, x: i % size, y: Math.floor(i / size) }]).filter(([key])=>key)));
// Category-only icon for an empty pocket or mixed loadout; named doses use their own picture.
cells.medkit = { sheet: 'item', size: 5, x: 4, y: 4 };
export const artCell = (key) => cells[key] || null;

export function icon(key, color = '') {
  const cell = cells[key];
  if (!cell) return '';
  const { sheet, size, x, y } = cell;
  return `<i aria-hidden="true" class="art art-${sheet}" style="--pos:${100 * x / (size - 1)}% ${100 * y / (size - 1)}%${color ? `;color:${color}` : ''}"></i>`;
}

// What a carried or shelved piece looks like. A sealed piece shows the object it is (a helmet
// is a helmet), not a question mark or a crate; its name, slot label, affixes and value stay
// sealed until the Lab processes it (doc 63).
const salvageArt = {
  'Power Cell': 'power_cell', 'Medical Crate': 'medical_crate', 'Black-Market Chips': 'chip_stack', 'Optics Bundle': 'optics',
  'Sensor Array': 'sensor', 'Sensor Probe': 'sensor', 'Ration Pack': 'ration', 'Sealed Data Case': 'data_case',
  'Corporate Ledger': 'ledger', 'Intel Shard': 'intel_shard', 'Dispatch Radio': 'radio',
};
export function itemArt(it, slot = it?.slot) {
  if (!it) return 'salvage';
  if (it.kind === 'gear') return slot && cells['slot_' + slot] ? 'slot_' + slot : 'sealed';
  if (it.kind === 'pack') return raidBonusArt(`pack_${it.pack}`) || 'pack';
  if (it.kind === 'drone') return cells['drone_' + it.drone] ? 'drone_' + it.drone : 'drone_case';
  if (it.kind === 'med') return raidBonusArt(`med_${it.quality}`) || 'medkit';
  if (it.kind === 'resource') return it.resource === 'core' ? 'boss_core' : 'sample_vial';
  return salvageArt[it.name] || 'salvage';
}

// The HUD draws tinted mask sheets and the original full-colour pickup pictures.
export const artImages = {};
export function loadArtImages(resolve) {
  for (const sheet of [...MASK_SHEETS, 'bonus']) {
    if (artImages[sheet]) continue;
    const img = new Image(); img.src = resolve(HUD_ATLASES[sheet]); artImages[sheet] = img;
  }
  return artImages;
}
const tinted = new Map();
function tint(key, color) {
  const id = key + '|' + color;
  let c = tinted.get(id);
  if (c) return c;
  const cell = cells[key], img = artImages[cell.sheet], side = img.naturalWidth / cell.size;
  c = document.createElement('canvas'); c.width = c.height = Math.round(side);
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(img, cell.x * side, cell.y * side, side, side, 0, 0, c.width, c.height);
  if (tinted.size > 600) tinted.clear();
  tinted.set(id, c);
  return c;
}
// Draw a cell centred on (cx, cy). Only silhouettes take a tint. A halo separates it from busy
// streets. Returns false while the sheet is still loading (or outside a browser).
export function drawArt(ctx, key, cx, cy, size, color, halo = '#081219') {
  const cell = cells[key], img = cell && artImages[cell.sheet];
  if (!img || !img.complete || !img.naturalWidth) return false;
  ctx.save();
  if (halo) { ctx.shadowColor = halo; ctx.shadowBlur = Math.max(2, size * 0.14); }
  if (cell.sheet === 'bonus') {
    const side = img.naturalWidth / cell.size;
    ctx.drawImage(img, cell.x * side, cell.y * side, side, side, cx - size / 2, cy - size / 2, size, size);
  } else ctx.drawImage(tint(key, color), cx - size / 2, cy - size / 2, size, size);
  ctx.restore();
  return true;
}

// The same signal silhouettes are used for world-space warnings on the HUD canvas.
export function drawSignal(ctx, image, key, x, y, size) {
  if (!image.naturalWidth) return;
  const cell = cells[key], side = image.naturalWidth / cell.size;
  ctx.drawImage(image, cell.x * side, cell.y * side, side, side, x, y, size, size);
}

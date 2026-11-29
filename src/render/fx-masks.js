// Each layer has sixteen cells in row-major order. Muzzle pairs are hero/cool frames.
export const MASK_NAMES = ['muzzle', 'hit', 'fire', 'smoke', 'collect', 'splash'];
export const MASK_LAYER = Object.freeze(Object.fromEntries(MASK_NAMES.map((name, layer) => [name, layer])));

// Static art shares one layer after the six animated Pixelfx layers. Cell order is
// fixed on disk; a cell is a single subject, not an animation frame.
export const RAID_CARD_PATH = 'assets/fx/raid-cards.webp';
export const RAID_CARD_LAYER = MASK_NAMES.length;
export const ART = Object.freeze({ gate: 0, vortex: 1, seal: 2, shell: 3, cinder: 4, fumes: 5,
  dust: 6, scorch: 7, blast: 8, arc: 9, filament: 10, grit: 11, fleck: 12, ice: 13, breach: 14 });

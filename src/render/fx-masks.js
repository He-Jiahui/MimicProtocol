// Each layer has sixteen cells in row-major order. Muzzle pairs are hero/cool frames.
export const MASK_NAMES = ['muzzle', 'hit', 'fire', 'smoke', 'collect', 'splash'];
export const MASK_LAYER = Object.freeze(Object.fromEntries(MASK_NAMES.map((name, layer) => [name, layer])));

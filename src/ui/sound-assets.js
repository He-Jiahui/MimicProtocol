// Kenney Interface Sounds 1.0 (CC0). The original files and credits ship with the game.
const dir = 'assets/audio/kenney-interface/';
export const SAMPLED_CUES = {
  scan: { file: dir + 'glitch_001.ogg', gain: 0.22 },
  open: { file: dir + 'open_001.ogg', gain: 0.32 },
  pickup: { file: dir + 'select_002.ogg', gain: 0.28 },
  item: { file: dir + 'confirmation_002.ogg', gain: 0.32 },
};
export const CUE_FILES = Object.values(SAMPLED_CUES).map(cue => cue.file);

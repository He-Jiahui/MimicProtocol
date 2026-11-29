// Kenney Interface Sounds 1.0 (CC0). The original files and credits ship with the game.
const dir = 'assets/audio/kenney-interface/';
const raid = 'assets/audio/raid/';
export const SAMPLED_CUES = {
  scan: { file: dir + 'glitch_001.ogg', gain: 0.22 },
  open: { file: dir + 'open_001.ogg', gain: 0.32 },
  pickup: { file: dir + 'select_002.ogg', gain: 0.28 },
  item: { file: dir + 'confirmation_002.ogg', gain: 0.32 },
  rail: { file: raid + 'laserLarge_000.ogg', gain: 0.26 },
  spit: { file: raid + 'slime_000.ogg', gain: 0.23 },
  blast: { file: raid + 'lowFrequency_explosion_001.ogg', gain: 0.34 },
  pop: { file: raid + 'explosionCrunch_000.ogg', gain: 0.24 },
  slam: { file: raid + 'impactPlate_heavy_000.ogg', gain: 0.36 },
  thump: { file: raid + 'impactSoft_heavy_000.ogg', gain: 0.3 },
  clank: { file: raid + 'impactMetal_light_000.ogg', gain: 0.22 },
  hurt: { file: raid + 'impactPunch_medium_000.ogg', gain: 0.3 },
  kill: { file: raid + 'impactSoft_medium_000.ogg', gain: 0.22 },
  killbig: { file: raid + 'impactPunch_heavy_000.ogg', gain: 0.32 },
  slash: { file: raid + 'knifeSlice.ogg', gain: 0.24 },
  slash3: { file: raid + 'knifeSlice2.ogg', gain: 0.32 },
  dash: { file: raid + 'cloth4.ogg', gain: 0.22 },
  deploy: { file: raid + 'metalLatch.ogg', gain: 0.26 },
  door: { file: raid + 'doorOpen_1.ogg', gain: 0.2 },
  rattle: { file: raid + 'creak3.ogg', gain: 0.22 },
  coin: { file: raid + 'handleCoins2.ogg', gain: 0.21 },
  shot: { file: raid + 'rifle-attack.ogg', gain: 0.27 },
  sentry: { file: raid + 'cg1-attack.ogg', gain: 0.18 },
};
export const CUE_FILES = Object.values(SAMPLED_CUES).map(cue => cue.file);

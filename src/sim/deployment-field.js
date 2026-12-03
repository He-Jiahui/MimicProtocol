import { generateDistrict } from './world.js';
import { CHAPTER_SEED, CHAPTER_WARD, chapterMode, recordChapter } from './chapter-track.js';
import { makeChapter } from './chapter.js';

// Title and Lift use the same saved choice. The ordinary field has no chapter checkpoint
// callback: time, kills and extracts there cannot advance an interrupted investigation.
export function deploymentField(p, seed, { itinerary, heightTest, legacyLesson = false, checkpoint = (step, facts) => recordChapter(p, step, facts) } = {}) {
  if (legacyLesson || chapterMode(p) === 'explore') {
    return { world: generateDistrict(seed, 0, { itinerary, heightTest }), mode: 'raid', tier: p.tier };
  }
  return { world: generateDistrict(CHAPTER_SEED, 0, CHAPTER_WARD), mode: 'chapter', tier: 1,
    script: makeChapter(p, checkpoint) };
}

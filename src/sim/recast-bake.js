import { generateTiledNavMesh } from 'recast-navigation/generators';
import { FLOOR_UNIT, STEP } from './height.js';

// Tuning guesses: a metre-wide raster for district-scale searches, clearance of one
// raster cell at corners, and tight contours. Narrow passages use the exact cell walker.
const config = { tileSize: 48, cs: 1, ch: FLOOR_UNIT, walkableClimb: STEP, walkableRadius: 1,
  walkableHeight: 8, maxSimplificationError: 0.5, minRegionArea: 0, mergeRegionArea: 0 };
export function bake({ positions, indices }) {
  if (!indices.length) return null;
  return generateTiledNavMesh(positions, indices, config).navMesh;
}

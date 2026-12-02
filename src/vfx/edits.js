import { playerSheets } from './player-sheets.js';
import { hostileSheets } from './hostile-sheets.js';
import { bossSheets } from './boss-sheets.js';

// Phase-local notation expands to the editor's serializable, marker-relative score.
export const shippedSheets = {...playerSheets, ...hostileSheets, ...bossSheets};

// Paste an editor's full JSON export here to replace the corresponding sheet.
// Both paths use the same validator and feed the same live and preview score.
export const editedScores = [];

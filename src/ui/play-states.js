// Play states (contract H9, t390u PR-O1). The game states in which a raid runs under the frame
// loop, the pause sheet and the pad. One list, so a new mode cannot be left out of one of them
// (risk R8: pause, pad and the frame loop each used to keep their own copy).
export const PLAY_STATES = Object.freeze(['raid', 'tutorial', 'range', 'prologue']);
export const isPlayState = (state) => PLAY_STATES.includes(state);

// The way out of a play state when the HUD has no layout to name it (ui/hud-modes.js pause.quit
// names it first).
const LEAVE_LABEL = { range: 'Leave range', tutorial: 'Leave training', prologue: 'Leave prologue' };
export const leaveLabel = (state) => LEAVE_LABEL[state] || 'Abandon raid';

// What committing the way out does. The range goes back where it came from; the Annex and the
// prologue return to the title, and the prologue keeps its checkpoint (DESIGN 2.6); a raid ends
// as a death.
export function leaveAction(state) {
  if (state === 'range') return 'leaveRange';
  if (state === 'tutorial' || state === 'prologue') return 'toTitle';
  return 'abandon';
}

// Simulation can be stationary during an active view sample as well as behind a modal.
// Only an actual cover ends these transient cues; neither should replay on resume.
export function settleCoveredFeedback(covered, scene, hud) {
  if (!covered) return;
  scene.settleCamera();
  hud.resetHitMark();
}

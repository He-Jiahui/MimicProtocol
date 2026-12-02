// UI scores run after the view commits its state. Only paint channels belong on this clock:
// no focus, hit testing, visibility, grant callbacks, simulation time or animation-end actions.
export const UI_LIMITS = Object.freeze({ enterMs: 200, exitMs: 150, standardMinMs: 200,
  standardMaxMs: 300, staggerMinMs: 20, staggerMaxMs: 40, staggerSpanMs: 300 });

// Closed vocabulary: the editor can change timings without introducing movement of a hit box,
// a second child entrance, or an invisible button. Every effect resolves to the underlying style.
const channels = {
  enter: [{ opacity: 0.9 }, { opacity: 1 }],
  exit: [{ opacity: 1 }, { opacity: 0.9 }],
  ink: [{ filter: 'brightness(1.18)' }, { filter: 'none' }],
};
const surface = (channel, ms) => ({ target: 'surface', channel, ms });
function score(frequency, ...tracks) {
  return Object.freeze({ profile: 'ui', frequency, tracks: Object.freeze(tracks.map(Object.freeze)) });
}
export const UI_RECIPES = Object.freeze({
  panel: score('occasional', surface('enter', 160)),
  reward: score('occasional', surface('enter', 160),
    { target: 'accents', channel: 'ink', ms: 200, stepMs: 24, limit: 4 }),
  hudCluster: score('frequent', surface('enter', 140)),
  banner: score('frequent', surface('enter', 160)),
  urgentToast: score('frequent', surface('ink', 200)),
  hudFeedback: score('frequent', surface('ink', 220)),
});

// The integration boundary for a timeline editor: select a profile first; never apply VFX's
// anticipation or dissipation rules to a UI score. Durations are milliseconds of real time.
export function validateUiScore(s) {
  if (!s || s.profile !== 'ui' || !['occasional', 'frequent'].includes(s.frequency) || !Array.isArray(s.tracks))
    return ['Expected a UI score with frequency and tracks'];
  const errors = [], l = UI_LIMITS, owners = new Set();
  if (Object.keys(s).some(k => !['profile', 'frequency', 'tracks'].includes(k))) errors.push('Unknown score field');
  for (const t of s.tracks) {
    if (!t || !Object.hasOwn(channels, t.channel) || !['surface', 'accents'].includes(t.target)) {
      errors.push('Unknown paint channel or target'); continue;
    }
    const accent = t.target === 'accents';
    const allowed = accent ? ['target', 'channel', 'ms', 'stepMs', 'limit'] : ['target', 'channel', 'ms'];
    if (Object.keys(t).some(k => !allowed.includes(k))) errors.push('Unknown track field');
    if (owners.has(t.target)) errors.push('Only one track per owner');
    owners.add(t.target);
    const standard = t.channel === 'ink';
    const max = standard ? l.standardMaxMs : t.channel === 'enter' ? l.enterMs : l.exitMs;
    if (!Number.isFinite(t.ms) || t.ms < (standard ? l.standardMinMs : 0) || t.ms > max) errors.push('Duration outside phase window');
    if (accent) {
      if (!standard) errors.push('Children may accent ink only');
      if (!Number.isSafeInteger(t.limit) || t.limit < 1 || !Number.isFinite(t.stepMs) ||
        (t.stepMs !== 0 && (t.stepMs < l.staggerMinMs || t.stepMs > l.staggerMaxMs)) ||
        (t.limit - 1) * t.stepMs > l.staggerSpanMs) errors.push('Invalid stagger step or span');
      if ((t.limit - 1) * t.stepMs + t.ms > l.standardMaxMs) errors.push('Last accent exceeds the score budget');
      if (s.frequency === 'frequent' && t.stepMs !== 0) errors.push('Frequent chrome cannot stagger');
    }
  }
  // Child ink lasts at least 200 ms. It can accompany an entrance, but would leave
  // paint running beyond the 150 ms close budget on an exiting surface.
  if (owners.has('accents') && s.tracks.some(t => t?.target === 'surface' && t.channel === 'exit'))
    errors.push('An exit cannot carry child accents');
  return errors;
}
// An editor can validate and preview a draft without installing it in the game library.
export const uiMotionProfile = Object.freeze({ profile: 'ui', constraints: UI_LIMITS, recipes: UI_RECIPES, validate: validateUiScore,
  preview(root, draft, options) {
    const issues = validateUiScore(draft);
    if (!issues.length) playScore(root, draft, options);
    return issues;
  } });

const playing = new WeakMap();
// A replacement offer keeps its plate and removes just the glyphs about to be detached.
export function cancelUiAccents(root) {
  const run = playing.get(root);
  if (run) for (const [animation, target] of run.animations) {
    if (target !== 'accents') continue;
    animation.cancel();
    run.animations.delete(animation);
  }
}
export function cancelUiMotion(root) {
  const run = playing.get(root);
  if (run) { run.release(); for (const animation of run.animations.keys()) animation.cancel(); }
}
export function playUiMotion(root, recipeId, options) {
  if (Object.hasOwn(UI_RECIPES, recipeId)) playScore(root, UI_RECIPES[recipeId], options);
}
function playScore(root, recipe, { accents = [] } = {}) {
  if (!root?.animate) return;
  cancelUiMotion(root);
  const preference = root.ownerDocument?.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
  if (preference?.matches) return;
  const animations = new Map();
  for (const track of recipe.tracks) {
    const targets = track.target === 'surface' ? [root] : Array.from(accents).slice(0, track.limit);
    for (const [i, el] of targets.entries()) {
      if (!el?.animate || (track.target === 'accents' && (el === root || !root.contains(el)))) continue;
      const animation = el.animate(channels[track.channel], { duration: track.ms, delay: i * (track.stepMs || 0),
        easing: 'ease-out', iterations: 1, fill: 'none' });
      animations.set(animation, track.target);
    }
  }
  if (!animations.size) return;
  const reduce = () => { if (preference.matches) cancelUiMotion(root); };
  const run = { animations, release() {
    preference?.removeEventListener?.('change', reduce);
    if (playing.get(root) === run) playing.delete(root);
  } };
  playing.set(root, run);
  preference?.addEventListener?.('change', reduce);
  // Cleanup only. Input and closing never await this promise; cancellation is a normal finish.
  Promise.allSettled(Array.from(animations.keys(), a => a.finished)).then(run.release);
}

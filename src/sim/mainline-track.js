// Mainline and free exploration (t361u): which deployment the lift sends next.
//
// The mainline opens with the first deployment (first-deployment.js: read a street contact,
// hack the terminal, take the cleared exit). Each later mainline deployment teaches one scene
// event (mainline.js) while Command holds the rest of the district's traffic, then hands the
// raid back to the ordinary mix. Free exploration sends the ordinary raid: every event, field
// job and burst call live from the start, and no lesson.
//
// Order: each beat leans on the one before. The crate teaches holding ground under a light
// escort; the siren asks the operator to start that fight on purpose; the Static Shrine trades
// horde pressure for an item; the Cursed Cache trades a lasting handicap for one. Every beat
// pays a choice of run items the operator can use at once in the same raid.

export const FIRST_BEAT = {
  id: 'first', kind: null, name: 'First deployment',
  action: 'Scan a street contact, then hack the marked terminal to clear an exit.',
  payoff: 'Extraction clearance and an Intel Shard.',
};
export const MAINLINE_BEATS = [
  { id: 'drop', kind: 'drop', name: 'Supply Drop',
    action: 'Stand within 5 m of the crate for 30 s while they converge.',
    payoff: 'Two medkits and one run item of two.' },
  { id: 'siren', kind: 'siren', name: 'Swarm Siren',
    action: 'Sound it, then stay within 30 m through three waves.',
    payoff: 'Credits and one run item of three.' },
  { id: 'static', kind: 'static', name: 'Static Shrine',
    action: 'Use it: the horde moves up and a burst answers at once.',
    payoff: 'One run item of three.' },
  { id: 'cursed', kind: 'cursed', name: 'Cursed Cache',
    action: 'Open it and choose one curse that lasts until you extract.',
    payoff: 'Two sealed gear pieces and one Prototype run item of two.' },
];
// Beats shown to the player, the first deployment included.
export const MAINLINE_TOTAL = MAINLINE_BEATS.length + 1;
export const MODES = ['mainline', 'explore'];

// The first deployment has been briefed (main.js records it as the handoff fires).
export const briefed = (p) => !!(p.tutorial?.districtBriefed ?? (p.stats?.raids > 0));

export function cleanMainline(m) {
  const n = MAINLINE_BEATS.length;
  const beat = Number.isInteger(m?.beat) ? Math.max(0, Math.min(n, m.beat)) : 0;
  return { mode: beat >= n ? 'explore' : MODES.includes(m?.mode) ? m.mode : 'mainline', beat };
}
export const nextBeat = (p) => MAINLINE_BEATS[cleanMainline(p.mainline).beat] || null;

// 'first' (the first deployment, whichever mode is set), 'mainline' or 'explore'.
export function deployMode(p) {
  if (!briefed(p)) return 'first';
  return cleanMainline(p.mainline).mode === 'mainline' && nextBeat(p) ? 'mainline' : 'explore';
}
// The beat a deployment teaches, or null for the first deployment and free exploration.
export const mainlineFor = (p) => (deployMode(p) === 'mainline' ? nextBeat(p).id : null);

// The beat the lift names: number out of MAINLINE_TOTAL, or null once the mainline is done.
export function currentBeat(p) {
  if (!briefed(p)) return { n: 1, beat: FIRST_BEAT };
  const m = cleanMainline(p.mainline), beat = MAINLINE_BEATS[m.beat];
  return beat ? { n: m.beat + 2, beat } : null;
}

export function setDeployMode(p, mode) {
  if (!MODES.includes(mode)) return { ok: false, why: 'Unknown mode' };
  if (mode === 'explore' && !briefed(p)) return { ok: false, why: 'Free exploration opens after the first deployment.' };
  if (mode === 'mainline' && !nextBeat(p)) return { ok: false, why: 'Mainline complete.' };
  p.mainline = { ...cleanMainline(p.mainline), mode };
  return { ok: true };
}

// A beat is recorded once: only the beat that is current advances, so a replayed event or a
// second application of the same raid result changes nothing.
export function advanceMainline(p, id) {
  const m = cleanMainline(p.mainline), beat = MAINLINE_BEATS[m.beat];
  if (!beat || beat.id !== id) return false;
  p.mainline = cleanMainline({ mode: m.mode, beat: m.beat + 1 });
  return true;
}

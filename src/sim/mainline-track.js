// Mainline and free exploration (t361u, paced in t367u): which deployment the lift sends next.
//
// The mainline opens with the first deployment (first-deployment.js: read a street contact,
// hack the terminal, take the cleared exit). Each later mainline deployment teaches one scene
// event (mainline.js) while Command holds the rest of the district's traffic, then hands the
// raid back to the ordinary mix. Free exploration sends the ordinary raid: every event, field
// job and burst call live from the start, and no lesson.
//
// Order, shallow to deep: each beat asks one more decision, or a heavier cost, than the one
// before. The crate asks the operator to hold ground they did not choose; the siren asks them
// to start that fight on purpose; the Static Shrine trades horde pressure for an item, paid at
// once; the Cursed Cache trades a handicap that lasts until extraction. Every beat pays run
// items the operator can use in the same raid.
//
// Depth, light to thick (STAGES): teaching thickens only as the operator shows they recognise
// what was taught, by finding and using the unmarked second device on their own. Until then a
// beat stays guided: the lightest first attempt, Relay says a second one is out there and
// later points to it. Once earlier lessons are recognised, a lesson card links to the one
// before it, the help to find the second device fades, and at the deepest stage the first
// attempt runs closer to the ordinary terms.

import { message } from '../i18n/index.js';

export const FIRST_BEAT = {
  id: 'first', kind: null, name: 'First deployment',
  action: 'Scan a street contact, then hack the marked terminal to clear an exit.',
  payoff: 'Extraction clearance and an Intel Shard.',
};
// decisions: what the operator has to choose in the lesson; cost: what the choice costs them,
// from none to a handicap that lasts the raid. Both rise along the list (test/mainline.test.js).
export const MAINLINE_BEATS = [
  { id: 'drop', kind: 'drop', name: 'Supply Drop', decisions: 1, cost: 0,
    action: 'Stand within 5 m of the crate for 30 s while they converge.',
    payoff: 'Two medkits and a pick from two accessories with better Prototype odds.' },
  { id: 'siren', kind: 'siren', name: 'Swarm Siren', decisions: 2, cost: 1,
    action: 'Sound it, then stay within 30 m through three waves.',
    payoff: 'Credits and a pick from three accessories with better Prototype odds.',
    builds: 'Like holding the crate, but you choose when the fight starts.' },
  { id: 'static', kind: 'static', name: 'Static Shrine', decisions: 2, cost: 2,
    action: 'Use it: the horde moves up and a burst answers at once.',
    payoff: 'A pick from three accessories with better Prototype odds.',
    builds: 'Like the siren, you buy a reward with danger, but this cost lands the moment you touch it.' },
  { id: 'cursed', kind: 'cursed', name: 'Cursed Cache', decisions: 3, cost: 3,
    action: 'Open it and choose one curse that lasts until you extract.',
    payoff: 'Two sealed gear pieces and one Prototype accessory pick of two.',
    builds: 'Like the shrine, you pay for the item, but this cost stays with you until you extract.' },
];
const BEAT_IDS = MAINLINE_BEATS.map((b) => b.id);
// Beats shown to the player, the first deployment included.
export const MAINLINE_TOTAL = MAINLINE_BEATS.length + 1;
export const MODES = ['mainline', 'explore'];

// How much Command holds the operator's hand in a lesson. mention: Relay says a second device
// is out there once the lesson pays; hint: seconds into the quiet window before Relay names
// its grid square (null: never); stepped: the first attempt runs closer to the ordinary terms
// (events.js LESSON_STEPPED); builds: the lesson card links to the lesson before.
export const STAGES = [
  { id: 'guided', mention: true, hint: 30, stepped: false, builds: false,
    line: 'Guided: a gentle first try, and Relay helps you find the second one.' },
  { id: 'linked', mention: true, hint: 60, stepped: false, builds: true,
    line: 'Builds on the {prev}. Relay tells you a second one is out there; finding it is up to you.' },
  { id: 'full', mention: false, hint: null, stepped: true, builds: true,
    line: 'Builds on the {prev}, closer to full terms. The second one is yours to spot.' },
];

// The first deployment has been briefed (main.js records it as the handoff fires).
export const briefed = (p) => !!(p.tutorial?.districtBriefed ?? (p.stats?.raids > 0));

const uniq = (a, ok) => [...new Set((Array.isArray(a) ? a : []).filter(ok))];
// mode and beat: the next deployment. proven: beats whose unmarked second device the operator
// found and used. met: event kinds Relay has already given a field note for. intro: an older
// save met the mainline for the first time and has not chosen a mode yet.
export function cleanMainline(m) {
  const n = MAINLINE_BEATS.length;
  const beat = Number.isInteger(m?.beat) ? Math.max(0, Math.min(n, m.beat)) : 0;
  const out = {
    mode: beat >= n ? 'explore' : MODES.includes(m?.mode) ? m.mode : 'mainline', beat,
    proven: uniq(m?.proven, (id) => BEAT_IDS.includes(id)),
    met: uniq(m?.met, (k) => typeof k === 'string' && k.length < 24),
  };
  if (m?.intro === true && beat < n) out.intro = true;
  return out;
}
// An older save that has deployed before meets the mainline without having chosen it: the lift
// says so once (elevator.js) until a mode is picked or the next deployment leaves.
export function migrateMainline(p) {
  const fresh = p.mainline == null;
  p.mainline = cleanMainline(fresh && briefed(p) ? { intro: true } : p.mainline);
  return p.mainline;
}
export const nextBeat = (p) => MAINLINE_BEATS[cleanMainline(p.mainline).beat] || null;

// 'first' (the first deployment, whichever mode is set), 'mainline' or 'explore'.
export function deployMode(p) {
  if (!briefed(p)) return 'first';
  return cleanMainline(p.mainline).mode === 'mainline' && nextBeat(p) ? 'mainline' : 'explore';
}
// The beat a deployment teaches, or null for the first deployment and free exploration.
export const mainlineFor = (p) => (deployMode(p) === 'mainline' ? nextBeat(p).id : null);

// The teaching stage of the next beat (an index into STAGES). It can rise one step per earlier
// beat, and only as far as the operator has recognised earlier lessons: a player who never
// finds the second device keeps the guided lesson.
export function teachStage(p) {
  const m = cleanMainline(p.mainline);
  const proven = MAINLINE_BEATS.slice(0, m.beat).filter((b) => m.proven.includes(b.id)).length;
  return Math.max(0, Math.min(m.beat, proven, STAGES.length - 1));
}
// What the lift and the debrief say about the next lesson's stage.
export function stageNote(p) {
  const b = nextBeat(p), i = MAINLINE_BEATS.indexOf(b);
  if (!b) return null;
  return message(STAGES[teachStage(p)].line, { prev: message(MAINLINE_BEATS[i - 1]?.name || '') });
}

// The beat the lift names: number out of MAINLINE_TOTAL, or null once the mainline is done.
export function currentBeat(p) {
  if (!briefed(p)) return { n: 1, beat: FIRST_BEAT };
  const m = cleanMainline(p.mainline), beat = MAINLINE_BEATS[m.beat];
  return beat ? { n: m.beat + 2, beat } : null;
}

export function setDeployMode(p, mode) {
  if (!MODES.includes(mode)) return { ok: false, why: 'Unknown mode' };
  if (mode === 'explore' && !briefed(p)) return { ok: false, why: 'Free exploration opens after the first deployment.' };
  if (mode === 'mainline' && !nextBeat(p)) return { ok: false, why: 'You have finished the mainline. Free exploration is always open.' };
  const { intro, ...m } = cleanMainline(p.mainline);
  p.mainline = { ...m, mode };
  return { ok: true };
}
// Deploying answers the older save's notice too.
export function acknowledgeMainline(p) {
  if (!p.mainline?.intro) return false;
  delete p.mainline.intro;
  return true;
}

// A beat is recorded once: only the beat that is current advances, so a replayed event or a
// second application of the same raid result changes nothing.
export function advanceMainline(p, id) {
  const m = cleanMainline(p.mainline), beat = MAINLINE_BEATS[m.beat];
  if (!beat || beat.id !== id) return false;
  p.mainline = cleanMainline({ ...m, beat: m.beat + 1 });
  return true;
}
// The operator found and used a taught beat's second device without a marker.
export function noteRecognized(p, id) {
  const m = cleanMainline(p.mainline), i = BEAT_IDS.indexOf(id);
  if (i < 0 || i >= m.beat || m.proven.includes(id)) return false;
  p.mainline = { ...m, proven: [...m.proven, id] };
  return true;
}
// Relay has given its field note on an event kind (mainline.js); it is not given again.
export function noteMet(p, kind) {
  const m = cleanMainline(p.mainline);
  if (typeof kind !== 'string' || m.met.includes(kind)) return false;
  p.mainline = { ...m, met: [...m.met, kind] };
  return true;
}

// The debrief's mainline lines (hub.js NEXT GOALS): what the deployment taught, and the next
// beat with its stage. Values are messages, translated where they are shown.
export function mainlineDebrief(p, res) {
  const out = [], ml = res?.mainline, cur = currentBeat(p), name = (b) => message(b.name);
  const beat = ml && MAINLINE_BEATS.find((b) => b.id === ml.beat);
  if (beat) {
    if (!ml.taught) out.push(message('The {name} lesson did not pay this time. It runs again on your next mainline deployment.', { name: name(beat) }));
    else if (ml.recognized) out.push(message('Lesson learned: {name}. You found the second one on your own.', { name: name(beat) }));
    else out.push(message('Lesson learned: {name}.', { name: name(beat) }));
  } else if (res?.first && briefed(p)) out.push(message('First deployment complete. Free exploration is now open on the Deployment Lift.'));
  if (!beat && !res?.first) return out;
  if (!cur) out.push(message('Mainline complete. Every deployment is free exploration from here.'));
  else if (deployMode(p) === 'mainline') out.push(message('Next lesson ({n}/{total}): {name}. {stage}', { n: cur.n, total: MAINLINE_TOTAL, name: name(cur.beat), stage: stageNote(p) }));
  return out;
}

// A mainline deployment (t361u; paced in t367u; mainline-track.js holds the order and the
// teaching stages). One scene event is taught per deployment, in three steps that follow the
// event-onboarding and mainline-pacing briefs:
//
//   lesson     One marked device of the taught kind, routed, its terms on the radio, with a
//              lighter first attempt (events.js LESSON; LESSON_STEPPED at the deepest stage).
//              Every other anchored device stands 'held'; supply drops, debris, the Margin
//              Clerk, field jobs, burst calls, hub contracts and the horde's own clock are held
//              too. Only Relay's lesson lines speak. A failed attempt is reset, never punished
//              beyond the raid itself.
//   recognize  The payoff is in hand. A second device of the same kind waits unmarked, on the
//              street or (for the crate) under its ordinary banner. The horde's clock runs
//              again, but nothing else invites. How much Relay helps depends on the stage: it
//              may say a second one is out there, and later name its grid square. Using it is
//              the evidence the lesson took (event 'mainlineRecognized'), and it is what lets
//              later lessons thicken. With no second device on the map the step ends at once.
//   free       The explicit handoff: held devices return to the state they had, the drop,
//              the Clerk and burst calls start their own timers from here (nothing muted is
//              replayed), contracts and jobs open, and Relay says traffic is back.
//
// The beat is recorded when the lesson pays (event 'mainlineTaught'), so dying afterwards
// does not repeat it, and a beat is never recorded twice (advanceMainline).
//
// Field notes: in free traffic, the first time the operator sees an event kind no lesson or
// earlier note has covered, Relay reads its terms once (event 'eventMet'), one kind at a time.

import { dist } from '../core/math.js';
import { message } from '../i18n/index.js';
import { EVENT_NAMES, EVENT_TERMS, callDrop, termsOf } from './events.js';
import { MAINLINE_BEATS, STAGES } from './mainline-track.js';
import { setRoute, updateOrderRoutes } from './route.js';
import { initOrders } from './contracts.js';
import { revealJobs } from './jobs.js';
import { NEST_BRIEF } from './nest.js';

// Tuning guesses, not yet tuned in play: seconds in the street before the lesson crate is
// called, before the second crate, the quiet window for recognising the second device, the
// rest every held timer gets after the handoff so nothing lands the moment traffic returns,
// how soon the handoff comes when no second device stands on the map, and the gap between two
// field notes.
export const MAINLINE = { CALL: 6, SECOND_CRATE: 15, RECOGNIZE: 90, REST: 45, SETTLE: 5, NOTE_GAP: 20 };
// Kinds that get a field note: the anchored devices. The crate and the debris carry their own
// terms on the radio every time; the Margin Clerk broadcasts its own.
export const NOTE_KINDS = ['siren', 'cursed', 'wager', 'reprinter', 'compactor', 'static', 'greed'];

const street = (e) => e.tower === undefined;
const near = (a) => (b, c) => dist(a.x, a.z, b.x, b.z) - dist(a.x, a.z, c.x, c.z);

// Chosen at deployment, before a frame draws a device: the lesson anchor nearest the Shelter
// (street first: a siren needs a street to hold) and, nearest to it, the unmarked second one.
export function planMainline(raid, id, stage = 0) {
  const index = MAINLINE_BEATS.findIndex((b) => b.id === id), beat = MAINLINE_BEATS[index];
  const st = Math.max(0, Math.min(STAGES.length - 1, Number.isInteger(stage) ? stage : 0)), S = STAGES[st];
  if (!beat || raid.mode !== 'raid' || !raid.evts) return null;
  const E = raid.evts, kind = beat.kind;
  let lesson = null, rec = null;
  if (kind !== 'drop') {
    const fits = E.list.filter((e) => kind !== 'siren' || street(e)).sort((a, b) => (street(b) - street(a)) || near(raid.world.insertion)(a, b));
    lesson = fits[0];
    if (!lesson) return null;
    rec = fits.slice(1).sort(near(lesson))[0] || null;
    Object.assign(lesson, { kind, name: EVENT_NAMES[kind], lesson: true, stepped: S.stepped, state: 'known' });
    if (rec) Object.assign(rec, { kind, name: EVENT_NAMES[kind], recognize: true, state: 'hidden' });
  } else E.dropped = true;   // the lesson's two crates are this raid's drops
  for (const e of E.list) if (e !== lesson && e !== rec) { e.heldState = e.state; e.state = 'held'; }
  return { beat, index, stage: st, S, step: 'lesson', gating: true, lesson, rec, t: 0, out: 0, taught: false, recognized: false, hinted: false, secondUse: null };
}

function markLesson(raid, e) {
  raid.markers = [{ x: e.x, z: e.z, r: 2 }];
  setRoute(raid, { key: `event:${e.id}` }, true);
  raid.relay(message('Relay: {name} marked at {ref}. Follow the route when you are ready.', { name: message(e.name), ref: raid.world.refAt(e.x, e.z) }), 'mainline', () => raid.mainline?.lesson === e && (e.state === 'known' || e.state === 'falling'));
}

// Relay's lesson card: what the event asks and what it pays, and from the second stage on, how
// it builds on the lesson before. A lasting lesson, never withdrawn.
export function beginMainline(raid) {
  const m = raid.mainline, b = m.beat;
  const terms = message(termsOf({ kind: b.kind, lesson: true, stepped: m.S.stepped }));
  const values = { name: message(b.name), terms, builds: message(b.builds || '') };
  if (b.kind === 'drop') raid.relay(message('Relay: New lesson: {name}. Step out into the street and Command drops a crate near you. {terms}', values), 'mainline');
  else if (m.S.builds && b.builds) raid.relay(message('Relay: New lesson: {name}. {builds} {terms}', values), 'mainline');
  else raid.relay(message('Relay: New lesson: {name}. {terms}', values), 'mainline');
  if (m.lesson) markLesson(raid, m.lesson);
}

function met(raid, kind) {
  if (!raid.met || raid.met.has(kind)) return;
  raid.met.add(kind);
  raid.emit({ t: 'eventMet', kind });
}

function taught(raid) {
  const m = raid.mainline, e = m.lesson;
  m.step = 'recognize'; m.t = 0; m.taught = true;
  raid.markers = null;
  if (raid.route?.target?.key === `event:${e.id}`) setRoute(raid, null, true);
  // What comes next depends on the stage: say a second one is out there, or leave it unsaid.
  const crate = e.kind === 'drop', again = !m.S.mention ? message('Command keeps the district quiet a little longer.')
    : crate ? message('A second crate comes down soon, with no route this time. See if you can reach it.')
    : m.rec ? message('Another {name} is out there with no marker. See if you can spot it.', { name: message(e.name) })
    : message('Command keeps the district quiet a little longer.');
  raid.relay(message('Relay: Well done. The {name} paid: {payoff} {next}', { name: message(e.name), payoff: message(m.beat.payoff), next: again }), 'mainline');
  met(raid, e.kind);
  raid.emit({ t: 'mainlineTaught', beat: m.beat.id });
  raid.sfx('contract');
}

// A lesson that closed without paying is set up again; nothing else is lost.
function retry(raid) {
  const m = raid.mainline, e = m.lesson;
  raid.relay(message('Relay: That one got away. No harm done: Command has set the {name} up again.', { name: message(e.name) }), 'mainline');
  if (e.kind === 'drop') { m.lesson = null; m.out = MAINLINE.CALL; return; }
  Object.assign(e, { state: 'known', t: 0, wave: 0, away: 0, progress: 0 });
  raid.emit({ t: 'event', id: e.id, state: 'known' });
  markLesson(raid, e);
}

export function handoff(raid) {
  const m = raid.mainline, E = raid.evts;
  m.step = 'free'; m.gating = false;
  raid.markers = null;
  // Back to the state each device had: a hidden one is found the ordinary way, without a toast.
  for (const e of E.list) if (e.state === 'held') { e.state = e.heldState; delete e.heldState; }
  E.dropAt = Math.max(E.dropAt, raid.pressT + MAINLINE.REST);
  const C = raid.clerk;
  if (C?.on && !C.cur) C.dueAt = Math.max(C.dueAt, raid.time + MAINLINE.REST);
  // Field notes wait a little too, so the first one does not land on top of the handoff line.
  raid.noteAt = Math.max(raid.noteAt || 0, raid.time + MAINLINE.NOTE_GAP);
  // Burst calls start their own first wait now (comms.js); hub contracts and jobs open.
  initOrders(raid, raid.pendingOrders);
  updateOrderRoutes(raid);
  if (raid.intel > 0) revealJobs(raid, null, true);
  raid.banner('NORMAL TRAFFIC', 'Lesson over. Events, field jobs and burst calls are back.', '#8fffb0');
  const missed = m.rec && !m.secondUse && m.S.mention;
  const lead = missed ? message('No matter: you will meet the {name} again out there.', { name: message(m.beat.name) }) : message('That is the lesson.');
  raid.relay(message('Relay: {lead} Normal traffic is back: events, jobs and calls are live. Extract once you are cleared, or keep exploring.', { lead }), 'handoff');
  raid.relay(NEST_BRIEF);
  raid.clearanceBrief();
}

function recognizeStep(raid) {
  const m = raid.mainline;
  if (m.beat.kind === 'drop' && !m.rec && m.t >= MAINLINE.SECOND_CRATE) m.rec = callDrop(raid, { recognize: true });
  const r = m.rec;
  // Nothing to find: no anchor was left for a second device. Hand the district back at once.
  if (!r && m.beat.kind !== 'drop') { if (m.t >= MAINLINE.SETTLE && !raid.choice) handoff(raid); return; }
  const busy = !!r && (r.state === 'active' || (r.state === 'landed' && r.progress > 0));
  if (!m.secondUse && (busy || r?.state === 'done')) {
    m.secondUse = m.hinted ? 'located' : m.S.mention ? 'invited' : 'unannounced';
    // The location pointer helped find this device; using it still completes the visit.
    if (!m.hinted) {
      m.recognized = true;
      raid.relay('Relay: You spotted that one yourself. Lesson learned.', 'mainline');
      raid.emit({ t: 'mainlineRecognized', beat: m.beat.id });
    }
  }
  // A late pointer for a guided or linked lesson: the grid square, never a marker or a route.
  const waiting = !!r && (r.state === 'hidden' || r.state === 'known' || r.state === 'falling' || r.state === 'landed');
  if (m.S.hint !== null && !m.hinted && !m.secondUse && waiting && m.t >= m.S.hint) {
    m.hinted = true;
    raid.relay(message('Relay: Still looking? The other {name} is around {ref}.', { name: message(m.beat.name), ref: raid.world.refAt(r.x, r.z) }), 'mainline',
      () => raid.mainline?.step === 'recognize' && !raid.mainline.secondUse);
  }
  const settled = !!r && (r.state === 'done' || r.state === 'failed');
  if (settled || (m.t >= MAINLINE.RECOGNIZE && !busy && !raid.choice)) handoff(raid);
}

export function updateMainline(raid, dt) {
  const m = raid.mainline;
  if (!m || m.step === 'free' || raid.over) return;
  m.t += dt;
  if (m.step === 'lesson') {
    if (!m.lesson) {
      if (raid.zone >= 1) m.out += dt;
      if (m.out >= MAINLINE.CALL) { const e = callDrop(raid, { lesson: true, stepped: m.S.stepped }); if (e) { m.lesson = e; markLesson(raid, e); } }
      return;
    }
    if (m.lesson.state === 'done') taught(raid);
    else if (m.lesson.state === 'failed') retry(raid);
    return;
  }
  recognizeStep(raid);
}

// A field note for a kind seen for the first time in free traffic: its terms, once per profile,
// one kind at a time. A lasting lesson: it is not withdrawn when the device is used.
export function updateFieldNotes(raid) {
  if (!raid.met || !raid.evts || raid.mode !== 'raid' || raid.quiet || raid.over || raid.time < (raid.noteAt || 0)) return;
  const e = raid.evts.list.find((x) => NOTE_KINDS.includes(x.kind) && !raid.met.has(x.kind) && x.state !== 'hidden' && x.state !== 'held' && x.state !== 'gone');
  if (!e) return;
  raid.noteAt = raid.time + MAINLINE.NOTE_GAP;
  raid.relay(message('Relay: Field note, {name}: {terms}', { name: message(e.name), terms: message(EVENT_TERMS[e.kind]) }), 'note');
  met(raid, e.kind);
}

// What the HUD and the map show for the current beat.
export function mainlineObjective(raid) {
  const m = raid.mainline;
  if (!m?.gating) return null;
  if (m.step === 'recognize') {
    const s = Math.max(0, Math.ceil(MAINLINE.RECOGNIZE - m.t));
    if (m.secondUse) return { name: m.beat.name, line: message('Second {name} found. Normal traffic returns once it settles.', { name: message(m.beat.name) }) };
    if (m.S.mention && m.rec) return { name: m.beat.name, line: message('Optional: find another {name} on your own. Normal traffic returns in {s} s.', { name: message(m.beat.name), s }) };
    return { name: m.beat.name, line: message('Lesson done. Normal traffic returns in {s} s.', { s }) };
  }
  if (!m.lesson) return { name: m.beat.name, line: message('Step out of the Shelter into the street. Command drops the crate near you.') };
  return { name: m.beat.name, line: message('{action} You earn: {payoff}', { action: message(m.beat.action), payoff: message(m.beat.payoff) }) };
}

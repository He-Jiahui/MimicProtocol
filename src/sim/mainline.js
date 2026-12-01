// A mainline deployment (t361u; mainline-track.js holds the order). One scene event is taught
// per deployment, in three steps that follow the event-onboarding and mainline-pacing briefs:
//
//   lesson     One marked device of the taught kind, routed, its terms on the radio, with a
//              lighter first attempt (events.js LESSON). Every other anchored device stands
//              'held'; supply drops, debris, the Margin Clerk, field jobs, burst calls, hub
//              contracts and the horde's own clock are held too. Only Relay's lesson lines
//              speak. A failed attempt is reset, never punished beyond the raid itself.
//   recognize  The payoff is in hand. A second device of the same kind waits unmarked and
//              unannounced, on the street or (for the crate) under its ordinary banner. The
//              horde's clock runs again, but nothing else invites: the only new decision is
//              the one just learned. Using it is the evidence the lesson took.
//   free       The explicit handoff: held devices return to the state they had, the drop,
//              the Clerk and burst calls start their own timers from here (nothing muted is
//              replayed), contracts and jobs open, and Relay says traffic is back.
//
// The beat is recorded when the lesson pays (event 'mainlineTaught'), so dying afterwards
// does not repeat it, and a beat is never recorded twice (advanceMainline).

import { dist } from '../core/math.js';
import { message } from '../i18n/index.js';
import { EVENT_NAMES, callDrop, termsOf } from './events.js';
import { MAINLINE_BEATS } from './mainline-track.js';
import { setRoute, updateOrderRoutes } from './route.js';
import { initOrders } from './contracts.js';
import { revealJobs } from './jobs.js';
import { NEST_BRIEF } from './nest.js';

// Tuning guesses: seconds in the street before the lesson crate is called, before the second
// crate, the quiet window for recognising the second device, and the rest every held timer
// gets after the handoff so nothing lands the moment traffic returns.
export const MAINLINE = { CALL: 6, SECOND_CRATE: 15, RECOGNIZE: 90, REST: 45 };

const street = (e) => e.tower === undefined;
const near = (a) => (b, c) => dist(a.x, a.z, b.x, b.z) - dist(a.x, a.z, c.x, c.z);

// Chosen at deployment, before a frame draws a device: the lesson anchor nearest the Shelter
// (street first: a siren needs a street to hold) and, nearest to it, the unmarked second one.
export function planMainline(raid, id) {
  const index = MAINLINE_BEATS.findIndex((b) => b.id === id), beat = MAINLINE_BEATS[index];
  if (!beat || raid.mode !== 'raid' || !raid.evts) return null;
  const E = raid.evts, kind = beat.kind;
  let lesson = null, rec = null;
  if (kind !== 'drop') {
    const fits = E.list.filter((e) => kind !== 'siren' || street(e)).sort((a, b) => (street(b) - street(a)) || near(raid.world.insertion)(a, b));
    lesson = fits[0];
    if (!lesson) return null;
    rec = fits.slice(1).sort(near(lesson))[0] || null;
    Object.assign(lesson, { kind, name: EVENT_NAMES[kind], lesson: true, state: 'known' });
    if (rec) Object.assign(rec, { kind, name: EVENT_NAMES[kind], recognize: true, state: 'hidden' });
  } else E.dropped = true;   // the lesson's two crates are this raid's drops
  for (const e of E.list) if (e !== lesson && e !== rec) { e.heldState = e.state; e.state = 'held'; }
  return { beat, index, step: 'lesson', gating: true, lesson, rec, t: 0, out: 0, taught: false, recognized: false };
}

function markLesson(raid, e) {
  raid.markers = [{ x: e.x, z: e.z, r: 2 }];
  setRoute(raid, { key: `event:${e.id}` }, true);
  raid.relay(message('Relay: Command marked a {name} at {ref}. Follow the route.', { name: message(e.name), ref: raid.world.refAt(e.x, e.z) }), 'mainline', () => raid.mainline?.lesson === e && (e.state === 'known' || e.state === 'falling'));
}

// Relay's lesson card: what the event is for and what it pays. A lasting lesson, never withdrawn.
export function beginMainline(raid) {
  const m = raid.mainline, b = m.beat;
  raid.relay(message('Relay: Lesson: {name}. {terms}', { name: message(b.name), terms: message(termsOf({ kind: b.kind, lesson: true })) }), 'mainline');
  if (m.lesson) markLesson(raid, m.lesson);
  else raid.relay('Relay: Command calls in a crate once you are out in the street.', 'mainline', () => !raid.mainline?.lesson);
}

function taught(raid) {
  const m = raid.mainline, e = m.lesson;
  m.step = 'recognize'; m.t = 0; m.taught = true;
  raid.markers = null;
  if (raid.route?.target?.key === `event:${e.id}`) setRoute(raid, null, true);
  raid.relay(message('Relay: That is a {name}. It paid: {payoff} Command holds other traffic a little longer.', { name: message(e.name), payoff: message(m.beat.payoff) }), 'mainline');
  raid.emit({ t: 'mainlineTaught', beat: m.beat.id });
  raid.sfx('contract');
}

// A lesson that closed without paying is set up again; nothing else is lost.
function retry(raid) {
  const m = raid.mainline, e = m.lesson;
  raid.relay(message('Relay: The {name} closed without paying. Command has set it up again.', { name: message(e.name) }), 'mainline');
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
  // Burst calls start their own first wait now (comms.js); hub contracts and jobs open.
  initOrders(raid, raid.pendingOrders);
  updateOrderRoutes(raid);
  if (raid.intel > 0) revealJobs(raid, null, true);
  raid.banner('NORMAL TRAFFIC', 'Events, field jobs and burst calls are live again.', '#8fffb0');
  raid.relay('Relay: Lesson logged. Command restores normal traffic. Leave once you are cleared, or stay and explore.', 'handoff');
  raid.relay(NEST_BRIEF);
  raid.clearanceBrief();
}

export function updateMainline(raid, dt) {
  const m = raid.mainline;
  if (!m || m.step === 'free' || raid.over) return;
  m.t += dt;
  if (m.step === 'lesson') {
    if (!m.lesson) {
      if (raid.zone >= 1) m.out += dt;
      if (m.out >= MAINLINE.CALL) { const e = callDrop(raid, { lesson: true }); if (e) { m.lesson = e; markLesson(raid, e); } }
      return;
    }
    if (m.lesson.state === 'done') taught(raid);
    else if (m.lesson.state === 'failed') retry(raid);
    return;
  }
  if (m.beat.kind === 'drop' && !m.rec && m.t >= MAINLINE.SECOND_CRATE) m.rec = callDrop(raid, { recognize: true });
  const r = m.rec;
  const busy = !!r && (r.state === 'active' || (r.state === 'landed' && r.progress > 0));
  if (busy || r?.state === 'done') m.recognized = true;
  const settled = !!r && (r.state === 'done' || r.state === 'failed');
  if (settled || (m.t >= MAINLINE.RECOGNIZE && !busy && !raid.choice)) handoff(raid);
}

// What the HUD and the map show for the current beat.
export function mainlineObjective(raid) {
  const m = raid.mainline;
  if (!m?.gating) return null;
  if (m.step === 'recognize') return { name: m.beat.name, line: message('Lesson done. Normal traffic returns in {s} s.', { s: Math.max(0, Math.ceil(MAINLINE.RECOGNIZE - m.t)) }) };
  if (!m.lesson) return { name: m.beat.name, line: 'Head out into the street: Command calls in the crate there.' };
  return { name: m.beat.name, line: message('{action} Pays: {payoff}', { action: message(m.beat.action), payoff: message(m.beat.payoff) }) };
}

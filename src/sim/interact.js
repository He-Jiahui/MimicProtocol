// How E works an interaction (John t298u item 10). Holding E while casting skills was
// unusable, so nothing needs a held key any more. Each offer has one of three modes:
//   instant  the press fires it: talking to staff or a driver, doors, cars, lifts, taking a piece.
//   wait     the press starts a timer that keeps running while the operator stays in reach.
//            Out of reach the timer runs backward at the same rate, so the wait refills to
//            its full length; once it is back at the start it is dropped. Back in reach before
//            that, it carries on from where it stands without another press.
//   confirm  the first press arms it and a second press within CONFIRM_WINDOW fires it:
//            anything that spends Credits, health or salvage, starts a fight or crosses one way.
// A press is spent by the first thing it starts. E held down never repeats an action.
import { clamp } from '../core/math.js';
import { message } from '../i18n/index.js';
import { searchNoise } from './containers.js';

// CONFIRM_WINDOW: seconds the second press may wait (a tuning guess).
// INSTANT_MAX: an offer of an unlisted type this short fires on the press (a tuning guess).
export const INTERACT = { CONFIRM_WINDOW: 3, INSTANT_MAX: 0.5 };

const CONTAINER_SUPPLY = { reelBox: 'spindle_reel', braceKit: 'wickerbrace_ampoule', evac: 'descent_line' };

const TYPE_MODE = {
  take: 'instant', swap: 'instant', door: 'instant', car: 'instant', cabin: 'instant', strike: 'instant',
  deployReel: 'instant', station: 'instant', lift: 'instant', deploy: 'instant', clerk: 'instant',
  container: 'wait', comm: 'wait', terminal: 'wait', extract: 'wait', window: 'wait', fitting: 'wait', order: 'wait',
  cache: 'confirm', shrine: 'confirm', broker: 'confirm', passage: 'confirm', boss: 'confirm', roost: 'confirm', flare: 'confirm',
};

// An offer may name its own mode (a jammed door, a job's act, an event device).
export function interactMode(it) {
  return it.mode || TYPE_MODE[it.type] || (it.need <= INTERACT.INSTANT_MAX ? 'instant' : 'wait');
}

const asMessage = (label) => (typeof label === 'string' ? message(label) : label);

// H7: consult every script offer, retaining the running wait in focus even
// when a nearer offer would otherwise win. Out-of-reach offers never start.
export function scriptOffer(raid, keep) {
  if (!raid.script?.interactables) return null;
  let best = null, nearest = Infinity;
  for (const it of raid.script.interactables(raid)) {
    const d = Math.hypot(it.x - raid.player.x, it.z - raid.player.z);
    if (d > it.r) continue;
    keep(it);
    if (d < nearest) { nearest = d; best = it; }
  }
  return best;
}

// Drop the running wait and clear the progress it showed in the world.
export function dropWait(raid) {
  if (raid.interactRef) raid.interactRef.progress = 0;
  raid.interactKey = null; raid.interactRef = null; raid.interactOffer = null; raid.interactT = 0; raid.interactNeed = 0;
}

function startWait(raid, it) {
  if (raid.interactKey !== it.key) dropWait(raid);
  raid.interactKey = it.key; raid.interactRef = it.st; raid.interactOffer = it; raid.interactNeed = it.need;
}

// One step of a wait in reach. The first step is taken on the press itself.
function tickWait(raid, it, dt) {
  const p = raid.player, t0 = raid.interactT;
  raid.interactOffer = it; raid.interactRef = it.st; raid.interactNeed = it.need;
  // Reinforcements pause while the operator is committed to a wait.
  raid.holding = true;
  raid.interactT += dt;
  if (it.type === 'container' && it.st.locked && t0 <= 0) { raid.noise(it.c.x, it.c.z, searchNoise(it.c, it.st)); raid.sfx('open', it.c.x, it.c.z); }
  if (it.type === 'terminal' && Math.floor(raid.interactT) !== Math.floor(t0)) raid.noise(p.x, p.z, 22);
  if (it.onHold) it.onHold(dt, raid.interactT);
  if (it.type === 'extract' && t0 <= 0) raid.sfx('extract');
}

export function updateInteraction(raid, dt, input) {
  const p = raid.player, down = !!(input && input.interact);
  const pressed = input?.interactPressed ?? (down && !raid.interactDown);
  raid.interactHold = raid.interactDown = down;
  raid.holding = false;
  if (p.dead || p.hidden) { raid.prompt = null; return; }
  const best = raid.findInteract(), found = raid.focusOffer;
  let shown = best, live = false, done = null;
  // The running wait keeps the prompt while it is in reach and allowed.
  if (raid.interactKey) {
    live = !!found && found.ok !== false;
    if (live) {
      shown = found;
      tickWait(raid, found, dt);
      if (raid.interactT >= found.need) done = found;
    } else {
      raid.interactT = raid.interactOffer?.resetOnLeave ? 0 : Math.max(0, raid.interactT - dt);
      if (raid.interactT <= 0) dropWait(raid);
    }
  }
  if (shown?.signature !== raid.pendingPackSwap) raid.pendingPackSwap = null;
  if (raid.confirmKey && (!shown || raid.confirmKey !== shown.key || shown.ok === false)) raid.confirmKey = null;
  if (raid.confirmKey && (raid.confirmT -= dt) <= 0) raid.confirmKey = null;
  if (shown && !live && shown.ok !== false && pressed) {
    const mode = interactMode(shown);
    if (mode === 'instant') done = shown;
    else if (mode === 'wait') {
      startWait(raid, shown);
      tickWait(raid, shown, dt);
      live = true;
      if (raid.interactT >= shown.need) done = shown;
    } else if (raid.confirmKey === shown.key) { raid.confirmKey = null; done = shown; }
    else { raid.confirmKey = shown.key; raid.confirmT = INTERACT.CONFIRM_WINDOW; }
  }
  raid.prompt = shown ? promptFor(raid, shown, live) : raid.interactKey && raid.interactOffer ? promptFor(raid, raid.interactOffer, false, true) : null;
  if (raid.interactRef && raid.interactNeed > 0) raid.interactRef.progress = clamp(raid.interactT / raid.interactNeed, 0, 1);
  if (done) {
    if (raid.interactKey === done.key) dropWait(raid);
    raid.completeInteract(done);
  }
}

// What the HUD draws for an offer: its mode, and how far a wait or a confirmation stands.
function promptFor(raid, it, live, away = false) {
  const mode = interactMode(it), mine = raid.interactKey === it.key, armed = raid.confirmKey === it.key;
  const progress = mine && raid.interactNeed > 0 ? clamp(raid.interactT / raid.interactNeed, 0, 1)
    : armed ? clamp(raid.confirmT / INTERACT.CONFIRM_WINDOW, 0, 1) : 0;
  const label = away ? message('Return to resume: {action}', { action: asMessage(it.label) })
    : armed ? message('Press again to confirm: {action}', { action: asMessage(it.label) })
    : it.subject ? message('{name}: {action}', { name: it.subject, action: asMessage(it.label) }) : it.label;
  return {
    supply: it.type === 'container' ? CONTAINER_SUPPLY[it.c?.kind] : null,
    key: it.key, results: it.results, label, need: it.need, progress, ok: it.ok !== false, type: it.type, want: it.want || 0,
    uids: it.items ? it.items.map((i) => i.uid) : null, ref: it.st,
    confirmSpill: it.type === 'swap' && it.action === 'confirm',
    spillCount: it.type === 'swap' ? it.plan?.left.length : 0,
    mode, waiting: mine && live, reverse: mine && !live, armed,
  };
}

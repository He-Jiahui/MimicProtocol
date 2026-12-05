// Screen placement is independent of which world rules permit a widget (hud-modes.js).
// The sheet slot has no field footprint; its information is reachable through Map, Bag or Pause.
import { nearbyScanMark } from '../sim/contracts.js';
import { t } from '../i18n/index.js';
import { commTarget } from '../sim/route.js';
import { siteTimers } from './site-timers.js';

export const FIELD_SLOTS = {
  'brief': { must: ['hubBar', 'lessonCard'], contextual: ['questPanel', 'routeChip', 'links'] },
  'navigation': { must: ['mapWrap', 'clockRow', 'nightBar', 'zoneChip', 'rangeTargets'], contextual: ['commChip', 'threat'] },
  'command': { must: ['actionBar', 'hudBag', 'touchMenu', 'touchControls', 'deployStrip', 'itemRow'], contextual: ['statusRow'] },
  'signal': { contextual: ['bossBar', 'relay', 'toasts', 'banner', 'threatCaption', 'prompt', 'scanMarkHint'] },
  'telemetry': { 'on-demand': ['meterLive', 'fps'] }, // Player-enabled; still counts against the field budget.
  'counter': { 'on-demand': ['stall'] },
  'sheet': { 'on-demand': ['rangeCard', 'rangeBar', 'credits', 'carry', 'load', 'xpRow', 'camHint'] },
};

export function applyFieldSlots(doc, layout) {
  for (const [slot, groups] of Object.entries(FIELD_SLOTS)) {
    for (const [priority, ids] of Object.entries(groups)) for (const id of ids) {
      const el = doc.getElementById(id);
      if (!el) continue;
      el.dataset.fieldSlot = slot;
      el.dataset.fieldIa = el.hasAttribute?.('data-mode-off') || !layout ? 'hidden' : priority;
    }
  }
}

// The reticle is centered in shoulder view. In tactical view the cursor is free,
// so follow the operator instead. Convert viewport pixels to the zoomed safe HUD.
export function operationFocus(scene, player, width, height, hudRect) {
  const point = [];
  if (scene.cam.shoulder || !scene.toScreen(player.x, (player.fy || 0) + 1.2, player.z, width, height, point)) {
    point[0] = width / 2; point[1] = height / 2;
  }
  return { x: 100 * (point[0] - hudRect.left) / hudRect.width, y: 100 * (point[1] - hudRect.top) / hudRect.height };
}

// Combat scans stay on the skill rail. Only a device that Scan can operate
// now may borrow the field cue. A sweep on a stripped fitting ignores pulse cooldown.
export function scanSubject(raid, offer) {
  const scripted = raid.script?.scanSubject?.(raid);
  if (scripted) return scripted;
  if (offer?.type === 'fitting' && offer.ref?.taken && !offer.ref.sweep && offer.ref.bearing === null && !raid.chapter) return offer.ref.name;
  if (raid.chapter || raid.mode === 'prologue' || raid.player.cd.scan) return null;
  const mark = nearbyScanMark(raid);
  return mark && (mark.kind === 'stack' ? 'Stack mark' : 'Survey mark');
}

// One live task clock, not a scrolling catalogue. A selected route already owns its own clocks.
// A held/complete task with no deadline must not leave an empty frame in play.
export function nextFieldClock(raid) {
  const watched = raid.route?.target;
  // The patients' route ends at the Shelter and already carries the parent escort clock.
  const watchedKind = watched?.kind === 'jobshelter' ? 'job' : watched?.kind;
  let next = null;
  for (const [kind, list] of [['job', raid.jobs?.list], ['event', raid.evts?.list]]) {
    for (const source of list || []) {
      if (!source || source.state === 'hidden' || (watchedKind === kind && watched.id === source.id)) continue;
      for (const clock of siteTimers(raid, kind, source.id)) {
        if (!clock.localWork && clock.seconds > 0 && (!next || clock.seconds < next.clock.seconds)) next = { name: source.name, clock };
      }
    }
  }
  return next;
}

// A followed burst has its clock on the route. After the one-way crossing the
// channel still owns its airtime, but there is no destination the operator can reach.
export function fieldBurstClocks(raid, step = commTarget(raid)) {
  return step && step.key !== raid.route?.target?.key ? siteTimers(raid, 'comm', step.id) : [];
}

// Match the director's gates: a frozen boss/lesson clock or full horde is not an
// incoming group. Keep local floor/trace information, but never ahead of an arrival.
export function fieldPressure(threat, bossActive, context = []) {
  const clocks = threat.zone > 0 && !bossActive && !threat.paused && !threat.lesson && threat.alive < threat.target ? [
    { seconds: threat.nextWave, limit: 3, key: 'Wave within' },
    { seconds: threat.surgeIn, limit: 6, key: 'Surge' },
  ].filter(c => Number.isFinite(c.seconds) && c.seconds < c.limit).sort((a, b) => a.seconds - b.seconds) : [];
  const next = clocks[0];
  return { urgent: !!next, label: next ? `⚠ ${t(next.key)} ${t('{s} s', { s: Math.max(0, Math.ceil(next.seconds)) })}` : context.find(Boolean) || '' };
}

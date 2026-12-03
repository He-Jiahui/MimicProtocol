// Per-mode HUD composition (t377u). Each mode the player can be in gets its own layout and
// information hierarchy, chosen for the decision that mode asks of them (mode-shell's mode
// table), instead of one raid HUD with panels taped on:
//
//   hub       Command Hub hall and the deploy flow: choose preparation or a destination.
//   mainline  a taught raid while its lesson holds the district: read the one current event.
//   explore   free exploration (and a mainline raid after its handoff): choose among
//             opportunities under time and threat.
//   range     the practice range: choose a repeatable setup, tell retry from leaving.
//   annex     the Annex training, the training family's scripted variant: one control at a time.
//   prologue  the story prologue on the crash-site sheet (t390u PR-O1, DESIGN 2.7): follow the
//             one scripted step; nothing else invites.
//
// The mode is read from the world state (hudModeOf), never passed in by a caller, so a mainline
// raid becomes free exploration on the frame its NORMAL TRAFFIC handoff fires. One table below
// owns every per-mode choice: the widget that holds the objective zone, which governed elements
// are shown (the rest get data-mode-off), what is emphasised, how Relay lines and pickups are
// delivered, what the pause sheet holds, the key hint, whether the map and bag open, and pad
// overrides. style.css lays each mode out from #hud[data-mode] and html[data-hud-mode].
// Shared pieces (action bar, prompt, toast lane, cards, pause sheet, scale, focus, pad) stay shared.
import { K } from './pending-keys.js';
import { PAD } from './pad.js';

// Elements the composition switches on or off. Toasts, the banner, the prompt, threat captions and
// the touch sticks are not governed: every mode keeps them (G4 precedence, aim protection).
export const GOVERNED = [
  'hubBar', 'deployStrip', 'lessonCard', 'questPanel', 'rangeCard', 'rangeTargets', 'rangeBar',
  'links', 'routeChip', 'mapWrap', 'clockRow', 'nightBar', 'commChip', 'zoneChip', 'threat', 'bossBar',
  'actionBar', 'xpRow', 'credits', 'carry', 'load', 'itemRow', 'relay', 'scanMarkHint', 'stall', 'touchMenu', 'camHint',
];
const RAID_CORE = ['actionBar', 'itemRow', 'touchMenu', 'camHint'];
const RAID_HINT = '[V] shoulder view · [wheel] zoom · [M] map · [Tab] bag';
const HUB_HINT = '[WASD] walk · [E] talk · [V] view · [Esc] settings';
// The prologue has no map, so its hint does not advertise one.
const PROLOGUE_HINT = '[V] shoulder view · [wheel] zoom · [Tab] bag';
// Relay keys that teach: the mainline lesson lines, the scan lesson, the first deployment's
// terminal line, the Annex steps and the prologue's own lesson lines (comms-delivery: a lesson
// the player needs time to read).
export const TEACH_KEYS = new Set(['mainline', 'lesson', 'terminal', 'annex', 'prologue']);

export const HUD_MODES = {
  hub: {
    id: 'hub', family: 'hub', decision: 'Choose preparation or a destination; know where Back returns.',
    objective: 'hub', show: ['hubBar', 'deployStrip', 'camHint', 'touchMenu'], emphasis: ['deployStrip'], minimap: 'none',
    relay: { teach: false }, toasts: { quietPickups: false },
    pause: { brief: null, radio: 'none', range: false, quit: null, notes: [] },
    map: false, bag: false, hint: HUB_HINT, actions: {}, pad: {},
  },
  mainline: {
    id: 'mainline', family: 'raid', decision: 'Read the one current event and act on it without competing invitations.',
    objective: 'lesson',
    show: [...RAID_CORE, 'lessonCard', 'routeChip', 'links', 'mapWrap', 'clockRow', 'threat', 'bossBar', 'xpRow', 'carry', 'load', 'relay', 'scanMarkHint', 'stall'],
    emphasis: ['lessonCard', 'routeChip', 'relay'], minimap: 'compact',
    relay: { teach: true }, toasts: { quietPickups: true },
    pause: { brief: 'lesson', radio: 'open', range: false, quit: 'Abandon raid', notes: [K.quitLesson, K.quitRaid] },
    map: true, bag: true, hint: K.hintMainline, actions: {}, pad: {},
  },
  explore: {
    id: 'explore', family: 'raid', decision: 'Choose among available opportunities without a mandatory lesson.',
    objective: 'board',
    show: [...RAID_CORE, 'questPanel', 'routeChip', 'links', 'mapWrap', 'clockRow', 'nightBar', 'commChip', 'zoneChip', 'threat', 'bossBar', 'xpRow', 'credits', 'carry', 'load', 'relay', 'scanMarkHint', 'stall'],
    emphasis: ['threat', 'zoneChip', 'carry'], minimap: 'full',
    relay: { teach: false }, toasts: { quietPickups: false },
    pause: { brief: 'run', radio: 'closed', range: false, quit: 'Abandon raid', notes: [K.quitRaid] },
    map: true, bag: true, hint: RAID_HINT, actions: {}, pad: {},
  },
  range: {
    id: 'range', family: 'training', decision: 'Choose a repeatable practice setup; tell retry from leaving.',
    objective: 'range', show: [...RAID_CORE, 'rangeCard', 'rangeTargets', 'rangeBar'],
    emphasis: ['rangeCard', 'rangeTargets'], minimap: 'none',
    relay: { teach: false }, toasts: { quietPickups: false },
    pause: { brief: 'range', radio: 'none', range: true, quit: 'Leave range', notes: [K.rangeQuit] },
    // F (and the pad's Back, the sector-map button elsewhere) repeats the same setup.
    map: false, bag: true, hint: K.bindingRangeHint, actions: { KeyF: 'refreshRange' }, pad: { [PAD.BACK]: 'KeyF' },
  },
  annex: {
    id: 'annex', family: 'training', decision: 'Learn one control at a time with nothing at stake.',
    objective: 'steps',
    show: [...RAID_CORE, 'lessonCard', 'routeChip', 'links', 'mapWrap', 'clockRow', 'zoneChip', 'bossBar', 'xpRow', 'carry', 'load', 'relay', 'scanMarkHint'],
    emphasis: ['lessonCard', 'relay'], minimap: 'compact',
    relay: { teach: true }, toasts: { quietPickups: true },
    pause: { brief: 'steps', radio: 'open', range: false, quit: 'Leave training', notes: [K.annexQuit] },
    map: true, bag: true, hint: RAID_HINT, actions: {}, pad: {},
  },
  // DESIGN 2.7. Shown: the action bar (untaught slots dimmed and locked), the item row, the lesson
  // card, the Relay box, the prompt, toasts, the banner and the edge arrows to markers (the last
  // four are not governed: every mode keeps them). Hidden: the quest panel, route chip, minimap and
  // map (the route is the path; the map would only show mist), clock row, night bar, comm chip,
  // zone chip, threat, credits, deploy strip and range widgets. The bag opens, for the quest items.
  prologue: {
    id: 'prologue', family: 'training', decision: 'Follow the one scripted step; nothing else invites.',
    objective: 'prologue', show: [...RAID_CORE, 'lessonCard', 'relay', 'scanMarkHint'],
    emphasis: ['lessonCard', 'relay'], minimap: 'none',
    relay: { teach: true }, toasts: { quietPickups: true },
    pause: { brief: 'prologue', radio: 'open', range: false, quit: 'Leave prologue', notes: ['Leaving returns to the title. The prologue resumes from your last checkpoint.'] },
    map: false, bag: true, hint: PROLOGUE_HINT, actions: {}, pad: {},
  },
};
export const MODE_IDS = Object.keys(HUD_MODES);

// Which composition the world state asks for. A first deployment and a mainline lesson keep the
// district quiet (raid.quiet); once the handoff fires the same raid is free exploration.
export function hudModeOf(raid) {
  switch (raid?.mode) {
    case 'hub': return 'hub';
    case 'range': return 'range';
    case 'tutorial': return 'annex';
    case 'prologue': return 'prologue';
    case 'chapter': return 'mainline';
    case 'raid': return raid.quiet ? 'mainline' : 'explore';
    default: return null;
  }
}

// Put a composition on the page: the mode on #hud and on <html> (for the sheets outside #hud),
// and each governed element on or off and emphasised or not. Returns the layout.
export function applyHudMode(doc, root, mode) {
  const L = HUD_MODES[mode];
  if (!L) { clearHudMode(doc, root); return null; }
  root.dataset.mode = mode;
  doc.documentElement.dataset.hudMode = mode;
  for (const id of GOVERNED) {
    const el = doc.getElementById(id);
    if (!el) continue;
    el.toggleAttribute('data-mode-off', !L.show.includes(id));
    el.toggleAttribute('data-emph', L.emphasis.includes(id));
  }
  return L;
}
export function clearHudMode(doc, root) {
  delete root.dataset.mode;
  delete doc.documentElement.dataset.hudMode;
}

// How long a Relay line stays up, and whether it is tagged as a lesson. A teaching mode gives a
// lesson line more reading time; chatter and moments keep the ordinary pace. A speaker line
// (raid.say, src/ui/speakers.js) says its own kind: a lesson gets the teaching hold in any mode.
export function relayHold(layout, entry, text) {
  const base = Math.max(4, text.length * 0.055);
  const teach = entry?.kind ? entry.kind === 'lesson' : !!(layout?.relay.teach && entry && TEACH_KEYS.has(entry.key));
  return { seconds: teach ? Math.max(6, text.length * 0.075) : base, teach };
}

// The pad in play: the shared map, with the mode's own buttons on top.
const padMaps = new WeakMap();
export function padMapFor(layout, base) {
  if (!layout) return base;
  if (padMaps.has(layout)) return padMaps.get(layout);
  const out = new Map(base);
  padMaps.set(layout, out);
  for (const [button, code] of Object.entries(layout?.pad || {})) {
    if (code) out.set(Number(button), code); else out.delete(Number(button));
  }
  return out;
}

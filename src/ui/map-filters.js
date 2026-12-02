import { t } from '../i18n/index.js';

// Keep the choices stable as sites are discovered and cleared. A filter never reveals a site.
const types = {
  objective: 'Current objective', extract: 'Extraction', links: 'Linked sites', terminal: 'Intel Terminal', boss: 'Lair gate and fittings', job: 'Field job', event: 'Event', key: 'Key search', door: 'Door you have seen',
  comm: 'Burst comm', pin: 'Your pin', passage: 'Passage', broker: 'Broker',
  nest: 'Nest', shrine: 'Signal Shrine', cache: 'Supply Cache',
  container: 'Marked Host', order: 'Task site', scene: 'Named place', underground: 'Underground entrance',
  lift: 'Lift', tower: 'Tower floors', terrain: 'Stairs and drops', contacts: 'Radar contacts', pickups: 'Ground pickups',
};
const group = { elite: 'order', load: 'boss', cyst: 'boss', roost: 'boss', roofarena: 'boss', fitting: 'boss', guard: 'order', stairgate: 'passage', packet: 'comm', training: 'objective', fight: 'boss', jobbox: 'job', spindle: 'boss', lead: 'key', foundkey: 'key', jobradio: 'job', jobramp: 'job',
  jobshelter: 'job', patients: 'job', cell: 'order' };
const defaults = new Set(['objective', 'extract']);
export const defaultHiddenMarkers = () => new Set(Object.keys(types).filter(key => !defaults.has(key)));
export const markerVisible = (kind, hidden) => Object.hasOwn(types, group[kind] || kind) && !hidden.has(group[kind] || kind);

// Following a site or marking a lesson never reveals the rest of its category.
export function siteVisible(site, hidden, raid) {
  if (raid.chapter && !['training', 'pin', 'tower', 'lift', 'scene', 'underground'].includes(site.kind)) return false;
  const objective = (site.key && site.key === raid.route?.target?.key) ||
    (site.kind === 'event' && raid.mainline?.step === 'lesson' && site.id === raid.mainline.lesson?.id) ||
    (site.kind === 'terminal' && (site.id === raid.approach?.terminal?.id || (!raid.extractUnlocked && site.id === raid.world.dispatch?.id)));
  return markerVisible(site.kind, hidden) || (objective && markerVisible('objective', hidden));
}
const wardFilters = new Set(['objective', 'pin', 'tower', 'lift', 'scene', 'underground', 'terrain', 'contacts', 'pickups']);
export const filterHTML = (hidden, chapter = false) => Object.entries(types).filter(([key]) => !chapter || wardFilters.has(key)).map(([key, label]) =>
  `<label><input type="checkbox" value="${key}"${hidden.has(key) ? '' : ' checked'}>${t(label)}</label>`).join('');

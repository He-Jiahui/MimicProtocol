import { t } from '../i18n/index.js';

// Keep the choices stable as sites are discovered and cleared. A filter never reveals a site.
const types = {
  links: 'Linked sites', extract: 'Extraction', terminal: 'Intel Terminal', boss: 'Lair gate and fittings', job: 'Field job', event: 'Event', key: 'Key search', door: 'Locked door',
  comm: 'Burst comm', pin: 'Your pin', passage: 'Passage', broker: 'Broker',
  nest: 'Nest', shrine: 'Signal Shrine', cache: 'Supply Cache',
  container: 'Marked Host', order: 'Task site', scene: 'Named place', underground: 'Underground entrance',
  lift: 'Lift', tower: 'Tower floors',
};
const group = { elite: 'order', load: 'boss', cyst: 'boss', roost: 'boss', roofarena: 'boss', fitting: 'boss', guard: 'order', stairgate: 'passage', packet: 'comm', training: 'order', fight: 'boss', jobbox: 'job', spindle: 'boss', lead: 'key', foundkey: 'key', jobradio: 'job', jobramp: 'job',
  jobshelter: 'job', patients: 'job', cell: 'order' };
export const markerVisible = (kind, hidden) => !hidden?.has(group[kind] || kind);
export const filterHTML = hidden => Object.entries(types).map(([key, label]) =>
  `<label><input type="checkbox" value="${key}"${hidden.has(key) ? '' : ' checked'}>${t(label)}</label>`).join('');

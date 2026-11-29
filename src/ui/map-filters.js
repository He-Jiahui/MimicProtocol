import { t } from '../i18n/index.js';

// Keep the choices stable as sites are discovered and cleared. A filter never reveals a site.
const types = {
  boss: 'Lair gate and fittings', job: 'Field job', event: 'Event', key: 'Key search', door: 'Locked door',
  comm: 'Burst comm', pin: 'Your pin', extract: 'Extraction', passage: 'Passage', broker: 'Broker',
  nest: 'Nest', shrine: 'Signal Shrine', terminal: 'Intel Terminal', cache: 'Supply Cache',
  container: 'Marked Host', order: 'Task site', scene: 'Named place', underground: 'Underground entrance',
  lift: 'Lift', tower: 'Tower floors',
};
const group = { spindle: 'boss', lead: 'key', foundkey: 'key', jobradio: 'job', jobramp: 'job',
  jobshelter: 'job', patients: 'job', cell: 'order' };
export const markerVisible = (kind, hidden) => !hidden?.has(group[kind] || kind);
export const filterHTML = hidden => Object.entries(types).map(([key, label]) =>
  `<label><input type="checkbox" value="${key}"${hidden.has(key) ? '' : ' checked'}>${t(label)}</label>`).join('');

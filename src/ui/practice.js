import { CLASS_IDS, CLASSES, ITEMS } from '../sim/data.js';
import { t } from '../i18n/index.js';

const numbers = n => Array.from({ length: n }, (_, i) => [i + 1, String(i + 1)]);
const fields = [
  ['classId', 'CLASS', CLASS_IDS.map(id => [id, CLASSES[id].name])],
  ['moving', 'Movement', [[false, 'Stationary'], [true, 'Moving']]],
  ['counter', 'Response', [[false, 'Passive'], [true, 'Counterattacking']]],
  ['mortal', 'Health', [[true, 'Mortal'], [false, 'Unkillable']]],
  ['refresh', 'Refresh', [['manual', 'Manual refresh'], ['auto', 'Refresh on clear']]],
  ['count', 'Targets', numbers(8)], ['level', 'Level', numbers(10)], ['strength', 'Counterattack strength', numbers(5)],
];

export function rangeSummary(session) {
  const s = session.setup;
  return [t(CLASSES[s.classId].name), `${s.count} × ${t('Lv {level}', { level: s.level })}`,
    t(s.moving ? 'Moving' : 'Stationary'), t(s.counter ? 'Counterattacking' : 'Passive'), t(s.mortal ? 'Mortal' : 'Unkillable'),
    `${t('Strength')} ${s.strength}`, t(s.refresh === 'auto' ? 'Refresh on clear' : 'Manual refresh')].join(' · ');
}

export function rangeBonuses(session) {
  const counts = new Map();
  for (const id of session.picks) counts.set(id, (counts.get(id) || 0) + 1);
  return [...counts].map(([id, n]) => `${t(ITEMS[id].name)} ×${n}`).join(', ') || t('none');
}

export function showPracticeSetup(session, apply) {
  const dialog = document.getElementById('rangeSetup');
  const inputs = fields.map(([name, label, rows]) => {
    const options = rows.map(([v, l]) => `<option value="${v}" ${session.setup[name] === v ? 'selected' : ''}>${t(l)}</option>`);
    return `<label>${t(label)} <select name="${name}">${options.join('')}</select></label>`;
  });
  dialog.innerHTML = `<form method="dialog"><h2 id="rangeTitle">${t('Practice range')}</h2>
    <p>${t('Apply to start a fresh group. Chest picks survive refresh and respawn; leaving clears them.')}</p>
    ${inputs.join('')}<div><button type="submit" class="primary">${t('Start / refresh')}</button><button type="button">${t('BACK')}</button></div></form>`;
  const form = dialog.firstElementChild;
  form.onsubmit = event => {
    event.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    dialog.close();
    apply({ ...v, moving: v.moving === 'true', counter: v.counter === 'true', mortal: v.mortal === 'true' });
  };
  form.querySelector('[type=button]').onclick = () => dialog.close();
  dialog.onclose = () => dialog.replaceChildren();
  dialog.showModal();
}

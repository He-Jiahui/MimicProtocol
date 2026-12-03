import { playUiMotion, cancelUiMotion } from './choreography.js';
import { CLASS_IDS, CLASSES, ENEMIES } from '../sim/data.js';
import { PIECES } from '../sim/accessory-data.js';
import { t } from '../i18n/index.js';
import { guideFor, knownMonsters, monsterKinds } from '../sim/bestiary.js';
import { RANGE_CAP } from '../sim/practice.js';
import { icon } from './icons.js';

export const hasDrills = s => s.kinds.some(id => id === 'dummy' || ENEMIES[id].boss);
export const targetNames = s => s.kinds.map(id => t(ENEMIES[id].name)).join(' · ');
export function rangeSummary(session) {
  const s = session.setup;
  if (!hasDrills(s)) return [t(CLASSES[s.classId].name), `${s.count} × ${targetNames(s)}`, t('Field attacks'), t(s.mortal ? 'Mortal' : 'Unkillable'), t(s.refresh === 'auto' ? 'Refresh on clear' : 'Manual refresh')].join(' · ');
  return [t(CLASSES[s.classId].name), `${s.count} × ${t('Lv {level}', { level: s.level })}`,
    t(s.moving ? 'Moving' : 'Stationary'), t(s.counter ? 'Counterattacking' : 'Passive'), t(s.mortal ? 'Mortal' : 'Unkillable'),
    `${t('Strength')} ${s.strength}`, t(s.refresh === 'auto' ? 'Refresh on clear' : 'Manual refresh'), targetNames(s)].join(' · ');
}

export function rangeBonuses(session) {
  const counts=Object.entries(session.current?.player.items ?? session.loadout);
  return [...counts].map(([id, n]) => `${t(PIECES[id].name)} ×${n}`).join(', ') || t('none');
}

const nameOf = id => t(ENEMIES[id].name);
const pick = (key, value, label, selected, art = '') => `<button type="button" data-field="${key}" value="${value}" aria-pressed="${selected}">${art}${label}</button>`;
function choices(s, key, label, pairs) {
  return `<fieldset><legend>${label}</legend><div class="rangeChoices">${pairs.map(([value, word]) => pick(key, value, word, s[key] === value)).join('')}</div></fieldset>`;
}
function numbers(n) { return Array.from({ length: n }, (_, i) => [i + 1, i + 1]); }
function settingsHTML(s) {
  const classes = CLASS_IDS.map(id => pick('classId', id, t(CLASSES[id].name), id === s.classId,
    `<span style="color:${CLASSES[id].css}">${icon(CLASSES[id].skills[0].behavior)}</span>`)).join('');
  return `<fieldset><legend>${t('CLASS')}</legend><div class="rangeClasses">${classes}</div></fieldset>
    <div class="rangePair">${choices(s, 'mortal', t('Health'), [[true, t('Mortal')], [false, t('Unkillable')]])}
    ${choices(s, 'refresh', t('Refresh'), [['manual', t('Manual refresh')], ['auto', t('Refresh on clear')]])}</div>
    <h3>${t('Target drills')}</h3><p>${t('Dummies and boss bodies follow these drills. Other monsters use their field attacks. Level changes dummy health only.')}</p>
    <div class="rangePair">${choices(s, 'moving', t('Movement'), [[false, t('Stationary')], [true, t('Moving')]])}
    ${choices(s, 'counter', t('Response'), [[false, t('Passive')], [true, t('Counterattacking')]])}
    ${choices(s, 'level', t('Level'), numbers(10))}${choices(s, 'strength', t('Counterattack strength'), numbers(5))}</div>`;
}
const portrait = id => icon(`portrait-${id}`);
function entryHTML(known, id) {
  const guide = guideFor(known, id);
  return guide ? `<article class="rangeGuide"><header>${portrait(id)}<div><small>${t('Counter-strategy')}</small><h3>${nameOf(id)}</h3></div></header><p>${t(guide)}</p></article>` : '';
}
function journalHTML(known, setup) {
  const row = id => {
    const title = `<span>${nameOf(id)}</span>`, art = portrait(id);
    const select = setup ? pick('kinds', id, title, setup.kinds.includes(id), art) : '';
    const guide = id === 'dummy' ? '' : `<button type="button" data-guide="${id}" aria-current="${id === known[0]}" aria-label="${t('Read guide: {name}', { name: nameOf(id) })}">${setup ? t('Guide') + ' ›' : art + title + ' ›'}</button>`;
    return `<div class="rangeEntry">${select}${guide}</div>`;
  };
  // Unfiled plates have no action, guide, or name. Use their catalogue numbers so
  // the silhouettes can be told apart without disclosing the field guide.
  const locked = monsterKinds.map((id, i) => known.includes(id) ? '' :
    `<div class="rangeEntry rangeLocked">${portrait(id)}<span>${t('Locked')}</span><small>#${String(i + 1).padStart(2, '0')}</small></div>`).join('');
  return `<p>${t('Encounter a monster in the field to add its guide and practice target.')}</p>
    <div class="rangeJournal"><div><div class="rangeListHead"><h3>${t('Encountered')}</h3><b>${known.length} / ${monsterKinds.length}</b></div>
    <div class="rangeEntries" tabindex="0" role="region" aria-label="${t('Monster bestiary')}">${(setup ? ['dummy', ...known] : known).map(row).join('')}${locked}</div></div>
    <div class="rangeReading" data-ui-mode="Read" aria-live="polite">${entryHTML(known, known[0]) || `<p>${t('No monsters encountered yet.')}</p>`}</div></div>`;
}

export function rangeSetupHTML(session) {
  const s = session.setup;
  return `<form method="dialog"><header><h2 id="rangeTitle">${t('Practice range')}</h2><p>${t('Apply to start a fresh group. Chest picks survive refresh and respawn; leaving clears them.')}</p></header>
    <nav class="rangeNav" aria-label="${t('Practice range')}">${pick('page', 'settings', t('Range settings'), true)}${pick('page', 'journal', t('Monster bestiary'), false)}<a class="vfxEntry" href="?timeline" target="_blank" rel="noopener">${t('Skill timeline')} ↗</a></nav>
    <section data-panel="settings">${settingsHTML(s)}</section><section data-panel="journal" hidden>${journalHTML(session.known, s)}</section>
    <footer><div class="rangeManifest"><label>${t('Group size')}<input name="count" type="number" inputmode="numeric" required min="1" max="${RANGE_CAP}" step="1" value="${s.count}"></label>
    <div><small>${t('Spawn targets')}</small><output data-roster aria-live="polite"></output></div></div>
    <p data-note aria-live="polite"></p><div class="rangeActions"><button type="button" data-back>${t('BACK')}</button><button type="submit" class="primary">${t('Start / refresh')}</button></div></footer></form>`;
}

function readGuide(dialog, known, button) {
  const html = entryHTML(known, button.dataset.guide);
  if (!html) return;
  dialog.querySelector('.rangeReading').innerHTML = html;
  for (const b of dialog.querySelectorAll('[data-guide]')) b.setAttribute('aria-current', String(b === button));
}
function open(dialog) {
  dialog.querySelector('[data-back]').onclick = () => dialog.close();
  // A close event is queued. Its dialog can already host the next visit by the time
  // it arrives (start a group, pause, configure again). Never erase a live visit.
  dialog.onclose = () => {
    if (dialog.open) return; // A new session may already own this native dialog.
    cancelUiMotion(dialog); dialog.onclick = null; dialog.replaceChildren();
  };
  dialog.showModal();
  playUiMotion(dialog, 'panel');
  (dialog.querySelector('[data-field="page"][value="settings"]') || dialog.querySelector('.rangeEntries'))?.focus();
}
export function showBestiary(ids) {
  const dialog = document.getElementById('rangeSetup'), known = knownMonsters(ids);
  dialog.dataset.uiMode = 'Read';
  dialog.innerHTML = `<div class="rangeLibrary"><h2 id="rangeTitle">${t('Monster bestiary')}</h2>${journalHTML(known)}<div class="rangeActions"><button type="button" data-back>${t('BACK')}</button></div></div>`;
  dialog.onclick = e => { const b = e.target.closest('[data-guide]'); if (b) readGuide(dialog, known, b); };
  open(dialog);
}

export function showPracticeSetup(session, apply) {
  const dialog = document.getElementById('rangeSetup');
  const draft = { ...session.setup, kinds: [...session.setup.kinds] };
  dialog.dataset.uiMode = 'Operate';
  dialog.innerHTML = rangeSetupHTML(session);
  const form = dialog.firstElementChild, count = form.elements.count;
  const sync = () => {
    const n = count.valueAsNumber, kinds = draft.kinds;
    const error = !kinds.length ? t('Select at least one spawn target.')
      : !Number.isInteger(n) || n < 1 || n > RANGE_CAP ? t('Enter a whole number from 1 to {max}.', {max: RANGE_CAP})
      : n < kinds.length ? t('Allow at least one place for each selected kind.') : '';
    form.querySelector('[data-roster]').textContent = kinds.map((id, i) => {
      if (error || kinds.length === 1) return nameOf(id);
      return t('{count} × {name}', { count: Math.floor(n / kinds.length) + Number(i < n % kinds.length), name: nameOf(id) });
    }).join(' · ') || t('none');
    form.querySelector('[data-note]').textContent = error || t('Total across all selected kinds, in list order.');
    form.querySelector('[type=submit]').disabled = !!error;
    return !error;
  };
  form.onclick = event => {
    const b = event.target.closest('button');
    if (!b) return;
    const field = b.dataset.field, value = b.value;
    if (b.dataset.guide) { readGuide(dialog, session.known, b); return; }
    if (!field) return;
    if (field === 'page') {
      for (const panel of form.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== value;
    } else if (field === 'kinds') {
      const selected = new Set(draft.kinds);
      if (selected.has(value)) selected.delete(value); else selected.add(value);
      draft.kinds = ['dummy', ...session.known].filter(id => selected.has(id));
      b.setAttribute('aria-pressed', String(selected.has(value))); sync(); return;
    } else {
      draft[field] = typeof draft[field] === 'boolean' ? value === 'true' : typeof draft[field] === 'number' ? Number(value) : value;
    }
    for (const other of form.querySelectorAll(`[data-field="${field}"]`)) other.setAttribute('aria-pressed', String(other === b));
  };
  // The menu pad sends synthetic arrows to the focused control before moving focus.
  count.onkeydown = event => {
    if (event.isTrusted || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault(); if (event.key === 'ArrowLeft') count.stepDown(); else count.stepUp(); sync();
  };
  count.oninput = sync;
  form.onsubmit = e => { e.preventDefault(); if (sync()) { dialog.close(); apply({ ...draft, count: count.valueAsNumber }); } };
  sync(); open(dialog);
}

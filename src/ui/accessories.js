import { t } from '../i18n/index.js';
import { ITEMS, UNIONS, REACH, readout } from '../sim/accessory-data.js';
import { linked, loss } from '../sim/accessory-draft.js';
import { icon } from './icons.js';

// A link has its own picture; keep the two source pieces visible by name on an offer.
export function unionIngredients(id) {
  const u = UNIONS[id];
  return u ? [u.weapon, u.armor].map((part) => t(ITEMS[part].name)).join(' + ') : '';
}

export function accessoryGrid(p, mode = 'hud') {
  const inspected = [];
  const rows = ['weapon', 'armor'].map((cat) => {
    const ids = p.accessoryRows[cat],
      count = ids.filter(Boolean).length,
      label = cat === 'weapon' ? t('Weapon accessories') : t('Armor accessories');
    const slots = Array.from({ length: 6 }, (_, i) => {
      const id = ids[i];
      if (!id) return '<span class="accSlot vacant">·</span>';
      const link = linked(p, id),
        ready = p.ready.find((k) => [UNIONS[k].weapon, UNIONS[k].armor].includes(id));
      const state = link
        ? t('Linked: {name}', { name: t(UNIONS[link].name) })
        : ready
          ? t('Ready: {name}', { name: t(UNIONS[ready].name) })
          : '';
      const effect = t(readout(id, p.items[id]));
      const linkArt = link || ready ? icon(link || ready) + ' ' : '';
      if (mode === 'bag') inspected.push(`<p><b>${t(ITEMS[id].name)} · ${t('Lv {level}', {level: p.items[id]})}</b><br>${t(ITEMS[id].desc)} · ${effect}${state ? ` · ${state}` : ''}</p>`);
      return `<span class="accSlot" title="${t(ITEMS[id].name)} · ${t(ITEMS[id].desc)} · ${effect} · ${state}">${icon(id)}<b>${p.items[id]}</b>${mode === 'hud' ? (link ? ' ↔' : ready ? ` ${t('Ready')}` : '') : `<small>${t(ITEMS[id].name)} ${linkArt}${state}</small>`}</span>`;
    });
    return `<div class="accRow"><strong>${label} ${count}/6${mode === 'draft' && count === 6 ? ` · ${t('Upgrades only')}` : ''}</strong>${slots.join('')}</div>`;
  });
  let recipes = '';
  if (mode === 'bag')
    recipes = `<details data-ui-mode="Read"><summary>${t('Union recipes · both halves Lv 4 or higher')}</summary><div class="readScroll" tabindex="0" role="region" aria-label="${t('Union recipes · both halves Lv 4 or higher')}">${Object.entries(UNIONS)
      .map(
        ([k, u]) =>
          `<p>${icon(k)} <b>${t(u.name)}</b> · ${[u.weapon, u.armor].map((id) => `${icon(id)} ${t(ITEMS[id].name)} (${p.items[id] || 0})${linked(p, id) ? ' ↔ ' + t(UNIONS[linked(p, id)].name) : ''}`).join(' + ')}<br>${t(u.desc)}</p>`,
      )
      .join('')}<p>${t('Reach Collar')} · ${t(REACH[p.classId])}</p></div></details>`;
  const reader = inspected.length ? `<details class="accInspect" data-ui-mode="Read"><summary>${t('Accessories')}</summary><div class="readScroll" tabindex="0" role="region" aria-label="${t('Accessories')}">${inspected.join('')}</div></details>` : '';
  return `<div class="accGrid ${mode}"><small>${t('THIS RAID')}</small>${rows.join('')}${reader}${recipes}</div>`;
}
export function discardControls(p, ids) {
  return ids.length
    ? `<details class="discard" data-ui-mode="Operate"><summary>${t('Discard an accessory')}</summary>${ids.map((id) => `<details><summary>${icon(id)} ${t(ITEMS[id].name)} · ${p.items[id]}</summary><p>${t(loss(p, id))}</p><button data-part="${id}">${t('Confirm discard')}</button><button data-cancel>${t('Cancel')}</button></details>`).join('')}</details>`
    : '';
}

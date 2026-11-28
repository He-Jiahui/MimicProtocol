// The counter, dispatcher and lift all read the same departure preview.
import { DRONES, PACKS, packAllowed, packCells, tierNumeral } from '../sim/data.js';
import { MEDS, ISSUED_MEDS } from '../sim/meds.js';
import { issuePack } from '../sim/loot.js';
import { medCapacity, raidLoadout, hubTutorialActive } from '../sim/profile.js';
import { t, itemName } from '../i18n/index.js';
import { DISTRICTS, cleanItinerary } from '../sim/districts.js';

export function loadoutSummary(p) {
  const { pack, paidMeds, drone } = raidLoadout(p), pk = pack || issuePack();
  const runs = [];
  for (const id of paidMeds) {
    if (runs.at(-1)?.id === id) runs.at(-1).count++;
    else runs.push({ id, count: 1 });
  }
  const parts = [t('{count} issued', { count: ISSUED_MEDS }), ...runs.map(({ id, count }) => t('{count} {kit} paid', { count, kit: t(MEDS[id].label) }))];
  const ready = ISSUED_MEDS + paidMeds.length, cap = medCapacity(p);
  return {
    pack: t('{pack} · {cells} cells', { pack: itemName(pk), cells: packCells(pk) }),
    meds: t('{order} = {ready}/{cap}; {empty} empty.', { order: parts.join(' + '), ready, cap, empty: cap - ready }),
    ready, cap, drone: drone ? t(DRONES[drone].name) : t('none assigned'),
  };
}
// Where the lift is going: the districts named at the Threat Console, or the sector when the
// itinerary is left to Command's draw.
export function itineraryLabel(p) {
  const { first, far } = cleanItinerary(p.itinerary), name = (id) => t(id ? DISTRICTS[id].name : 'Meridian South Sector');
  return far ? t('{first}, then {far}', { first: name(first), far: name(far) }) : name(first);
}
export function liftLabel(p) {
  const { pack, ready, cap, drone } = loadoutSummary(p);
  const label = t('{sector} · Tier {tier} · {pack} · Medkits {ready}/{cap} · Drone: {drone}', {
    sector: itineraryLabel(p), tier: tierNumeral(p.tier), pack, ready, cap, drone,
  });
  return p.packNotice ? `${label} · ${t(p.packNotice)}` : label;
}
export function supplyCounter(p) {
  const guided = hubTutorialActive(p), summary = loadoutSummary(p);
  const packs = Object.entries(PACKS).map(([id, spec]) => {
    const issue = id === 'issue', copies = p.stash.filter((it) => it.kind === 'pack' && it.pack === id);
    const selected = issue ? !p.pack : copies.some((it) => it.uid === p.pack);
    const price = issue ? t('Free issue') : spec.cash ? `${spec.cash}¤` : t('Find in Tier III and extract');
    const buy = spec.cash ? `<button class="small" data-act="buypack" data-id="${id}" ${!guided && packAllowed(id, p.tierUnlocked) && p.cash >= spec.cash ? '' : 'disabled'}>${t('Buy one')}</button>` : '';
    return `<div class="supplyRow"><b>${t(spec.name)}</b><small>${spec.w}×${spec.h} · ${t('Tier {tier}', { tier: tierNumeral(spec.tier) })} · ${price} · ${t('{count} owned', { count: copies.length })}</small>
      <div>${buy}<button class="small" data-act="pack" data-uid="${copies[0]?.uid || ''}" ${selected || !packAllowed(id, p.tier) || (!issue && !copies.length) ? 'disabled' : ''}>${t(selected ? 'deploying' : 'Take on next deployment')}</button></div></div>`;
  }).join('');
  const kits = Object.entries(MEDS).map(([id, spec]) => {
    const stock = p.medStock[id] || 0, count = p.medOrder.filter((q) => q === id).length;
    return `<div class="supplyRow"><b>${t(spec.name)}</b><small>${t('{count} in stock', { count: stock })} · ${t('{count} ordered', { count })}</small>
      <div><button class="small" data-act="buymed" data-id="${id}" ${guided || p.cash < spec.cash ? 'disabled' : ''}>${t('Buy one')} · ${spec.cash}¤</button>
      <button class="small" data-act="order" data-id="${id}" data-i="1" ${count < stock && summary.ready < summary.cap ? '' : 'disabled'}>${t('Pack +1')}</button>
      <button class="small" data-act="order" data-id="${id}" data-i="-1" ${count ? '' : 'disabled'}>${t('Pack −1')}</button></div></div>`;
  }).join('');
  return `${guided ? `<p>${t('Purchases open after the training checklist.')}</p>` : ''}${packs}
    <h3 class="sub">${t('Medical stock')}</h3><p>${t('Two Standards are issued each raid. Bought doses stay here until deployed. All deployed kits expire at raid end, even on extraction; no resale, refund or drone recovery.')}</p>
    <p>${summary.meds}</p>${kits}`;
}

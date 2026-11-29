// The Quartermaster's COUNTER sells; the Threat Console's DEPLOYMENT assigns and previews.
// Both, and the walk-on lift, read the same departure preview.
import { CLASSES, CARRY_FREE_KG, DRONES, PACKS, QUICK_CARGO, packAllowed, packCells, tierNumeral } from '../sim/data.js';
import { MEDS, ISSUED_MEDS } from '../sim/meds.js';
import { gearStats, issuePack } from '../sim/loot.js';
import { loadKg, speedMul } from '../sim/pack.js';
import { medCapacity, raidLoadout, hubTutorialActive, deployedDrone, deployment } from '../sim/profile.js';
import { icon } from './icons.js';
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
// The COUNTER: every ware the Quartermaster already prices in Cash. A bought pack is a stash
// copy, a dose joins medical stock, a drone joins the bay; none of it is put on the next
// deployment here. Free and found packs are listed for reference with no price to pay.
export function counterWares(p) {
  const guided = hubTutorialActive(p);
  const row = (art, name, facts, buttons = '') => `<div class="supplyRow ware"><b>${icon(art)}${name}</b><small>${facts}</small>${buttons ? `<div>${buttons}</div>` : ''}</div>`;
  const packs = Object.entries(PACKS).map(([id, spec]) => {
    const owned = p.stash.filter((it) => it.kind === 'pack' && it.pack === id).length;
    const price = id === 'issue' ? t('Free issue') : spec.cash ? `${spec.cash}¤` : t('Find in Tier III and extract');
    const open = packAllowed(id, p.tierUnlocked);
    const facts = `${spec.w}×${spec.h} · ${t('Tier {tier}', { tier: tierNumeral(spec.tier) })} · ${price}${id === 'issue' ? '' : ` · ${t('{count} owned', { count: owned })}`}${spec.cash && !open ? ` · ${t('Unlock Tier II to buy')}` : ''}`;
    return row('pack', t(spec.name), facts, spec.cash ? `<button class="small" data-act="buypack" data-id="${id}" ${!guided && open && p.cash >= spec.cash ? '' : 'disabled'}>${t('Buy one')} · ${spec.cash}¤</button>` : '');
  }).join('');
  const kits = Object.entries(MEDS).map(([id, spec]) => row('medkit', t(spec.name), t('{count} in stock', { count: p.medStock[id] || 0 }),
    `<button class="small" data-act="buymed" data-id="${id}" ${guided || p.cash < spec.cash ? 'disabled' : ''}>${t('Buy one')} · ${spec.cash}¤</button>`)).join('');
  const drones = Object.entries(DRONES).map(([id, D]) => row('drone_' + id, t(D.name), `${t('Bay {w}x{h} · returns up to {credits} Credits', { w: D.w, h: D.h, credits: D.credits })} · ${t('{count} owned', { count: p.drones?.[id] || 0 })}`,
    `<button class="small" data-act="buydrone" data-id="${id}" ${!guided && p.cash >= D.cash ? '' : 'disabled'}>${t('BUY')} ${D.cash}¤</button>`)).join('');
  return `${guided ? `<p>${t('Purchases open after the training checklist.')}</p>` : ''}
    <div class="empty">${t('Packs go to the stash, doses to medical stock, drones to the bay. Choose what leaves at the Threat Console.')}</div>
    <h3 class="sub">${t('Field pack')}</h3>${packs}
    <h3 class="sub">${t('Medical stock')}</h3><p>${t('Two Standards are issued each raid. Bought doses stay here until deployed. All deployed kits expire at raid end, even on extraction; no resale, refund or drone recovery.')}</p>${kits}
    <h3 class="sub">${t('Insurance drone')}</h3>${drones}`;
}

// The Threat Console's Raid loadout: which pack, which paid doses and which drone leave with
// the operator. Nothing here costs Cash; stock is spent only when a raid starts.
export function deploymentChoices(p) {
  const summary = loadoutSummary(p), on = deployedDrone(p);
  const packs = Object.entries(PACKS).map(([id, spec]) => {
    const issue = id === 'issue', copies = p.stash.filter((it) => it.kind === 'pack' && it.pack === id);
    const selected = issue ? !p.pack : copies.some((it) => it.uid === p.pack);
    const facts = `${spec.w}×${spec.h} · ${t('Tier {tier}', { tier: tierNumeral(spec.tier) })} · ${issue ? t('Free issue') : t('{count} owned', { count: copies.length })}`;
    return `<div class="supplyRow${selected ? ' on' : ''}"><b>${t(spec.name)}</b><small>${facts}</small>
      <div><button class="small" data-act="pack" data-uid="${issue ? '' : copies[0]?.uid || ''}" ${selected || !packAllowed(id, p.tier) || (!issue && !copies.length) ? 'disabled' : ''}>${t(selected ? 'deploying' : 'Take on next deployment')}</button></div></div>`;
  }).join('');
  const stocked = Object.entries(MEDS).filter(([id]) => p.medStock[id] > 0 || p.medOrder.includes(id));
  const kits = stocked.map(([id, spec]) => {
    const stock = p.medStock[id] || 0, count = p.medOrder.filter((q) => q === id).length;
    return `<div class="supplyRow"><b>${t(spec.name)}</b><small>${t('{count} in stock', { count: stock })} · ${t('{count} ordered', { count })}</small>
      <div><button class="small" data-act="order" data-id="${id}" data-i="1" ${count < stock && summary.ready < summary.cap ? '' : 'disabled'}>${t('Pack +1')}</button>
      <button class="small" data-act="order" data-id="${id}" data-i="-1" ${count ? '' : 'disabled'}>${t('Pack −1')}</button></div></div>`;
  }).join('') || `<div class="empty">${t('No paid doses in stock. The Quartermaster sells them at the COUNTER.')}</div>`;
  const drones = Object.entries(DRONES).filter(([id]) => p.drones?.[id] > 0).map(([id, D]) => `<div class="drone${on === id ? ' sel' : ''}"><div><b>${icon('drone_' + id)}${t(D.name)}</b> ×${p.drones[id]}<small>${t('Bay {w}x{h} · returns up to {credits} Credits', { w: D.w, h: D.h, credits: D.credits })}</small></div>
      <span><button class="small" data-act="drone" data-id="${on === id ? '' : id}">${t(on === id ? 'UNASSIGN' : 'ASSIGN')}</button></span></div>`).join('')
    || `<div class="empty">${t('No insurance drone in stock. The Quartermaster sells them at the COUNTER.')}</div>`;
  return `${packs}${p.packNotice ? `<p>${t(p.packNotice)}</p>` : ''}
    <h3 class="sub">${t('Medical stock')}</h3><p>${summary.meds}</p>${kits}
    <h3 class="sub">${t('Insurance drone')}</h3>${drones}
    <div class="empty" style="margin-top:6px">${t('One drone per deployment. If you die it lifts what fits its bay and is spent; after an extraction it comes back unused.')}</div>`;
}

// What the operator carries off the lift, read the way the raid builds its bag at insertion:
// the assigned pack (or the Issue pack) with empty cargo, the two issued Standards and then
// each ordered paid dose in the pockets, an empty quick bar and no run items. Weight and pace
// use the raid's own carry rules. A preview only: it moves no stock and packs no stash loot.
export function departureBag(p) {
  const { pack, paidMeds } = raidLoadout(p), cap = medCapacity(p);
  const pk = pack && packAllowed(pack.pack, p.tier) ? pack : issuePack();
  const doses = [...Array(ISSUED_MEDS).fill('standard'), ...paidMeds.slice(0, Math.max(0, cap - ISSUED_MEDS))];
  const pockets = doses.map((id, i) => ({ uid: `departure-med${i}`, kind: 'med', name: MEDS[id].name, quality: id }));
  while (pockets.length < cap) pockets.push(null);
  const g = gearStats(p.equipped), free = CARRY_FREE_KG + (deployment(p).training.freeKg || 0) + (g.aspects.includes('loadbearer') ? 4 : 0);
  const kg = loadKg(pk, [], pockets), loadMul = speedMul(kg, free);
  return { pack: pk, pockets, quick: QUICK_CARGO, kg, loadMul, speed: CLASSES[p.classId].speed * (1 + g.move / 100) * loadMul };
}

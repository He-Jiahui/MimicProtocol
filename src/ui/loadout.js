// The Quartermaster's COUNTER sells into the stash; the Armory fits bags and drones; the Threat
// Console's DEPLOYMENT orders doses and previews.
// Both, and the walk-on lift, read the same departure preview.
import { CLASSES, CARRY_FREE_KG, DRONES, PACKS, QUICK_CARGO, RARITY, packAllowed, packCells, tierNumeral } from '../sim/data.js';
import { MEDS, ISSUED_MEDS } from '../sim/meds.js';
import { gearStats, issuePack } from '../sim/loot.js';
import { loadKg, speedMul } from '../sim/pack.js';
import { medCapacity, medStock, raidLoadout, hubTutorialActive, deployedDrone, deployment } from '../sim/profile.js';
import { ownedCount } from '../sim/items.js';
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
// The COUNTER: every ware the Quartermaster prices in Cash. Each purchase is one warehouse item
// in the stash, whatever its kind; nothing bought is fitted or ordered here. Free and found packs
// are listed for reference with no price to pay.
export function counterWares(p) {
  const guided = hubTutorialActive(p);
  const row = (art, name, facts, buttons = '', col = '') => `<div class="supplyRow ware"><b${col ? ` style="color:${col}"` : ''}>${icon(art)}${name}</b><small>${facts}</small>${buttons ? `<div>${buttons}</div>` : ''}</div>`;
  const packs = Object.entries(PACKS).map(([id, spec]) => {
    const owned = ownedCount(p, 'pack', id);
    const price = id === 'issue' ? t('Free issue') : spec.cash ? `${spec.cash}¤` : t('Find in Tier III and extract');
    const open = packAllowed(id, p.tierUnlocked);
    const facts = `${spec.w}×${spec.h} · ${t('Tier {tier}', { tier: tierNumeral(spec.tier) })} · ${price}${id === 'issue' ? '' : ` · ${t('{count} owned', { count: owned })}`}${spec.cash && !open ? ` · ${t('Unlock Tier II to buy')}` : ''}`;
    return row('pack', t(spec.name), facts, spec.cash ? `<button class="small" data-act="buypack" data-id="${id}" ${!guided && open && p.cash >= spec.cash ? '' : 'disabled'}>${t('Buy one')} · ${spec.cash}¤</button>` : '');
  }).join('');
  const stock = medStock(p);
  const kits = Object.entries(MEDS).map(([id, spec]) => row('medkit', t(spec.name), t('{count} in stock', { count: stock[id] || 0 }),
    `<button class="small" data-act="buymed" data-id="${id}" ${guided || p.cash < spec.cash ? 'disabled' : ''}>${t('Buy one')} · ${spec.cash}¤</button>`, RARITY[spec.rarity].css)).join('');
  const drones = Object.entries(DRONES).map(([id, D]) => row('drone_' + id, t(D.name), `${t('Bay {w}x{h} · returns up to {credits} Credits', { w: D.w, h: D.h, credits: D.credits })} · ${t('{count} owned', { count: ownedCount(p, 'drone', id) })}`,
    `<button class="small" data-act="buydrone" data-id="${id}" ${!guided && p.cash >= D.cash ? '' : 'disabled'}>${t('BUY')} ${D.cash}¤</button>`)).join('');
  return `${guided ? `<p>${t('Purchases open after the training checklist.')}</p>` : ''}
    <div class="empty">${t('Every purchase goes to the stash as an item. Fit packs and drones at the Armory.')}</div>
    <h3 class="sub">${t('Field pack')}</h3>${packs}
    <h3 class="sub">${t('Medical stock')}</h3><p>${t('Two Standards are issued each raid. Bought doses stay here until deployed. All deployed kits expire at raid end, even on extraction; no resale, refund or drone recovery.')}</p>${kits}
    <h3 class="sub">${t('Insurance drone')}</h3>${drones}`;
}

// The Threat Console's Raid loadout, kept as it was until deployment moves to the lift: the
// fitted bag and drone are shown, not chosen (they are equipment, fitted at the Armory), and
// the paid doses ordered from the stash's medkits. Nothing here costs Cash; stock is spent
// only when a raid starts.
export function deploymentChoices(p) {
  const summary = loadoutSummary(p), on = deployedDrone(p), stock = medStock(p);
  const fitted = `<div class="supplyRow on"><b>${icon('pack')}${summary.pack}</b><small>${t('Fit packs and drones at the Armory.')}</small></div>`;
  const stocked = Object.entries(MEDS).filter(([id]) => stock[id] > 0 || p.medOrder.includes(id));
  const kits = stocked.map(([id, spec]) => {
    const have = stock[id] || 0, count = p.medOrder.filter((q) => q === id).length;
    return `<div class="supplyRow"><b style="color:${RARITY[spec.rarity].css}">${t(spec.name)}</b><small>${t('{count} in stock', { count: have })} · ${t('{count} ordered', { count })}</small>
      <div><button class="small" data-act="order" data-id="${id}" data-i="1" ${count < have && summary.ready < summary.cap ? '' : 'disabled'}>${t('Pack +1')}</button>
      <button class="small" data-act="order" data-id="${id}" data-i="-1" ${count ? '' : 'disabled'}>${t('Pack −1')}</button></div></div>`;
  }).join('') || `<div class="empty">${t('No paid doses in stock. The Quartermaster sells them at the COUNTER.')}</div>`;
  const D = on && DRONES[on];
  const drone = D ? `<div class="drone sel"><div><b>${icon('drone_' + on)}${t(D.name)}</b><small>${t('Bay {w}x{h} · returns up to {credits} Credits', { w: D.w, h: D.h, credits: D.credits })}</small></div></div>`
    : `<div class="empty">${t(ownedCount(p, 'drone', 'courier') + ownedCount(p, 'drone', 'hauler') ? 'none assigned' : 'No insurance drone in stock. The Quartermaster sells them at the COUNTER.')}</div>`;
  return `${fitted}${p.packNotice ? `<p>${t(p.packNotice)}</p>` : ''}
    <h3 class="sub">${t('Medical stock')}</h3><p>${summary.meds}</p>${kits}
    <h3 class="sub">${t('Insurance drone')}</h3>${drone}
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

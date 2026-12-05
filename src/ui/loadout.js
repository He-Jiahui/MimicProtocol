// The Quartermaster's COUNTER sells into the stash; the Armory fits bags and drones; the
// Deployment Lift holds every deployment step (route, loadout, missions, summary) and reads the
// same departure preview as its walk-on prompt.
import { chapterMode } from '../sim/chapter-track.js';
import { CLASSES, CARRY_FREE_KG, DRONES, PACKS, RARITY, packAllowed, packCells, tierNumeral } from '../sim/data.js';
import { MEDS, ISSUED_MEDS } from '../sim/meds.js';
import { gearStats, issuePack } from '../sim/loot.js';
import { loadKg, speedMul } from '../sim/pack.js';
import { departureProfile, medCapacity, medStock, raidLoadout, hubTutorialActive, deployment } from '../sim/profile.js';
import { ownedCount } from '../sim/items.js';
import { stationEntry } from './short-sheet.js';
import { icon, itemArt } from './icons.js';
import { t, itemName } from '../i18n/index.js';
import { DISTRICTS, cleanItinerary } from '../sim/districts.js';

export function loadoutSummary(p) {
  const { pack, paidMeds, drone } = raidLoadout(p, chapterMode(p) === 'mainline' ? 1 : p.tier), pk = pack || issuePack();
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
// Where the lift is going: the districts named on the Deployment Lift, or the sector when the
// itinerary is left to Command's draw.
export function itineraryLabel(p) {
  const { first, far } = cleanItinerary(p.itinerary), name = (id) => t(id ? DISTRICTS[id].name : 'Meridian South Sector');
  return far ? t('{first}, then {far}', { first: name(first), far: name(far) }) : name(first);
}
export function liftLabel(profile) {
  const p = hubTutorialActive(profile) ? departureProfile(profile) : profile;
  const { pack, ready, cap, drone } = loadoutSummary(p);
  const story = chapterMode(p) === 'mainline';
  const label = t('{sector} · Tier {tier} · {pack} · Medkits {ready}/{cap} · Drone: {drone}', {
    sector: story ? t('Spindle Ward') : itineraryLabel(p), tier: tierNumeral(story ? 1 : p.tier), pack, ready, cap, drone,
  });
  return p.packNotice ? `${label} · ${t(p.packNotice)}` : label;
}
// The COUNTER: every ware the Quartermaster prices in Cash. Each purchase is one warehouse item
// in the stash, whatever its kind; nothing bought is fitted or ordered here. Free and found packs
// are listed for reference with no price to pay. The Deployment Lift shows the same rows under
// its loadout steps for a quick buy: one purchase flow, one item system.
const wareRow = (art, name, facts, buttons = '', col = '', price = null, key = art) => price !== null ? stationEntry(name, price, `<p>${facts}</p>${buttons}`, key) : `<div class="supplyRow ware"><b${col ? ` style="color:${col}"` : ''}>${icon(art)}${name}</b><small>${facts}</small>${buttons ? `<div>${buttons}</div>` : ''}</div>`;
export function packWares(p, compact = false) {
  const guided = hubTutorialActive(p);
  return Object.entries(PACKS).map(([id, spec]) => {
    const owned = ownedCount(p, 'pack', id);
    const price = id === 'issue' ? t('Free issue') : spec.cash ? `${spec.cash}¤` : t('Find in Tier III and extract');
    const open = packAllowed(id, p.tierUnlocked);
    const facts = `${spec.w}×${spec.h} · ${t('Tier {tier}', { tier: tierNumeral(spec.tier) })} · ${price}${id === 'issue' ? '' : ` · ${t('{count} owned', { count: owned })}`}${spec.cash && !open ? ` · ${t('Unlock Tier II to buy')}` : ''}`;
    return wareRow(itemArt({ kind: 'pack', pack: id }), t(spec.name), facts, spec.cash ? `<button class="small" data-act="buypack" data-id="${id}" ${!guided && open && p.cash >= spec.cash ? '' : 'disabled'}>${t('Buy one')} · ${spec.cash}¤</button>` : '', '', compact ? price : null, `pack-${id}`);
  }).join('');
}
export function medWares(p, compact = false) {
  const guided = hubTutorialActive(p), stock = medStock(p);
  return Object.entries(MEDS).map(([id, spec]) => wareRow(itemArt({ kind: 'med', quality: id }), t(spec.name), t('{count} in stock', { count: stock[id] || 0 }),
    `<button class="small" data-act="buymed" data-id="${id}" ${guided || p.cash < spec.cash ? 'disabled' : ''}>${t('Buy one')} · ${spec.cash}¤</button>`, RARITY[spec.rarity].css, compact ? `${spec.cash}¤` : null, `med-${id}`)).join('');
}
export function droneWares(p, compact = false) {
  const guided = hubTutorialActive(p);
  return Object.entries(DRONES).map(([id, D]) => wareRow('drone_' + id, t(D.name), `${t('Bay {w}x{h} · returns up to {credits} Credits', { w: D.w, h: D.h, credits: D.credits })} · ${t('{count} owned', { count: ownedCount(p, 'drone', id) })}`,
    `<button class="small" data-act="buydrone" data-id="${id}" ${!guided && p.cash >= D.cash ? '' : 'disabled'}>${t('BUY')} ${D.cash}¤</button>`, '', compact ? `${D.cash}¤` : null, `drone-${id}`)).join('');
}
export function trainingCounterNotice(p) {
  if (!hubTutorialActive(p)) return '';
  if (!p.tutorial.workshopEntry) return `<p>${t('Leave training at Relay to use the counter.')}</p>`;
  return `<p>${t('Leave training to restore your original kit and shop with your own Cash.')}</p><button data-act="endTraining">${t('Leave training checklist')}</button>`;
}
export function counterWares(p, compact = false) {
  if (compact) {
    const terms = `${trainingCounterNotice(p)}<p>${t('Every purchase goes to the stash as an item. Fit packs and drones at the Armory.')}</p><p>${t('Two Standards are issued each raid. Bought doses stay here until deployed. All deployed kits expire at raid end, even on extraction; no resale, refund or drone recovery.')}</p>`;
    return `${stationEntry(t('COUNTER'), t('Medical stock'), terms, 'terms')}<h3>${t('Field pack')}</h3>${packWares(p, true)}<h3>${t('Medical stock')}</h3>${medWares(p, true)}<h3>${t('Insurance drone')}</h3>${droneWares(p, true)}`;
  }
  return `${trainingCounterNotice(p)}
    <div class="empty">${t('Every purchase goes to the stash as an item. Fit packs and drones at the Armory.')}</div>
    <h3 class="sub">${t('Field pack')}</h3>${packWares(p)}
    <h3 class="sub">${t('Medical stock')}</h3><p>${t('Two Standards are issued each raid. Bought doses stay here until deployed. All deployed kits expire at raid end, even on extraction; no resale, refund or drone recovery.')}</p>${medWares(p)}
    <h3 class="sub">${t('Insurance drone')}</h3>${droneWares(p)}`;
}

// The paid doses ordered from the stash's medkits into the pockets, by quality colour, on the
// lift's BACKPACK step. Nothing here costs Cash; stock is spent only when a raid starts.
export function medOrderRows(p) {
  const summary = loadoutSummary(p), stock = medStock(p);
  const stocked = Object.entries(MEDS).filter(([id]) => stock[id] > 0 || p.medOrder.includes(id));
  return stocked.map(([id, spec]) => {
    const have = stock[id] || 0, count = p.medOrder.filter((q) => q === id).length, col = RARITY[spec.rarity].css;
    const pips = Array.from({ length: have }, (_, k) => `<i class="${k < count ? 'on' : ''}"></i>`).join('');
    return `<div class="supplyRow medOrder" style="--rar:${col}"><b style="color:${col}">${icon(itemArt({ kind: 'med', quality: id }))}${t(spec.name)}</b><small>${t('{count} in stock', { count: have })} · ${t('{count} ordered', { count })}</small>
      <span class="medPips" aria-hidden="true">${pips}</span>
      <div><button class="small" data-act="order" data-id="${id}" data-i="1" ${count < have && summary.ready < summary.cap ? '' : 'disabled'}>${t('Pack +1')}</button>
      <button class="small" data-act="order" data-id="${id}" data-i="-1" ${count ? '' : 'disabled'}>${t('Pack −1')}</button></div></div>`;
  }).join('') || `<div class="empty">${t('No paid doses in stock. The Quartermaster sells them at the COUNTER.')}</div>`;
}

// What the operator carries off the lift, read the way the raid builds its bag at insertion:
// the assigned pack (or the Issue pack) with empty cargo, the two issued Standards and then
// each ordered paid dose in the pockets, and no run items. Weight and pace
// use the raid's own carry rules. A preview only: it moves no stock and packs no stash loot.
export function departureBag(p) {
  const { pack, paidMeds } = raidLoadout(p, chapterMode(p) === 'mainline' ? 1 : p.tier), cap = medCapacity(p);
  const pk = pack || issuePack();
  const doses = [...Array(ISSUED_MEDS).fill('standard'), ...paidMeds.slice(0, Math.max(0, cap - ISSUED_MEDS))];
  const pockets = doses.map((id, i) => ({ uid: `departure-med${i}`, kind: 'med', name: MEDS[id].name, quality: id }));
  while (pockets.length < cap) pockets.push(null);
  const g = gearStats(p.equipped), free = CARRY_FREE_KG + (deployment(p).training.freeKg || 0) + (g.aspects.includes('loadbearer') ? 4 : 0);
  const kg = loadKg(pk, [], pockets), loadMul = speedMul(kg, free);
  return { pack: pk, pockets, kg, loadMul, speed: CLASSES[p.classId].speed * (1 + g.move / 100) * loadMul };
}

import { message } from '../i18n/index.js';
import { RARITY } from './data.js';
import { ITEMS, ITEM_IDS, UNIONS, REACH, readout } from './accessory-data.js';

export const ROW_SIZE = 6;
export const owned = (p, cat) => Object.keys(p.items).filter((id) => ITEMS[id]?.category === cat);
export const legal = (p, id) => !!ITEMS[id] && (!!p.items[id] || owned(p, ITEMS[id].category).length < ROW_SIZE);
export const linked = (p, id) => p.links.find((k) => UNIONS[k].weapon === id || UNIONS[k].armor === id);
export const ready = (p, k) => {
  const u = UNIONS[k];
  return !!u && [u.weapon, u.armor].every((id) => p.items[id] >= 4 && !linked(p, id));
};
export function syncReady(p) {
  const eligible = Object.keys(UNIONS).filter((k) => ready(p, k));
  p.ready = [...p.ready.filter((k) => eligible.includes(k)), ...eligible.filter((k) => !p.ready.includes(k))];
}
export function fuse(r, k) {
  if (!ready(r.player, k)) return false;
  r.player.links.push(k);
  if (k === 'residual_grid') r.acc.charges[k] = {};
  syncReady(r.player);
  r.player.accessoryRevision++;
  r.toast(message('Linked: {name}', { name: message(UNIONS[k].name) }), '#a9ffdb', k);
  return true;
}
export function grade(rng, q, floor) {
  return [0, 1, 3][rng.weighted([floor < 1 ? 70 : 0, floor < 3 ? 25 * q : 0, 5 * q ** 1.5])];
}
const partner = (p, id) =>
  Object.values(UNIONS)
    .filter((u) => u.weapon === id || u.armor === id)
    .map((u) => (u.weapon === id ? u.armor : u.weapon))
    .find((k) => p.items[k] && !linked(p, k) && !linked(p, id));
function roll(r, pool, cat) {
  const rng = r.rLoot,
    p = r.player;
  if (cat) pool = pool.filter((id) => ITEMS[id].category === cat);
  if (!pool.length) return null;
  const have = pool.filter((id) => p.items[id]),
    fresh = pool.filter((id) => !p.items[id]);
  const list = !fresh.length || (have.length && rng.chance(0.5)) ? have : fresh;
  return list[rng.weighted(list.map((id) => (partner(p, id) ? 2 : 1)))];
}
export function baseOffers(r, d, cats, exclude = []) {
  const pool = ITEM_IDS.filter((id) => legal(r.player, id) && !exclude.includes(id));
  const out = [];
  for (const cat of cats) {
    const id = roll(r, pool, cat) || roll(r, pool);
    if (!id) break;
    pool.splice(pool.indexOf(id), 1);
    out.push({ id, grade: grade(r.rLoot, d.q, d.floor) });
  }
  return out;
}
export const stipend = (d) => Math.min(d.price ?? Infinity, d.level ? 25 : 60);
export function cacheTerms(credits, cost, count) {
  return {
    canBuy: credits >= cost && count > 0,
    label: !count
      ? message('Supply Cache: no legal choice; no charge')
      : credits < cost
        ? message('Supply Cache: {cost} Credits (not enough)', { cost })
        : count < 2
          ? message('Supply Cache: {cost} Credits · one accessory or {refund} Credits', { cost, refund: stipend({ price: cost }) })
          : message('Supply Cache: {cost} Credits · choose one of two accessories', { cost }),
  };
}
export const optionsLeft = (p) => ITEM_IDS.filter((id) => legal(p, id)).length + p.ready.length;
export function openDraft(r, d) {
  const p = r.player;
  const draft = {
    ...d,
    offers: baseOffers(
      r,
      d,
      Array.from({ length: d.width }, (_, i) => ['weapon', 'armor'][i]),
    ),
    links: p.ready.slice(0, 2),
  };
  if (!draft.offers.length && !draft.links.length) {
    p.credits += stipend(d);
    return;
  }
  p.bagDiscarded = false;
  showDraft(r, draft);
}
function showDraft(r, d) {
  const p = r.player,
    cards = {};
  d.offers = d.offers.filter((o) => legal(p, o.id));
  for (const { id, grade: g } of d.offers) {
    const gain = g === 3 ? 2 : 1,
      mate = partner(p, id);
    const effect = id === 'reach_collar' ? message(REACH[p.classId]) : message(ITEMS[id].desc);
    cards[id] = {
      name: ITEMS[id].name,
      slug: id,
      category: ITEMS[id].category,
      amount: readout(id, (p.items[id] || 0) + gain),
      tag: message('{grade} · Lv {from} → {to}', {
        grade: message(g === 0 ? 'Standard' : RARITY[g].name),
        from: p.items[id] || 0,
        to: (p.items[id] || 0) + gain,
      }),
      desc: mate ? message('{effect} · Links with {name}', { effect, name: message(ITEMS[mate].name) }) : effect,
      col: RARITY[g].css,
    };
  }
  d.links = d.links.filter((k) => ready(p, k));
  for (const k of d.links) cards[k] = { ...UNIONS[k], union: k, tag: 'Union · spends this pick' };
  if (Object.keys(cards).length < d.width) cards.stipend = { name: 'Field Stipend', desc: message('{n} Credits', { n: stipend(d) }) };
  r.offerChoice(
    d.title,
    Object.keys(cards),
    (id) => {
      if (id === 'stipend') p.credits += stipend(d);
      else if (UNIONS[id]) {
        if (!fuse(r, id)) return showDraft(r, d);
      } else if (!r.giveItem(id, false, d.offers.find((o) => o.id === id).grade === 3 ? 2 : 1)) return showDraft(r, d);
      p.ready = [...p.ready.filter((k) => !d.links.includes(k)), ...p.ready.filter((k) => d.links.includes(k))];
    },
    cards,
  );
  Object.assign(r.choice, { draft: d, preview: REACH[p.classId] });
}
export function discardDraft(r, id) {
  const d = r.choice?.draft,
    p = r.player;
  if (!d || d.discarded || !p.items[id]) return false;
  const cat = ITEMS[id].category;
  r.removeItem(id);
  d.discarded = id;
  const preserved = d.offers.filter((o) => ITEMS[o.id].category !== cat);
  const count = Math.max(1, d.offers.length - preserved.length);
  const fresh = baseOffers(r, d, Array(count).fill(cat), [id, ...preserved.map((o) => o.id)]);
  let at = 0;
  d.offers = d.offers
    .map((o) => (ITEMS[o.id].category === cat ? fresh[at++] : o))
    .filter(Boolean)
    .concat(fresh.slice(at));
  r.choice = null;
  showDraft(r, d);
  return true;
}
export function bagDiscard(r, id) {
  const p = r.player;
  if (r.choice || p.bagDiscarded || !p.items[id] || owned(p, ITEMS[id].category).length !== ROW_SIZE) return false;
  p.bagDiscarded = true;
  return r.removeItem(id);
}
export function loss(p, id) {
  const recipes = [linked(p,id), ...p.ready.filter(k=>[UNIONS[k].weapon,UNIONS[k].armor].includes(id))].filter(Boolean);
  return message('Discard {name} (Lv {level}). Lost link or readiness: {link}.', {
    name: message(ITEMS[id].name),
    level: p.items[id],
    link: recipes.length ? recipes.map(k=>message(UNIONS[k].name)) : message('none'),
  });
}
export const stationDonors = (p, reprint) =>
  Object.keys(p.items).filter((id) => reprint || (p.items[id] > 1 && owned(p, ITEMS[id].category).length > 1));
export function station(r, e) {
  const p = r.player,
    reprint = e.kind === 'reprinter';
  const page = (title, entries, next) => {
    const cards = Object.fromEntries(entries);
    cards.keep = { name: 'Keep everything', desc: 'Leave the station unused.' };
    r.offerChoice(
      title,
      Object.keys(cards),
      (id) => {
        if (id !== 'keep') next(id);
      },
      cards,
    );
  };
  const charge = () => {
    e.uses = (e.uses || 0) + 1;
    if (!reprint || e.uses >= 2) {
      e.state = 'done';
      r.evts.done++;
      r.emit({ t: 'event', id: e.id, state: 'done' });
    }
  };
  const confirm = (art, desc, commit) =>
    page('Confirm station transaction', [['confirm', { name: 'Confirm', art, desc }]], () => {
      if (e.state === 'known' && commit()) charge();
    });
  const donors = stationDonors(p, reprint);
  if (e.state !== 'known' || (e.uses || 0) >= (reprint ? 2 : 1)) return;
  const entries = donors.map((id) => [id, { name: ITEMS[id].name, desc: loss(p, id) }]);
  if (!reprint) for (const k of p.ready) entries.push([k, { name: UNIONS[k].name, tag: 'Fuse', desc: UNIONS[k].desc }]);
  page(reprint ? 'Reprinter: select donor' : 'Compactor: select a link or Press donor', entries, (id) => {
    if (UNIONS[id])
      return confirm(id, message('Link {name}; both halves stay in place.', { name: message(UNIONS[id].name) }), () => fuse(r, id));
    const cat = ITEMS[id].category,
      level = p.items[id];
    if (reprint) {
      const pool = ITEM_IDS.filter((k) => ITEMS[k].category === cat && !p.items[k]);
      if (!pool.length) return;
      confirm(
        id, message('{loss} Receive a different unowned accessory at Lv {level}.', { loss: loss(p, id), level: Math.max(1, level - 1) }),
        () => {
          if (p.items[id] !== level) return false;
          const candidates = pool.filter((k) => !p.items[k]);
          if (!candidates.length) return false;
          r.removeItem(id, true);
          return r.giveItem(r.rLoot.pick(candidates), false, Math.max(1, level - 1));
        },
      );
    } else
      page(
        'Press: select recipient',
        owned(p, cat)
          .filter((k) => k !== id)
          .map((k) => [k, { name: ITEMS[k].name, desc: message('Lv {from} → {to}', { from: p.items[k], to: p.items[k] + level - 1 }) }]),
        (k) =>
          confirm(k, message('{loss} Add {n} levels to {name}.', { loss: loss(p, id), n: level - 1, name: message(ITEMS[k].name) }), () => {
            if (p.items[id] !== level || level < 2 || !p.items[k]) return false;
            r.removeItem(id, true);
            return r.giveItem(k, false, level - 1);
          }),
      );
  });
}

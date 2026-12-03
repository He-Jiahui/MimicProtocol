import { message } from '../i18n/index.js';
import { RARITY } from './data.js';
import { SENSORS, EFFECTORS, PIECES, PIECE_IDS, ADVANCED, FIRST_SENSORS, emptyPair, pairCost } from './accessory-data.js';
import { resetPair } from './accessory-combat.js';
import { CATCH_UP_LINE, referencePicks } from './accessory-growth.js';

export const ROW_SIZE = 6;
const side = id => Object.hasOwn(SENSORS, id) ? 's' : Object.hasOwn(EFFECTORS, id) ? 'e' : null;
const at = (p,id) => p.pairs.findIndex(row => row[side(id)]?.id === id);
export const owned = (p,category) => p.pairs.map(row => row[category === 'sensor' ? 's' : 'e']?.id).filter(Boolean);
export const validRows = (p,id) => side(id) ? p.pairs.flatMap((row,i) => !row.adv && !row[side(id)] ? [i] : []) : [];
export const legal = (p,id) => !!side(id) && (at(p,id) >= 0 || validRows(p,id).length > 0);
export const linked = (p,id) => p.pairs[at(p,id)]?.adv || null;
export function ready(p,id) {
  const u = ADVANCED[id];
  return !!u && [u.sensor,u.effector].every(k => {
    const row = p.pairs[at(p,k)]; return row && !row.adv && row[side(k)].n >= 4;
  });
}
export function initPairs(p) {
  p.pairs = Array.from({length: ROW_SIZE}, () => emptyPair());
  p.accessoryRevision = 0; p.receivedPiece = false; p.assemblyCursor = 0;
  // Only pairs own inventory. The flat views also provide the session save format.
  Object.defineProperties(p, {
    items: {get() { return Object.fromEntries(this.pairs.flatMap(r => [r.s,r.e].filter(Boolean).map(h => [h.id,h.n]))); }},
    links: {get() { return this.pairs.map(row => row.adv).filter(Boolean); }},
    ready: {get() { return Object.keys(ADVANCED).filter(k => ready(this,k)); }},
    itemCount: {get() { return this.pairs.reduce((n,r) => n + !!r.s + !!r.e, 0); }},
  });
}
function refreshCost(row) {
  row.cost=pairCost(row); row.percent=Math.min(99,Math.floor(100*row.meter/row.cost));
}
export function givePiece(r,id,silent=false,levels=1,destination) {
  const p=r.player, col=side(id);
  if (!legal(p,id) || !Number.isSafeInteger(levels) || levels<1) return false;
  const current=at(p,id), row=current>=0 ? current : destination ?? validRows(p,id)[0];
  if (current<0 && !validRows(p,id).includes(row)) return false;
  const n=(p.pairs[row][col]?.n || 0) + levels;
  if (!Number.isSafeInteger(n)) return false;
  // Completing a stock half is a free acquisition, not a paid rebind. Preserve its charge.
  if(current<0 && col==='s') p.pairs[row].elapsedStart=Math.max(r.time,p.pairs[row].lockUntil);
  p.pairs[row][col]={id,n}; refreshCost(p.pairs[row]); p.receivedPiece=true; p.accessoryRevision++;
  if (!silent) { r.emit({t:'item',id,...PIECES[id],col:'#9ad9eb',count:n}); r.sfx('item'); }
  return true;
}
export function removePiece(r,id) {
  const p=r.player, i=at(p,id); if(i<0) return false;
  const row=p.pairs[i]; resetPair(r,i,Math.max(0,(row.lockUntil||0)-r.time));
  if (row.adv) { row.s=null; row.e=null; row.adv=null; } else row[side(id)]=null;
  refreshCost(row); p.accessoryRevision++; return true;
}
export function swapPieces(r,col,from,to) {
  const p=r.player;
  if (!['s','e'].includes(col) || !Number.isInteger(from) || !Number.isInteger(to) || from===to ||
      !p.pairs[from]?.[col] || !p.pairs[to] || p.pairs[from].adv || p.pairs[to].adv) return false;
  resetPair(r,from,r.mode==='range'?0:8); resetPair(r,to,r.mode==='range'?0:8);
  [p.pairs[from][col],p.pairs[to][col]]=[p.pairs[to][col],p.pairs[from][col]];
  refreshCost(p.pairs[from]); refreshCost(p.pairs[to]); p.accessoryRevision++; return true;
}
// Only draft settlement may call this in the field; the range uses its own chest card.
function assemble(r,k) {
  const p=r.player; if(!ready(p,k)) return false;
  const u=ADVANCED[k], i=at(p,u.sensor), j=at(p,u.effector);
  if(i!==j && !swapPieces(r,'e',j,i)) return false;
  p.pairs[i].adv=k; refreshCost(p.pairs[i]); p.accessoryRevision++;
  r.toast(message('Linked: {name}',{name:message(u.name)}),'#a9ffdb',k); return true;
}
export const assemblePractice = (r,k) => r.mode==='range' && assemble(r,k);
export function grade(rng,q,floor) {
  return [0,1,3][rng.weighted([floor<1?70:0,floor<3?25*q:0,5*q**1.5])];
}
function partner(p,id) {
  return Object.values(ADVANCED).filter(u=>u.sensor===id || u.effector===id)
    .map(u=>u.sensor===id?u.effector:u.sensor).find(k=>at(p,k)>=0 && !linked(p,k) && !linked(p,id));
}
const wardSource = r => r.player.classId==='blade' || r.asp?.has('bulwark') || at(r.player,'ward_cell')>=0;
export const offerable = (r,id) => legal(r.player,id) && (id!=='ward_meter' || wardSource(r));
function roll(r,pool,cat) {
  const eligible=cat?pool.filter(id=>PIECES[id].category===cat):pool;
  if(!eligible.length) return null;
  const have=eligible.filter(id=>at(r.player,id)>=0), fresh=eligible.filter(id=>at(r.player,id)<0);
  const list=!fresh.length || (have.length && r.rLoot.chance(.5)) ? have : fresh;
  return list[r.rLoot.weighted(list.map(id=>partner(r.player,id)?2:1))];
}
export function baseOffers(r,d,cats,exclude=[]) {
  const pool=PIECE_IDS.filter(id=>offerable(r,id) && !exclude.includes(id)), offers=[];
  for(const cat of cats) {
    const id=roll(r,pool,cat)||roll(r,pool); if(!id) break;
    pool.splice(pool.indexOf(id),1); offers.push({id,grade:grade(r.rLoot,d.q,d.floor)});
  }
  return offers;
}
export const stipend = d=>Math.min(d.price??Infinity,d.level?25:60);
export function cacheTerms(credits,cost,count) {
  return {canBuy:credits>=cost && count>0,label:!count?message('Supply Cache: no legal choice; no charge'):
    credits<cost?message('Supply Cache: {cost} Credits (not enough)',{cost}):count<2?
    message('Supply Cache: {cost} Credits · one accessory or {refund} Credits',{cost,refund:stipend({price:cost})}):
    message('Supply Cache: {cost} Credits · choose one of two accessories',{cost})};
}
export const optionsLeft = p=>PIECE_IDS.filter(id=>legal(p,id)).length+p.ready.length;
function gain(r,g) {
  const base=g===3?2:1, total=Object.values(r.player.items).reduce((a,b)=>a+b,0);
  return base + Number(r.mode==='raid' && !r.chapter && !r.prologue && total+base < CATCH_UP_LINE*referencePicks(r.time));
}
export function openDraft(r,d) {
  const p=r.player, first=p.receivedPiece===false && (r.mode==='raid' || r.mode==='sandbox');
  const less=owned(p,'sensor').length<=owned(p,'effector').length?'sensor':'effector', more=less==='sensor'?'effector':'sensor';
  let offers;
  if(first) {
    const ss=r.rLoot.shuffle([...FIRST_SENSORS[p.classId]]), es=r.rLoot.shuffle(Object.keys(EFFECTORS).filter(k=>EFFECTORS[k].kind==='damage'));
    offers=Array.from({length:Math.min(d.width,es.length)},(_,i)=>({id:ss[i%ss.length],effector:es[i],grade:grade(r.rLoot,d.q,d.floor)}));
  } else offers=baseOffers(r,d,Array.from({length:d.width},(_,i)=>i===0?less:i===1?more:r.rLoot.chance(.5)?less:more));
  const eligible=p.ready, cursor=eligible.length?p.assemblyCursor%eligible.length:0;
  const draft={...d,offers,links:d.width?[...eligible.slice(cursor),...eligible.slice(0,cursor)]:[],rowById:{}};
  // A Compactor reservation is redeemed only by selecting its card in a real reward.
  if(p.reservedAssembly && draft.links.includes(p.reservedAssembly)) {
    // A reservation occupies an ordinary offer position. It cannot create an extra draw.
    draft.links=[p.reservedAssembly];
    draft.offers=draft.offers.slice(0,Math.max(0,d.width-1));
  }
  draft.links=draft.links.slice(0,2);
  if(!offers.length && !draft.links.length){p.credits+=stipend(d);return;}
  p.bagDiscarded=false; showDraft(r,draft);
}
function showDraft(r,d) {
  const p=r.player,cards={};
  d.offers=d.offers.filter(o=>legal(p,o.id));
  for(const o of d.offers){
    const {id,grade:g}=o, def=PIECES[id], from=p.items[id]||0;
    const i=at(p,id)>=0?at(p,id):d.rowById[id]??validRows(p,id)[0], row=p.pairs[i];
    const sensor=side(id)==='s'?id:row?.s?.id, effector=o.effector||(side(id)==='e'?id:row?.e?.id);
    const n=o.effector?1:gain(r,g);
    cards[id]={name:o.effector?message('{sensor} + {effector}',{sensor:message(def.name),effector:message(EFFECTORS[o.effector].name)}):def.name,
      sensor,effector,slug:id,category:def.category,col:RARITY[g].css,paired:!!o.effector,
      tag:message('{grade} · Lv {from} → {to}',{grade:message(g===0?'Standard':RARITY[g].name),from,to:from+n}),
      desc:def.desc};
  }
  d.links=d.links.filter(k=>ready(p,k));
  for(const k of d.links) cards[k]={...ADVANCED[k],slug:k,union:k,tag:'Assemble · spends this pick'};
  if(Object.keys(cards).length<d.width) cards.stipend={name:'Field Stipend',desc:message('{n} Credits',{n:stipend(d)})};
  r.offerChoice(d.title,Object.keys(cards),id=>{
    if(id==='stipend') p.credits+=stipend(d);
    else if(Object.hasOwn(ADVANCED,id)){if(!assemble(r,id)) return showDraft(r,d);}
    else {
      const o=d.offers.find(o=>o.id===id), i=d.rowById[id]??validRows(p,id)[0];
      if(o.effector && (!validRows(p,id).includes(i) || !validRows(p,o.effector).includes(i))) return showDraft(r,d);
      if(!givePiece(r,id,false,o.effector?1:gain(r,o.grade),i)) return showDraft(r,d);
      if(o.effector) givePiece(r,o.effector,true,1,i);
    }
    p.reservedAssembly=null; p.assemblyCursor+=d.links.length;
  },cards);
  Object.assign(r.choice,{draft:d});
}
export function discardDraft(r,id) {
  const d=r.choice?.draft,p=r.player;
  if(!d || d.discarded || !p.items[id]) return false;
  const cat=PIECES[id].category; r.removeItem(id); d.discarded=id;
  const keep=d.offers.filter(o=>PIECES[o.id].category!==cat);
  d.offers=[...keep,...baseOffers(r,d,Array(Math.max(1,d.offers.length-keep.length)).fill(cat),[id,...keep.map(o=>o.id)])];
  r.choice=null; showDraft(r,d); return true;
}
export function bagDiscard(r,id) {
  const p=r.player;if(r.choice||p.bagDiscarded||!p.items[id]||owned(p,PIECES[id].category).length!==ROW_SIZE) return false;
  p.bagDiscarded=true; return r.removeItem(id);
}
export function loss(p,id) {
  const k=linked(p,id);
  return k?message('Discard locked pair: {name}. Both pieces will be lost.',{name:message(ADVANCED[k].name)}):
    message('Discard {name} (Lv {level}). Lost link or readiness: {link}.',{name:message(PIECES[id].name),level:p.items[id],link:message(p.ready.find(k=>[ADVANCED[k].sensor,ADVANCED[k].effector].includes(id))? 'Ready':'none')});
}
export const stationDonors=(p,reprint)=>Object.keys(p.items).filter(id=>!linked(p,id) && (reprint ||
  (p.items[id]>1 && owned(p,PIECES[id].category).some(k=>k!==id && !linked(p,k)))));
export function station(r, e) {
  if (['chapter','prologue','range'].includes(r.mode)) return;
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
  const entries = donors.map((id) => [id, { name: PIECES[id].name, desc: loss(p, id) }]);
  if (!reprint && !p.reservedAssembly) for (const k of p.ready) entries.push([k, { name: ADVANCED[k].name, tag: 'Reserve next Assemble card', desc: ADVANCED[k].desc }]);
  page(reprint ? 'Reprinter: select donor' : 'Compactor: select a link or Press donor', entries, (id) => {
    if (ADVANCED[id])
      return confirm(id, message('Reserve {name} for the next draw. Picking Assemble spends that card.', { name: message(ADVANCED[id].name) }), () => {
        if (!ready(p,id) || p.reservedAssembly) return false; p.reservedAssembly=id; return true;
      });
    const cat = PIECES[id].category,
      level = p.items[id];
    if (reprint) {
      const pool = PIECE_IDS.filter((k) => PIECES[k].category === cat && !p.items[k] && (k!=='ward_meter' || wardSource(r)));
      if (!pool.length) return;
      confirm(
        id, message('{loss} Receive a different unowned accessory at Lv {level}.', { loss: loss(p, id), level: Math.max(1, level - 1) }),
        () => {
          if (linked(p,id) || p.items[id] !== level) return false;
          const candidates = pool.filter((k) => !p.items[k]);
          if (!candidates.length) return false;
          const slot=at(p,id); r.removeItem(id, true);
          return givePiece(r,r.rLoot.pick(candidates),false,Math.max(1,level-1),slot);
        },
      );
    } else
      page(
        'Press: select recipient',
        owned(p, cat)
          .filter((k) => k !== id && !linked(p,k))
          .map((k) => [k, { name: PIECES[k].name, desc: message('Lv {from} → {to}', { from: p.items[k], to: p.items[k] + level - 1 }) }]),
        (k) =>
          confirm(k, message('{loss} Add {n} levels to {name}.', { loss: loss(p, id), n: level - 1, name: message(PIECES[k].name) }), () => {
            if (linked(p,id) || linked(p,k) || p.items[id] !== level || level < 2 || !p.items[k]) return false;
            r.removeItem(id, true);
            return r.giveItem(k, false, level - 1);
          }),
      );
  });
}

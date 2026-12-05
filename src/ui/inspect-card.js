import { t } from '../i18n/index.js';
import { CLASSES } from '../sim/data.js';
import { ADVANCED, STOCK, PIECES, WEIGHTS, affinity, sensorScale, effectorScale, pairCost } from '../sim/accessory-data.js';
import { CARD_COPY, K } from './pending-keys.js';
import { icon } from './icons.js';

const catalog = { ...STOCK, ...PIECES, ...ADVANCED };
const label = id => t(catalog[id].name);
const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
export const overlapArea = (a,b) => Math.max(0, Math.min(a.right,b.right)-Math.max(a.left,b.left)) * Math.max(0, Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));

// All coordinates are viewport CSS pixels. Search obstacle edges as well as the centered
// position: the centered card may cover a destination while a corner on the same side fits.
export function placeCard(a, {width:w,height:h}, safe, avoid = []) {
  if (!(w>0 && h>0) || w>safe.right-safe.left || h>safe.bottom-safe.top) return null;
  let best=null, loss=Infinity;
  for (const side of ['above','below','right','left']) {
    const x0 = side==='right' ? a.right+6 : side==='left' ? a.left-w-6 : (a.left+a.right-w)/2;
    const y0 = side==='below' ? a.bottom+6 : side==='above' ? a.top-h-6 : (a.top+a.bottom-h)/2;
    const x1=Math.max(safe.left,side==='right'?a.right:safe.left), x2=Math.min(safe.right-w,side==='left'?a.left-w:safe.right-w);
    const y1=Math.max(safe.top,side==='below'?a.bottom:safe.top), y2=Math.min(safe.bottom-h,side==='above'?a.top-h:safe.bottom-h);
    if (x1>x2 || y1>y2) continue;
    const axis = (v,min,max,edges) => [...new Set([v,min,max,...edges].map(n=>clamp(n,min,max)))].sort((a,b)=>Math.abs(a-v)-Math.abs(b-v));
    const xs=axis(x0,x1,x2,avoid.flatMap(r=>[r.left-w,r.right])), ys=axis(y0,y1,y2,avoid.flatMap(r=>[r.top-h,r.bottom]));
    for (const top of ys) for (const left of xs) {
      const box={left,top,right:left+w,bottom:top+h,side};
      const area=avoid.reduce((sum,r)=>sum+overlapArea(box,r),0);
      if (!area) return box;
      if (area<loss) { best=box; loss=area; }
    }
  }
  return best;
}

function shortRule(id, def, classId) {
  const text=def.desc.includes('→') ? def.desc : CARD_COPY[id] || def.desc;
  if (!text.includes('{n}')) return t(text);
  const slot=def.slot, base=def.dmg ?? def.gain;
  let skill=CLASSES[classId]?.skills[['m1','m2','s','r'].indexOf(slot)]?.name;
  if (slot==='r') skill=({'Pattern Double':'Pattern Double thrust','Datum Stake':'Stake pulse'})[skill] || skill;
  if (skill && slot==='s' && !WEIGHTS[skill]) return t(K.slipCast);
  return t(text,{n:skill ? +(base*(WEIGHTS[skill]??1)).toFixed(2) : t(K.skillWeight,{n:base})});
}

export function cardLines(id, player = {}, index, offer) {
  const def=catalog[id];
  if (!def) return offer ? [`<b>${t(offer.name)}</b>`,t(offer.desc)] : [];
  const advanced=ADVANCED[id], sensor=def.category==='sensor' || id==='stock_trickle';
  const rows=player.pairs || [], row=rows[index] ?? rows.find(r=>r.s?.id===id || r.e?.id===id || r.adv===id);
  const piece=row?.[sensor?'s':'e'], n=piece?.id===id ? piece.n : null;
  const level=n ? t('Lv {level}',{level:n}) : advanced && row?.adv===id ? `${t('Lv {level}',{level:row.s.n})}/${row.e.n}` : '';
  const lines=[`${icon(id)} <b>${label(id)}</b> · ${t(advanced?K.assembled:sensor?K.sensor:K.effector)}${level?' · '+level:''}`, shortRule(id,def,player.classId)];
  if (row) {
    const mate=row[sensor?'e':'s']?.id || (sensor?'stock_needle':'stock_trickle');
    const binding=advanced ? t(K.bindingRow,{n:rows.indexOf(row)+1}) : t(K.cardPartner,{n:rows.indexOf(row)+1,mate:label(mate)});
    lines.push(`${binding} · ${t(K.bindingStats,{rate:(row.pointsPerSecond||0).toFixed(1),cost:Math.round(pairCost(row)),fires:Math.round(row.firesPerMinute||0)})}`);
    if (n) {
      const factor=sensor?affinity(player.classId,def.family):1;
      lines.push(t(K.cardFactor,{n,factor:factor.toFixed(2),total:((sensor?sensorScale:effectorScale)(n)*factor).toFixed(2)}));
    }
  }
  const recipe=Object.values(ADVANCED).find(r=>r.sensor===id || r.effector===id);
  if (id==='scan_comb' || id==='kill_tally') lines.push(t(id==='scan_comb'?K.scanAlso:K.killAlso));
  else if (recipe && !row?.adv) {
    const mate=recipe.sensor===id?recipe.effector:recipe.sensor;
    lines.push(t(K.cardRecipe,{recipe:label(recipe.id),mate:label(mate),n:Math.min(4,player.items?.[mate]||0)}));
  }
  return lines;
}

// Keep the consumed target through pointerup: touch browsers synthesize click after lift.
export function inspectPress(open) {
  let start, timer, consumed;
  function cancel(id) {
    if (id != null && start?.id!==id) return;
    clearTimeout(timer); start=null;
  }
  return {
    down(el,id,x,y) {
      if (start && start.id!==id) return;
      cancel(); consumed=null;
      if (el) {
        start={id,x,y};
        timer=setTimeout(()=>{ consumed={el,id}; open(el); },400);
      }
    },
    move(id,x,y) { if (start?.id===id && Math.hypot(x-start.x,y-start.y)>=8) cancel(id); },
    up:cancel, cancel,
    consume(el,card,id) {
      if (!consumed || (id>0 && consumed.id!==id)) return false;
      if (consumed.el!==el && !(card && consumed.el.closest?.('.card')===card)) return false;
      consumed=null; return true;
    },
  };
}

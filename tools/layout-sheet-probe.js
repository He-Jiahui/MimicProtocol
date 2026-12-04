// Run on a disposable, paused raid. The caller sets the viewport, input, locale and scale.
// Opening each disclosure deliberately exercises its layout at the left scroll origin.
export function measurePausePanes(doc = document) {
  const box = doc.querySelector('#pause .modalBox');
  if (!box.checkVisibility()) throw new Error('Pause must own a visible sheet');
  return [...box.querySelectorAll('.pauseRack > details')].map(details => {
    const summary = details.querySelector('summary');
    if (!details.open) summary.click();
    box.scrollLeft = 0;
    const pane = details.querySelector('.optionPane');
    const controls = [...pane.querySelectorAll('input,select,button,summary')].filter(el =>
      el.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().width > 0);
    const bounds = box.getBoundingClientRect();
    const outside = controls.filter(el => {
      const r = el.getBoundingClientRect();
      return r.left < bounds.left - 1 || r.right > bounds.right + 1;
    }).map(el => el.id || el.dataset.k || el.dataset.preset || el.textContent.trim());
    const name = pane.querySelector('#meterRows .meterName'), share = pane.querySelector('#meterRows .meterShare');
    let meterNameCollides = false;
    if (name && share) {
      const a = name.getBoundingClientRect(), b = share.getBoundingClientRect();
      meterNameCollides = Math.min(a.right,b.right) > Math.max(a.left,b.left) && Math.min(a.bottom,b.bottom) > Math.max(a.top,b.top);
    }
    return { pane: summary.querySelector('[data-i18n]')?.dataset.i18n ?? summary.dataset.i18n,
      controls: controls.length, outside, overflow: Math.max(0, box.scrollWidth-box.clientWidth), meterNameCollides };
  });
}

// scrollHeight and clientHeight are integer layout pixels; a one-pixel rounding
// difference is not a second usable scrolling region.
export const verticalOwner = (overflowY, height, client) =>
  /^(auto|scroll)$/.test(overflowY) && height > client + 1;

export function sheetViolations({ box, safe, pageOverflow, horizontal, scrollers, controls, text }) {
  const failures = {};
  if (box[0] < safe[0] - 1 || box[1] < safe[1] - 1 || box[2] > safe[2] + 1 || box[3] > safe[3] + 1) failures.box = box;
  if (pageOverflow > 1) failures.pageOverflow = pageOverflow;
  if (horizontal.length) failures.horizontal = horizontal;
  if (scrollers.length > 1) failures.scrollers = scrollers;
  const unreachable = controls.filter(c => !c.reachable).map(c => c.takers ? {name:c.name,takers:c.takers} : c.name);
  if (unreachable.length) failures.unreachable = unreachable;
  const small = controls.filter(c => c.w < 44 || c.h < 44);
  if (small.length) failures.under44 = small;
  const tiny = text.filter(t => t.px < 12);
  if (tiny.length) failures.text = tiny;
  return failures;
}

const describe = el => el.id ? '#' + el.id : el.localName + (el.classList.length ? '.' + [...el.classList].join('.') : '') +
  (el.dataset.act ? `[${el.dataset.act}]` : el.dataset.k ? `[${el.dataset.k}]` : '');
const visible = el => {
  if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};
const commands = 'button,summary,input,select,textarea,a[href],[role="button"],[data-act],.near[data-uid],#skipPlate';
// Only unoccupied cells are placement commands, and only while carrying a piece.
// A piece over a cell owns the tap; departure previews have no data-cell at all.
function placementCells(root) {
  if (!root.querySelector('.packGrid .piece.sel')) return new Set();
  const pieces = [...root.querySelectorAll('.packGrid .piece')].map(el => el.getBoundingClientRect());
  return new Set([...root.querySelectorAll('.packGrid [data-cell]')].filter(cell => {
    const r = cell.getBoundingClientRect(), x = (r.left+r.right)/2, y = (r.top+r.bottom)/2;
    return !pieces.some(p => x >= p.left && x < p.right && y >= p.top && y < p.bottom);
  }));
}
// Exercise only user-scrollable ancestors. scrollIntoView() alone would also move
// overflow:hidden ancestors, manufacturing a route the player's swipe cannot take.
function alignInOwners(el, owners, band) {
  for (const a of owners) {
    if (!a.contains(el) || a === el) continue;
    const b = el.getBoundingClientRect(), f = a.getBoundingClientRect(), z = a.currentCSSZoom || 1;
    const s = getComputedStyle(a);
    if (/^(auto|scroll)$/.test(s.overflowY)) a.scrollTop += ((b.top+b.bottom)/2 - (f.top+band*f.height)) / z;
    if (/^(auto|scroll)$/.test(s.overflowX)) a.scrollLeft += ((b.left + b.right) - (f.left + f.right)) / (2*z);
  }
}
export function measureSheet(root, safe) {
  if (!root || !visible(root)) throw Error('Expected a visible sheet');
  const doc = root.ownerDocument, els = [root, ...root.querySelectorAll('*')].filter(visible), ancestors = [];
  // A native modal lives in the top layer; its station behind the backdrop is inert.
  const modal=root.closest(':modal');
  for (let p = root.parentElement; p && (!modal || modal.contains(p)); p = p.parentElement) ancestors.push(p);
  const candidates = [...els].reverse().concat(ancestors), owners = candidates.filter(el => {
    const s = getComputedStyle(el);
    return verticalOwner(s.overflowY, el.scrollHeight, el.clientHeight) ||
      (/^(auto|scroll)$/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1);
  });
  const positions = owners.map(el => [el, el.scrollLeft, el.scrollTop]);
  const r = root.getBoundingClientRect(), box = [r.left,r.top,r.right,r.bottom];
  const scrollers = owners.filter(el => verticalOwner(getComputedStyle(el).overflowY,el.scrollHeight,el.clientHeight)).map(describe);
  const horizontal = owners.filter(el => el.scrollWidth > el.clientWidth + 1 && /^(auto|scroll)$/.test(getComputedStyle(el).overflowX) && !el.matches('.packScroll')).map(describe);
  const controls = [], text = [], cells = placementCells(root);
  for (const el of els) {
    if (el.matches(commands) || cells.has(el)) {
      const b = el.getBoundingClientRect(), takers = new Set();
      // A sticky header can own the middle of a short sheet. Try three actual
      // scroll positions, then hit-test the control rather than its bounding box.
      const reachable = [.5,.85,.15].some(band => {
        alignInOwners(el, owners, band);
        const rect = el.getBoundingClientRect();
        return [.5,.15,.85].some(fx => [.5,.15,.85].some(fy => {
          const x = rect.left + fx*rect.width, y = rect.top + fy*rect.height;
          if (x < safe[0] || y < safe[1] || x >= safe[2] || y >= safe[3]) return false;
          const hit = doc.elementFromPoint(x,y);
          if (!hit) return false;
          if (hit.closest(commands + ',[data-cell]') === el || hit.closest('label')?.control === el) return true;
          takers.add(describe(hit)); return false;
        }));
      });
      controls.push({name:describe(el), w:b.width, h:b.height, reachable, ...(!reachable && {takers:[...takers]})});
    }
    const hasText = el.matches('select,textarea,input[type=text]') ||
      [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (!hasText || el.matches('option,script,style') || el.closest('.vh')) continue;
    const px = parseFloat(getComputedStyle(el).fontSize) * (el.currentCSSZoom || 1);
    text.push({name:describe(el), px});
  }
  for (const [el,x,y] of positions) el.scrollTo({left:x,top:y,behavior:'instant'});
  const sample = {box, safe, pageOverflow:doc.scrollingElement.scrollWidth - innerWidth, horizontal, scrollers, controls, text};
  return {box, safe, scrollers, controlCount:controls.length, placementCount:cells.size, textCount:text.length, minTarget:Math.min(...controls.map(c=>Math.min(c.w,c.h))),
    minFont:Math.min(...text.map(t=>t.px)), failures:sheetViolations(sample)};
}

// A scroll-to-reveal check answers a different question: a primary command must
// be usable without scrolling to it, including at the two ends and in between.
export function pinnedViolations(samples) {
  return samples.flatMap(({box:[l,t,r,b], safe:[x,y,X,Y], hit}, i) =>
    !hit || l < x-1 || t < y-1 || r > X+1 || b > Y+1 ? [i] : []);
}
export function measurePinned(root, safe, selectors) {
  const owners=[root,...root.querySelectorAll('*')].filter(el=>visible(el) && verticalOwner(getComputedStyle(el).overflowY,el.scrollHeight,el.clientHeight));
  const saved=owners.map(el=>el.scrollTop), out={};
  try {
    for (const sel of selectors) {
      const el=root.querySelector(sel);
      if (!el || !visible(el)) { out[sel]='missing'; continue; }
      const samples=[0,.5,1].map(f=>{
        for (const o of owners) o.scrollTop=(o.scrollHeight-o.clientHeight)*f;
        const r=el.getBoundingClientRect(), hit=el.ownerDocument.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);
        return {box:[r.left,r.top,r.right,r.bottom],safe,hit:!!hit && el.contains(hit)};
      });
      const bad=pinnedViolations(samples);
      if (bad.length) out[sel]=bad.map(i=>({position:[0,.5,1][i],...samples[i]}));
    }
  } finally { owners.forEach((el,i)=>el.scrollTop=saved[i]); }
  return out;
}

// Two distinct columns have horizontal separation and share some vertical space.
// Measuring only an x offset would also accept two indented, stacked panels.
export function beside(a,b) {
  return a.width>0 && b.width>0 && Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top) &&
    (a.right<=b.left+1 || b.right<=a.left+1);
}

// A sticky footer can leave buttons usable but cover the price or warning.
// Exercise each rendered line through the same scroll owners a swipe can move.
export function unreadableLines(root, selector) {
  const el=root.querySelector(selector);
  if (!el || !visible(el)) return ['missing'];
  const doc=root.ownerDocument, range=doc.createRange(); range.selectNodeContents(el);
  const owners=[];
  for (let a=el.parentElement; a; a=a.parentElement)
    if (verticalOwner(getComputedStyle(a).overflowY,a.scrollHeight,a.clientHeight)) owners.push([a,a.scrollTop]);
  const rects=()=>[...range.getClientRects()].filter(r=>r.width>0 && r.height>0);
  try {
    return rects().flatMap((_,i)=>{
      const shown=[.5,.2,.8].some(f=>{
        for (const [a] of owners) {
          const b=rects()[i], frame=a.getBoundingClientRect();
          a.scrollTop+=((b.top+b.bottom)/2-frame.top-f*frame.height)/(a.currentCSSZoom||1);
        }
        const b=rects()[i]; return [.15,.5,.85].every(x=>el.contains(doc.elementFromPoint(b.left+x*b.width,(b.top+b.bottom)/2)));
      });
      return shown ? [] : [i];
    });
  } finally { owners.forEach(([el,top])=>el.scrollTop=top); }
}

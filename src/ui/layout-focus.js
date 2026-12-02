// Use the actual rendered centers: a change of language, UI scale or row wrapping changes
// the neighbors without changing the input bindings. Never select a control behind the sheet.
const SELECTABLE = 'button, [tabindex="0"], input, select, summary, a[href], textarea';
export function visibleControls(root) {
  return [...(root?.querySelectorAll?.(SELECTABLE) || [])].filter(el => {
    if (el.disabled || el.tabIndex < 0 || el.closest('[inert],[hidden],.hidden,[data-mode-off]') || !el.getClientRects().length) return false;
    if (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true })) return false;
    for (let closed = el.closest('details:not([open])'); closed; closed = closed.parentElement?.closest('details:not([open])')) {
      if (!closed.querySelector(':scope > summary')?.contains(el)) return false;
    }
    return true;
  });
}

export function neighbor(list, current, direction, bounds = el => el.getBoundingClientRect()) {
  if (!list.includes(current)) return list[0];
  const horizontal = direction === 'left' || direction === 'right';
  const sign = direction === 'left' || direction === 'up' ? -1 : 1;
  const rect = bounds(current);
  const edges = horizontal ? ['left','right','top','bottom'] : ['top','bottom','left','right'];
  const [a,b,c,d] = edges;
  let best = current, lowest = Infinity, bestLane = Infinity;
  for (const candidate of list) {
    if (candidate === current) continue;
    const target = bounds(candidate);
    const forward = sign * (target[a] + target[b] - rect[a] - rect[b]) / 2;
    if (forward < 1) continue;
    const across = Math.abs(target[c] + target[d] - rect[c] - rect[d]) / 2;
    const gap = Math.max(0, rect[c] - target[d], target[c] - rect[d]);
    // Keep a row or column when there is one; off-axis travel must buy forward progress.
    const cost = forward + across * .35 + gap * 3;
    const lane = gap > 0 ? 1 : 0;
    if (lane < bestLane || (lane === bestLane && cost < lowest)) { lowest = cost; bestLane = lane; best = candidate; }
  }
  return best;
}

// Shoulders and Tab visit every enabled control even in an irregular grid or inside a
// widget which uses all four directions (a picked-up bag piece, map cursor, range slider).
export function stepSurface(surface, delta) {
  const controls = visibleControls(surface);
  if (!controls.length) return;
  const index = controls.indexOf(surface.ownerDocument.activeElement);
  const next = index < 0 ? (delta < 0 ? controls.length - 1 : 0) : (index + delta + controls.length) % controls.length;
  controls[next].focus();
}

function bindMapCursor(doc, getHud) {
  const canvas = doc.getElementById('bigMap');
  if (!canvas || !getHud) return;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-labelledby', 'mapDistrict');
  const cursor = doc.createElement('i');
  cursor.className = 'mapKeyCursor'; cursor.setAttribute('aria-hidden', 'true'); canvas.after(cursor);
  let x = .5, y = .5;
  const probe = () => {
    const r = canvas.getBoundingClientRect();
    cursor.style.left = `${canvas.offsetLeft + x * canvas.offsetWidth}px`;
    cursor.style.top = `${canvas.offsetTop + y * canvas.offsetHeight}px`;
    return { clientX: r.left + r.width * x, clientY: r.top + r.height * y, pointerType: 'keyboard' };
  };
  canvas.addEventListener('focus', () => getHud().mapHover(probe()));
  new ResizeObserver(() => { if (doc.activeElement === canvas) probe(); }).observe(canvas);
  canvas.addEventListener('keydown', e => {
    const hud = getHud();
    if (!hud.mapOpen || e.defaultPrevented) return;
    const directions = { ArrowUp: [0,-1], ArrowDown: [0,1], ArrowLeft: [-1,0], ArrowRight: [1,0] };
    if (e.code === 'Enter' || e.code === 'Space') {
      if (!e.repeat) { hud.mapDragged = false; hud.mapPick(probe()); }
    } else if (directions[e.code]) {
      const [dx,dy] = directions[e.code], step = e.shiftKey ? 1/128 : 1/32;
      const nx = x + dx * step, ny = y + dy * step, view = hud.minimap.view;
      x = Math.max(0, Math.min(1, nx)); y = Math.max(0, Math.min(1, ny));
      if (nx !== x || ny !== y) {
        view.moveTo(view.x + (nx - x) * view.span, view.z + (ny - y) * view.span);
        hud.minimap.drawFull(hud.big, canvas.width, hud.raid);
      }
      hud.mapHover(probe());
    } else return;
    e.preventDefault(); e.stopPropagation();
  });
}

// Back unwinds only the pane the player is using. A teaching log automatically open in
// the background must never intercept Back from Resume or the way out.
export function closeLayoutDetail(surface) {
  const detail = surface?.ownerDocument.activeElement?.closest('details[open]');
  if (!detail || !surface.contains(detail)) return false;
  detail.open = false; detail.querySelector('summary')?.focus(); return true;
}

export function installLayoutKeys(doc, topSurface, getHud) {
  bindMapCursor(doc, getHud);
  doc.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
    const surface = topSurface();
    if (!surface) return;
    if (e.code === 'Escape' && closeLayoutDetail(surface)) { e.preventDefault(); e.stopPropagation(); return; }
    if (e.code === 'Tab') {
      e.preventDefault(); e.stopPropagation(); stepSurface(surface, e.shiftKey ? -1 : 1); return;
    }
    const el = doc.activeElement, read = el?.matches('.readScroll, .rangeEntries');
    if (read && ['ArrowUp','ArrowDown'].includes(e.code)) {
      const delta = e.code === 'ArrowUp' ? -1 : 1, old = el.scrollTop;
      el.scrollTop += delta * Math.max(30, Math.round(el.clientHeight / 3));
      if (old !== el.scrollTop) { e.preventDefault(); e.stopPropagation(); return; }
    }
    // The pad first offers a synthetic key to the active widget; padNavigate owns the
    // geometric step after that offer. Native fields keep their own platform semantics.
    if (!e.isTrusted || !e.code.startsWith('Arrow') || el?.matches('input, select, textarea')) return;
    const next = neighbor(visibleControls(surface), el, e.code.slice(5).toLowerCase());
    if (next) { e.preventDefault(); e.stopPropagation(); next.focus(); }
  });
}

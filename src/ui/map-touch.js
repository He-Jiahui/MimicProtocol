// Keep the world point under the fingers while their midpoint and separation change.
// Rebase when a finger joins or leaves, never on an intermediate move at a crop edge.
export function bindMapTouch(canvas, { view, setDragged, inspect, redraw }) {
  const points = new Map();
  let start, dragged;
  function markDragged(value) {
    dragged = value;
    setDragged(value);
  }
  function sample() {
    const [a, b = a] = points.values(), r = canvas.getBoundingClientRect();
    const cx = (a.clientX + b.clientX) / 2, cy = (a.clientY + b.clientY) / 2;
    return { cx, cy, x: (cx - r.left) / r.width, y: (cy - r.top) / r.height,
      gap: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) };
  }
  function rebase() {
    if (!points.size || !view()) { start = null; return; }
    const at = sample(), v = view();
    start = { ...at, zoom: v.zoom, world: v.worldAt(at.x, at.y, 1) };
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || !view()) return;
    points.set(e.pointerId, e);
    markDragged(points.size > 1);
    if (!dragged) inspect(e);
    canvas.setPointerCapture(e.pointerId);
    rebase();
  });
  function move(e) {
    if (!points.has(e.pointerId) || !start || !view()) return;
    const last = points.get(e.pointerId);
    if (last.clientX === e.clientX && last.clientY === e.clientY) return;
    points.set(e.pointerId, e);
    const at = sample();
    if (!dragged && Math.hypot(at.cx - start.cx, at.cy - start.cy) < 6) return;
    markDragged(true);
    const ratio = points.size < 2 ? 1 : Math.max(1, at.gap) / Math.max(1, start.gap);
    view().placeAt(start.zoom * ratio, start.world, at.x, at.y);
    redraw();
  }
  canvas.addEventListener('pointermove', move);
  function end(e) {
    if (!points.has(e.pointerId)) return;
    if (e.type === 'pointerup') move(e);
    else markDragged(true);
    points.delete(e.pointerId);
    rebase();
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(name, end);
  return () => {
    for (const id of points.keys()) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    points.clear(); start = null;
  };
}

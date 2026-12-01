// One size for the HUD and its text (hud-layout: one scaling policy and a text-size path; doc
// 12 promises text scale from 75 to 150 percent). The instrument layer, the modal sheets and
// the full-screen panels are scaled together with CSS zoom, so instruments keep their places
// relative to each other. Lengths given in viewport units inside a zoomed layer are divided by
// the scale in style.css, so a sheet still fits the window.
export const UI_SCALE_MIN = 0.75, UI_SCALE_MAX = 1.5;

export function clampUiScale(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 1;
  return Math.min(UI_SCALE_MAX, Math.max(UI_SCALE_MIN, Math.round(n * 20) / 20));
}
export function applyUiScale(root, v) {
  const s = clampUiScale(v);
  root?.style?.setProperty('--ui-scale', String(s));
  return s;
}
// The scale in force, read back from the root; positions written into a zoomed layer from
// viewport coordinates are divided by it.
export function uiScale(doc = globalThis.document) {
  const v = doc?.documentElement?.style?.getPropertyValue?.('--ui-scale');
  return v ? clampUiScale(v) : 1;
}

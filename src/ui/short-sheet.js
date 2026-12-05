// Short-landscape sheets use the same input-mode flag as the HUD. Observe a mounted
// sheet so rotating the phone or switching to a mouse also restores the other layout.
import { t } from '../i18n/index.js';

const shortLandscape = '(orientation: landscape) and (max-height: 500px)';
export function isShortTouch() {
  return !!(globalThis.document?.documentElement?.classList.contains('touchUI') && globalThis.matchMedia?.(shortLandscape).matches);
}
export function watchShortTouch(owner, rerender) {
  if (!owner?.isConnected) return () => {};
  const media = matchMedia(shortLandscape), mode = isShortTouch();
  const change = () => {
    if (!owner.isConnected) stop();
    else if (mode !== isShortTouch()) { stop(); rerender(); }
  };
  const observer = new MutationObserver(change);
  const stop = () => { observer.disconnect(); media.removeEventListener('change', change); };
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  const screen = owner.closest('#screen');
  if (screen) observer.observe(screen, { childList: true });
  media.addEventListener('change', change);
  return stop;
}

// The dialog owns input while open. Put the controls in their existing station's event
// path: inspecting a price never performs the purchase or bypasses its confirmation.
export function inspectSheet(owner, trigger, title, html) {
  const doc = owner.ownerDocument, card = doc.createElement('dialog');
  card.className = 'sheetCard'; card.setAttribute('aria-label', title);
  card.innerHTML = `<header><strong></strong><button type="button" data-card-close aria-label="${t('Close')}">×</button></header><div class="sheetCardBody">${html}</div>`;
  card.querySelector('strong').textContent = title;
  const close = card.querySelector('[data-card-close]');
  close.onclick = () => card.close();
  card.addEventListener('click', e => {
    if (e.target !== card) return;
    const r = card.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) card.close();
  });
  card.addEventListener('close', () => {
    card.remove();
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  }, { once: true });
  owner.append(card); card.showModal(); close.focus({ preventScroll: true });
  return card;
}

// Template contents stay out of the layout and focus order until the row is opened.
export function stationEntry(name, value, body, key = '') {
  return `<div class="stationEntry"><button type="button" class="stationItem" data-act="readStation" data-id="${key}" aria-haspopup="dialog"><b>${name}</b><span>${value}</span></button><template>${body}</template></div>`;
}

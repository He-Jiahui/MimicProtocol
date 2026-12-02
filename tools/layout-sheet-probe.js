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

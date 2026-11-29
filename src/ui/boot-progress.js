// Each count belongs to one named batch, never an estimate of total startup time.
// A late sibling of a rejected Promise.all must not advance the following batch.
export function bootProgress(doc, translate) {
  const el = id => doc.getElementById(`boot-${id}`);
  const loader = el('loader'), meter = el('meter'), streamRow = el('stream');
  function channel(label, count, background) {
    let batch = 0;
    return (key, total = 0) => {
      const current = ++batch;
      if (loader.hidden) return;
      if (background) streamRow.hidden = !key;
      if (!key) return;
      label.dataset.i18n = key;
      label.textContent = translate(key);
      let done = 0;
      const draw = () => {
        count.textContent = total ? `${done} / ${total}` : '';
        if (!background) {
          if (total) { meter.max = total; meter.value = done; }
          else meter.removeAttribute('value');
        }
      };
      draw();
      return () => {
        if (loader.hidden || current !== batch || done >= total) return;
        done++;
        draw();
      };
    };
  }
  return {
    stage: channel(el('stage'), el('count'), false),
    stream: channel(el('stream-stage'), el('stream-count'), true),
    finish() { loader.hidden = true; doc.body.classList.remove('booting'); },
  };
}

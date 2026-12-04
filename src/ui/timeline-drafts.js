import { readEdit } from '../vfx/library.js';
import { t } from '../i18n/index.js';

// One session per score. Snapshots use the same JSON as storage, so callers can
// edit a returned score without mutating the current draft or its undo history.
export function createTimelineDraft(base, storage) {
  const key = `vfx-score:3:${base.id}`, shipped = JSON.stringify(base);
  const history = [], future = [];
  let current = shipped, stored, refusal = '';

  function snapshot(candidate) {
    // JSON.parse accepts 1e400 as Infinity; stringify would silently save null.
    return JSON.stringify(readEdit(base, candidate), (_key, value) => {
      if (typeof value === 'number' && !Number.isFinite(value)) throw Error(t('Draft numbers must be finite.'));
      return value;
    });
  }
  function load() {
    const raw = storage.getItem(key);
    if (raw === stored) return;
    current = shipped;
    refusal = '';
    if (raw !== null) {
      try { current = snapshot(JSON.parse(raw)); }
      catch (error) { refusal = error.message; }
    }
    stored = raw;
    history.length = future.length = 0;
  }
  function checkStorage() {
    if (storage.getItem(key) !== stored) throw Error(t('Draft changed in storage. Reload the score before editing.'));
  }
  function write(next) {
    if (refusal) throw Error(refusal);
    checkStorage();
    storage.setItem(key, next); // A failed write must not advance the history cursor.
    stored = next;
  }
  function store(candidate) {
    const next = snapshot(candidate);
    write(next);
    if (next !== current) {
      history.push(current);
      if (history.length > 100) history.shift();
      future.length = 0;
      current = next;
    }
  }
  function step(from, to) {
    if (!from.length) return;
    write(from.at(-1));
    to.push(current);
    current = from.pop();
  }
  return {
    load, store, importJSON: text => store(JSON.parse(text)),
    undo: () => step(history, future), redo: () => step(future, history),
    get score() { return JSON.parse(current); },
    get canUndo() { return history.length > 0; }, get canRedo() { return future.length > 0; },
    get refusal() { return refusal; },
    exportStored(download) {
      if (!refusal) return;
      checkStorage();
      download(stored);
      refusal = ''; // Keep the original bytes on disk until the next explicit edit.
    },
    discardStored() {
      if (!refusal) return;
      checkStorage();
      storage.removeItem(key);
      stored = null;
      refusal = '';
    },
  };
}

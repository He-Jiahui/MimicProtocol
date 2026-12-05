import { t } from '../i18n/index.js';
import { family } from '../vfx/score-edit.js';

// Commands also serve importers and tools, which keep the original diagnostics.
// At the editor boundary, match only the parameter slots in authored messages.
const templates = [
  'unknown score field: {field}', 'unknown clip field: {field}', 'Score identity mismatch: {field}',
  'overlapping clips on {channel}', 'invalid key easing for {channel}', '{channel} is locked',
  'births require 1 to {count} entries', 'birth frames must be whole frames from 0 to {last}',
  'cannot clear {field} on this clip', '{field} requires a name', 'not an editable field: {field}',
].map(source => {
  const [,before,slot,after] = /^(.*)\{(\w+)\}(.*)$/.exec(source);
  return {source,before,slot,after};
});

export function timelineFeedback(text, scoreId) {
  const prefix = text.startsWith(`${scoreId}: `) ? `${scoreId}: ` : '';
  const reason = text.slice(prefix.length);
  for (const {source,before,slot,after} of templates) {
    if (!reason.startsWith(before) || !reason.endsWith(after)) continue;
    const value = reason.slice(before.length, reason.length - after.length);
    if (slot === 'channel' && !family(value)) continue;
    if ((slot === 'count' || slot === 'last') && !/^-?\d+$/.test(value)) continue;
    return prefix + t(source, {[slot]:slot === 'channel' ? t(value) : value});
  }
  return prefix + t(reason);
}

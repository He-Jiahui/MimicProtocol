import { message } from '../i18n/index.js';

// Playtest starts. A marked clear ages the director, never the curfew or a job deadline.
export const TRACE_SECONDS = 75;
export const lateStreet = (raid) => raid.pressT >= 540 || raid.traces.size >= 2;
export function recordTrace(raid, key, source) {
  if (raid.mode !== 'raid' || raid.traces.has(key)) return;
  raid.traces.add(key);
  raid.pressT += TRACE_SECONDS;
  const why = message('{source}: +{sec}s pressure ({total}s total).', { source, sec: TRACE_SECONDS, total: TRACE_SECONDS * raid.traces.size });
  raid.banner('BACKTRACE LEVY', why, '#ff9230');
  raid.toast(why, '#ffbf76', 'warning');
  raid.relay(why);
}

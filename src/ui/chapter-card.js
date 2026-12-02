import { BEATS, CLOSE, RETURN } from '../sim/chapter-track.js';
import { t } from '../i18n/index.js';

// The same live objective supplies the HUD, paused field notes and both map sizes.
export function chapterCard(chapter) {
  const { step } = chapter.ctx, beat = BEATS[step - 1];
  const title = beat ? t('MAINLINE {n}/{total}', { n: step, total: BEATS.length }) : t('Chapter 1 complete');
  const objective = beat ? `<b>${t(beat.title)}</b><div class="prog">${t(chapter.frame.line)}</div>` : t(CLOSE);
  return { title, objective, contracts: '', html: `<div class="frameTitle">${title} · ${t(beat?.segment || 'Spindle Ward')}</div>${objective}` };
}

// The field has room for the current verb and its live counter. The entire order,
// including both carrier terms, stays available in pause and on the map.
export function chapterField(chapter) {
  const { step, facts } = chapter.ctx, beat = BEATS[step - 1];
  const v = chapter.frame.line?.values || {};
  let receipt = '';
  if (Number.isFinite(v.s)) receipt = t(facts.dropWindow?.retry > 0 ? 'Replacement in {s} s' : '{s} s', { s: v.s });
  else if (Number.isFinite(v.down)) receipt = t('Wave {n}/{total} · {left} left', { n: v.wave, total: 3, left: 16 - v.down });
  else if (Number.isFinite(v.floor)) receipt = `${v.floor}/20`;
  else if (Number.isFinite(v.n)) {
    const total = { 1: 3, 2: 3, 3: 5, 4: 10, 8: 3 }[step];
    receipt = total ? `${v.n}/${total}` : t('{n} remaining', { n: v.n });
  }
  const action = step === 2 && !facts.carrier ? t('Choose a carrier') : beat ? t(beat.title) : t(RETURN);
  return `<b class="beat" data-field-task>${action}${receipt ? ` · ${receipt}` : ''}</b>`;
}

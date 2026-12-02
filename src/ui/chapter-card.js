import { BEATS, CLOSE } from '../sim/chapter-track.js';
import { t } from '../i18n/index.js';

// The same live objective supplies the HUD, paused field notes and both map sizes.
export function chapterCard(chapter) {
  const { step } = chapter.ctx, beat = BEATS[step - 1];
  const title = beat ? t('MAINLINE {n}/{total}', { n: step, total: BEATS.length }) : t('Chapter 1 complete');
  const objective = beat ? `<b>${t(beat.title)}</b><div class="prog">${t(chapter.frame.line)}</div>` : t(CLOSE);
  return { title, objective, contracts: '', html: `<div class="frameTitle">${title} · ${t(beat?.segment || 'Spindle Ward')}</div>${objective}` };
}

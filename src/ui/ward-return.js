import { BEATS, SEGMENTS, chapterStep } from '../sim/chapter-track.js';
import { wardBrief } from './chapter-card.js';
import { STREET_COPY } from '../sim/chapter-streets.js';
import { t } from '../i18n/index.js';

// Show the saved order, including a suspended countdown. The rail records lifetime progress;
// an early extraction on an unchanged step must never look like another completed task.
export function wardReturnHTML(profile, result, outcome, settlement, recovery = '', followUp = '') {
  const step = chapterStep(profile), current = BEATS[step - 1];
  const position = current ? t('MAINLINE {n}/{total}', { n: step, total: BEATS.length }) : t('MAINLINE');
  let index = 0;
  const rail = SEGMENTS.map(({ beats }) => `<span>${beats.map(() => {
    const state = ++index < step ? 'done' : index === step ? 'current' : 'pending';
    return `<i class="${state}"></i>`;
  }).join('')}</span>`).join('');
  const past = BEATS.slice(0, step - 1).map(b => `<li>${t(b.title)}</li>`).join('');
  const fullOrder = wardBrief(profile);
  // A costly evacuation already has two amounts to read. Show the recovery action and
  // saved count next to that receipt; keep the full release condition one press away.
  const fieldOrder = step === 4 ? `${t('Scan')} → ${t(STREET_COPY.direct)} · ${profile.chapter?.facts?.directed?.length ?? 0}/10` : fullOrder;
  const fine = result.assessed > 0 ? `<p class="wardFine"><b>${t('Evacuation fine')}</b> · ${t('{assessed} Cash assessed · {collected} collected', result)}</p>` : '';
  return `<section class="debrief wardReturn" data-ui-mode="Persuade" aria-labelledby="wardOrder"><div class="modalBox">
    <header class="wardSignal"><div class="wardStamp"><strong>${t('Spindle Ward')}</strong> · ${t(outcome)}</div>
    <div class="wardProgress"><span>${position}</span><span class="wardRail" aria-hidden="true">${rail}</span></div></header>
    <h1 id="wardOrder">${current ? t(current.title) : t('Chapter 1 complete')}</h1>
    ${recovery}<div class="wardRack"><button type="button" class="primary" data-act="hub">${t('RETURN TO HUB')}</button>
      <details class="wardNotes" data-ui-mode="Read"><summary>${t('Field notes')}</summary>
        <div class="wardLedger readScroll" tabindex="0" role="region" aria-label="${t('Field notes')}">${settlement}${fieldOrder !== fullOrder ? `<p>${fullOrder}</p>` : ''}${past ? `<ol>${past}</ol>` : ''}</div>
      </details></div>
    <div class="wardOrder"><p>${fieldOrder}</p>${fine}</div>${followUp ? `<div class="resultActions">${followUp}</div>` : ''}
  </div></section>`;
}

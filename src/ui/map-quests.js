import { t } from '../i18n/index.js';
import { jobLines } from '../sim/jobs.js';
import { eventLines } from '../sim/events.js';
import { orderLines } from '../sim/contracts.js';
import { commTarget } from '../sim/route.js';

export const inputHint = (hint, touch) => touch && hint?.touch ? t(hint.touch, hint.values) : t(hint);

export function questSummary(raid, touch) {
  const o = raid.script?.objective?.();
  if (o) return { title: t('TRAINING {step}/{total}', { step: o.index + 1, total: o.total }),
    objective: `<b>${t(o.title)}</b><div class="prog">${inputHint(o.progress, touch)}</div>`, contracts: '' };
  return { title: t('CONTRACTS'), objective: '', contracts: raid.contracts.map(c =>
    `<div class="c${c.have >= c.need ? ' done' : ''}"><span>${c.stars ? '★★★ ' : ''}${t(c.label)}</span><span>${c.have}/${c.need}</span></div>`).join('') };
}

export function mapQuestHTML(raid, touch) {
  const { title, objective, contracts } = questSummary(raid, touch);
  const row = (name, detail) => `<div class="c"><span>${t(name)}</span><span>${detail}</span></div>`;
  const orders = orderLines(raid).map(o => row(o.title, `${o.have}/${o.need}`));
  const missions = [...jobLines(raid), ...eventLines(raid)].map(m => row(m.name, t(m.line)));
  const step = commTarget(raid);
  const rows = [objective, contracts, ...orders, ...missions, step && row(step.label, t('Burst comm'))].filter(Boolean);
  return `<h3>${title}</h3>${rows.join('') || t('No active objectives.')}`;
}

import { chapterCard } from './chapter-card.js';
import { rangeSummary, rangeBonuses } from './practice.js';
import { t } from '../i18n/index.js';
import { jobLines } from '../sim/jobs.js';
import { eventLines } from '../sim/events.js';
import { fieldContractAt } from './map-links.js';
import { commTarget, routeTargets } from '../sim/route.js';
import { mainlineObjective } from '../sim/mainline.js';
import { MAINLINE_TOTAL } from '../sim/mainline-track.js';

export const inputHint = (hint, touch) => touch && hint?.touch ? t(hint.touch, hint.values) : t(hint);

export function questSummary(raid, touch) {
  if (raid.chapter) return chapterCard(raid.chapter);
  if (raid.practice) return {title:t('Practice range'), objective:rangeSummary(raid.practice), contracts:`${t('Accessories')}: ${rangeBonuses(raid.practice)}<br>${t('Menu: setup / refresh · Use the chest beside spawn')}`};
  if (raid.approach) return {title:t('First deployment'), objective:t(raid.approach.step === 'contact' ? 'Scan the street contact outside Shelter.' : 'Hack the marked terminal to clear an exit.'), contracts:''};
  // A mainline lesson: the one current event, and that the rest of the district is held.
  const ml = mainlineObjective(raid);
  if (ml) return { title: t('MAINLINE {n}/{total}', { n: raid.mainline.index + 2, total: MAINLINE_TOTAL }),
    objective: `<b>${t(ml.name)}</b><div class="prog">${t(ml.line)}</div>`, contracts: t('Other events, field jobs and burst calls wait until this lesson is done.') };
  const o = raid.script?.objective?.();
  if (o) return { title: t('TRAINING {step}/{total}', { step: o.index + 1, total: o.total }),
    objective: `<b>${t(o.title)}</b><div class="prog">${inputHint(o.progress, touch)}</div>`, contracts: '' };
  return { title: t('CONTRACTS'), objective: '', contracts: raid.contracts.map(c =>
    `<div class="c${c.have >= c.need ? ' done' : ''}"><span>${c.stars ? '★★★ ' : ''}${t(c.label)}</span><span>${c.have}/${c.need}</span></div>`).join('') };
}

// Follow controls use keys from the visible list. Unlocated contracts keep their
// progress row, but never guess a site or re-enable a marker the operator hid.
export function mapQuestHTML(raid, touch, sites = [...routeTargets(raid), ...[commTarget(raid)].filter(Boolean)]) {
  const cur = raid.route?.target?.key;
  const row = (name, detail, site, done = false) => {
    const body = `<strong>${t(name)}</strong><small>${detail}</small>`;
    return site ? `<button class="questRow" data-site="${site.key}" aria-pressed="${cur === site.key}">${body}<span>${t(cur === site.key ? 'Following' : 'Follow site')} →</span></button>`
      : `<div class="questRow${done ? ' done' : ''}">${body}</div>`;
  };
  const heading = key => `<h4>${t(key)}</h4>`, sections = [];
  if (raid.chapter) return chapterCard(raid.chapter).html;
  if (raid.approach) {
    const { title, objective } = questSummary(raid, touch);
    const site = sites.find(s => s.kind === (raid.approach.step === 'contact' ? 'training' : 'terminal'));
    return heading(title) + row(objective, '', site);
  }
  const m = raid.mainline;
  if (m?.gating) {
    const { title, objective, contracts } = questSummary(raid, touch);
    const site = m.step === 'lesson' && m.lesson && sites.find(s => s.key === `event:${m.lesson.id}`);
    sections.push(`<h4>${title}</h4>`, objective);
    if (site) sections.push(row(site.label, '', site));
    sections.push(`<div class="questRow done"><small>${contracts}</small></div>`);
  }
  if (raid.script?.objective?.()) {
    const { title, objective } = questSummary(raid, touch);
    const site = sites.find(s => s.kind === 'training' || (!raid.script.blockExtract && s.kind === 'extract'));
    sections.push(heading(title), objective);
    if (site) sections.push(row(site.label, '', site));
  } else if (raid.contracts.length && !m?.gating) {
    sections.push(heading('CONTRACTS'), ...raid.contracts.map(c => row(c.label,
      `${c.have}/${c.need}`, c.have < c.need && sites.find(s => fieldContractAt(raid, s) === c.id), c.have >= c.need)));
  }
  const lair = sites.find(s => s.kind === 'boss');
  const fitting = sites.find(s => s.kind === 'spindle');
  if (raid.nest && !raid.nest.opened && (lair || fitting)) {
    sections.push(heading('Lair gate and fittings'));
    const n = raid.nest.fittings.size, b = raid.nest.sites.filter(s => s.bearing !== null).length;
    if (fitting && n < 3) sections.push(row(fitting.label, '', fitting));
    if (lair) sections.push(row(lair.label, t(n === 3 ? 'Seat the fittings: Threefold Return' : '{items}/3 fittings · {rays}/3 bearings', { items: n, rays: b }), lair));
  }
  const missions = raid.quiet ? [] : jobLines(raid);
  if (missions.length) sections.push(heading('Field jobs'), ...missions.map(j => row(j.name, [t(j.line), ...(j.state === 'known' ? [...j.terms, 'Three stars: Backtrace Levy +75s.'].map(term => t(term)) : [])].join(' · '), sites.find(s => s.linkTo === `job:${j.id}`) || sites.find(s => s.key === `job:${j.id}`), j.state === 'done')));
  const running = new Map(eventLines(raid).map(e => [e.id, e]));
  const events = raid.evts?.list.filter(e => e.state === 'known' || running.has(e.id)) || [];
  if (events.length) sections.push(heading('Events'), ...events.map(e => row(e.name, (running.has(e.id) ? [running.get(e.id).line, ...running.get(e.id).terms] : ['Discovered']).map(term => t(term)).join(' · '), sites.find(s => s.key === `event:${e.id}`))));
  const step = commTarget(raid);
  if (step) sections.push(heading('Burst comm'), row(step.label, t('Burst comm'), sites.find(s => s.key === step.key)));
  return sections.join('') || t('No active objectives.');
}

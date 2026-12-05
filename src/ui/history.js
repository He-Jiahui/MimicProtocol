// The Threat Console (John t299u item 14): the record of every deployment, and nothing else. It
// picks no tier and sends no lift; the Deployment Lift in the north wall holds every deployment
// step. Each line is what went out, where to, and how it ended (sim/profile.js historyEntry).

import { icon } from './icons.js';
import { CLASSES, DRONES, ZONES, tierNumeral } from '../sim/data.js';
import { DISTRICTS } from '../sim/districts.js';
import { itemName, t, upper } from '../i18n/index.js';
import { districtSvg } from './district-map.js';

const OUTCOME = { unreported: ['No debrief received', '#bbc7cc'], extracted: ['EXTRACTED', '#6fe08a'], curfew: ['CURFEW', '#ffc23d'], dead: ['KILLED IN ACTION', '#e0453f'] };
const outcome = (h) => OUTCOME[h.outcome] || OUTCOME.dead;
const col = (title, html, cls = '') => `<div class="stCol ${cls}"><h3>${title}</h3><div class="box">${html}</div></div>`;
const line = (a, b, c = '') => `<div class="statline"><span>${t(a)}</span><span${c ? ` style="color:${c}"` : ''}>${b}</span></div>`;
const classArt = (id) => (CLASSES[id] ? icon(CLASSES[id].skills[0].behavior) : '');
const fmtClock = (h) => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const fmtDate = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const survived = (h) => `${Math.floor(h.seconds / 60)}:${String(h.seconds % 60).padStart(2, '0')}`;
const routeName = (h) => (h.route.length ? h.route.map((id) => t(DISTRICTS[id].name)).join(' → ') : t('Meridian South Sector'));
const cash = (v) => `${v >= 0 ? '+' : ''}${v}¤`;

export function historyDetail(h) {
  const [label, css] = outcome(h), D = h.drone && DRONES[h.drone];
  const maps = h.route.length ? `<div class="histMaps">${h.route.map((id, i) => districtSvg(id, i ? 'far' : 'first', { small: true })).join('')}</div>` : '';
  const departure = `${maps}
    ${line('Outcome', t(label), css)}
    ${h.at ? line('Deployed', fmtDate(h.at)) : ''}
    ${line('Sector', routeName(h))}
    ${line('Operator', `${t(CLASSES[h.classId]?.name || '')} · ${t('Tier {tier}', { tier: tierNumeral(h.tier) || h.tier })}`)}`;
  if (h.outcome === 'unreported') return departure;
  return `${departure}
    ${line('Survived', h.clock == null ? survived(h) : t('{minutes}m {seconds}s · exit {time}', { minutes: Math.floor(h.seconds / 60), seconds: h.seconds % 60, time: fmtClock(h.clock) }))}
    ${line('Deepest zone', t(ZONES[h.zmax]?.label || ''), ZONES[h.zmax]?.css)}
    ${line('Kills / elites', `${h.kills} / ${h.elites}`)}
    ${line('Raid level', `${h.level}`)}
    ${line('Carried value', `${h.value}`, '#ffc23d')}
    ${line('Cash change', cash(h.cash), h.cash >= 0 ? '#6fe08a' : '#e0453f')}
    ${h.pack ? line('Field pack', `${itemName({ kind: 'pack', name: h.pack })}${h.packStatus ? ` · ${t(h.packStatus)}` : ''}`) : ''}
    ${line('Insurance drone', D ? t(D.name) : t('none assigned'))}
    ${line(h.outcome === 'extracted' ? 'Cargo kept' : 'Cargo lost', h.outcome === 'extracted' ? `${h.kept}` : `${h.lost}${h.lifted ? ` · ${t('{count} lifted', { count: h.lifted })}` : ''}`)}
    ${line('Contracts done', `${h.contracts + h.ops}`)}
    ${h.boss ? line('Matron kills', '1', '#6fe08a') : ''}
    ${h.exit ? line('Left by', t(h.exit), '#6fe08a') : ''}`;
}

export function historyBody(game, phoneColumn = null) {
  const p = game.profile, H = p.history || [], S = p.stats;
  const sel = H.find((h) => h.n === game.histSel) || H.at(-1) || null;
  const count = Math.max(S.raids, H.at(-1)?.n || 0);
  const share = count ? Math.round((10 * S.extractions) / count) : 0;
  const totals = `${line('Raids', count)}${line('Extractions', S.extractions)}
    <span class="seg histShare" role="img" aria-label="${S.extractions}/${count}">${Array.from({ length: 10 }, (_, i) => `<i class="${i < share ? 'on' : ''}"></i>`).join('')}</span>
    ${line('Deaths', S.deaths || 0)}${line('Mimics killed', S.kills)}${line('Elites killed', S.elites)}${line('Matron kills', S.bossKills)}${line('Best haul', S.bestValue)}
    <div class="empty" style="margin-top:8px">${t('The Threat Console keeps the record only. Every deployment step is on the Deployment Lift in the north wall.')}</div>`;
  const rows = H.slice().reverse().map((h) => {
    const [label, css] = outcome(h);
    if (phoneColumn) return `<button type="button" class="stationItem histRow" data-act="hist" data-id="${h.n}" aria-haspopup="dialog"><b>#${h.n} · ${routeName(h)}</b><span>${t(label)}</span></button>`;
    return `<button type="button" class="histRow${h === sel ? ' sel' : ''}" data-act="hist" data-id="${h.n}" style="--out:${css}" aria-pressed="${h === sel}">
      <span class="hn">#${h.n}</span><span class="ho">${t(label)}</span><span class="hc" style="color:${CLASSES[h.classId]?.css || 'inherit'}">${classArt(h.classId)}</span>
      <span class="hr"><b>${t('TIER {tier}', { tier: tierNumeral(h.tier) || h.tier })}</b> ${routeName(h)}</span>
      <span class="hv">${h.outcome === 'unreported' ? '—' : `${survived(h)} · ${h.value} · ${cash(h.cash)}`}</span></button>`;
  }).join('') || `<div class="empty">${t('No deployment on record yet.')}</div>`;
  if (phoneColumn) return phoneColumn('ALL DEPLOYMENTS', rows) + phoneColumn('RECORD', totals);
  return col(t('RECORD'), totals, 'narrow')
    + col(`${t('ALL DEPLOYMENTS')} <small>${H.length}</small>`, `<div class="histList">${rows}</div>`)
    + col(sel ? t('DEPLOYMENT #{n}', { n: sel.n }) : t('DEPLOYMENT'), sel ? historyDetail(sel) : `<div class="empty">${t('No deployment on record yet.')}</div>`, 'narrow');
}

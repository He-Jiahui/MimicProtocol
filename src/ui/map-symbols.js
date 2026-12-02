// One set of pictures for canvas pins, the legend and route buttons: flat silhouettes from
// the mark sheets, tinted by kind and state, with a dark halo that separates them from busy
// streets. A boss gate is a demon's head, a broker an offered coin, an exit a helicopter.
import { COMM_COLOR } from '../sim/comms.js';
import { EVENT_COL } from '../sim/events.js';
import { exitInfo } from '../sim/jobs.js';
import { t } from '../i18n/index.js';
import { icon, drawArt } from './icons.js';

const symbols = {
  comm: { label: 'Burst comm', color: COMM_COLOR, art: 'comm' },
  event: { label: 'Event', color: '#ffe08a', art: 'event' },
  job: { label: 'Field job', color: '#ffd76a', art: 'job' },
  closedExit: { label: 'Unavailable exit', color:'#ffa53a', art:'extract' },
  extract: { label: 'Extraction', color: '#52f08a', art: 'extract' },
  key: { label: 'Key search', color: '#ffe894', art: 'map_key' },
  door: { label: 'Locked door', color: '#ff887d', art: 'door' },
  task: { label: 'Task site', color: '#a2e8ff', art: 'task' },
  boss: { label: 'Boss', color: '#ff2e9a', art: 'boss' },
  broker: { label: 'Broker', color: '#ffc23d', art: 'broker' },
  nest: { label: 'Nest', color: '#ff5aa8', art: 'nest' },
  shrine: { label: 'Shrine', color: '#ff788b', art: 'shrine' },
  terminal: { label: 'Terminal', color: '#acbdff', art: 'terminal' },
  passage: { label: 'Passage', color: '#ff9230', art: 'passage' },
  cache: { label: 'Supply cache', color: '#58d8ff', art: 'cache' },
  spindle: { label: 'Spindle', color: '#9fe8ff', art: 'spindle' },
  // The operator's own pin: a flag on a staff.
  pin: { label: 'Your pin', color: '#f4fbff', art: 'pin' },
  // The surveyed base map (sim/landmarks.js): a named place, a way underground, a lift and a
  // mall tower, whose storey count is written under its mark.
  scene: { label: 'Named place', color: '#c9a2ff', art: 'scene' },
  underground: { label: 'Underground entrance', color: '#c9a2ff', art: 'underground' },
  lift: { label: 'Lift', color: '#9fd6e6', art: 'lift' },
  tower: { label: 'Tower floors', color: '#7fe9ff', art: 'tower' },
};
export function markerStyle(raid, o) {
  let shape = 'task', color;
  if (o.kind === 'comm') shape = 'comm';
  else if (o.kind === 'event') {
    shape = 'event'; color = `rgb(${EVENT_COL[raid.evts.list[o.id].kind].map((c) => Math.round(c * 255)).join(',')})`;
  } else if (o.kind === 'job') shape = raid.jobs.list[o.id].ready ? 'extract' : 'job';
  else if (o.kind === 'extract') { shape = exitInfo(raid, raid.world.pois[o.id]).open ? 'extract' : 'closedExit'; }
  else if (o.kind === 'door') { shape = 'door'; if (raid.keys.has(o.id)) color = '#ffd040'; }
  else if (o.kind === 'lead' || o.kind === 'foundkey') shape = 'key';
  else if (Object.hasOwn(symbols, o.kind)) shape = o.kind;
  return { shape, color: color || symbols[shape].color };
}

export function symbolHTML({ shape, color }) {
  const glyph = icon(symbols[shape].art, color).replace('class="art ', 'class="siteSymbol art ');
  return shape === 'closedExit' ? `<span class="closedExit">${glyph}</span>` : glyph;
}
const wardSymbols = new Set(['task', 'pin', 'scene', 'underground', 'lift', 'tower']);
export const legendHTML = (chapter = false) => Object.entries(symbols).filter(([shape]) => !chapter || wardSymbols.has(shape)).map(([shape, { color, label }]) => `<span>${symbolHTML({ shape, color })}${t(label)}</span>`).join('');
export function clocksHTML(clocks) {
  return clocks.map((c) => `<span class="siteClock"><svg aria-hidden="true" viewBox="0 0 20 20"><circle cx="10" cy="10" r="7"/><circle cx="10" cy="10" r="7" pathLength="100" stroke="${c.color}" stroke-dasharray="${Math.round(c.fraction * 100)} 100" transform="rotate(-90 10 10)"/></svg>${t(c.label)} ${t('{s} s', { s: c.seconds })}</span>`).join('');
}
// m.unit scales a 16-unit pin. Until the sheet has loaded, a plain dot stands in.
export function drawSymbol(ctx, m) {
  const size = 19 * m.unit;
  ctx.save();
  if (!drawArt(ctx, symbols[m.shape].art, m.px, m.py, size, m.color)) {
    ctx.beginPath(); ctx.arc(m.px, m.py, 4 * m.unit, 0, Math.PI * 2);
    ctx.fillStyle = m.color; ctx.fill(); ctx.strokeStyle = '#081219'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  if (m.shape === 'closedExit') {
    const d = 6*m.unit;
    ctx.beginPath(); ctx.moveTo(m.px-d,m.py+d); ctx.lineTo(m.px+d,m.py-d);
    ctx.lineWidth = 4*m.unit; ctx.strokeStyle = '#081219'; ctx.stroke();
    ctx.lineWidth = 2*m.unit; ctx.strokeStyle = 'white'; ctx.stroke();
  }
  ctx.restore();
}
// Every marker kind the maps draw has a symbol and a legend name.
export const symbolOf = (shape) => symbols[shape];

// One set of paths for canvas pins, the legend and route buttons. Coordinates fit a
// 16-unit square; a dark under-stroke separates the silhouettes from busy streets.
import { COMM_COLOR } from '../sim/comms.js';
import { EVENT_COL } from '../sim/events.js';
import { exitInfo } from '../sim/jobs.js';
import { t } from '../i18n/index.js';

const symbols = {
  comm: { label: 'Burst comm', color: COMM_COLOR, paths: [[-8,0, -4,0, -2,-6, 1,6, 4,0, 8,0]] },
  event: { label: 'Event', color: '#ffe08a', paths: [[0,-7, 7,5, -7,5, 0,-7]] },
  job: { label: 'Field job', color: '#ffd76a', paths: [[-6,-3, 6,-3, 6,5, -6,5, -6,-3], [-3,-3, -3,-6, 3,-6, 3,-3]] },
  extract: { label: 'Extraction', color: '#52f08a', paths: [[-5,6, -5,-6, 2,-6], [-2,1, 7,1, 3,-3], [7,1, 3,5]] },
  key: { label: 'Key search', color: '#ffe894', paths: [[-6,-3, -3,-6, 0,-3, -3,0, -6,-3], [-2,-2, 5,5, 7,3], [2,2, 4,0]] },
  door: { label: 'Locked door', color: '#ff887d', paths: [[-5,6, -5,-6, 5,-6, 5,6], [1,0, 3,0]] },
  task: { label: 'Task site', color: '#a2e8ff', paths: [[0,-6, 6,0, 0,6, -6,0, 0,-6]] },
  // The operator's own pin: a flag on a staff.
  pin: { label: 'Your pin', color: '#f4fbff', paths: [[-4,7, -4,-7], [-4,-7, 6,-4, -4,-1]] },
  // The surveyed base map (sim/landmarks.js): a named place, a way underground, a lift plate
  // and a mall tower, whose storey count is written under its mark.
  scene: { label: 'Named place', color: '#c9a2ff', fill: true, paths: [[-4.5,-4.5, 4.5,-4.5, 4.5,4.5, -4.5,4.5, -4.5,-4.5]] },
  underground: { label: 'Underground entrance', color: '#c9a2ff', paths: [[-6,6, -6,-2, -2,-6, 2,-6, 6,-2, 6,6], [0,-2, 0,5], [-3,2, 0,5, 3,2]] },
  lift: { label: 'Lift', color: '#9fd6e6', paths: [[-4,-6, 4,-6, 4,6, -4,6, -4,-6], [-2,-1, 0,-3.5, 2,-1], [-2,1, 0,3.5, 2,1]] },
  tower: { label: 'Tower floors', color: '#7fe9ff', paths: [[-5,6, -5,-6, 5,-6, 5,6, -5,6], [-5,-2, 5,-2], [-5,2, 5,2]] },
};
export function markerStyle(raid, o) {
  let shape = 'task', color;
  if (o.kind === 'comm') shape = 'comm';
  else if (o.kind === 'event') {
    shape = 'event'; color = `rgb(${EVENT_COL[raid.evts.list[o.id].kind].map((c) => Math.round(c * 255)).join(',')})`;
  } else if (o.kind === 'job') shape = raid.jobs.list[o.id].ready ? 'extract' : 'job';
  else if (o.kind === 'extract') { shape = 'extract'; if (!exitInfo(raid, raid.world.pois[o.id]).open) color = '#ffa53a'; }
  else if (o.kind === 'door') { shape = 'door'; if (raid.keys.has(o.id)) color = '#ffd040'; }
  else if (o.kind === 'lead' || o.kind === 'foundkey') shape = 'key';
  else if (['pin', 'scene', 'underground', 'lift', 'tower'].includes(o.kind)) shape = o.kind;
  else color = { boss: '#ff2e9a', broker: '#ffc23d', nest: '#ff5aa8', shrine: '#ff788b', terminal: '#acbdff', passage: '#ff9230', cache: '#58d8ff', spindle: '#9fe8ff' }[o.kind];
  return { shape, color: color || symbols[shape].color };
}

export function symbolHTML({ shape, color }) {
  const d = symbols[shape].paths.map((path) => `M${path.slice(0, 2)}L${path.slice(2)}`).join('');
  return `<svg class="siteSymbol" aria-hidden="true" viewBox="-10 -10 20 20" fill="${symbols[shape].fill ? color : 'none'}" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="${d}"/></svg>`;
}
export const legendHTML = () => Object.entries(symbols).map(([shape, { color, label }]) => `<span>${symbolHTML({ shape, color })}${t(label)}</span>`).join('');
export function clocksHTML(clocks) {
  return clocks.map((c) => `<span class="siteClock"><svg aria-hidden="true" viewBox="0 0 20 20"><circle cx="10" cy="10" r="7"/><circle cx="10" cy="10" r="7" pathLength="100" stroke="${c.color}" stroke-dasharray="${Math.round(c.fraction * 100)} 100" transform="rotate(-90 10 10)"/></svg>${t(c.label)} ${t('{s} s', { s: c.seconds })}</span>`).join('');
}
export function drawSymbol(ctx, m) {
  ctx.save(); ctx.translate(m.px, m.py); ctx.scale(m.unit, m.unit);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  for (const path of symbols[m.shape].paths) {
    ctx.moveTo(path[0], path[1]);
    for (let i = 2; i < path.length; i += 2) ctx.lineTo(path[i], path[i + 1]);
  }
  ctx.strokeStyle = '#081219'; ctx.lineWidth = 5; ctx.stroke();
  if (symbols[m.shape].fill) { ctx.fillStyle = m.color; ctx.fill(); ctx.lineWidth = 1; ctx.stroke(); }
  else { ctx.strokeStyle = m.color; ctx.lineWidth = 2.4; ctx.stroke(); }
  ctx.restore();
}
// Every marker kind the maps draw has a symbol and a legend name.
export const symbolOf = (shape) => symbols[shape];

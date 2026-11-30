// Map illustrations for the Deployment Lift and the Threat Console's record (John t298u item 7):
// a district is chosen from a drawn sheet with its marks, never from a bare name. Streets are laid
// out fresh each raid, so a sheet is a schematic: the district's own street pattern, the
// named places it always books (sim/districts.js), and where insertion, the dispatch terminal,
// the extraction and the Ledger Crossing sit on a typical draw. Flat strokes, no ornament.

import { DISTRICTS, NAMES, PASSAGE } from '../sim/districts.js';
import { t } from '../i18n/index.js';

// Street pattern by district: grid cells, the share of lots built, park rings, piers or rails.
const THEME = {
  city: { ink: '#58d8ff', lot: '#173440', grid: 6, built: 0.9 },
  homes: { ink: '#ffc23d', lot: '#2d2b1d', grid: 5, built: 0.72, green: 2 },
  fringe: { ink: '#6fe08a', lot: '#1a2f25', grid: 4, built: 0.5, green: 5 },
  harbor: { ink: '#4de1ff', lot: '#18293a', grid: 5, built: 0.62, piers: true },
  yards: { ink: '#f59a72', lot: '#2f231b', grid: 5, built: 0.55, rails: true },
};
export const MAP_MARKS = {
  insert: { col: '#6fe08a', label: 'Insertion' },
  terminal: { col: '#ffc23d', label: 'Dispatch terminal' },
  extract: { col: '#6fe08a', label: 'Extraction' },
  crossing: { col: '#58d8ff', label: PASSAGE },
};

// A small seeded generator, so a district's sheet is the same every time it is drawn.
function rand(key) {
  let s = 2166136261;
  for (const ch of key) s = Math.imul(s ^ ch.charCodeAt(0), 16777619) >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// One district's sheet in a 120 x 100 box. Leg 'first' crosses out over the water on its east
// edge; 'far' is reached over the water on its west edge.
export function districtLayout(id, leg = 'first') {
  const T = THEME[id], D = DISTRICTS[id];
  if (!T || !D) return null;
  const r = rand(id), n = T.grid, step = 100 / n, east = leg === 'first', x0 = east ? 0 : 20, lots = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) lots.push({ x: x0 + i * step + 2, y: j * step + 2, w: step - 4, h: step - 4, built: r() < T.built, i, j });
  // Named places take lots in a shuffled order, never the insertion corner.
  const order = lots.filter((l) => !(l.j === n - 1 && l.i === (east ? 0 : n - 1))).map((l) => [r(), l]).sort((a, b) => a[0] - b[0]).map(([, l]) => l);
  const places = D.features.map((f, k) => ({ id: f, name: NAMES[f] || f, n: k + 1, x: order[k].x + order[k].w / 2, y: order[k].y + order[k].h / 2 }));
  // The terminal and the extraction take the next free lots, so no mark sits on another.
  const term = order[D.features.length], exit = order.slice(D.features.length + 1).find((l) => l.j === 0) || order[D.features.length + 1];
  const marks = [
    east ? { kind: 'insert', x: 6, y: 94 } : { kind: 'insert', x: 10, y: 56 },
    { kind: 'terminal', x: term.x + term.w / 2, y: term.y + term.h / 2 },
    { kind: 'extract', x: exit.x + exit.w / 2, y: exit.y + exit.h / 2 },
  ];
  if (east) marks.push({ kind: 'crossing', x: 110, y: 56 });
  return { id, name: D.name, leg, theme: T, lots, places, marks, water: east ? [100, 120] : [0, 20] };
}

function markSvg(m) {
  const { col } = MAP_MARKS[m.kind], { x, y } = m;
  if (m.kind === 'insert') return `<path class="mk mk-insert" d="M${x - 4} ${y - 4}h8l-4 7z" fill="${col}"/>`;
  if (m.kind === 'terminal') return `<path class="mk mk-terminal" d="M${x} ${y - 4.5}l4.5 4.5-4.5 4.5-4.5-4.5z" fill="${col}"/>`;
  if (m.kind === 'extract') return `<g class="mk mk-extract"><rect x="${x - 4}" y="${y - 4}" width="8" height="8" fill="none" stroke="${col}" stroke-width="1.6"/><path d="M${x} ${y - 2.5}l2.5 3h-5z" fill="${col}"/></g>`;
  return `<g class="mk mk-crossing" stroke="${col}" stroke-width="1.6" fill="none"><path d="M${x - 8} ${y - 3}h14M${x - 8} ${y + 3}h14"/><path d="M${x + 3} ${y - 6}l5 6-5 6"/></g>`;
}

// The sheet as inline SVG; small drops the place numbers for a thumbnail. An unnamed leg
// (Command's draw) is an unsurveyed sheet.
export function districtSvg(id, leg = 'first', { small = false } = {}) {
  const L = districtLayout(id, leg);
  if (!L) return drawSvg(small);
  const T = L.theme, [w0, w1] = L.water, parts = [`<rect x="${w0}" y="0" width="${w1 - w0}" height="100" fill="#0d2a3a"/>`];
  for (const l of L.lots) parts.push(`<rect x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}" fill="${l.built ? T.lot : 'none'}" stroke="${T.ink}" stroke-opacity="${l.built ? 0.35 : 0.18}" stroke-width="0.6"${l.built ? '' : ' stroke-dasharray="2 2"'}/>`);
  const r = rand(id + ':extras'), land0 = leg === 'first' ? 0 : 20;
  for (let k = 0; k < (T.green || 0); k++) parts.push(`<circle cx="${(land0 + 8 + r() * 84).toFixed(1)}" cy="${(8 + r() * 84).toFixed(1)}" r="${(3 + r() * 4).toFixed(1)}" fill="#2f6b45" fill-opacity="0.55"/>`);
  if (T.piers) for (let k = 0; k < 4; k++) parts.push(`<rect x="${leg === 'first' ? 100 : 6}" y="${12 + k * 22}" width="14" height="4" fill="${T.ink}" fill-opacity="0.45"/>`);
  if (T.rails) for (let k = 0; k < 3; k++) parts.push(`<path d="M${land0} ${30 + k * 18}h100" stroke="${T.ink}" stroke-opacity="0.55" stroke-width="0.8" stroke-dasharray="1.5 1"/>`);
  for (const pl of L.places) {
    parts.push(`<circle class="mk mk-place" cx="${pl.x}" cy="${pl.y}" r="${small ? 3 : 4.2}" fill="${T.ink}"/>`);
    if (!small) parts.push(`<text x="${pl.x}" y="${pl.y + 1.9}" text-anchor="middle" font-size="5.4" font-weight="700" fill="#061016">${pl.n}</text>`);
  }
  for (const m of L.marks) parts.push(markSvg(m));
  return `<svg class="mapArt" viewBox="0 0 120 100" role="img" aria-label="${t(L.name)}" data-district="${id}" data-leg="${leg}">${parts.join('')}</svg>`;
}
function drawSvg(small) {
  const parts = ['<rect x="0" y="0" width="120" height="100" fill="#0b161c"/>'];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) parts.push(`<rect x="${2 + i * 19.6}" y="${2 + j * 19.6}" width="15.6" height="15.6" fill="none" stroke="#71868e" stroke-opacity="0.3" stroke-width="0.6" stroke-dasharray="2 2"/>`);
  parts.push(`<text x="60" y="${small ? 62 : 64}" text-anchor="middle" font-size="${small ? 34 : 40}" font-weight="700" fill="#71868e" fill-opacity="0.7">?</text>`);
  return `<svg class="mapArt draw" viewBox="0 0 120 100" role="img" aria-label="${t("Command's draw")}" data-district="draw">${parts.join('')}</svg>`;
}

// The mark symbols of a sheet and its numbered named places, as a legend.
export function mapLegend(id, leg = 'first') {
  const L = districtLayout(id, leg);
  const sym = (kind) => `<svg class="legendMark" viewBox="-8 -8 16 16" aria-hidden="true">${markSvg({ kind, x: 0, y: 0 })}</svg>`;
  const kinds = leg === 'first' ? ['insert', 'terminal', 'extract', 'crossing'] : ['insert', 'terminal', 'extract'];
  const marks = kinds.map((k) => `<span>${sym(k)}${t(MAP_MARKS[k].label)}</span>`).join('');
  const places = L ? L.places.map((pl) => `<span><b style="background:${L.theme.ink}">${pl.n}</b>${t(pl.name)}</span>`).join('') : '';
  return `<div class="mapLegend">${marks}${places}</div>`;
}

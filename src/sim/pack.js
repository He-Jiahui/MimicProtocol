// Field pack grid (docs 61, 64 package 4). Pure helpers, no raid or RNG. A pack is
// {w, h, kg}; a carried piece keeps its place as `at = {x, y, r}`, r = 1 when turned a
// quarter. Turning buys a different fit, never extra cells.

import { SEALED, SELLABLES, MEDKIT, OTHER_CARGO, CARRY_FREE_KG, CARRY_SLOW_PER_KG, CARRY_MIN_SPEED, FOLDED_PACK, DRONE_CASE } from './data.js';

const SELL = new Map(SELLABLES.map((s) => [s.name, s]));
const LOOSE = { w: 1, h: 1, kg: 0.5 };

// Footprint and weight. Every piece of equipment is a sealed 2 by 2 parcel; a spare pack folds flat.
export function footprint(it) {
  if (it.kind === 'gear') return SEALED;
  if (it.kind === 'med') return MEDKIT;
  if (it.kind === 'drone') return DRONE_CASE;
  if (it.kind === 'pack') return { ...FOLDED_PACK, kg: it.kg };
  return SELL.get(it.name) || OTHER_CARGO[it.name] || LOOSE;
}
export const weight = (it) => footprint(it).kg;
export function dims(it, r = 0) { const f = footprint(it); return r ? [f.h, f.w] : [f.w, f.h]; }

// Cells taken by every placed piece except `skip`.
export function occupancy(pack, items, skip = null) {
  const g = new Uint8Array(pack.w * pack.h);
  for (const it of items) if (it !== skip && it.at) mark(pack, g, it, it.at);
  return g;
}
export function mark(pack, g, it, at) {
  const [w, h] = dims(it, at.r);
  for (let y = at.y; y < at.y + h; y++) for (let x = at.x; x < at.x + w; x++) g[y * pack.w + x] = 1;
}
export function fitsAt(pack, g, it, x, y, r = 0) {
  const [w, h] = dims(it, r);
  if (x < 0 || y < 0 || x + w > pack.w || y + h > pack.h) return false;
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (g[yy * pack.w + xx]) return false;
  return true;
}
// First free place, row by row, upright before turned.
export function findSpot(pack, g, it) {
  for (const r of [0, 1]) for (let y = 0; y < pack.h; y++) for (let x = 0; x < pack.w; x++) if (fitsAt(pack, g, it, x, y, r)) return { x, y, r };
  return null;
}

// Densest = smallest enclosing rectangle; prefer fewer rows for equal area. Any
// feasible arrangement can be translated to the top left of one of these rectangles.
export function denseLayout(pack, pieces) {
  const area = pieces.reduce((n, it) => { const [w, h] = dims(it); return n + w * h; }, 0);
  if (!area) return [];
  if (area > pack.w * pack.h) return null;
  const boxes = [];
  for (let h = 1; h <= pack.h; h++) for (let w = Math.ceil(area / h); w <= pack.w; w++) boxes.push({ w, h });
  boxes.sort((a, b) => a.w * a.h - b.w * b.h || a.h - b.h);
  for (const box of boxes) {
    const places = layoutIn(box, pieces);
    if (places) return places;
  }
  return null;
}

// Same-sized pieces are interchangeable in the geometry search. The result addresses
// each original piece separately. No time limit or heuristic rejection.
function layoutIn(pack, pieces) {
  const { w, h: rows } = pack, out = Array(pieces.length), groups = new Map(), singles = [];
  let area = 0;
  for (const [i, it] of pieces.entries()) {
    const [a, b] = dims(it), wide = Math.max(a, b), short = Math.min(a, b);
    area += a * b;
    if (short > Math.min(w, rows) || wide > Math.max(w, rows)) return null;
    if (wide === 1) { singles.push(i); continue; }
    const key = `${wide}:${short}`;
    if (!groups.has(key)) groups.set(key, { wide, short, indices: [] });
    groups.get(key).indices.push(i);
  }
  const shapes = [...groups.values()].sort((a, b) => b.wide * b.short - a.wide * a.short);
  const bars = shapes.findIndex(g => g.wide === 3 && g.short === 1);
  if (shapes.some(g => g.wide === g.short && g.indices.length > Math.floor(w / g.wide) * Math.floor(rows / g.short))) return null;
  // Dense loads often contain whole bands of identical rectangles. Try peeling one
  // off the longer edge first, solving a smaller rectangle. A failed strip is only
  // a shortcut that missed: the unrestricted search still checks this rectangle.
  const across = w > rows, edge = across ? rows : w;
  for (const { wide, short, indices } of shapes) {
    const count = edge / short, depth = (across ? w : rows) - wide;
    if (!Number.isInteger(count) || indices.length < count || depth < wide) continue;
    const strip = new Set(indices.slice(-count));
    const core = layoutIn(across ? { w: depth, h: rows } : { w, h: depth }, pieces.filter((_, i) => !strip.has(i)));
    if (core) {
      let pos = 0, j = 0;
      return pieces.map((it, i) => {
        if (!strip.has(i)) return core[j++];
        const p = pos; pos += short;
        return { x: across ? depth : p, y: across ? p : depth, r: Number(dims(it)[0] !== (across ? wide : short)) };
      });
    }
    break;
  }
  const skyline = Array(w).fill(0), left = shapes.map(g => g.indices.length), failed = new Set();
  // A straight three-cell bar uses one of each diagonal colour in either turn.
  // Track unused cells of each colour to rule out impossible near-full tilings.
  const colours = [0, 0, 0];
  for (let x = 0; x < w; x++) for (let y = 0; y < rows; y++) colours[(x + y) % 3]++;
  function colour(x, y, pw, ph, delta) {
    if (bars < 0) return;
    for (let dx = 0; dx < pw; dx++) for (let dy = 0; dy < ph; dy++) colours[(x + dx + y + dy) % 3] += delta;
  }
  // The first open cell must start a rectangle, contain a single, or stay empty.
  // Reserve the latter two as holes; assign the actual singles only after all larger
  // pieces fit. This avoids searching permutations of (potentially hundreds of) units.
  function search(remaining, holes) {
    if (!remaining) return true;
    if (bars >= 0 && Math.min(...colours) < left[bars]) return false;
    const y = Math.min(...skyline), x = skyline.indexOf(y);
    const key = skyline.join(',') + ':' + left.join(',');
    if (failed.has(key)) return false;
    for (let j = 0; j < shapes.length; j++) {
      if (!left[j]) continue;
      const { wide, short, indices } = shapes[j];
      for (const [pw, ph] of wide === short ? [[wide, short]] : [[wide, short], [short, wide]]) {
        if (x + pw > w || y + ph > rows) continue;
        let end = x;
        while (end < x + pw && skyline[end] === y) end++;
        if (end < x + pw) continue;
        const i = indices[indices.length - left[j]];
        skyline.fill(y + ph, x, end); left[j]--; colour(x, y, pw, ph, -1);
        if (search(remaining - 1, holes)) {
          out[i] = { x, y, r: Number(dims(pieces[i])[0] !== pw) }; return true;
        }
        left[j]++; skyline.fill(y, x, end); colour(x, y, pw, ph, 1);
      }
    }
    if (holes) {
      skyline[x]++; colour(x, y, 1, 1, -1);
      if (search(remaining, holes - 1)) return true;
      skyline[x]--; colour(x, y, 1, 1, 1);
    }
    failed.add(key);
    return false;
  }
  if (!search(pieces.length - singles.length, w * rows - area + singles.length)) return null;
  const grid = new Uint8Array(w * rows);
  out.forEach((at, i) => mark(pack, grid, pieces[i], at));
  let cell = 0;
  for (const i of singles) {
    while (grid[cell]) cell++;
    out[i] = { x: cell % w, y: Math.floor(cell / w), r: 0 }; cell++;
  }
  return out;
}

// Preview a sequence without mutating any item. Keep manual placements whenever a
// direct fit exists; otherwise repack every accepted piece plus the candidate together.
export function planFit(pack, carried, incoming, freeMedPockets = 0) {
  const pieces = carried.filter(it => it.at), places = pieces.map(it => it.at);
  const existing = pieces.length, grid = occupancy(pack, pieces), plan = [];
  let moved = false;
  for (const item of incoming) {
    if (item.kind === 'med' && freeMedPockets > 0) {
      freeMedPockets--;
      plan.push({ item, pocket: true });
      continue;
    }
    let at = findSpot(pack, grid, item);
    if (!at) {
      const dense = denseLayout(pack, [...pieces, item]);
      if (!dense) { plan.push({ item, at: null }); continue; }
      at = dense.pop(); grid.fill(0); moved = true;
      dense.forEach((pos, i) => { places[i] = pos; mark(pack, grid, pieces[i], pos); });
    }
    plan.push({ item, at }); pieces.push(item); places.push(at); mark(pack, grid, item, at);
  }
  let i = existing;
  for (const entry of plan) if (entry.at) entry.at = places[i++];
  return { plan, moves: moved ? pieces.slice(0, existing).map((item, j) => ({ item, at: places[j] })) : [] };
}

// Pack loose pieces into an empty bay in any order and turn (a drone bay is a few cells, so
// a full search is cheap). Returns one place per piece, or null when they cannot all fit.
export function packAll(w, h, pieces) {
  const bay = { w, h }, g = new Uint8Array(w * h), out = new Array(pieces.length);
  let area = 0;
  for (const it of pieces) { const [a, b] = dims(it); area += a * b; }
  if (area > w * h) return null;
  const order = pieces.map((it, i) => i).sort((a, b) => { const [aw, ah] = dims(pieces[a]), [bw, bh] = dims(pieces[b]); return bw * bh - aw * ah; });
  const place = (k) => {
    if (k === order.length) return true;
    const it = pieces[order[k]];
    for (const r of [0, 1]) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!fitsAt(bay, g, it, x, y, r)) continue;
      const at = { x, y, r };
      mark(bay, g, it, at);
      out[order[k]] = at;
      if (place(k + 1)) return true;
      const [pw, ph] = dims(it, r);
      for (let yy = y; yy < y + ph; yy++) for (let xx = x; xx < x + pw; xx++) g[yy * w + xx] = 0;
    }
    return false;
  };
  return place(0) ? out : null;
}

// Everything carried counts, the bag itself and ready supplies included (doc 61).
export function loadKg(pack, items, pockets = []) {
  let kg = pack.kg || 0;
  for (const it of items) kg += weight(it);
  for (const it of pockets) if (it) kg += weight(it);
  return Math.round(kg * 100) / 100;
}
// 10 kg ride free, then 2.5% slower a kilogram, never below 75% of base speed (doc 64, start).
// `free` is the operator's free carry: 10 kg plus Conditioning's share.
export const speedMul = (kg, free = CARRY_FREE_KG) => Math.max(CARRY_MIN_SPEED, 1 - CARRY_SLOW_PER_KG * Math.max(0, kg - free));

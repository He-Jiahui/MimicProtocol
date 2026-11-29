// One convex floor polygon per rectangle of equal height and door ownership. Every
// portal is an actual shared cell edge. Corner contact, tall ledges and one-way drops
// create no links. The district has one walkable surface per (x,z), including decks.
import { OCCUPIED, TRAFFIC } from './cars.js';
import { STEP } from './height.js';
import { clamp } from '../core/math.js';

// Tuning guess: bound polygon size so a street's centroid represents its entrances.
const SPAN = 12;
const meshes = new WeakMap();
export function navMesh(w, stamp = w.meshVer) {
  const hit = meshes.get(w);
  if (hit && hit.stamp === stamp) return hit.mesh;
  const S = w.size, lanes = w.trafficLanes, face = new Int32Array(S * S).fill(-1), polys = [];
  // A window is its own conditional face, even before the glass breaks.
  const gates = new Int16Array(w.doorCell);
  for (const win of w.windows) gates[win.cell] = -1 - win.id;
  // Moving vehicles are transient cover, not permanent holes in the walking guide.
  const pavement = raw => raw === 0 || raw === OCCUPIED || raw === TRAFFIC;
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    const i = z * S + x, gate = gates[i], floor = w.floor[i], lane = lanes?.[i] || 0;
    if (face[i] >= 0 || (!gate && !pavement(w.grid[i]))) continue;
    const fits = (j) => face[j] < 0 && gates[j] === gate && (gate || pavement(w.grid[j])) && w.floor[j] === floor && (!lanes || lanes[j] === lane);
    let x1 = x + 1, z1 = z + 1;
    while (!(lane & 1) && x1 < S && x1 - x < SPAN && fits(z * S + x1)) x1++;
    rows: while (!(lane & 2) && z1 < S && z1 - z < SPAN) {
      for (let k = x; k < x1; k++) if (!fits(z1 * S + k)) break rows;
      z1++;
    }
    const id = polys.length;
    for (let row = z; row < z1; row++) face.fill(id, row * S + x, row * S + x1);
    polys.push({ id, x, z, x1, z1, cx: (x + x1) / 2, cz: (z + z1) / 2, floor, gate, lane, edges: [] });
  }
  // Visit east and south edges once. A run against one neighbour is one portal.
  function join(a, vertical, line, lo, hi) {
    const other = vertical ? (k) => face[k * S + line] : (k) => face[line * S + k];
    while (lo < hi) {
      const id = other(lo), b = polys[id];
      let end = lo + 1;
      while (end < hi && other(end) === id) end++;
      if (b && Math.abs(a.floor - b.floor) <= STEP) {
        const mid = (lo + end) / 2, x = vertical ? line : mid, z = vertical ? mid : line;
        const cost = Math.hypot(a.cx - x, a.cz - z) + Math.hypot(b.cx - x, b.cz - z);
        const edge = { a, b, vertical, line, lo, hi: end, cost };
        a.edges.push(edge); b.edges.push(edge);
      }
      lo = end;
    }
  }
  for (const a of polys) {
    if (a.x1 < S) join(a, true, a.x1, a.z, a.z1);
    if (a.z1 < S) join(a, false, a.z1, a.x, a.x1);
  }
  const mesh = { polys, at: (x, z) => x >= 0 && z >= 0 && x < S && z < S ? polys[face[Math.floor(z) * S + Math.floor(x)]] : undefined };
  meshes.set(w, { stamp, mesh });
  return mesh;
}

// Open and bump-open doors are walking links. A key alone never opens a link.
// A known hard door may be used *only* to explain a failed route. Unseen gates
// are indistinguishable from walls and never contribute a reason or a waypoint.
export function traversable(raid, p) {
  if (!p) return false;
  if (p.gate < 0) return raid.windows[-1 - p.gate].broken;
  if (!p.gate) {
    if (p.lane) {
      const w = raid.world;
      for (let z = p.z; z < p.z1; z++) for (let x = p.x; x < p.x1; x++) if (w.grid[z * w.size + x] === TRAFFIC) return false;
    }
    return true;
  }
  const st = raid.doors[p.gate - 1];
  return st.state === 'open' || st.state === 'closed';
}
function identified(raid, p) {
  if (p.gate <= 0) return false;
  const st = raid.doors[p.gate - 1];
  return st.seen || st.lead || raid.keys.has(p.gate - 1);
}

class Frontier {
  nodes = [];
  push(node) {
    const a = this.nodes;
    let i = a.length;
    while (i) { const parent = (i - 1) >> 1; if (a[parent].f <= node.f) break; a[i] = a[parent]; i = parent; }
    a[i] = node;
  }
  pop() {
    const a = this.nodes, top = a[0], tail = a.pop();
    if (a.length) {
      let i = 0, c;
      while ((c = i * 2 + 1) < a.length) {
        if (c + 1 < a.length && a[c + 1].f < a[c].f) c++;
        if (a[c].f >= tail.f) break;
        a[i] = a[c]; i = c;
      }
      a[i] = tail;
    }
    return top;
  }
}

// Reverse A* starts in the (often tiny) destination room. A sealed room with no
// known entrance exhausts immediately. A hard-door penalty exceeds any simple
// walking path, so even a long open detour beats directions to a known blocker.
export function corridor(raid, mesh, start, goals) {
  const q = new Frontier(), best = new Map(), penalty = mesh.polys.length * 3 * SPAN;
  const add = (poly, g, edge, next, goal) => {
    if ((best.get(poly)?.g ?? Infinity) <= g) return;
    const node = { poly, g, f: g + Math.hypot(poly.cx - start.cx, poly.cz - start.cz), edge, next, goal };
    best.set(poly, node); q.push(node);
  };
  for (const [p, goal] of goals) add(p, traversable(raid, p) ? 0 : penalty, null, null, goal);
  while (q.nodes.length) {
    const n = q.pop();
    if (best.get(n.poly) !== n) continue;
    if (n.poly === start) return n;
    for (const edge of n.poly.edges) {
      const p = n.poly === edge.a ? edge.b : edge.a, open = traversable(raid, p);
      if (open || identified(raid, p)) add(p, n.g + edge.cost + (open ? 0 : penalty), edge, n, n.goal);
    }
  }
  return null;
}

const point = (x, z) => ({ x, z });
const cross = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
const same = (a, b) => a.x === b.x && a.z === b.z;
const inset = (q, p, r) => point(clamp(q.x, p.x + r, p.x1 - r), clamp(q.z, p.z + r, p.z1 - r));
// Points on an inset edge can differ by floating-point dust after a long drive or walk.
const append = (out, p) => { const q = out.at(-1); if (!q || Math.abs(q.x - p.x) > 1e-7 || Math.abs(q.z - p.z) > 1e-7) out.push(p); };

// Pull a taut polyline through ordered left/right portal segments. Each crossing
// has two segments, one radius back on each floor. Between them the whole operator
// fits in the opening; between crossings the line stays in an inset convex face.
function pull(start, portals, end) {
  portals.push([end, end]);
  let apex = start, left = start, right = start, li = 0, ri = 0;
  const path = [start];
  for (let i = 0; i < portals.length; i++) {
    const [l, r] = portals[i];
    if (cross(apex, right, r) >= 0) {
      if (same(apex, right) || cross(apex, left, r) < 0) { right = r; ri = i; }
      else { append(path, left); apex = left; right = left; i = ri = li; continue; }
    }
    if (cross(apex, left, l) <= 0) {
      if (same(apex, left) || cross(apex, right, l) > 0) { left = l; li = i; }
      else { append(path, right); apex = right; left = right; i = li = ri; }
    }
  }
  append(path, end);
  return path;
}

// Remove partition-only turns. Split the segment at each cell boundary. The
// expanded box of each piece contains the swept disk; every touched face must be
// walkable from the centre's floor. Comparing against that floor (not the full
// range of the box) lets a body straddle adjacent stair treads just as in movement.
export function shortcut(raid, mesh, a, b, r) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const first = (v, d) => d > 0 ? (Math.floor(v) + 1 - v) / d : d < 0 ? (Math.ceil(v) - 1 - v) / d : Infinity;
  let tx = first(a.x, dx), tz = first(a.z, dz), x = a.x, z = a.z;
  for (;;) {
    const end = Math.min(1, tx, tz), nx = a.x + dx * end, nz = a.z + dz * end;
    const mid = mesh.at((x + nx) / 2, (z + nz) / 2);
    if (!mid) return false;
    for (let iz = Math.floor(Math.min(z, nz) - r); iz < Math.ceil(Math.max(z, nz) + r); iz++) {
      for (let ix = Math.floor(Math.min(x, nx) - r); ix < Math.ceil(Math.max(x, nx) + r); ix++) {
        const p = mesh.at(ix, iz);
        if (!traversable(raid, p) || Math.abs(p.floor - mid.floor) > STEP) return false;
      }
    }
    if (end === 1) return true;
    if (tx === end) tx += 1 / Math.abs(dx);
    if (tz === end) tz += 1 / Math.abs(dz);
    x = nx; z = nz;
  }
}

export function walkingPath(raid, mesh, node, origin, radius) {
  const portals = [], path = [origin], start = inset(origin, node.poly, radius);
  let end = node.goal, blocked = null;
  while (node.edge) {
    const e = node.edge, sign = node.poly === e.a ? 1 : -1;
    const pt = (offset, side) => e.vertical ? point(e.line + sign * offset, side) : point(side, e.line + sign * offset);
    if (!traversable(raid, node.next.poly)) {
      const id = node.next.poly.gate - 1, d = raid.world.doors[id];
      blocked = { door: id, state: raid.doors[id].state, x: d.x, z: d.z };
      // End on the near side, where the door can actually be worked.
      end = pt(-0.5, (e.lo + e.hi) / 2);
      break;
    }
    const lo = e.lo + radius, hi = e.hi - radius;
    for (const offset of [-radius, radius]) {
      portals.push((e.vertical ? sign > 0 : sign < 0) ? [pt(offset, hi), pt(offset, lo)] : [pt(offset, lo), pt(offset, hi)]);
    }
    node = node.next;
  }
  for (const p of pull(start, portals, inset(end, node.poly, radius))) append(path, p);
  append(path, end);
  const turns = [path[0]];
  for (let i = 0; i < path.length - 1;) {
    let j = i + 1;
    while (j + 1 < path.length && shortcut(raid, mesh, path[i], path[j + 1], radius)) j++;
    turns.push(path[j]); i = j;
  }
  return { path: turns, blocked };
}

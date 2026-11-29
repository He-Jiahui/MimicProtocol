import { init, importNavMesh, NavMeshQuery, Raw } from 'recast-navigation';
import { bake } from './recast-bake.js';
import { FLOOR_UNIT } from './height.js';

// The package embeds WASM. Both offline builds and the source server use these bytes.
await init();

let active;
export let recastVersion = 0;

function geometry(mesh) {
  const positions = [], indices = [];
  for (const p of mesh.polys) {
    const base = positions.length / 3, y = p.floor * FLOOR_UNIT;
    positions.push(p.x, y, p.z, p.x, y, p.z1, p.x1, y, p.z1, p.x1, y, p.z);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
}

function queryFor(mesh) {
  if (active?.mesh === mesh) return active.query;
  active?.worker?.terminate();
  if (active?.query) {
    Raw.destroy(active.query.defaultFilter.raw);
    active.query.destroy(); active.navMesh.destroy();
  }
  const slot = active = { mesh };
  const install = navMesh => {
    if (!navMesh) return;
    slot.navMesh = navMesh;
    slot.query = new NavMeshQuery(navMesh);
    recastVersion++;
  };
  const data = geometry(mesh);
  if (typeof RECAST_WORKER_SOURCE === 'undefined') {
    // Headless simulation is synchronous so tests and replays need no wall clock.
    install(bake(data));
  } else {
    const url = URL.createObjectURL(new Blob([RECAST_WORKER_SOURCE], { type: 'text/javascript' }));
    try {
      const worker = slot.worker = new Worker(url);
      worker.onmessage = ({ data }) => {
        worker.terminate(); slot.worker = null;
        if (slot === active && data) install(importNavMesh(data).navMesh);
      };
      worker.onerror = () => { worker.terminate(); slot.worker = null; };
      worker.postMessage(data, [data.positions.buffer, data.indices.buffer]);
    } catch (error) {
      slot.worker?.terminate(); slot.worker = null;
      console.warn('Navigation worker unavailable. Using the district grid.', error);
    } finally { URL.revokeObjectURL(url); }
  }
  return slot.query;
}

// Resolve exact approach cells first. Never accept Detour's partial paths to a nearest
// reachable polygon. Each segment also has to pass the live swept-body test in navmesh.js.
export function recastPath(mesh, start, goal, clear) {
  const query = queryFor(mesh);
  if (!query) return null;
  const point = p => ({ ...p, y: mesh.at(p.x, p.z).floor * FLOOR_UNIT });
  const a = point(start), b = point(goal);
  const from = query.findNearestPoly(a).nearestRef, to = query.findNearestPoly(b).nearestRef;
  if (!from || !to) return null;
  const corridor = query.findPath(from, to, a, b);
  try {
    const polys = corridor.polys;
    if (!corridor.success || !polys.size || polys.get(polys.size - 1) !== to) return null;
    const line = query.findStraightPath(a, b, polys);
    try {
      if (!line.success || !line.straightPathCount) return null;
      const path = [start];
      for (let i = 0; i < line.straightPathCount; i++) {
        path.push({ x: line.straightPath.get(3 * i), z: line.straightPath.get(3 * i + 2) });
      }
      path.push(goal);
      const distinct = path.filter((p,i) => !i || p.x !== path[i-1].x || p.z !== path[i-1].z);
      if (!distinct.every((p, i) => !i || clear(distinct[i - 1], p))) return null;
      // Remove contour seams and the small projection at the operator's feet. Keeping
      // that first turn makes a moving operator double back on the next guidance tick.
      const turns = [start];
      for (let i = 0; i < distinct.length - 1;) {
        let next = i + 1;
        while (next + 1 < distinct.length && clear(distinct[i], distinct[next + 1])) next++;
        turns.push(distinct[next]); i = next;
      }
      return turns;
    } finally {
      line.straightPath.destroy(); line.straightPathFlags.destroy(); line.straightPathRefs.destroy();
    }
  } finally { corridor.polys.destroy(); }
}

// Vehicle lanes use the generator's actual endpoints, including unoccupied streets and alleys.
// Nodes sit on one side of each carriageway. Only links at a common junction can change lanes.
const laneOffset = half => Math.min(half - 1, Math.max(1, half * 0.35));
const distance = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// Include the straight approach and departure in the checked footprint of each turn.
function straightSamples(via, from, to) {
  const count = Math.ceil(distance(from, to) / 0.45);
  for (let k = 1; k < count; k++) {
    const t = k / count;
    via.push({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t, yaw: from.yaw });
  }
}

function link(from, to, via = [], junction = null) {
  const edge = { from, to, points: [...via, to], junction };
  from.links.push(edge);
  return edge;
}

export function buildCarRoads(segments) {
  const lanes = new Map(), ends = new Map();
  const junction = (x, z) => {
    const key = `${x},${z}`;
    if (!ends.has(key)) ends.set(key, { incoming: [], outgoing: [] });
    return ends.get(key);
  };
  for (const segment of segments) {
    const { vert, c, a, b, half } = segment, pair = {};
    lanes.set(segment, pair);
    for (const dir of [1, -1]) {
      const side = laneOffset(half) * (vert ? dir : -dir), dx = vert ? 0 : dir, dz = vert ? dir : 0;
      const yaw = Math.atan2(dx, dz), lane = { segment, dir, dx, dz, nodes: [] };
      pair[dir] = lane;
      // Hold far enough back that an arriving bumper cannot enter a reserved turn.
      const start = dir > 0 ? a : b, end = dir > 0 ? b : a, inset = Math.min(10, (b - a) / 4);
      const count = Math.ceil((b - a - 2 * inset) / 8);
      for (let i = 0; i <= count; i++) {
        const t = start + dir * (inset + i / count * (b - a - 2 * inset));
        const node = { x: vert ? c + side : t, z: vert ? t : c + side, yaw, lane, links: [] };
        if (i) link(lane.nodes[i - 1], node);
        lane.nodes.push(node);
      }
      junction(vert ? c : start, vert ? start : c).outgoing.push(lane);
      junction(vert ? c : end, vert ? end : c).incoming.push(lane);
    }
  }
  for (const j of ends.values()) for (const incoming of j.incoming) for (const outgoing of j.outgoing) {
    if (incoming.segment === outgoing.segment) continue; // never reverse in place
    const entry = incoming.nodes.at(-1), exit = outgoing.nodes[0], via = [];
    let a = entry, b = exit;
    if (incoming.segment.vert !== outgoing.segment.vert) {
      // Finish rotating inside the intersection. Even a few degrees of yaw would drag
      // a taxi's rear corner off a four-metre alley at the very edge of its lane.
      const x = incoming.dx ? exit.x : entry.x, z = incoming.dz ? exit.z : entry.z;
      const radius = Math.min(2.8, Math.hypot(entry.x - x, entry.z - z), Math.hypot(exit.x - x, exit.z - z));
      a = { x: x - incoming.dx * radius, z: z - incoming.dz * radius, yaw: entry.yaw };
      b = { x: x + outgoing.dx * radius, z: z + outgoing.dz * radius, yaw: exit.yaw };
      straightSamples(via, entry, a); via.push(a);
    }
    // Cubic handles follow the incoming and outgoing bearings; the car is tangent at both ends.
    const handle = distance(a, b) * 0.5;
    const u = { x: a.x + incoming.dx * handle, z: a.z + incoming.dz * handle };
    const v = { x: b.x - outgoing.dx * handle, z: b.z - outgoing.dz * handle };
    const count = Math.ceil((2 * handle + distance(u, v)) / 0.45);
    for (let k = 1; k < count; k++) {
      const t = k / count, s = 1 - t;
      const coord = key => s**3*a[key] + 3*s*s*t*u[key] + 3*s*t*t*v[key] + t**3*b[key];
      const tangent = key => s*s*(u[key]-a[key]) + 2*s*t*(v[key]-u[key]) + t*t*(b[key]-v[key]);
      via.push({ x: coord('x'), z: coord('z'), yaw: Math.atan2(tangent('x'), tangent('z')) });
    }
    if (b !== exit) { via.push(b); straightSamples(via, b, exit); }
    link(entry, exit, via, j);
  }
  return lanes;
}

// Peel dead ends off the directed graph. The lanes left can reach a cycle without ever
// needing a U-turn. Keep the physical dead ends in the graph for pins and local access.
export function circulatingLanes(roads, clear) {
  const predecessors = new Map();
  for (const pair of roads.values()) for (const lane of Object.values(pair)) {
    if (lane.nodes.slice(0, -1).every(n => clear(n.links[0]))) predecessors.set(lane, []);
  }
  const degrees = new Map(), sinks = [];
  for (const lane of predecessors.keys()) {
    let count = 0;
    for (const turn of lane.nodes.at(-1).links) {
      const back = predecessors.get(turn.to.lane);
      if (back && clear(turn)) { back.push(lane); count++; }
    }
    degrees.set(lane, count);
    if (!count) sinks.push(lane);
  }
  for (const lane of sinks) {
    degrees.delete(lane);
    for (const prev of predecessors.get(lane)) {
      const left = degrees.get(prev) - 1;
      if (!left) sinks.push(prev);
      degrees.set(prev, left);
    }
  }
  return degrees;
}

export function joinLane(lane, x, z) {
  // Start exactly at the generated pose, part way along a forward link.
  const next = lane.nodes.find(p => (p.x - x) * lane.dx + (p.z - z) * lane.dz >= -1e-7);
  if (!next) return null;
  return { to: next, from: { x, z, yaw: next.yaw }, points: [next], junction: null };
}

export function advancePose(car, goal, budget) {
  const d = distance(car, goal), travel = Math.min(d, budget), t = d ? travel / d : 1;
  return { x: car.x + (goal.x - car.x) * t, z: car.z + (goal.z - car.z) * t,
    yaw: car.yaw + angleDelta(car.yaw, goal.yaw) * t, travel, arrived: travel === d };
}

// Search forward from all NPCs together. The first visit to a road point takes the fewest
// links; of the reachable points, choose the one closest to the selected map coordinate.
export function dispatchCar(cars, target, clear) {
  const visited = new Map(), queue = [];
  for (const car of cars) {
    const start = car.edge?.to || car.node;
    if (!start || visited.has(start) || (car.edge && !clear(car.edge, car))) continue;
    visited.set(start, { car }); queue.push(start);
  }
  let best = null, gap = Infinity;
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i], d = distance(node, target);
    if (d < gap) { best = node; gap = d; }
    for (const edge of node.links) if (!visited.has(edge.to) && clear(edge)) {
      visited.set(edge.to, { edge }); queue.push(edge.to);
    }
  }
  if (!best) return null;
  const path = [];
  let step = visited.get(best);
  while (step.edge) { path.push(step.edge); step = visited.get(step.edge.from); }
  return { car: step.car, goal: best, path: path.reverse(), next: 0 };
}

// What Command's survey puts on the map before the operator has walked anywhere: the named
// places, the ways underground, the lift plates and the mall towers with their storey counts.
// The operator's own pins are kept here too. Every entry is a route target with a label, so
// the map can say what a marker means and the walking guidance can lead to it.
//
// Nothing here is hidden knowledge: these were always drawn on the map (the purple squares)
// or stand in the street for anyone to see. Extracts, events, keys and jobs keep their own
// reveal rules in route.js.
import { message } from '../i18n/index.js';
import { returnLiftAvailable } from './stacks.js';
import { TOWER } from './towers.js';
import { SURF } from './emit.js';

const H = TOWER.STOREY;
export const PIN_MAX = 8;        // pins an operator can keep in one district
const PIN_SNAP = 10;             // metres a pin may move to reach open ground

const same = (a, b) => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.z - b.z) < 0.01;
const place = (name, ref) => message('{name}, {ref}', { name: message(name), ref });

// The storey a tower shows on the map: the one loaded for this raid.
const layerOf = (w, t) => w.stacks?.[t.id]?.layer ?? 0;

// Fixed map markers. `base` marks them as part of the base map: drawn under the actionable
// pins, never listed among the activities. (mx, mz), when given, is where the marker is drawn;
// (x, z) is always where the walk ends.
export function landmarkTargets(raid) {
  const w = raid.world, out = [], scenes = w.scenes || [], towers = w.towers || [];
  const push = (kind, id, x, z, label, extra) => out.push({ kind, id, key: `${kind}:${id}`, x, z, reach: 2, base: true, label, ...extra });
  // The way down into a station or a conduit: one marker at each street mouth.
  const mouths = scenes.flatMap((s, si) => (s.mouths || []).map((m, i) => ({ ...m, si, i, s })));
  const names = new Map();
  for (const poi of w.pois) {
    if (poi.type !== 'scene' || poi.storey > 0) continue;
    const ref = w.refAt(poi.x, poi.z), mouth = mouths.find((m) => same(m, poi));
    if (mouth) { names.set(mouth.si, poi.name); continue; }
    push('scene', poi.id, poi.x, poi.z, place(poi.name, ref), { name: poi.name });
  }
  for (const m of mouths) {
    const name = names.get(m.si);
    if (!name) continue;
    push('underground', `${m.si}.${m.i}`, m.x, m.z, message('{name}: underground entrance, -{m} m, {ref}', { name: message(name), m: m.s.depth, ref: w.refAt(m.x, m.z) }), { name });
  }
  // Lift plates the operator could walk to now: the street plate of a hotel or a tall shop,
  // and each usable mall-tower shaft on the loaded storey.
  const express = new Set(), returns = new Set();
  for (const poi of w.pois) {
    if (poi.type !== 'lift') continue;
    if (poi.express) {
      const t = towers[poi.tower];
      if (!t || poi.storey !== layerOf(w, t) || express.has(t.id)) continue;
      express.add(t.id);
      push('lift', poi.id, poi.x, poi.z, message('{name}: express lift, street to +{m} m', { name: message(t.name), m: t.mid * H }), { reach: 1.6 });
    } else if (poi.returnLift) {
      if (returns.has(poi.tower) || !returnLiftAvailable(raid, poi)) continue;
      returns.add(poi.tower);
      const label = poi.up ? '{name}: return lift to visited floors' : '{name}: return lift to the street';
      push('lift', poi.id, poi.x, poi.z, message(label, { name: message(towers[poi.tower].name) }), { reach: 1.6 });
    } else if (poi.up && Math.abs(w.floorAt(poi.x, poi.z)) < 0.5) {
      const top = poi.dest ?? Math.round(w.floorAt(poi.to.x, poi.to.z));
      push('lift', poi.id, poi.x, poi.z, message('Lift to +{m} m, {ref}', { m: top, ref: w.refAt(poi.x, poi.z) }), { reach: 1.6 });
    }
  }
  // A mall tower: its storey count on its footprint; the walk ends at its street door.
  for (const t of towers) {
    const k = layerOf(w, t), inside = k > 0, roof = k === t.storeys, m = t.storeys * H;
    const label = roof ? message('{name}: on the roof, +{m} m', { name: message(t.name), m })
      : inside ? message('{name}: floor {k} of {n}, roof at +{m} m', { name: message(t.name), k: k + 1, n: t.storeys, m })
        : message('{name}: {n} floors, roof at +{m} m', { name: message(t.name), n: t.storeys, m });
    const count = roof ? message('ROOF') : inside ? message('{k}/{n}F', { k: k + 1, n: t.storeys }) : message('{n}F', { n: t.storeys });
    push('tower', t.id, t.entry.x, t.entry.z, label, { mx: (t.foot[0] + t.foot[2]) / 2, mz: (t.foot[1] + t.foot[3]) / 2, count, name: t.name });
  }
  return out;
}

// ---- the operator's own pins: in this district only, gone at the crossing ----
export function pinTargets(raid) {
  const w = raid.world;
  return (raid.pins || []).map((p) => ({ kind: 'pin', id: p.id, key: `pin:${p.id}`, x: p.x, z: p.z, reach: 2, label: message('Pin {n}, {ref}', { n: p.id, ref: w.refAt(p.x, p.z) }) }));
}
// Open ground at or near a point of the map: a pin on a roof or in a wall would lead nowhere.
function openGround(w, x, z) {
  const cx = Math.floor(x) + 0.5, cz = Math.floor(z) + 0.5, ok = (a, b) => a > 1 && b > 1 && a < w.size - 1 && b < w.size - 1 && w.surf(a, b) !== SURF.WATER && w.circleFree(a, b, 0.6);
  if (ok(cx, cz)) return { x: cx, z: cz };
  let best = null, bd = Infinity;
  for (let dz = -PIN_SNAP; dz <= PIN_SNAP; dz++) for (let dx = -PIN_SNAP; dx <= PIN_SNAP; dx++) {
    const d = Math.hypot(dx, dz);
    if (d < bd && d <= PIN_SNAP && ok(cx + dx, cz + dz)) { bd = d; best = { x: cx + dx, z: cz + dz }; }
  }
  return best;
}
// Drop a pin. Returns the pin, or { refused } with the reason shown to the operator.
export function addPin(raid, x, z) {
  const pins = raid.pins || (raid.pins = []);
  if (pins.length >= PIN_MAX) return { refused: message('All {n} pins are placed: remove one first', { n: PIN_MAX }) };
  const at = openGround(raid.world, x, z);
  if (!at) return { refused: 'No open ground there for a pin' };
  // The lowest number not in use, so the pins on the map read 1 to PIN_MAX.
  let id = 1; while (pins.some((p) => p.id === id)) id++;
  const pin = { id, x: at.x, z: at.z };
  pins.push(pin);
  return pin;
}
export function removePin(raid, id) {
  const pins = raid.pins || [], i = pins.findIndex((p) => p.id === Number(id));
  if (i < 0) return false;
  pins.splice(i, 1);
  return true;
}

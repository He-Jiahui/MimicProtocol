// A seat in a static prop is a pose: combat and navigation stay at the street collider.
// Presentation tuning guesses, in seconds and metres.
export const SEAT_BLEND = 0.32;
const CABIN_REACH = 1.75;

export function cabinPoint(v, side, along) {
  const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
  return { x: v.x + c * side + s * along, z: v.z - s * side + c * along };
}

export function initCabins(raid) {
  const reserved = new Set(raid.world.containers.map(c => c.veh).filter(Boolean));
  raid.cabins = (raid.world.vehicles || []).filter(v => v.kind === 'car' || v.kind === 'taxi').map((v, id) => ({
    v, id, reserved: reserved.has(v), sill: cabinPoint(v, -v.W / 2, 0.32), progress: 0, transition: -10,
  }));
  raid.cabinPose = null;
  raid.cabinExit = null;
}

export function cabinOffer(raid) {
  // A driving controller owns entry and exit while the operator is seated at the wheel.
  // Parked-cabin poses still apply at a passenger sill of an idle street vehicle.
  if (raid.driving) return null;
  const p = raid.player, seated = raid.cabinPose;
  if (seated) return { key: 'seat-out', type: 'cabin', st: seated, need: 0.22, ok: true, label: 'Step out of parked car', dist: 0 };
  if (p.dash || p.channel || p.dodgeT > 0) return null;
  let best = null, dist = CABIN_REACH;
  for (const st of raid.cabins) {
    const { v, sill } = st, dx = p.x - sill.x, dz = p.z - sill.z;
    if (st.reserved || (raid.mode === 'raid' && v.cells) || Math.abs(dx) > dist || Math.abs(dz) > dist) continue;
    const d = Math.hypot(dx, dz);
    if (d >= dist || dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw) >= 0) continue;
    if (Math.abs(raid.bodyY(p) - raid.world.floorAt(v.x, v.z)) > 1 || !raid.world.hasLos(p.x, p.z, sill.x, sill.z)) continue;
    best = st; dist = d;
  }
  return best ? { key: 'seat' + best.id, type: 'cabin', st: best, need: 0.36, ok: true, label: 'Sit in parked car', dist } : null;
}

export function setCabinPose(raid, seat, easeOut = true) {
  const st = seat || raid.cabinPose;
  if (!st) return;
  raid.cabinExit = !seat && easeOut ? st : null;
  st.transition = raid.time;
  raid.cabinPose = seat;
  raid.sfx('door', st.sill.x, st.sill.z);
}

export function updateCabinPose(raid, input) {
  if (!raid.cabinPose && !raid.cabinExit) return;
  const p = raid.player;
  if (p.dead || p.hidden || p.hurtT > 0 || p.dash || input.mx || input.mz || input.m1 || input.m2 || input.ult || input.dodge || input.scan || input.quick1) {
    if (raid.cabinPose) setCabinPose(raid, null, false);
    raid.cabinExit = null;
  } else if (raid.cabinExit && raid.time - raid.cabinExit.transition >= SEAT_BLEND) raid.cabinExit = null;
}

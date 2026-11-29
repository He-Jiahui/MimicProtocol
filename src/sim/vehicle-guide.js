// Drive the occupied car using the same foreground guide shown on the map.
import { angleDiff, clamp } from '../core/math.js';
import { CAR_TOP, CAR_REVERSE } from './cars.js';
import { routeAhead } from './route.js';

function nextStretch(raid) {
  const guide = raid.route?.result, car = raid.driving;
  if (!raid.route?.target || (!guide?.ok && !guide?.blocked) || guide.arrived || guide.parked) return null;
  return routeAhead(guide, car.x, car.z, 6);
}

export function toggleAutodrive(raid) {
  const car = raid.driving;
  if (!car) return;
  if (car.autodrive) { car.autodrive = false; car.speed = 0; }
  else if (nextStretch(raid)) car.autodrive = true;
  else raid.toast('Select a reachable nav route to autodrive.');
}

export function guideControls(raid) {
  const car = raid.driving, leg = nextStretch(raid);
  if (!leg || (leg.last && Math.hypot(leg.x1 - car.x, leg.z1 - car.z) <= 1)) {
    car.autodrive = false; car.speed = 0;
    return {};
  }
  const ahead = leg.len ? leg.max / leg.len : 0;
  let x = leg.x0 + (leg.x1 - leg.x0) * ahead, z = leg.z0 + (leg.z1 - leg.z0) * ahead;
  if (leg.next && leg.len < 6) {
    // Look into the turn before reaching the corner, without aiming past the next leg.
    const dx = leg.next.x - x, dz = leg.next.z - z;
    const t = Math.min(1, (6 - leg.len) / (Math.hypot(dx, dz) || 1));
    x += dx * t; z += dz * t;
  }
  const dx = x - car.x, dz = z - car.z, bearing = Math.atan2(dx, dz);
  const reverse = Math.abs(angleDiff(car.yaw, bearing)) > Math.PI * 0.65;
  const error = angleDiff(car.yaw + (reverse ? Math.PI : 0), bearing);
  const cornerSpeed = 3 + 6 * Math.max(0, Math.cos(error)) ** 4;
  const speed = leg.last ? Math.min(cornerSpeed, Math.max(1, Math.hypot(leg.x1 - car.x, leg.z1 - car.z))) : cornerSpeed;
  return { throttle: reverse ? -Math.min(1, speed / CAR_REVERSE) : speed / CAR_TOP,
    steer: clamp((reverse ? 1 : -1) * error * 2.5, -1, 1) };
}

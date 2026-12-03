// A contact carries a travel budget in metres. An impact spends it with an initial
// impulse and constant braking; a short pull applies force for half the window,
// then brakes for the other half. The area under either velocity curve is distance.
const WINDOW = 0.24;
export function contactMotion(ux, uz, distance, pull = false) {
  const peak = 2 * distance / WINDOW;
  return { ux, uz, speed: pull ? 0 : peak, accel: peak / (pull ? WINDOW / 2 : WINDOW),
    drive: pull ? WINDOW / 2 : 0, left: WINDOW };
}

export function advanceContact(m, dt) {
  const h = Math.min(m.left, dt), drive = Math.min(m.drive, h), brake = h - drive;
  let travel = m.speed * drive + 0.5 * m.accel * drive * drive;
  m.speed += m.accel * drive;
  travel += m.speed * brake - 0.5 * m.accel * brake * brake;
  m.speed = Math.max(0, m.speed - m.accel * brake);
  m.drive -= drive;
  m.left -= h;
  if (m.left < 1e-10) m.left = m.speed = 0;
  return travel;
}

// Distance from release under a constant downward acceleration (metres, seconds).
export function fallDistance(seconds, gravity) {
  return 0.5 * gravity * Math.max(0, seconds) ** 2;
}

// When the warning owns the impact time, solve g = 2H/T² once for that trajectory.
// Sampling the analytic solution keeps the body and its hit clock together even after a late frame.
export function fallFromRest(height, elapsed, duration) {
  return Math.max(0, height - fallDistance(Math.min(elapsed, duration), 2 * height / (duration * duration)));
}

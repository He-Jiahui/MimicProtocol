import { drawSkillRange } from './skill-range.js';
import { smoothstep, TAU } from '../core/math.js';
import { FX } from './field-events.js';

export function shearwakePose(p, time) {
  if (!p.storm || p.classId !== 'blade') return null;
  const left = p.storm.end - time, duration = p.storm.k.duration;
  if (left <= 0) return null;
  const age = Math.max(0, duration - left);
  // Complete whole turns so the operator finishes facing the live aim direction.
  return { yaw: p.face + TAU * 6 * age / duration, reach: smoothstep(0, 0.16, Math.min(age, left)) };
}

export function drawShearwake(s, p, pose, col) {
  const r = p.storm.k.radius;
  drawSkillRange(s, 'player', { x: p.x, z: p.z, r });
  s.ring(p.x, p.z, r, col, 0.38, 0.97);
  // One high cut tracks the extended sword; lower, wider echoes sweep its flanks.
  // Hold the existing slash card open and turn it in space, independent of hit events.
  for (let i = 0; i < 3; i++) {
    const angle = pose.yaw - 1.95 + i * TAU / 3;
    const y = 1.05 - 0.28 * i + 0.13 * Math.sin(angle - p.face);
    const k = (0.85 + 0.65 * pose.reach) * (1 - 0.1 * i);
    s.sprite(p.x, y, p.z, r * (0.74 + 0.13 * i), col[0] * k, col[1] * k, col[2] * k, FX.sweep, 0.38, 0, angle, 0.95);
  }
}

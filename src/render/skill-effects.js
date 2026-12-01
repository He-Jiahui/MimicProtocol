// A cast borrows its footprint, contacts, floor and lifetime from the raid. These
// functions only submit sprites; they never choose a hit, roll a die or start a timer.
import { ART } from './fx-masks.js';
import { CAST } from './cast-shapes.js';
import { clamp, lerp } from '../core/math.js';
import { BOSS_INTRO, BOSS_TRANSITION } from '../sim/boss.js';
import { BROOD } from '../sim/brood.js';
import { lobHeight } from '../sim/skill-movement.js';

const tau = Math.PI * 2;
const brood = [1, 0.22, 0.46],
  storm = [0.48, 0.82, 1],
  ember = [1, 0.5, 0.16];
const unit = (v) => clamp(v, 0, 1);
function card(s, kind, x, y, z, r, col, gain, a = 0, b = 0, c = 0, d = 0) {
  s.sprite(x, y, z, r, col[0] * gain, col[1] * gain, col[2] * gain, kind, a, b, c, d);
}
function veil(s, x, y, z, r, height, col, gain, t, kind = CAST.veil) {
  for (let i = 0; i < 12; i++) card(s, kind, x, y, z, r, col, gain, t, height, (i * tau) / 12, ((i + 1) * tau) / 12);
}
function quills(s, x, y, z, r, col, gain, phase, n, height, angle = 0, half = Math.PI) {
  for (let i = 0; i < n; i++) {
    const a = angle - half + ((i + 0.5) * 2 * half) / n,
      dx = Math.cos(a),
      dz = Math.sin(a);
    const h = height * (0.68 + 0.32 * Math.cos(i * 3.8 + phase)),
      lean = h * 0.25;
    s.streak(x + dx * r, y, z + dz * r, x + dx * (r + lean), y + h, z + dz * (r + lean), Math.min(0.48, h * 0.23), col, gain, CAST.facet);
  }
}

// Boss introductions and transitions end immediately on reset/death; they do not
// share the damage tells. Draw the open crown around, never over, the boss body.
export function drawEncounterCast(s, B, t) {
  if (!B?.active || B.e.dead) return;
  const e = B.e,
    col = B.roof ? (B.phase === 2 ? storm : ember) : brood,
    floor = e.fy ?? s.gy(e.x, e.z);
  if (B.intro > 0 || B.transT > 0) {
    const arrival = B.intro > 0,
      f = unit(arrival ? 1 - B.intro / BOSS_INTRO : 1 - B.transT / BOSS_TRANSITION);
    const lift = Math.sin(Math.PI * f),
      gain = unit((1 - f) * 7) * unit(f * 10);
    const r = (arrival ? 2.9 : 3.7) * (0.73 + 0.27 * lift),
      y = floor + 0.1;
    card(s, CAST.seal, e.x, y, e.z, r * 1.15, col, 1.6 * gain, f, t * 0.18);
    if (!arrival && B.phase === 2) {
      // The nest seals inward; on the roost a stack of wind rings climbs instead.
      if (!B.roof) {
        veil(s, e.x, y, e.z, r * (1 - 0.5 * f), 2.8 * lift, col, gain * 1.4, t, CAST.nest);
      } else {
        for (let i = 0; i < 3; i++) {
          const u = (f + i / 3) % 1;
          s.ring(e.x, e.z, r * (1 - 0.55 * u), col, gain * (1 - u), 0.91, 0, 0, 0, y + 0.18 + 3 * u);
        }
      }
    } else if (B.roof || !arrival) {
      // Pyre crown on the roost: uneven outward blades rising from an open ring.
      quills(s, e.x, y, e.z, r, col, 1.8 * gain, t, arrival ? 8 : 12, (arrival ? 2 : 3.5) * lift);
      s.ring(e.x, e.z, r * (1 - 0.35 * f), col, gain, 0.94, 0, 0, 0, y + 0.16 + lift * 2.6);
    } else {
      // The brood folds its tendrils toward the centre, then draws them underground.
      for (let j = 0; j < 6; j++) {
        const a = (j * tau) / 6,
          curl = lift * (0.55 + 0.2 * Math.sin(t * 3 + j));
        let x = e.x + Math.cos(a) * r,
          z = e.z + Math.sin(a) * r,
          h = y;
        for (let k = 1; k <= 3; k++) {
          const u = k / 3,
            reach = r * (1 - 0.6 * u * u),
            b = a + curl * u;
          const xx = e.x + Math.cos(b) * reach,
            zz = e.z + Math.sin(b) * reach;
          const yy = y + lift * 2.7 * Math.sin(u * 1.95);
          s.streak(x, h, z, xx, yy, zz, 0.19 * (1 - 0.48 * u), col, gain * 1.6, CAST.flux);
          x = xx;
          z = zz;
          h = yy;
        }
      }
    }
  }
  const g = B.portal;
  if (!g || g.around?.dead) return;
  const open = unit(g.t / g.lead),
    close = unit((g.life - g.t) / 0.45),
    gain = unit(g.t * 8) * close;
  const form = B.phase === 3 && !B.roof ? 2 : B.roof ? 1 : 0,
    ink = form === 2 ? ember : form === 1 ? storm : [0.68, 0.98, 0.33];
  const r = (1.15 + 0.32 * open) * (0.12 + 0.88 * close),
    y = g.fy + 0.075;
  card(s, CAST.seal, g.x, y, g.z, r * 1.19, ink, 0.9 * gain, open, g.face);
  card(s, CAST.gate, g.x, y, g.z, r, ink, gain, gain, form, g.face, lerp(0.1, 1.39, open * open * (3 - 2 * open)));
}

// The release inherits the same footprint as the cast. In particular, the spikes
// of a forward slam never form a full circle behind the attacker.
export function drawRelease(s, e, f) {
  const { x, y, z, col, radius: r, cast, angle, half } = e,
    fade = 1 - f;
  if (cast === 'sparkNova') {
    // A broken wheel of sparks travels to the measured blast edge.
    const reach = r * Math.sqrt(f), tail = Math.max(0, reach - r * 0.22);
    for (let i = 0; i < 10; i++) {
      const angle = e.seed + i * tau / 10, dx = Math.cos(angle), dz = Math.sin(angle);
      s.streak(x + dx * tail, y, z + dz * tail, x + dx * reach, y + 0.22, z + dz * reach, 0.12, col, 4 * fade, CAST.flux);
    }
  } else if (cast === 'ruptureFront' || cast === 'cinder') {
    const reach = r * (0.23 + 0.7 * Math.sqrt(f));
    quills(
      s,
      x,
      y,
      z,
      reach,
      col,
      1.7 * fade,
      e.seed,
      half ? 6 : 9,
      (cast === 'cinder' ? 1.65 : 2.5) * Math.sin(Math.PI * (0.12 + 0.88 * f)),
      angle,
      half || Math.PI
    );
  } else if (cast === 'rimeNova' || cast === 'rupture' || cast === 'wardBreak') {
    const nova = cast === 'rimeNova',
      h = cast === 'rupture' ? 1.2 : nova ? 0.94 : 0.44;
    quills(
      s,
      x,
      y + (cast === 'wardBreak' ? 0.5 + 0.48 * f : 0),
      z,
      r * (nova ? 0.3 + 0.65 * f : 0.22 + 0.63 * f),
      col,
      1.7 * fade,
      e.seed,
      nova ? 10 : 6,
      h * Math.sin(Math.PI * (0.17 + 0.82 * f))
    );
  } else if (cast === 'airstrike') {
    const h = (1 - f * f) * 4.4;
    s.streak(x, y, z, x, y + h, z, 0.42 * fade, col, 2.2 * fade, CAST.flux);
    s.ring(x, z, r * (0.35 + 0.32 * f), col, 1.5 * fade, 0.92, 0, 0, 0, y + h * 0.6);
    card(s, CAST.seal, x, y, z, r * 0.93, col, 1.5 * fade, f, e.seed);
  } else if (cast === 'drag' || cast === 'siphon') {
    card(s, CAST.horizon, x, y + (cast === 'drag' ? 0.72 : 0), z, r * (0.56 + 0.24 * fade), col, 1.6 * fade, fade);
    if (cast === 'drag') quills(s, x, y, z, r * 0.78, col, fade, e.seed, 8, 0.78 * fade);
  } else if (cast === 'infection' || cast === 'chain') {
    card(s, CAST.horizon, x, y, z, r * (0.6 + 0.55 * f), col, 1.35 * fade, 0); // ion shell, no opaque core
  } else if (cast === 'shear') {
    quills(s, x, y, z, r * (0.78 + 0.16 * f), col, 1.7 * fade, e.seed, 6, 1.05 * fade, angle + f * 0.6);
  }
}

export function drawCastArea(s, a, t) {
  const { x, z, r, col } = a,
    f = unit(a.t / a.life),
    end = unit((a.life - a.t) * 3);
  if (a.kind === 'pool' || a.kind === 'residue') {
    // Keep the exact MB-81 rim. Hot gas rises inside it and dies with the source.
    const n = a.kind === 'residue' ? 1 : 3;
    for (let i = 0; i < n; i++) {
      const u = (a.t * 0.75 + i / n) % 1,
        angle = a.id + i * 2.4 + u * 0.9,
        reach = r * (0.29 - 0.14 * u);
      card(
        s,
        CAST.fumes,
        x + Math.cos(angle) * reach,
        0.28 + u * Math.min(2, r * 0.71),
        z + Math.sin(angle) * reach,
        r * (0.33 + 0.2 * u),
        col,
        1.4 * end * Math.sin(Math.PI * u),
        u,
        a.id + i
      );
    }
  } else if (a.kind === 'trap') {
    if (a.t >= a.delay && !a.fired) card(s, CAST.seal, x, 0.1, z, r * 0.76, col, 0.82 * end, f, a.id);
    for (const spark of a.sparks) {
      s.glow(spark.x, spark.fy - (a.fy ?? 0) + 0.22, spark.z, a.sparkWidth, col, 4);
    }
  } else if (a.kind === 'stake') {
    card(s, CAST.seal, x, 0.1, z, r, col, 1.15 * end, f, a.id + t * 0.45);
    s.ring(x, z, r * 0.42, col, 1.2 * end, 0.86, 0, 0, 0, 0.94 + 0.18 * Math.sin(t * 2));
  } else if (a.kind === 'tele' && (a.cast === 'sporeFall' || a.cast === 'downburst')) {
    // Show descent at the already-locked mark; the ordinary danger edge owns timing.
    const h = 0.16 + 3.4 * (1 - f);
    for (let i = 0; i < 3; i++) {
      const an = (i * tau) / 3 + t * (a.cast === 'downburst' ? 2 : 0.6),
        reach = r * 0.25;
      s.streak(
        x + Math.cos(an - 0.4) * reach,
        h + 0.8,
        z + Math.sin(an - 0.4) * reach,
        x + Math.cos(an) * reach * 0.6,
        h,
        z + Math.sin(an) * reach * 0.6,
        0.15,
        col,
        0.65 + 0.45 * f,
        a.cast === 'downburst' ? CAST.flux : CAST.facet
      );
    }
  }
}

export function drawOperatorCast(s, raid, p, col, t) {
  if (p.dead || p.hidden || raid.driving) return;
  const d = p.dash;
  if (d?.x0 !== undefined && p.classId !== 'toxic' && p.classId !== 'blade') {
    // Air ribbons behind a roll, hop or step end where the feet actually moved.
    // In particular, a dodge pressed against a wall casts no projected lane.
    const dx = p.x - d.x0,
      dz = p.z - d.z0,
      distance = Math.hypot(dx, dz);
    if (distance > 0.12) {
      const u = Math.min(1, 1.8 / distance);
      for (const side of [-0.22, 0.22]) {
        const x = p.x - (dz / distance) * side,
          z = p.z + (dx / distance) * side;
        s.streak(x - dx * u, 0.12 + (d.fy0 - s.by) * u, z - dz * u, x, 0.38, z, 0.11, col, 1.35, CAST.flux);
      }
    }
  }
  if (p.shield > 0 && p.shieldT > 0) veil(s, p.x, 0.09, p.z, 0.78, 1.63, col, 0.88 * unit(p.shieldT * 3), t);
  if (p.webT > 0) {
    // Only a web that actually caught the operator binds the ankles.
    for (let i = 0; i < 3; i++) {
      const a = (i * tau) / 3,
        k = unit(p.webT * 5);
      s.streak(
        p.x + 0.88 * Math.cos(a),
        0.08,
        p.z + 0.88 * Math.sin(a),
        p.x + 0.17 * Math.cos(a + 1),
        0.61,
        p.z + 0.17 * Math.sin(a + 1),
        0.09,
        [0.69, 0.83, 1],
        k * 1.5,
        CAST.flux
      );
    }
  }
  if (p.magnetPull) {
    // Inside pickup contact range, but clear of the boots and ground in both cameras.
    card(s, CAST.horizon, p.x - Math.sin(p.face) * 0.61, 0.88, p.z + Math.cos(p.face) * 0.61, 0.57, [0.38, 0.76, 1], 1.4, 0.8);
  }
  if (p.channel?.kind === 'barrage') {
    // A climbing boost helix on the paid channel, distinct from its ballistic rounds.
    for (let i = 0; i < 6; i++) {
      const u = i / 6,
        a = u * tau + t * 5,
        b = a + 0.9;
      s.streak(
        p.x + 0.71 * Math.cos(a),
        0.2 + u * 1.3,
        p.z + 0.71 * Math.sin(a),
        p.x + 0.71 * Math.cos(b),
        0.4 + u * 1.3,
        p.z + 0.71 * Math.sin(b),
        0.075,
        ember,
        1.4,
        CAST.flux
      );
    }
  }
  const c = p.chain,
    target = c?.target;
  if (target && !target.dead) {
    const f = unit(1 - (c.due - raid.time) / c.k.spacing),
      y = (target.fy ?? s.gy(target.x, target.z)) - s.by;
    card(s, CAST.seal, target.x, y + 0.11, target.z, target.r + 0.5, col, 1.45, f, t * 0.6);
    quills(s, target.x, y + 0.24, target.z, target.r + 0.62 - 0.32 * f, col, 1.45, f, 3, 0.68);
  }
}

export function drawPostCast(s, post, col, t) {
  if (post.buffT > 0) veil(s, post.x, 0.08, post.z, 0.73, 1.1, col, unit(post.buffT * 3), t * 1.7);
  // Mechanical winding echo on its actual barrel bearing, only after a shot.
  const age = s.raidRef.time - post.fired;
  if (age >= 0 && age < 0.22) card(s, CAST.seal, post.x, 0.1, post.z, 1.05, col, 1.55 * (1 - age / 0.22), age, post.face);
}

const straightShots = new Set(['spit', 'tox', 'pin', 'readerDart']);

// Lob paths are analytic, so even a low frame rate samples the true arc. For a
// steering shot keep a short history of OBSERVED centres, never a predicted target.
export function drawSkillShot(s, p, trails, detailed = true) {
  const { x, z, col } = p,
    y = p.y ?? 1.2;
  if (p.kind === 'lob' && p.cast) {
    const f = unit(1 - p.life / p.T),
      fire = p.cast === 'cinder' || p.cast === 'marker';
    card(s, CAST.globule, x, y, z, p.size * (0.75 + 0.26 * f), col, 1.7, f, p.id, fire ? ART.cinder : ART.shell);
    if (!detailed) return;
    let xx = x,
      yy = y,
      zz = z;
    for (let i = 1; i <= 4; i++) {
      const u = Math.max(0, f - (i * 0.062) / p.T);
      if (u === f) break;
      const ax = lerp(p.x0, p.x1, u),
        az = lerp(p.z0, p.z1, u),
        ay = lobHeight(p.ya ?? 1.3, p.yb ?? 0.1, p.h, u);
      s.streak(ax, ay, az, xx, yy, zz, (5 - i) * (fire ? 0.13 : p.cast === 'silk' ? 0.085 : 0.15), col, (5 - i) * 0.42, CAST.flux);
      if (i <= 2 && p.cast !== 'silk') card(s, CAST.fumes, ax, ay, az, fire ? 0.72 : 0.46, col, 1.4, u, p.id);
      xx = ax;
      yy = ay;
      zz = az;
      if (!u) break;
    }
  } else if (p.seek) {
    card(s, CAST.horizon, x, y, z, 0.62, col, 1.6, 0.6);
    if (!detailed) return;
    let path = trails.get(p);
    if (!path) {
      path = [];
      trails.set(p, path);
    }
    const last = path.at(-1);
    const gap = last ? Math.hypot(last.x - x, last.y - y, last.z - z) : 0;
    if (gap > 2) path.length = 0; // no long bridge after off-screen or skipped frames
    if (!last || gap > 0.32) {
      path.push({ x, y, z });
      if (path.length > 8) path.shift();
    }
    let head = { x, y, z };
    for (let i = path.length - 1; i >= 0; i--) {
      const q = path[i],
        u = (i + 1) / path.length;
      if (q.x === head.x && q.y === head.y && q.z === head.z) continue;
      s.streak(q.x, q.y, q.z, head.x, head.y, head.z, 0.06 + 0.19 * u, col, 0.65 + u, CAST.flux);
      if ((path.length - i) % 2 === 0) card(s, CAST.horizon, q.x, q.y, q.z, 0.12 + 0.17 * u, col, 0.9 * u, 0);
      head = q;
    }
  } else if (straightShots.has(p.kind)) {
    // Straight-shot accents straddle the live body; the reach does not imply a second hit.
    const len = Math.hypot(p.vx, p.vy || 0, p.vz) || 1,
      dx = p.vx / len,
      dy = (p.vy || 0) / len,
      dz = p.vz / len;
    const cold = p.src?.kind === 'rimepump',
      dart = cold || p.kind === 'pin' || p.kind === 'readerDart';
    if (!dart) {
      card(s, CAST.globule, x, y, z, p.size * 0.62, col, 1.38, 0, p.id, ART.shell);
      if (!detailed) return;
    }
    const reach = cold ? 0.65 : dart ? 0.39 : 0.43;
    s.streak(
      x - dx * reach,
      y - dy * reach,
      z - dz * reach,
      x + dx * reach,
      y + dy * reach,
      z + dz * reach,
      cold ? 0.34 : dart ? 0.14 : 0.27,
      col,
      2,
      cold ? CAST.iceBolt : dart ? CAST.facet : CAST.flux
    );
    if (!detailed) return;
    if (cold) {
      const from = trails.get(p);
      if (!from) trails.set(p, { x, y, z });
      else {
        const seen = Math.min(1.55, Math.hypot(x - from.x, y - from.y, z - from.z));
        // Flakes flutter in a figure eight across the bolt's own travelled axis.
        for (let i = 1; i <= 3; i++) {
          const back = (i * seen) / 3,
            phase = p.id + i * 2.1 + p.life * 8,
            wobble = 0.17 * Math.sin(phase) * back;
          const ax = x - dx * back - dz * wobble,
            az = z - dz * back + dx * wobble;
          s.glow(ax, y - dy * back + 0.13 * Math.sin(phase * 2) * back, az, 0.13 + i * 0.024, col, 1.5 - i * 0.23);
        }
      }
    }
    if (cold)
      for (const side of [-1, 1])
        s.streak(x - dx * 0.55 + dz * side * 0.22, y - 0.12, z - dz * 0.55 - dx * side * 0.22, x, y, z, 0.13, col, 1.35, CAST.iceBolt);
  } else {
    card(s, CAST.globule, x, y, z, (p.size ?? 0.5) * 0.62, col, 1.38, 0, p.id ?? 0, ART.shell);
  }
}

// Separate the two mechanical reads: a laser winds around a fixed axis; an
// infection moves to the next host. Filaments terminate on the traced segment.
export function drawBeamCast(s, b) {
  const { x0, y0, z0, x1, y1, z1, col, width: w, cast } = b,
    k = b.life / b.max;
  if (cast === 'laser' || cast === 'infection') {
    s.streak(x0, y0, z0, x1, y1, z1, w * (cast === 'laser' ? 3.1 : 2.5), col, 1.6 * k, CAST.flux);
    if (cast === 'infection') card(s, CAST.horizon, lerp(x0, x1, 1 - k), lerp(y0, y1, 1 - k), lerp(z0, z1, 1 - k), 0.47, col, 1.7 * k, 0);
  } else if (cast === 'chain') {
    // A second filament forks from and rejoins the real leader, never another body.
    const dx = x1 - x0,
      dz = z1 - z0,
      d = Math.hypot(dx, dz) || 1,
      off = Math.min(d * 0.065, 0.48) * k;
    const x = lerp(x0, x1, 0.64) - (dz / d) * off,
      z = lerp(z0, z1, 0.64) + (dx / d) * off,
      y = lerp(y0, y1, 0.64) + off * 0.55;
    s.streak(lerp(x0, x1, 0.37), lerp(y0, y1, 0.37), lerp(z0, z1, 0.37), x, y, z, w, col, 1.6 * k, CAST.flux);
    s.streak(x, y, z, x1, y1, z1, w * 0.75, col, 1.4 * k, CAST.flux);
  }
}

export function drawEnemyCast(s, e, t) {
  if (e.silk === 'egg') {
    const f = unit(1 - e.hatch / BROOD.incubation),
      col = [0.61, 0.88, 0.28];
    // Buds grow around the real incubation sac and reveal how near it is to hatching.
    quills(s, e.x, 0.12, e.z, 0.5 + 0.28 * f, col, 0.65 + f, t * 0.6, 5, 0.32 + 1.1 * f * f);
  } else if (e.windupT > 0 && (e.kind === 'mote' || e.kind === 'coilwick') && e.state === 'hunt') {
    const f = unit(1 - e.windupT / e.windupMax),
      col = e.kind === 'mote' ? storm : [0.72, 0.53, 1];
    const y = e.kind === 'mote' ? 2.3 : 1.3;
    card(s, CAST.horizon, e.x, y, e.z, 0.32 + 0.48 * f, col, 0.85 + f, 0.35);
    for (let i = 0; i < 3; i++) {
      const a = t * 2.6 + (i * tau) / 3,
        r = 0.64 + 0.36 * f;
      s.streak(e.x + Math.cos(a) * r, y + 0.44 * Math.sin(a * 2), e.z + Math.sin(a) * r, e.x, y, e.z, 0.084, col, 0.9 + f, CAST.flux);
    }
  }
}

// The cutscene runner (t390u PR-O3, contract H4; DESIGN 2.2 Skipping and the input lock summary,
// 2.4 handoff, 2.6, 7.7). It plays a key list on the fixed-camera override scene.cam.free, which
// updateCamera applies over the game cameras, and fires cues at their times. The shots themselves
// (P-C1, P-C2, P-C3, the ending) are PR-F5's data; nothing here frames one.
//
// A shot: {
//   id,                       a name, kept on raid.cutscene while the camera runs
//   keys: [{ at, ex, ey, ez, tx, ty, tz, fov, ext, focus, cut, dof, ease }],
//       at        seconds from the start, ascending; two keys at one time make a hard cut
//       e*, t*    the eye and the point it looks at, in metres
//       fov       vertical field of view in radians (default 0.6)
//       ext       the shadow square's half size in metres (scene.js; default 14)
//       focus     { x, z, y? }: what the shot frames. It centres the shadow square, the lamp choice
//                 and the drawn blocks, and is where the depth of field is sharp (y: the height to
//                 keep sharp, default the floor + 1.2 m). Without one they follow the operator.
//       cut, dof  the cut-away and the depth-of-field strength (defaults 0 and 1.6)
//       ease      how the move into this key runs: 'inOut' (default), 'linear', 'in', 'out'
//       black, white  how much of the frame is covered by black or by white, 0 to 1 (default 0;
//                 the page draws them, ui/cutscene-view.js): a cut to black, one white frame, a fade
//       mist      0 switches the prologue's mist banks off for the frame (render/mist-banks.js;
//                 default 1): a camera over open ground the route never reaches (PR-F5)
//       rain      scales the rain drawn for the frame (default 1); 0 where it does not read from
//                 that camera: far above it, or looking up through it (DESIGN 7.12; PR-F5)
//   cues: [{ at, id, run(info) }]   fired once each as the time passes; on a skip every cue not
//                 yet fired runs at once, in order, with info.skipped true, so a cue that sets
//                 state still sets it and a cue that only plays a sound can ignore it
//   onCue(cue, info), onEnd(info)   info: { skipped, raid, shot }
//   onFrame(t, raid)  called with the timeline's time whenever the camera is sampled (each frame,
//               the start and a skip's jump to the end), so a shot can stage what it frames
//               (render/prologue-shots.js: the aircraft, the puppets of Camera 2)
//   handoffTime the handoff's length in seconds (default HANDOFF_TIME)
//   handoff     true (default): from the last key the camera eases over HANDOFF_TIME into the
//               shoulder pose of play and then gives control back. false: the camera holds the last
//               key, input stays locked, and the caller plays the next shot or calls release().
//   yaw, pitch  the shoulder view the handoff lands on (default: the operator's facing, pitch 0.16)
//   skippable   false: no hold-to-skip (default true)
// }
//
// While a shot runs (and through its handoff) raid.cutscene is set, which locks every verb in
// stepRaid and holds the operator's facing (sim/locks.js). Skipping is a 1 s hold of Space, Enter
// or pad A (ui/cutscene-view.js reads them); a hold that began before the shot started, or before
// a pause, counts only once it has been let go. Esc never skips: it pauses, and a paused or covered
// frame (main.js passes frozen) does not advance the timeline. Nothing resumes on its own.
import { shoulderPose, SHADOW_EXT } from './scene.js';

export const SKIP_HOLD = 1, SKIP_PLATE_AT = 2, HANDOFF_TIME = 1.2, HANDOFF_PITCH = 0.16;
// The shoulder camera's depth-of-field strength (scene.js build) and a free camera's default.
const SHOULDER_DOF = 0.55, FREE_DOF = 1.6, FREE_FOV = 0.6;
const smooth = (k) => k * k * (3 - 2 * k);
export const EASE = { linear: (k) => k, in: (k) => k * k, out: (k) => 1 - (1 - k) * (1 - k), inOut: smooth };
const lerp = (a, b, k) => a + (b - a) * k;
const clamp01 = (k) => (k < 0 ? 0 : k > 1 ? 1 : k);
const POSE = ['ex', 'ey', 'ez', 'tx', 'ty', 'tz'];

// Checks a key list; returns it sorted by nothing (it must already be in order).
export function checkKeys(keys) {
  if (!Array.isArray(keys) || !keys.length) throw new Error('cutscene: a shot needs at least one key');
  let last = -Infinity;
  for (const k of keys) {
    if (!(k.at >= last)) throw new Error(`cutscene: key times must ascend (${k.at} after ${last})`);
    for (const f of POSE) if (!Number.isFinite(k[f])) throw new Error(`cutscene: key at ${k.at} has no ${f}`);
    if (k.ease && !EASE[k.ease]) throw new Error(`cutscene: unknown ease ${k.ease}`);
    last = k.at;
  }
  return keys;
}

// The camera at time t along the keys, written into out (a cam.free object).
export function sampleKeys(keys, t, out = {}) {
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].at <= t) i++;
  const a = keys[i], b = keys[i + 1];
  const k = b && t > a.at ? EASE[b.ease || 'inOut'](clamp01((t - a.at) / (b.at - a.at))) : 0;
  const B = b || a;
  for (const f of POSE) out[f] = lerp(a[f], B[f], k);
  out.fov = lerp(a.fov || FREE_FOV, B.fov || FREE_FOV, k);
  const num = (f, d) => lerp(a[f] ?? d, B[f] ?? d, k);
  out.ext = a.ext == null && B.ext == null ? undefined : num('ext', SHADOW_EXT.free);
  out.cut = num('cut', 0);
  out.dof = num('dof', FREE_DOF);
  out.black = num('black', 0); out.white = num('white', 0); out.mist = num('mist', 1); out.rain = num('rain', 1);
  const fa = a.focus, fb = B.focus;
  if (fa && fb) {
    const F = out.focus && out.focus !== fa && out.focus !== fb ? out.focus : (out.focus = {});
    F.x = lerp(fa.x, fb.x, k); F.z = lerp(fa.z, fb.z, k);
    F.y = fa.y == null || fb.y == null ? (k < 0.5 ? fa.y : fb.y) : lerp(fa.y, fb.y, k);
  } else out.focus = (k < 1 ? fa : fb) || null;
  return out;
}

export class Cutscene {
  constructor(scene) {
    this.scene = scene;
    this.state = 'idle';   // 'playing' | 'handoff' | 'held'
    this.raid = null; this.shot = null; this.t = 0; this.h = 0;
    this.hold = 0; this.armed = false; this.fired = 0;
    this.free = {}; this.from = {}; this.to = {};
  }
  get active() { return this.state !== 'idle'; }

  // Starts a shot on a raid. A shot already running is replaced (its remaining cues do not fire).
  play(raid, shot) {
    checkKeys(shot.keys);
    const cues = [...(shot.cues || [])].sort((a, b) => a.at - b.at);
    if (this.raid && this.raid !== raid) this.raid.cutscene = null;
    this.raid = raid; this.shot = { handoff: true, skippable: true, ...shot, cues };
    raid.cutscene = { id: shot.id ?? 'cutscene' };
    this.yaw = this.pitch = undefined; this.skipped = false;
    this.state = 'playing'; this.t = 0; this.h = 0; this.hold = 0; this.armed = false; this.fired = 0;
    this.end = Math.max(shot.end ?? 0, shot.keys[shot.keys.length - 1].at);
    this.scene.cam.free = sampleKeys(shot.keys, 0, this.free);
    this.shot.onFrame?.(0, raid);
    this.fireDue(false);
    return this;
  }

  // One frame. skip: a skip input is held now. frozen: the game is paused or covered; the
  // timeline stands still and any hold in progress must be let go and started again.
  // Returns 'control' on the frame control is given back, 'end' when a held shot ends.
  update(dt, { skip = false, frozen = false } = {}) {
    if (!this.active) return null;
    if (frozen) { this.hold = 0; this.armed = false; return null; }
    if (this.state === 'playing') {
      if (!skip) this.armed = true;
      this.hold = this.shot.skippable && this.armed && skip ? this.hold + dt : 0;
      if (this.hold >= SKIP_HOLD) return this.finish(true);
      this.t = Math.min(this.end, this.t + dt);
      this.fireDue(false);
      this.scene.cam.free = sampleKeys(this.shot.keys, this.t, this.free);
      this.shot.onFrame?.(this.t, this.raid);
      if (this.t >= this.end) return this.finish(false);
      return null;
    }
    if (this.state === 'handoff') {
      this.h += dt;
      this.pin();
      const len = this.shot.handoffTime ?? HANDOFF_TIME;
      if (this.h >= len) return this.giveControl();
      this.blendHandoff(smooth(this.h / len));
    }
    return null;
  }

  // Jumps to the end (the hold-to-skip, or a caller's own skip).
  skip() { return this.state === 'playing' ? this.finish(true) : null; }

  fireDue(skipped) {
    const cues = this.shot.cues;
    while (this.fired < cues.length && (skipped || cues[this.fired].at <= this.t)) {
      const cue = cues[this.fired++], info = { skipped, raid: this.raid, shot: this.shot, at: cue.at };
      cue.run?.(info);
      this.shot.onCue?.(cue, info);
    }
  }

  finish(skipped) {
    this.skipped = skipped;
    this.t = this.end; this.hold = 0;
    this.fireDue(skipped);
    this.scene.cam.free = sampleKeys(this.shot.keys, this.end, this.free);
    this.shot.onFrame?.(this.end, this.raid);
    if (!this.shot.handoff) {
      this.state = 'held';
      this.shot.onEnd?.({ skipped, raid: this.raid, shot: this.shot });
      return 'end';
    }
    // The handoff (DESIGN 2.4): the shoulder view of play, behind the operator.
    const c = this.scene.cam, p = this.raid.player;
    this.yaw = this.shot.yaw ?? Math.atan2(Math.cos(p.face), -Math.sin(p.face));
    this.pitch = this.shot.pitch ?? HANDOFF_PITCH;
    c.mode = 'shoulder'; c.blend = 1;
    this.pin();
    const f = this.free, F = this.from;
    for (const k of POSE) F[k] = f[k];
    F.fov = f.fov; F.cut = f.cut; F.dof = f.dof; F.ext = f.ext ?? SHADOW_EXT.free;
    f.black = f.white = 0; f.mist = f.rain = 1;   // the handoff is play's own picture
    F.focus = f.focus ? { ...f.focus } : this.followPoint({});
    this.state = 'handoff'; this.h = 0;
    this.blendHandoff(0);
    return null;
  }

  // The look the handoff lands on is held there: a mouse or stick turn does not move it.
  pin() { const c = this.scene.cam; c.yaw = this.yaw; c.pitch = this.pitch; }

  followPoint(out) {
    const s = this.scene;
    out.x = s.px; out.z = s.pz; out.y = s.py + 1.2;
    return out;
  }

  // The shoulder pose updateCamera will draw once cam.free is cleared (cam.mode 'shoulder',
  // blend 1), from where the camera follows now. The operator does not move, so it is where
  // play begins and the 30 m teleport cut does not fire.
  target() {
    const s = this.scene, w = s.world || this.raid.world, T = this.to;
    shoulderPose(w, s.px, s.py, s.pz, this.yaw, this.pitch, T);
    T.ext = SHADOW_EXT.shoulder; T.dof = SHOULDER_DOF;
    T.focus = this.followPoint(T.focus || {});
    return T;
  }

  blendHandoff(k) {
    const F = this.from, T = this.target(), f = this.free;
    for (const key of POSE) f[key] = lerp(F[key], T[key], k);
    f.fov = lerp(F.fov, T.fov, k); f.cut = lerp(F.cut, T.cut, k); f.dof = lerp(F.dof, T.dof, k);
    f.ext = lerp(F.ext, T.ext, k);
    const fo = f.focus = this.handoffFocus ||= {};
    fo.x = lerp(F.focus.x, T.focus.x, k); fo.z = lerp(F.focus.z, T.focus.z, k);
    fo.y = lerp(F.focus.y ?? T.focus.y, T.focus.y, k);
    this.scene.cam.free = f;
  }

  giveControl() {
    const info = { skipped: !!this.skipped, raid: this.raid, shot: this.shot };
    this.clear();
    info.shot.onEnd?.(info);
    return 'control';
  }

  // A held shot lets go: the game camera takes over at once and input is free.
  release() { if (this.active) this.clear(); }
  // Abandons whatever runs, firing nothing (a raid ended, the game left play).
  stop() { if (this.active || this.raid) this.clear(); }

  clear() {
    this.scene.cam.free = null;
    if (this.raid) this.raid.cutscene = null;
    this.state = 'idle'; this.raid = null; this.shot = null; this.hold = 0; this.armed = false;
    this.yaw = this.pitch = undefined;
  }

  // What the page shows (ui/cutscene-view.js): the HUD is out while a shot runs and fades back
  // in through the handoff; the skip plate shows after SKIP_PLATE_AT seconds of a skippable shot.
  view() {
    const s = this.state;
    const v = {
      active: s !== 'idle',
      hud: s === 'playing' || s === 'held' ? 'out' : s === 'handoff' ? 'in' : 'shown',
      plate: s === 'playing' && this.shot.skippable && this.t >= SKIP_PLATE_AT,
      hold: s === 'playing' ? clamp01(this.hold / SKIP_HOLD) : 0,
    };
    // The shot's own black or white over the picture (a key's black and white; PR-F5).
    if (s === 'playing' || s === 'held') { v.black = this.free.black || 0; v.white = this.free.white || 0; }
    return v;
  }
}

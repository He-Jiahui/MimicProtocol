// Keyboard, mouse and touch to simulation input (doc 15, section 5).
// Q and Space are deliberately unassigned in the demo.

import { angleDiff, clamp } from '../core/math.js';
import { clampElevation } from '../sim/gun.js';
import { TouchControls } from './touch.js';
import { flierAimY, sampleAutoFire } from './auto-fire.js';
import { resolveSkill, sampleSkill } from './skill-drag.js';
import { seekCandidates, seekTarget } from './skill-seek.js';
import { skillFamily, skillSlots } from './skill-families.js';
import { CHEST, MELEE_UP } from '../sim/data.js';
import { isLocked } from '../sim/locks.js';
import { padFrame } from './pad.js';

const TOUCH_LOOK_PER_PX = .0045;

// Movement axes and a stored dodge use the same camera basis.
function worldMove(right, forward, shoulder, yaw) {
  if (!shoulder) return [right, -forward];
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  return [sy * forward + cy * right, -cy * forward + sy * right];
}

function quickDodgeOverride(release, raid, sight, shoulder, yaw, scene) {
  if (release.action !== 'dodge' || release.aimed) return null;
  const p = raid.player, slot = raid.skillBuild?.slots.s, rules = raid.skillBuild?.rules;
  // main.js steps at 60 Hz. The raid walks, turns and ticks cooldowns before
  // trying S. A refused press must not lend that walk or another shot its override.
  const step = 1 / 60;
  if (isLocked(raid, 'dodge') || p.dead || p.hidden || p.air || p.cd.s > step || p.webT > step || p.dash?.t > step) return {};
  if (skillFamily(slot?.behavior) === 'movement') {
    if (rules.backsight) return {}; // The kit reverses its own sight.
    const stick = release.move;
    const [mx, mz] = stick ? worldMove(stick.x, -stick.y, shoulder, yaw) : [0, 0];
    return { aim:{mx,mz} }; // Zero uses the kit's normal facing fallback.
  }
  if (slot?.behavior !== 'lunge' || rules.crossStep) return null;

  const { distance, radius } = slot.params, stick = release.move;
  let dx, dz, chosen;
  if (stick) [dx, dz] = worldMove(stick.x, -stick.y, shoulder, yaw);
  else {
    const rows = seekCandidates(raid,scene,sight,innerWidth,innerHeight,distance+radius);
    chosen = seekTarget(rows.filter(({body})=>raid.inReachY(body,raid.bodyY(p),MELEE_UP)), release.target);
    dx = (chosen?.x ?? sight.aimX) - p.x; dz = (chosen?.z ?? sight.aimZ) - p.z;
  }
  const length = Math.hypot(dx, dz);
  return { chosen, aim: { aimX: p.x + distance * (length ? dx / length : Math.cos(p.face)),
    aimZ: p.z + distance * (length ? dz / length : Math.sin(p.face)), aimY: NaN, aimPick: 0 } };
}

export class Input {
  constructor(canvas, topSurface = () => null) {
    this.canvas = canvas;
    this.topSurface = topSurface;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: innerWidth / 2, y: innerHeight / 2, l: false, r: false };
    this.wheel = 0;
    this.locked = false;
    this.lockWanted = false;
    this.touch = new TouchControls(document.getElementById('hud'));
    this.setTouchMode(matchMedia('(pointer: coarse)').matches);
    this.planCursor = { x: 0, y: 0.22 }; // normalized screen coordinates, retained on stick release
    this.playerScreen = [0, 0, 0];
    this.stickLook = false;
    document.addEventListener('pointerdown', (e) => { this.setTouchMode(e.pointerType !== 'mouse'); }, true);
    this.onLockLost = null;
    this.sim = { mx: 0, mz: 0, aimX: 0, aimZ: 0, aimY: NaN, aimPick: 0, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false, aimHeld: false };
    this.dyaw = 0; this.dpitch = 0;

    addEventListener('keydown', (e) => {
      // The pad's menu steps reach focused controls as synthetic keys; they are not gameplay.
      if (e.isTrusted === false) return;
      document.documentElement.classList.toggle('padNav', false);
      // Only the surface on top may forward shortcuts. A map still painted beneath Pause
      // must neither intercept P nor send its route keys to the raid.
      const owner = topSurface();
      if (owner?.matches('dialog')) return;
      const shellKey = e.code === 'Escape' || e.code === 'KeyP';
      const ownKey = owner?.id === 'mapModal' && ['KeyM','KeyG','KeyX'].includes(e.code)
        || owner?.id === 'invModal' && e.code === 'KeyR';
      if (!shellKey && !ownKey && (owner || e.target.closest?.('input, select, button'))) return;
      this.setTouchMode(false);
      if (['Tab', 'AltLeft', 'AltRight', 'Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      this.pressed.add(e.code);
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    const interrupt = () => {
      this.usePending = false; this.keys.clear(); this.endFrame(); this.mouse.l = this.mouse.r = false;
      this.touch.reset(); this.onInterrupt?.();
    };
    addEventListener('blur', interrupt);
    document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      document.documentElement.classList.toggle('padNav', false);
      this.setTouchMode(false);
      this.stickLook = false;
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      // A sheet can leave the OS pointer at any edge. Only fresh gameplay motion
      // may turn the shoulder view. Without capture, middle mouse lets the player
      // lift/reposition the pointer for another sweep without turning or firing.
      if (this.mouseLookActive !== false && (this.locked || (e.target === canvas && !(e.buttons & 4)))) {
        this.dyaw += e.movementX; this.dpitch += e.movementY;
      }
    });
    canvas.addEventListener('mousedown', (e) => {
      if (this.touchMode) return;
      if (e.button === 1 && this.mouseLookActive && !this.locked) { e.preventDefault(); return; }
      if (this.lockWanted && !this.locked && !this.lockUnavailable) { this.requestLock(); return; }
      if (e.button === 0) this.mouse.l = true;
      if (e.button === 2) this.mouse.r = true;
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.l = false;
      if (e.button === 2) this.mouse.r = false;
    });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockerror', () => { this.lockUnavailable = true; });
    document.addEventListener('pointerlockchange', () => this.syncPointerLock());
  }

  setTouchMode(on) {
    if (this.touchMode === on) return;
    // Back, a mouse click or a hovering trackpad must act on the open phone bag
    // before another input mode can replace its tabs and their focus targets.
    if (!on && this.touchMode && this.topSurface?.()?.matches('#invModal.phoneBag')) return;
    this.touchMode = on;
    document.documentElement.classList.toggle('touchUI', on);
    this.touch.reset();
    if (on) {
      this.mouse.l = this.mouse.r = false;
      if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
    }
  }

  syncPointerLock() {
    const was = this.locked;
    this.locked = document.pointerLockElement === this.canvas;
    if (this.locked) {
      // A previously requested lock can arrive after a sheet has opened.
      if (!this.lockWanted || this.touchMode) this.releaseLock();
    } else {
      const intentional = this.releasingLock;
      this.releasingLock = false;
      if (was && !intentional && this.lockWanted && !this.touchMode) this.onLockLost?.();
    }
  }
  requestLock() {
    this.lockWanted = true;
    if (this.touchMode || this.releasingLock) return;
    try { this.canvas.requestPointerLock()?.catch(() => { this.lockUnavailable = true; }); }
    catch { this.lockUnavailable = true; } // The shoulder keeps its center ray without capture.
  }
  releaseLock() {
    this.lockWanted = this.lockUnavailable = false;
    this.mouseLookActive = false;
    this.dyaw = this.dpitch = 0;
    if (!this.releasingLock && document.pointerLockElement === this.canvas) {
      // The loss event is async. A frame-zero claim may re-arm aim before it arrives.
      this.releasingLock = true;
      document.exitPointerLock?.();
    }
  }
  take(code) { return this.pressed.has(code); }
  // A standard pad, read once a frame: held buttons, this frame's presses and a menu step.
  pollPad(dt) {
    const pad = this.standardPad();
    if (!pad) { this.padHeld?.clear(); return null; }
    this.padState ??= { prev: [], dir: null, t: 0 };
    return padFrame(this.padState, pad, dt);
  }
  // In play, pad buttons stand for keys (ui/pad.js). A button still held from a menu press does
  // not count until it is released, so the A that took a card is not also a held Interact.
  setPadKeys(frame, map) {
    this.padHeld ??= new Set(); this.padBlock ??= new Set();
    this.padHeld.clear();
    for (const b of [...this.padBlock]) if (!frame?.held.has(b)) this.padBlock.delete(b);
    if (!frame) return;
    for (const b of frame.held) { const code = map.get(b); if (code && !this.padBlock.has(b)) this.padHeld.add(code); }
    for (const b of frame.edges) { const code = map.get(b); if (code && !this.padBlock.has(b)) this.pressed.add(code); }
  }
  // A menu owns the pad: nothing it holds reaches play until released.
  blockPad(frame) {
    this.padHeld?.clear();
    this.padBlock ??= new Set();
    for (const b of frame?.held || []) this.padBlock.add(b);
  }
  restoreSkillStep() {
    Object.assign(this.sim, this.skillStep.restore);
    delete this.sim.viewAimX; delete this.sim.viewAimZ;
    this.skillStep = null;
  }
  consumedStep() {
    this.lastSkillPulse = this.skillStep?.action;
    if (this.skillStep) {
      const { cue, refusal } = this.skillStep;
      if (refusal) this.touch.flashRefusal(refusal);
      if (cue && cue.events.slice(cue.start).some(e => e.t==='skill' && e.slot===cue.slot)) {
        this.sim.seekCue = this.touch.seekCue = { target:cue.target, impact:cue.impact, shape:cue.shape, until:performance.now()+300 };
      }
      this.touch.skillReleases.shift();
      this.restoreSkillStep();
    }
    this.touch.consumed();
    this.usePending = this.sim.interactPressed = false;
  }
  endFrame() { this.pressed.clear(); this.wheel = 0; this.dyaw = 0; this.dpitch = 0; }

  standardPad() {
    // Embedded pages may deny the Gamepad API while allowing keyboard, mouse and touch.
    if (!this.padUnavailable) {
      try { return globalThis.navigator?.getGamepads?.()?.find((g) => g?.mapping === 'standard'); }
      catch { this.padUnavailable = true; }
    }
    return null;
  }

  // Build the per-frame simulation input from device state and the camera.
  build(scene, raid, dt) {
    // Another render can arrive before a fixed step. Rebuild from the normal sight;
    // leave the queued release intact until the simulation actually consumes it.
    if (this.skillStep) {
      this.touch.taps.delete(this.skillStep.action);
      this.restoreSkillStep();
    }
    const s = this.sim, k = this.padHeld?.size ? new Set([...this.keys, ...this.padHeld]) : this.keys, c = scene.cam;
    const dodgeSlot = raid.skillBuild?.slots?.s;
    this.touch.pressDodge = skillFamily(dodgeSlot?.behavior) === 'movement';
    this.touch.useDodgeStick = this.touch.pressDodge ? !raid.skillBuild.rules.backsight
      : dodgeSlot?.behavior === 'lunge' && !raid.skillBuild.rules.crossStep;
    const lookActive = !this.touch.blocked && !c.free && !raid.stall;
    this.lookBlocked = !lookActive;
    s.aimHeld = lookActive && k.has('AltLeft');
    const shoulder = !!raid.driving || c.mode === 'shoulder' || s.aimHeld || c.blend > 0.5;
    this.touch.setAimMode?.(!lookActive || raid.driving ? 'inactive' : shoulder ? 'shoulder' : 'tactical');
    const dragX = this.touch.lookX ?? 0, dragY = this.touch.lookY ?? 0;
    this.touch.lookX = this.touch.lookY = 0;
    this.mouseLookActive = shoulder && lookActive;
    this.canvas?.classList?.toggle?.('shoulderLook', this.mouseLookActive);
    // Arrow keys and the pad retain their continuous look rates; touch drag uses CSS pixels.
    const pad = this.standardPad();
    const axis = (n) => Math.abs(pad?.axes?.[n] || 0) > 0.16 ? pad.axes[n] : 0;
    const f = clamp(-this.touch.move.y + (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0) - axis(1), -1, 1);
    const r = clamp(this.touch.move.x + (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + axis(0), -1, 1);
    s.throttle = clamp(f, -1, 1); s.steer = clamp(r, -1, 1);
    [s.mx, s.mz] = worldMove(r, f, shoulder, c.yaw);

    let ndcX = (this.mouse.x / innerWidth) * 2 - 1, ndcY = 1 - (this.mouse.y / innerHeight) * 2;
    const lx = clamp(this.touch.aim.x + axis(2) + Number(k.has('ArrowRight')) - Number(k.has('ArrowLeft')), -1, 1);
    const ly = clamp(this.touch.aim.y + axis(3) + Number(k.has('ArrowDown')) - Number(k.has('ArrowUp')), -1, 1);
    if (lookActive && (lx || ly)) this.stickLook = true;
    if (this.lookBlocked || !(lx || ly)) this.waitForLookRelease = !!(lx || ly);
    const tapCenter = this.touch.centerTap; this.touch.centerTap = false;
    if (!shoulder || c.free) this.footBearing = null;
    if (shoulder) {
      const oldYaw = c.yaw, oldPitch = c.pitch;
      // The world ray and HUD share the center even when pointer lock is pending or denied.
      ndcX = ndcY = 0;
      if (lookActive) {
        const reset = this.pressed?.has('Home') || tapCenter;
        const turn = this.dyaw * 0.0024 + dragX * TOUCH_LOOK_PER_PX + (this.waitForLookRelease ? 0 : lx * 2.8 * dt);
        if (!raid.driving && !scene.followCar) {
          // Using the body facing after a reset fed shoulder parallax back into the next reset.
          if (this.footBearing?.player !== raid.player) this.footBearing = {player:raid.player, yaw:c.yaw, move:null};
          const ref = this.footBearing, direction = (f || r) ? Math.atan2(r,f) : null;
          if (direction === null) ref.move = null;
          else if (ref.move === null || Math.abs(angleDiff(direction,ref.move)) > 0.12 || (!reset && turn)) {
            ref.yaw = c.yaw + direction + (reset ? 0 : turn);
            ref.move = direction;
          }
        }
        if (reset) {
          c.yaw = raid.driving ? Math.PI - raid.driving.yaw : this.footBearing?.yaw ?? c.yaw;
          c.pitch = 0.18;
        } else {
          c.yaw += turn;
          const tilt = this.dpitch * 0.002 + dragY * TOUCH_LOOK_PER_PX + (this.waitForLookRelease ? 0 : ly * 1.5 * dt);
          c.pitch = -clampElevation(-c.pitch - tilt);
        }
      }
      // Shoot using this frame's look, even when the trigger and stick moved together.
      if (c.yaw !== oldYaw || c.pitch !== oldPitch) scene.updateCamera(raid, s, 0, innerWidth / innerHeight);
    } else if (this.wheel) c.dist = clamp(c.dist + this.wheel * 3, 24, 54);
    const manual = ['summoner','blade','toxic','rifleman'].includes(raid.player.classId);
    const aimDir = this.touch.direction;
    if (!shoulder && this.touchMode && manual && raid.skillBuild && !raid.driving && aimDir && (this.touch.aim.x || this.touch.aim.y) && aimDir.reach > 0) {
      // Project the chosen ground point under the stick. Short deflections can rebuild a near
      // footprint; long ones can lead a runner without snapping onto the runner's body.
      const p = raid.player, d = aimDir, slots = raid.skillBuild.slots;
      const range = (slots.r.params.range || slots.m1.params.range) * d.reach;
      const x = p.x + d.x * range, z = p.z + d.y * range, point = this.playerScreen;
      if (scene.toScreen(x,raid.world.floorAt(x,z)+1.2,z,innerWidth,innerHeight,point)) {
        ndcX = point[0] * 2 / innerWidth - 1; ndcY = 1 - point[1] * 2 / innerHeight;
      }
    } else if (!shoulder && this.touchMode && this.touch.direction) {
      // Aim from the operator's projected position, even while the camera follows.
      const p = this.playerScreen, d = this.touch.direction, reach = Math.min(innerWidth, innerHeight) * 0.19;
      if (!scene.toScreen(raid.player.x, 1.2, raid.player.z, innerWidth, innerHeight, p)) { p[0] = innerWidth / 2; p[1] = innerHeight / 2; }
      ndcX = (p[0] + reach * d.x) * 2 / innerWidth - 1;
      ndcY = 1 - (p[1] + reach * d.y) * 2 / innerHeight;
    } else if (!shoulder && (this.touchMode || this.stickLook)) {
      const speed = 1.5 * Math.min(innerWidth, innerHeight) * dt;
      ndcX = this.planCursor.x = clamp(this.planCursor.x + lx * speed / innerWidth, -0.98, 0.98);
      ndcY = this.planCursor.y = clamp(this.planCursor.y - ly * speed / innerHeight, -0.98, 0.98);
    } else if (!shoulder) { this.planCursor.x = ndcX; this.planCursor.y = ndcY; }
    const a = scene.aimPoint(ndcX, ndcY, raid);
    s.vp = c.vp; // Latchcut uses the same camera frame as the cursor.
    // A bad camera frame must not poison the aim (and through it, the next camera).
    if (!Number.isFinite(a[0]) || !Number.isFinite(a[1])) { a[0] = raid.player.x; a[1] = raid.player.z - 1; a[2] = NaN; a[3] = null; }
    s.aimX = a[0]; s.aimZ = a[1]; s.aimY = a[2]; s.aimLine = shoulder; s.aimPick = a[3] ? a[3].id : 0;
    // The touch aim stick (doc 64 Package 9): its bearing is the player's, and the height snaps
    // to the nearest valid target along it. Nothing else is assisted.
    if (!manual && !shoulder && this.touchMode && !raid.driving && raid.snapAlong) {
      const p = raid.player, snap = raid.snapAlong(p.x, p.z, a[0] - p.x, a[1] - p.z);
      if (snap) {
        const l = Math.hypot(a[0] - p.x, a[1] - p.z) || 1;
        s.aimX = p.x + (a[0] - p.x) / l * snap.along; s.aimZ = p.z + (a[1] - p.z) / l * snap.along;
        s.aimY = raid.aimHeightOf(snap.e); s.aimPick = snap.e.id;
      }
    }
    s.m1 = this.mouse.l || !!pad?.buttons?.[7]?.pressed; s.m2 = this.mouse.r || !!pad?.buttons?.[6]?.pressed;
    s.dodge = k.has('ShiftLeft') || k.has('ShiftRight');
    s.ult = k.has('KeyR'); s.scan = k.has('KeyC'); s.interact = k.has('KeyE'); s.quick1 = k.has('Digit1');
    for (const action of ['m1', 'm2', 'dodge', 'ult', 'scan', 'interact', 'quick1']) s[action] ||= this.touch.active(action);
    // Keep a short Use tap across render-only frames, but never through a modal.
    this.usePending = !this.touch.blocked && !!(this.usePending || this.pressed?.has('KeyE') || this.touch.taps?.has('interact'));
    s.interactPressed = this.usePending;
    if (!s.ult) this.releaseUlt = false;
    else if (raid.driving || this.releaseUlt) { this.releaseUlt = true; s.ult = false; }
    if (this.touch.freshAuto) { this.autoFire = null; this.touch.freshAuto = false; }
    const release = this.touch.skillReleases?.[0];
    const finger = !release && this.touchMode && lookActive && !s.interact && !this.touch.skillDrag && this.touch.aimFinger;
    const onScreen = e => {
      const point = this.playerScreen;
      return scene.toScreen(e.x, raid.aimHeightOf(e), e.z, innerWidth, innerHeight, point)
        && point[0] >= 0 && point[0] < innerWidth && point[1] >= 0 && point[1] < innerHeight;
    };
    this.autoFire = finger ? sampleAutoFire(raid, s, finger, this.autoFire, performance.now(), onScreen) : null;
    if (this.autoFire) {
      s.m1 ||= this.autoFire.pressed;
      s.aimY = flierAimY(raid, s, this.autoFire.target);
    }
    this.touch.lastAuto = this.autoFire;
    s.skillPreview = null;
    if (this.touch.refusedButton && performance.now() >= this.touch.refusedUntil) this.touch.clearRefusal();
    if (this.touch.seekCue && (performance.now() >= this.touch.seekCue.until || !lookActive || raid.driving || raid.mode==='hub')) this.touch.seekCue=null;
    if (!this.touch.seekCue) delete s.seekCue;
    const drag = this.touch.skillDrag;
    if (this.touchMode && lookActive && !raid.driving && raid.mode !== 'hub') {
      if (drag?.action) {
        const g = sampleSkill(drag,drag.x,drag.y,performance.now());
        if (g.aimed) s.skillPreview = resolveSkill(g,raid,scene,s,innerWidth,innerHeight);
      }
      // Release gestures need a neutral step between same-slot edges. Movement
      // dodges are consumed on press; the kit checks its cooldown on that step.
      if (release && (release.onPress || release.action !== this.lastSkillPulse)) {
        const override = quickDodgeOverride(release, raid, s, shoulder, c.yaw, scene);
        const result = override ?? resolveSkill(release,raid,scene,s,innerWidth,innerHeight);
        const action = release.action, restore = { [action]:s[action] };
        if (result && !result.empty) {
          for (const key of Object.keys(result.aim || {})) restore[key] = s[key];
          if (result.aim?.aimX != null) { s.viewAimX = s.aimX; s.viewAimZ = s.aimZ; }
          Object.assign(s,result.aim);
          this.touch.taps.add(action);
          s[action] ||= this.touch.active(action);
        }
        const slot = skillSlots[action];
        this.skillStep = { action, restore, refusal:result?.noTarget && release.button, cue:result?.chosen && {
          target:result.chosen, impact:[result.chosen.x,raid.aimHeightOf(result.chosen),result.chosen.z],
          shape:result.family==='ground' ? result.shape : null, events:raid.events, start:raid.events.length, slot,
        } };
      }
    } else if (release || drag?.action) this.touch.discardSkills();
    // Dismounting with a manual trigger held must not shoot
    // a bystander: require a fresh press after the driver releases that stick or button.
    if (!s.m1) this.releaseFire = false;
    else if (raid.driving || this.releaseFire) { this.releaseFire = true; s.m1 = false; }
    this.ndcX = ndcX; this.ndcY = ndcY;
    return s;
  }
}

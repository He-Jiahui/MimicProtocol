// The prologue's sound (t390u PR-F6; ALLOC "PR-F6 · Prologue sound"; DESIGN 7.5 Sound column and
// Sound paragraph, 2.4 P-C1, 2.5 P-T1 sub-step d, 7.7). This module decides what plays and when; the
// voices themselves are cues and beds in ui/audio.js. Nothing here is voiced: every line stays text.
//
// It listens to what is already there, and adds no event of its own:
//   - the H5 set-piece events the script emits once at their beats ({ t: 'prologue', what, ... });
//   - the cutscene runner's shot and time (render/cutscene.js), for P-C1's authored times
//     (render/prologue-shots.js C1: the break-up at 5.5, 7.0 and 7.6 s, the strike at 12.5 s and
//     its 0.8 s of black), and the ending's banner cue, which the script raises as a cine banner;
//   - the script's line timeline (sim/prologue.js lineTimes), for the 2.0 s static before the Mayday;
//   - where things are: the aircraft the shot stages, the fires, the teammates' beacons and the
//     helicopter (render/prologue-props.js), heard from the camera's subject while a shot runs and
//     from the operator in play;
//   - the ambient level the rest of the game already reads (ui/ambient-level.js, w.look.ambient).
// A raid on any other world (a district, the hub, the Annex, the range) is ignored outright: no cue,
// no bed and no silence, so their sound is exactly what it was.
import { ambientLevel } from './ambient-level.js';
import { C1 } from '../render/prologue-shots.js';
import { tailFireAt, cabinFireAt, wingFireAt, mateAt, heloPose, setPieceState } from '../render/prologue-props.js';

// ---- The cue table (7.5) ----
// H5 event -> what it sounds. A name is a one-shot cue of ui/audio.js; a bed name says which bed
// the event brings in (its level then follows the thing that makes it).
export const H5_CUES = Object.freeze({
  signalPlaced: 'pickup',   // the signal point set down
  signalLit: 'scan',        // the existing scan sound on activation (raid.sfx already plays it once)
  boulder: 'blast',         // stone breaking
  gate: 'mist',             // a bank dissolving, over its own fade (7.10)
  wreck: 'blast',           // the third rescue: the blast; the tail's fire burns high from here
  mateUp: 'heal',           // a teammate stands; their beacon's chirp stops
  lzLit: 'extract',         // the pad lights: the way out
  heloArrive: 'rotors',     // rotors, arriving from the north
  board: 'downwash',        // the helicopter comes down over the pad: downwash in the trees
  liftOff: 'rotors',        // the rotors climb away north with the hull
});
export const BED_CUES = new Set(['rotors', 'downwash']);
// The ending's banner (PR-F5: 3 s into the ending; the script raises it as a cine banner).
export const BANNER_CUE = 'banner';
// P-C1's authored times (7.7; PR-F5's C1). The impact swells into the cut and is cut with the
// picture; from the strike to the end of the shot nothing plays at all (2.4: 0.8 s of black and
// silence).
export const IMPACT_LEAD = 0.4;
export const SHOT_CUES = Object.freeze({
  'P-C1': [
    { at: C1.tail, cue: 'breakup', part: 'tail' },
    { at: C1.west, cue: 'breakup', part: 'west' },
    { at: C1.east, cue: 'breakup', part: 'east' },
    { at: C1.strike - IMPACT_LEAD, cue: 'impact', len: IMPACT_LEAD },
  ],
});
export const SILENCE = Object.freeze({ shot: 'P-C1', from: C1.strike, to: C1.strike + C1.black });
// The static before the Mayday (2.5 P-T1 d): it plays for the line's own hold, 2.0 s.
export const STATIC_LINE = 'prologue.t1.static';
// A gate with no fade (G1, cleared by the blast) still gets a short breath of mist.
export const MIST_MIN = 0.5;

// ---- The beds: how far each source carries (metres; level = strength / (1 + (d / reach)^2)) ----
export const REACH = { engines: 120, fires: 20, rotors: 60, downwash: 12 };
// Fire strength by section, from the flames PR-F4 draws: the cabins burn largest; the tail burns
// small until the third rescue, then high; the wing panel by the fallen tree is a low fire.
export const FIRE = { cabin: 1, tailLow: 0.6, tailHigh: 1.6, wing: 0.5 };
export const BEDS = ['rainbed', 'engines', 'fires', 'rotors', 'downwash'];
const BEATS = ['P-C1', 'P-C2', 'P-T1', 'P-T2', 'P-T3', 'P-S1', 'P-T4', 'P-T5', 'P-C3', 'P-T6', 'P-T7', 'P-T8', 'P-END'];
const after = (beat, b) => BEATS.indexOf(beat) >= BEATS.indexOf(b);
const carry = (d, reach) => 1 / (1 + (d / reach) ** 2);
const clamp1 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export const isPrologueRaid = (raid) => !!raid?.world?.prologue && !!raid.world.prologueData;

export class PrologueSound {
  constructor(audio) { this.audio = audio; this.raid = null; this.log = []; this.levels = {}; this.hushed = false; }

  reset(raid) {
    this.raid = raid; this.log = []; this.shot = null; this.next = 0; this.staticAt = null;
    this.helo = { helo: null, board: null, lift: null }; this.wreck = false; this.chirpN = [null, null, null];
  }

  note(raid, cue, extra = {}) {
    this.log.push({ time: raid.time, beat: raid.script?.beat ?? null, shot: this.shot?.id ?? null, st: this.shotT ?? null, cue, ...extra });
  }

  play(raid, cue, extra = {}, dist = 0, pan = null, len = null) {
    this.note(raid, cue, extra);
    if (!BED_CUES.has(cue)) this.audio.play(cue, dist, pan, len);
  }

  // One frame's raid events (main.js, beside the sfx loop, before the list is cleared).
  events(raid, ev, now = raid?.time ?? 0) {
    if (!isPrologueRaid(raid)) return;
    if (raid !== this.raid) this.reset(raid);
    const sfx = new Set(ev.filter((e) => e.t === 'sfx').map((e) => e.name));
    for (const e of ev) {
      if (e.t === 'banner' && e.cine) { this.play(raid, BANNER_CUE, { what: 'banner' }); continue; }
      if (e.t !== 'prologue') continue;
      const cue = H5_CUES[e.what];
      if (!cue) continue;
      if (e.what === 'heloArrive') this.helo.helo ??= now;
      if (e.what === 'board') this.helo.board ??= now;
      if (e.what === 'liftOff') this.helo.lift ??= now;
      if (e.what === 'wreck') this.wreck = true;
      const extra = { what: e.what, ...(e.id ? { id: e.id } : {}), ...(e.i !== undefined ? { i: e.i } : {}) };
      // A cue the same frame already plays through the sfx path (signalLit's scan) is not doubled.
      if (sfx.has(cue)) { this.note(raid, cue, { ...extra, via: 'sfx' }); continue; }
      let len = null;
      if (cue === 'mist') len = Math.max(MIST_MIN, raid.mistGates?.[e.id]?.fade ?? 0);
      this.play(raid, cue, extra, 0, null, len);
    }
  }

  // Every frame after the camera has moved. cutscene: the runner; scene: for the camera and its clock.
  frame(raid, cutscene = null, scene = null) {
    const A = this.audio;
    if (!isPrologueRaid(raid)) {
      // Off the prologue: whatever it left on goes quiet; nothing else is touched.
      if (this.raid) { this.raid = null; this.levels = {}; A.endBeds?.(); }
      if (this.hushed) { this.hushed = false; A.hush?.(false); }
      return;
    }
    if (raid !== this.raid) this.reset(raid);
    const now = scene?.time ?? raid.time;
    // The shot running now, and its time (render/cutscene.js).
    const cs = cutscene?.active && cutscene.raid === raid ? cutscene : null;
    const shot = cs?.shot || null;
    if (shot !== this.shot) { this.shot = shot; this.next = 0; }
    this.shotT = shot ? cs.t : null;
    const cues = (shot && SHOT_CUES[shot.id]) || [];
    // Authored times fire as the timeline passes them; a skip drops what it jumped over.
    if (shot && cs.skipped) this.next = cues.length;
    while (shot && this.next < cues.length && cues[this.next].at <= cs.t) {
      const c = cues[this.next++];
      this.play(raid, c.cue, c.part ? { part: c.part } : {}, 0, null, c.len ?? null);
    }
    // The strike: black and silence to the end of P-C1 (and while it holds for P-C2).
    const silent = !!shot && shot.id === SILENCE.shot && cs.t >= SILENCE.from;
    if (silent !== this.hushed) { this.hushed = silent; A.hush?.(silent); this.note(raid, silent ? 'silence' : 'sound'); }

    // The static: the dialogue box opens on it, for its own 2.0 s, before the Mayday.
    const st = raid.script?.lineTimes?.(STATIC_LINE);
    if (st && this.staticAt === null && raid.time >= st.start) { this.staticAt = st.start; this.play(raid, 'static', { line: STATIC_LINE }, 0, null, st.end - st.start); }

    const ear = this.ear(raid, cs, scene);
    const level = { rainbed: 0, engines: 0, fires: 0, rotors: 0, downwash: 0 }, pan = {};
    if (!silent) {
      level.rainbed = ambientLevel(raid.world, raid.nl);
      const D = raid.world.prologueData, beat = raid.script?.beat ?? null;
      // The aircraft, wherever the shot has staged it (P-C1 only): far off, then close.
      const air = raid.prologueAircraft?.poses;
      if (air) for (const p of Object.values(air)) if (p) level.engines = Math.max(level.engines, carry(Math.hypot(p.x - ear.x, p.y - ear.y, p.z - ear.z), REACH.engines));
      // The fires, after the crash.
      if (beat && beat !== 'P-C1') {
        const high = this.wreck || raid.wreckBlown !== undefined;
        let sum = 0, loud = null;
        // One voice per section, from its nearest flame.
        for (const [part, flames] of Object.entries(this.fireSections(raid))) {
          const s = part === 'tail' ? (high ? FIRE.tailHigh : FIRE.tailLow) : part === 'wing' ? FIRE.wing : FIRE.cabin;
          let f = null, d = Infinity;
          for (const q of flames) { const dq = Math.hypot(q[0] - ear.x, q[1] - ear.y, q[2] - ear.z); if (dq < d) { d = dq; f = q; } }
          const v = s * carry(d, REACH.fires);
          sum += v;
          if (!loud || v > loud.v) loud = { v, f };
        }
        level.fires = clamp1(sum);
        if (loud) pan.fires = this.pan(ear, loud.f[0], loud.f[2]);
      }
      // The helicopter, as it is drawn (render/prologue-props.js heloPose).
      const helo = this.heloAt(raid, now);
      if (helo) {
        const d = Math.hypot(helo.x - ear.x, helo.y - ear.y, helo.z - ear.z);
        level.rotors = carry(d, REACH.rotors); level.downwash = carry(d, REACH.downwash);
        pan.rotors = pan.downwash = this.pan(ear, helo.x, helo.z);
      }
      // The teammates' beacons: a soft chirp near each body still down, on its light's pulse
      // (once every two seconds; render/prologue-props.js beaconPulse), from P-C3 on.
      if (beat && after(beat, 'P-C3')) {
        const up = setPieceState(raid).up;
        for (let i = 0; i < 3; i++) {
          if (up[i] != null || this.revived(raid, i)) { this.chirpN[i] = null; continue; }
          const n = Math.floor((now + i * 0.37) / 2);
          if (this.chirpN[i] !== null && n > this.chirpN[i]) {
            const m = mateAt(raid, i), d = Math.hypot(m.x - ear.x, (m.y ?? 0) - ear.y, m.z - ear.z);
            this.play(raid, 'chirp', { i }, d, this.pan(ear, m.x, m.z));
          }
          this.chirpN[i] = n;
        }
      }
    }
    for (const b of BEDS) {
      const v = level[b];
      if (v === (this.levels[b] || 0) && !v) continue;
      this.levels[b] = v;
      A.bed?.(b, v, pan[b] ?? 0);
    }
  }

  // Where the flames are (render/prologue-props.js), by section; fixed for a sheet.
  fireSections(raid) {
    if (this.fires?.world === raid.world) return this.fires.parts;
    const w = raid.world, D = w.prologueData, cab = cabinFireAt(w, D), half = cab.length / 2;
    const parts = { west: cab.slice(0, half), east: cab.slice(half), tail: tailFireAt(D), wing: wingFireAt(w, D) };
    this.fires = { world: w, parts };
    return parts;
  }

  revived(raid, i) { return this.log.some((l) => l.what === 'mateUp' && l.i === i); }

  // Where the sound is heard from: the shot's subject while a camera runs (a long lens hears what it
  // frames), else the operator. Forward is the camera's look, for the pan.
  ear(raid, cs, scene) {
    const f = cs && scene?.cam?.free, p = raid.player;
    if (f) {
      const o = f.focus ? { x: f.focus.x, y: f.focus.y ?? f.ey, z: f.focus.z } : { x: f.ex, y: f.ey, z: f.ez };
      return { ...o, fx: f.tx - f.ex, fz: f.tz - f.ez };
    }
    const c = scene?.cam, y = raid.world.floorAt ? raid.world.floorAt(p.x, p.z) + 1.6 : 1.6;
    return { x: p.x, y, z: p.z, fx: c ? c.tx - c.ex : 0, fz: c ? c.tz - c.ez : -1 };
  }

  // Left -1 to right 1, as ui/threat-sound.js projects a sound onto the camera.
  pan(ear, x, z) {
    const dx = x - ear.x, dz = z - ear.z, d = Math.hypot(dx, dz), f = Math.hypot(ear.fx, ear.fz);
    if (!d || !f) return 0;
    return Math.max(-1, Math.min(1, (-ear.fz * dx + ear.fx * dz) / (f * d)));
  }

  heloAt(raid, now) {
    const H = this.helo, o = raid.setPieces?.helo, LONG = -1e9;
    const s = {
      helo: H.helo ?? (o ? LONG : null),
      board: H.board ?? (o === 'board' || o === 'lift' ? LONG : null),
      lift: H.lift ?? (o === 'lift' ? LONG : null),
    };
    return heloPose(s, now, raid.world.prologueData, raid.player);
  }
}

// Sampled raid and interface cues and their synth fallbacks share one volume and distance curve.
import { rainMix } from './ambient-level.js';
import { assetBytes } from '../asset-source.js';
import { AMBIENT_LOOPS, SAMPLED_CUES } from './sound-assets.js';

// The prologue's beds (t390u PR-F6; DESIGN 7.5): synthesized loops, as the rest of the synth cues.
// voices: a filtered noise ({ noise: filter type, f, q }) or an oscillator ({ osc, f }), each with a
// mix and optional swells [hz, depth, type]. open: a lowpass over the whole bed that opens from the
// first frequency to the second as the level rises (the engines brighten as they close).
const BED_GLIDE = 0.12;
export const BEDS = {
  rainbed: { gain: 0.11, voices: [{ noise: 'highpass', f: 2400, q: 0.4, mix: 1 }, { noise: 'bandpass', f: 900, q: 0.5, mix: 0.25, lfo: [[0.23, 0.3]] }] },
  engines: { gain: 0.34, open: [320, 2400], voices: [
    { osc: 'sawtooth', f: 61, mix: 0.25 }, { osc: 'sawtooth', f: 63.5, mix: 0.25 }, { osc: 'sawtooth', f: 92, mix: 0.18 }, { osc: 'sawtooth', f: 95.5, mix: 0.18 },
    { noise: 'lowpass', f: 600, mix: 0.6 },
  ] },
  fires: { gain: 0.24, voices: [{ noise: 'lowpass', f: 650, mix: 1, lfo: [[0.7, 0.25]] }, { noise: 'highpass', f: 2600, mix: 0.3, lfo: [[9.7, 0.8, 'square'], [3.1, 0.5]] }] },
  rotors: { gain: 0.3, voices: [{ noise: 'bandpass', f: 260, q: 1.2, mix: 1, lfo: [[11.5, 0.85]] }, { osc: 'sine', f: 42, mix: 0.5, lfo: [[11.5, 0.6]] }] },
  downwash: { gain: 0.24, voices: [{ noise: 'lowpass', f: 700, mix: 1, lfo: [[0.4, 0.3]] }, { noise: 'highpass', f: 3200, mix: 0.45, lfo: [[1.3, 0.4]] }] },
};

export class AudioSys {
  constructor() { this.ctx = null; this.vol = 0.6; this.last = {}; this.samples = new Map(); }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.vol;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp); comp.connect(ctx.destination);
    const decode = file => assetBytes(file).then(bytes => ctx.decodeAudioData(bytes));
    for (const [name, cue] of Object.entries(SAMPLED_CUES)) {
      // Absent while loading; null enables the fallback after an actual failure.
      decode(cue.file).then(buffer => this.samples.set(name, buffer), () => this.samples.set(name, null));
    }
    for (const [name, cue] of Object.entries(AMBIENT_LOOPS)) {
      const gain = ctx.createGain(); gain.gain.value = cue.gain;
      if (name === 'rain') {
        const low = ctx.createBiquadFilter(), band = ctx.createBiquadFilter();
        low.type = 'lowpass'; low.frequency.value = ctx.sampleRate / 2; low.Q.value = -3;
        band.type = 'peaking'; band.frequency.value = 430; band.Q.value = 1.2; band.gain.value = 0;
        gain.connect(low); low.connect(band); band.connect(this.master);
        this.rain = { gain, low, band };
      } else gain.connect(this.master);
      decode(cue.file).then(buffer => {
        const source = ctx.createBufferSource(); source.buffer = buffer; source.loop = true;
        source.connect(gain); source.start();
      }, () => {}); // A missing layer leaves the other ambience playing.
    }
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = this.hushed ? 0 : v; }
  setAmbient(level, shelter = 0, indoors = 0) {
    const rain = this.rain;
    if (!rain) return;
    const mix = rainMix(level, shelter, indoors, this.ctx.sampleRate / 2), t = this.ctx.currentTime;
    // Glide across cover edges without rescheduling unchanged filter targets each tick.
    if (rain.mix?.gain !== mix.gain) rain.gain.gain.setTargetAtTime(mix.gain, t, BED_GLIDE);
    if (rain.mix?.cutoff !== mix.cutoff) rain.low.frequency.setTargetAtTime(mix.cutoff, t, BED_GLIDE);
    if (rain.mix?.canopyDb !== mix.canopyDb) rain.band.gain.setTargetAtTime(mix.canopyDb, t, BED_GLIDE);
    rain.mix = mix;
  }

  // Follow raid time, so pausing cannot detach thunder from its flash. Only
  // arm a strike that was seen; suppressing it also cancels pending thunder.
  stormFrame(raid, strike, shelter) {
    if (strike?.thunderAt == null) { this.pendingThunder = null; return; }
    if (strike.env>0 && raid.time < strike.thunderAt) {
      this.pendingThunder = { raid, at:strike.thunderAt };
    }
    if (this.pendingThunder?.raid === raid && this.pendingThunder.at === strike.thunderAt && raid.time >= strike.thunderAt) {
      this.pendingThunder = null;
      this.thunder(strike.dist, Number(shelter));
    }
  }

  thunder(dist, shelter) {
    if (this.ctx?.state !== 'running') return;
    const gain=.12*(3600/dist)*(1-.65*shelter);
    this.noise(2.8,gain,340-200*shelter,'lowpass');
    this.tone(58,2.2,'sine',gain*.45,26);
  }

  tone(freq, dur, type = 'sine', gain = 0.2, to = null, delay = 0, output = this.master) {
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(output); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, gain = 0.2, freq = 1800, type = 'bandpass', delay = 0, output = this.master) {
    const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuffer(); s.loop = true;
    f.type = type; f.frequency.value = freq; f.Q.value = 0.7;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f); f.connect(g); g.connect(output); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  noiseBuffer() {
    const c = this.ctx;
    if (!this.noiseBuf) {
      this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      let b = 0;
      for (let i = 0; i < data.length; i++) {
        const w = Math.random() * 2 - 1; b = (b + 0.04 * w) / 1.04; data[i] = w * 0.5 + b * 3;
      }
    }
    return this.noiseBuf;
  }

  // ---- The prologue's beds and its silence (t390u PR-F6; DESIGN 7.5, 2.4 P-C1) ----
  // A bed is a synthesized loop, built the first time a level above zero is asked of it, whose level
  // ui/prologue-sound.js sets each frame. Nothing else asks, so a district, the hub and the Annex
  // start the same two recorded loops as before and nothing more.
  bed(name, level, pan = 0) {
    const spec = BEDS[name];
    if (!this.ctx || !spec) return;
    if (!this.beds?.[name]) { if (!(level > 0)) return; (this.beds ||= {})[name] = this.makeBed(spec); }
    const b = this.beds[name], t = this.ctx.currentTime, k = Math.max(0, Math.min(1, level));
    b.gain.gain.setTargetAtTime(spec.gain * k, t, BED_GLIDE);
    if (b.pan) b.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), t, BED_GLIDE);
    if (b.filter && spec.open) b.filter.frequency.setTargetAtTime(spec.open[0] + (spec.open[1] - spec.open[0]) * k, t, BED_GLIDE);
    b.level = k;
  }
  makeBed(spec) {
    const c = this.ctx, t = c.currentTime, gain = c.createGain(), sources = [];
    gain.gain.setValueAtTime(0, t);
    const pan = c.createStereoPanner ? c.createStereoPanner() : null;
    if (pan) { gain.connect(pan); pan.connect(this.master); } else gain.connect(this.master);
    let into = gain, filter = null;
    if (spec.open) { filter = c.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.setValueAtTime(spec.open[0], t); filter.Q.value = 0.7; filter.connect(gain); into = filter; }
    for (const v of spec.voices) {
      const mix = c.createGain(); mix.gain.setValueAtTime(v.mix, t); mix.connect(into);
      let src;
      if (v.noise) {
        src = c.createBufferSource(); src.buffer = this.noiseBuffer(); src.loop = true;
        const f = c.createBiquadFilter(); f.type = v.noise; f.frequency.setValueAtTime(v.f, t); f.Q.value = v.q ?? 0.7;
        src.connect(f); f.connect(mix); src.start(t, Math.random() * 1.9);
        sources.push(src);
      } else {
        src = c.createOscillator(); src.type = v.osc; src.frequency.setValueAtTime(v.f, t);
        src.connect(mix); src.start(t);
        sources.push(src);
      }
      // A slow or fast swell on the voice: the rotor's blade slap, the fire's flicker.
      for (const [hz, depth, type = 'sine'] of v.lfo || []) {
        const o = c.createOscillator(), d = c.createGain();
        o.type = type; o.frequency.setValueAtTime(hz, t); d.gain.setValueAtTime(v.mix * depth, t);
        o.connect(d); d.connect(mix.gain); o.start(t);
        sources.push(o);
      }
    }
    return { gain, pan, filter, sources, level: 0 };
  }
  // Off the prologue: every bed fades out and its voices stop, so nothing keeps running silently.
  endBeds(after = 0.6) {
    if (!this.beds || !this.ctx) return;
    const t = this.ctx.currentTime;
    for (const b of Object.values(this.beds)) { b.gain.gain.setTargetAtTime(0, t, BED_GLIDE); for (const s of b.sources) s.stop(t + after); }
    this.beds = undefined;
  }
  swell(dur, gain, output = this.master) {
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuffer(); s.loop = true;
    f.type = 'lowpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(220, t); f.frequency.exponentialRampToValueAtTime(2600, t + dur);
    g.gain.setValueAtTime(gain * 0.04, t); g.gain.exponentialRampToValueAtTime(gain, t + dur); g.gain.setValueAtTime(0, t + dur);
    s.connect(f); f.connect(g); g.connect(output); s.start(t, Math.random()); s.stop(t + dur);
    this.noise(0.06, gain, 1500, 'lowpass', Math.max(0, dur - 0.08), output);   // the crunch, done by the cut
  }
  radio(dur, output = this.master) {
    const c = this.ctx, t = c.currentTime, end = t + dur, carrier = Math.min(0.6, dur * 0.3);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuffer(); s.loop = true;
    f.type = 'bandpass'; f.frequency.setValueAtTime(2200, t); f.Q.value = 0.6;
    // The noise pattern: the hiss breaks up in short steps, then sinks under the carrier.
    for (let u = 0; u < dur - carrier; u += 0.045) g.gain.setValueAtTime(0.05 + 0.09 * Math.random(), t + u);
    g.gain.setValueAtTime(0.05, end - carrier); g.gain.linearRampToValueAtTime(0.015, end - 0.02); g.gain.setValueAtTime(0, end);
    s.connect(f); f.connect(g); g.connect(output); s.start(t, Math.random()); s.stop(end);
    const o = c.createOscillator(), og = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(1000, t);
    og.gain.setValueAtTime(0, t); og.gain.setValueAtTime(0.05, end - carrier); og.gain.setValueAtTime(0, end);
    o.connect(og); og.connect(output); o.start(end - carrier); o.stop(end);
  }
  drift(dur, gain, output = this.master) {
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuffer(); s.loop = true;
    f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(900, t + dur);
    g.gain.setValueAtTime(0.0008, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f); f.connect(g); g.connect(output); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  // Silence: everything, recorded loops included, until it is let go (P-C1's 0.8 s after the strike).
  hush(on) {
    this.hushed = !!on;
    if (this.master) this.master.gain.value = this.hushed ? 0 : this.vol;
  }

  // Finite voices: one oscillator per audible fire; repeated copies share the cue.
  // A 0.025 peak sits 6 dB below the 0.05 warning synth at equal distance.
  playProc(e, dist = 0) {
    if (this.ctx?.state !== 'running') return;
    const now = this.ctx.currentTime, group = this.procVoices ||= [];
    for (let i=group.length-1;i>=0;i--) if (group[i].end <= now) group.splice(i,1);
    const light=e.cost<=30, heavy=e.cost>=80, key='proc:'+e.id, gap=light ? .08 : heavy ? .12 : .1;
    if (now+1e-9 < (this.last[key] ?? -Infinity)+gap || group.length>=8 || group.filter(v=>v.id===e.id).length>=3) return;
    const dur=light?.09:heavy?.29:.17, base=light?630:heavy?185:360, pitch=base+(e.pair||0)*21;
    this.last[key]=now; group.push({id:e.id,end:now+dur+.02});
    this.tone(pitch,dur,heavy?'triangle':'sine',(.025/(1+dist*dist/500))*(light?.62:heavy?1:.8),pitch*(e.advanced?1.8:.55));
  }

  // dist: metres from the listener, used for a simple falloff. len: seconds, for the cues that
  // take their length from the moment (the static, a mist bank's fade, the impact's swell).
  play(name, dist = 0, pan = null, len = null) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (SAMPLED_CUES[name] && !this.samples.has(name)) return;
    const now = this.ctx.currentTime;
    // A piercing round can report several bodies on one frame. Leave air between receipts.
    // Fresh slot presses are already counted in the simulation, including two on one frame.
    const interval = name === 'skillDenied' || name === 'skillReady' ? 0 : name === 'contact' ? 0.08 : 0.035;
    // Exact boundaries can round just below the deadline at nonzero context times.
    if (now + 1e-9 < (this.last[name] ?? -Infinity) + interval) return;
    this.last[name] = now;
    const a = 1 / (1 + (dist * dist) / 500);
    if (a < 0.04) return;
    const output = pan != null && this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : this.master;
    if (output !== this.master) { output.pan.value = pan; output.connect(this.master); }
    const buffer = this.samples.get(name);
    if (buffer) {
      const voice = this.ctx.createBufferSource(), gain = this.ctx.createGain();
      voice.buffer = buffer; gain.gain.value = SAMPLED_CUES[name].gain * a;
      voice.connect(gain); gain.connect(output); voice.start();
      return;
    }
    switch (name) {
      case 'skillDenied': this.tone(185, 0.045, 'triangle', 0.032 * a, 125); break;
      case 'skillReady': this.tone(570, 0.06, 'sine', 0.022 * a, 710); break;
      case 'contact': {
        const pitch = 0.96 + Math.random() * 0.08;
        this.tone(820 * pitch, 0.035, 'triangle', 0.055, 440 * pitch);
        this.noise(0.045, 0.07 * a, 260, 'lowpass');
        break;
      }
      case 'shot': this.noise(0.07, 0.22 * a, 2400); this.tone(190, 0.06, 'square', 0.08 * a, 70); break;
      case 'sentry': this.noise(0.05, 0.1 * a, 3200); break;
      case 'rail': this.tone(900, 0.3, 'sawtooth', 0.16 * a, 90); this.noise(0.25, 0.2 * a, 1200); break;
      case 'slash': this.noise(0.1, 0.16 * a, 4200, 'highpass'); break;
      case 'slash3': this.noise(0.16, 0.22 * a, 3000, 'highpass'); this.tone(520, 0.12, 'triangle', 0.08 * a, 180); break;
      case 'whirl': this.noise(0.3, 0.2 * a, 2200); this.tone(300, 0.3, 'sawtooth', 0.07 * a, 700); break;
      case 'dash': this.noise(0.18, 0.12, 900, 'lowpass'); break;
      case 'thump': this.tone(140, 0.12, 'sine', 0.2, 60); break;
      case 'pop': this.noise(0.18, 0.22 * a, 700, 'lowpass'); this.tone(90, 0.18, 'sine', 0.2 * a, 40); break;
      case 'spit': this.noise(0.12, 0.12 * a, 1500); this.tone(420, 0.1, 'sine', 0.06 * a, 200); break;
      case 'hiss': this.noise(0.5, 0.1 * a, 5200, 'highpass'); break;
      case 'deploy': this.tone(320, 0.08, 'square', 0.1, 640); this.tone(640, 0.1, 'square', 0.08, 640, 0.08); break;
      case 'hurt': this.tone(160, 0.16, 'sawtooth', 0.2, 60); this.noise(0.1, 0.14, 500, 'lowpass'); break;
      case 'kill': this.noise(0.16, 0.16 * a, 900, 'lowpass'); this.tone(260, 0.14, 'triangle', 0.1 * a, 70); break;
      case 'killbig': this.noise(0.45, 0.3 * a, 500, 'lowpass'); this.tone(120, 0.5, 'sawtooth', 0.16 * a, 30); break;
      case 'blast': this.noise(0.4, 0.3 * a, 420, 'lowpass'); this.tone(80, 0.4, 'sine', 0.3 * a, 30); break;
      case 'slam': this.noise(0.3, 0.3 * a, 300, 'lowpass'); this.tone(60, 0.35, 'sine', 0.35 * a, 28); break;
      case 'fuse': this.tone(600, 0.5, 'square', 0.07 * a, 1800, 0, output); break;
      // A Shrike: heavy wingbeats as it flares over its mark (the dive warning, audible under a
      // roof), a shorter clap as it takes off, and a rising tear of air as it stoops.
      case 'wingbeat': for (let k = 0; k < 3; k++) { this.noise(0.16, (0.16 + k * 0.06) * a, 260, 'lowpass', k * 0.2, output); this.tone(70, 0.14, 'sine', (0.12 + k * 0.04) * a, 45, k * 0.2, output); } break;
      case 'flap': for (let k = 0; k < 2; k++) this.noise(0.12, 0.12 * a, 380, 'lowpass', k * 0.14); break;
      case 'dive': this.noise(0.36, 0.2 * a, 1400, 'bandpass', 0, output); this.tone(520, 0.34, 'sawtooth', 0.05 * a, 1500, 0, output); break;
      case 'charge': this.tone(180, 0.9, 'sawtooth', 0.07 * a, 900, 0, output); break;
      case 'break': this.noise(0.25, 0.25 * a, 3600, 'highpass'); this.tone(1200, 0.2, 'triangle', 0.1 * a, 300); break;
      case 'clank': this.tone(1700, 0.12, 'square', 0.05 * a, 1400); this.noise(0.06, 0.12 * a, 4200, 'highpass'); break;
      case 'reveal': this.tone(700, 0.35, 'sawtooth', 0.09 * a, 110); this.noise(0.3, 0.1 * a, 2600); break;
      case 'scan': this.tone(240, 0.7, 'sine', 0.16, 1500); this.tone(1500, 0.5, 'sine', 0.05, 300, 0.15); break;
      case 'pickup': this.tone(880, 0.08, 'sine', 0.12, 1320); break;
      case 'warn': this.tone(1500, 0.07, 'square', 0.05 * a, 1900, 0, output); break;
      case 'wave': this.tone(98, 0.7, 'sawtooth', 0.1, 70); this.tone(196, 0.5, 'triangle', 0.06, 147, 0.1); break;
      case 'clean': this.tone(880, 0.09, 'sine', 0.12, 1760); this.tone(1320, 0.14, 'sine', 0.08, null, 0.07); break;
      case 'xp': this.tone(1320 + Math.random() * 300, 0.05, 'sine', 0.05, 1900); break;
      case 'stall': this.tone(1800, 0.03, 'square', 0.025); break;   // the Clerk's counter: a quiet local click
      case 'coin': this.tone(1240, 0.07, 'square', 0.07); this.tone(1660, 0.12, 'square', 0.07, null, 0.07); break;
      case 'item': this.tone(520, 0.1, 'triangle', 0.14); this.tone(780, 0.1, 'triangle', 0.14, null, 0.09); this.tone(1040, 0.2, 'triangle', 0.14, null, 0.18); break;
      case 'level': this.tone(440, 0.12, 'square', 0.08); this.tone(660, 0.12, 'square', 0.08, null, 0.1); this.tone(880, 0.25, 'square', 0.08, null, 0.2); break;
      case 'open': this.noise(0.14, 0.14 * a, 700, 'lowpass'); this.tone(300, 0.08, 'square', 0.05 * a, 200); break;
      case 'door': this.noise(0.2, 0.12 * a, 500, 'lowpass'); this.tone(170, 0.18, 'triangle', 0.06 * a, 120); break;
      case 'rattle': this.noise(0.22, 0.2 * a, 1800, 'bandpass'); this.tone(95, 0.2, 'square', 0.05 * a, 80); break;
      case 'contract': this.tone(660, 0.12, 'sine', 0.12); this.tone(990, 0.22, 'sine', 0.12, null, 0.12); break;
      case 'banner': case 'zone': this.tone(110, 0.9, 'sawtooth', 0.09, 55); this.tone(330, 0.6, 'sine', 0.06, 220); break;
      case 'heal': this.tone(500, 0.3, 'sine', 0.12, 1000); break;
      case 'ult': this.tone(200, 0.5, 'sawtooth', 0.12, 800); this.noise(0.4, 0.12, 1600); break;
      case 'extract': this.tone(330, 0.6, 'sine', 0.1, 660); break;
      case 'boss': this.tone(55, 1.6, 'sawtooth', 0.22, 38); this.noise(1.2, 0.2, 240, 'lowpass'); break;
      case 'win': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.14, null, i * 0.13)); break;
      case 'lose': [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.45, 'sawtooth', 0.1, null, i * 0.18)); break;
      // The prologue's one-shots (t390u PR-F6; DESIGN 7.5). Nothing is voiced.
      // The aircraft breaking up: a section tearing away, metal and air.
      case 'breakup': this.noise(1.1, 0.26 * a, 700, 'bandpass', 0, output); this.noise(0.6, 0.16 * a, 3400, 'highpass', 0.05, output); this.tone(260, 0.9, 'sawtooth', 0.09 * a, 70, 0, output); break;
      // The strike: a roar that swells into the lens and is cut, hard, with the picture.
      case 'impact': this.swell(len ?? 0.4, 0.55 * a, output); break;
      // First contact: radio hiss with a broken pattern, then the carrier tone as the link connects;
      // both stop at the end of the line's hold, when the Mayday shows.
      case 'static': this.radio(len ?? 2, output); break;
      // A mist bank going, over its own fade.
      case 'mist': this.drift(Math.max(0.5, len ?? 1), 0.1 * a, output); break;
      // A teammate's chest beacon: a soft double chirp.
      case 'chirp': this.tone(2650, 0.06, 'sine', 0.06 * a, 3200, 0, output); this.tone(3200, 0.05, 'sine', 0.04 * a, null, 0.08, output); break;
      default: break;
    }
  }
}

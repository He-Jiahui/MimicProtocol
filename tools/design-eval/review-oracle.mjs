// Separate from the attack-call sampler: observe the actual area lifetime, emitted events,
// damage and presentation hold consumer in a seeded raid without replacing game methods.
import { PracticeSession, RANGE_DEFAULTS } from '../../src/sim/practice.js';
import { generateWorld } from '../../src/sim/world.js';
import { stepRaid } from '../../src/sim/raid.js';
import { Scene } from '../../src/render/scene.js';
import { HitStop } from '../../src/ui/hitstop.js';

export function observeRange() {
  const yard = generateWorld(7, { annex: true });
  // Route the real first blast through Scene, then drain only its field-effect consumer.
  // World smoke and a scorch mark may legally outlive warning/hit-stop silence.
  let visualTail;
  function sampleTail(event, raid) {
    const scene = new Scene({}); scene.world = yard;
    scene.handleEvents([event]);
    const fx = scene.fieldFx, dt = 1/32;
    const active = () => [fx.live.length, fx.marks.length];
    const samples = {initial:active(), after2s:null, lastBlastS:null, lastMarkS:null};
    for (let i=0; i<=336; i++) {
      scene.ns = 0; fx.draw(scene, dt, raid); fx.drawMarks(scene, dt);
      if (fx.live.length) samples.lastBlastS = i*dt;
      if (fx.marks.length) samples.lastMarkS = i*dt;
      if (i === 64) samples.after2s = active();
    }
    return {impactS:raid.time, throughS:10.5, ...samples, final:active()};
  }
  function run(strength, counter, window, sidestep = false) {
    const raid = new PracticeSession().build(yard, { ...RANGE_DEFAULTS, strength, counter });
    const hold = new HitStop(), dt = 1 / 32, cues = [], impacts = [], hits = [];
    let peakRings = 0, badCues = 0, signalsAfterDrain = 0, drainFrames = 0, lastIds = new Set();
    raid.events.length = 0;
    for (let frame = 1; frame <= (window + 2) / dt; frame++) {
      if (frame === window / dt + 1) raid.practice.setup.counter = false;
      hold.advance(dt);
      const input = sidestep && cues.length ? { mx: 1, mz: 0, aimX: raid.player.x, aimZ: raid.player.z } : undefined;
      stepRaid(raid, dt, input);
      const rings = raid.areas.filter(a => a.kind === 'tele' && a.owner === 'enemy');
      peakRings = Math.max(peakRings, rings.length);
      const events = raid.events.splice(0);
      hold.fromEvents(events);
      // This drill emits at most one incoming attack per step. A ring alone, a
      // repeated alert on an old ring, or a warning at an unrelated emitter fails.
      const starts = rings.filter(a => !lastIds.has(a.id));
      lastIds = new Set(rings.map(a => a.id));
      const alerts = events.filter(e => e.t === 'sfx' && e.name === 'warn');
      if (alerts.length || starts.length) {
        const sound = alerts[0], ring = starts[0];
        if (alerts.length !== 1 || starts.length !== 1 ||
            !raid.practice.targets.some(t => !t.dead && t.x === sound?.x && t.z === sound?.z) ||
            ring?.x !== raid.player.x || ring?.z !== raid.player.z) badCues++;
      }
      for (const e of events) {
        if (e.t === 'sfx' && e.name === 'warn') cues.push(frame * dt);
        if (e.t === 'explode') {
          impacts.push({ at: frame * dt, shake: e.shake });
          if (!visualTail && !sidestep && strength === 1 && counter) visualTail = sampleTail(e, raid);
        }
        if (e.t === 'hurt') hits.push({ at: frame * dt, damage: e.amount, heavy: e.heavy, hold: hold.hold });
      }
      if (frame * dt > window + 1.5) drainFrames++;
      if (frame * dt > window + 1.5 && (rings.length || hold.holding || events.some(e => e.t === 'explode' || (e.t === 'sfx' && ['blast','warn'].includes(e.name))))) signalsAfterDrain++;
    }
    return { cues, impacts, hits, peakRings, badCues, signalsAfterDrain, drainFrames };
  }
  return { tickSeconds: 1 / 32, low: run(1, true, 18), high: run(5, true, 3.5), off: run(1, false, 18), sidestep: run(1, true, 3.5, true), visualTail };
}

// Repeatable paired measurements, not balance assertions. A miss must remain visible.
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { CLASS_IDS } from '../src/sim/data.js';
import { UNIONS } from '../src/sim/accessory-data.js';
import { fuse } from '../src/sim/accessory-draft.js';
import { newProfile, profileStats } from '../src/sim/profile.js';
const world = generateWorld(192, { annex: true });
world.fillRect(45, 60, 159, 139, 0);
const loadouts = {
  passive: ['impact_reserve', 'cadence_spring', 'coolant_spine', 'crit_lattice', 'scoring_bit', 'reach_collar'],
  area: [
    'split_filament',
    'follow_charge',
    'aftershock_lattice',
    'meridian_pulse',
    'thermite_thread',
    'impact_reserve',
    'thorn_mesh',
    'echo_step',
  ],
  guard: ['return_draw', 'plate_reserve', 'hardlight_weave', 'second_skin', 'ablative_film', 'slip_ward', 'quiet_suture'],
};
const gear = profileStats(newProfile()),
  dt = 1 / 30;
function measure(classId, seed, mode, ids, level, link, aspects) {
  const r = new Raid({
      world,
      seed,
      classId,
      mode: 'sandbox',
      gear: aspects ? { ...gear, aspects: [aspects, 'twinned'] } : gear,
    }),
    p = r.player;
  Object.assign(p, { level, x: 100, z: 100, face: 0 });
  r.world.place(p);
  r.recalc();
  for (const id of ids) r.giveItem(id, true, 4);
  if (link) fuse(r, link);
  p.hp = p.maxHp;
  p.barrier = p.barrierMax;
  p.radio = 60;
  p.momentum = 100;
  p.deathMarks = 1;
  const bodies = Array.from({ length: mode === 'pack' ? 7 : 1 }, (_, i) => {
    const b = r.spawnEnemy('dummy', 102 + (i % 3) * 0.7, 100 + Math.floor(i / 3) * 0.7);
    b.hp = b.maxHp = 1e8;
    return b;
  });
  const defense = mode === 'direct' || mode === 'mixed';
  let incoming = 0,
    slow = 0;
  for (let i = 0; i < 30 * (defense ? 300 : 30) && !r.over; i++) {
    const b = bodies[0];
    // Fixed encounter positions, no crowd drift. Attacks can still miss or hit cover.
    Object.assign(p, { x: 100, z: 100 });
    for (const [i, e] of bodies.entries()) Object.assign(e, { x: 102 + (i % 3) * 0.7, z: 100 + Math.floor(i / 3) * 0.7, kx: 0, kz: 0 });
    if (i % 180 === 30) {
      p.iframes = 0.01;
      r.damagePlayer(20, b.x, b.z, { src: b, hitKind: 'direct' });
      p.iframes = 0;
    }
    if (defense && i % 30 === 0 && (mode === 'direct' || i % 600 < 210)) {
      const area = mode === 'mixed' && i % 60 === 0,
        n = area ? 32 : 14;
      incoming += n;
      r.damagePlayer(n, b.x, b.z, { src: b, area, hitKind: area ? 'blast' : 'direct' });
    } else if (!defense && i % 180 === 0) r.damagePlayer(18, b.x, b.z, { src: b, hitKind: 'direct' });
    if (!defense) p.hp = p.maxHp;
    if (!r.over) r.step(dt, { mx: 0, mz: 0, aimX: b.x, aimZ: b.z, m1: true, m2: i % 2 === 0, ult: i % 30 === 0 });
    if (b.st.slowT > 0) slow += dt;
    r.events.length = 0;
  }
  return { survived: defense && !p.dead, amount: defense ? incoming : bodies.reduce((sum, e) => sum + 1e8 - e.hp, 0), slow };
}
const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length,
  seeds = [11, 19];
const worst = {},
  links = {};
for (const c of CLASS_IDS)
  for (const aspect of [false, 'bulwark', 'second_wind'])
    for (const mode of ['solo', 'pack', 'direct', 'mixed']) {
      const sample = (ids, lv, k) => seeds.map((s) => measure(c, s, mode, ids, lv, k, aspect));
      const average = (rows) => avg(rows.map((x) => x.amount));
      const baseline = average(sample([], 1)),
        matched = average(sample([], 10));
      for (const [layout, ids] of Object.entries(loadouts).filter(([k]) =>
        ['direct', 'mixed'].includes(mode) ? k === 'guard' : k !== 'guard',
      )) {
        const samples = sample(ids, 10),
          amount = average(samples),
          ratio = amount / baseline;
        if (!worst[mode] || ratio > worst[mode].ratio)
          worst[mode] = {
            ratio,
            matched: amount / matched,
            classId: c,
            layout,
            aspect,
            horizonSurvivors: samples.filter((s) => s.survived).length,
          };
      }
      if (aspect || !['solo', 'pack'].includes(mode)) continue;
      for (const [k, u] of Object.entries(UNIONS)) {
        const ids = [u.weapon, u.armor],
          off = sample(ids, 10),
          on = sample(ids, 10, k),
          ratio = average(on) / average(off);
        const key = k + '/' + mode;
        if (!links[key] || links[key].ratio < ratio)
          links[key] = { ratio, classId: c, slowDelta: avg(on.map((x) => x.slow)) - avg(off.map((x) => x.slow)) };
      }
    }
console.log(JSON.stringify({ worst, links }, (_, v) => (v === Infinity ? 'infinite' : v), 2));

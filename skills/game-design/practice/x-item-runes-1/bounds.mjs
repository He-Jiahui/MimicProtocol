// Design probe for X-ITEM-RUNES-1, not game code. Flood bound and two worked pairs. Usage: node bounds.mjs
// Intake per pair is one token bucket. Cast sensors have big bursts, so the peak of one event is reported as well.
const curve = (n, c) => n <= 4 ? c[n - 1] : c[3] + (c[3] - c[2]) * Math.log2(n - 3);
const Sc = n => curve(n, [1, 11 / 9, 13 / 9, 5 / 3]), Ec = n => curve(n, [1, 1.35, 1.7, 2.1]);
const KAPPA = Number(process.argv[2] ?? .6), EX = Number(process.argv[3] ?? .65), FCAP = 8, AREA = 2, POOL = 1 + 1.5 + .18, dt = 1 / 30;
// monster HP growth, same as growth.mjs; zone 1 T1 = 9.40 at 30 min (heat 32.5, heat 0 at minute 0), deepest zone T3 adds 2.2 x 1.44 (hp clamp 8 applies to 2.2*1.6*1.44 only)
const H30 = 9.40, deep = H30 * 2.2 * 1.44, F = h => Math.min(FCAP, h ** EX);
console.log('F at 30 min: zone1 T1', F(H30).toFixed(2), 'deepest zone T3', F(deep).toFixed(2));
for (const L of [1, 4, 10, 20]) {
  const cost = [10, 25, 60, 45, 30, 80], caps = [60, 60, 60, 60, 60, 60], bursts = [60, 240, 900, 600, 200, 140], aff = 1.25; let spent = 0, peak = 0, biggest = 0, fires = 0;
  const P = cost.map((c, i) => ({ c, cap: caps[i] * aff * Sc(L), burst: bursts[i] * aff * Sc(L), tok: 0, m: 0 }));
  for (let tick = 0; tick < 1800 / dt; tick++) { let step = 0; for (const p of P) { p.tok = Math.min(p.burst, p.tok + p.cap * dt); const g = Math.min(p.tok, 1e9); p.tok -= g; p.m += g; const n = Math.floor(p.m / p.c + 1e-9); p.m -= n * p.c; spent += n * p.c; fires += n; step += n; biggest = Math.max(biggest, n); } peak = Math.max(peak, step); }
  const worst = Math.floor(900 * aff * Sc(L) / 10); // largest burst (apex_switch) into the cheapest effector
  const sp = spent / 1800, capSum = P.reduce((a, p) => a + p.cap, 0), dmg = h => sp * KAPPA * Ec(L) * F(h) * AREA * POOL * 1.25 * 1.18;
  console.log('flood L' + L + ': spend/s ' + sp.toFixed(0) + ' (sum of caps ' + capSum.toFixed(0) + '), fires/s ' + (fires / 1800).toFixed(0) + ', most fires from one event ' + worst + ' (largest burst into the cheapest effector), most in one step in this mix ' + peak + ', damage/s with area x2, full pool, advanced x1.25, armor break x1.18: zone1 T1 ' + dmg(H30).toFixed(0) + ', deepest T3 ' + dmg(deep).toFixed(0)); }
const pair = (name, every, pts, cap, burst, cost, L) => { const b = { tok: burst * Sc(L) }; let m = 0, got = 0, fires = 0, big = 0, next = 0; for (let t = 0; t < 1800; t += dt) { b.tok = Math.min(burst * Sc(L), b.tok + cap * Sc(L) * dt); if (t >= next) { next += every; const g = Math.min(pts * Sc(L), b.tok); b.tok -= g; got += g; m += g; const n = Math.floor(m / cost + 1e-9); m -= n * cost; fires += n; big = Math.max(big, n); } } const H = [1, 4.71, 9.40]; console.log(name + ' L' + L + ': granted/s ' + (got / 1800).toFixed(1) + ', fires/min ' + (fires / 30).toFixed(1) + ', most fires from one event ' + big + ', damage per fire at 0/15/30 min ' + H.map(h => (cost * KAPPA * Ec(L) * F(h)).toFixed(1)).join('/')); };
for (const L of [1, 4, 8]) { pair('frequent trigger_cam + needle_driver (M1 every .45 s, 18, cost 10)', .45, 18, 60, 60, 10, L); pair('rare apex_switch + shock_lance (R every 25 s, 750, cost 120)', 25, 750, 60, 900, 120, L); }

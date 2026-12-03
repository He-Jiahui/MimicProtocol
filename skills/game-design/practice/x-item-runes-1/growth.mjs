// Design probe for X-ITEM-RUNES-1, not game code. Draft Monte Carlo and paper offense curve; no combat, no human play.
// Usage: node growth.mjs <kappa> <exponent> <catchup 0|1> <trickle and paired first card 0|1> <fcap> <verbose 0|1> <pairing: best|arrival> <catch-up fraction>   (no arguments = design values)
// Both curves start at minute 0: monster HP of a normal enemy in the first zone at T1, and offense relative to a kit with no items.
const curve = (n, c) => n <= 0 ? 0 : n < 4 ? c[Math.floor(n) - 1] + (n % 1) * (c[Math.floor(n)] - c[Math.floor(n) - 1]) : n === 4 ? c[3] : c[3] + (c[3] - c[2]) * Math.log2(n - 3);
const Sc = n => curve(n, [1, 11 / 9, 13 / 9, 5 / 3]), Ec = n => curve(n, [1, 1.35, 1.7, 2.1]);
const heatT = [[0, 0], [1, 1], [2, 3.3], [3, 4.3], [5, 6.3], [8, 9.3], [10, 11.3], [12, 14.5], [15, 17.5], [18, 20.5], [20, 22.5], [25, 27.5], [30, 32.5]]; // measured median heat, invulnerable bots
const lerp = (T, t) => { for (let i = 1; i < T.length; i++) if (t <= T[i][0]) return T[i - 1][1] + (T[i][1] - T[i - 1][1]) * (t - T[i - 1][0]) / (T[i][0] - T[i - 1][0]); return T.at(-1)[1]; };
const Hraw = t => (1 + .6 * Math.min(1, t / 30)) * (1 + .15 * lerp(heatT, t)), H = t => Hraw(t) / Hraw(0);
const [KAPPA, EX, CATCH, STOCK, FCAP] = [+process.argv[2] || .6, +process.argv[3] || .65, +(process.argv[4] ?? 1), +(process.argv[5] ?? 1), +(process.argv[6] ?? 8)], VERB = +(process.argv[7] ?? 1), PAIRING = process.argv[8] || 'best', CUF = +(process.argv[9] ?? .85);
const F = t => Math.min(FCAP, H(t) ** EX);
const supply = [[0, 0], [1, 2], [2, 4], [3, 7], [5, 13], [8, 19], [10, 22], [12, 26], [15, 29], [18, 32], [20, 33], [25, 37], [30, 41]]; // measured median drafts, 10 invulnerable runs that reached 30 min
const picksAt = (t, pace) => pace * lerp(supply, t);
let sv = 7; const rnd = () => { sv = (sv + 0x6D2B79F5) | 0; let t = Math.imul(sv ^ sv >>> 15, 1 | sv); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// Level-1 charge/s per sensor: six-class median of the bot replay (charge-result.json). near_miss/still_anchor/ward_meter are bot-starved, not human rates.
const SENS = {"trigger_cam":38.3,"bore_tap":44.7,"breech_relay":37.6,"charge_tap":44.7,"apex_switch":30.8,"apex_tap":23.6,"slip_coil":22.4,"scan_comb":24.8,"strike_plate":13.4,"bleed_gauge":12.5,"mend_gauge":8.7,"ward_meter":0,"dose_latch":9.1,"near_miss":1.3,"stride_counter":20.8,"surge_rail":7.6,"still_anchor":2.7,"quiet_ear":15.1,"kill_tally":36.4,"salvage_loop":18.9};
const EFF = { needle_driver: 'dmg', arc_splitter: 'dmg', frag_lobber: 'dmg', pellet_fan: 'dmg', splash_jacket: 'dmg', orbit_saws: 'dmg', pulse_ring: 'dmg', burn_thread: 'dmg', shock_lance: 'dmg', seeker_rack: 'dmg', stall_pin: 'ctl', drag_hook: 'ctl', frost_vent: 'ctl', plate_cutter: 'ctl', weak_signal: 'ctl', ward_cell: 'def', mend_draw: 'def', cloak_film: 'def', thorn_shell: 'def', cadence_spring: 'buf', coolant_spine: 'buf', crit_lattice: 'buf' };
const REC = [['strike_plate', 'arc_splitter'], ['scan_comb', 'frost_vent'], ['quiet_ear', 'ward_cell'], ['stride_counter', 'drag_hook'], ['charge_tap', 'frag_lobber'], ['mend_gauge', 'pulse_ring'], ['slip_coil', 'plate_cutter'], ['apex_switch', 'coolant_spine'], ['bore_tap', 'burn_thread'], ['still_anchor', 'shock_lance'], ['surge_rail', 'orbit_saws'], ['bleed_gauge', 'mend_draw']];
const sk = Object.keys(SENS), ek = Object.keys(EFF);
const gradeUp = t => { const Q = 1 + t / 30, w = [70, 25 * Q, 5 * Q ** 1.5]; let x = rnd() * (w[0] + w[1] + w[2]); return (x -= w[0]) < 0 || (x -= w[1]) < 0 ? 1 : 2; }; // grades 0 and 1 give one level, grade 3 gives two: accessory-draft.js showDraft
const ts = [2, 5, 10, 15, 20, 30];
const PROF = {};
function run(pol, pace) {
  const o = { s: {}, e: {} }, adv = [], G = {}; let picks = 0, first = null, ti = 0;
  const mate = (sd, id) => REC.filter(r => r[sd === 's' ? 0 : 1] === id).map(r => o[sd === 's' ? 'e' : 's'][r[sd === 's' ? 1 : 0]] || 0)[0] || 0;
  const ev = t => {
    const left = new Set(Object.keys(o.s)), pairs = [];
    for (const r of adv) { pairs.push(r); left.delete(r[0]); }                       // fused pairs are locked together
    const es = Object.keys(o.e).filter(e => !adv.some(r => r[1] === e)); if (PAIRING === 'best') es.sort((a, b) => (EFF[a] !== 'dmg') - (EFF[b] !== 'dmg') || o.e[b] - o.e[a]);
    const ss = [...left]; if (PAIRING === 'best') ss.sort((a, b) => SENS[b] * Sc(o.s[b]) - SENS[a] * Sc(o.s[a]));
    for (let i = 0; i < Math.min(6 - adv.length, Math.max(es.length, ss.length)); i++) pairs.push([ss[i], es[i]]);  // an unmatched half uses a stock partner
    let solo = 100, buf = 1; const P = 1 + .02 * Math.min(9, Math.max(0, picks - 1));
    for (const [s, e] of pairs) { const a = (s ? SENS[s] * Sc(o.s[s]) : 0) + (STOCK ? 10 : 0), E = e ? Ec(o.e[e]) : STOCK ? .5 : 0; if (!e || EFF[e] === 'dmg') solo += a * KAPPA * E * F(t) * (adv.some(r => r[0] === s && r[1] === e) ? 1.25 : 1); else if (EFF[e] === 'ctl' || EFF[e] === 'buf') buf += Math.min(.25, .06 * Math.sqrt(a / 30 * E)); }
    return solo / 100 * P * buf;
  };
  for (let t = .25; t <= 30; t += .25) {
    while (picks < Math.floor(picksAt(t, pace))) {
      picks++; const nS = Object.keys(o.s).length, nE = Object.keys(o.e).length, off = [];
      for (const sd of [nS <= nE ? 's' : 'e', nS <= nE ? 'e' : 's', rnd() < .5 ? 's' : 'e']) {
        const n = Object.keys(o[sd]).length, pool = (sd === 's' ? sk : ek).filter(i => (o[sd][i] || n < 6) && !off.some(x => x.id === i));
        const have = pool.filter(i => o[sd][i]), fr = pool.filter(i => !o[sd][i]), l = !fr.length || (have.length && rnd() < .5) ? have : fr; if (!l.length) continue;
        const w = l.map(i => mate(sd, i) ? 2 : 1); let x = rnd() * w.reduce((a, b) => a + b, 0), j = 0; while ((x -= w[j]) > 0 && j < w.length - 1) j++;
        off.push({ sd, id: l[j], up: gradeUp(t) });
      }
      const rd = REC.findIndex(r => !adv.includes(r) && o.s[r[0]] >= 4 && o.e[r[1]] >= 4);
      if (rd >= 0 && pol !== 'random') { adv.push(REC[rd]); first ??= { pick: picks, t }; continue; }
      let best = null, bv = -1;
      for (const c of off) { let v = rnd(); if (pol !== 'random') { const L = o[c.sd][c.id] || 0, m = mate(c.sd, c.id); v *= .5; if (m && !adv.some(r => r.includes(c.id))) v += 2 + m + Math.min(L, 4); if (EFF[c.id] === 'dmg') v++; if (!L) v += 1.5; v += c.up * .3; } if (v > bv) { bv = v; best = c; } }
      let up = best.up; const have = [...Object.values(o.s), ...Object.values(o.e)].reduce((a, b) => a + b, 0);
      if (CATCH && have + up < CUF * picksAt(t, 1)) up++;                             // catch-up: one extra level, only while below the reference line
      o[best.sd][best.id] = (o[best.sd][best.id] || 0) + up;
      if (STOCK && picks === 1) { const pick = a => a[Math.floor(rnd() * a.length)]; o.s = { [pick(sk.filter(s => SENS[s] >= 30))]: 1 }; o.e = { [pick(ek.filter(e => EFF[e] === 'dmg'))]: 1 }; }
    }
    if (t >= ts[ti]) { G[ts[ti]] = ev(t); ti++; }
  }
  return { G, first, adv: adv.length, levels: [...Object.values(o.s), ...Object.values(o.e)].reduce((a, b) => a + b, 0), picks };
}
const q = (xs, p) => { xs = xs.slice().sort((a, b) => a - b); return xs[Math.floor(p * (xs.length - 1))]; };
console.log('k=' + KAPPA + ' ex=' + EX + ' catchup=' + CATCH + ' trickle=' + STOCK + ' fcap=' + FCAP + ' H ' + ts.map(t => t + 'm ' + H(t).toFixed(2)).join(' '));
for (const pace of [1, .6, .4]) for (const pol of ['recipe', 'random']) {
  const R = Array.from({ length: 2000 }, () => run(pol, pace)), a = R.filter(r => r.first);
  console.log('pace ' + pace + ' ' + pol + ': ' + ts.map(t => t + 'm ' + [.1, .5, .9].map(p => q(R.map(r => r.G[t]), p).toFixed(2)).join('/') + ' (' + (q(R.map(r => r.G[t]), .5) / H(t)).toFixed(2) + ')').join(' | ') + (pol === 'random' ? '' : ' first-advanced ' + (a.length / R.length * 100).toFixed(0) + '% t50 ' + (a.length ? q(a.map(r => r.first.t), .5) : '-') + ' adv@30 ' + q(R.map(r => r.adv), .5)) + ' | levels@30 ' + q(R.map(r => r.levels), .5) + ' from ' + q(R.map(r => r.picks), .5) + ' picks');
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { t } from '../src/i18n/index.js';
import { generateWorld } from '../src/sim/world.js';
import { ITEMS, ITEM_IDS, UNIONS, value } from '../src/sim/accessory-data.js';
import { ready, fuse, bagDiscard, discardDraft, stipend, openDraft, station, cacheTerms } from '../src/sim/accessory-draft.js';
import { contact, beginCast, leaveFootCombat, cleanDodge, updateAccessories } from '../src/sim/accessory-combat.js';
import { castSkill } from '../src/sim/skills.js';
import { accessoryGrid } from '../src/ui/accessories.js';
const world = generateWorld(192, { annex: true });
world.fillRect(45, 60, 159, 139, 0);
function room(classId = 'rifleman') {
  const r = new Raid({ world, mode: 'sandbox', classId, seed: 7 }),
    p = r.player;
  Object.assign(p, { x: 100, z: 100, face: 0 });
  r.world.place(p);
  const dummy = (x = 102, z = 100) => {
    const e = r.spawnEnemy('dummy', x, z);
    e.hp = e.maxHp = 10000;
    return e;
  };
  return { r, p, dummy };
}
const pick = (r, id) => {
  const i = r.choice.ids.indexOf(id);
  assert.ok(i >= 0, id);
  r.pickChoice(i);
};
const give = (r, id, n = 4) => {
  assert.equal(r.giveItem(id, true, n), true);
  r.player.crit = 0;
};
const pair = (r, k, link = true) => {
  const u = UNIONS[k];
  give(r, u.weapon);
  give(r, u.armor);
  if (link) assert.ok(fuse(r, k));
};
const land = (r, slot, e) => contact(r, beginCast(r, slot), r.player, [e])?.();
const aim = (e, o = {}) => ({ aimX: e.x, aimZ: e.z, mx: 0, mz: 0, ...o });
const run = (r, seconds, input = {}) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) r.step(1 / 60, { mx: 0, mz: 0, aimX: 102, aimZ: 100, ...input });
};
const direct = (r, e, n) => r.damagePlayer(n, e.x, e.z, { src: e, hitKind: 'direct' });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} vs ${b}`);

test('all 21 legacy slugs are retired; every published level curve continues past four', () => {
  const { r } = room();
  const old =
    'hair_trigger spike_gloves plating coolant salvage_eye piercer magnet static_coil arc_lead venom_sac overwatch hardlight frag_rounds orbit_blades arc_emitter nova_core anticoagulant hive_core mimic_heart ghost_signal thermite'.split(
      ' ',
    );
  assert.equal(old.length, 21);
  for (const id of old) assert.equal(r.giveItem(id, true), false);
  assert.deepEqual(
    ['weapon', 'armor'].map((c) => ITEM_IDS.filter((k) => ITEMS[k].category === c).length),
    [14, 13],
  );
  for (const [id, item] of Object.entries(ITEMS))
    for (const extra of [false, true]) {
      const curve = extra ? item.extra : item.curve;
      if (!curve) continue;
      for (let n = 1; n <= 4; n++) assert.equal(value({ [id]: n }, id, extra), curve[n - 1]);
      const d = curve[3] - curve[2],
        f = (n) => value({ [id]: n }, id, extra);
      near(f(5), d > 0 ? curve[3] + d : curve[3] / (1 - d / curve[3]));
      assert.ok((f(1027) - f(5)) * d > 0 && f(1027) > 0, id);
    }
  assert.equal(Object.keys(UNIONS).length, 10);
  for (const u of Object.values(UNIONS)) assert.deepEqual(u.optIn, []);
});
test('the closed case floor carries through to the displayed grade and actual level grant', () => {
  for (const [floor, label, gain] of [[0, 'Standard', 1], [1, 'Enhanced', 1], [3, 'Prototype', 2]]) {
    const { r, p } = room();
    r.rLoot.weighted = weights => weights.findIndex(weight => weight > 0);
    const crate = r.dropCase(p, floor, 1, `fixture-${floor}`);
    r.updatePickups(.4);
    assert.ok(!r.pickups.includes(crate));
    const { id } = r.choice.draft.offers[0];
    assert.equal(t(r.choice.cards[id].tag), `${label} · Lv 0 → ${gain}`);
    pick(r, id);
    assert.equal(p.items[id], gain);
  }
});
test('distinct two-row drafts remain live at 6+6; paid link leaves the same twelve slots', () => {
  const { r, p } = room();
  for (const cat of ['weapon', 'armor']) for (const id of ITEM_IDS.filter((id) => ITEMS[id].category === cat).slice(0, 6)) give(r, id, 5);
  assert.equal(p.itemCount, 12);
  assert.equal(r.giveItem('impact_reserve'), false);
  assert.equal(r.giveItem('ghost_veil'), false);
  const levels = { ...p.items };
  r.draft('Cache', 2, 3, 1);
  const d = r.choice.draft;
  assert.equal(new Set(d.offers.map((o) => o.id)).size, 2);
  assert.ok(d.offers.every((o) => p.items[o.id] && o.grade === 3));
  const k = d.links[0];
  pick(r, k);
  assert.deepEqual(p.items, levels);
  assert.deepEqual(p.links, [k]);
  assert.equal(r.choice, null);
  r.draft('Cache', 2, 3, 1);
  const id = r.choice.ids[0];
  pick(r, id);
  assert.equal(p.items[id], 7);
  assert.equal(p.itemCount, 12);
  const html = accessoryGrid(p, 'bag');
  assert.equal((html.match(/class="accSlot/g) || []).length, 12);
  assert.ok(html.includes('Linked:') && html.includes('>7<'));
  assert.ok(bagDiscard(r, id));
  assert.equal(r.choice, null);
  assert.equal(bagDiscard(r, Object.keys(p.items)[1]), false);
});
test('ready links rotate and compete for one Rime Plate; losing the donor preserves its partner', () => {
  const { r, p } = room();
  give(r, 'rime_plate', 5);
  give(r, 'meridian_pulse', 3);
  assert.equal(ready(p, 'cold_bus'), false);
  give(r, 'meridian_pulse', 1);
  give(r, 'aftershock_lattice');
  pair(r, 'cage_current', false);
  r.draft('Level');
  assert.deepEqual(r.choice.draft.links, ['cold_bus', 'residual_grid']);
  r.pickChoice(0);
  r.draft('Level');
  assert.deepEqual(r.choice.draft.links, ['cage_current', 'cold_bus']);
  pick(r, 'cold_bus');
  assert.equal(ready(p, 'residual_grid'), false);
  r.removeItem('meridian_pulse');
  assert.equal(p.items.rime_plate >= 5, true);
  assert.equal(ready(p, 'residual_grid'), true);
});
test('a discard rerolls only its row, bans the donor, and adds a missing category once', () => {
  const { r, p } = room();
  give(r, 'split_filament', 9);
  give(r, 'echo_step');
  r.draft('World', 2, 1, 1);
  const d = r.choice.draft,
    armor = d.offers.find((o) => ITEMS[o.id].category === 'armor');
  d.offers = [armor];
  assert.ok(discardDraft(r, 'split_filament'));
  assert.equal(r.choice.draft.offers[0], armor);
  assert.ok(r.choice.draft.offers.some((o) => ITEMS[o.id].category === 'weapon'));
  assert.ok(!r.choice.ids.includes('split_filament'));
  assert.equal(discardDraft(r, 'echo_step'), false);
  assert.equal(p.items.echo_step, 4);
});
test('FIFO resolves after the open pick; exactly 11 level drafts at level 12 and 59 at cap', () => {
  const { r, p } = room();
  r.mode = 'raid';
  const cap = Array.from({ length: 59 }, (_, i) => Math.round(12 + 10 * (i + 1) + 0.8 * (i + 1) ** 2));
  const heals = [];
  r.heal = (n, label) => heals.push(label);
  r.offerChoice('Curse', ['first'], () => {
    give(r, 'follow_charge');
    give(r, 'hardlight_weave');
  });
  r.addXp(cap.slice(0, 11).reduce((a, b) => a + b));
  r.draft('Case', 3, 3, 2);
  assert.equal(p.level, 12);
  assert.equal(r.choice.title, 'Curse');
  assert.equal(heals.length, 11);
  r.pickChoice(0);
  assert.ok(r.choice.ids.includes('shatter_veil'));
  pick(r, 'shatter_veil');
  for (let i = 3; i <= 12; i++) {
    assert.equal(r.choice.draft.level, i);
    r.pickChoice(0);
  }
  assert.equal(r.choice.title, 'Case');
  r.pickChoice(0);
  r.addXp(1e9);
  let n = 11;
  while (r.choice) {
    n++;
    r.pickChoice(0);
  }
  assert.equal(n, 59);
  assert.equal(p.level, 60);
  assert.equal(heals.length, 59);
  r.draft('Case');
  r.draft('Next');
  r.finish('dead');
  assert.deepEqual([r.choice, r.rewards.length], [null, 0]);
});
test('stipends cannot multiply a paid refund; a healthy narrow cache pays no stipend', () => {
  const { r, p } = room();
  give(r, 'salvage_hem', 20);
  p.credits = 25;
  // Zero-width exercises the defensive exhaustion settlement; a real full grid still offers upgrades.
  assert.equal(cacheTerms(100, 25, 0).canBuy, false);
  assert.equal(cacheTerms(24, 25, 2).canBuy, false);
  assert.equal(cacheTerms(100, 25, 1).label.values.refund, 25);
  assert.equal(cacheTerms(100, 86, 1).label.values.refund, 60);
  p.credits -= 25;
  openDraft(r, { width: 0, floor: 0, q: 1, price: 25 });
  assert.equal(r.choice, null);
  assert.equal(p.credits, 25);
  assert.equal(stipend({ level: 2 }), 25);
  assert.equal(stipend({}), 60);
  r.draft('Supply Cache', 2, 0, 1, { price: 25 });
  assert.ok(!r.choice.ids.includes('stipend'));
});
test('physical Case captures quality and charges Titan once; ordinary elite keeps its separate loot', () => {
  const { r, p } = room();
  r.mode = 'raid';
  r.rLoot.chance = () => true;
  const enemy = (flags = {}) => Object.assign(r.spawnEnemy('walker', 103, 100, { state: 'hunt', elite: ['armored'] }), flags);
  r.killEnemy(enemy());
  assert.equal(r.pickups.filter((k) => k.kind === 'case').length, 0);
  assert.ok(r.pickups.some((k) => k.kind === 'gear'));
  assert.ok(r.pickups.some((k) => k.kind === 'sample'));
  r.killEnemy(enemy({ wanted: true, wasDisguised: true }));
  assert.deepEqual(
    r.pickups.filter((k) => k.kind === 'case').map((k) => k.floor),
    [1],
  );
  const titan = r.spawnEnemy('titan', 105, 100);
  r.killEnemy(titan);
  const prize = r.pickups.find((k) => k.titan);
  const q = prize.q;
  give(r, 'salvage_hem', 50);
  r.updatePickups(0.6);
  assert.equal(prize.x, 105);
  assert.equal(r.traces.size, 0);
  p.x = 105;
  r.updatePickups(0.1);
  assert.equal(r.pressT, 75);
  assert.equal(r.choice.draft.q, q);
  assert.equal(r.choice.draft.floor, 3);
  r.pickChoice(0);
  r.updatePickups(0.5);
  assert.equal(r.pressT, 75);
});
test('all six kits spend each original slot once, independent of number of bodies, ticks or pets', () => {
  for (const cls of ['rifleman', 'blade', 'summoner', 'toxic', 'seamwright', 'surveyor']) {
    const { r, p, dummy } = room(cls),
      a = dummy(),
      b = dummy(102.5);
    p.momentum = 100;
    p.radio = 60;
    p.deathMarks = 1;
    const cast = (k, target = a) => castSkill(r, k, aim(target));
    if (cls === 'summoner') cast('m2', { x: 101, z: 100 });
    if (cls === 'seamwright') cast('r');
    cast('m1');
    run(r, 0.6);
    assert.equal(r.acc.starts?.m1, 1, cls + ' M1');
    if (cls !== 'summoner') cast('m2');
    run(r, 1.5);
    if (cls !== 'seamwright') cast('r');
    run(r, 4.5);
    assert.deepEqual(r.acc.starts, { m1: 1, m2: 1, r: 1 }, cls);
    assert.ok(b.hp < 10000 || a.hp < 10000);
  }
});
test('empty openers, hidden bodies, expired credits and copied original-looking traps do not spend', () => {
  const { r, p, dummy } = room('blade');
  castSkill(r, 'r', aim(p));
  dummy();
  run(r, 1.5);
  assert.equal(r.acc.starts, undefined);
  const s = room('summoner'),
    e = s.dummy();
  castSkill(s.r, 'm1', aim(e));
  castSkill(s.r, 'm2', aim(s.p));
  run(s.r, 0.7);
  assert.deepEqual(s.r.acc.starts, { m1: 1 });
  run(s.r, 5);
  castSkill(s.r, 'm1', aim(e));
  run(s.r, 0.7);
  assert.deepEqual(s.r.acc.starts, { m1: 2 });
  const t = room('seamwright'),
    hidden = t.dummy();
  hidden.state = 'flee';
  t.r.copying = true;
  castSkill(t.r, 'm2', aim(hidden));
  t.r.copying = false;
  hidden.state = 'hunt';
  run(t.r, 2);
  assert.equal(t.r.acc.starts, undefined);
  castSkill(t.r, 'm2', aim(hidden));
  castSkill(t.r, 'r', aim(hidden));
  run(t.r, 2);
  assert.deepEqual(t.r.acc.starts, { m2: 1 });
  hidden.state = 'disguised';
  castSkill(t.r, 'm1', aim(hidden));
  assert.deepEqual(t.r.acc.starts, { m2: 1 });
});
test('Cold Bus keeps two clocks and falls back to self after sight is lost', () => {
  const { r, dummy } = room();
  pair(r, 'cold_bus');
  const e = dummy(112),
    nearby = dummy(101);
  land(r, 'm1', e);
  r.time = 2.8;
  updateAccessories(r, 2.8);
  assert.equal(e.hp, 9972);
  assert.equal(nearby.hp, 10000);
  assert.equal(e.st.slowT, 0);
  land(r, 'm1', e);
  r.time = 4.5;
  updateAccessories(r, 1.7);
  assert.equal(e.st.slowT, 1.2);
  e.state = 'flee';
  r.time = 5.61;
  updateAccessories(r, 1.11);
  assert.equal(nearby.hp, 9972);
});
test('Shatter Veil stores one real Hardlight break. Shield breaks, blasts and lethal hits grant nothing', () => {
  const { r, p, dummy } = room();
  pair(r, 'shatter_veil');
  const e = dummy(),
    neighbor = dummy(105.4),
    hidden = dummy(105);
  hidden.state = 'flee';
  p.barrier = 5;
  p.shield = 10;
  direct(r, e, 10);
  assert.equal(r.acc.charges.shatter_veil, undefined);
  assert.equal(p.barrier, 5);
  r.enemyBlast(p.x, p.z, 3, 0, 10, undefined, { src: e }).end();
  assert.equal(r.acc.charges.shatter_veil, undefined);
  p.barrier = 5;
  direct(r, e, 6);
  assert.equal(r.acc.charges.shatter_veil, true);
  assert.equal(neighbor.hp, 10000);
  land(r, 'm2', e);
  assert.equal(neighbor.hp, 9956);
  assert.equal(hidden.hp, 10000);
  assert.ok(!r.acc.charges.shatter_veil);
  r.time += 2;
  land(r, 'm2', e);
  assert.equal(neighbor.hp, 9956);
  give(r, 'second_skin');
  direct(r, e, 10000);
  assert.equal(p.shield, 0);
});
test('Open Interval trades its immediate damage for one relocated pulse; tethered bodies receive no impulse', () => {
  const { r, p, dummy } = room();
  pair(r, 'open_interval');
  const e = dummy(),
    remote = dummy(111);
  e.readerTether = {};
  cleanDodge(r);
  assert.equal(e.hp, 10000);
  assert.equal(e.kx || 0, 0);
  e.x = 111;
  land(r, 'm1', e);
  assert.equal(remote.hp, 9962);
  assert.equal(e.hp, 9962);
  assert.equal(e.kx || 0, 0);
  assert.ok(!r.acc.charges.open_interval);
  assert.ok(!e.scoreUntil);
  r.time += 2;
  e.x = 102;
  cleanDodge(r);
  r.removeItem('scoring_bit');
  assert.ok(!r.acc.charges.open_interval);
  assert.equal(p.items.echo_step, 4);
});
test('Second Cycle activates ordinary Ward on successful M2 only; conditional DR shares the 75% cap', () => {
  for (const cls of ['blade', 'toxic']) {
    const { r, p, dummy } = room(cls);
    pair(r, 'second_cycle');
    give(r, 'ablative_film');
    give(r, 'stride_capacitor');
    const e = dummy();
    r.time = 1;
    cleanDodge(r);
    assert.ok(!r.acc.ward);
    if (cls === 'blade') {
      assert.equal(castSkill(r, 'm2', aim(e)), false);
      assert.ok(r.acc.charges.second_cycle);
      p.momentum = 40;
    }
    castSkill(r, 'm2', aim(e));
    assert.equal(r.acc.ward, 3);
    assert.equal(r.acc.charges.second_cycle, undefined);
    assert.equal(e.st.venom, 0);
    if (cls === 'blade') assert.equal(p.momentum, 40);
    p.dr = 0.4;
    r.acc.charges.stride_capacitor = true;
    const hp = p.hp;
    direct(r, e, 40);
    near(hp - p.hp, 10);
    assert.ok(!r.acc.charges.stride_capacitor);
  }
});
test('Clear Band retains only completed results, once, at the saved position for either identity', () => {
  const { r, p, dummy } = room();
  pair(r, 'clear_band');
  const e = dummy(102),
    a = dummy(104),
    b = dummy(104);
  a.isMimic = false;
  b.isMimic = true;
  a.state = 'civ';
  b.state = 'disguised';
  land(r, 'r', e);
  assert.equal(r.acc.scans.size, 0);
  a.traceT = 1;
  b.traceT = 1;
  land(r, 'm2', e);
  assert.equal(r.acc.scans.size, 0);
  for (const body of [a, b]) {
    r.scanMark(body, false);
    body.x += 22;
  }
  const snapshot = () => [a, b].map((o) => [o.traceT, o.linkT, o.aware, o.reactAt, o.cover, o.scanned]);
  const before = snapshot();
  land(r, 'm2', e);
  for (const q of r.acc.scans.values()) {
    assert.equal(q.x, 104);
    assert.equal(q.extended, true);
  }
  assert.deepEqual(snapshot(), before);
  r.removeItem('ghost_veil');
  assert.ok([...r.acc.scans.values()].every((q) => !q.extended));
});
test('single burn stream, one aftershock per recipient, no implicit ticket or prime from ticks', () => {
  const { r, p, dummy } = room();
  give(r, 'thermite_thread');
  pair(r, 'residual_grid');
  const e = dummy(),
    b = dummy(102.1);
  land(r, 'm1', e);
  r.time = 1.6;
  land(r, 'm1', e);
  updateAccessories(r, 0.25);
  assert.equal(e.hp, 9997);
  land(r, 'r', e);
  const t = r.timers.find((o) => Math.abs(o.t - 0.6) < 1e-6);
  t.fn();
  assert.equal(e.hp, 9947);
  assert.equal(b.hp, 9947);
  assert.equal(r.acc.fields.length, 2);
  assert.deepEqual(r.acc.starts, { m1: 2, r: 1 });
  r.removeItem('rime_plate');
  assert.equal(r.acc.fields.length, 0);
  const prime = r.acc.prime;
  r.time += 5;
  updateAccessories(r, 1);
  assert.equal(r.acc.prime, prime);
});
test('compactor Fuse atomically excludes the other Rime recipe and cancel spends nothing', () => {
  const { r, p } = room();
  give(r, 'rime_plate', 7);
  give(r, 'meridian_pulse');
  give(r, 'aftershock_lattice');
  const e = { kind: 'compactor', state: 'known', uses: 0 };
  station(r, e);
  pick(r, 'cold_bus');
  pick(r, 'keep');
  assert.equal(e.uses, 0);
  station(r, e);
  pick(r, 'residual_grid');
  pick(r, 'confirm');
  assert.equal(e.uses, 1);
  assert.equal(p.itemCount, 3);
  assert.equal(ready(p, 'cold_bus'), false);
});

test('Cage Current redirects at most three secondaries, never bounces back to solo or hidden bodies', () => {
  const { r, p, dummy } = room();
  pair(r, 'cage_current');
  const anchor = dummy(114),
    others = [1, 2, 3, 4].map((i) => dummy(100 + i));
  const hidden = dummy(102);
  hidden.state = 'flee';
  p.shield = 100;
  direct(r, anchor, 10);
  const before = others.map((b) => b.hp);
  land(r, 'm1', anchor);
  assert.deepEqual(
    others.map((b, i) => before[i] - b.hp),
    [20, 20, 20, 0],
  );
  assert.equal(anchor.hp, 10000);
  assert.equal(hidden.hp, 10000);
});
test('Banked Pulse releases only overflow on surviving direct damage, never from a cost', () => {
  const { r, p, dummy } = room();
  pair(r, 'banked_pulse');
  const b = dummy();
  p.hp = p.maxHp - 1;
  land(r, 'm1', b);
  near(r.acc.charges.banked_pulse, p.maxHp * 0.01 - 1);
  r.time = 2.1;
  land(r, 'm1', b);
  const bank = r.acc.charges.banked_pulse;
  p.hp = 30;
  r.damagePlayer(1, b.x, b.z, { area: true, src: b });
  near(r.acc.charges.banked_pulse, bank);
  direct(r, b, 1);
  near(p.hp, 28 + bank);
  assert.equal(r.acc.charges.banked_pulse, undefined);
});
test('Kiln Shell widens coverage and reduces only a burning hostile hit while standing inside', () => {
  const { r, p, dummy } = room();
  pair(r, 'kiln_shell');
  const b = dummy(101),
    edge = dummy(103.6),
    far = dummy(110);
  land(r, 'm1', b);
  updateAccessories(r, 0.25);
  assert.equal(edge.hp, 9997);
  let hp = p.hp;
  direct(r, edge, 20);
  near(hp - p.hp, 20 * (1 - 0.07 - 0.1));
  hp = p.hp;
  direct(r, far, 20);
  near(hp - p.hp, 20 * (1 - 0.07));
  p.x = 106;
  hp = p.hp;
  direct(r, b, 20);
  near(hp - p.hp, 20 * (1 - 0.07));
});
test('Tow Line spends stored protection on actual dodge travel and excludes tethered bodies', () => {
  const { r, p, dummy } = room();
  pair(r, 'tow_line');
  const b = r.spawnEnemy('walker', 102, 101, { state: 'static' }),
    tether = r.spawnEnemy('walker', 102, 99, { state: 'static' });
  tether.readerTether = {};
  run(r, 4, aim(b, { mx: 1 }));
  assert.ok(r.acc.charges.stride_capacitor);
  p.x = 100;
  p.z = 100;
  run(r, 0.4, aim(b, { mx: 1, dodge: true }));
  assert.equal(r.acc.charges.tow_line, undefined);
  assert.ok(!r.acc.charges.stride_capacitor);
  assert.ok(b.x > 102);
  assert.deepEqual([tether.x, tether.z, tether.kx || 0], [102, 99, 0]);
});
test('Second Skin pays the printed shield across the seventh-rank boundary', () => {
  for (const maxHp of [100, 137]) for (const [rank, printed] of [[6, 9.58], [7, 10], [8, 10.32], [9, 10.58]]) {
    const { r, p, dummy } = room();
    give(r, 'second_skin', rank - 1);
    // Pick an owned armor piece at Standard grade through the real offer.
    r.rLoot.chance = () => true;
    r.rLoot.weighted = () => 0;
    r.draft('Supply Cache', 2);
    assert.equal(r.choice.cards.second_skin.amount.values.n, printed);
    pick(r, 'second_skin');
    assert.equal(p.items.second_skin, rank);
    p.hp = p.maxHp = maxHp;
    const b = dummy();
    direct(r, b, 1);
    assert.equal(Number((p.shield * 100 / maxHp).toFixed(2)), printed, `shield paid at rank ${rank}`);
    assert.equal(p.shieldT, 4);
    const grant = p.shield, hp = p.hp, followUp = maxHp * 0.102;
    direct(r, b, followUp);
    near(hp - p.hp, Math.max(0, followUp - grant));
    near(p.shield, Math.max(0, grant - followUp));
    p.shield = 0;
    r.time += 7.999;
    direct(r, b, 1);
    assert.equal(p.shield, 0);
    r.time += 0.001;
    direct(r, b, 1);
    near(p.shield, grant);
  }
});
test('a large granted shield keeps its remaining time; lethal hits, HP costs and blasts never pay reactive armor', () => {
  const { r, p, dummy } = room();
  give(r, 'second_skin');
  give(r, 'thorn_mesh');
  const b = dummy();
  p.shield = 40;
  p.shieldT = 0.4;
  direct(r, b, 1);
  assert.equal(p.shield, 39);
  near(p.shieldT, 0.4);
  assert.equal(b.hp, 9968);
  p.shield = 0;
  r.time += 10;
  r.damagePlayer(1, p.x, p.z, { area: true, src: b });
  assert.equal(p.shield, 0);
  direct(r, b, 1);
  near(p.shield, p.maxHp * 0.08);
  p.shield = 0;
  r.time += 10;
  p.hp = 1;
  direct(r, b, 4);
  assert.equal(p.shield, 0);
  assert.equal(b.hp, 9936);
});
test('Stall Pin charges only in live combat, holds one, and never shortens existing control', () => {
  const { r, dummy } = room();
  give(r, 'stall_pin');
  const b = dummy();
  for (let t = 1; t <= 12; t++) {
    r.time = t;
    updateAccessories(r, 1);
  }
  assert.ok(!r.acc.charges.stall_pin);
  land(r, 'm1', b);
  for (const t of [13, 14, 15, 16]) {
    r.time = t;
    updateAccessories(r, 1);
  }
  near(r.acc.clock.stall_pin, 3);
  land(r, 'm1', b);
  r.time = 18;
  updateAccessories(r, 2);
  assert.ok(r.acc.charges.stall_pin);
  b.stunT = 3;
  land(r, 'm1', b);
  assert.equal(b.stunT, 3);
  assert.ok(!r.acc.charges.stall_pin);
});
test('Quiet Suture respects absorbed hostile contact, time out of danger and its 70% threshold', () => {
  const { r, p, dummy } = room();
  give(r, 'quiet_suture');
  const b = dummy();
  p.hp = 50;
  p.shield = 20;
  r.time = 9;
  direct(r, b, 5);
  r.time = 18;
  updateAccessories(r, 1);
  assert.equal(p.hp, 50);
  r.time = 19;
  updateAccessories(r, 1);
  near(p.hp, 50 + p.maxHp * 0.01);
  p.hp = p.maxHp * 0.9;
  r.time = 20;
  updateAccessories(r, 1);
  near(p.hp, p.maxHp * 0.9);
});
test('reach geometry uses post-tree dimensions once and leaves automatic and first-target ranges alone', () => {
  const keys = {
    rifleman: ['burstRadius', 'halfArc'],
    blade: ['range', 'radius'],
    summoner: ['range', 'openingRadius'],
    toxic: ['radius', 'hopRange'],
    seamwright: ['radius', null],
    surveyor: ['radius', 'pulseRadius'],
  };
  for (const [cls, dims] of Object.entries(keys)) {
    const { r } = room(cls),
      base = r.skillBuild.slots;
    give(r, 'reach_collar');
    for (const [i, s] of ['m2', 'r'].entries()) {
      const a = base[s].params,
        b = r.skillBuild.slots[s].params;
      for (const k of Object.keys(a)) if (typeof a[k] === 'number') near(b[k], k === dims[i] ? 1.15 * a[k] : a[k]);
    }
  }
  const { r, dummy } = room('surveyor');
  give(r, 'reach_collar');
  const dead = dummy();
  dead.st.offsetMark = true;
  r.killEnemy(dead);
  assert.equal(r.areas.find((a) => a.kind === 'readerFuse').r, 5);
  const e = dummy();
  r.player.readerMarks = [e];
  e.st.offsetMark = true;
  castSkill(r, 'm2', aim(e));
  near(r.areas.at(-1).r, 5.75);
});
test('first eligible snapshot is stable across ordering, cover, floors, deaths, and a missed burst round', () => {
  const { r, p, dummy } = room(),
    a = dummy(103, 99),
    b = dummy(103, 101),
    closer = dummy(102),
    up = dummy(102.5),
    hidden = dummy(101);
  hidden.state = 'patient';
  up.fy = 12;
  r.world.hasHeight = true;
  r.world.hasLos = (x, z, ex) => ex !== 102;
  const take = contact(r, beginCast(r, 'r'), p, [hidden, closer, up, b, a]);
  a.dead = true;
  take();
  assert.equal(r.acc.last, a);
  r.world.hasLos = () => true;
  const t = beginCast(r, 'm1');
  assert.equal(contact(r, t, p, []), undefined);
  contact(r, t, p, [b])();
  assert.equal(contact(r, t, p, [closer]), undefined);
  for (const state of ['disguised', 'suspicious', 'patient', 'civ', 'flee']) {
    hidden.state = state;
    assert.equal(contact(r, beginCast(r, 'm2'), p, [hidden]), undefined);
  }
});
test('original post and Double credits replace, expire on driving, and cannot attach to an older cast', () => {
  const { r, p, dummy } = room('summoner');
  const b = dummy();
  castSkill(r, 'm1', aim(b));
  castSkill(r, 'm2', aim(p));
  castSkill(r, 'm2', aim(p));
  run(r, 0.7);
  assert.deepEqual(r.acc.starts, { m1: 1 });
  castSkill(r, 'm1', aim(b));
  run(r, 0.7);
  assert.deepEqual(r.acc.starts, { m1: 2, m2: 1 });
  p.reserve = 80;
  castSkill(r, 'm2', aim(p));
  const old = beginCast(r, 'm1');
  leaveFootCombat(r);
  assert.equal(contact(r, old, p, [b]), undefined);
  castSkill(r, 'm1', aim(b));
  run(r, 0.7);
  assert.deepEqual(r.acc.starts, { m1: 3, m2: 1 });
});

test('Split Filament continues its alternating target count; Cage Current keeps the three-secondary contract', () => {
  const { r, p, dummy } = room();
  give(r, 'split_filament', 9);
  const targets = Array.from({ length: 7 }, (_, i) => dummy(101 + i, 100));
  land(r, 'm1', targets[0]);
  assert.equal(targets.filter((b) => b.hp < 10000).length, 5);
  give(r, 'thorn_mesh');
  assert.ok(fuse(r, 'cage_current'));
  r.time = 2;
  for (const b of targets) b.hp = 10000;
  land(r, 'm1', targets[0]);
  assert.equal(targets.filter((b) => b.hp < 10000).length, 3);
});
test('repeated Plate refits preserve a wound and cannot refill Hardlight', () => {
  const { r, p } = room();
  give(r, 'plate_reserve', 20);
  give(r, 'hardlight_weave');
  p.hp = p.maxHp - 3;
  p.barrier = 1;
  const hp = p.hp;
  for (let i = 0; i < 5; i++) {
    r.removeItem('plate_reserve');
    give(r, 'plate_reserve', 20);
  }
  assert.equal(p.hp, hp);
  assert.equal(p.barrier, 1);
});

test('published recipes have their approved halves and the first four levels keep the published values',()=>{
  assert.deepEqual(Object.entries(UNIONS).map(([k,u])=>[k,u.weapon,u.armor].join(':')), [
    'cage_current:split_filament:thorn_mesh','cold_bus:meridian_pulse:rime_plate','shatter_veil:follow_charge:hardlight_weave',
    'tow_line:drag_hook:stride_capacitor','residual_grid:aftershock_lattice:rime_plate','banked_pulse:return_draw:plate_reserve',
    'open_interval:scoring_bit:echo_step','second_cycle:coolant_spine:slip_ward','kiln_shell:thermite_thread:ablative_film','clear_band:reach_collar:ghost_veil']);
  assert.equal(ITEM_IDS.map(id=>[ITEMS[id].curve,ITEMS[id].extra].filter(Boolean).map(c=>c.join('/')).join('+')).join(';'),
    '12/16/16/20;24/30/36/44;30/36/42/50+2/3/4/5;0.4/0.6/0.8/1;4/6/8/10;8/7/6/5+0.5/0.6/0.7/0.8;2/3/4/5;16/20/24/28+4/3.6/3.2/2.8;2.5/3/3.5/4;5/8/12/15;4/7/10/12;5/8/12/15;2/4/5/7;3/5/8/10;5/8/10/12;16/20/26/32;12/16/20/25;24/21/18/15+20/25/30/35;5/8/11/14;2/4/5/7;2/4/5/7;6/5.5/5/4.5;4/5/7/8;0.4/0.6/0.8/1;18/24/30/38;25/40/55/70+2/4/6/8;8/14/20/25');
});

test('Drag Hook pulls along the contact line from rest, caps at its anchor, and cancels on transfer to a tether', () => {
  for (const slices of [[0.06, 0.18], [0.06, 0.04, 0.08, 0.06]]) {
    const { r, dummy } = room();
    give(r, 'drag_hook');
    const anchor = dummy(101), body = r.spawnEnemy('walker', 105, 100, { state: 'static' });
    const nearBody = r.spawnEnemy('walker', 101, 100.5, { state: 'static' });
    const caught = r.spawnEnemy('walker', 101, 103, { state: 'static' });
    land(r, 'm2', anchor);
    near(body.x, 105); near(nearBody.z, 100.5);
    caught.readerTether = {};
    r.updateEnemies(slices[0]);
    near(body.x, 104.75); near(body.z, 100); near(nearBody.z, 100.4375);
    for (const dt of slices.slice(1)) r.updateEnemies(dt);
    near(body.x, 103); near(nearBody.z, 100); near(caught.z, 103);
    r.updateEnemies(0.4);
    near(body.x, 103); near(nearBody.z, 100); near(caught.z, 103);
  }
});

test('Echo Step and Shatter Veil inject outward impulses with their printed travel and zero late motion', () => {
  for (const [id, length] of [['echo_step', 1.5], ['shatter_veil', 2]]) {
    const { r, p, dummy } = room(), anchor = dummy(101);
    const body = r.spawnEnemy('walker', 102, 100, { state: 'static' });
    body.hp = body.maxHp = 10000;
    if (id === 'echo_step') { give(r, id); cleanDodge(r); }
    else { pair(r, id); p.barrier = 5; direct(r, anchor, 6); land(r, 'm2', anchor); }
    near(body.x, 102);
    r.updateEnemies(0.12); near(body.x, 102 + length * 0.75);
    r.updateEnemies(0.12); near(body.x, 102 + length);
    r.updateEnemies(0.5); near(body.x, 102 + length);
  }
});

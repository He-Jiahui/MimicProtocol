import {flushAccessories,updateAccessories} from '../src/sim/accessory-combat.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateAnnex } from '../src/sim/world.js';
import { PracticeSession } from '../src/sim/practice.js';
import { castSkill } from '../src/sim/skills.js';
import { enableCombatMeter } from '../src/sim/combat-meter.js';
import { artCell, icon } from '../src/ui/icons.js';
import { meterArt } from '../src/ui/meter-art.js';
import { setLanguage, t } from '../src/i18n/index.js';
import { MeterView } from '../src/ui/combat-meter.js';

const annex = generateAnnex(19);
const make = () => new PracticeSession().build(annex, { classId: 'blade', count: 1, mortal: false });
const idle = { mx: 0, mz: 0, aimX: 0, aimZ: 0 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} ≠ ${b}`);

test('operator meter: direct skill, bleed, shielded enemy slash and medkit reconcile with actual HP', () => {
  const r = make(), p = r.player, e = r.practice.targets[0];
  enableCombatMeter(r, true);
  r.giveItem('bore_tap',true); r.giveItem('burn_thread',true);
  Object.assign(p.pairs[0], {meter:35,tokens:60});
  Object.assign(p, { x: e.x - 1, z: e.z, face: 0, crit: 0 });
  const before = e.hp;
  castSkill(r, 'm1', idle);
  const cut = before - e.hp;
  assert.ok(cut > 0); flushAccessories(r);
  r.time += 2; updateAccessories(r,0.25);
  const bleed = before - cut - e.hp;
  assert.ok(bleed > 0);
  const outgoing = r.meter.read(r.time, 'dealt');
  assert.deepEqual(outgoing.rows.map(([name])=>name),['Burn Thread','Three-Strike Combo']);
  near(outgoing.rows[0][1],bleed); near(outgoing.rows[1][1],cut);
  near(outgoing.total, before - e.hp); near(outgoing.rate, outgoing.total / 2);

  const husk = r.spawnEnemy('walker', p.x - 1, p.z, { state: 'hunt', flat: true });
  husk.atkAngle = 0; p.shield = 3;
  r.enemyStrike(husk, 1);
  const loss = p.maxHp - p.hp;
  assert.ok(loss > 0 && loss < husk.dmg);
  const incoming = r.meter.read(r.time, 'taken');
  assert.deepEqual(incoming.rows.map(([source]) => source), ['Husk · Slash']);
  near(incoming.rows[0][1], loss); near(incoming.total, loss); near(incoming.rate, loss / 2);
  assert.ok(r.useMedkit());
  r.updatePlayer(0.1, idle); const partial = p.hp - (p.maxHp - loss);
  assert.ok(partial > 0 && partial < loss);
  near(r.meter.read(r.time, 'healing').total, partial);
  r.updatePlayer(1.9, idle);
  assert.deepEqual(r.meter.read(r.time, 'healing').rows, [['Standard Medkit', loss]]);
  near(r.meter.read(r.time, 'healing').rate, loss / 2);
});

test('zero changes and allied hits do not refresh a segment; overkill cannot count a dummy refill', () => {
  const r = make(), e = r.practice.targets[0]; enableCombatMeter(r, true);
  e.hp = 3; r.playerHit(e, 100, 'skill', { source: 'Test impact' });
  assert.equal(e.hp, e.maxHp);
  r.time = 7; r.heal(30); r.player.invuln = true; r.damagePlayer(90, 0, 0);
  r.damageEnemy(e, 10, { ally: true });
  r.time = 60;
  const old = r.meter.read(r.time, 'dealt');
  assert.equal(old.ended, true); assert.equal(old.total, 3); near(old.rate, 3 / 8);
  r.player.invuln = false; r.fall(3);
  assert.equal(r.meter.read(r.time, 'dealt').total, 0);
  assert.deepEqual(r.meter.read(r.time, 'taken').rows, [['Fall', r.player.maxHp - r.player.hp]]);
});

function meterHUD() {
  const nodes = new Map();
  const node = () => ({
    children: [], style: {}, attributes: {},
    setAttribute(key, value) { this.attributes[key] = value; },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
  });
  const doc = { createElement: node, getElementById(id) { if (!nodes.has(id)) nodes.set(id, node()); return nodes.get(id); } };
  return { view: new MeterView(doc), nodes, raid: { mode: 'range', time: 0 } };
}

test('meter HUD and settings ledger are opt-in and clear on disable, hub and title transitions', () => {
  const { view, nodes, raid } = meterHUD();
  for (const mode of ['raid', 'range', 'tutorial', 'hub']) {
    view.bind({ mode }); assert.ok(view.live.hidden && view.sheet.hidden);
  }
  view.bind(raid, true); assert.equal(view.live.hidden, false); assert.equal(view.sheet.hidden, false);
  view.choose('healing'); assert.equal(nodes.get('meterRate').textContent, '0 HPS');
  raid.meter.record(0, 'dealt', 'Test shot', 11); view.bind(raid, false);
  assert.ok(view.live.hidden && view.sheet.hidden); view.bind(raid, true);
  assert.equal(raid.meter.read(0, 'dealt').total, 0);
  view.bind({ mode: 'hub' }, true); assert.ok(view.live.hidden && view.sheet.hidden);
  view.bind(null, true); assert.ok(view.live.hidden && view.sheet.hidden);
});

test('live and full charts rank sources against the entire selected category', () => {
  const { view, nodes, raid } = meterHUD();
  view.bind(raid, true);
  const chart = id => nodes.get(id).children.map(({ children: [track, name, share, amount] }) =>
    [name.children[1].textContent, amount.textContent, track.children[0].style.width, share.textContent]);
  for (const [category, unit, multiplier] of [['dealt', 'DPS', 1], ['healing', 'HPS', 2], ['taken', 'DTPS', 3]]) {
    for (const [name, n] of [['C', 2], ['D', 1], ['A', 9], ['B', 4]]) raid.meter.record(0, category, name, n * multiplier);
    raid.time = 2;
    view.choose(category);
    const expected = [['A', 9, 56.25, '56.3%'], ['B', 4, 25, '25%'], ['C', 2, 12.5, '12.5%'], ['D', 1, 6.25, '6.3%']]
      .map(([name, n, width, share]) => [name, String(n * multiplier), `${width}%`, share]);
    assert.deepEqual(chart('meterRows'), expected);
    assert.deepEqual(chart('meterTop'), expected.slice(0, 3));
    assert.equal(nodes.get('meterColumns').hidden, false);
    assert.equal(nodes.get('meterRateUnit').textContent, unit);
    assert.deepEqual(nodes.get('meterRows').children.map(row => row.children[4].textContent),
      [4.5, 2, 1, 0.5].map(rate => String(rate * multiplier)));
    assert.ok(nodes.get('meterTop').children.every(row => row.children.length === 4));
    assert.equal(nodes.get('meterSummary').textContent, `${16 * multiplier} total · ${8 * multiplier} ${unit}`);
  }
});

test('breakdown source rates use the segment clock, including its floor and frozen quiet tail', () => {
  const { view, nodes, raid } = meterHUD();
  view.bind(raid, true);
  raid.meter.record(3, 'dealt', 'First', 18);
  const ratesAt = time => {
    raid.time = time; view.draw(true);
    return nodes.get('meterRows').children.map(row => row.children[4].textContent);
  };
  assert.deepEqual(ratesAt(3), ['18']);
  raid.meter.record(5, 'dealt', 'Second', 12);
  assert.deepEqual(ratesAt(5), ['9', '6']);
  assert.deepEqual(ratesAt(60), ['1.8', '1.2']);
});

test('empty and zero-only categories clear old chart bars in both views', () => {
  const { view, nodes, raid } = meterHUD();
  view.bind(raid, true);
  raid.meter.record(0, 'dealt', 'Hit', 1); view.choose('dealt');
  assert.equal(nodes.get('meterTop').children.length, 1);
  raid.meter.record(0, 'healing', 'Overheal', 0); view.choose('healing');
  assert.equal(nodes.get('meterTotal').textContent, '0 total');
  assert.equal(nodes.get('meterRate').textContent, '0 HPS');
  assert.equal(nodes.get('meterColumns').hidden, true);
  for (const id of ['meterRows', 'meterTop']) assert.deepEqual(nodes.get(id).children, []);
});

test('a sac burst, its lingering pool and its venom drain retain their origin after the sac dies', async () => {
  const { sacBurst } = await import('../src/sim/boss.js');
  const r = make(), p = r.player; enableCombatMeter(r, true);
  const sac = r.spawnEnemy('sac', p.x, p.z, { state: 'static' });
  r.boss = { e: { kind: 'matron' }, active: true };
  sac.dead = true; sacBurst(r, sac);
  r.updateAreas(1); const hit = p.maxHp - p.hp;
  r.updateAreas(0.25); const pool = p.maxHp - p.hp - hit;
  r.updatePlayer(0.1, idle); const drain = p.maxHp - p.hp - hit - pool;
  const taken = r.meter.read(r.time, 'taken'), sources = Object.fromEntries(taken.rows);
  assert.ok(hit > 0 && pool > 0 && drain > 0);
  near(sources['Brood Sac · Sac burst'], hit);
  near(sources['Brood Sac · Sac burst pool'], pool);
  near(sources['Brood Sac · Sac burst pool · Venom drain'], drain);
  near(taken.total, p.maxHp - p.hp);
});

test('only operator-triggered vehicle chains contribute outgoing damage; enemy-triggered blasts name the origin', async () => {
  const { damageCar } = await import('../src/sim/cars.js');
  for (const mine of [true, false]) {
    const r = make(), e = r.practice.targets[0], p = r.player;
    enableCombatMeter(r, true); Object.assign(p, { x: e.x, z: e.z });
    // Two hulls and an immortal target: the dummy refills after each lethal blast.
    const a = { x: e.x, z: e.z, hp: 4, cells: [] }, b = { ...a, hp: 7 };
    r.cars = [a, b];
    damageCar(r, a, 8, mine ? { playerSource: 'Burst Rifle' } : { trigger: 'Bloat · Spit' });
    assert.equal(b.hp, 0);
    const out = r.meter.read(r.time, 'dealt');
    if (mine) assert.deepEqual(out.rows, [['Vehicle explosion', e.maxHp * 2 + 7], ['Burst Rifle', 4]]);
    else assert.equal(out.total, 0);
    const taken = r.meter.read(r.time, 'taken');
    assert.deepEqual(taken.rows.map(([s]) => s), [mine ? 'Vehicle explosion' : 'Vehicle explosion (Bloat · Spit)']);
    near(taken.total, p.maxHp - p.hp);
  }
});

test('both views paint project art beside localized skill, bleed, healing, hazard and unknown sources', ctx => {
  setLanguage('zh-CN');
  ctx.after(() => setLanguage('en'));
  const { view, nodes, raid } = meterHUD();
  view.bind(raid, true);
  for (const [category, examples] of Object.entries({
    dealt: [['Shearwake', 'shearwake'], ['Burn Thread', 'burn_thread'], ['Red Fray', 'fray'], ['Three-Strike Combo', 'threeStrike']],
    healing: [['Standard Medkit', 'med_standard'], ['Healing drone', 'medicalDrone'], ['Second Wind', 'secondWind']],
    taken: [['Target Dummy · Counterfire', 'returnFire', '训练靶 · 反击射击'], ['Husk · Slash', 'clawCut', '躯壳 · 挥砍'], ['Unclassified hazard', 'unknown']],
  })) {
    examples.forEach(([source], i) => raid.meter.record(0, category, source, 10 - i));
    view.choose(category);
    for (const id of ['meterRows', 'meterTop']) {
      const visible = id === 'meterTop' ? examples.slice(0, 3) : examples;
      const labels = nodes.get(id).children.map(row => row.children[1].children);
      assert.equal(labels.length, visible.length);
      visible.forEach(([source, key, label], i) => {
        const [badge, name] = labels[i];
        assert.equal(name.textContent, label ?? t(source));
        assert.ok(artCell(key));
        assert.equal(badge.innerHTML, icon(key, key === 'fray' ? '#ff859b' : ''));
      });
    }
  }
});

test('derived and composed labels keep their parent or effect picture without changing attribution', () => {
  for (const [category, source, key] of [
    ['dealt', 'Line Discharge', 'piercingLine'], ['dealt', 'Fuse Tack link', 'fuseTack'],
    ['dealt', 'Pattern Double trap', 'patternDouble'], ['dealt', 'Datum Stake burn', 'datumStake'],
    ['taken', 'Brood Sac · Sac burst pool', 'sporePod'], ['taken', 'Brood Sac · Sac burst pool + Bloat · Spit · Venom drain', 'venom_drain'],
    ['taken', 'Vehicle explosion (Bloat · Spit)', 'blastFragments'], ['healing', 'Unknown', 'unknown'],
  ]) {
    assert.equal(meterArt(source, category), key); assert.ok(artCell(key));
  }
});

test('switching languages repaints the same meter segment, including compound sources and accessible totals', ctx => {
  const { view, nodes, raid } = meterHUD();
  ctx.after(() => setLanguage('en'));
  setLanguage('zh-CN');
  view.bind(raid, true);
  const text = id => nodes.get(id).textContent;
  assert.equal(text('meterHint'), '等待战斗数据');
  const drain = 'Brood Sac · Sac burst pool + Bloat · Spit · Venom drain';
  const blast = 'Vehicle explosion (Bloat · Spit)';
  for (const [source, amount] of [[drain, 20], [blast, 10], [null, 6], ['Fall', 4]]) {
    raid.meter.record(0, 'taken', source, amount);
  }
  raid.time = 2;
  view.choose('taken');
  const names = id => nodes.get(id).children.map(row => row.children[1].children[1].textContent);
  const top = ['育巢毒囊 · 毒囊爆裂留下的酸液池、膨胀体 · 喷吐 · 毒素流失', '车辆爆炸（膨胀体 · 喷吐）', '未知'];
  assert.deepEqual(names('meterTop'), top);
  assert.deepEqual(names('meterRows'), [...top, t('Fall')]);
  assert.equal(text('meterLabel'), '承受的伤害');
  assert.equal(nodes.get('meterCycle').attributes['aria-label'], '承受的伤害。切换统计类别');
  assert.equal(text('meterHint'), '暂停界面还有 1 项');
  assert.equal(text('meterPeriod'), '当前段 · 2 秒');
  assert.equal(text('meterTotal'), '总计 40');
  assert.equal(text('meterRate'), '20 DTPS');
  assert.equal(text('meterRateUnit'), 'DTPS');
  assert.equal(text('meterSummary'), '总计 40 · 20 DTPS');
  assert.equal(nodes.get('meterRows').children[0].attributes['aria-label'], `${top[0]}：总计 20，占比 50%，10 DTPS`);
  raid.time = 30; view.draw(true);
  assert.equal(text('meterPeriod'), '上一段 · 8 秒');
  setLanguage('en'); view.draw(true);
  assert.equal(text('meterPeriod'), 'Last segment · 8 s');
  assert.equal(text('meterSummary'), '40 total · 5 DTPS');
  assert.deepEqual(names('meterRows'), [drain, blast, 'Unknown', 'Fall']);
});

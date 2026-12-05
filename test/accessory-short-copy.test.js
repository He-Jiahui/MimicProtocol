import test from 'node:test';
import assert from 'node:assert/strict';
import { ADVANCED, EFFECTORS, SENSORS, STOCK, WEIGHTS, emptyPair } from '../src/sim/accessory-data.js';
import { CLASSES } from '../src/sim/data.js';
import { Hud } from '../src/ui/hud.js';
import { rigStatus } from '../src/ui/accessories.js';

// Exercise the markup that openChoice puts on the card; tags and landing text are siblings of the copy.
function withCard(render) {
  const prior = globalThis.document, els = {};
  globalThis.document = { getElementById: id => els[id] ??= {
    classList: { contains: () => false, remove() {}, add() {} }, querySelectorAll: () => [],
  } };
  try {
    render((player, id, def, draft = { discarded: true }) => {
      const choice = { ids: [id], cards: { [id]: { ...def, tag: 'Quality tag' } }, draft };
      Hud.prototype.openChoice.call({ raid: { player, choice }, focusChoice() {} });
      return els.choiceCards.innerHTML.match(/<span class="d">(.*?)<\/span>/)[1].split('<br>');
    });
  } finally { if (prior === undefined) delete globalThis.document; else globalThis.document = prior; }
}

const sources = {
  rifleman: ['Burst Rifle', 'Piercing Line', 'Suppressive Barrage'],
  blade: ['Three-Strike Combo', 'Latchcut', 'Shearwake', 'Lunge Dash'],
  summoner: ['Marker Grenade', 'Deploy Sentry', 'Switchyard Flight'],
  toxic: ['Toxic Spit', 'Wither Cloud', 'Plague Burst'],
  seamwright: ['Seam Thrust', 'Fuse Tack', 'Pattern Double thrust'],
  surveyor: ['Tracer Index', 'Offset Break', 'Stake pulse'],
};

test('sensor and effector primary lines state cause/gain and the actual fire cost, including stock sockets', () => {
  for (const s of [...Object.values(SENSORS), STOCK.stock_trickle]) assert.match(s.desc, /^.+ → \+/);
  for (const e of [...Object.values(EFFECTORS), STOCK.stock_needle]) {
    assert.equal(e.desc.match(/^(\d+) points → .+/)?.[1], String(e.cost), e.id);
  }
  assert.deepEqual(Object.values(SENSORS).filter(s => s.also).map(s => s.id).sort(), ['kill_tally', 'scan_comb']);
  assert.match(SENSORS.kill_tally.also, /^Also: .*20%/);
  assert.match(SENSORS.scan_comb.also, /^Also: .*hit/i);
  assert.equal(Object.keys(ADVANCED).length, 12);
  for (const pair of Object.values(ADVANCED)) assert.ok(pair.desc.length <= 59, pair.id);
});

test('first picks quote the ordinary main hit for each class; no direct S hit means cast only', () => withCard(card => {
  assert.deepEqual(Object.keys(sources).sort(), Object.keys(CLASSES).sort());
  for (const [classId, slotSources] of Object.entries(sources)) {
    for (const [i, id] of ['bore_tap', 'charge_tap', 'apex_tap', 'slip_coil'].entries()) {
      const s = SENSORS[id], [primary, landing] = card({classId, pairs:[emptyPair()]}, id, s, {first:true, discarded:true});
      const source = slotSources[i];
      if (source) {
        const n = Number(((s.dmg ?? s.gain) * WEIGHTS[source]).toFixed(2));
        assert.ok(primary.includes(`${s.slot.toUpperCase()} hit → +${n}${i === 3 ? '' : ' points'}`), `${classId}: ${primary}`);
      } else assert.equal(primary, 'S cast → +30 points per second since the last (60–240)');
      assert.match(landing, /random starter effector/);
    }
  }
}));

test('both draft directions and stock partners fit 130 visible characters with class numbers filled', () => withCard(card => {
  for (const classId of Object.keys(CLASSES)) {
    for (const s of [...Object.values(SENSORS), null]) for (const e of [...Object.values(EFFECTORS), null]) {
      for (const offer of [s, e].filter(Boolean)) {
        const row = emptyPair();
        if (s && offer !== s) row.s = {id:s.id, n:1};
        if (e && offer !== e) row.e = {id:e.id, n:1};
        const lines = card({classId, pairs:[row]}, offer.id, offer);
        const [sensor, effector, landing] = lines;
        assert.equal(lines.length, 3);
        assert.match(sensor, /^.+ → \+/);
        assert.equal(effector, (e || STOCK.stock_needle).desc);
        assert.match(landing, /^<b>Lands in Binding/);
        const body = sensor + effector;
        assert.doesNotMatch(body, /[{}<>]|Also:|skill weight/);
        assert.ok([...body].length <= 130, `${classId}: ${body}`);
      }
    }
  }
}));

test('practice choices, rig status and item toast resolve the same hit, including classless fallback', () => withCard(card => {
  const piece = SENSORS.bore_tap;
  for (const [classId, expected] of [['rifleman','M1 hit → +6.3 points'], [undefined,'M1 hit → +18 × skill weight points']]) {
    const player = {classId, pairs:[{...emptyPair(), s:{id:piece.id,n:1}}]};
    assert.deepEqual(card(player, piece.id, piece, null), [expected]);
    assert.ok(rigStatus(player, {row:0,side:'s'}, true).includes(expected));
    let html;
    Hud.prototype.handleEvents.call({raid:{player}, toast(_, draw) {html = draw();}}, [{t:'item', ...piece}]);
    assert.ok(html.includes(`<small>${expected}</small>`));
  }
}));

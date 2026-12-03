// Run with Node from the package checkout. No profile, input action or direct damage injection.
import assert from 'node:assert/strict';
import { t } from '../../../../src/i18n/index.js';
import { counterForCause, monsterKinds } from '../../../../src/sim/bestiary.js';
import { startBoss } from '../../../../src/sim/boss.js';
import { ENEMIES } from '../../../../src/sim/data.js';
import { Raid, stepRaid } from '../../../../src/sim/raid.js';
import { generateWorld } from '../../../../src/sim/world.js';

const yard = generateWorld(7, { annex: true });
yard.fillRect(46, 61, 159, 139, 0);
const encounters = { matron: 'works', regent: 'finial' };
const rows = monsterKinds.map(monster => {
  const r = new Raid({ world: yard, mode: 'sandbox', seed: 92 });
  const boss = ENEMIES[monster].boss;
  Object.assign(r.player, { x: 100, z: boss ? 96 : 100, hp: 1 });
  r.world.place(r.player);
  if (boss) {
    assert.ok(encounters[monster], `Specify a live encounter for ${monster}`);
    startBoss(r, encounters[monster], { x: 100, z: 100, r: 13, hx: 13, hz: 13 });
  } else r.spawnEnemy(monster, 107, 100, { state: 'hunt' });

  const input = { mx: 0, mz: 0, aimX: boss ? 100 : 90, aimZ: boss ? 90 : 100 };
  for (let i = 0; i < 60 * 40 && !r.over; i++) stepRaid(r, 1 / 60, input);
  assert.equal(r.result?.outcome, 'dead', `${monster}: no lethal attack within 40 s`);
  const c = r.result.cause;
  assert.equal(c.monster, monster);
  assert.equal(c.kind, 'hit');
  assert.ok(c.attack?.trim(), `${monster}: missing move`);
  assert.equal(c.source, `${ENEMIES[monster].name} · ${c.attack}`);
  const counter = t(counterForCause(c));
  assert.ok(counter.trim(), `${c.source}: missing counter`);
  // Null means this hit carried no warning evidence. It does not mean no warning occurred.
  return { monster, attack: c.attack, seconds: +c.t.toFixed(3), telegraphed: c.telegraphed, counter };
});
console.log(JSON.stringify(rows, null, 2));

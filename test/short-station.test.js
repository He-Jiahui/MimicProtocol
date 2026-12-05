// The short counter must quote the same sale and contract as the full station. Inspecting
// sequesters the terms from the row and must not change money or contract ownership.
import test from 'node:test';
import assert from 'node:assert/strict';
import { operationsBoard, cell } from '../src/ui/hub.js';
import { newProfile } from '../src/sim/profile.js';
import { sealedBid } from '../src/sim/loot.js';
import { ensureOps } from '../src/sim/contracts.js';

test('a short contract row inspects the full offer before the existing acceptance action', () => {
  const p = newProfile(), ops = ensureOps(p), offer = ops.board[0];
  const before = JSON.stringify(ops);
  const rows = operationsBoard(p, true);
  assert.match(rows, new RegExp(`data-act="contractTerms" data-id="${offer.id}"`));
  assert.doesNotMatch(rows, /Finished contracts pay|data-act="accept"/);
  assert.match(operationsBoard(p), /Finished contracts pay/);
  assert.equal(JSON.stringify(ops), before);
});

test('a short stash row labels the actual piece and its known value, without revealing sealed rolls', () => {
  const p = newProfile(), game = { profile: p, hud: { tips: {} } };
  const piece = { uid: 'sealed', kind: 'gear', unid: true, ilvl: 9, rarity: 4, slot: 'weapon', aspect: 'loadbearer' };
  const row = cell(game, piece, { row: true });
  assert.ok(row.includes(`${sealedBid(piece)}¤`));
  assert.match(row, /class="stationItem/);
  assert.match(row, /data-act="select" data-uid="sealed"/);
  assert.doesNotMatch(row, /loadbearer|Prototype|Weapon/i);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { wardReturnHTML } from '../src/ui/ward-return.js';
import { wardBrief } from '../src/ui/chapter-card.js';

const face = (step,facts={},result={}) => wardReturnHTML({chapter:{step,facts}},result,'EXTRACTED','<p>Cargo kept: 2</p>');
const firstFace = s => s.replace(/<details\b[\s\S]*?<\/details>/,'');

test('an unchanged checkpoint never gains a visit or exposes a future task', () => {
  const html = face(2,{intel:['arcade','well','exchange'],carrier:'well',beacons:['carrier']});
  assert.equal((html.match(/class="done"/g)||[]).length,1);
  assert.equal((html.match(/class="current"/g)||[]).length,1);
  assert.match(firstFace(html), /Pilot Well carrier.*Vane Arcade record points to Arcade meter/);
  assert.doesNotMatch(firstFace(html), /Cargo kept|Read the ward|Stop the unfinished Matron/);
  assert.match(html, /<li>Read the ward<\/li>/);
  assert.match(wardBrief({chapter:{step:1,facts:{intel:['arcade']}}}),/Vane Arcade is the lead.*Pilot Well/);
});

test('a fine promotes the actual settlement and an intercepted crate keeps no live clock on return', () => {
  const facts = {carrier:'arcade',dropWindow:{retry:15}};
  const html = firstFace(face(5,facts,{assessed:30,collected:0}));
  assert.match(html,/Vane Arcade.*crate was intercepted.*resume the wait/);
  assert.match(html,/Evacuation fine.*30 Cash assessed · 0 collected/);
  assert.doesNotMatch(html,/15 s|Claim the handset/);
  assert.doesNotMatch(firstFace(face(5,{carrier:'arcade'})), /class="wardFine"|crate was intercepted/);
  const evacuation = face(4,{directed:['resident-0','resident-2']},{assessed:30,collected:8});
  assert.match(firstFace(evacuation), /Scan → Give directions to the Shelter · 2\/10/);
  assert.match(evacuation.match(/<details[\s\S]*?<\/details>/)[0], /tenth resident releases the crate/);
  assert.match(firstFace(evacuation), /30 Cash assessed · 8 collected/);
});

test('the ninth cleared task closes the ward without inventing a tenth assignment', () => {
  const html = face(10,{matron:true});
  assert.match(firstFace(html),/Chapter 1 complete/); assert.match(firstFace(html),/Spindle Ward is secure/);
  assert.equal((html.match(/class="done"/g)||[]).length,9);
  assert.doesNotMatch(html,/class="current"|10\/9/);
  assert.equal((html.match(/<li>/g)||[]).length,9);
});

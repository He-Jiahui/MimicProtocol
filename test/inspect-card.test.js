import test from 'node:test';
import assert from 'node:assert/strict';
import { placeCard, cardLines, inspectPress } from '../src/ui/inspect-card.js';
import { bindChoiceActivation } from '../src/ui/choice-input.js';

const rect = (left, top, width, height) => ({left, top, right:left+width, bottom:top+height, width,height});
const safe = rect(8,8,360,220), size = {width:100,height:60};
const overlap = (a,b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
test('place above, below, right or left; clamp across the anchor and stay inside safe edges', () => {
  for (const [anchor,side] of [[rect(330,120,30,30),'above'],[rect(10,10,30,30),'below'],[rect(10,10,30,210),'right'],[rect(320,10,30,210),'left']]) {
    const box=placeCard(anchor,size,safe); assert.equal(box.side,side); assert.ok(!overlap(box,anchor));
    assert.ok(box.left>=safe.left && box.right<=safe.right && box.top>=safe.top && box.bottom<=safe.bottom);
  }
});
test('when even a centered side is blocked, search along it; never return an anchor-covering box',()=>{
  const anchor=rect(170,120,30,30), avoids=[rect(136,8,100,100),rect(8,150,360,78)];
  const box=placeCard(anchor,size,safe,avoids); assert.ok(box); assert.ok(![anchor,...avoids].some(r=>overlap(box,r)));
  assert.equal(placeCard(safe,size,safe),null);
});
test('an owned piece shows the short rule, real partner, stats, level and one exception',()=>{
  const player={classId:'rifleman',pairs:[{s:{id:'scan_comb',n:2},e:{id:'arc_splitter',n:3},pointsPerSecond:7,firesPerMinute:2}]};
  const lines=cardLines('scan_comb',player,0); assert.equal(lines.length,5);
  for(const s of ['Scan Comb','Sensor','Scan → +350 points, +30 per target (8 max)','Binding 1','Arc Splitter','7.0 points/s · cost 25 · 2 fires/min','×1.25 → ×1.53','Also:']) assert.ok(lines.join(' ').includes(s),s);
  assert.match(cardLines('kill_tally').join(' '),/Also:.*20%/);
  assert.match(cardLines('arc_splitter',player,0).join(' '),/×1.00 → ×1.70/);
});
test('a 400 ms hold consumes the draft activation after lift, but a fresh tap still takes it',t=>{
  t.mock.timers.enable({apis:['setTimeout']}); let opens=0,takes=0;
  const press=inspectPress(()=>opens++), card={isConnected:true}; bindChoiceActivation(card,()=>takes++);
  const down=()=>{press.down(card,1,10,10);card.onpointerdown({pointerId:1,button:0});};
  const up=()=>{press.up(1);if(!press.consume(card))card.onclick({pointerId:1,detail:1});};
  down(); t.mock.timers.tick(399); assert.equal(opens,0); t.mock.timers.tick(1); up(); assert.deepEqual([opens,takes],[1,0]);
  down(); up(); assert.deepEqual([opens,takes],[1,1]);
  down();press.move(1,18,10);t.mock.timers.tick(400);assert.equal(opens,1);
});
test('a secondary finger cannot spend or disarm the primary draft hold',t=>{
  t.mock.timers.enable({apis:['setTimeout']}); const press=inspectPress(()=>{}), offer={};
  press.down(offer,7,1,1);t.mock.timers.tick(400);
  press.down(null,8,5,5);press.up(8);assert.equal(press.consume(offer,null,8),false);
  press.up(7);assert.equal(press.consume(offer,null,7),true);
});

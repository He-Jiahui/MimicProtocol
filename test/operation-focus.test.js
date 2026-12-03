import test from 'node:test';
import assert from 'node:assert/strict';
import { operationFocus } from '../src/ui/field-layout.js';
import { operationFixture } from './operation-fixture.js';

// The safe HUD may be inset asymmetrically (notch, enabled FPS readout). A
// projected viewport pixel and a percentage of that HUD are different spaces.
test('tactical use follows the operator’s raised floor position through an asymmetric safe HUD', () => {
  const player = { x: 21, fy: 18, z: 77 }, hud = { left: 28, top: 34, width: 1040, height: 600 };
  const scene = { cam: { shoulder: false }, toScreen(x, y, z, w, h, out) {
    assert.deepEqual([x, y, z, w, h], [21, 19.2, 77, 1100, 660]);
    out[0] = 28 + 1040 * .43; out[1] = 34 + 600 * .56; return true;
  } };
  const p = operationFocus(scene, player, 1100, 660, hud);
  assert.ok(Math.abs(p.x - 43) < .01 && Math.abs(p.y - 56) < .01, JSON.stringify(p));
});

test('shoulder use and failed tactical projection resolve to the actual viewport reticle', () => {
  const hud = { left: 40, top: 24, width: 900, height: 560 }, player = { x: 2, z: 4 };
  for (const shoulder of [true, false]) {
    const p = operationFocus({ cam: { shoulder }, toScreen: () => false }, player, 1000, 640, hud);
    assert.ok(Math.abs(40 + p.x * 9 - 500) < 1 && Math.abs(24 + p.y * 5.6 - 320) < 1, JSON.stringify(p));
  }
});

test('a field use beats a nearby scan; crossing reach or handing input to the counter or a sheet removes the action', () => {
  const {raid, paint, block} = operationFixture();
  raid.prompt = {type:'clerk', label:'Margin Clerk', mode:'instant', ok:true, progress:0};
  const near = paint();
  assert.equal(near.prompt.class, 'instant'); assert.equal(near.promptText.text, 'Margin Clerk');
  assert.equal(near.prompt['--operation-x'],'50.00%'); assert.equal(near.scanMarkHint.html,'');
  for (const owner of ['stall','choice','cutscene','over']) {
    raid[owner] = true; const off = paint();
    assert.equal(off.prompt.class,'hidden',owner); assert.equal(off.scanMarkHint.html,'',owner); delete raid[owner];
  }
  block(true); assert.equal(paint().prompt.class,'hidden'); block(false);
  raid.prompt = null;
  assert.match(paint().scanMarkHint.html,/data-action="scan"/);
  assert.equal(paint().prompt.class,'hidden');
  raid.player.cd.scan = 2; assert.equal(paint().scanMarkHint.html,'');
  raid.player.cd.scan = 0; raid.player.x += 100; assert.equal(paint().scanMarkHint.html,'');
});

test('a first pad stick movement selects the pad glyph before use, while a held stick and drift do not reclaim it', async () => {
  const { padFrame } = await import('../src/ui/pad.js');
  const state = {}, sample = axis => padFrame(state,{axes:[0,0,axis,0],buttons:[]},1/60).stickStarted;
  assert.equal(sample(.05),false);
  assert.equal(sample(.7),true);
  assert.equal(sample(.8),false);
  assert.equal(sample(0),false);
  assert.equal(sample(-.7),true);
});

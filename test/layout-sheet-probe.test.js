import test from 'node:test';
import assert from 'node:assert/strict';
import { beside, pinnedViolations, sheetViolations, verticalOwner } from '../tools/layout-sheet-probe.js';

const clean = () => ({ box: [21, 10, 623, 350], safe: [21, 10, 623, 350], pageOverflow: 0,
  scrollers: ['sheet'], horizontal: [], controls: [{ name: 'Apply', w: 44, h: 44, reachable: true }],
  text: [{ name: 'label', px: 12 }] });

test('one owner can expose a full size control inside asymmetric safe insets', () => {
  assert.deepEqual(sheetViolations(clean()), {});
});
test('a nested owner or a sheet over the safe edge fails independently of button size', () => {
  const row = clean(); row.box[0] -= 4; row.scrollers.push('list');
  assert.deepEqual(Object.keys(sheetViolations(row)).sort(), ['box', 'scrollers']);
});
test('a clipped or covered action fails even with a scrolling ancestor', () => {
  const row = clean(); row.controls[0].reachable = false;
  assert.deepEqual(sheetViolations(row).unreachable, ['Apply']);
});
test('actual post-scale fractional target and text floors are not rounded into a pass', () => {
  const row = clean(); row.controls[0].w = 43.9; row.text[0].px = 11.9;
  assert.deepEqual(Object.keys(sheetViolations(row)).sort(), ['text', 'under44']);
});
test('sideways page or sheet overflow fails; a horizontal pack frame is not a vertical owner', () => {
  const row = clean(); row.pageOverflow = 8; row.horizontal = ['sheet'];
  assert.deepEqual(Object.keys(sheetViolations(row)).sort(), ['horizontal', 'pageOverflow']);
  assert.equal(verticalOwner('auto', 95, 95), false);
  assert.equal(verticalOwner('clip', 128, 95), false);
  assert.equal(verticalOwner('auto', 128, 95), true);
});

test('a primary action must remain entirely inside its frame and accept a hit at every scroll sample', () => {
  const point = { box:[20,20,100,64], safe:[20,20,620,300], hit:true };
  assert.deepEqual(pinnedViolations([point, point]), []);
  assert.deepEqual(pinnedViolations([point, { ...point, box:[20,0,100,44] }, { ...point, hit:false }]), [1,2]);
});

test('list and detail must share a row, including when their heights differ', () => {
  const a={left:0,top:10,right:120,bottom:250,width:120};
  assert.ok(beside(a,{left:130,top:20,right:300,bottom:80,width:170}));
  assert.equal(beside(a,{left:130,top:255,right:300,bottom:300,width:170}),false);
});

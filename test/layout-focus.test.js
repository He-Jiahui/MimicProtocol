import test from 'node:test';
import assert from 'node:assert/strict';
import { neighbor, stepSurface } from '../src/ui/layout-focus.js';

const bounds = ([x,y,w=40,h=24]) => ({left:x, top:y, right:x+w, bottom:y+h});
test('directions follow horizontal and wrapped rows rather than the preceding DOM control', () => {
  const a=[0,0], b=[50,0], c=[100,0], d=[0,34], e=[50,34];
  const controls=[a,b,c,d,e];
  assert.equal(neighbor(controls,b,'down',bounds),e);
  assert.equal(neighbor([a,[20,25],[170,0]],a,'right',bounds)[0],170,'stay in the disclosure rail over a closer slider below it');
  assert.equal(neighbor(controls,e,'up',bounds),b);
  assert.equal(neighbor(controls,c,'right',bounds),c);
  assert.equal(neighbor(controls,d,'right',bounds),e);
  // With large labels the same elements wrap differently. No stored x/y map to update.
  c[0]=0; c[1]=34; d[0]=50; e[0]=0; e[1]=68;
  assert.equal(neighbor(controls,b,'down',bounds),d);
  assert.equal(neighbor(controls,c,'down',bounds),e);
});
test('both traversal directions close the loop and exclude hidden/disabled controls', () => {
  const doc={};
  const button=(id,disabled=false,hidden=false)=>({id,disabled,tabIndex:0,closest:()=>null,getClientRects:()=>hidden?[]:[{}],focus(){doc.activeElement=this;}});
  const list=[button('claim'),button('blocked',true),button('absent',false,true),button('back')];
  const surface={ownerDocument:doc,querySelectorAll:()=>list};
  for(const [delta,want] of [[1, 'claim'],[1,'back'],[1,'claim'],[-1,'back'],[-1,'claim']]){
    stepSurface(surface,delta);assert.equal(doc.activeElement.id,want);
  }
});

import { Hud } from '../src/ui/hud.js';
import { HUD_MODES } from '../src/ui/hud-modes.js';

// Run the shipped DOM presenter without starting a world renderer. Capture its
// output so the browser probe measures the same glyphs and buttons players see.
export function operationFixture(mode = 'explore') {
  const player = { x: 50, z: 60, cd: {} }, raid = { player, world: {}, ops: { marks: [{ kind:'survey', x:50, z:60 }] } };
  const state = {}, scene = { cam:{ shoulder:true } };
  let blocked = false;
  const hud = { layout:HUD_MODES[mode], overlay:{clientWidth:800,clientHeight:600},
    root:{ classList:{contains:()=>blocked}, getBoundingClientRect:()=>({left:0,top:0,width:800,height:600}) },
    set(id,k,v) { (state[id] ||= {})[k] = v; } };
  const elements = {fieldPrice:{}, promptText:{setAttribute(key,value){this[key]=value;}}};
  function paint(world = raid) {
    const original = globalThis.document;
    globalThis.document = {getElementById:id=>elements[id]};
    try { Hud.prototype.updateOperation.call(hud, world, scene); } finally {
      if (original === undefined) delete globalThis.document; else globalThis.document = original;
    }
    return state;
  }
  return {raid, paint, elements, block:on=>{blocked=on;}};
}

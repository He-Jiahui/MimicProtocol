import test from 'node:test';
import assert from 'node:assert/strict';
import { scores } from '../src/vfx/library.js';
import { createTimelineDraft } from '../src/ui/timeline-drafts.js';

const base = scores.burstRifle, key = 'vfx-score:3:burstRifle';
function memory() {
  const data = new Map();
  return { getItem: k => data.get(k) ?? null, setItem: (k,v) => data.set(k,v), removeItem: k => data.delete(k) };
}
function open(storage, score=base) {
  const draft = createTimelineDraft(score,storage);
  draft.load();
  return draft;
}
function dust(gain) {
  const score = structuredClone(base);
  score.tracks.find(t=>t.channel==='dust').keys[0][1] = gain;
  return score;
}
function saved(storage, draft, expected) {
  assert.deepEqual(draft.score, JSON.parse(JSON.stringify(expected)));
  assert.equal(storage.getItem(key), JSON.stringify(draft.score));
}

test('invalid stored text survives load, editing, import, reset and failed export byte for byte',()=>{
  for (const [raw,reason] of [['',/JSON/i],[' \t{broken\r\n',/JSON/i],
    [JSON.stringify({...base,wind:999},null,2)+'\r\n',/identity mismatch: wind/]]) {
    const storage=memory(); storage.setItem(key,raw);
    const d=open(storage);
    assert.match(d.refusal,reason);
    assert.deepEqual(d.score,JSON.parse(JSON.stringify(base)));
    assert.throws(()=>d.store(dust(.3)),reason);
    assert.throws(()=>d.importJSON(JSON.stringify(dust(.4))),reason);
    assert.throws(()=>d.store(base),reason);
    d.undo(); d.redo(); d.load();
    assert.throws(()=>d.exportStored(()=>{ throw Error('Download failed'); }),/Download failed/);
    assert.match(d.refusal,reason); assert.equal(storage.getItem(key),raw);
    d.exportStored(text=>assert.equal(text,raw));
    assert.equal(storage.getItem(key),raw); assert.match(open(storage).refusal,reason);
    d.store(dust(.3)); saved(storage,d,dust(.3));
  }
});

test('discard releases only the selected invalid draft',()=>{
  const storage=memory(); storage.setItem(key,' {bad'); storage.setItem('vfx-score:3:barrage',' {other');
  const d=open(storage); d.discardStored();
  assert.equal(storage.getItem(key),null); assert.equal(storage.getItem('vfx-score:3:barrage'),' {other');
  assert.equal(d.refusal,''); assert.equal(d.canUndo,false);
  d.store(dust(.4)); saved(storage,d,dust(.4));
});

test('accepted edits, import, reset, undo, redo and a new branch persist exactly the shown score',()=>{
  const storage=memory(), d=open(storage), a=dust(.31), b=dust(.53);
  d.store(a); saved(storage,d,a);
  d.importJSON(JSON.stringify(b)); saved(storage,d,b);
  d.store(base); saved(storage,d,base);
  d.undo(); saved(storage,d,b); d.undo(); saved(storage,d,a);
  d.redo(); saved(storage,d,b);
  d.store(d.score); assert.equal(d.canRedo,true); // Apply after a field commit is not another edit.
  d.store(dust(.81)); saved(storage,d,dust(.81)); assert.equal(d.canRedo,false);
});

test('101 edits keep exactly the last 100 undo steps and 100 redos',()=>{
  const storage=memory(), d=open(storage);
  for(let i=1;i<=101;i++) d.store(dust(i/200));
  for(let i=100;i>=1;i--) { assert.ok(d.canUndo); d.undo(); saved(storage,d,dust(i/200)); }
  assert.equal(d.canUndo,false); d.undo(); saved(storage,d,dust(1/200));
  for(let i=2;i<=101;i++) { d.redo(); saved(storage,d,dust(i/200)); }
  assert.equal(d.canRedo,false);
});

test('undo after a refusal changes nothing and a refusal preserves an existing redo',()=>{
  const storage=memory(), d=open(storage), bad=d.score; bad.tracks[0].length=999;
  assert.throws(()=>d.store(bad),/phase/); d.undo();
  assert.equal(storage.getItem(key),null); assert.deepEqual(d.score,JSON.parse(JSON.stringify(base)));
  d.store(dust(.3)); d.undo(); assert.throws(()=>d.store(bad),/phase/); d.undo();
  saved(storage,d,base); d.redo(); saved(storage,d,dust(.3));
});

test('readEdit refuses a foreign score id on import without replacing the current score',()=>{
  const storage=memory(), d=open(storage); d.store(dust(.41));
  assert.throws(()=>d.importJSON(JSON.stringify(scores.barrage)),/Score identity mismatch: id/);
  assert.throws(()=>d.importJSON('{'),SyntaxError); saved(storage,d,dust(.41));
});

test('switching scores keeps independent histories; reload starts at the saved draft with no history',()=>{
  const storage=memory(), a=open(storage), b=open(storage,scores.barrage);
  a.store(dust(.3)); b.store({...scores.barrage,name:'Test draft'});
  a.load(); a.undo(); saved(storage,a,base); b.load(); assert.ok(b.canUndo);
  a.redo(); const fresh=open(storage); saved(storage,fresh,dust(.3));
  assert.equal(fresh.canUndo,false); assert.equal(fresh.canRedo,false);
});

test('failed storage writes leave the visible score and both history directions unchanged',()=>{
  const storage=memory(), d=open(storage); d.store(dust(.3)); d.store(dust(.4)); d.undo();
  const write=storage.setItem; storage.setItem=()=>{throw Error('Quota exceeded');};
  for (const attempt of [()=>d.store(base),d.undo,d.redo]) {
    assert.throws(attempt,/Quota exceeded/); saved(storage,d,dust(.3));
    assert.ok(d.canUndo && d.canRedo);
  }
  storage.setItem=write; d.redo(); saved(storage,d,dust(.4));
});

test('an open editor cannot overwrite or discard newer stored bytes it has not inspected',()=>{
  const storage=memory(), d=open(storage); d.store(dust(.3));
  storage.setItem(key,'invalid in another tab');
  assert.throws(d.undo,/changed in storage/); assert.throws(()=>d.store(base),/changed in storage/);
  d.load(); assert.ok(d.refusal); storage.setItem(key,'newer bytes');
  assert.throws(d.discardStored,/changed in storage/);
  assert.throws(()=>d.exportStored(()=>assert.fail('stale export')),/changed in storage/);
  assert.equal(storage.getItem(key),'newer bytes');
});

test('overflowing JSON numbers cannot replace a reloadable draft or escape stored-draft recovery',()=>{
  const edited=dust(.6), trail=edited.tracks.find(t=>t.channel==='trail');
  trail.moveRate=trail.scaleRate='overflow';
  const raw=JSON.stringify(edited).replaceAll('"overflow"','1e400');
  const storage=memory(), d=open(storage); d.store(dust(.2));
  assert.throws(()=>d.importJSON(raw),/finite/); saved(storage,d,dust(.2));
  storage.setItem(key,raw); d.load(); assert.match(d.refusal,/finite/);
  assert.throws(()=>d.store(base),/finite/); assert.equal(storage.getItem(key),raw);
});

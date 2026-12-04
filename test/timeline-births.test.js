import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { scores, readEdit } from '../src/vfx/library.js';
import { sample, startOf, validate } from '../src/vfx/score.js';
import { emissionFrames, setBirths, setField, trimClip } from '../src/vfx/score-edit.js';
import { drawScore } from '../src/render/score-effects.js';

const anchor = {x:2, z:3, fy:.8, face:.3};
function draw(score, frame, where = anchor, channel) {
  const state = sample(score, frame), calls = [], scene = {by:0};
  if (channel) state.channels = {[channel]:state.channels[channel]};
  for (const method of ['sprite','ring','glow','streak','box']) {
    scene[method] = (...args) => calls.push([method,...args]);
  }
  drawScore(scene, {score, state, anchor:where});
  return calls;
}

test('all 94 shipped scores retain the parent draw arguments at every quarter frame', () => {
  const hash = createHash('sha256');
  let frames = 0, commands = 0;
  for (const s of Object.values(scores)) {
    assert.ok(s.tracks.every(t => !Object.hasOwn(t, 'births')), s.id);
    for (let q = 0; q <= 4*s.end; ++q) {
      const calls = draw(s, q/4);
      hash.update(JSON.stringify([s.id,q,calls])+'\n');
      frames++; commands += calls.length;
    }
  }
  assert.deepEqual([Object.keys(scores).length, frames, commands], [94,12454,72746]);
  // Serialized floating-point draw arguments differ between macOS and Linux Pages CI.
  const digest = hash.digest('hex');
  assert.ok([
    'a81b363560d82aacab2efe2813f0037aca650f5b3184f53e1ed65b086bc64651', // macOS
    '60aada226941f730418cbcf31a43c477c135a249c6906fba200da8f0bbd562b9', // Linux
  ].includes(digest), `Unexpected parent draw-argument fingerprint: ${digest}`);
});

const emitter = (s, channel) => s.tracks.findIndex(t => t.channel === channel);
function withBirths(s, channel, births) {
  const result = setBirths(s, emitter(s, channel), births);
  assert.ok(result.score, result.error);
  return result.score;
}

test('whole evenly spaced birth lists reproduce the default draws for trail and both dust budgets', () => {
  const budgets = new Set();
  for (const s of Object.values(scores)) for (const [i, tr] of s.tracks.entries()) {
    if (!['trail','dust'].includes(tr.channel)) continue;
    const n = tr.channel === 'trail' ? 10 : s.template === 'A' ? 8 : 4;
    const frames = Array.from({length:n}, (_,j) => j * (tr.length - tr.life) / (n-1));
    assert.deepEqual(emissionFrames(s,tr), frames);
    if (!frames.every(Number.isInteger)) continue;
    budgets.add(n);
    const {score, error} = setBirths(s, i, frames);
    assert.ok(score, error);
    for (let q = 0; q <= tr.length * 4; ++q) {
      const f = startOf(s,tr) + q/4;
      assert.deepEqual(draw(score,f), draw(s,f), `${s.id} at ${f}`);
    }
  }
  assert.deepEqual(budgets, new Set([10,8,4]));
});

test('a 3+2 burst emits on frames 0 and 6 and expires each cohort at its own life', () => {
  for (const channel of ['trail','dust']) {
    const s = withBirths(scores.barrage,channel,[0,0,0,6,6]);
    const tr = s.tracks[emitter(s,channel)], start = startOf(s,tr);
    assert.ok(tr.life > 6);
    for (const [f,n] of [[-.25,0],[0,3],[5.75,3],[6,5],[tr.life,2],[tr.life+6,0]]) {
      assert.equal(draw(s,start+f,anchor,channel).length,n, `${channel} at ${f}`);
    }
  }
});

test('forward, backward and forward seeks reconstruct identical burst draw arguments', () => {
  const s = withBirths(withBirths(scores.barrage,'trail',[0,0,0,6,6]),'dust',[0,0,2]);
  const t = s.tracks[emitter(s,'trail')], f = startOf(s,t), later = f+6.25;
  const first = draw(s,f), second = draw(s,later);
  assert.notDeepEqual(first, second);
  draw(s,s.end); assert.deepEqual(draw(s,f),first); assert.deepEqual(draw(s,later),second);
});

test('validate and readEdit refuse invalid lists and births on non-emitter clips', () => {
  for (const [base,channel,n] of [[scores.barrage,'trail',10],[scores.barrage,'dust',8],[scores['walker.slash'],'dust',4]]) {
    const i = emitter(base,channel), tr = base.tracks[i], end = tr.length-tr.life;
    for (const bad of [[-1],[end+1],[1,0],[.5],[],Array(n+1).fill(0),null,'0',{},[NaN],Array(1)]) {
      const draft = structuredClone(base); draft.tracks[i].births = bad;
      assert.throws(() => readEdit(base,draft), /birth/);
    }
    assert.equal(withBirths(base,channel,Array(n).fill(end)).tracks[i].births.length,n);
    assert.deepEqual(withBirths(base,channel,[0]).tracks[i].births,[0]);
  }
  const base = scores.barrage, draft = structuredClone(base);
  for (const tr of draft.tracks.filter(t => !['trail','dust'].includes(t.channel))) {
    tr.births = [0]; assert.throws(() => validate(draft),/births require a trail or dust clip/); delete tr.births;
  }
});

test('emission edits own their list, refuse incompatible timing and clear back to exact defaults', () => {
  const base = scores.barrage, i = emitter(base,'trail'), frames = [0,16];
  const s = withBirths(base,'trail',frames); frames.pop();
  const unchanged = structuredClone(s);
  assert.deepEqual(emissionFrames(s,s.tracks[i]),[0,16]);
  assert.match(setField(s,i,'life',9).error,/birth/);
  assert.match(trimClip(s,i,'end',23).error,/birth/);
  assert.deepEqual(s,unchanged);
  assert.deepEqual(readEdit(base, JSON.parse(JSON.stringify(s))),s);
  assert.deepEqual(withBirths(s,'trail',undefined),base);
});

test('each laser filament stays inside the traced segment assigned by its list index', () => {
  const segments = [{x:1,y:2,z:3,x2:1,y2:5,z2:3},{x:-20,y:0,z:3,x2:-21,y2:0,z2:8},
    {x:55,y:9,z:20,x2:55.04,y2:9.03,z2:20}];
  const where = {...anchor, segments};
  for (const n of [1,5,10]) {
    const s = withBirths(scores.piercingLine,'trail',Array(n).fill(0));
    const tr = s.tracks[emitter(s,'trail')], start = startOf(s,tr);
    for (let q = 0; q < 4*tr.life; ++q) {
      const calls = draw(s,start+q/4,where,'trail'); assert.equal(calls.length,n);
      calls.forEach(([method,tx,ty,tz,hx,hy,hz],j) => {
        assert.equal(method,'streak');
        const e = segments[Math.floor(j*segments.length/n)], a = [e.x,e.y,e.z];
        const v = [e.x2-e.x,e.y2-e.y,e.z2-e.z], len2 = v.reduce((sum,x) => sum+x*x,0);
        const fractions = [[tx,ty+where.fy,tz],[hx,hy+where.fy,hz]].map(p => {
          const f = v.reduce((sum,x,k) => sum+x*(p[k]-a[k]),0) / len2;
          assert.ok(f >= -1e-10 && f <= 1+1e-10);
          assert.ok(p.every((x,k) => Math.abs(x-a[k]-v[k]*f) < 1e-10));
          return f;
        });
        assert.ok(fractions[0] <= fractions[1]);
        if (!q) assert.ok(Math.abs(fractions[1]-(.12+.75*j/n)) < 1e-10);
      });
    }
  }
});

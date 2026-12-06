import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EYE, Eye } from '../src/render/eye.js';

const run = (eye, secs, ctx, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) eye.update(dt, ctx); return eye; };
const street = { context: 'street', lit: 3 };

test('the eye settles on a target per context, inside the cap', () => {
  const e = new Eye();
  const k = (ctx) => e.target(ctx);
  assert.ok(k({ context: 'cover', lit: 3 }) > k(street));
  assert.ok(k({ context: 'storey', lit: 3 }) > k({ context: 'cover', lit: 3 }));
  assert.equal(k({ context: 'hub', lit: 3 }), k(street));
  assert.ok(k({ context: 'street', lit: 0 }) > k(street), 'an unlit stretch opens the eye');
  assert.ok(k({ context: 'street', lit: 9 }) < k(street), 'a pool of lamps closes it');
  for (const context of ['street', 'cover', 'storey', 'hub']) for (const lit of [0, 1, 3, 9, 100]) {
    const v = k({ context, lit });
    assert.ok(v >= EYE.min && v <= EYE.max);
  }
});

test('it opens slowly and closes fast, and snaps on a cut', () => {
  const e = run(new Eye(), 5, street);
  const k0 = e.k, dark = { context: 'storey', lit: 0 }, bright = { context: 'street', lit: 9 };
  run(e, 0.5, dark);
  const opened = (e.k - k0) / (e.target(dark) - k0);
  run(e, 6, dark);
  const k1 = e.k;
  run(e, 0.5, bright);
  const closed = (k1 - e.k) / (k1 - e.target(bright));
  assert.ok(opened < 0.35 && closed > 0.6, JSON.stringify({ opened, closed }));
  e.update(1 / 60, { ...dark, cut: true });
  assert.equal(e.k, e.target(dark), 'a deploy, teleport or storey jump snaps the eye');
});

test('over the tactical camera crossing a lit plaza barely moves the eye', () => {
  const swing = (tactical) => {
    const e = run(new Eye(), 5, { ...street, tactical });
    let lo = e.k, hi = e.k;
    for (let i = 0; i < 6; i++) {
      run(e, 1.5, { context: 'street', lit: 9, tactical }); lo = Math.min(lo, e.k);
      run(e, 1.5, { context: 'street', lit: 0, tactical }); hi = Math.max(hi, e.k);
    }
    return hi - lo;
  };
  assert.ok(swing(true) < swing(false) * 0.25, JSON.stringify([swing(true), swing(false)]));
  assert.ok(swing(true) < 0.02);
});

test('a scan cannot dazzle the lens; weather retains its bounded response and steady setting', () => {
  const e = run(new Eye(), 3, street), base = e.exposure(1.25), thr = e.threshold();
  e.update(1 / 60, { ...street, pulse: 0 });
  assert.equal(e.dazzle, 0); assert.equal(e.exposure(1.25), base); assert.equal(e.threshold(), thr);
  assert.equal(e.bloom(), 1);
  e.update(1 / 60, { ...street, stormEnv: 1 });
  assert.ok(e.dazzle > 0 && e.dazzle <= EYE.dazzleCap);
  assert.ok(e.exposure(1.25) / base <= 1 + EYE.dazzleCap + 1e-9);
  assert.ok(e.threshold() <= thr);
  // The eye closes on the flash, then reopens.
  run(e, 0.3, { ...street, stormEnv: 1 });
  const after = e.k;
  run(e, 0.1, street);
  assert.ok(e.dazzle === 0 && e.k < e.target(street));
  run(e, 6, street);
  assert.ok(Math.abs(e.k - e.target(street)) < 0.01 && e.k > after);
  // Steady (reduce flashing): no dazzle and no change to the exposure from any flash.
  const s = run(new Eye(), 3, { ...street, steady: true }), k = s.k;
  for (let i = 0; i < 30; i++) s.update(1 / 60, { ...street, steady: true, pulse: i / 60, stormEnv: 1 });
  assert.equal(s.dazzle, 0);
  assert.ok(Math.abs(s.k - k) < 1e-9);
  assert.equal(s.bloom(), 1);
});

test('the bloom threshold follows the eye and keeps the old value at an eye of 1', () => {
  const e = new Eye();
  e.k = 1; assert.equal(e.threshold(), EYE.threshold);
  e.k = 1.2; assert.ok(e.threshold() < EYE.threshold && e.threshold() >= EYE.thresholdMin);
  e.k = 0.85; assert.ok(e.threshold() > EYE.threshold && e.threshold() <= EYE.thresholdMax);
});

test('U6-2: the entire normalized storm envelope stays within the exposure cap',()=>{
  const eye=new Eye();eye.update(0,{...street,cut:true}); const base=eye.exposure(1);
  for(let i=0;i<=1000;i++) {
    eye.update(0,{...street,cut:true,stormEnv:i/1000});
    assert.ok(eye.exposure(1)<=base*1.1+1e-12 && eye.dazzle<=.1);
    if(i) assert.ok(eye.exposure(1)>base);
  }
});

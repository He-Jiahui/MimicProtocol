// Software-only V7 receipt. Run this file from any directory; no game session is started.
import { pathToFileURL } from 'node:url';
import { scores, pickupFrames } from '../../../../src/vfx/library.js';
import { sample } from '../../../../src/vfx/score.js';
import { Transport } from '../../../../src/vfx/transport.js';

// Independent witness: use the x-esc-skills-2 probe's six lens channels and 1/4-frame integral.
// VL-5 asks for exact zero, so a small nonzero residual still counts here.
function load(v) {
  return Math.abs(v.shake ?? 0)/7 + ['radial','color','distortion','vignette','blur']
    .reduce((sum,k)=>sum+Math.abs(v[k] ?? 0),0);
}
export function measure(s) {
  const release=s.phases.Dissipation[0], cap=[0,8,12,18,30][s.rank];
  let peak=0, loadMs=0, rest=0;
  for(let f=0; f<s.end; f+=0.25) {
    const value=load(sample(s,f).channels);
    peak=Math.max(peak,value); loadMs+=value*0.25*1000/60;
    if(value>0 && f>=release) rest=f-release+0.25;
  }
  return {id:s.id,owner:s.actor,rank:s.rank,peak,loadMs,rest,cap,
    atCap:cap===undefined ? null : load(sample(s,release+cap).channels)};
}
export function orderChecks(rows) {
  const checks=[];
  for(const high of rows) for(const low of rows) {
    if(high.owner!==low.owner || !(high.rank>low.rank) || [high,low].some(r=>r.id.endsWith('.intro'))) continue;
    checks.push({high:high.id,low:low.id,peak:high.peak>low.peak,loadMs:high.loadMs>low.loadMs});
  }
  return checks;
}
const pairs=[['shearwake','walker.slash'],['matron.transition','walker.slash'],['datumStake','walker.slash'],
  ['barrage','elite.trail'],['barrage','mite.pounce'],['matron.transition','burstRifle']];

function overlap(high,low,lead,offset,first) {
  // Age the leader on its actual pickup clock. Recreate that same overlap in both array
  // orders; reversing chronology alone would also change the relative phase of the casts.
  const prior=new Transport(); prior.start(lead,{},pickupFrames(lead)); prior.advance(offset/60);
  const t=new Transport();
  for(const s of [first,first===high?low:high]) {
    if(s!==lead || prior.casts.length) t.start(s,{},pickupFrames(s),s===lead?prior.casts[0].frame:0);
  }
  let exposed=0, stolen=0, localOwned=0;
  while(t.casts.length) {
    t.advance(1/60);
    if(t.casts.length!==2) continue;
    const big=t.casts.find(c=>c.score===high);
    if(low.local && t.focus?.score===low) localOwned++;
    if(load(big.state.channels)>0.05) {
      exposed++;
      if(t.focus?.score!==high) stolen++;
    }
  }
  return {high:high.id,low:low.id,lead:lead.id,offset,insertFirst:first.id,exposed,stolen,localOwned};
}
export function overlapSheet() {
  const rows=[];
  for(const [big,small] of pairs) {
    const h=scores[big], l=scores[small];
    for(const offset of [0,6,12,24]) for(const lead of [h,l]) for(const first of [h,l]) rows.push(overlap(h,l,lead,offset,first));
  }
  return rows;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const scoresMeasured=Object.values(scores).map(measure), order=orderChecks(scoresMeasured);
  console.log(JSON.stringify({scores:scoresMeasured,orderChecks:order.length,
    orderFailures:order.filter(c=>!c.peak || !c.loadMs),
    lateRest:scoresMeasured.filter(r=>r.rest>r.cap).map(r=>r.id),overlap:overlapSheet()},null,2));
}

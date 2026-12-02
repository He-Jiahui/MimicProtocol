import { sample, startOf } from './score.js';

// A negative previous frame includes a cue at the first frame. Seeking simply
// replaces both ends of the interval, so a scrub never auditions old markers.
export function cuesBetween(score, previous, frame, play) {
  for (const tr of score.tracks) if (tr.cue && previous < startOf(score,tr) && frame >= startOf(score,tr)) play(tr.cue);
}
export function focusWeight(c) {
  const v=c.state.channels;
  // A held contact owns the picture. After it releases, compare the current
  // foreground envelopes: a finisher with only dust left has no lens claim.
  const strength=Math.max((v.shake||0)/7,v.radial||0,v.color||0,v.zoom||0,
    v.distortion||0,v.vignette||0,v.blur||0,v.rumble||0,v.tailTone||0);
  return (c.state.held ? (c.score.max ? 6 : 3) : 0)+strength;
}
export class Transport {
  constructor() { this.clear(); }
  clear() { this.casts=[]; this.debt=0; this.held=false; this.focus=null; this.poses=new Map(); }
  start(score, anchor, pickup=score.wind, frame=0) {
    // Some weapons resolve on the input tick. Fit only their visual pickup to
    // the live interval; hold, release and residual always use authored frames.
    this.casts.push({score,anchor,windRate:score.wind/pickup,frame,last:frame-1,state:sample(score,frame)});
    if(this.casts.length>32) this.casts.shift();
  }
  advance(seconds, play, holds=true) {
    // Walk frame boundaries so simultaneous holds overlap, and one cast's bite
    // freezes every other cast. Only conductors already holding advance in it.
    if (seconds<=0) return {repeat:this.held,dt:0};
    let frames=this.debt+seconds*60, elapsed=0, entered=false;
    this.debt=0;
    while(frames>1e-7 && this.casts.length) {
      const holding=holds && this.casts.some(c=>c.state.held);
      let step=frames;
      for(const c of this.casts) {
        if(holding && !c.state.held) continue;
        const [impact,release]=c.score.phases.Impact;
        const boundary=c.frame<impact ? impact : c.frame<release ? release : c.score.end;
        step=Math.min(step,(boundary-c.frame)/(c.frame<impact ? c.windRate : 1));
      }
      for(const c of this.casts) if(!holding || c.state.held) {
        c.frame=c.frame<c.score.wind ? Math.min(c.score.wind,c.frame+step*c.windRate) : c.frame+step;
        // Timestamp subtraction can leave 9.999999999999998 at a frame-10
        // contact. Snap roundoff only; keep genuine subframes and unspent debt.
        const nearest=Math.round(c.frame);
        if(Math.abs(c.frame-nearest)<1e-9) c.frame=nearest;
        c.state=sample(c.score,c.frame);
        cuesBetween(c.score,c.last,c.frame,cue=>play?.(cue,c.anchor)); c.last=c.frame;
      }
      if(!holding) elapsed+=step;
      frames-=step;
      this.casts=this.casts.filter(c=>c.frame<c.score.end);
      if(!holding && holds && this.casts.some(c=>c.state.held)) {entered=true; this.debt=frames; frames=0; break;}
    }
    this.poses.clear(); this.focus=null;
    let best=-Infinity;
    for(const c of this.casts) {
      const v=c.state.channels;
      if(c.anchor.actor && ('animation' in v || 'movement' in v)) this.poses.set(c.anchor.actor,v);
      const weight=focusWeight(c);
      if(weight>=best) {this.focus=c;best=weight;}
    }
    const repeat=holds && this.held && !entered && this.casts.some(c=>c.state.held);
    this.held=holds && this.casts.some(c=>c.state.held);
    return {repeat, dt:(elapsed+frames)/60};
  }
}

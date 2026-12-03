import { sample, startOf } from './score.js';

// A negative previous frame includes a cue at the first frame. Seeking simply
// replaces both ends of the interval, so a scrub never auditions old markers.
export function cuesBetween(score, previous, frame, play) {
  for (const tr of score.tracks) if (tr.cue && previous < startOf(score,tr) && frame >= startOf(score,tr)) play(tr.cue);
}
export function focusWeight(c) {
  const v=c.state.channels;
  // A fresh contact takes the foreground for sound and recoil. A spent
  // finisher yields to a new warning once only its dust remains.
  const strength=Math.max((v.shake||0)/7,v.rumble||0,v.tailTone||0);
  return (c.state.phase==='Impact' ? (c.score.max ? 6 : 3) : 0)+strength;
}
export class Transport {
  constructor() { this.clear(); }
  clear() { this.casts=[]; this.focus=null; this.poses=new Map(); }
  start(score, anchor, pickup=score.wind, frame=0) {
    // Some weapons resolve on the input tick. Fit only their visual pickup to
    // the live interval; contact and recovery always use authored frames.
    this.casts.push({score,anchor,windRate:score.wind/pickup,frame,last:frame-1,state:sample(score,frame)});
    if(this.casts.length>32) this.casts.shift();
  }
  advance(seconds, play) {
    if (seconds<=0) return;
    // Walk shared boundaries so a late render still dispatches each crossed
    // contact in order. No cast can suspend another cast or the world clock.
    let frames=seconds*60;
    while(frames>1e-7 && this.casts.length) {
      let step=frames;
      for(const c of this.casts) {
        const [impact,release]=c.score.phases.Impact;
        const boundary=c.frame<impact ? impact : c.frame<release ? release : c.score.end;
        step=Math.min(step,(boundary-c.frame)/(c.frame<impact ? c.windRate : 1));
      }
      for(const c of this.casts) {
        c.frame=c.frame<c.score.wind ? Math.min(c.score.wind,c.frame+step*c.windRate) : c.frame+step;
        // Timestamp subtraction can leave 9.999999999999998 at a frame-10
        // contact. Snap roundoff only; keep genuine subframes while advancing.
        const nearest=Math.round(c.frame);
        if(Math.abs(c.frame-nearest)<1e-9) c.frame=nearest;
        c.state=sample(c.score,c.frame);
        cuesBetween(c.score,c.last,c.frame,cue=>play?.(cue,c.anchor)); c.last=c.frame;
      }
      frames-=step;
      this.casts=this.casts.filter(c=>c.frame<c.score.end);
    }
    this.poses.clear(); this.focus=null;
    let best=-Infinity;
    for(const c of this.casts) {
      const v=c.state.channels;
      if(c.anchor.actor && ('animation' in v || 'movement' in v)) this.poses.set(c.anchor.actor,v);
      const weight=focusWeight(c);
      if(weight>=best) {this.focus=c;best=weight;}
    }
  }
}

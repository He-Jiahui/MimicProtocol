import { sample, startOf } from './score.js';

// A negative previous frame includes a cue at the first frame. Seeking simply
// replaces both ends of the interval, so a scrub never auditions old markers.
export function cuesBetween(score, previous, frame, play) {
  for (const tr of score.tracks) if (tr.cue && previous < startOf(score,tr) && frame >= startOf(score,tr)) play(tr.cue);
}
export function lensLoad(v) {
  return (v.shake||0)/7+(v.radial||0)+(v.color||0)+(v.distortion||0)+(v.vignette||0)+(v.blur||0);
}
export function voiceWeight(c) {
  const v=c.state.channels;
  const strength=Math.max((v.shake||0)/7,v.rumble||0,v.tailTone||0);
  return (c.state.phase==='Impact' ? (c.score.max ? 6 : 3) : 0)+strength;
}
export function focusWeight(c, floor=1) {
  return c.score.local || c.rank<floor ? -Infinity : voiceWeight(c);
}
// A pairwise tournament can lose a loaded middle rank behind a spent R. Find
// the protected floor across the whole picture before comparing legacy weights.
export function lensOwner(casts) {
  let floor=1, best=-Infinity, owner=null;
  for(const c of casts) if(!c.score.local && lensLoad(c.state.channels)>.05) floor=Math.max(floor,c.rank);
  for(const c of casts) {
    if(c.preview && !lensLoad(c.state.channels)) continue;
    const weight=focusWeight(c,floor);
    if(weight!==-Infinity && weight>=best) { owner=c; best=weight; }
  }
  return owner;
}
export class Transport {
  constructor(onMissedCue) { this.onMissedCue=onMissedCue; this.clear(); }
  clear() { this.casts=[]; this.focus=null; this.poses=new Map(); }
  start(score, anchor, pickup=score.wind, frame=0, confirmation=score) {
    // Direct score playback auditions the authored class; the live binding
    // supplies the class actually confirmed for this instance.
    const cast={score,anchor,get rank() { return confirmation.rank; },windRate:score.wind/pickup,frame,last:frame-1,state:sample(score,frame)};
    this.casts.push(cast);
    if(this.casts.length>32) {
      let oldest=0;
      for(let i=1;i<this.casts.length;i++) if(this.casts[i].rank<this.casts[oldest].rank) oldest=i;
      const [lost]=this.casts.splice(oldest,1);
      if(this.focus===lost) this.focus=null;
      if(lost.anchor.soundEvent && !lost.playedClaim) this.onMissedCue?.(lost.anchor.soundEvent.name,lost.anchor);
    }
    return cast;
  }
  advance(seconds, play) {
    if (seconds<=0) return;
    // Walk shared boundaries so a late render still dispatches each crossed
    // contact in order. No cast can suspend another cast or the world clock.
    let frames=seconds*60;
    while(frames>1e-7 && this.casts.length) {
      let step=frames;
      for(const c of this.casts) {
        if(c.ending && c.frame>=c.ending.quiet) continue; // Its remaining time comes from the action.
        const [impact,release]=c.score.phases.Impact;
        const boundary=c.frame<impact ? impact : c.frame<release ? release : c.score.end;
        step=Math.min(step,(boundary-c.frame)/(c.frame<impact ? c.windRate : 1));
      }
      for(const c of this.casts) {
        c.frame=c.frame<c.score.wind ? Math.min(c.score.wind,c.frame+step*c.windRate) : c.frame+step;
        if(c.ending && c.frame>=c.ending.quiet) c.frame=c.ending.frame();
        // Timestamp subtraction can leave 9.999999999999998 at a frame-10
        // contact. Snap roundoff only; keep genuine subframes while advancing.
        const nearest=Math.round(c.frame);
        if(Math.abs(c.frame-nearest)<1e-9) c.frame=nearest;
        c.state=sample(c.score,c.frame);
        cuesBetween(c.score,c.last,c.frame,cue=>{
          if(play) { play(cue,c.anchor); if(cue===c.anchor.soundEvent?.name) c.playedClaim=true; }
        });
        c.last=c.frame;
      }
      frames-=step;
      this.casts=this.casts.filter(c=>c.frame<c.score.end);
    }
    this.poses.clear(); this.focus=lensOwner(this.casts);
    for(const c of this.casts) {
      const v=c.state.channels;
      if(c.anchor.actor && ('animation' in v || 'movement' in v)) this.poses.set(c.anchor.actor,v);
    }
  }
}

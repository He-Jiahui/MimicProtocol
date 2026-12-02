import { sample } from '../vfx/score.js';
import { strikeScore } from '../sim/presentation-cues.js';
import { scores, pickupFrames } from '../vfx/library.js';
import { Transport, focusWeight } from '../vfx/transport.js';
import { ScoreAudio } from './score-audio.js';
import { threatSound } from './threat-sound.js';

function windScore(e) {
  if(e.pending==='charge') return 'brute.charge';
  return strikeScore[e.kind] || {mote:'mote.beam',coilwick:'coilwick.arc',rimepump:'rimepump.shot',spindle:'spindle.field',bellows:'bellows.drop'}[e.kind];
}
function scoreAnchor(raid,actor,point,segments) {
  const {x,z}=point, fy=point.ay??point.fy??raid.world.floorAt(x,z);
  return {actor,x,z,fy,face:(point.half ? point.angle : null)??point.face??actor?.face??0,segments};
}
export class LiveScores {
  constructor() { this.transport=new Transport(); this.voice=new ScoreAudio(); }
  clear(scene,audio) {
    if (this.transport.casts.length) this.transport.clear();
    scene.scoreView=null; this.voice.update(audio,null);
  }
  bind(raid) {
    if(this.raid) {this.raid.onPresentation=null; this.raid.onVfxWarning=null;}
    this.raid=raid; this.transport.clear(); this.claimed=new WeakSet();
    this.warnings=new WeakMap(); this.pending=new Map();
    // Areas already have a common clock. Other actions supply the remaining
    // time on their real timer (zero when cancelled), never a second countdown.
    raid.onVfxWarning=(id,actor,key,at=key,remaining)=>{
      if(!scores[id])return;
      this.warnings.set(key,{id,actor,at});
      if(remaining)this.pending.set(key,{remaining,world:raid.world});
    };
    raid.onPresentation=(id,actor,point=actor,segments,events,warning=point)=>{
      const score=scores[id];
      if(!score || !point || Math.hypot(raid.player.x-point.x,raid.player.z-point.z)>38) return;
      const anchor=scoreAnchor(raid,actor,point,segments);
      if(id==='deploySentry') {
        anchor.halfArc=point.shot.halfArc;
        const ring=events?.find(e=>e.t==='ring' && e.x===point.x && e.z===point.z);
        if(ring) this.claimed.add(ring);
      }
      if(id==='markerGrenade') {
        const burst=events?.find(e=>e.t==='explode');
        if(burst) this.claimed.add(burst);
      }
      if(score.slot==='S' && actor?.dash) anchor.face=Math.atan2(actor.dash.vz,actor.dash.vx);
      // Retain original simulation events (HUD, captions, hit logic). A score
      // which owns their sound/beam submits those two render bindings only once.
      for(const e of segments || []) this.claimed.add(e);
      const sound=events?.find(e=>e?.t==='sfx' && e.name===score.sound);
      if(sound) {
        // These three muzzle voices share a 35 ms mixer limiter. Leave every
        // actual round on its firing tick, even under another score's hold.
        if(id==='burstRifle') anchor.nativeCue=sound.name;
        else { this.claimed.add(sound); anchor.soundEvent=sound; }
      }
      // A marked attack spent its breath on the real warning, including its
      // configured warning-length multiplier. Only a committed release can hit.
      const marked=this.warnings.get(warning)?.id===id;
      const prepared=marked || (actor?.windupMax>0 && (id===windScore(actor) || id==='brute.charge'));
      if(marked) { this.warnings.delete(warning); this.pending.delete(warning); }
      this.transport.start(score,anchor,pickupFrames(score),prepared || id==='markerGrenade' ? score.wind-1 : 0);

    };
  }
  windups(raid) {
    const preview=[];
    const add=(id, actor, at, remaining)=>{
      const score=scores[id]; if(!score || remaining<=0 || remaining*60>score.wind || Math.hypot(at.x-raid.player.x,at.z-raid.player.z)>38)return;
      const state=sample(score,score.wind-remaining*60);
      preview.push({score,state,anchor:scoreAnchor(raid,actor,at)});
    };
    const marked=(key,remaining)=>{const w=this.warnings.get(key);if(w)add(w.id,w.actor,w.at,remaining);};
    for(const area of raid.areas) marked(area,area.life-area.t);
    for(const [key,clock] of this.pending) {
      const remaining=clock.world===raid.world ? clock.remaining() : 0;
      if(remaining>0) marked(key,remaining);
      else this.pending.delete(key);
    }
    for(const e of raid.enemies) if(!e.dead && e.windupT>0) add(windScore(e),e,e.arcMark??(e.kind==='spindle'?e.dropMark:null)??e,e.windupT);
    return preview;
  }
  draw(scene,renderer,raid,input,dt,aspect,audio,settings) {
    const t=this.transport, distance=a=>Math.hypot(a.x-raid.player.x,a.z-raid.player.z);
    const {dt:visualDt,repeat}=t.advance(dt,(cue,a)=>{
      // Keep spatial cues at their original source, including a relay or a
      // weapon at the caster while the corresponding VFX is at the target.
      if(a.nativeCue===cue) return;
      const event=a.soundEvent;
      const d=event ? (event.x===undefined ? 0 : distance(event)) : distance(a);
      const pan=event && scene.cam ? threatSound(event,raid.player,scene.cam)?.pan : undefined;
      audio.play(cue,d,pan);
    },settings.hitStop!==false);
    if(!repeat){
      const prep=this.windups(raid);
      let focus=t.focus;
      for(const warning of prep) if(!focus || focusWeight(warning)>focusWeight(focus)) focus=warning;
      scene.scoreView=prep.length ? { casts:[...prep,...t.casts],focus,poses:new Map([...prep.map(c=>[c.anchor.actor,c.state.channels]),...t.poses]) } : t;
    }
    // The continuous voice follows the same foreground as the lens, including
    // cancellable warnings. Only the committed transport fires impact cues.
    const focus=scene.scoreView?.focus;
    this.voice.update(audio,dt>0?focus:null,focus?distance(focus.anchor):0);
    // Keep the submitted impact picture, including actors, camera, weather and
    // shader clocks. The fixed-step raid, input, HUD and audio continue outside it.
    if(!repeat) renderer.render(scene.build(raid,input,visualDt,aspect));
  }
}

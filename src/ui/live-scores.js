import { sample } from '../vfx/score.js';
import { strikeScore } from '../sim/presentation-cues.js';
import { scores } from '../vfx/library.js';
import { Transport } from '../vfx/transport.js';
import { ScoreAudio } from './score-audio.js';

function windScore(e) {
  if(e.pending==='charge') return 'brute.charge';
  return strikeScore[e.kind] || {mote:'mote.beam',coilwick:'coilwick.arc',rimepump:'rimepump.shot',spindle:'spindle.field',bellows:'bellows.drop'}[e.kind];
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
    this.warnings=new WeakMap();
    raid.onVfxWarning=(id,actor,area)=>{if(scores[id])this.warnings.set(area,{id,actor});};
    raid.onPresentation=(id,actor,point=actor,segments,events)=>{
      const score=scores[id];
      if(!score || !point || Math.hypot(raid.player.x-point.x,raid.player.z-point.z)>38) return;
      const {x,z}=point, fy=point.ay??point.fy??raid.world.floorAt(x,z);
      const anchor={actor,x,z,fy,face:(point.half ? point.angle : null)??actor?.face??0,segments};
      // Retain original simulation events (HUD, captions, hit logic). A score
      // which owns their sound/beam submits those two render bindings only once.
      for(const e of events || []) if ((e.t==='sfx' && e.name===score.sound) || segments?.includes(e)) this.claimed.add(e);
      // A marked attack spent its breath on the real warning, including its
      // configured warning-length multiplier. Only a committed release can hit.
      const prepared=this.warnings.has(point) || (actor?.windupMax>0 && (id===windScore(actor) || id==='brute.charge'));
      this.transport.start(score,anchor,score.livePickup,prepared ? score.wind-1 : 0);

    };
  }
  windups(raid) {
    const preview=[];
    const add=(id, actor, at, remaining)=>{
      const score=scores[id]; if(!score || remaining<=0 || remaining*60>score.wind || Math.hypot(at.x-raid.player.x,at.z-raid.player.z)>38)return;
      const state=sample(score,score.wind-remaining*60);
      preview.push({score,state,anchor:{actor,x:at.x,z:at.z,fy:at.ay??at.fy??raid.world.floorAt(at.x,at.z),face:actor?.face??0}});
    };
    for(const area of raid.areas) {const w=this.warnings.get(area);if(w)add(w.id,w.actor,area,area.life-area.t);}
    for(const e of raid.enemies) if(!e.dead && e.windupT>0) add(windScore(e),e,e,e.windupT);
    return preview;
  }
  draw(scene,renderer,raid,input,dt,aspect,audio,settings) {
    const t=this.transport, distance=a=>Math.hypot(a.x-raid.player.x,a.z-raid.player.z);
    const {dt:visualDt,repeat}=t.advance(dt,(cue,a)=>audio.play(cue,distance(a)),settings.hitStop!==false);
    const focus=t.focus;
    if(!repeat){
      const prep=this.windups(raid);
      scene.scoreView=prep.length ? { casts:[...prep,...t.casts],focus:focus??prep[0],poses:new Map([...prep.map(c=>[c.anchor.actor,c.state.channels]),...t.poses]) } : t;
    }
    this.voice.update(audio,dt>0?focus:null,focus?distance(focus.anchor):0);
    // Keep the submitted impact picture, including actors, camera, weather and
    // shader clocks. The fixed-step raid, input, HUD and audio continue outside it.
    if(!repeat) renderer.render(scene.build(raid,input,visualDt,aspect));
  }
}

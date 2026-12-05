import { sample, startOf } from '../vfx/score.js';
import { strikeScore } from '../sim/presentation-cues.js';
import { scores, pickupFrames } from '../vfx/library.js';
import { Transport, lensOwner, voiceWeight } from '../vfx/transport.js';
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
// The opening stays on its authored clock and footprint. After its last clip,
// only this particular channel can supply the final pose and smoke.
function bindChannelEnding(cast,raid,actor) {
  const {score,anchor}=cast, barrage=score.id==='barrage', key=barrage?'channel':'storm';
  const action=actor?.[key], world=raid.world;
  const dust=score.tracks.find(t=>t.channel==='dust' && startOf(score,t)+t.length===score.end);
  if(!dust) return;
  const close=startOf(score,dust);
  const quiet=Math.max(...score.tracks.filter(t=>startOf(score,t)<close).map(t=>startOf(score,t)+t.length));
  cast.ending={quiet, frame() {
    if(!action || actor[key]!==action || (barrage && action.kind!=='barrage') || raid.world!==world || raid.over) return score.end;
    const left=barrage ? action.t : action.end-raid.time;
    const frame=Math.max(quiet,score.end-left*score.fps);
    if(frame>=close-1e-9) {
      anchor.x=actor.x; anchor.z=actor.z; anchor.fy=raid.bodyY(actor); anchor.face=actor.face;
    }
    return Math.min(frame,score.end);
  }};
}
// A projectile can land after the press; a close-range strike can precede the
// score callback. At emission the simulation still exposes the exact delivery
// origin. After the frame drains the hitmark alone no longer identifies a cast.
function markRank(raid, score, mark, events) {
  if(mark.t!=='hitmark' || (mark.source!==score.name && mark.source!==score.id)) return 0;
  const kill=mark.kill && events.find(e=>e.t==='kill' && e.body?.id===mark.id && e.elite);
  if(kill) return ['matron','regent'].includes(kill.body.kind) ? 4 : 3;
  if(score.rank===1 && (mark.crit || raid.enemies?.find(e=>e.id===mark.id)?.elite)) return 2;
  return score.rank;
}
function observeContacts(raid) {
  const deliveries=[new WeakMap(),new WeakMap()];
  function receipt(origin,copy) {
    const lane=deliveries[copy ? 1 : 0];
    if(!lane.has(origin)) lane.set(origin,{rank:0});
    return lane.get(origin);
  }
  // Tap the presentation stream only while bound. Forward the original event once,
  // with the same receiver and return value; do not instrument combat or retain victims.
  const emit=raid.emit, own=Object.hasOwn(raid,'emit');
  function observed(event) {
    const result=emit.call(this,event);
    if(event.t==='hitmark' && this.origin?.kind==='skill') {
      const score=scores[this.origin.behavior];
      if(score) {
        const rank=markRank(this,score,event,this.events);
        if(rank) {
          const hit=receipt(this.origin,this.originCopy);
          hit.rank=Math.max(hit.rank,rank);
        }
      }
    }
    return result;
  }
  if(emit) raid.emit=observed;
  return {receipt, detach() {
    if(raid.emit===observed) { if(own) raid.emit=emit; else delete raid.emit; }
  }};
}
const placements={deploySentry:'sentry',patternDouble:'double',datumStake:'stake',fuseTack:'trap',witherCloud:'cloud'};
function confirmation(contacts,raid,score,point,events,dash) {
  // Hostiles submit committed releases; their cancellable intake is separate.
  if(score.template==='B') return score;
  const attack=score.id==='threeStrike.finisher' ? scores.threeStrike : score;
  const origin=raid.origin;
  const sameAction=origin?.kind==='skill' && origin.behavior===attack.id;
  const hit=sameAction ? contacts.receipt(origin,raid.originCopy) : {rank:0};
  // Some presentation callers have only a scoped event slice. Never consult a
  // different delivery or the undifferentiated hitmarks in the raid's frame.
  if(!origin) for(const e of events || []) hit.rank=Math.max(hit.rank,markRank(raid,attack,e,events));
  const kind=placements[score.id];
  const placed=kind && point.kind===kind && (raid.areas?.includes(point) || raid.summons?.includes(point));
  const infected=score.id==='plagueBurst' && point.st?.plagueT>0 && raid.enemies.includes(point);
  const delivery=placed ? point : infected ? point.st.plagueDelivery : null;
  if(sameAction && delivery?.origin===origin && !!delivery.copy===!!raid.originCopy) hit.rank=Math.max(hit.rank,score.rank);
  return dash ? {get rank() { return Math.max(hit.rank,dash.runeMoved ? score.rank : 0); }} : hit;
}
export class LiveScores {
  constructor() {
    this.transport=new Transport((cue,a)=>{
      // Before native dispatch, return this exact event to its ordinary owner.
      // If its frame already drained, use the same spatial path as a score cue.
      if(this.raid.events?.includes(a.soundEvent)) this.claimed.delete(a.soundEvent);
      else this.playCue?.(cue,a);
    });
    this.voice=new ScoreAudio();
  }
  clear(scene,audio) {
    if (this.transport.casts.length) this.transport.clear();
    scene.scoreView=null; this.voice.update(audio,null);
  }
  bind(raid) {
    if(this.raid) {this.contacts.detach(); this.raid.onPresentation=null; this.raid.onVfxWarning=null;}
    this.raid=raid; this.contacts=observeContacts(raid); this.playCue=null; this.transport.clear(); this.claimed=new WeakSet();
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
      if(raid.choice || !score || !point || Math.hypot(raid.player.x-point.x,raid.player.z-point.z)>38) return;
      const anchor=scoreAnchor(raid,actor,point,segments);
      if(id==='boss.defeat' || id==='elite.defeat' || id==='operator.fall') {
        // Death is already confirmed. Its native voice must survive a same-frame draft.
        anchor.nativeCue=score.sound;
        this.transport.start(score,anchor,score.wind,score.wind);
        return;
      }
      if(id==='deploySentry') {
        anchor.halfArc=point.shot.halfArc;
        const ring=events?.find(e=>e.t==='ring' && e.x===point.x && e.z===point.z);
        if(ring) this.claimed.add(ring);
      }
      if(id==='markerGrenade') {
        const burst=events?.find(e=>e.t==='explode');
        if(burst) this.claimed.add(burst);
      }
      const dash=score.slot==='S' && actor?.dash;
      if(dash) anchor.face=Math.atan2(dash.vz,dash.vx);
      // Retain original simulation events (HUD, captions, hit logic). A score
      // which owns their sound/beam submits those two render bindings only once.
      for(const e of segments || []) this.claimed.add(e);
      const sound=events?.find(e=>e?.t==='sfx' && e.name===score.sound);
      if(sound) {
        // These three muzzle voices share a 35 ms mixer limiter. Leave every
        // actual round on its firing tick, even when another score overlaps.
        if(id==='burstRifle') anchor.nativeCue=sound.name;
        else { this.claimed.add(sound); anchor.soundEvent=sound; }
      }
      // A marked attack spent its breath on the real warning, including its
      // configured warning-length multiplier. Only a committed release can hit.
      const marked=this.warnings.get(warning)?.id===id;
      const prepared=marked || (actor?.windupMax>0 && (id===windScore(actor) || id==='brute.charge'));
      if(marked) { this.warnings.delete(warning); this.pending.delete(warning); }
      const cast=this.transport.start(score,anchor,pickupFrames(score),prepared || id==='markerGrenade' ? score.wind-1 : 0,
        confirmation(this.contacts,raid,score,point,events,dash && dash.origin===raid.origin && raid.origin?.behavior===id ? dash : null));
      if(id==='barrage' || id==='shearwake') bindChannelEnding(cast,raid,actor);
    };
  }
  windups(raid) {
    const preview=[];
    const add=(id, actor, at, remaining)=>{
      const score=scores[id]; if(!score || remaining<=0 || remaining*60>score.wind || Math.hypot(at.x-raid.player.x,at.z-raid.player.z)>38)return;
      const state=sample(score,score.wind-remaining*60);
      preview.push({score,rank:score.rank,preview:true,state,anchor:scoreAnchor(raid,actor,at)});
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
  draw(scene,renderer,raid,input,dt,aspect,audio) {
    const t=this.transport, distance=a=>Math.hypot(a.x-raid.player.x,a.z-raid.player.z);
    this.playCue=(cue,a)=>{
      // Keep spatial cues at their original source, including a relay or a
      // weapon at the caster while the corresponding VFX is at the target.
      if(a.nativeCue===cue) return;
      const event=a.soundEvent;
      const d=event ? (event.x===undefined ? 0 : distance(event)) : distance(a);
      const pan=event && scene.cam ? threatSound(event,raid.player,scene.cam)?.pan : undefined;
      audio.play(cue,d,pan);
    };
    // A reward can open during the simulation step, before the HUD shows its panel.
    // Give unheard native cues back to their dispatch path before dropping the picture.
    if(raid.choice) {
      for(const c of t.casts) if(c.anchor.soundEvent && !c.playedClaim) t.onMissedCue(c.anchor.soundEvent.name,c.anchor);
      this.clear(scene,audio);
      renderer.render(scene.build(raid,input,dt,aspect));
      return;
    }
    t.advance(dt,this.playCue);
    const prep=this.windups(raid);
    if(prep.length) {
      const casts=[...prep,...t.casts];
      scene.scoreView={casts,focus:lensOwner(casts),poses:new Map([...prep.map(c=>[c.anchor.actor,c.state.channels]),...t.poses])};
    } else scene.scoreView=t;
    // One continuous intake, independent of the lens. Use the loudest warning
    // at the listener; its native call, floor shape and bearing remain separate.
    let voice=null, strongest=-Infinity, loudest=0;
    for(const c of t.casts) {
      const weight=voiceWeight(c);
      if(weight>=strongest) { voice=c; strongest=weight; }
    }
    for(const c of prep) {
      const level=(c.state.channels.rumble||0)/(1+distance(c.anchor)**2/500);
      if(level>loudest) { voice=c; loudest=level; }
    }
    this.voice.update(audio,dt>0?voice:null,voice?distance(voice.anchor):0);
    renderer.render(scene.build(raid,input,dt,aspect));
  }
}

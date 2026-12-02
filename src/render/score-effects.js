import { CAST } from './cast-shapes.js';
import { FX } from './field-events.js';
import { drawBeamCast, drawRelease } from './skill-effects.js';
import { startOf } from '../vfx/score.js';
import { SUMMON_SHOTS } from '../sim/skill-data.js';
import { project } from '../core/math.js';

// Local downburst sleeve. The storm package's WIND_PANEL shader is excluded from
// this integration, so the authored downburst body uses existing card primitives.
function windSleeve(s, x, y, z, radius, height, age, col, gain) {
  for (let tier = 0; tier < 3; tier++)
    for (let i = 0; i < 20; i++) {
      const a = i * Math.PI * 2 / 20 + age * 0.7;
      const h = y + height * (tier + 0.5) / 3;
      const d = radius * (0.55 + 0.22 * tier);
      s.sprite(x + Math.cos(a) * d, h, z + Math.sin(a) * d, radius * 0.28, col[0] * gain, col[1] * gain, col[2] * gain, CAST.fumes, age, a);
    }
}

const TAU = 2*Math.PI;
const directed = new Set(['laser','bolt','thrust','wake','salvo','fan','frostBolt']);
const releases = new Set(['shear','airstrike','ruptureFront','cinder','rupture','rimeNova','siphon','drag','wardBreak','chain','infection','sparkNova']);
// A cast stores a world anchor and bearing. Geometry is analytic so a seek never
// needs yesterday's particle buffer. Only the existing raid effects own hit footprints.
export function drawScore(s, {score, state, anchor}) {
  const {ink:col} = score, {channels:v,clips,visual} = state;
  const body = clips.body?.shape ?? score.body;
  const {x,z,face=0} = anchor, y = anchor.fy ?? s.gy(x,z), r = anchor.radius ?? score.radius;
  const dx = Math.cos(face), dz = Math.sin(face), old = s.by;
  s.by = y;
  const card = (kind,x1,h,z1,size,gain,...params) => s.sprite(x1,h,z1,size,...col.map(c=>c*gain),kind,...params);
  if (v.decal) s.ring(x,z,r*(.64+v.decal*.16),col,v.decal*.85,.96,0,0,0,.055);
  if (v.orbit) {
    // Radius is a position, not opacity. Let a closing rim lose its light as
    // well as its diameter before the half-open recovery clip drops out.
    const orbit=clips.orbit, left=startOf(score,orbit)+orbit.length-state.frame;
    const fade=orbit.phase==='Dissipation' ? Math.min(1,left/Math.min(3,orbit.length))**2 : 1;
    const radius = .22+Math.min(r,3)*v.orbit*.53;
    for (let j=0;j<8;j++) {
      const a = j*TAU/8+visual*.06+(1-v.orbit)**2*3;
      const side = Math.cos(a)*radius, h = 1+Math.sin(a)*radius*.6;
      s.streak(x+dx*.42-dz*side,h,z+dz*.42+dx*side,x+dx*.42-dz*Math.cos(a+.42)*radius,1+Math.sin(a+.42)*radius*.6,z+dz*.42+dx*Math.cos(a+.42)*radius,.055*fade,col,1.7*fade,CAST.flux);
    }
  }
  if (v.body) {
    const gain=v.body, u=1-Math.min(1,gain);
    // The last sliver of a release must reach the material's zero-light endpoint (f=1).
    if (releases.has(body)) drawRelease(s,{x,y:.12,z,col,radius:r,cast:body,seed:.71,angle:face,half:body==='ruptureFront'?.9:0},.09+.91*u);
    else if(body==='downburst') windSleeve(s,x,.1,z,r*.75,2.2,u,col,gain);
    else if (directed.has(body)) {
      const n=body==='salvo'?4:body==='fan'?3:body==='wake'?2:1;
      for(let j=0;j<n;j++) {
        const a=face+(j-(n-1)/2)*.16, h=body==='wake'?.22:1.05;
        const length=(anchor.length ?? r)*(.88+.12*Math.cos(j));
        if(body==='laser' && anchor.segments?.length) {
          for(const e of anchor.segments) {
            s.streak(e.x,e.y-y,e.z,e.x2,e.y2-y,e.z2,e.w*gain,col,2.4*gain,FX.rail);
            drawBeamCast(s,{x0:e.x,y0:e.y-y,z0:e.z,x1:e.x2,y1:e.y2-y,z1:e.z2,col,width:e.w*gain,life:gain,max:1,cast:'laser'});
          }
          break;
        }
        const b={x0:x,y0:h,z0:z,x1:x+Math.cos(a)*length,y1:h+(anchor.rise??.06),z1:z+Math.sin(a)*length,col,width:.10*gain,life:gain,max:1,cast:'laser'};
        s.streak(x,h,z,b.x1,b.y1,b.z1,(body==='laser'?.23:.12)*gain,col,2*gain,body==='frostBolt'?CAST.iceBolt:CAST.facet);
        if(body==='laser') drawBeamCast(s,b);
      }
    } else if (body==='inkStamp' || body==='sentryFoot') {
      // A range preview owns the footprint. Short local teeth show where the
      // shell actually burst or where the post seated, even with the lens off.
      const stamp=body==='inkStamp', teeth=stamp?4:3;
      for(let j=0;j<teeth;j++) {
        const a=face+j*TAU/teeth, side=Math.cos(a), forward=Math.sin(a);
        const inner=r*(stamp ? .13+.32*gain : .28), outer=inner+r*(stamp ? .28 : .46);
        s.streak(x+inner*side,.11,z+inner*forward,x+outer*side,stamp?.11:.31,z+outer*forward,.08*gain,col,1.7*gain,CAST.facet);
      }
    } else if (body==='sentryFan') {
      // Animate by local clip age, not gain: fading stops must not swing shut.
      const tr=clips.body, age=state.frame-startOf(score,tr), opened=1-(1-Math.min(1,age/3))**2;
      const half=anchor.halfArc??SUMMON_SHOTS.sentry.halfArc;
      for(const sign of [-1,1]) {
        const a=face+sign*half*opened;
        s.streak(x,.55,z,x+r*Math.cos(a),.55,z+r*Math.sin(a),.075*gain,col,1.65*gain,CAST.facet);
      }
    } else if (body==='gate' || body==='crown') {
      // The shader takes dark occlusion separately from emitted RGB.
      card(CAST.gate,x,.1,z,r*.69,1.6*gain,gain,body==='gate'?0:1,face,.9+u*.6);
      card(CAST.seal,x,.09,z,r,1.2*gain,u,face);
    } else if (body==='storm') {
      for(let j=0;j<9;j++) {const a=j*TAU/9+visual*.16;
        s.streak(x+r*.76*Math.cos(a-.38),.25,z+r*.76*Math.sin(a-.38),x+r*.78*Math.cos(a),1.2+u,z+r*.78*Math.sin(a),.14,col,1.8*gain,CAST.flux);}
    } else if (body==='pool' || body==='seal') {
      card(body==='pool'?FX.slick:CAST.seal,x,.08,z,r,1.7*gain,u,face);
      card(CAST.fumes,x,.3+u*.4,z,r*.41,gain,u,.4);
    } else if(body==='orb') card(CAST.horizon,x,1.1+u*.35,z,r*.8,1.8*gain,.32*gain);
  }
  if(v.flash) {s.glow(x,.98,z,.67,col,4*v.flash); for(let j=0;j<7;j++) {const a=j*2.4; s.glow(x+.33*Math.cos(a),1+.32*Math.sin(a),z+.3*Math.sin(a*2),.16,col,3*v.flash);}}
  if(v.trail || v.dust) {
    if(v.trail) {
      // Each filament has its own birth and lifetime. The front expands twice
      // as fast as its centre travels; late cohorts keep the whole tail legible.
      const tr=clips.trail, run=state.frame-startOf(score,tr), lane=tr.axis==='bearing' || directed.has(score.body);
      for(let j=0;j<10;j++) {
        const birth=j*(tr.length-tr.life)/9, age=(run-birth)/tr.life;
        if(age<0 || age>=1)continue;
        const u=1-(1-age)**3, a=lane ? face+(j%3-1)*.095 : face+j*2.4;
        const travel=.48*tr.moveRate, growth=.48*tr.scaleRate;
        if(score.body==='laser' && anchor.segments?.length) {
          const e=anchor.segments[Math.floor(j*anchor.segments.length/10)];
          const vx=e.x2-e.x, vy=e.y2-e.y, vz=e.z2-e.z, len=Math.hypot(vx,vy,vz);
          if(!len) continue;
          // Grow along the real clipped ray, even when its floor or bearing
          // differs from the actor. Reserve room for both ends before moving.
          const birth=len*(.12+.75*j/10), core=Math.min(.08,birth/2);
          const space=Math.min(1,(birth-core)/(growth-travel),(len-birth)/travel);
          const head=(birth+u*travel*space)/len, tail=head-(core+u*growth*space)/len;
          s.streak(e.x+vx*tail,e.y-y+vy*tail,e.z+vz*tail,e.x+vx*head,e.y-y+vy*head,e.z+vz*head,
            .06+.04*u,col,2.2*(1-age)*v.trail,CAST.flux);
        } else {
          // The birth position follows the cast footprint; both subsequent
          // rates are metres per unit of eased age, independent of its radius.
          const distance=r*(.12+.52*j/9)+u*travel, spread=lane?Math.sin(j*4.1)*.25:0;
          const tx=x+Math.cos(a)*distance-dz*spread, tz=z+Math.sin(a)*distance+dx*spread, h=.55+(j%3)*.19;
          const size=.08+u*growth;
          s.streak(tx-Math.cos(a)*size,h,tz-Math.sin(a)*size,tx,h,tz,.06+.04*u,col,2.2*(1-age)*v.trail,CAST.flux);
        }
      }
    }
    if(v.dust) {
      const tr=clips.dust, run=state.frame-startOf(score,tr), n=score.template==='A'?8:4;
      for(let j=0;j<n;j++) {
        const birth=j*(tr.length-tr.life)/(n-1), age=(run-birth)/tr.life;
        if(age<0 || age>=1)continue;
        const a=j*2.4,u=1-(1-age)**3,wobble=tr.noise.amp*Math.sin(a+TAU*visual/60*tr.noise.hz);
        const reach=r*(tr.drift==='inward' ? .64-.51*u : .18+.38*u);
        let px=Math.cos(a)*reach, pz=Math.sin(a)*reach, h=.32+.5*u;
        if(tr.drift==='wake') {
          const lateral=Math.sin(a)*r*.12;
          px=-dx*reach-dz*lateral; pz=-dz*reach+dx*lateral; h=.21+.16*u;
        } else if(tr.drift==='ground') h=.12+.05*u;
        else if(tr.drift==='rise') h=.25+1.35*u;
        else if(tr.drift==='fall') h=1.55-1.35*u;
        const grey=.3*col[0]+.55*col[1]+.15*col[2];
        const ink=col.map(c=>(c+(grey-c)*u*.8)*v.dust*.88*(1-age));
        s.sprite(x+px+wobble,h+wobble,z+pz,.3+.48*u,...ink,CAST.fumes,age*.85,a);
      }
    }
  }
  s.by=old;
}

// Lens translation is in CSS pixels, after projection; it never moves the aim ray.
export function writeScorePost(scene, instance) {
  const p=scene.r.post; if(p.length < 44) return;
  p.fill(0,32);
  if(!instance) return;
  const {anchor, state:{channels:v,visual}}=instance;
  const end=anchor.segments?.at(-1);
  const lensPoint=end || (instance.score.body==='laser' ? {x2:anchor.x+Math.cos(anchor.face)*instance.score.radius,y2:(anchor.fy??0)+1,z2:anchor.z+Math.sin(anchor.face)*instance.score.radius} : null);
  if(lensPoint) project(scene.cam.vp,lensPoint.x2,lensPoint.y2,lensPoint.z2,scene.tmp);
  // A distant laser terminus outside the frame cannot be a useful optical centre.
  if(!lensPoint || scene.tmp[2]<=0 || Math.abs(scene.tmp[0])>1 || Math.abs(scene.tmp[1])>1)
    project(scene.cam.vp,anchor.x,(anchor.fy??scene.gy(anchor.x,anchor.z))+1,anchor.z,scene.tmp);
  if(scene.tmp[2]<=0) return;
  const clamp=x=>Math.max(0,Math.min(1,x));
  p[32]=clamp(.5+.5*scene.tmp[0]); p[33]=clamp(.5-.5*scene.tmp[1]);
  p[34]=v.radial||0; p[35]=scene.opts.distort ? v.distortion||0 : 0;
  p[36]=v.blur||0; p[37]=v.color||0; p[38]=scene.opts.steady ? 0 : v.negativeLines||0; p[39]=v.zoom||0;
  const shake=(v.shake||0)*(scene.opts.shake??1), a=visual*2.41;
  p[40]=shake*Math.cos(a)/(scene.r.canvas?.clientWidth||1); p[41]=shake*Math.sin(a)/(scene.r.canvas?.clientHeight||1);
  p[1]+=v.vignette||0; p[5]+=(v.color||0)*.034;
}

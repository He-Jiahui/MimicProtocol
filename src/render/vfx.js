import { BONUS_GRID } from '../ui/raid-bonus-art.js';
import { rangeVertex, rangeFragment } from './skill-range.js';
import { castVertex, castFragment } from './cast-shapes.js';
import { MASK_LAYER, RAID_CARD_LAYER, ART } from './fx-masks.js';
import { FX } from './field-events.js';
export { FX, FieldEffects } from './field-events.js';
// For upstream recipes and their notices see assets/CREDITS.md and assets/fx/licenses/.
// The first parameter pair is age/seed. Jets also carry their direction on the floor;
// crescents carry swing angle/half-width. Scans and tells stay at their authored radius.
export const vfxVertex = /* wgsl */ `
  ${rangeVertex}${castVertex}if ((kind >= ${FX.rail}. && kind <= ${FX.tracer}.) || kind == ${FX.wake}.) {
    let mid = a.xyz+c.xyz*c.w*.5;
    let side = normalize(cross(c.xyz,G.camPos.xyz-mid)+vec3f(.00001));
    wp = a.xyz+c.xyz*c.w*(uv.y*.5+.5)+side*uv.x*a.w;
  } else if (kind == ${FX.reach}.) {
    // One ribbon segment per sprite: radius is a.w, c.zw are the segment bearings.
    let angle = mix(c.z,c.w,uv.x*.5+.5);
    wp = a.xyz + vec3f(cos(angle),0.,sin(angle))*(a.w-(1.-uv.y)*min(.09,a.w*.09));
  } else if (kind == ${FX.frostWall}.) {
    // Ice on a door jamb follows the narrow face from the sill upward.
    wp = a.xyz+vec3f(-c.w*uv.x*.42,uv.y,c.z*uv.x*.42)*a.w;
  } else if (kind == ${FX.scar}.) {
    let normal = normalize(c.xyz);
    let tangent = normalize(cross(select(vec3f(0,1,0), vec3f(1,0,0),abs(normal.y)>.9),normal));
    wp = a.xyz + (tangent*uv.x + cross(normal,tangent)*uv.y)*a.w;
  } else if (kind == ${FX.jet}.) {
    let axis = vec3f(c.z,0.,c.w);
    let side = normalize(cross(axis,G.camPos.xyz-a.xyz)+vec3f(.0001));
    wp = a.xyz + a.w*(axis*(uv.y*.5+.32) + side*uv.x*.39);
  } else if (kind == ${FX.sweep}. || kind == ${FX.scan}. || kind == ${FX.tell}. || kind == ${FX.scorch}. || (kind>=${FX.bloom}. && kind<=${FX.frost}.)) {
    let tilt = select(0., dot(uv,vec2f(-sin(c.z),cos(c.z)))*.31,kind==${FX.sweep}.);
    wp = a.xyz + vec3f(uv.x*a.w,tilt,uv.y*a.w);
  } else if (kind==${FX.hit}.) {
    let dir=vec3f(c.z,0.,c.w);
    let proj=vec2f(dot(dir,G.camRight.xyz),dot(dir,G.camUp.xyz));
    let right=normalize(proj+vec2f(.0001));
    let offset=right*uv.x+vec2f(-right.y,right.x)*uv.y;
    wp=a.xyz+(G.camRight.xyz*offset.x+G.camUp.xyz*offset.y)*a.w;
  } else {
    wp = a.xyz + (G.camRight.xyz*uv.x+G.camUp.xyz*uv.y)*a.w;
  }
`;
export const vfxFragment = /* wgsl */ `
@group(1) @binding(0) var fxMasks: texture_2d_array<f32>;
@group(1) @binding(1) var fxSampler: sampler;
@group(1) @binding(2) var bonusPictures: texture_2d<f32>;
// R = additive light, G = coverage, B = ramp. Opaque packing preserves all three at upload.
fn maskCell(uv:vec2f, cell:f32, layer:i32, footprint:f32) -> vec3f {
  let grid = vec2f(cell % 4., floor(cell / 4.));
  let pixels = f32(textureDimensions(fxMasks).x) * .25;
  let lod = clamp(log2(max(1., footprint * pixels * .5)), 0., max(0., log2(pixels)-3.));
  let pad = exp2(ceil(lod))*.5/pixels;
  let st = clamp(uv*.5+.5,vec2f(pad),vec2f(1.-pad));
  return textureSampleLevel(fxMasks,fxSampler,(grid+st)*.25,layer,lod).rgb;
}
// Static light, coverage and premultiplied tone (ice instead packs material channels).
fn cardArt(uv:vec2f, cell:i32, footprint:f32) -> vec3f {
  return maskCell(vec2f(uv.x,-uv.y), f32(cell), ${RAID_CARD_LAYER}, footprint);
}
fn turnUV(uv:vec2f, angle:f32) -> vec2f {
  let cs=cos(angle); let sn=sin(angle); return vec2f(cs*uv.x-sn*uv.y,sn*uv.x+cs*uv.y);
}
fn fieldColor(kind:f32, uv:vec2f, c:vec4f, ink:vec3f, edgeAA:f32, size:f32, footprint:f32) -> vec4f {
  let r=length(uv); let age=c.x; let seed=c.y;
  let hasArt = textureNumLayers(fxMasks) > ${RAID_CARD_LAYER}u;
  if (kind == ${FX.bonusPickup}.) {
    let side = f32(textureDimensions(bonusPictures).x) / ${BONUS_GRID}.;
    let lod = clamp(log2(max(1., footprint * side * .5)), 0., max(0., log2(side) - 2.));
    let pad = min(.5, exp2(ceil(lod)) * .5 / side);
    let st = clamp(uv * vec2f(.5, -.5) + .5, vec2f(pad), vec2f(1. - pad));
    let rgba = textureSampleLevel(bonusPictures, fxSampler, (c.xy + st) / ${BONUS_GRID}., lod);
    return vec4f(rgba.rgb * rgba.rgb / max(.001, rgba.a), rgba.a);
  }
  ${rangeFragment}
  ${castFragment}
  let hasMasks = textureDimensions(fxMasks).x > 1u;
  let cell=min(15.,floor(clamp(age,0.,1.)*16.));
  let upright = 1.-smoothstep(.45,.97,abs(G.camFwd.y));
  if (hasMasks && (kind==${FX.jet}. || kind==${FX.fire}. || kind==${FX.smoke}. || kind==${FX.hit}. || kind==${FX.collect}. || kind==${FX.splash}. || kind==${FX.muzzleFace}.)) {
    var layer=${MASK_LAYER.muzzle}; var frame=cell; var st=vec2f(uv.x,-uv.y);
    if(kind==${FX.jet}. || kind==${FX.muzzleFace}.) {
      frame=seed*2.+step(.44,age);
      st=select(vec2f(uv.y,-uv.x),vec2f(uv.x*.72-.63,-uv.y),kind==${FX.muzzleFace}.);
    }
    else if(kind==${FX.hit}.) { layer=${MASK_LAYER.hit}; } else if(kind==${FX.fire}.) { layer=${MASK_LAYER.fire}; }
    else if(kind==${FX.smoke}.) { layer=${MASK_LAYER.smoke}; st.x*=select(1.,-1.,fract(seed)>.5); }
    else if(kind==${FX.collect}.) { layer=${MASK_LAYER.collect}; } else { layer=${MASK_LAYER.splash}; }
    let m=maskCell(st,frame,layer,footprint);
    if(kind==${FX.smoke}.) {
      let alpha=m.g*min(.82,max(ink.r,max(ink.g,ink.b))*2.1)*mix(.64,1.,upright);
      return vec4f(ink*(.09+.33*m.b)*alpha,alpha);
    }
    let hot=clamp(m.b+m.r*.6,0.,1.);
    let gain=max(ink.r,max(ink.g,ink.b));
    let white=select(.12,.64,kind==${FX.jet}. || kind==${FX.fire}. || kind==${FX.muzzleFace}.);
    return vec4f(mix(ink,vec3f(gain),white*hot*hot)*(m.r+m.b)*select(1.,upright,kind==${FX.fire}.),0.);
  }
  if(kind==${FX.fleck}.) {
    if(hasArt) { return vec4f(ink*cardArt(uv,${ART.fleck},footprint).g,0.); }
    return vec4f(ink*pow(max(0.,1.-r),2.2),0.);
  }
  if(hasArt && (kind==${FX.flash}. || kind==${FX.vapor}.)) {
    let blast=kind==${FX.flash}.;
    let st=turnUV(uv,seed+age*.34);
    let m=cardArt(st,select(${ART.dust},${ART.blast},blast),footprint);
    let gain=max(ink.r,max(ink.g,ink.b));
    if(blast) {
      let cooling=smoothstep(.15,.88,age);
      let soot=m.g*cooling*(1.-age)*.82;
      return vec4f(mix(ink,vec3f(gain),m.r*.55)*m.g*(1.-cooling)+vec3f(.055,.044,.04)*soot,soot);
    }
    let alpha=m.g*min(.8,gain*1.8);
    return vec4f(ink*(.28+.72*m.r)*m.g,alpha);
  }
  if(hasArt && kind==${FX.scorch}.) {
    let m=cardArt(turnUV(uv,seed),${ART.scorch},footprint);
    let ash=min(1.,m.g*1.8)*(1.-smoothstep(.63,1.,age));
    return vec4f((vec3f(.037,.029,.023)+ink*m.r*exp(-age*23.)*.74)*ash,ash*.86);
  }
  if(hasArt && (kind==${FX.frost}. || kind==${FX.frostWall}.)) {
    let wall=kind==${FX.frostWall}.;
    let st=select(turnUV(uv,seed),uv,wall)*.67;
    let ice=cardArt(st,${ART.ice},footprint);
    let edge=select(r,max(abs(uv.x),(uv.y+.6)*.83),wall);
    let crust=(1.-smoothstep(.48,.93,edge+(ice.g-.5)*.45))*(1.-smoothstep(.63,1.,age));
    let alpha=crust*(.12+.52*ice.g);
    return vec4f(ink*alpha*(.25+.8*ice.r+.25*(1.-ice.b)),alpha);
  }
  if(kind==${FX.scorch}. || kind==${FX.frost}. || kind==${FX.frostWall}.) {
    // Warp on the floor plane. Angle-space noise makes all cracks meet at a spoke.
    let q=uv*4.7+vec2f(seed,seed*.71); let n=fbm(q+vnoise(q*2.));
    let body=(1.-smoothstep(.54,.98,r+(n-.5)*.48))*(1.-smoothstep(.63,1.,age));
    if(kind==${FX.frost}. || kind==${FX.frostWall}.) {
      let height=uv.y*.5+.5;
      let jamb=(1.-smoothstep(.42,.94,height+n*.2))*(1.-smoothstep(.34,1.,abs(uv.x)+height*.35));
      let ice=select(body,jamb,kind==${FX.frostWall}.)*smoothstep(.24,.7,n)*.43;
      let glint=pow(max(0.,sin(G.camPos.w*2.+hash21(floor(q*18.))*85.)),12.)*step(.92,hash21(floor(q*18.)));
      return vec4f(ink*ice*(.15+.58*n+.45*glint),ice);
    }
    let fissure=1.-smoothstep(.009,.036+edgeAA*.3,abs(n-.50));
    let hot=exp(-age*23.)*fissure;
    return vec4f((vec3f(.021,.017,.015)*(.6+n)+ink*hot*.74)*body,body*.74);
  }
  if(kind==${FX.shimmer}.) {
    let rim=pow(max(0.,1.-abs(r-.74)*4.),2.);
    let bar=pow(.5+.5*cos(uv.y*37.-age*16.),4.);
    return vec4f(ink*(rim*.46+bar*.24)*(1.-smoothstep(.52,.97,r)),0.);
  }
  if(kind==${FX.bloom}.) { return vec4f(ink*(exp(-r*r*5.)+.48*exp(-abs(r-.76)*50.))*(1.-smoothstep(.86,1.,r)),0.); }
  if(kind==${FX.slick}.) {
    let q=uv*size; let n=fbm(q*2.+seed); let film=(1.-smoothstep(.86,1.,r))*(.5+.45*n);
    let bub=abs(length(fract(q*1.5)-.5)-(.06+.14*fract(G.camPos.w*.6+hash21(floor(q*1.5)))));
    let lip=step(r,1.)*(1.-smoothstep(.03,.15,(1.-r)*size));
    return vec4f(ink*(film*(.15+.25*(1.-smoothstep(.012,.08,bub)))+.46*lip),film*.47*min(1.,max(ink.r,max(ink.g,ink.b))));
  }
  if ((kind>=${FX.rail}. && kind<=${FX.tracer}.) || kind==${FX.wake}.) {
    let u=uv.y*.5+.5; let travel=u*c.w; let time=G.camPos.w;
    if(kind==${FX.arc}.) {
      if(hasArt) {
        // Fold alternate repeats back at their ends. A narrow spine lands on the traced bodies.
        let repeats=max(1.,round(c.w/3.)); let phase=u*repeats;
        let st=vec2f(uv.x*select(1.,-1.,fract(time*6.5)>.5),1.-abs(fract(phase*.5)*4.-2.));
        let bolt=cardArt(st,${ART.arc},footprint*repeats);
        return vec4f(ink*(bolt.g*1.25+.31*exp(-abs(uv.x)*12.)),0.);
      }
      let phase=floor(time*13.)+dot(c.xyz,vec3f(13.,29.,17.));
      let k=travel*1.6; let jitter=mix(hash21(vec2f(floor(k),phase)),hash21(vec2f(floor(k)+1.,phase)),fract(k))-.5;
      let d=abs(uv.x-jitter*1.38*smoothstep(0.,.08,min(u,1.-u)));
      return vec4f(ink*(exp(-d*23.)+exp(-d*4.)*.35),0.);
    }
    let d=abs(uv.x); let core=exp(-d*11.); let halo=exp(-d*3.6);
    if(kind==${FX.rail}.) {
      let disc=pow(.5+.5*cos(travel*2.3-time*28.),12.)*(1.-d*d);
      return vec4f(ink*(core+.28*halo+.26*disc),0.);
    }
    if(kind==${FX.tether}.) { return vec4f(ink*core*(.34+.63*pow(.5+.5*cos(travel*1.4-time*4.),4.)),0.); }
    let nose=smoothstep(.75,1.,u)*core*.36;
    return vec4f(ink*(core+.17*halo)*mix(select(.40,.04,kind==${FX.wake}.),1.,u),nose);
  }
  if(kind==${FX.reach}.) { return vec4f(ink*(1.-smoothstep(.64,1.,abs(uv.y))),0.); }
  if(!hasMasks && (kind==${FX.collect}. || kind==${FX.splash}. || kind==${FX.muzzleFace}.)) { return vec4f(ink*exp(-r*r*8.),0.); }
  if (kind==${FX.scar}.) {
    // Break the chipped lip with the roughness of the city's CC0 plaster scan. Only a
    // surface mark samples it: dust, bodies, steel sparks and smoke need no texture.
    let grain = select(.5,textureSampleLevel(texNrm,texSmp,uv*.11+fract(c.w),3,2.).b,G.misc.w>.5);
    if(hasArt) {
      let st=uv*select(vec2f(1.),vec2f(.90,1.65),c.w>=1.);
      let debris=cardArt(turnUV(st,fract(c.w)*6.28),${ART.grit},footprint);
      let pit=1.-smoothstep(.16,.38,length(st));
      let lip=debris.g*(.45+.55*grain);
      let chipped=select(select(vec3f(.30,.27,.23),vec3f(.25,.15,.076),c.w>=1.),vec3f(.36,.38,.40),c.w>=2.);
      return vec4f(chipped*lip*(1.-pit)+ink*.38*pit,max(pit,lip));
    }
    let tear = fbm(uv*5.+fract(c.w)*34.);
    let metal = c.w >= 2.;
    let wood = c.w >= 1. && !metal;
    let shape = length(uv*select(vec2f(1.),vec2f(.93,1.9),metal||wood)) + (tear-.5)*.48+(grain-.5)*.18;
    let rim = 1.-smoothstep(.67,.79,shape); let punch = 1.-smoothstep(.30,.48,shape);
    let exposed=select(select(vec3f(.27,.24,.2),vec3f(.20,.12,.06),wood),vec3f(.29,.31,.33),metal);
    return vec4f(mix(exposed*(.36+tear),ink*.38,punch)*rim,rim*.96);
  }
  if (kind==${FX.vapor}. || kind==${FX.flash}. || kind==${FX.fire}. || kind==${FX.smoke}. || kind==${FX.hit}.) {
    let q=uv*3.3+vec2f(seed,-age*2.2);
    let swirl=vec2f(vnoise(q+age),vnoise(q*.85+vec2f(3.1,age)));
    let n=fbm(q+swirl*2.3);
    let billow=r+(n-.49)*.83;
    let body=1.-smoothstep(.44,1.,billow);
    if (kind==${FX.vapor}. || kind==${FX.smoke}.) {
      let cover=clamp(body*(.22+.7*n)*max(ink.r,max(ink.g,ink.b))*1.4,0.,.70);
      return vec4f(ink*body*(.22+.48*n),cover);
    }
    // Hot fissures in a sooty envelope. Coverage attenuates the bright background;
    // the emissive core still adds light. Smoke can therefore read against neon.
    let curl=1.-smoothstep(.015,.17,abs(n-.51));
    let core=clamp((.83-billow)*1.5-age*.88,0.,1.);
    let hot=clamp(curl*(1.-age)*.83+core*.55-age*.38,0.,1.);
    let soot=vec3f(.026,.030,.036)*(.48+n+max(0.,uv.y)*.42);
    let fire=mix(ink*1.25,vec3f(1.75,1.38,.90),core*core)*hot*hot*1.75;
    let cover=body*clamp(.42+age*.62,.0,.89)*(1.-smoothstep(.69,1.,age));
    return vec4f(soot*cover+body*fire,select(cover,0.,kind==${FX.fire}.));
  }
  if (kind==${FX.jet}.) {
    let t=uv.y*.5+.5; let wobble=vnoise(vec2f(t*13.+seed,age*4.))-.5;
    let w=(.11+.68*sin(3.14159*pow(t,.64)))*(1.-t*.68);
    let d=abs(uv.x+wobble*.38*t)/max(.03,w);
    let flame=(1.-smoothstep(.24,1.,d))*(1.-smoothstep(.61,1.,t+wobble*.17));
    return vec4f(mix(ink,vec3f(1.2,1.06,.81)*max(ink.r,max(ink.g,ink.b)),flame*.52)*flame,0.);
  }
  if (kind==${FX.stitch}.) {
    let v=abs(uv); let crossbar=min(max(v.x/.61,v.y/.15),max(v.y/.71,v.x/.15));
    return vec4f(ink*((1.-smoothstep(.64,1.,crossbar))+.21*pow(max(0.,1.-r),2.)),0.);
  }
  let ang=atan2(uv.y,uv.x); let delta=atan2(sin(ang-c.z),cos(ang-c.z));

  if (kind==${FX.sweep}.) {
    let u=(delta/max(.001,c.w)+1.)*.5;
    let head=mix(.32,1.05,min(1.,age*2.8)); let tail=max(0.,head-.82+age*.25);
    let mask=smoothstep(tail-.025,tail+.16,u)*(1.-smoothstep(head-.05,head,u));
    let spine=.72+.17*u; let dr=r-spine; let fibre=sin(dr*130.+ang*4.2)*.14;
    let width=.065+.075*sin(clamp((u-tail)/.75,0.,1.)*3.14159);
    let heat=clamp((u-tail)/.75,0.,1.)*(1.-age);
    let after=exp(-abs(dr+.12)*94.)*smoothstep(.09,.2,head-u);
    let inner=exp(-abs(dr+.04)*68.)*heat;
    return vec4f(mask*(ink*((1.-smoothstep(.0,width,abs(dr)))*(.69+fibre)+after*.52)+mix(ink,vec3f(max(ink.r,ink.g)),.5)*inner),0.);
  }
  if (kind==${FX.scan}.) {
    let back=(1.-r)*size; let aa=max(.035,footprint*size*.55);
    let lead=1.-smoothstep(.045,.12+aa,back);
    let echoes=exp(-abs(back-.56)*5.)*.35+exp(-abs(back-1.18)*4.)*.18;
    let tick=abs(fract(ang/6.2831853*48.+.5)-.5)*6.2831853*size/48.;
    return vec4f(ink*step(0.,back)*(lead*.9+echoes+.65*(1.-smoothstep(.02,.075+aa,tick))*(1.-smoothstep(.29,.46,back))),0.);
  }
  // Warning: the continuous outside line communicates the exact footprint. Inside, interrupted
  // hatching sweeps to the boundary with the cast. A sector never bleeds behind the attacker.
  let sector=select(1.,1.-smoothstep(c.w-.025,c.w,abs(delta)),c.w>0.);
  let depth=(1.-r)*size; let aa=max(.018,footprint*size*.5);
  let boundary=1.-smoothstep(.12,.16+aa,depth);
  if(seed==1.) { return vec4f(ink*sector*step(0.,depth)*boundary,0.); }
  let stripe=smoothstep(.30,.80,sin((uv.x+uv.y)*size*4.8));
  let front=exp(-abs(r-age)*size*5.); let inside=step(0.,depth);
  return vec4f(ink*sector*inside*(boundary+.45*front+.103*stripe*(.4+.6*step(r,age))),0.);
}`;

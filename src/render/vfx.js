// Render-only field effects. All coordinates passed to transient emitters are world metres.
// Sprites share the existing HDR/depth pass. The fragment functions make their own coverage;
// there is no asset download, simulation RNG use or gameplay hit test here.
export const FX = Object.freeze({ vapor: 5, jet: 6, flash: 7, sweep: 8, stitch: 9, scan: 10, tell: 11, scar: 12 });
const TAU = Math.PI * 2;
const duration = { muzzle: .09, blast: .85, slash: .23, heal: .84, strike: .16 };

export class FieldEffects {
  constructor() { this.live = []; this.serial = 0; }
  add(type, x, y, z, col, radius = 1, angle = 0, half = 1) {
    if (this.live.length >= 96) this.live.shift();
    this.live.push({ type, x, y, z, col, radius, angle, half, seed: (++this.serial * 2.39996) % TAU, age: 0 });
  }
  draw(s, dt, raid) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const e = this.live[i], f = e.age / duration[e.type];
      if (f >= 1) { this.live.splice(i, 1); continue; }
      // Sample before advancing, so even a brief muzzle has a first frame on a slow device.
      e.age += dt;
      const { type, x, y, z, col, radius: r, seed, angle, half } = e;
      const put = (kind, xx, yy, zz, size, c, k, a = f, b = seed, d = 0, h = 0) =>
        s.sprite(xx, yy, zz, size, c[0]*k, c[1]*k, c[2]*k, kind, a, b, d, h);
      if (type === 'muzzle') {
        put(FX.jet, x, y, z, .94 - .38*f, col, 3.8*(1-f), f, seed, Math.cos(angle), Math.sin(angle));
        put(FX.vapor, x+.47*Math.cos(angle), y+.08+f*.25, z+.47*Math.sin(angle), .24+.45*f, [.54,.49,.40], .25*(1-f));
      } else if (type === 'blast') {
        // A hot centre, then overlapping, rising lobes. Their edges cool and tear apart at different rates.
        for (let j=0; j<7; j++) {
          const a = j*2.4+seed, reach = j ? (.48+.17*Math.sin(j+seed))*r*Math.sqrt(f) : 0;
          const u = Math.min(1, f*(1+j*.035));
          put(FX.flash, x+Math.cos(a)*reach, y+r*(.02+f*(j%3+1)*.39), z+Math.sin(a)*reach,
            r*(.27+.98*Math.sqrt(u))*(j ? .82 : 1), col, (j ? .88 : 1.22)*(1-u), u, seed+j*2);
        }
      } else if (type === 'slash') {
        put(FX.sweep, x, y, z, r, col, 2.5*(1-f), f, seed, angle, half);
      } else if (type === 'heal') {
        const p = raid.player;
        for (let j=0; j<9; j++) {
          const a=seed+j*2.4+f*1.4, u=(f+j/9)%1, k=Math.sin(Math.PI*u)*(1-f);
          put(FX.stitch,p.x+Math.cos(a)*(.38+.19*u),s.sfy(p.x,p.z,p.fy)+.18+1.9*u,p.z+Math.sin(a)*(.38+.19*u),.10+.07*k,col,2.2*k);
        }
      } else if (type === 'strike') {
        put(FX.flash,x,y,z,r*(.55+.8*f),col,2.7*(1-f),f,seed);
      }
    }
  }
}

// The first parameter pair is age/seed. Jets also carry their direction on the floor;
// crescents carry swing angle/half-width. Scans and tells stay at their authored radius.
export const vfxVertex = /* wgsl */ `
  if (kind == 12.) {
    let normal = normalize(c.xyz);
    let tangent = normalize(cross(select(vec3f(0,1,0), vec3f(1,0,0),abs(normal.y)>.9),normal));
    wp = a.xyz + (tangent*uv.x + cross(normal,tangent)*uv.y)*a.w;
  } else if (kind == 6.) {
    let axis = vec3f(c.z,0.,c.w);
    let side = normalize(cross(axis,G.camPos.xyz-a.xyz)+vec3f(.0001));
    wp = a.xyz + a.w*(axis*(uv.y*.5+.5) + side*uv.x*.39);
  } else if (kind == 8. || kind == 10. || kind == 11.) {
    let tilt = select(0., dot(uv,vec2f(-sin(c.z),cos(c.z)))*.31,kind==8.);
    wp = a.xyz + vec3f(uv.x*a.w,tilt,uv.y*a.w);
  } else {
    wp = a.xyz + (G.camRight.xyz*uv.x+G.camUp.xyz*uv.y)*a.w;
  }
`;
export const vfxFragment = /* wgsl */ `
fn fieldColor(kind:f32, uv:vec2f, c:vec4f, ink:vec3f, edgeAA:f32) -> vec4f {
  let r=length(uv); let age=c.x; let seed=c.y;
  if (kind==12.) {
    // Break the chipped lip with the roughness of the city's CC0 plaster scan. Only a
    // surface mark samples it: dust, bodies, steel sparks and smoke need no texture.
    let grain = select(.5,textureSampleLevel(texNrm,texSmp,uv*.11+fract(c.w),3,2.).b,G.misc.w>.5);
    let tear = fbm(uv*5.+fract(c.w)*34.);
    let metal = c.w >= 2.;
    let wood = c.w >= 1. && !metal;
    let shape = length(uv*select(vec2f(1.),vec2f(.93,1.9),metal||wood)) + (tear-.5)*.48+(grain-.5)*.18;
    let rim = 1.-smoothstep(.67,.79,shape); let punch = 1.-smoothstep(.30,.48,shape);
    let exposed=select(select(vec3f(.27,.24,.2),vec3f(.20,.12,.06),wood),vec3f(.29,.31,.33),metal);
    return vec4f(mix(exposed*(.36+tear),ink*.38,punch)*rim,rim*.96);
  }
  if (kind==5. || kind==7.) {
    let q=uv*3.3+vec2f(seed,-age*2.2);
    let swirl=vec2f(vnoise(q+age),vnoise(q*.85+vec2f(3.1,age)));
    let n=fbm(q+swirl*2.3);
    let billow=r+(n-.49)*.83;
    let body=1.-smoothstep(.44,1.,billow);
    if (kind==5.) {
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
    return vec4f(soot*cover+body*fire,cover);
  }
  if (kind==6.) {
    let t=uv.y*.5+.5; let wobble=vnoise(vec2f(t*13.+seed,age*4.))-.5;
    let w=(.11+.68*sin(3.14159*pow(t,.64)))*(1.-t*.68);
    let d=abs(uv.x+wobble*.38*t)/max(.03,w);
    let flame=(1.-smoothstep(.24,1.,d))*(1.-smoothstep(.61,1.,t+wobble*.17));
    return vec4f(mix(ink,vec3f(1.2,1.06,.81)*max(ink.r,max(ink.g,ink.b)),flame*.52)*flame,0.);
  }
  if (kind==9.) {
    let v=abs(uv); let crossbar=min(max(v.x/.61,v.y/.15),max(v.y/.71,v.x/.15));
    return vec4f(ink*((1.-smoothstep(.64,1.,crossbar))+.21*pow(max(0.,1.-r),2.)),0.);
  }
  let ang=atan2(uv.y,uv.x); let delta=atan2(sin(ang-c.z),cos(ang-c.z));

  if (kind==8.) {
    let u=(delta/max(.001,c.w)+1.)*.5;
    let head=mix(.36,1.05,age); let tail=max(0.,head-.75);
    let mask=smoothstep(tail-.025,tail+.16,u)*(1.-smoothstep(head-.05,head,u));
    let spine=.72+.17*u; let dr=r-spine; let fibre=sin(dr*130.+ang*4.2)*.14;
    let width=.065+.075*sin(clamp((u-tail)/.75,0.,1.)*3.14159);
    return vec4f(ink*mask*((1.-smoothstep(.0,width,abs(dr)))*(.69+fibre)+.82*exp(-abs(dr-.047)*64.)),0.);
  }
  if (kind==10.) {
    let bearing=.5+.5*cos(ang*48.); let dr=r-.963;
    let edge=exp(-abs(dr)*62.); let echo=exp(-abs(r-.89)*90.);
    return vec4f(ink*(edge*(.42+.65*bearing)+echo*smoothstep(.05,.85,bearing)*.42),0.);
  }
  // Warning: the continuous outside line communicates the exact footprint. Inside, interrupted
  // hatching sweeps to the boundary with the cast. A sector never bleeds behind the attacker.
  let sector=select(1.,1.-smoothstep(c.w-.025,c.w,abs(delta)),c.w>0.);
  let boundary=1.-smoothstep(.016,.032+edgeAA,abs(r-.977));
  let stripe=smoothstep(.30,.80,sin((uv.x+uv.y)*36.));
  let front=exp(-abs(r-age*.97)*34.); let inside=1.-smoothstep(.97,1.,r);
  return vec4f(ink*sector*inside*(boundary+.45*front+.103*stripe*(.4+.6*step(r,age))),0.);
}`;

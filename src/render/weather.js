import { windField } from './wind.js';

import { lampHash } from './lamps.js';
import { NIGHT_KEYS } from './nightfall.js';

// The drop field falls 17 m at 26–38 m/s. Use its middle rate for the repeating
// impact clock; cell phase scatters impacts across the period without storing drops.
const FALL_HEIGHT = 17, FALL_SPEED = 32, CELL = .84;
export const DROP_PERIOD = FALL_HEIGHT / FALL_SPEED;
const fract = x => x - Math.floor(x);

export function weatherShare(look, track) {
  return look.dry ? 0 : look.rain * (track.rain / NIGHT_KEYS.at(-1).rain);
}
export function visibleStars(stars, share) {
  const w = Math.min(1, Math.max(0, share));
  return stars * (1 - w*w*(3 - 2*w));
}

// Periodic gradient noise: each corner contributes an odd function under a
// symmetric interpolation kernel, so the integral over a tile is exactly zero.
// Opposite gradients half a tile apart cancel even on a drifting sample grid.
// Diagonal gradients bound each interpolated axis contribution by 1/2.
function mistNoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = x-i, v = z-j;
  const corner = (a,b) => {
    const h = (lampHash((i+a)&7, (j+b)&15)*16777216) ^ ((i+a)&8 ? 3 : 0);
    return (h&1 ? u-a : a-u) + (h&2 ? v-b : b-v);
  };
  const mix = (a,b,t) => a + (b-a)*t*t*(3-2*t);
  return mix(mix(corner(0,0),corner(1,0),u),mix(corner(0,1),corner(1,1),u),v);
}

// CPU mirror of the 48 m and 24 m pockets. Same bearing as windAt.
export function mistHeight(x,z,time) {
  const u = (x-.84*time*1.4)/48, v = (z-.54*time*1.4)/48;
  return 9 * (1 + .35 * (.75*mistNoise(u,v) + .25*mistNoise(2*u+5,2*v+9)));
}

export const mistPockets = /* wgsl */ `
fn mistCorner(cell: vec2i, delta: vec2f) -> f32 {
  let h = u32(lampHash(cell.x & 7, cell.y & 15) * 16777216.0) ^ select(0u, 3u, (cell.x & 8) != 0);
  return dot(delta, select(vec2f(-1.0), vec2f(1.0), (vec2u(h) & vec2u(1,2)) != vec2u(0)));
}
fn mistNoise(p: vec2f) -> f32 {
  let cell = vec2i(floor(p)); let f = fract(p); let t = f*f*(3.0-2.0*f);
  return mix(mix(mistCorner(cell,f), mistCorner(cell+vec2i(1,0),f-vec2f(1,0)),t.x),
             mix(mistCorner(cell+vec2i(0,1),f-vec2f(0,1)), mistCorner(cell+vec2i(1),f-1.0),t.x),t.y);
}
fn mistHeight(p: vec2f) -> f32 {
  let q = (p - vec2f(.84,.54) * (G.camPos.w * 1.4)) / 48.0;
  return MIST_HEIGHT * (1.0 + .35 * mix(mistNoise(q), mistNoise(q*2.0+vec2f(5,9)), .25));
}`;

export function weatherTier(settings, presets) {
  const named = Object.keys(presets).indexOf(settings.preset);
  return named >= 0 ? named : Number.isInteger(settings.tier) && settings.tier >= 0 && settings.tier <= 3 ? settings.tier : 2;
}

// One 24-bit lamp hash per neighbour: jitter x/z, phase and a density rank.
// Medium samples the nearest four centres. Its radius fits inside their support.
export function rainRingSlope(x, z, time, tier, share, slider, shelter) {
  const density = share * Math.min(1,slider) * (1-shelter);
  const out = [0,0];
  if (tier === 0 || density <= 0) return out;
  x /= CELL; z /= CELL;
  const side = tier === 1 ? 2 : 3, bx = Math.floor(x+(side===2?.5:0))-1, bz = Math.floor(z+(side===2?.5:0))-1;
  for (let j=0;j<side;j++) for (let i=0;i<side;i++) {
    const h = lampHash(bx+i,bz+j)*16777216;
    if ((h & 127)/128 >= density) continue;
    const dx=x-(bx+i+.16+.68*((h>>>7)&31)/31), dz=z-(bz+j+.16+.68*((h>>>12)&31)/31);
    const d=Math.hypot(dx,dz), age=fract(time/DROP_PERIOD+(h>>>17)/128);
    const q=(d-(.035+age*(tier===3?.82:.59)))/.068;
    const slope=Math.max(0,1-Math.abs(q))*q*(1-age)*.58/Math.max(.001,d);
    out[0]+=dx*slope; out[1]+=dz*slope;
  }
  return out;
}
export const rainRings = /* wgsl */ `
fn rainRings(p: vec2f, time: f32, shelter: f32) -> vec2f {
  let density = G.weather.y * min(1., G.weather.z) * (1.-shelter);
  if (density <= 0.) { return vec2f(0.); }
  let grid = p / ${CELL};
  let medium = G.weather.x < 1.5;
  let base = vec2i(floor(grid + select(0., .5, medium))) - 1;
  var slope = vec2f(0.);
  for (var j=0; j<3; j++) {
    if (medium && j==2) { break; }
    for (var i=0; i<3; i++) {
      if (medium && i==2) { break; }
      let cell = base + vec2i(i,j);
      let h = u32(lampHash(cell.x,cell.y) * 16777216.);
      if (f32(h & 127u)/128. >= density) { continue; }
      let jitter = vec2f(vec2u((h>>7u)&31u,(h>>12u)&31u))/31.;
      let delta = grid - (vec2f(cell) + .16 + .68*jitter);
      let age = fract(time / ${DROP_PERIOD} + f32(h>>17u)/128.);
      let d = length(delta);
      let q = (d-(.035+age*select(.59,.82,G.weather.x>2.5)))/.068;
      slope += delta/max(.001,d) * (max(0.,1.-abs(q))*q*(1.-age)*.58);
    }
  }
  return slope;
}`;

// The faint fixed fragment ring emits .12 × [1,.35,.5] (~.060 linear luma).
// Split a smaller budget among all four additive primitives, including overlap.
export const SPLASH_CAP = .036;
export function drawRainImpact(scene,x,y,z,age,yaw,scale,tint,near,ring) {
  if (age >= .60) return;
  const f=age/.60, fade=1-f;
  const luma=.2126*tint[0]+.7152*tint[1]+.0722*tint[2];
  const gain=SPLASH_CAP*fade/Math.max(1,luma);
  if (ring) scene.ring(x,z,(.035+.15*f)*scale,tint,gain*.4,.80,0,0,0,y+.017);
  if (near) for (let j=0;j<3;j++) {
    const a=yaw+j*2.24, r=(.016+f*(.08+j*.025))*scale;
    scene.glow(x+Math.cos(a)*r,y+.018+(.19+j*.04)*f*(1-f)*scale,z+Math.sin(a)*r,
      (.022+j*.004)*scale,tint,gain*.20);
  }
}

const QUIET = Object.freeze({env:0, bearing:0, dist:0, seed:0, thunderAt:null});
const OUTER_RING = 3600;
export const thunderDelay = dist => .4 + 2.6 * Math.min(1, Math.max(0, dist/OUTER_RING-1));

// A renewal process with a 45 s refractory period and a 25 s exponential tail.
// Thinning candidates (rather than rescaling time) keeps the same minimum gap
// even as the nightfall track changes share. No simulation RNG is consumed.
export function storm(time, seed, look, share, steady, cutscene) {
  if (!Number.isFinite(time) || time < 20 || steady || cutscene || look.dry || !(look.rain >= .6 && share > 0)) return QUIET;
  const wait = i => -25 * Math.log1p(-lampHash(seed,i*2));
  let i=0, start=20+wait(0);
  while (start<=time) {
    const age=time-start;
    if (age<=3.25) {
      const id=lampHash(seed,i*2+1)*16777216;
      if (lampHash(id,1)>=share) break;
      const dist=OUTER_RING*(1.001+.999*lampHash(id,2));
      const spacing=.37+.09*lampHash(id,3), count=2+(id%2);
      const pulse=Math.floor(age/spacing), u=age-pulse*spacing;
      const env=pulse<count ? Math.max(0,Math.min(u/.05,1-(u-.05)/.15))*(1-.22*pulse) : 0;
      return {env, bearing:(lampHash(id,4)*2-1)*50*Math.PI/180, dist, seed:id, thunderAt:start+thunderDelay(dist)};
    }
    start+=45+wait(++i);
  }
  return QUIET;
}

// Intersect the onset heading with the distant ring once. Turning between
// pulses must not drag the bolt across the sky or move its highlight.
export function stormAnchor(c, size, event) {
  const a=Math.atan2(c.fwd[2],c.fwd[0])+event.bearing, x=Math.cos(a), z=Math.sin(a);
  const ox=c.ex-size/2, oz=c.ez-size/2, b=ox*x+oz*z;
  const t=-b+Math.sqrt(Math.max(0,b*b-ox*ox-oz*oz+event.dist**2));
  return {x:c.ex+x*t, z:c.ez+z*t};
}

const TILE = 70, DROP_BASE = [.16,.20,.26], SCATTER = .16;
export function dropField(c, x, z, size, count) {
  if (c.shoulder) {
    const [dx,,dz] = c.fwd, scale = 18 / (Math.hypot(dx,dz) || 1);
    x = c.ex + dx*scale; z = c.ez + dz*scale;
  }
  const bound = v => Math.max(-TILE, Math.min(size+TILE, v));
  return [bound(x), bound(z), count, c.shoulder ? .2 : 0];
}

// CPU mirror of dropColour. Frame lights are already in priority order.
export function litDrop([x,y,z], eye, lights, tier) {
  const rgb = [...DROP_BASE], limit = tier === 1 ? 2 : 4;
  if (!tier) return rgb;
  const vx=x-eye[0], vy=y-eye[1], vz=z-eye[2], view=Math.hypot(vx,vy,vz);
  let used=0;
  for (const l of lights) {
    const dx=l[0]-x, dy=l[1]-y, dz=l[2]-z, d=Math.hypot(dx,dy,dz);
    if (d>=l[3] || l[7]<=0) continue;
    const alignment = d*view ? Math.max(0,(dx*vx+dy*vy+dz*vz)/(d*view)) : 1;
    const gain = SCATTER*l[7]*(1-d/l[3])**2*(1+alignment**2);
    for (let k=0;k<3;k++) rgb[k] = Math.min(3*DROP_BASE[k], rgb[k]+Math.max(0,l[4+k])*gain);
    if (++used===limit) break;
  }
  return rgb;
}

export const rainStages = windField + /* wgsl */ `
struct RainOut { @builtin(position) pos:vec4f, @location(0) uv:vec2f, @location(1) world:vec3f }
@vertex fn vs(@builtin(vertex_index) vi:u32,@builtin(instance_index) drop:u32) -> RainOut {
  let corners=array<vec2f,6>(vec2f(-1,0),vec2f(1,0),vec2f(-1,1),vec2f(-1,1),vec2f(1,0),vec2f(1,1));
  let uv=corners[vi]; let i=f32(drop);
  let close = i < floor(G.dropField.z * G.dropField.w);
  // Wrap a second, eye-height volume three metres ahead. Its seeds stay
  // world-locked between wraps instead of turning with the camera.
  let tile = select(${TILE}., 7., close);
  let centre = select(G.dropField.xy, mix(G.camPos.xz,G.dropField.xy,1./6.), close);
  let seed=vec2f(hash21(vec2f(i,1)),hash21(vec2f(i,2)))*tile;
  let base=seed+tile*round((centre-seed)/tile);
  let v=hash21(vec2f(i,3)); let time=G.camPos.w;
  let height=select(${FALL_HEIGHT}.,6.,close);
  let fall=height*fract(time*(${FALL_SPEED-6}.+12.*v)/height+v);
  let wind=windAt(base,v*6.28).push*.29;
  var xz=base+wind*fall;
  if (close) { xz += tile*round((centre-xz)/tile); }
  let head=vec3f(xz.x,select(G.focus.y+${FALL_HEIGHT}.,G.camPos.y+3.,close)-fall,xz.y);
  let tail=vec3f(-wind.x,1.,-wind.y)*(.68+.40*v);
  let side=normalize(cross(tail,G.camPos.xyz-head)+vec3f(.0001));
  var p=head+tail*uv.y+side*uv.x*.024;
  // The main tile also overlaps the eye. Cap both sources of nearby rain.
  if (close || (G.dropField.w>0. && distance(head,G.camPos.xyz)<6.)) {
    // Keep all corners at head depth; camFwd.w gives metres per pixel at unit depth.
    let pixel=max(0.,dot(head-G.camPos.xyz,G.camFwd.xyz))*G.camFwd.w;
    let along=normalize(vec2f(dot(tail,G.camRight.xyz),dot(tail,G.camUp.xyz))+vec2f(.00001));
    let offset=along*uv.y*min(.24,40.*pixel)+vec2f(along.y,-along.x)*uv.x*min(.012,1.5*pixel);
    p=head+G.camRight.xyz*offset.x+G.camUp.xyz*offset.y;
  }
  return RainOut(G.viewProj*vec4f(p,1.),uv,p);
}
fn dropColour(p:vec3f) -> vec3f {
  let base=vec3f(${DROP_BASE.join(',')});
  if (G.weather.x<1.) { return base; }
  let limit=select(4u,2u,G.weather.x<2.);
  let view=p-G.camPos.xyz;
  var colour=base;
  var used=0u;
  for (var i=0u; i<u32(G.misc.x); i++) {
    let l=G.lights[i];
    let delta=l.pos.xyz-p;
    let d2=dot(delta,delta);
    if (d2>=l.pos.w*l.pos.w || l.col.a<=0.) { continue; }
    let fade=1.-sqrt(d2)/l.pos.w;
    let span=d2*dot(view,view);
    let alignment=select(1.,max(0.,dot(delta,view))*inverseSqrt(max(span,1e-20)),span>0.);
    colour+=max(l.col.rgb,vec3f(0.))*(${SCATTER}*l.col.a*fade*fade*(1.+alignment*alignment));
    used++;
    if (used==limit) { break; }
  }
  return min(colour,3.*base);
}
@fragment fn fs(in:RainOut) -> @location(0) vec4f {
  // Read the nearest cover texel: interpolating the packed storey number creates false holes.
  let sz=textureDimensions(coverTex); let xy=clamp(vec2i(in.world.xz/G.world.x*vec2f(sz)),vec2i(0),vec2i(sz)-1);
  let c=textureLoad(coverTex,xy,0).rg; let h=round(c.g*255.);
  let roof=select(h*.1,(h-235.)*5.,h>240.);
  if((c.r>=.5 && in.world.y<=roof+.03) || in.world.y<floorCell(in.world.xz).x) { discard; }
  let uv=clamp(in.uv,vec2f(-1.,0.),vec2f(1.)); // MSAA may extrapolate at an edge
  // Feather both ends of the exposure so short glints taper instead of
  // putting a bright horizontal edge across fine reflected detail.
  let k=(1.-abs(uv.x))*(1.-uv.y*.85)*smoothstep(0.,.22,uv.y)*(1.-smoothstep(.76,1.,uv.y));
  return vec4f(dropColour(in.world)*k,0.);
}`;

// The cold store already publishes its dock landing and street entrance. Put ice at
// the sill and both jambs, not across the rest of the building or district.
export function coldStore(s, place, fx) {
  const d=place.upper, dx=d.x-place.x, dz=d.z-place.z;
  const nx=Math.abs(dx)>Math.abs(dz)?Math.sign(dx):0, nz=nx?0:Math.sign(dz);
  for(const side of [-1,1]) {
    const x=d.x+nx*1.88-nz*side*1.57, z=d.z+nz*1.88+nx*side*1.57;
    s.sprite(x,d.y+.05,z,1.32,.48,.70,.77,fx.frost,.28,side+3);
    s.sprite(x,d.y+.68,z,.74,.44,.66,.75,fx.frostWall,.24,side+3,nx,nz);
  }
}

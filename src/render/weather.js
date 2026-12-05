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

// Presentation tuning: one distant sheet of light about once a minute. No flash at boot.
export function stormLight(time, rain, steady, indoors) {
  if (indoors || steady || rain < .6) return 0;
  const cycle=Math.floor(time/65), age=time-cycle*65-43-10*Math.sin(cycle*2.4);
  return age>=0 && age<.7 ? .18*Math.min(1,age/.08)*Math.exp(-age*6) : 0;
}

export const rainStages = windField + /* wgsl */ `
struct RainOut { @builtin(position) pos:vec4f, @location(0) uv:vec2f, @location(1) world:vec3f }
@vertex fn vs(@builtin(vertex_index) vi:u32,@builtin(instance_index) drop:u32) -> RainOut {
  let corners=array<vec2f,6>(vec2f(-1,0),vec2f(1,0),vec2f(-1,1),vec2f(-1,1),vec2f(1,0),vec2f(1,1));
  let uv=corners[vi]; let i=f32(drop);
  let seed=vec2f(hash21(vec2f(i,1)),hash21(vec2f(i,2)))*70.;
  let base=seed+70.*round((G.focus.xz-seed)/70.);
  let v=hash21(vec2f(i,3)); let time=G.camPos.w;
  let fall=${FALL_HEIGHT}.*fract(time*(${FALL_SPEED-6}.+12.*v)/${FALL_HEIGHT}.+v);
  let wind=windAt(base,v*6.28).push*.29;
  let xz=base+wind*fall;
  let head=vec3f(xz.x,G.focus.y+17.-fall,xz.y);
  let tail=vec3f(-wind.x,1.,-wind.y)*(.68+.40*v);
  let side=normalize(cross(tail,G.camPos.xyz-head)+vec3f(.0001));
  let p=head+tail*uv.y+side*uv.x*.024;
  return RainOut(G.viewProj*vec4f(p,1.),uv,p);
}
@fragment fn fs(in:RainOut) -> @location(0) vec4f {
  // Read the nearest cover texel: interpolating the packed storey number creates false holes.
  let sz=textureDimensions(coverTex); let xy=clamp(vec2i(in.world.xz/G.world.x*vec2f(sz)),vec2i(0),vec2i(sz)-1);
  let c=textureLoad(coverTex,xy,0).rg; let h=round(c.g*255.);
  let roof=select(h*.1,(h-235.)*5.,h>240.);
  if((c.r>=.5 && in.world.y<=roof+.03) || in.world.y<floorCell(in.world.xz).x) { discard; }
  let k=(1.-abs(in.uv.x))*(1.-in.uv.y*.85);
  return vec4f(vec3f(.16,.20,.26)*k,0.);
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

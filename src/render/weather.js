import { windField } from './wind.js';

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
  let fall=17.*fract(time*(26.+12.*v)/17.+v);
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

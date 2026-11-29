import { INST_FLOATS, MAT, SHAPE, SURF } from '../sim/emit.js';

// Use the spare surface bit on water cells for static objects which break the waterline.
// Street cells use that same bit for freight yards. This is the GPU upload copy only.
export function markWaterContacts(world, pixels, stride) {
  if (!world.planes?.some(p => p.deck)) return;
  for (const shape of [SHAPE.BOX,SHAPE.WEDGE,SHAPE.CYL]) {
    const d=world.shapes[shape].data;
    for(let o=0;o<d.length;o+=INST_FLOATS) {
      const x=d[o], y=d[o+1], z=d[o+2];
      if(world.surf(x,z)!==SURF.WATER || (Math.round(d[o+3])&15)===MAT.EMISSIVE) continue;
      const floor=world.floorAt(x,z);
      if(Math.abs(y-floor)>d[o+5]*.5+.06) continue;
      // Hulls and markers have an upright waterline. Rotate the footprint by their yaw.
      const c=1-2*d[o+9]**2,s=2*d[o+9]*d[o+11],hx=d[o+4]*.5,hz=d[o+6]*.5;
      const rx=Math.abs(c)*hx+Math.abs(s)*hz,rz=Math.abs(s)*hx+Math.abs(c)*hz;
      for(let iz=Math.max(0,Math.floor(z-rz));iz<Math.min(world.size,z+rz);iz++)
        for(let ix=Math.max(0,Math.floor(x-rx));ix<Math.min(world.size,x+rx);ix++) {
          const dx=ix+.5-x,dz=iz+.5-z;
          if(Math.abs(dx*c-dz*s)<=hx+.28 && Math.abs(dx*s+dz*c)<=hz+.28 && pixels[iz*stride+ix]===SURF.WATER) pixels[iz*stride+ix]|=128;
        }
    }
  }
}

export const canalWaves = /* wgsl */ `
  if(water>.5) {
    // Three running wave slopes elongate the lamp reflections along the channel.
    let a=dot(p,vec2f(.36,1.24))+time*1.27;
    let b=dot(p,vec2f(-1.72,.52))-time*1.62;
    let c=dot(p,vec2f(.8,2.83))+time*2.17;
    rip+=vec2f(.23,.79)*cos(a)+vec2f(-.4,.14)*cos(b)+vec2f(.11,.35)*cos(c);
    let fold=clamp(.44+.26*sin(a)+.19*cos(b)+.11*sin(c),0.,1.);
    var shore=1.; let cell=fract(p);
    // The lip is in metres and follows the actual bank or hull; no block seams.
    if(packedSurface(p+vec2f(1,0))!=6u) { shore=min(shore,1.-cell.x); }
    if(packedSurface(p-vec2f(1,0))!=6u) { shore=min(shore,cell.x); }
    if(packedSurface(p+vec2f(0,1))!=6u) { shore=min(shore,1.-cell.y); }
    if(packedSurface(p-vec2f(0,1))!=6u) { shore=min(shore,cell.y); }
    let foam=(1.-smoothstep(.07,.23+.22*fold,shore))*(.13+.5*fold)*smoothstep(.31,.69,nC);
    if(packedSurface(p)==6u) { albedo=mix(albedo,vec3f(.22,.26,.25),foam); }
    emissive+=vec3f(.027,.032,.035)*smoothstep(.91,.99,fold)*smoothstep(.67,.86,nC);
  }`;

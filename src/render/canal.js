import { HMARK } from '../sim/height.js';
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

export const MAX_CANAL_AXES = 16;

// Fit the major eigenvector of the centred cell covariance. Pick a consistent
// sign so parallel runs on opposite sides of a bridge drift the same way.
function fit(cells, size) {
  let x=0, z=0, xx=0, zz=0, xz=0;
  for (const i of cells) {
    const a=i%size, b=Math.floor(i/size);
    x+=a; z+=b; xx+=a*a; zz+=b*b; xz+=a*b;
  }
  const n=cells.length;
  const angle=.5*Math.atan2(2*(n*xz-x*z), n*(xx-zz)-x*x+z*z);
  return [x/n+.5, z/n+.5, Math.cos(angle), Math.sin(angle)];
}

// Split at bends before fitting: an elongated row crossing a narrow stem
// belongs to the crossbar. Comparable spans stay connected on diagonals.
export function bakeCanalAxes({surface, hmark, size, n=1}) {
  const table=new Float32Array(4*MAX_CANAL_AXES);
  if (!surface.includes(SURF.WATER)) return table;
  // Bridge decks replace the surface byte. Only join spans bounded by
  // actual water at both ends; other elevated walkways stay dry.
  const water=surface.slice();
  if (hmark) for (const step of [1,size]) for (let line=0; line<size; line++) {
    const start=step===1 ? line*size : line;
    for (let j=1; j<size; j++) {
      if (surface[start+(j-1)*step]!==SURF.WATER) continue;
      const a=j;
      while (j<size && hmark[start+j*step]===HMARK.DECK) j++;
      if (j<size && surface[start+j*step]===SURF.WATER) {
        for (let k=a; k<j; k++) water[start+k*step]=SURF.WATER;
      }
    }
  }
  const spans=new Uint16Array(surface.length);
  for (const step of [1,size]) for (let line=0; line<size; line++) {
    const start=step===1 ? line*size : line;
    for (let j=0; j<size;) {
      const a=j;
      while (j<size && water[start+j*step]===SURF.WATER) j++;
      for (let k=a; k<j; k++) {
        const i=start+k*step;
        spans[i]=step===1 ? j-a : (spans[i]>1.5*(j-a) ? 2 : 1);
      }
      j++;
    }
  }
  let runs=[];
  for (let i=0; i<spans.length; i++) {
    const kind=spans[i];
    if (!kind) continue;
    const cells=[i]; spans[i]=0;
    const visit=j=>{ if (spans[j]===kind) { cells.push(j); spans[j]=0; } };
    for (const j of cells) {
      if (j%size) visit(j-1);
      if (j%size<size-1) visit(j+1);
      visit(j-size); visit(j+size);
    }
    runs.push(cells);
    if (runs.length>MAX_CANAL_AXES) break;
  }
  // Overflow: one fit per occupied city block. Coarsen groups of whole
  // blocks if necessary; never truncate a district at the end of the map.
  for (let group=1; runs.length>MAX_CANAL_AXES; group*=2) {
    const blocks=new Map();
    for (let i=0; i<surface.length; i++) if (surface[i]===SURF.WATER) {
      const block=v=>Math.floor(v*n/size/group);
      const key=block(i%size)+n*block(Math.floor(i/size));
      if (!blocks.has(key)) blocks.set(key,[]);
      blocks.get(key).push(i);
    }
    runs=[...blocks.values()];
  }
  runs.forEach((cells,i)=>table.set(fit(cells,size),4*i));
  return table;
}

// Distinct square-free parts give irrational wavelength ratios. Slopes are
// normal offsets in metres/metre; even coherent crests stay below 0.12.
const waves = [
  [201,   0, .032], [119, -23, .019], [41,  32, .014],
  [ 25, -47, .010], [ 12,  58, .008], [ 5, -70, .006],
].map(([square,angle,slope])=>({wavelength:.36*Math.sqrt(square),angle,slope}));
export function wavesForTier(tier) { return waves.slice(0,[3,5,6,6][tier]); }

// Emit constant directions and spatial frequencies, with only tier branches
// at runtime. Filter each band in its own projected pixel footprint.
function band({angle,wavelength,slope}) {
  const a=angle*Math.PI/180;
  return /* wgsl */ `{
      let dir=axis*${Math.cos(a).toFixed(7)} + across*${Math.sin(a).toFixed(7)};
      let k=${(2*Math.PI/wavelength).toFixed(7)};
      let phase=dot(flow,dir)*k;
      let footprint=k*length(vec2f(dot(px,dir),dot(py,dir)));
      let resolved=1.-smoothstep(.6,2.8,footprint);
      slope+=dir*(${slope}*resolved*cos(phase));
      crest+=${slope}*resolved*sin(phase);
      canalBlur+=${slope}*(1.-resolved);
    }`;
}
export const canalWaves = /* wgsl */ `
  var canalBlur=0.;
  var canalMirror=1.;
  if(water>.5) {
    var axis=vec2f(0,1);
    var nearest=1e12;
    for(var i=0u;i<${MAX_CANAL_AXES}u;i++) {
      let run=G.canalAxes[i];
      if(all(run.zw==vec2f(0))) { break; }
      let delta=p-run.xy;
      let lateral=dot(delta,vec2f(run.w,-run.z));
      let d=dot(delta,delta)+15.*lateral*lateral;
      if(d<nearest) { nearest=d; axis=run.zw; }
    }
    channel=axis;
    let across=vec2f(axis.y,-axis.x);
    let flow=p-axis*(time*.83);
    var slope=vec2f(0);
    var crest=0.;
    ${[0,1,2].map(tier=>{
      const bands=wavesForTier(tier).slice(tier ? wavesForTier(tier-1).length : 0).map(band).join('\n    ');
      return tier ? `if(G.weather.x>=${tier}.) { ${bands} }` : bands;
    }).join('\n    ')}
    rip=slope;
    // Distant subpixel reflections break into bright isolated cells.
    canalMirror=mix(.36,.065,smoothstep(.035,.18,max(length(px),length(py))));
    var shore=1.; let cell=fract(p);
    // The lip is in metres and follows the actual bank or hull; no block seams.
    if(packedSurface(p+vec2f(1,0))!=6u) { shore=min(shore,1.-cell.x); }
    if(packedSurface(p-vec2f(1,0))!=6u) { shore=min(shore,cell.x); }
    if(packedSurface(p+vec2f(0,1))!=6u) { shore=min(shore,1.-cell.y); }
    if(packedSurface(p-vec2f(0,1))!=6u) { shore=min(shore,cell.y); }
    let foam=(1.-smoothstep(.07,.32,shore))*.34*smoothstep(.31,.69,nC);
    if(packedSurface(p)==6u) { albedo=mix(albedo,vec3f(.22,.26,.25),foam); }
    emissive+=vec3f(.027,.032,.035)*smoothstep(.049,.073,crest)*smoothstep(.67,.86,nC);
  }`;

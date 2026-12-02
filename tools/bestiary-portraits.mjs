// Offline art tool. On the local dev server, call bakePortraits() from this module in
// a browser and save the returned canvas as assets/ui/bestiary.webp (WebP quality .94).
// Only the baked sheet ships. Draw the game's posed meshes under a neutral studio light.
import { Scene } from '../src/render/scene.js';
import { basicShapes } from '../src/render/gpu.js';
import { INST_FLOATS, MAT } from '../src/sim/emit.js';
import { artCell, portraitKinds } from '../src/ui/icons.js';

const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const cross = ([a,b,c], [x,y,z]) => [b*z-c*y, c*x-a*z, a*y-b*x];
const unit = a => { const len = Math.hypot(...a); return a.map(v => v / len); };
function rotate(q, v) {
  const u = cross(q, v), w = cross(q, u);
  return v.map((x, i) => x + 2 * (w[i] + q[3] * u[i]));
}

// Orthographic three-quarter view. Fit actual projected vertices so flying bodies,
// thin spines and broad wings all fill the same plate without clipping extremities.
const eye = unit([.65,.46,1]), right = unit(cross([0,1,0],eye)), up = cross(eye,right);
const key = unit([-.35,.8,.7]), rim = unit([.55,.65,-.5]);
function portrait(scene, mesh, kind, side) {
  scene.counts.fill(0); scene.ns = 0;
  scene.drawEnemy({kind, id: 1, x: 0, z: 0, face: Math.PI/2, state: 'hunt', animT: 1}, 1);
  const vertices = [];
  for (const [shape, count] of scene.counts.entries()) for (let i = 0; i < count; i++) {
    const d = scene.dyn[shape].subarray(i * INST_FLOATS, (i + 1) * INST_FLOATS);
    const q = d.subarray(8,12), scale = d.subarray(4,7), color = d.subarray(12,15);
    const [first, length] = mesh.ranges[shape];
    for (let j = first; j < first + length; j++) {
      const p = mesh.out.slice(j*6,j*6+3), n = mesh.out.slice(j*6+3,j*6+6);
      const taper = d[3] & 32 ? d[18] + (d[19]-d[18]) * (p[1]+.5) : 1;
      const w = rotate(q,p.map((v,k) => v*scale[k]*(k===1 ? 1 : taper))).map((v,k) => v+d[k]);
      const normal = unit(rotate(q,n.map((v,k) => v/scale[k])));
      const lit = .28 + .84*Math.max(0,dot(normal,key)) + .47*Math.max(0,dot(normal,rim));
      const emission = (d[3] & 31) === MAT.EMISSIVE ? .65 : 0;
      vertices.push([dot(w,right),-dot(w,up),dot(w,eye), ...Array.from(color, c => 255*Math.sqrt(c*(lit+emission)))]);
    }
  }
  if (!vertices.length) throw Error(`No mesh for ${kind}`);
  const bounds = k => vertices.reduce(([lo,hi],p) => [Math.min(lo,p[k]),Math.max(hi,p[k])], [Infinity,-Infinity]);
  const [l,r] = bounds(0), [t,b] = bounds(1), zoom = .91*side/Math.max(r-l,b-t);
  for (const p of vertices) { p[0] = side/2+(p[0]-(l+r)/2)*zoom; p[1] = side/2+(p[1]-(t+b)/2)*zoom; }
  const image = new ImageData(side,side), depth = new Float32Array(side*side).fill(-Infinity);
  for (let i=0; i<vertices.length; i+=3) {
    const [a,b,c] = vertices.slice(i,i+3), dx=b[0]-a[0], dy=b[1]-a[1], ex=c[0]-a[0], ey=c[1]-a[1], area=dx*ey-dy*ex;
    if (Math.abs(area)<1e-6) continue;
    const x0=Math.floor(Math.min(a[0],b[0],c[0])), x1=Math.ceil(Math.max(a[0],b[0],c[0]));
    const y0=Math.floor(Math.min(a[1],b[1],c[1])), y1=Math.ceil(Math.max(a[1],b[1],c[1]));
    for (let y=y0; y<y1; y++) for (let x=x0; x<x1; x++) {
      const sx=x+.5-a[0], sy=y+.5-a[1], v=(sx*ey-sy*ex)/area, w=(dx*sy-dy*sx)/area, u=1-v-w;
      if (Math.min(u,v,w)<0) continue;
      const index=y*side+x, z=u*a[2]+v*b[2]+w*c[2];
      if (z<=depth[index]) continue;
      depth[index]=z;
      for (let k=0;k<3;k++) image.data[index*4+k]=u*a[k+3]+v*b[k+3]+w*c[k+3];
      image.data[index*4+3]=255;
    }
  }
  return image;
}

export function bakePortraits() {
  const scene = new Scene({}), mesh = basicShapes(), tile = 160;
  const atlas = document.createElement('canvas'), sample = document.createElement('canvas');
  const grid = artCell('portrait-dummy').size;
  atlas.width = atlas.height = tile*grid; sample.width = sample.height = tile*3;
  const out = atlas.getContext('2d'); out.imageSmoothingQuality = 'high';
  for (const id of portraitKinds) {
    const { x, y } = artCell(`portrait-${id}`);
    sample.getContext('2d').putImageData(portrait(scene,mesh,id,sample.width),0,0);
    out.drawImage(sample,x*tile,y*tile,tile,tile);
  }
  return atlas;
}

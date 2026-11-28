// Original garment patterns lofted across horizontal sections. Local +Z is the front.
// Each section is [height, half width, front depth, back depth]. Smooth shared normals
// carry light across the fabric; hard welts and folds live in the pattern, not separate boxes.
import { SHAPE_COUNT, MAT, SUB } from '../sim/emit.js';
const patterns = {
  jacket: [[-.5,.44,.40,.43],[-.46,.47,.44,.46],[-.30,.42,.41,.45],[-.09,.37,.38,.38],[.14,.46,.47,.43],[.32,.50,.44,.43],[.39,.45,.36,.40],[.49,.22,.26,.28]],
  face: [[-.50,.16,.30,.06],[-.43,.32,.44,.21],[-.27,.415,.43,.38],[-.13,.46,.44,.42],[.02,.49,.43,.47],[.13,.48,.44,.50],[.32,.46,.45,.49],[.44,.33,.33,.38],[.50,.12,.13,.15]],
  coat: [[-.50,.49,.48,.50],[-.45,.50,.49,.50],[-.21,.46,.46,.46],[.01,.40,.43,.43],[.24,.44,.48,.46],[.37,.50,.47,.46],[.43,.43,.35,.39],[.50,.21,.23,.26]],
  mantle: [[-.49,.29,.30,.44],[-.35,.41,.36,.47],[-.15,.47,.40,.50],[.06,.50,.50,.47],[.12,.49,.49,.46],[.27,.46,.40,.44],[.43,.32,.33,.35],[.50,.13,.12,.15]],
  hair: [[.10,.48,.48,.49],[.22,.48,.47,.49],[.34,.43,.42,.46],[.45,.32,.33,.36],[.50,.11,.12,.14]],
  canopy: [[-.48,.50,.50,.50],[-.39,.49,.49,.49],[-.04,.40,.40,.40],[.26,.26,.26,.26],[.45,.11,.11,.11],[.50,.008,.008,.008]],
  boot: [[-.50,.43,.49,.48],[-.39,.49,.50,.49],[-.27,.48,.50,.47],[-.09,.46,.45,.46],[.06,.42,.29,.44],[.28,.37,.02,.42],[.49,.39,.01,.43]],
  carrier: [[-.50,.29,.36,.34],[-.42,.42,.44,.43],[-.18,.48,.48,.46],[.12,.50,.50,.50],[.30,.43,.45,.46],[.48,.28,.38,.38]],
  cloth: [[-.5,.35,.34,.34],[-.43,.39,.40,.39],[-.38,.34,.34,.35],[-.25,.42,.39,.45],[.07,.49,.46,.48],[.27,.50,.50,.47],[.43,.43,.47,.42],[.5,.33,.32,.34]],
};
export const WEAR = Object.fromEntries(Object.keys(patterns).map((k,i)=>[k,i+SHAPE_COUNT]));
export function appendWardrobe(out, ranges) {
  for (const [name,rows] of Object.entries(patterns)) {
    const start=out.length/6, n=name==='face'?24:16, points=[], normals=[], tris=[];
    const face = (a,b,c) => {
      const A=points[a], B=points[b], C=points[c], u=B.map((x,i)=>x-A[i]),v=C.map((x,i)=>x-A[i]);
      const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      for (const j of [a,b,c]) for (let k=0;k<3;k++) normals[j][k]+=normal[k];
      tris.push(a,b,c);
    };
    for (const [y,w,f,b] of rows) for(let j=0;j<n;j++) {
      const a=j*Math.PI*2/n, ss=Math.sin(a), cc=Math.cos(a);
      const power=name==='canopy'?1:name==='carrier'||name==='boot'?.61:name==='face'?.88:.79;
      let x=w*Math.sign(ss)*Math.pow(Math.abs(ss),power), z=(f-b)*.5+(f+b)*.5*Math.sign(cc)*Math.pow(Math.abs(cc),power);
      let h=y;
      if (name==='hair') {
        const fringe=(.26*cc-.19+.037*Math.sin(3*a+.5))*(.50-y)/.40;
        h+=fringe;
      } else if (name==='canopy') {
        h+=(j%2)*.16*(.50-y); x*=1-(j%2)*.08; z*=1-(j%2)*.08;
      } else if (name==='face' && cc>0) {
        // Nose bridge and tip, inset orbital cavities, malar ridge, projecting chin.
        const relief=(cx,cy,wx,wy)=>Math.exp(-((Math.abs(x)-cx)**2/wx+(y-cy)**2/wy));
        z += cc*(.17*relief(0,-.12,.005,.034)-.10*relief(.22,.025,.016,.008)+.061*relief(.28,-.15,.011,.017));
      } else if(name==='jacket'||name==='cloth'||name==='coat') {
        const fold=.035*Math.sin(a*7.+y*5.)*(.65-y);
        z+=cc*fold; x+=ss*fold; h+=.021*Math.cos(a*3.)*(.5-y);
        if(name==='coat') {z+=Math.max(0,cc)*(.5-y)*.16; h+=Math.pow(Math.max(0,cc),9)*Math.pow(.5-y,3)*.23;}
      } else if(name==='mantle') { h+=(cc*.16-.06)*(.5-y); }
      points.push([x,h,z]); normals.push([0,0,0]);
    }
    for(let i=0;i<rows.length-1;i++) for(let j=0;j<n;j++) {
      const a=i*n+j,b=i*n+(j+1)%n; face(a,b,a+n); face(b,b+n,a+n);
    }
    const last=(rows.length-1)*n;
    for(let j=1;j<n-1;j++) {if (name!=='canopy') face(0,j+1,j); face(last,last+j,last+j+1);}
    // The canopy is a thin, two-sided textile, not a solid disk across the underside.
    for(const idx of tris) { const normal=normals[idx], l=Math.hypot(...normal)||1; out.push(...points[idx],...normal.map(v=>v/l)); }
    if (name==='canopy') for(let i=0;i<tris.length;i+=3) for(const idx of [tris[i+2],tris[i+1],tris[i]]) {
      const n=normals[idx], l=Math.hypot(...n)||1; out.push(...points[idx],...n.map(v=>-v/l));
    }
    ranges.push([start,out.length/6-start]);
  }
}

export function tailoredBody(scene, J, coat, trousers, skin, glow, width, length) {
  const s=J.s,p=J.pel,c=J.chest,d=J.sd;
  const longCoat=length>.85;
  const half=length*.5-.045;
  scene.part(longCoat?WEAR.coat:WEAR.jacket,0,c[1]-d[1]*half*s,c[2]-d[2]*half*s,.47*width*s,length*s,(longCoat?.37:.30)*s,...d,MAT.PLAIN,coat,glow,SUB.FABRIC);
  const h=J.head;
  scene.blob(0,h[1]-.13*s,h[2]-.019*s,.116*s,.16*s,.122*s,MAT.PLAIN,skin,glow,7);
  scene.part(WEAR.carrier,0,c[1]+.036*s,c[2],.20*s,.08*s,.16*s,...d,MAT.PLAIN,coat,glow,SUB.FABRIC);
  const segment=(a,b,w,depth,col,sub)=> {
    const dx=a[0]-b[0],dy=a[1]-b[1],dz=a[2]-b[2];
    scene.part(WEAR.cloth,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,w*s,Math.hypot(dx,dy,dz)+.045*s,depth*s,dx,dy,dz,MAT.PLAIN,col,glow,sub);
  };
  for (let i=0;i<2;i++) {
    segment(J.hip[i],J.kn[i],.205,.222,trousers,SUB.FABRIC);
    segment(J.kn[i],J.ft[i],.148,.168,trousers,SUB.FABRIC);
    segment(J.sh[i],J.el[i],.179,.176,coat,SUB.FABRIC);
    segment(J.el[i],J.ha[i],.134,.138,coat,SUB.FABRIC);
  }
  scene.blob(0,p[1]-.015*s,p[2],.32*width*s,.215*s,.25*s,MAT.PLAIN,trousers,glow,SUB.FABRIC);
}

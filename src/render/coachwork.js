// Stamped sheet body panel, local +Z to the nose. Cross-sections turn down at the
// bonnet shoulders and pull inward at the bumper. Reused at three sizes per saloon.
export function appendCoachwork(out, ranges) {
  const start = out.length / 6, rings = [];
  for (const [z, width, top, bottom] of [[-.5,.93,.33,-.38],[-.42,1,.48,-.47],[-.12,1,.5,-.5],[.27,.98,.37,-.49],[.44,.90,.24,-.43],[.50,.77,.03,-.32]]) {
    rings.push([[-.37*width,bottom,z],[.37*width,bottom,z],[.48*width,bottom+.11,z],[.50*width,top-.16,z],
      [.42*width,top-.03,z],[0,top,z],[-.42*width,top-.03,z],[-.50*width,top-.16,z],[-.48*width,bottom+.11,z]]);
  }
  const tri=(a,b,c)=>{
    const u=b.map((v,i)=>v-a[i]), v=c.map((x,i)=>x-a[i]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const l=Math.hypot(...n); const normal=n.map(x=>x/l);
    for(const p of [a,b,c]) out.push(...p,...normal);
  };
  for(let i=0;i<rings.length-1;i++) {
    const a=rings[i], b=rings[i+1];
    for(let j=0;j<a.length;j++) { const k=(j+1)%a.length; tri(a[j],a[k],b[j]);tri(a[k],b[k],b[j]); }
  }
  for(const [ring,front] of [[rings[0],false],[rings.at(-1),true]]) {
    for(let j=1;j<ring.length-1;j++) {if(front) tri(ring[0],ring[j],ring[j+1]);else tri(ring[0],ring[j+1],ring[j]);}
  }
  ranges.push([start,out.length/6-start]);
}

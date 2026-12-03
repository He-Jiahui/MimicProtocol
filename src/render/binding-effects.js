// Accessory feedback is additive world geometry only. No flash, lights, shake or post pass.
// Enemy warnings are submitted later. All durations use the scene's pause-aware clock.
const LIGHT = [0,.065,.20,.30], MID = [.08,.09,.25,.45], HEAVY = [.14,.10,.34,.65];
export const procTiming = cost => cost <= 30 ? LIGHT : cost < 80 ? MID : HEAVY;
const cold=[.45,.86,1], warm=[1,.68,.28], support=[.6,1,.78];
const self = new Set(['ward','mend','cloak','thorn','cadence','coolant','crit','orbit','ring']);
export function queueProc(scene, event) {
  if (!scene.opts.procEffects) return;
  const cues=scene.bindingCues ||= [];
  if(cues.length >= 24) { const i=cues.findIndex(c=>c.cost<=event.cost); if(i<0)return; cues.splice(i,1); }
  cues.push({...event, start:scene.time});
}
export function drawProcs(scene) {
  const cues = scene.bindingCues; if (!cues?.length) return;
  const previous = scene.by;
  for(let i=cues.length-1;i>=0;i--) {
    const c=cues[i], [lead,impact,tail,peak]=procTiming(c.cost), age=scene.time-c.start;
    if(age>=lead+impact+tail || !scene.opts.procEffects){cues.splice(i,1);continue;}
    const u=Math.min(1,Math.max(0,(age-lead)/(impact+tail))), strength=scene.opts.procEffects*peak*(age<lead?.18+.28*age/lead:Math.min(1,(lead+impact+tail-age)/tail));
    const a=Math.atan2(c.dz,c.dx), ux=Math.cos(a),uz=Math.sin(a),x=self.has(c.shape)?c.fromX:c.x,z=self.has(c.shape)?c.fromZ:c.z;
    scene.by=Number.isFinite(c.fy)?c.fy:scene.gy(x,z);
    const color=self.has(c.shape)?support:['burst','burn','lob','break','thorn'].includes(c.shape)?warm:cold;
    const ring=(r,inner=.90,arc=0,angle=0,h=.12)=>scene.ring(x,z,r,color,strength,inner,0,arc,angle,h);
    const line=(x0,y0,z0,x1,y1,z1,w=.075)=>scene.streak(x0,y0,z0,x1,y1,z1,w,color,strength);
    const spoke=(angle,r1,r2,h1=.25,h2=h1)=>line(x+r1*Math.cos(angle),h1,z+r1*Math.sin(angle),x+r2*Math.cos(angle),h2,z+r2*Math.sin(angle));
    const ray=(f,h,g,y,w)=>line(c.fromX+(c.x-c.fromX)*f,h,c.fromZ+(c.z-c.fromZ)*f,c.fromX+(c.x-c.fromX)*g,y,c.fromZ+(c.z-c.fromZ)*g,w);
    if(age<lead) {ring(.9-.45*age/lead,.87,1.9,a);continue;}
    switch(c.shape) {
      case 'needle': ray(Math.max(0,u-.4),.95,u,.95,.07);break;
      case 'arc': {
        const route=c.path?.length>1 ? c.path : [{x:c.fromX,z:c.fromZ},{x,z}];
        for(let j=1;j<route.length;j++){
          const a=route[j-1],b=route[j],len=Math.hypot(b.x-a.x,b.z-a.z)||1;
          const bend=Math.min(.65,.14*len),mx=(a.x+b.x)/2+(b.z-a.z)*bend/len,mz=(a.z+b.z)/2-(b.x-a.x)*bend/len;
          line(a.x,1,a.z,mx,1.2,mz,.11);line(mx,1.2,mz,b.x,1,b.z,.11);
        }break;
      }
      case 'burst': ring(.4+2.1*u,.81);for(let j=0;j<4;j++)spoke(a+j*Math.PI/2,u,u+1.4);break;
      case 'burn': for(let j=0;j<3;j++)spoke(a+u*3+j*2.1,.6,.2,.2,1.2+u);break;
      case 'fan': for(let j=-3;j<=3;j++){const yaw=a+j*.116;line(c.fromX,1,c.fromZ,c.fromX+Math.cos(yaw)*(2+4*u),.8,c.fromZ+Math.sin(yaw)*(2+4*u),.055);}break;
      case 'lob': ray(Math.max(0,u-.14),.8+2*Math.sin(Math.PI*Math.max(0,u-.14)),u,.8+2*Math.sin(Math.PI*u),.24);break;
      case 'ring': ring(1+((c.radius||5)-1)*u,.95);break;
      case 'orbit': {const step=c.thrown?5*Math.sin(Math.PI*u):0;for(let j=0;j<3;j++)scene.ring(x+ux*step,z+uz*step,2.1,color,strength,.74,0,.47,a+u*5+j*2.094,.7);break;}
      case 'seeker': for(let j=-1;j<=1;j++){const f=Math.max(0,u-.3);line(c.fromX+(x-c.fromX)*f+j*uz,1.6,c.fromZ+(z-c.fromZ)*f-j*ux,c.fromX+(x-c.fromX)*u,1,c.fromZ+(z-c.fromZ)*u,.12);}break;
      case 'lance': line(c.fromX,1,c.fromZ,c.fromX+ux*(c.length||14),1,c.fromZ+uz*(c.length||14),.16);break;
      case 'break': for(let j=0;j<3;j++)ring(.7+u,.74,.67,a+j*2.094,.6);break;
      case 'weaken': for(let j=0;j<3;j++)spoke(a,(j+1)*.4,(j+1)*.4,1.25-j*.22,.65);break;
      case 'frost': for(const site of c.sites?.length?c.sites:[{x,z}])for(let j=0;j<6;j++){const vx=Math.cos(j*1.047),vz=Math.sin(j*1.047);line(site.x+.4*vx,.2,site.z+.4*vz,site.x+(1.1+2.9*u)*vx,.2,site.z+(1.1+2.9*u)*vz);}break;
      case 'pin': for(let j=0;j<2;j++)spoke(a+j*Math.PI,1.3-u,.6-u*.45,1.6,.15);break;
      case 'hook': ray(u,.9,1,.9,.11);spoke(a+2.3,.12,.8,.8,1.1);break;
      case 'mend': for(let j=0;j<4;j++)spoke(j*Math.PI/2,0,.72,.4+u,.4+u);break;
      case 'ward': ring(1.1+u*.3,.90,0,0,.45+u);ring(.9+u*.3,.90,0,0,.25+u);break;
      case 'thorn': for(let j=0;j<6;j++)spoke(a+j*1.047,.65,1.7,.4,1.1);break;
      case 'cloak': ring(1.2-u*.8,.62,2.6,a,.4+u*.7);break;
      case 'cadence': for(let j=0;j<3;j++)ring(.65+j*.29,.83,.8,a+2*u,.45);break;
      case 'crit': for(let j=0;j<4;j++)spoke(a+j*Math.PI/2,1.4-u,.9-u,.9);break;
      case 'coolant': for(let j=0;j<3;j++)ring(.65,.88,0,0,.4+j*.42-.2*u);break;
    }
    if(c.advanced)ring(1.9+u,.9,.36,a+Math.PI); // Separate lock silhouette, never a brighter flash.
  }
  scene.by=previous;
}

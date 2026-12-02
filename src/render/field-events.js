import { drawRelease } from './skill-effects.js';
// Render-only events in world metres. Timing and gains here are presentation tuning.
export const FX = Object.freeze({ vapor: 5, jet: 6, flash: 7, sweep: 8, stitch: 9, scan: 10, tell: 11, scar: 12,
  scorch: 13, fire: 14, smoke: 15, hit: 16, shimmer: 17, bloom: 18, slick: 19, frost: 20,
  rail: 21, arc: 22, tether: 23, tracer: 24, collect: 25, splash: 26, reach: 27, wake: 28, frostWall: 29, muzzleFace: 30, fleck: 39, bonusPickup: 44 });
const duration = { muzzle: .68, blast: 2.7, slash: .23, heal: .84, strike: .18, collect: .4, release: .42 };
const smoke = [.28,.30,.33];
export const muzzleVariant = seed => Math.floor(seed * 8 / (Math.PI * 2));
export function beamKind(width, life, col) {
  // Lunge and Latchcut emit pink travel lines. Leech and Coilwick straddle the width cutoffs.
  if (col?.[0]===1 && col[1]===.35 && col[2]===.5) return FX.wake;
  if (col?.[0]===.3 && col[1]===1 && col[2]===.4) return FX.tether;
  if (width===.16 && col?.[0]===.72 && col[1]===.53 && life<=.3) return FX.arc;
  return width >= .2 ? FX.rail : width <= .14 && life <= .3 ? FX.arc : FX.tether;
}

export class FieldEffects {
  constructor() { this.live = []; this.marks = []; this.serial = 0; }
  clear() { this.live.length = this.marks.length = 0; }
  seed() { return (++this.serial * 2.39996) % (Math.PI * 2); }
  add(type, x, y, z, col, radius = 1, angle = 0, half = 1, cast) {
    if (this.live.length >= 96) this.live.shift();
    this.live.push({ type, x, y, z, col, radius, angle, half, cast, seed: this.seed(), age: 0 });
  }
  mark(kind, x, floor, z, r, col, life = 10, source) {
    // An active fire holds one footprint, then lets it cool after the area disappears.
    if (source) {
      const m = this.marks.find(m => m.source === source);
      if (m) { m.age = 0; return; }
    }
    if (this.marks.length >= 40) this.marks.shift();
    this.marks.push({kind,x,y:floor+.045,z,r,col,life,age:0,seed:this.seed(),source});
  }
  drawMarks(s, dt) {
    for (let i=this.marks.length-1;i>=0;i--) {
      const m=this.marks[i];
      if (m.age >= m.life) { this.marks.splice(i,1); continue; }
      s.sprite(m.x,m.y,m.z,m.r,...m.col,m.kind,m.age/m.life,m.seed);
      m.age += dt;
    }
  }
  draw(s, dt, raid) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const e = this.live[i], f = e.age / duration[e.type];
      if (f >= 1) { this.live.splice(i, 1); continue; }
      const {type,x,y,z,col,radius:r,seed,angle,half,age} = e;
      e.age += dt; // sample first, even on a slow frame
      const put = (kind, xx, yy, zz, size, c, k, a=f, b=seed, d=0, h=0) =>
        s.sprite(xx,yy,zz,size,c[0]*k,c[1]*k,c[2]*k,kind,a,b,d,h);
      if (type === 'release') drawRelease(s,e,f);
      else if (type === 'muzzle') {
        const u=age/.09, dx=Math.cos(angle), dz=Math.sin(angle);
        if (u < 1) {
          const variant = muzzleVariant(seed);
          put(FX.jet,x,y,z,1.35-.3*u,col,4.2*(1-u),u,variant,dx,dz);
          // Looking down the barrel foreshortens the axial jet. Its end face is visible only then.
          const facing = Math.abs(dx*s.cam.fwd[0]+dz*s.cam.fwd[2]);
          if (facing > .65) put(FX.muzzleFace,x+dx*.19,y,z+dz*.19,.38,col,2.6*(1-u)*(facing-.65)/.35,u,variant);
        }
        const drift=.16+.54*(1-Math.exp(-5*f))-.27*f*f;
        put(FX.smoke,x+dx*drift,y+.05+.46*f*f,z+dz*drift,.15+.27*f,smoke,.58*(1-f),f,seed,y-.25);
      } else if (type === 'blast') {
        const u=age/.85;
        if (u<1) {
          for (let j=0;j<7;j++) {
            const a=j*2.4+seed, reach=j ? (.48+.17*Math.sin(j+seed))*r*Math.sqrt(u) : 0;
            const v=Math.min(1,u*(1+j*.035));
            put(FX.flash,x+Math.cos(a)*reach,y+r*(.02+u*(j%3+1)*.39),z+Math.sin(a)*reach,
              r*(.27+.98*Math.sqrt(v))*(j ? .82 : 1),col,(j ? .88 : 1.22)*(1-v),v,seed+j*2);
          }
          put(FX.fire,x,y+r*u*.5,z,r*(.62+.56*u),col,1.7*(1-u),u);
        }
        for (let j=0;j<4;j++) {
          const a=seed+j*2.4, reach=r*(.10+.37*f);
          put(FX.smoke,x+Math.cos(a)*reach+.5*f,y+r*(.10+f*(.75+j*.15)),z+Math.sin(a)*reach,
            r*(.36+.65*f),smoke,1.7*(1-f)*Math.min(1,age*5),f,a,y-.65);
        }
      } else if (type === 'strike') {
        put(FX.hit,x,y,z,r*(.95+.46*f),col,3.3*(1-f),f,seed,Math.cos(angle),Math.sin(angle));
      } else if (type === 'slash') {
        put(FX.sweep,x,y,z,r,col,2.5*(1-f),f,seed,angle,half);
        const head=angle-half+2*half*Math.min(1,.32+f*2.8);
        if(f>.22) for(let j=0;j<3;j++) {
          const reach=r*(.91+.23*f), a=head+(j-1)*.065;
          put(FX.stitch,x+Math.cos(a)*reach,y+.13+j*.08*f,z+Math.sin(a)*reach,.048+.035*(1-f),col,2*(1-f));
        }
      } else if (type === 'heal') {
        const p=raid.player, floor=s.sfy(p.x,p.z,p.fy);
        put(FX.bloom,p.x,floor+.06,p.z,.77+.28*f,col,.52*(1-f));
        s.ring(p.x,p.z,.52-.14*f,col,1.5*(1-f),.9,0,0,0,floor+.10+1.75*f);
        for(let j=0;j<9;j++) {
          const a=seed+j*2.4+f*3.6,u=(f+j/9)%1,k=Math.sin(Math.PI*u)*(1-f);
          put(FX.stitch,p.x+Math.cos(a)*(.38+.19*u),floor+.18+1.9*u,p.z+Math.sin(a)*(.38+.19*u),.10+.07*k,col,2.2*k);
        }
      } else if(type==='collect') put(FX.collect,x,y,z,r,col,1.65*(1-f));
    }
  }
}

// MB-80 owns placement. These optional per-block lists contain world positions, just
// like the light list. Spend the shared frame budget only for a visible emission.
const socketKinds = ['sparks', 'drips', 'embers'];
export function drawSockets(scene, block, x, z, time, budget) {
  for (const kind of socketKinds) {
    if (!block[kind]) continue;
    for (const p of block[kind]) {
      if (!budget) return 0;
      if ((p.x-x)**2+(p.z-z)**2 > 32**2) continue;
      const seed = p.x*.73+p.z*.39, phase = (time+seed)%1;
      if (kind === 'sparks') {
        if (phase > .12) continue;
        const dx=p.dx ?? .3, dz=p.dz ?? .1;
        scene.streak(p.x,p.y,p.z,p.x+dx*.36,p.y-.08-phase,p.z+dz*.36,.04,[1,.74,.38],2,FX.tracer);
      } else if (kind === 'drips') {
        if (!scene.opts.rain) continue;
        const drop = Math.min(Math.max(0,p.y-scene.gy(p.x,p.z)-.04),phase*phase*4.9);
        scene.streak(p.x,p.y-drop,p.z,p.x,p.y-drop+.09,p.z,.017,[.45,.59,.68],.55);
      } else {
        scene.sprite(p.x,p.y+.18,p.z,.26,1.2,.43,.14,FX.fire,phase,seed);
      }
      budget--;
    }
  }
  return budget;
}

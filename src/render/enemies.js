// Street fauna and repurposed yard machinery. Local axes: x across, y up, z forward.
import { MAT, SHAPE, SUB } from '../sim/emit.js';

export const rosterTop = { coilwick: 2.3, slabback: 1.8, buffer: 1.45, rimepump: 1.75, bellows: 1.4, spindle: 1.2 };
export const rosterInk = {
  coilwick: [0.73, 0.54, 0.92], slabback: [0.57, 0.35, 0.27], buffer: [0.89, 0.50, 0.16],
  rimepump: [0.35, 0.79, 0.9], bellows: [0.85, 0.56, 0.21], spindle: [0.29, 0.69, 0.80],
};
const steel = [0.26, 0.31, 0.33], rubber = [0.08, 0.09, 0.1], hide = [0.27, 0.19, 0.23], stone = [0.49, 0.45, 0.4];
const { PLAIN, ORGANIC, EMISSIVE } = MAT, { BOX, CYL, SPHERE, CONE } = SHAPE;

export function drawRoster(sc, e, t, rise, fall, side, wind, flash) {
  const k = e.kind, s = e.scale || 1, col = rosterInk[k], stride = e.moving ? Math.sin(e.animT) : 0;
  const alt = Math.max(0, (e.ay ?? sc.by) - sc.by) * Math.max(0, 1 - fall);
  sc.begin(e.x, e.z, e.face, rise + alt, wind * -0.12 - flash * 0.08, fall * side * 1.45, 0.5 * s);
  const body = (x,y,z, w,h,d, mat, ink, sub = 0, shape = SPHERE) => sc.blob(x*s,y*s,z*s,w*s,h*s,d*s,mat,ink,mat === EMISSIVE ? 1.4 + wind*4 : flash,sub,shape);
  const rod = (x,y,z, X,Y,Z,r,mat,ink,sub = 0,shape = CYL) => sc.seg(x*s,y*s,z*s,X*s,Y*s,Z*s,r*s,mat,ink,flash,sub,shape);
  switch (k) {
    case 'coilwick':
      // Three crooked roots support an exposed spine. Two conducting prongs open around its wick.
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2/3, x = Math.cos(a), z = Math.sin(a), step = stride * Math.cos(a) * 0.15;
        rod(0,1,0, x*0.37,0.64,z*0.37,0.09,ORGANIC,hide);
        rod(x*0.37,0.64,z*0.37, x*0.58,0.06,z*0.58+step,0.055,ORGANIC,hide);
      }
      body(0,1.25,0, 0.4,0.95,0.44,ORGANIC,hide);
      for (const v of [-1,1]) {
        rod(0,1.4,0, v*0.42,1.78,0.04,0.09,ORGANIC,col);
        rod(v*0.42,1.78,0.04, v*(0.26+wind*0.2),2.2,0.19,0.06,PLAIN,steel,SUB.METAL,CONE);
      }
      body(0,1.76+wind*0.14,0.08, 0.2,0.38,0.2,EMISSIVE,col);
      break;
    case 'slabback':
      // Overlapping quay stone faces the operator. At recovery the creature heaves its shell apart.
      body(0,0.76,0, 1.35,1.0,1.9,ORGANIC,hide);
      for (const v of [-1,1]) for (const z of [-0.57,0.54]) {
        rod(v*0.41,0.79,z, v*0.75,0.14,z+stride*z*0.26,0.18,ORGANIC,hide);
        body(v*0.75,0.12,z+stride*z*0.26, 0.34,0.22,0.45,ORGANIC,col);
      }
      for (let i = 0; i < 3; i++) for (const v of [-1,1]) {
        const spread = e.mode === 'recover' ? 0.2 : 0;
        const tilt = v*(0.27+spread), z = -0.6+i*0.55;
        sc.part(BOX,v*(0.34+spread)*s,(1.19+i*0.075)*s,z*s,0.78*s,0.32*s,(0.71+i*0.04)*s,
          tilt,1,0.21,PLAIN,stone,flash,SUB.QUAY,1,0.75);
        body(v*0.6,1+i*0.05,z,0.42,0.23,0.56,ORGANIC,hide);
      }
      body(0,0.88,0.90, 0.78,0.73,0.68,ORGANIC,col);
      for (const v of [-1,1]) body(v*0.25,1.04,1.15, 0.10,0.06,0.10,EMISSIVE,[0.91,0.54,0.24]);
      break;
    case 'buffer': {
      // A rail buffer on two belts: a pair of pistons drive a reclaimed concrete impact shoe.
      for (const v of [-1,1]) {
        body(v*0.53,0.35,0, 0.41,0.55,1.52,PLAIN,rubber,SUB.RUBBER,BOX);
        for (let i = 0; i < 4; i++) body(v*0.74,0.33,i*0.32-0.48, 0.065,0.31,0.27,PLAIN,steel,SUB.METAL);
        rod(v*0.51,0.85,-0.24, v*0.51,0.85,0.41,0.16,PLAIN,steel,SUB.METAL);
        rod(v*0.51,0.85,0.25, v*0.51,0.85,0.89-wind*0.23,0.1,PLAIN,[0.57,0.63,0.65],SUB.METAL);
      }
      body(0,0.84,-0.28, 1.15,0.59,0.94,PLAIN,col,SUB.METAL,BOX);
      body(0,0.80,0.83-wind*0.23, 1.58,0.65,0.30,PLAIN,stone,SUB.APRON,BOX);
      for (const v of [-1,1]) {
        body(v*0.59,0.8,1.0-wind*0.23, 0.19,0.62,0.065,PLAIN,rubber,SUB.RUBBER,BOX);
        for (const y of [0.62,0.98]) body(v*0.59,y,1.04-wind*0.23,0.09,0.09,0.05,PLAIN,steel,SUB.METAL);
      }
      body(0,1.18,-0.1, 0.56,0.16,0.21,EMISSIVE,col,0,BOX);
      break;
    }
    case 'rimepump':
      // Paired pressure bottles and an extended nozzle sit on three steel feet.
      body(0,0.61,0, 1.05,0.51,1.1,PLAIN,steel,SUB.METAL,BOX);
      for (const v of [-1,1]) {
        body(v*0.32,1.1,-0.17, 0.43,0.94,0.43,PLAIN,[0.45,0.57,0.59],SUB.METAL,CYL);
        body(v*0.32,1.38,-0.17, 0.45,0.12,0.45,EMISSIVE,col,0,CYL);
        rod(v*0.35,0.59,0, v*0.68,0.08,0.47+v*stride*0.13,0.085,PLAIN,steel,SUB.METAL);
      }
      rod(0,0.53,-0.28, 0,0.06,-0.79,0.13,PLAIN,steel,SUB.METAL);
      rod(0,1.13,0, 0,1.27,0.92+wind*0.19,0.17,PLAIN,steel,SUB.METAL);
      body(0,1.27,0.94+wind*0.19, 0.21,0.21,0.07,EMISSIVE,col);
      break;
    case 'bellows': {
      // Broad undulating fins and an amber ventral bladder. The emptied bladder folds in on the low pass.
      const beat = Math.sin(t*4.8+e.id)*0.25;
      body(0,0.68,0, 1.15,0.66,2.04,ORGANIC,hide);
      for (const v of [-1,1]) for (let i = 0; i < 3; i++) {
        const z = 0.55-i*0.46, span = 1.48-i*0.19;
        sc.part(SPHERE, v*span*0.73*s,(0.78+beat)*s,z*s,span*s,0.14*s,0.76*s,-v*beat,1,0.08,ORGANIC,col,flash);
        rod(v*0.28,0.77,z, v*span,0.78+beat*1.6,z-0.14,0.055,ORGANIC,hide);
      }
      for (const v of [-1,1]) {
        body(v*0.24,0.77,0.83, 0.12,0.085,0.16,EMISSIVE,col);
        rod(0,0.68,-0.76, v*0.34,0.48,-1.81,0.10,ORGANIC,hide,0,CONE);
      }
      body(0,0.34,0.12, 0.76,e.mode === 'skim' ? 0.27 : 0.66,1.02,EMISSIVE,col);
      break;
    }
    case 'spindle':
      // Counterrotating blades sit above the mast. The brake shoes open during the low pulse.
      body(0,0.50,0, 0.63,0.81,0.63,PLAIN,steel,SUB.METAL,CYL);
      for (let i = 0; i < 3; i++) {
        const a = i*Math.PI*2/3, x = Math.cos(a), z = Math.sin(a), span = 0.53+0.28*wind;
        rod(x*0.18,0.6,z*0.18,x*span,0.16,z*span,0.065,PLAIN,steel,SUB.METAL);
        body(x*span,0.15,z*span,0.22,0.18,0.22,EMISSIVE,col);
      }
      for (const v of [-1,1]) {
        const a = v*(t*14+e.id)+(v+1)*0.44, x = Math.cos(a), z = Math.sin(a), h = 1.0+v*0.08;
        rod(-x,h,-z,x,h,z,0.055,PLAIN,steel,SUB.METAL);
        for (const b of [-1,1]) {
          sc.part(BOX,b*x*0.73*s,h*s,b*z*0.73*s,0.24*s,0.66*s,0.06*s,b*x,0.1,b*z,PLAIN,col,flash,SUB.METAL,1,0.6);
        }
      }
      break;
  }
}

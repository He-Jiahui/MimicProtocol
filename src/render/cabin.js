import { cabinPoint } from '../sim/parked-cabin.js';
import { MAT, SUB } from '../sim/emit.js';
import { smoothstep } from '../core/math.js';

// Local -X side. The hinge is at the forward pillar; the latch and window frame
// follow the same leaf. Keeping this renderer independent lets a moving car supply its pose.
export function drawCabinDoor(scene, v, fraction, near) {
  const angle = 1.06*fraction, yaw=v.yaw+angle;
  const pivot=cabinPoint(v,-v.W*.49,.88), c=Math.cos(yaw),s=Math.sin(yaw);
  const piece=(u,l,y,w,h,len,mat,col,em=0,sub=0)=>scene.box(pivot.x+c*u+s*l,y,pivot.z-s*u+c*l,w,h,len,yaw,mat,col,em,sub);
  piece(0,-.55,.73,.087,.43,1.10,MAT.ENAMEL,v.col);
  if (!near) return;
  piece(0,-1.06,1.155,.05,.45,.061,MAT.PLAIN,[.09,.10,.11],0,SUB.METAL);
  piece(0,-.59,1.39,.05,.045,.94,MAT.PLAIN,[.32,.34,.36],0,SUB.METAL);
  piece(-.01,-.53,.96,.05,.045,1.02,MAT.PLAIN,[.25,.27,.29],0,SUB.METAL);
  piece(-.052,-.91,.854,.033,.04,.19,MAT.PLAIN,[.51,.54,.55],0,SUB.METAL);
  piece(-.12,-.11,1.025,.22,.115,.20,MAT.ENAMEL,v.col);
  if (fraction>.12) piece(.051,-.59,.73,.035,.33,.91,MAT.PLAIN,[.072,.082,.09],0,SUB.FABRIC);
}
export function parkedDoorFrame(raid,st) {
  const t=raid.time-st.transition,seated=raid.cabinPose===st;
  if (t<.75) return seated ? .80+.20*Math.sin(Math.PI*t/.75) : 1-smoothstep(.12,.67,t);
  return seated ? .80 : .68*smoothstep(0,1,st.progress);
}

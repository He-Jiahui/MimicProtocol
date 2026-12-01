// Project the incoming vector onto camera right/forward, including during a camera blend.
const calls = {wingbeat:'Shrike wingbeat', dive:'Shrike dive', charge:'Incoming charge', fuse:'Armed fuse', warn:'Incoming attack'};
export function threatSound(e,p,cam) {
  if (!calls[e.name] || !Number.isFinite(e.x) || !Number.isFinite(e.z)) return null;
  const dx=e.x-p.x,dz=e.z-p.z,d=Math.hypot(dx,dz),fx=cam.tx-cam.ex,fz=cam.tz-cam.ez;
  const scale=(Math.hypot(fx,fz)||1)*(d||1), pan=Math.max(-1,Math.min(1,(-fz*dx+fx*dz)/scale));
  const forward=(fx*dx+fz*dz)/scale;
  return {pan, label:calls[e.name], side:Math.abs(pan)>.32 ? pan<0?'← Left':'Right →' : forward<0?'Behind':'Ahead'};
}

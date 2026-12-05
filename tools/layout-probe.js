// Run in the local game's document with a settled field visible. Clip each painted cluster to the
// viewport, then sweep distinct x edges and merge y intervals. Transparent positioning parents
// (such as #actionBar, or a display:contents touch bar) are not painted rectangles.
// Proximity prompts and scan hints can remain painted as long as the operator stands still.
// Measure them when present; a finite toast or world-space reticle is a separate channel.
const instruments = '#prompt,#scanMarkHint,#questPanel,#lessonCard,#rangeCard,#rangeBar,#rangeTargets,#mapWrap,#hubBar,#deployStrip,#hudBag,#touchMenu,#meterLive,#links,#routeChip,#bossBar,#boardMore,#camHint,#hpOrb,#ultOrb,#barMid,#skillBar,#xpRow,#stats,#itemRow,#statusRow,#touchFire,#aimGhost,#aimBase,#aimKnob,#moveGhost,#moveBase,#moveKnob,#fps,#frameDiagnostics';
export function unionArea(rects) {
  const xs = [...new Set(rects.flatMap(r => [r.left,r.right]))].sort((a,b) => a-b);
  let area = 0;
  for (let i=1; i<xs.length; i++) {
    const ys = rects.filter(r => r.left < xs[i] && r.right > xs[i-1]).sort((a,b) => a.top-b.top);
    let end = -Infinity;
    for (const r of ys) { area += (xs[i]-xs[i-1])*Math.max(0,r.bottom-Math.max(end,r.top)); end=Math.max(end,r.bottom); }
  }
  return area;
}
function clip(r,box) {
  const x={left:Math.max(r.left,box.left),right:Math.min(r.right,box.right),top:Math.max(r.top,box.top),bottom:Math.min(r.bottom,box.bottom)};
  return x.right>x.left && x.bottom>x.top ? x : null;
}
export function measureField(doc=document) {
  const {innerWidth:w,innerHeight:h}=doc.defaultView;
  const bounds={left:0,right:w,top:0,bottom:h}, center={left:w/3,right:2*w/3,top:h/3,bottom:2*h/3};
  const rects=[], offscreen=[], overlaps=[];
  // The landscape skill bar reserves a rectangle for thumb ownership, but only
  // the individual faces are painted. Include the holstered vehicle replacement.
  const nodes = [...doc.querySelectorAll(instruments)].flatMap(el => el.id === 'skillBar' && el.contains(doc.getElementById('touchFire'))
    ? [...el.querySelectorAll('.skill, #navDrive')] : [el]);
  const owners = new Map();
  for(const el of nodes) {
    if(!el.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue;
    const r=el.getBoundingClientRect(), id=el.id||el.dataset.slot||'medkit';
    owners.set(id, el);
    if(!r.width || !r.height) continue;
    const clipped=clip(r,bounds);
    if(!clipped || ['top','left','right','bottom'].some(k=>Math.abs(r[k]-clipped[k])>1)) offscreen.push(id);
    if(clipped) {rects.push({id,...clipped}); if(clip(clipped,center))overlaps.push(id);}
  }
  // A clear center is insufficient: a joystick can still cover a menu target in a corner.
  // Do not count an instrument's own children as collisions.
  const collisions=[];
  const owner = id => owners.get(id);
  for (const [i,a] of rects.entries()) for (const b of rects.slice(i+1)) {
    if (owner(a.id).contains(owner(b.id)) || owner(b.id).contains(owner(a.id))) continue;
    const both=clip(a,b); if (both) collisions.push([a.id,b.id,+unionArea([both]).toFixed(2)]);
  }
  const targets=[...doc.querySelectorAll('#hud button')].filter(el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true})).map(el=>{
    const r=el.getBoundingClientRect();
    return {id:el.id||el.dataset.action||el.dataset.stick,width:r.width,height:r.height,
      hit:el.contains(doc.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2))};
  });
  // Count the operation in total coverage. Only one world action may share the
  // middle third with the operator; every settled instrument still fails there.
  const operations = new Set(['prompt','scanMarkHint']);
  const centralOperations = overlaps.filter(id => operations.has(id));
  const settledCenterPx2 = +unionArea(rects.filter(r => !operations.has(r.id)).map(r => clip(r,center)).filter(Boolean)).toFixed(2);
  return {centralOperations,settledCenterPx2,collisions,targets,mode:doc.querySelector('#hud').dataset.mode,w,h,scale:doc.documentElement.style.getPropertyValue('--ui-scale'),touch:doc.documentElement.classList.contains('touchUI'),coverage:+(100*unionArea(rects)/(w*h)).toFixed(2),centerPx2:+unionArea(rects.map(r=>clip(r,center)).filter(Boolean)).toFixed(2),overlaps,offscreen,rects};
}

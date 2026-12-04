import { scores } from '../vfx/library.js';
import { sample, startOf } from '../vfx/score.js';
import { moveClip, setField, trimClip } from '../vfx/score-edit.js';
import { createTimelineLanes, lockReason } from './timeline-lanes.js';
import { createTimelineInspector } from './timeline-inspector.js';
import { K } from './pending-keys.js';
import { Transport } from '../vfx/transport.js';
import { createTimelineDraft } from './timeline-drafts.js';
import { ScoreAudio } from './score-audio.js';
import { t } from '../i18n/index.js';

// Edits are isolated in this workstation. Export contains the fully expanded,
// validated score, including every marker and numeric key, ready for version control.
export function openTimeline(renderer, scene, raid, audio) {
  const panel=document.createElement('main'); panel.className='vfxTimeline';
  panel.innerHTML=`<header><small>VFX / 60 FPS</small><h1>${t('Skill timeline')}</h1><p data-status role="status"></p>
    <div data-recovery hidden><button data-export-stored>${t('Export the stored draft')}</button><button data-discard>${t('Discard')}</button></div></header>
    <select data-score aria-label="${t('Skill timeline')}"></select><div class="tlTransport"><button data-play></button><button data-back>−1f</button><button data-next>+1f</button><output></output></div>
    <input type="range" min="0" step="1" data-seek aria-label="${t('Playhead')}"><div data-phase></div><div data-tracks></div>
    <div class="tlHistory"><button data-undo>${t('Undo')}</button><button data-redo>${t('Redo')}</button></div>
    <details data-import><summary>${t('Import JSON')}</summary><label>${t('Paste JSON')}<textarea data-paste rows="3"></textarea></label>
    <button data-import-paste>${t('Import JSON')}</button><label>${t('Import file')} <input data-file type="file" accept=".json,application/json"></label></details>
    <fieldset data-inspector><legend data-clip></legend><p data-lock></p><div data-typed-fields></div><p data-emission-span></p><fieldset data-lane-controls></fieldset><div class="tlTiming"><label>${t('Offset (frames)')} <input data-offset type="number" min="0" step="1"></label><label>${t('Length (frames)')} <input data-length type="number" min="1" step="1"></label></div><label>${t('Keyframes')} (JSON) <input data-keys></label><label>${t('Easing')} <select data-ease></select></label>
    <button data-make-constant></button><button data-apply>${t('Apply curve')}</button><button data-reset>${t('Reset score')}</button><button data-export>${t('Export JSON')}</button><section data-cutoffs hidden><h3>${t(K.cutoffAdvice)}</h3><ul></ul></section></fieldset>`;
  document.body.append(panel);
  const el=name=>panel.querySelector(`[data-${name}]`), seek=el('seek'), list=el('score');
  for(const s of Object.values(scores)) list.add(new Option(`${s.template} · ${s.actor} / ${t(s.name)}`,s.id));
  for(const e of ['easeIn','easeOut','exp','step']) el('ease').add(new Option(e));
  let draft, score, selected=0, revision=0, frame=0, playing=false, last=performance.now(), dirty=true, subject;
  const transport=new Transport();
  const drafts=new Map(), voice=new ScoreAudio(), p=raid.player;
  Object.assign(p,{x:100,z:103,face:.12}); raid.world.place(p); renderer.setWorld(raid.world); scene.bindRaid(raid);
  scene.opts.dof=false; scene.opts.rain=0; scene.opts.steady=matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Keep drafts with the old screen tracks intact in their former namespace.
  const storage={getItem:key=>localStorage.getItem(key), setItem:(key,value)=>localStorage.setItem(key,value), removeItem:key=>localStorage.removeItem(key)};
  function pause() { playing=false; voice.update(audio,null); el('play').textContent=t('Play'); }
  function go(n) { pause(); frame=Math.max(0,Math.min(score.end,n)); dirty=true; }
  const lanes=createTimelineLanes(el,{select:inspect, commit, report:show, pause, isBlocked:()=>!!draft.refusal});
  const inspector=createTimelineInspector(el,commit);
  function inspect(i,key=null) {
    selected=i; const tr=score.tracks[i], reason=lockReason(tr);
    el('clip').textContent=`${tr.channel} · ${tr.trigger} + ${tr.offset}f`;
    el('lock').textContent=reason; el('lock').hidden=!reason;
    el('offset').value=tr.offset; el('length').value=tr.length;
    el('keys').value=JSON.stringify(tr.keys); el('ease').value=tr.easing;
    for(const name of ['offset','length','keys','ease','apply']) el(name).disabled=!!draft.refusal || !!reason;
    lanes.inspect(i,key); inspector.inspect(score,i,!!reason,!!draft.refusal);
  }
  function show(message) {
    el('status').textContent=message;
    el('recovery').hidden=!draft.refusal;
    for(const name of ['reset','file','import-paste','lane-controls']) el(name).disabled=!!draft.refusal;
    el('undo').disabled=!draft.canUndo; el('redo').disabled=!draft.canRedo;
  }
  function refresh(i, at, key=null) {
    score=draft.score; seek.max=score.end;
    lanes.render(score); inspector.showCutoffs(score); inspect(Math.min(i,score.tracks.length-1),key); go(at);
  }
  function load(id) {
    ++revision;
    if(!drafts.has(id)) drafts.set(id,createTimelineDraft(scores[id],storage));
    draft=drafts.get(id);
    let message='';
    try { draft.load(); } catch(error) { message=error.message; }
    refresh(0,0); list.value=id; el('file').value=''; el('paste').value='';
    raid.enemies.length=0; p.hidden=score.template==='B'; subject=p;
    if(p.hidden){subject=raid.spawnEnemy(score.actorKind||score.actor,p.x,p.z,{state:'hunt'});subject.face=p.face; if(subject.flier)subject.ay=p.fy+2;}
    else p.classId=score.actor;
    scene.clearDistrictEffects(); show(message || draft.refusal);
  }
  // All completed edits (including a drag release) refresh from the
  // persisted snapshot. Keep refused input visible so the author can correct it.
  function change(action, message=t('Draft saved'), i=selected, at=frame, key=null) {
    try { action(); ++revision; refresh(i,at,key); show(message); }
    catch(error) { show(error.message); }
  }
  function commit(result,i=selected,key=null,message) {
    if(result.error) { show(result.error); return; }
    change(()=>draft.store(result.score),message,i,frame,key);
  }
  list.onchange=()=>load(list.value); seek.oninput=()=>go(+seek.value);
  el('back').onclick=()=>go(Math.ceil(frame)-1); el('next').onclick=()=>go(Math.floor(frame)+1);
  el('play').onclick=()=>{if(playing)return pause();if(frame>=score.end)go(0); audio.start(); transport.clear(); transport.start(score,{},score.wind,frame);
    transport.casts[0].last=frame===0?-1:frame; playing=true;last=performance.now();el('play').textContent=t('Pause');};
  function apply(message) {
    const tr=score.tracks[selected], reason=lockReason(tr);
    if(reason) { show(reason); return; }
    // Timing fields use the same commands as the handles. In particular a
    // typed length is validated as entered, never clamped to the phase.
    const offset=el('offset').valueAsNumber, length=el('length').valueAsNumber;
    let result={score};
    if(offset!==tr.offset) result=moveClip(score,selected,startOf(score,tr)-score.phases[tr.phase][0]+offset-tr.offset);
    if(!result.error && length!==tr.length) result=trimClip(result.score,selected,'end',length);
    if(!result.error && el('ease').value!==tr.easing) result=setField(result.score,selected,'easing',el('ease').value);
    if(!result.error && el('keys').value!==JSON.stringify(tr.keys)) {
      // The advanced field replaces a whole curve atomically (including key
      // count changes); the TE2 store validates it before changing history.
      try {
        const keys=JSON.parse(el('keys').value);
        if(!Array.isArray(keys) || !keys.every(k=>Array.isArray(k) && k.length===2)) throw Error(t('Use frame and value pairs.'));
        result.score=structuredClone(result.score); result.score.tracks[selected].keys=keys;
      } catch(error) { show(error.message); return; }
    }
    commit(result,selected,null,message);
  }
  el('apply').onclick=()=>apply(t('Curve saved'));
  for(const name of ['offset','length','keys','ease']) el(name).onchange=()=>apply();
  el('reset').onclick=()=>change(()=>draft.store(scores[score.id]),t('Draft saved'),0,0);
  el('undo').onclick=()=>change(draft.undo); el('redo').onclick=()=>change(draft.redo);
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase()!=='z') return;
    if(event.target.isContentEditable || event.target.closest?.('textarea,input:not([type="range"])')) return;
    const button=el(event.shiftKey?'redo':'undo');
    if(!button.disabled) { event.preventDefault(); button.click(); }
  });
  function download(text) {
    const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
    const a=document.createElement('a'); a.href=url; a.download=score.id+'.json';
    try { a.click(); } finally { setTimeout(()=>URL.revokeObjectURL(url),1000); }
  }
  el('export').onclick=()=>download(JSON.stringify(score,null,2));
  el('export-stored').onclick=()=>change(()=>draft.exportStored(download),'');
  el('discard').onclick=()=>change(draft.discardStored,'');
  el('import-paste').onclick=()=>change(()=>draft.importJSON(el('paste').value));
  el('file').onchange=async event=>{
    const file=event.target.files[0]; if(!file) return;
    const request=++revision; event.target.value='';
    try {
      const text=await file.text();
      if(revision===request) change(()=>draft.importJSON(text));
    } catch(error) { if(revision===request) show(error.message); }
  };
  new ResizeObserver(()=>dirty=true).observe(renderer.canvas);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  function tick(now) {
    if(playing){
      transport.advance((now-last)/1000,cue=>audio.play(cue));
      frame=transport.casts[0]?.frame??score.end; dirty=true; if(frame===score.end) pause();
    } last=now;
    if(dirty){dirty=false;const state=sample(score,frame), anchor={actor:subject,x:p.x,z:p.z,fy:subject.ay??p.fy,face:p.face};
      // These sheets belong to the placed object or shell endpoint. Leave the
      // operator in view as a separate reference when stepping their contact.
      const placed=score.id==='markerGrenade' || score.id==='deploySentry';
      if(placed) {
        anchor.x+=3*Math.cos(anchor.face); anchor.z+=3*Math.sin(anchor.face);
        anchor.fy=raid.world.floorAt(anchor.x,anchor.z);
      }
      const cast={score,state,anchor}; scene.scoreView={casts:[cast],focus:cast,poses:new Map([[subject,state.channels]])};
      if(playing)voice.update(audio,cast);
      seek.value=Math.floor(frame);panel.querySelector('output').textContent=`${Math.floor(frame)} / ${score.end}f · ${(state.channels.movement??0).toFixed(3)} m`;
      el('phase').textContent=state.phase;panel.style.setProperty('--head',`${100*frame/score.end}%`);
      const aspect=renderer.canvas.clientWidth/Math.max(1,renderer.canvas.clientHeight), shift=aspect>1?3.8:0, wide=Math.max(1,1.28/aspect);
      scene.cam.free={ex:p.x+shift+2*wide,ey:p.fy+7.2*wide,ez:p.z+13*wide,tx:p.x+shift,ty:p.fy+1,tz:p.z,fov:.74,ext:30};
      scene.time=raid.time=state.visual/60;
      renderer.render(scene.build(raid,{aimX:p.x+3,aimZ:p.z,hideAim:placed},0,aspect));
    } requestAnimationFrame(tick);
  }
  load('piercingLine'); requestAnimationFrame(tick);
}

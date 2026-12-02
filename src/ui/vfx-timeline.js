import { scores, readEdit } from '../vfx/library.js';
import { PHASES, curve, sample, startOf, validate } from '../vfx/score.js';
import { Transport } from '../vfx/transport.js';
import { ScoreAudio } from './score-audio.js';
import { t } from '../i18n/index.js';

// Edits are isolated in this workstation. Export contains the fully expanded,
// validated score, including every marker and numeric key, ready for version control.
export function openTimeline(renderer, scene, raid, audio) {
  const panel=document.createElement('main'); panel.className='vfxTimeline';
  panel.innerHTML=`<header><small>VFX / 60 FPS</small><h1>${t('Skill timeline')}</h1></header>
    <select data-score aria-label="${t('Skill timeline')}"></select><div class="tlTransport"><button data-play></button><button data-back>−1f</button><button data-next>+1f</button><output></output></div>
    <input type="range" min="0" step="1" data-seek aria-label="${t('Playhead')}"><div data-phase></div><div data-tracks></div>
    <fieldset><legend data-clip></legend><div class="tlTiming"><label>${t('Offset (frames)')} <input data-offset type="number" min="0" step="1"></label><label>${t('Length (frames)')} <input data-length type="number" min="1" step="1"></label></div><label>${t('Keyframes')} <input data-keys></label><label>${t('Easing')} <select data-ease></select></label>
    <button data-apply>${t('Apply curve')}</button><button data-reset>${t('Reset score')}</button><button data-export>${t('Export JSON')}</button></fieldset><p data-status role="status"></p>`;
  document.body.append(panel);
  const el=name=>panel.querySelector(`[data-${name}]`), seek=el('seek'), list=el('score');
  for(const s of Object.values(scores)) list.add(new Option(`${s.template} · ${s.actor} / ${t(s.name)}`,s.id));
  for(const e of ['easeIn','easeOut','exp','step']) el('ease').add(new Option(e));
  let score, tr, frame=0, playing=false, last=performance.now(), dirty=true, subject;
  const transport=new Transport();
  const drafts=new Map(), voice=new ScoreAudio(), p=raid.player;
  Object.assign(p,{x:100,z:103,face:.12}); raid.world.place(p); renderer.setWorld(raid.world); scene.bindRaid(raid);
  scene.opts.dof=false; scene.opts.rain=0; scene.opts.steady=matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Keep the original template drafts intact; they predate the authored sheets.
  const storage=id=>'vfx-score:2:'+id;
  function pause() { playing=false; voice.update(audio,null); el('play').textContent=t('Play'); }
  function go(n) { pause(); frame=Math.max(0,Math.min(score.end,n)); dirty=true; }
  function inspect(i) {
    tr=score.tracks[i]; el('clip').textContent=`${tr.channel} · ${tr.trigger} + ${tr.offset}f`;
    el('offset').value=tr.offset; el('length').value=tr.length;
    el('keys').value=JSON.stringify(tr.keys); el('ease').value=tr.easing;
    for(const b of el('tracks').querySelectorAll('button')) b.setAttribute('aria-pressed',String(+b.dataset.i===i));
    el('apply').disabled=tr.channel==='GlobalTimeScale';
  }
  function lanes() {
    const rows=el('tracks'); rows.replaceChildren();
    for(const phase of PHASES) {
      const h=document.createElement('h2'); h.textContent=`${phase}   ${score.phases[phase].join('–')}f`; rows.append(h);
      score.tracks.forEach((clip,i)=>{if(clip.phase!==phase)return;
        const b=document.createElement('button'), lane=document.createElement('span'), path=document.createElementNS('http://www.w3.org/2000/svg','svg');
        b.dataset.i=i; b.textContent=clip.channel; lane.className='tlLane';
        path.setAttribute('viewBox','0 0 100 20');path.setAttribute('preserveAspectRatio','none');path.style.left=`${100*startOf(score,clip)/score.end}%`;path.style.width=`${100*clip.length/score.end}%`;
        const values=Array.from({length:31},(_,j)=>curve(clip,clip.length*j/30)), lo=Math.min(...values,0), hi=Math.max(...values,lo+.01);
        const line=document.createElementNS(path.namespaceURI,'polyline');line.setAttribute('points',values.map((v,j)=>`${j*100/30},${17-14*(v-lo)/(hi-lo)}`).join(' '));path.append(line);lane.append(path);b.append(lane); b.onclick=()=>inspect(i); rows.append(b);
      });
    }
  }
  function load(id,reset=false) {
    let s=drafts.get(id); if(!s&&!reset) try {const raw=JSON.parse(localStorage.getItem(storage(id))); if(raw)s=readEdit(scores[id],raw);} catch {}
    score=reset || !s ? structuredClone(scores[id]) : s; drafts.set(id,score); list.value=id;
    raid.enemies.length=0; p.hidden=score.template==='B'; subject=p;
    if(p.hidden){subject=raid.spawnEnemy(score.actorKind||score.actor,p.x,p.z,{state:'hunt'});subject.face=p.face; if(subject.flier)subject.ay=p.fy+2;}
    else p.classId=score.actor;
    seek.max=score.end; go(0); scene.clearDistrictEffects(); lanes(); inspect(0); el('status').textContent='';
  }
  list.onchange=()=>load(list.value); seek.oninput=()=>go(+seek.value);
  el('back').onclick=()=>go(Math.ceil(frame)-1); el('next').onclick=()=>go(Math.floor(frame)+1);
  el('play').onclick=()=>{if(playing)return pause();if(frame>=score.end)go(0); audio.start(); transport.clear(); transport.start(score,{},score.wind,frame);
    transport.casts[0].last=frame===0?-1:frame; playing=true;last=performance.now();el('play').textContent=t('Pause');};
  el('apply').onclick=()=>{const i=score.tracks.indexOf(tr);try {
    const edited=structuredClone(score); Object.assign(edited.tracks[i],{offset:el('offset').valueAsNumber,length:el('length').valueAsNumber,keys:JSON.parse(el('keys').value),easing:el('ease').value});
    // The held lens peak and the first recovery key are one shared boundary.
    // Keep peak edits possible without requiring two simultaneous lane edits.
    if(tr.channel==='radial' && (tr.phase==='Impact'||tr.phase==='Dissipation')) {
      const other=edited.tracks.find(t=>t.channel==='radial' && t.phase===(tr.phase==='Impact'?'Dissipation':'Impact'));
      const peak=edited.tracks[i].keys[0][1];
      if(peak!==tr.keys[0][1] && other) {
        if(other.phase==='Impact') for(const k of other.keys)k[1]=peak;
        else other.keys[0][1]=peak;
      }
    }
    validate(edited);
    localStorage.setItem(storage(score.id),JSON.stringify(edited)); score=edited;drafts.set(score.id,score);lanes();inspect(i);go(frame);el('status').textContent=t('Curve saved');
  }catch(e){el('status').textContent=e.message;}};
  el('reset').onclick=()=>{localStorage.removeItem(storage(score.id));load(score.id,true);};
  el('export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(score,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=score.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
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
      seek.value=Math.floor(frame);panel.querySelector('output').textContent=`${Math.floor(frame)} / ${score.end}f`;
      el('phase').textContent=state.phase+(state.held?' · ×0':'');panel.style.setProperty('--head',`${100*frame/score.end}%`);
      const aspect=renderer.canvas.clientWidth/Math.max(1,renderer.canvas.clientHeight), shift=aspect>1?3.8:0, wide=Math.max(1,1.28/aspect);
      scene.cam.free={ex:p.x+shift+2*wide,ey:p.fy+7.2*wide,ez:p.z+13*wide,tx:p.x+shift,ty:p.fy+1,tz:p.z,fov:.74,ext:30};
      scene.time=raid.time=state.visual/60;
      renderer.render(scene.build(raid,{aimX:p.x+3,aimZ:p.z,hideAim:placed},0,aspect));
    } requestAnimationFrame(tick);
  }
  load('piercingLine'); requestAnimationFrame(tick);
}

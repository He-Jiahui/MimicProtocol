import { PHASES, curve, startOf } from '../vfx/score.js';
import { emissionFrames, family, addClip, copyClipFrom, removeClip, repeatClip, moveClip, trimClip,
  addKey, removeKey, setKey, setEdge, stretchClip } from '../vfx/score-edit.js';
import { t } from '../i18n/index.js';

const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
export const frameToPixel = (frame, end, width) => frame / end * width;
export const pixelToFrame = (pixel, end, width) => Math.round(pixel / width * end);

// Use the original window to find its neighbours. A large pointer jump must
// not teleport a packet through another packet into a gap on the other side.
export function dragWindow(score, i, part, delta) {
  const clip = score.tracks[i], start = startOf(score, clip), end = start + clip.length;
  let [left, right] = score.phases[clip.phase];
  for (const other of score.tracks) {
    if (other === clip || other.channel !== clip.channel) continue;
    const a = startOf(score, other), b = a + other.length;
    if (b <= start) left = Math.max(left, b);
    if (a >= end) right = Math.min(right, a);
  }
  if (part === 'start') return {start:clamp(start + delta, left, end - 1), end};
  if (part === 'end') return {start, end:clamp(end + delta, start + 1, right)};
  const at = clamp(start + delta, left, right - clip.length);
  return {start:at, end:at + clip.length};
}

export function lockReason(clip) {
  switch (clip.channel) {
    case 'shake': return t('Locked to release: camera recovery has fixed timing and decay.') + ` τ ${clip.tau}`;
    case 'voice': return t('Locked three frames before contact for the recorded line.');
    case 'hit': case 'glint': return t('Locked to the contact frame.');
    default: return '';
  }
}
const valueRange = channel => ['movement','animation'].includes(channel) ? [-1,1] : [0,channel === 'shake' ? 12 : 1.5];
const channels = ['body','trail','dust','movement','animation','orbit','decal','rumble','tailTone'];
const percent = (value, total) => `${frameToPixel(value,total,100)}%`;
const make = (tag, cls) => Object.assign(document.createElement(tag), {className:cls});
const svg = tag => document.createElementNS('http://www.w3.org/2000/svg',tag);

export function createTimelineLanes(el, {select, commit, report, pause, isBlocked}) {
  const tracks = el('tracks'), controls = el('lane-controls');
  controls.innerHTML = `<div class="tlActions"><button data-earlier>${t('Earlier')}</button><button data-later>${t('Later')}</button><button data-remove>${t('Remove')}</button></div>
    <details data-commands><summary>${t('Clip commands')}</summary>
      <label>${t('Channel to add')} <select data-channel></select></label><label>${t('Phase')} <select data-target-phase></select></label>
      <label>${t('Start in phase (frames)')} <input data-at type="number" step="1"></label>
      <button data-add>${t('Add')}</button><button data-copy>${t('Copy')}</button>
      <label>${t('New length (frames)')} <input data-size type="number" step="1"></label>
      <button data-trim-start>${t('Trim start')}</button><button data-trim-end>${t('Trim end')}</button><button data-stretch>${t('Stretch keys')}</button>
    </details>
    <details data-key-tools><summary>${t('Key handles')}</summary><label>${t('Key')} <select data-key-index></select></label>
      <label>${t('Frame in clip')} <input data-key-frame type="number" step="1"></label><label>${t('Value')} <input data-key-value type="number" step="any"></label>
      <button data-add-key>${t('Add key')}</button><button data-set-key>${t('Set key')}</button><button data-remove-key>${t('Remove key')}</button>
    </details>
    <details data-packet><summary>${t('Body packet')}</summary><label>${t('Copies')} <input data-copies type="number" value="1" min="1" max="5"></label>
      <label>${t('Onset gap (frames)')} <input data-gap type="number" step="1"></label><label>${t('Gain per copy')} <input data-gain type="number" value="1" step="0.05" min="0.5" max="1"></label><button data-repeat>${t('Repeat')}</button>
      <label>${t('Edge duration (frames)')} <input data-duration type="number" value="1" min="1"></label>
      <div>${t('Appear')} <button data-cut-in>${t('Cut')}</button><button data-rise>${t('Rise')}</button></div>
      <div>${t('Disappear')} <button data-cut-out>${t('Cut')}</button><button data-fade>${t('Fade')}</button></div>
    </details>`;
  for (const ch of channels) el('channel').add(new Option(t(ch),ch));
  for (const phase of PHASES) el('target-phase').add(new Option(t(phase),phase));
  const groups = new Map([['Contact',t('Contact')],['Camera',t('Camera')],['Body packets',t('Body packets')],['Emission',t('Emission')],['Curves',t('Curves')]]);
  let score, index, key, rows = [], drag;
  const num = name => el(name).valueAsNumber;
  const clip = () => score.tracks[index];
  const local = c => startOf(score,c) - score.phases[c.phase][0];
  const edit = (op,...args) => commit(op(score,index,...args));
  function nudge(delta) { edit(moveClip,local(clip()) + delta); }
  const remove = () => edit(removeClip);
  el('earlier').onclick = () => nudge(-1);
  el('later').onclick = () => nudge(1);
  el('remove').onclick = remove;
  el('add').onclick = () => commit(addClip(score,el('channel').value,el('target-phase').value,num('at')), score.tracks.length);
  el('copy').onclick = () => commit(copyClipFrom(score,score,index,num('at'),el('target-phase').value),score.tracks.length);
  el('repeat').onclick = () => edit(repeatClip,num('copies'),num('gap'),num('gain'));
  for (const edge of ['start','end']) el(`trim-${edge}`).onclick = () => edit(trimClip,edge,num('size'));
  el('stretch').onclick = () => edit(stretchClip,num('size'));
  for (const [button,edge,mode] of [['cut-in','appear','cut'],['rise','appear','rise'],['cut-out','disappear','cut'],['fade','disappear','fade']]) {
    el(button).onclick = () => edit(setEdge,edge,mode,num('duration'));
  }
  function insert(f,v) {
    const result = addKey(score,index,f,v);
    commit(result,index,result.score?.tracks[index].keys.findIndex(([frame]) => frame === f));
  }
  el('add-key').onclick = () => insert(num('key-frame'),num('key-value'));
  el('set-key').onclick = () => commit(setKey(score,index,key,num('key-frame'),num('key-value')),index,key);
  el('remove-key').onclick = () => edit(removeKey,key);
  el('key-index').onchange = () => select(index,el('key-index').value === '' ? null : +el('key-index').value);
  document.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','Delete'].includes(event.key) || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || drag || isBlocked()) return;
    if (event.target.closest?.('input,select,textarea,[contenteditable=true]')) return;
    event.preventDefault();
    if (event.key === 'Delete') key == null ? remove() : edit(removeKey,key);
    else nudge(event.key === 'ArrowRight' ? 1 : -1);
  });

  function draw(row, c) {
    const {bar, line, dots} = row, [lo,hi] = valueRange(c.channel);
    row.button.setAttribute('aria-label',`${t(c.phase)} · ${t(family(c.channel).family)} · ${t(c.channel)} · ${startOf(score,c)}f`);
    const y = v => 100 * (hi - v) / (hi - lo);
    bar.style.left = percent(startOf(score,c),score.end);
    bar.style.width = percent(c.length,score.end);
    if (row.ticks) {
      bar.style.setProperty('--birth-span',percent(c.length-c.life,c.length));
      const cohorts = new Map();
      for (const frame of emissionFrames(score,c)) cohorts.set(frame, (cohorts.get(frame) ?? 0) + 1);
      // Coincident births share a tick; its height shows how many start together.
      row.ticks.setAttribute('d', [...cohorts].map(([f,n]) => `M${100*f/c.length} 0v${14+6*(n-1)}`).join(' '));
    }
    line.setAttribute('points',Array.from({length:31},(_,j) => `${100*j/30},${y(curve(c,c.length*j/30))}`).join(' '));
    if (row.locked) return;
    while (dots.children.length > c.keys.length) dots.lastChild.remove();
    c.keys.forEach(([f,v],k) => {
      const dot = dots.children[k] || dots.appendChild(make('i','tlKey'));
      dot.dataset.key = k; dot.style.left = percent(f,c.length); dot.style.top = `${y(v)}%`;
      dot.classList.toggle('active', row.i === index && k === key);
    });
  }
  function makeRow(c,i) {
    const row = make('div','tlRow'), button = make('button',''), lane = make('div','tlLane'), bar = make('div','tlBar');
    const graph = svg('svg'), line = svg('polyline'), dots = make('span','tlDots');
    const locked = lockReason(c);
    row.dataset.row = i; button.dataset.i = i; button.textContent = t(c.channel); button.onclick = () => select(i);
    let ticks;
    if (c.channel === 'trail' || c.channel === 'dust') {
      bar.classList.add('tlEmitter'); ticks = svg('path');
      ticks.setAttribute('stroke','#ffc77c'); ticks.setAttribute('vector-effect','non-scaling-stroke');
      graph.append(ticks);
    }
    graph.setAttribute('viewBox','0 0 100 100'); graph.setAttribute('preserveAspectRatio','none'); graph.append(line);
    bar.dataset.part = 'move'; bar.append(graph,dots); lane.append(bar); row.append(button,lane);
    if (locked) {
      row.classList.add('locked'); row.title = locked;
      if (family(c.channel).family === 'Contact') bar.classList.add('tlMarker');
    } else {
      for (const edge of ['start','end']) { const handle = make('i','tlEdge'); handle.dataset.part = edge; bar.append(handle); }
    }
    if (c.channel === 'movement') { const note = make('small','tlLaneNote'); note.textContent = t('movement, metres along facing, drawn only'); row.append(note); }
    return {row,button,lane,bar,line,dots,ticks,locked,i};
  }
  function render(next) {
    cancel();
    const same = score?.id === next.id && score.tracks.length === next.tracks.length && score.tracks.every((c,i) => c.phase === next.tracks[i].phase && c.channel === next.tracks[i].channel);
    score = next;
    if (!same) {
      tracks.replaceChildren(); rows = next.tracks.map(makeRow);
      // The capture tool indexes channel buttons in score order. CSS order
      // groups the rows visually, including newly appended clips in old phases.
      let order = 0;
      for (const phase of PHASES) {
        const h = make('h2',''); h.textContent = `${t(phase)}   ${score.phases[phase].join('–')}f`; h.style.order = order++; tracks.append(h);
        for (const [name,label] of groups) {
          const members = rows.filter(({i}) => next.tracks[i].phase === phase && family(next.tracks[i].channel).family === name);
          if (!members.length) continue;
          const heading = make('h3',''); heading.textContent = label; heading.style.order = order++; tracks.append(heading);
          for (const {row} of members) row.style.order = order++;
        }
      }
      tracks.append(...rows.map(r => r.row));
    }
    rows.forEach((row,i) => draw(row,next.tracks[i]));
  }
  function inspect(i,k = null) {
    const old = rows[index]; index = i; key = k;
    const c = clip(), locked = !!lockReason(c), selected = rows[i];
    old?.button.setAttribute('aria-pressed','false'); selected.button.setAttribute('aria-pressed','true');
    if (old && old !== selected) draw(old,score.tracks[old.i]);
    draw(selected,c);
    el('channel').value = locked ? 'body' : c.channel; el('target-phase').value = c.phase;
    el('at').value = local(c) + c.length; el('size').value = el('gap').value = c.length;
    for (const name of ['earlier','later','remove','copy','size','trim-start','trim-end','stretch']) el(name).disabled = locked;
    el('packet').hidden = c.channel !== 'body'; el('key-tools').hidden = locked && c.channel !== 'glint';
    const picker = el('key-index'); picker.replaceChildren(new Option(t('No key'),''));
    c.keys.forEach(([f,v],j) => { if (!locked || j === 0) picker.add(new Option(`${f}f · ${v}`,j)); });
    picker.value = k ?? ''; const pair = c.keys[k] || c.keys[0];
    el('key-frame').value = pair[0]; el('key-value').value = pair[1]; el('key-frame').disabled = locked;
    el('add-key').disabled = locked; el('remove-key').disabled = locked || k == null || k === 0 || k === c.keys.length-1;
    el('set-key').disabled = k == null;
  }

  function cancel() {
    if (!drag) return;
    const {lane,i,id} = drag; drag = null;
    if (lane.hasPointerCapture(id)) lane.releasePointerCapture(id);
    draw(rows[i],score.tracks[i]);
  }
  tracks.onpointerdown = event => {
    const lane = event.target.closest('.tlLane');
    if (!lane || event.button !== 0 || !event.isPrimary || drag) return;
    const i = +lane.parentElement.dataset.row, k = event.target.dataset.key;
    event.preventDefault(); rows[i].button.focus({preventScroll:true});
    select(i,k == null ? null : +k);
    if (isBlocked()) return;
    if (rows[i].locked) { report(rows[i].locked); return; }
    const part = k != null ? 'key' : event.target.closest('[data-part]')?.dataset.part;
    if (!part) return;
    pause(); lane.setPointerCapture(event.pointerId);
    drag = {i,id:event.pointerId,lane,part,k:+k,x:event.clientX,y:event.clientY,width:lane.clientWidth,height:rows[i].dots.clientHeight};
  };
  function preview(event) {
    const {i,k,x,y,width,height,part} = drag, c = score.tracks[i];
    const delta = pixelToFrame(event.clientX-x,score.end,width);
    if (part === 'key') {
      const [f,v] = c.keys[k], [lo,hi] = valueRange(c.channel);
      const at = k === 0 || k === c.keys.length-1 ? f : clamp(f+delta,c.keys[k-1][0]+1,c.keys[k+1][0]-1);
      const gain = event.clientY === y ? v : +clamp(v+(y-event.clientY)*(hi-lo)/height,lo,hi).toFixed(3);
      return at === f && gain === v ? null : setKey(score,i,k,at,gain);
    }
    const {start,end} = dragWindow(score,i,part,delta);
    if (part === 'move') return start === startOf(score,c) ? null : moveClip(score,i,start-score.phases[c.phase][0]);
    return end-start === c.length ? null : trimClip(score,i,part,end-start);
  }
  tracks.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    const result = preview(event), i = drag.i;
    draw(rows[i],result?.score?.tracks[i] ?? score.tracks[i]);
    report(result?.error ?? '');
  };
  tracks.onpointerup = event => {
    if (drag?.id !== event.pointerId) return;
    const result = preview(event), {i,k,part} = drag; cancel();
    if (result) commit(result,i,part === 'key' ? k : null);
  };
  tracks.onpointercancel = tracks.onlostpointercapture = event => { if (drag?.id === event.pointerId) cancel(); };
  tracks.ondblclick = event => {
    const lane = event.target.closest('.tlLane'); if (!lane || isBlocked()) return;
    const i = +lane.parentElement.dataset.row; select(i);
    if (rows[i].locked) { report(rows[i].locked); return; }
    const rect = lane.getBoundingClientRect(), graph = rows[i].dots.getBoundingClientRect(), [lo,hi] = valueRange(clip().channel);
    const f = pixelToFrame(event.clientX-rect.left,score.end,rect.width) - startOf(score,clip());
    insert(f,+clamp(hi-(event.clientY-graph.top)/graph.height*(hi-lo),lo,hi).toFixed(3));
  };
  return {render,inspect};
}

// Times are half-open intervals in 60 Hz storyboard frames. Keys are relative to a clip.
export const PHASES = ['Anticipation', 'Impact', 'Dissipation'];
const [A, I, D] = PHASES;
// Rows: channel, phase-relative offset, length, first value, last value, options.
// A/B remain starting recipes. Shipped sheets provide their own phase rows.
const clock = hold => ['GlobalTimeScale',0,hold,1,1,{marker:'impact',easing:'step',keys:[[0,1],[0,0],[hold,1]]}];
const attack = ({hold, sound, post}) => [
  clock(hold),
  ['animation',0,hold,-.45,-.45], ['body',0,hold,1,1], ['hit',0,1,1,1,{cue:sound}], [post,0,hold,.88,.88],
];
const decay = ({tail,post},player) => [
  ['body',0,Math.ceil(tail*.52),.95,0], ['shake',0,12,player?6:7,0,{easing:'exp',tau:player?2.2:2.5}],
  [post,0,player?7:4,.88,0], ['dust',2,tail-2,.8,0,{life:player?Math.min(22,tail-2):9,noise:{amp:.14,hz:2.2}}],
];
export const TEMPLATES={
  A: {
    [A]: ({wind:w})=>[
      ['animation',0,w,0,1], ['decal',0,w,.25,.85], ['movement',0,w,0,-.17], ['rumble',0,w,.03,.33],
      ['orbit',1,w-1,1,.12], ['zoom',1,w-1,0,.025], ['color',2,w-2,0,.16], ['vignette',2,w-2,0,.28],
    ],
    [I]: spec=>[...attack(spec), ['movement',0,spec.hold,.22,.22], ['orbit',0,spec.hold,1.05,1.05],
      ['flash',0,1,1,0,{life:1}], ['zoom',0,spec.hold,.06,.06], ['color',0,spec.hold,.75,.75],
      ['distortion',0,spec.hold,.8,0], ['blur',0,spec.hold,.18,0], ...(spec.max?[['negativeLines',0,spec.hold,1,1]]:[])],
    [D]: spec=>[...decay(spec,true), ['animation',0,8,-.45,0], ['movement',0,8,.22,0], ['zoom',0,spec.tail,.06,0], ['color',0,Math.ceil(spec.tail*.8),.75,0],
      ['tailTone',0,12,.16,0], ['trail',0,spec.tail,1,0,{life:10,moveRate:.5,scaleRate:1}]],
  },
  B: {
    [A]: ({wind:w})=>[['animation',0,w,0,1],['decal',0,w,.25,.85]],
    [I]: attack,
    [D]: spec=>decay(spec,false),
  },
};
export function compose(spec, sheet) {
  if (sheet) spec = {...spec, wind:sheet.wind, tail:sheet.tail, phrases:sheet.phrases};
  const player = spec.template === 'A', hit = spec.wind, hold = spec.max ? 3 : 2;
  const release = hit + hold, end = release + spec.tail;
  const phases = { [A]: [0, hit], [I]: [hit, release], [D]: [release, end] };
  const tracks = [];
  function clip(phase, channel, offset, length, from, to, extra = {}) {
    const trigger = phase === A ? 'open' : 'impact';
    const start = phases[phase][0] + offset;
    tracks.push({ phase, channel, trigger, offset: start - (trigger === 'impact' ? hit : 0), length,
      easing: phase === A ? 'easeIn' : 'easeOut', keys: [[0, from], [length, to]], ...extra });
  }
  const args={...spec,hold,post:player?'radial':spec.post};
  for(const phase of PHASES) {
    if(sheet && phase===I) clip(I,...clock(hold));
    for(const row of sheet ? sheet.tracks[phase] : TEMPLATES[spec.template][phase](args)) clip(phase,...row);
    if(sheet && phase===I && spec.max) clip(I,'negativeLines',0,hold,1,1);
  }
  // A recorded line, if a kit has one, is cued three frames before contact.
  // Unvoiced kits do not allocate a silent lane or count it toward coverage.
  if(player && spec.voice) clip(A,'voice',hit-3,1,1,1,{cue:spec.voice});
  const score = { ...spec, profile: 'skillVfx', fps: 60, phases, markers: {open: 0, impact: hit}, end, tracks };
  validate(score);
  return score;
}
export const startOf = (s, tr) => s.markers[tr.trigger] + tr.offset;
const shapes = new Set('shear airstrike ruptureFront cinder rupture rimeNova siphon drag wardBreak chain infection sparkNova downburst laser bolt thrust wake salvo fan frostBolt gate crown storm pool seal orb inkStamp sentryFoot sentryFan'.split(' '));
const drifts = new Set(['rise','fall','wake','inward','ground']);
const instruments = new Set('GlobalTimeScale animation movement body orbit trail dust flash rumble hit tailTone voice shake zoom radial color vignette distortion blur decal negativeLines'.split(' '));
export function validate(s) {
  function need(ok, rule) { if (!ok) throw new Error(`${s.id}: ${rule}`); }
  const p = s.phases, h = s.max ? 3 : 2;
  need(s.profile === 'skillVfx' && ['A','B'].includes(s.template) && s.fps === 60, 'unknown score format');
  need(Object.keys(p).length === 3 && PHASES.every(k => Array.isArray(p[k]) && p[k].every(Number.isInteger)), 'three phase windows required');
  need(p[A][0] === 0 && p[A][1] > 0 && p[A][1] === p[I][0] && p[I][1] === p[D][0] && p[D][1] === s.end && p[D][1]-p[D][0] >= h*3, 'phase boundaries');
  need(s.markers.open === 0 && s.markers.impact === p[I][0] && p[I][1]-p[I][0] === h, 'impact anchor');
  need(s.wind === p[I][0] && s.tail === s.end-p[D][0], 'transport and phase lengths disagree');
  const lanes = new Map();
  for (const t of s.tracks) {
    const at = startOf(s,t), w = p[t.phase];
    need(w && Number.isInteger(at) && t.offset >= 0 && Number.isInteger(t.length) && t.length > 0 && at >= w[0] && at+t.length <= w[1], 'clip outside its phase');
    need(instruments.has(t.channel), 'unknown channel');
    need(t.trigger===(t.phase===A?'open':'impact'), 'clip must follow its phase marker');
    // GlobalTimeScale samples only the contact picture until release. A new
    // attack lane scheduled inside that hold would never be visible or audible in sync.
    if(t.phase===I) need(at===p[I][0], 'held clip must start on contact');
    if(t.cue!==undefined) need((t.channel==='hit' && t.cue===s.sound) ||
      (t.channel==='voice' && t.phase===A && s.voice && t.cue===s.voice && at===s.wind-3), 'cue must match its contact or recorded lead');
    const lane = lanes.get(t.channel) || [];
    need(!lane.some(([a,b]) => at<b && at+t.length>a), 'overlapping clips on '+t.channel);
    lane.push([at,at+t.length]); lanes.set(t.channel,lane);
    if(t.shape!==undefined) need(t.channel==='body' && t.phase===D && shapes.has(t.shape), 'unknown release body shape');
    if(t.channel==='hit') need(t.phase===I && t.trigger==='impact' && at===p[I][0], 'hit requires committed contact');
    if(s.template==='B' && t.phase===A) need(!['body','flash','shake'].includes(t.channel), 'warning cannot release');
    if(t.axis!==undefined) need(t.channel==='trail' && t.axis==='bearing', 'unknown trail axis');
    if(t.drift!==undefined) need(t.channel==='dust' && drifts.has(t.drift), 'unknown dust drift');
    if(t.channel==='flash') need(t.phase===I && t.length===1, 'flash is one frame at contact');
    if(t.channel==='negativeLines') need(s.max && t.phase===I && at===p[I][0], 'negative lines only on finisher contact');
    if(t.channel==='trail' || t.channel==='dust') need(t.phase===D && t.trigger==='impact' && Number.isInteger(t.life) && t.life>0 && t.life<=t.length, 'particle lifetime outside emitter');
    if(t.channel==='trail') need(t.moveRate>0 && t.scaleRate===2*t.moveRate, 'trail expansion and travel');
    if(t.phase===D && at+t.length===s.end) need(t.keys.at(-1)[1]===0 && Math.abs(curve(t,t.length-1))<.01, 'final release must return to rest before cutoff');
    need(['easeIn','easeOut','step','exp'].includes(t.easing), 'unknown easing');
    need(t.keys.length >= 2 && t.keys[0][0] === 0 && t.keys.at(-1)[0] === t.length && t.keys.every(([f,v],i) => Number.isInteger(f) && Number.isFinite(v) && (!i || f > t.keys[i-1][0] || (t.channel === 'GlobalTimeScale' && f === 0))), 'invalid curve keys');
    if (['trail','dust','orbit','body','animation'].includes(t.channel)) need(['easeIn','easeOut'].includes(t.easing), 'motion requires easing');
    const limit=t.channel==='shake'?12:t.channel==='movement' || t.channel==='animation'?1:1.5;
    need(t.keys.every(([,v])=>Math.abs(v)<=limit && (v>=0 || ['animation','movement'].includes(t.channel))), 'value outside channel range');
    if(t.easing==='exp') need(Number.isFinite(t.tau) && t.tau>0,'exponential curves require a time constant');
    if (t.channel === 'dust') need(t.noise?.amp > 0 && t.noise.hz > 0 && t.noise.hz < 5 && t.easing === 'easeOut', 'residual requires slow wobble');
    if (t.channel === 'shake') need(t.easing === 'exp' && t.tau > 0 && t.length === 12, 'shake envelope');
  }
  const track=(channel,phase)=>s.tracks.find(t=>t.channel===channel && t.phase===phase);
  const shake=track('shake',D), dust=track('dust',D), impulse=track('hit',I);
  need(shake && shake.keys.length===2 && shake.keys[1][1]===0 && shake.trigger==='impact' && startOf(s,shake)===p[D][0] && shake.keys[0][1]>0 && shake.keys[0][1]<=(s.template==='A'?6:7) && shake.tau===(s.template==='A'?2.2:2.5), 'recovery shake starts on release');
  need(dust?.trigger==='impact' && dust.life>0 && impulse?.cue && startOf(s,impulse)===p[I][0], 'impact marker and residual');
  for(const channel of ['animation','body',s.template==='A'?'radial':s.post]) need(startOf(s,track(channel,I))===p[I][0], 'active frame must align with impact');
  const radial=track('radial',I);
  if(radial){
    const falls=s.tracks.filter(t=>t.channel==='radial' && t.phase===D), fall=falls[0], peak=radial.keys[0][1];
    need(falls.length===1 && startOf(s,fall)===p[D][0] && fall.keys[0][1]===peak &&
      fall.easing==='easeOut' && fall.length>=2 && fall.length<=9 && fall.keys.at(-1)[1]===0 &&
      fall.keys.every(([,v],i)=>!i || v<=fall.keys[i-1][1]) && curve(fall,1)>0 && curve(fall,1)<peak,
      'radial must decay continuously from the contact peak on release');
  }
  const accent=track('negativeLines',I);
  if(s.max) need(accent && accent.length===3 && accent.keys.every(k=>k[1]===1), 'finisher must clear on frame four');
  if(s.template==='A'){
    const trail=track('trail',D), flash=track('flash',I);
    need(trail?.trigger==='impact' && trail.scaleRate===2*trail.moveRate && flash?.life===1 && trail.life>flash.life && dust.life>trail.life, 'particle hierarchy');
  }
  const clocks = s.tracks.filter(t => t.channel === 'GlobalTimeScale');
  need(clocks.length === 1 && clocks[0].marker==='impact' && clocks[0].phase === I && clocks[0].easing === 'step' && JSON.stringify(clocks[0].keys) === JSON.stringify([[0,1],[0,0],[h,1]]), 'global hold');
  const channels = new Set(s.tracks.map(t => t.channel));
  need(channels.has('negativeLines') === !!s.max && channels.size >= (s.template === 'A' ? 10 : 5), 'emphasis or channel count');
  if (s.template === 'B') need(['radial','color','blur','distortion','negativeLines','vignette'].filter(c => channels.has(c)).length === 1 && ['radial','color'].includes(s.post), 'one monster post');
  return s;
}
export function curve(t, age) {
  let i = 0;
  while (i+1 < t.keys.length && age >= t.keys[i+1][0]) i++;
  const [a,v] = t.keys[i], next = t.keys[i+1];
  if (!next || t.easing === 'step') return v;
  const u = Math.max(0,(age-a)/(next[0]-a));
  const k = t.easing === 'exp' ? 1-Math.exp(-(age-a)/t.tau) : t.easing === 'easeIn' ? u*u : 1-(1-u)**3;
  return v+(next[1]-v)*k;
}
// The conductor is read on real frames. Only its release key can restart a held playhead.
export function sample(s, frame) {
  const [hit,release] = s.phases.Impact, clock = s.tracks.find(t => t.channel === 'GlobalTimeScale');
  const held = frame >= hit && frame < release && curve(clock,frame-hit) === 0;
  const time = held ? hit : frame, visual = time - (frame >= release ? release-hit : 0);
  const channels = {}, clips = {};
  for (const t of s.tracks) {
    const age = time-startOf(s,t);
    if (age < 0 || age >= t.length || t.channel === 'GlobalTimeScale') continue;
    channels[t.channel] = curve(t,age); clips[t.channel] = t;
  }
  return {frame, visual, held, channels, clips, phase: frame < hit ? A : frame < release ? I : D};
}

// Times are half-open intervals in 60 Hz storyboard frames. Keys are relative to a clip.
export const PHASES = ['Anticipation', 'Impact', 'Dissipation'];
const [A, I, D] = PHASES;
// Rows: channel, phase-relative offset, length, first value, last value, options.
// A/B remain starting recipes. Shipped sheets provide their own phase rows.
const attack = ({contact, sound}) => [
  ['animation',0,contact,-.45,-.45], ['body',0,contact,1,1], ['hit',0,1,1,1,{cue:sound}],
];
const decay = ({tail},player) => [
  ['body',0,Math.ceil(tail*.52),.95,0], ['shake',0,12,player?6:7,0,{easing:'exp',tau:player?2.2:2.5}],
  ['dust',2,tail-2,.8,0,{life:player?Math.min(22,tail-2):9,noise:{amp:.14,hz:2.2}}],
];
export const TEMPLATES={
  A: {
    [A]: ({wind:w})=>[
      ['animation',0,w,0,1], ['decal',0,w,.25,.85], ['movement',0,w,0,-.17], ['rumble',0,w,.03,.33], ['orbit',1,w-1,1,.12],
    ],
    [I]: spec=>[...attack(spec), ['movement',0,spec.contact,.22,.22], ['orbit',0,spec.contact,1.05,1.05], ['glint',0,1,1,0,{life:1}]],
    [D]: spec=>[...decay(spec,true), ['animation',0,8,-.45,0], ['movement',0,8,.22,0], ['tailTone',0,12,.16,0],
      ['trail',0,spec.tail,1,0,{life:10,moveRate:.5,scaleRate:1}]],
  },
  B: {
    [A]: ({wind:w})=>[['animation',0,w,0,1],['decal',0,w,.25,.85]],
    [I]: attack,
    [D]: spec=>decay(spec,false),
  },
};
// Local contacts occupy one advancing picture and never borrow the camera.
export const impactFrames = s => s.local ? 1 : s.max ? 3 : 2;
const lens = new Set(['radial','color','distortion','vignette','blur','zoom','negativeLines','shake']);
export function compose(spec, sheet) {
  if (sheet) spec = {...spec, wind:sheet.wind, tail:sheet.tail, phrases:sheet.phrases};
  const player = spec.template === 'A', hit = spec.wind, contact = impactFrames(spec);
  const release = hit + contact, end = release + spec.tail;
  const phases = { [A]: [0, hit], [I]: [hit, release], [D]: [release, end] };
  const tracks = [];
  function clip(phase, channel, offset, length, from, to, extra = {}) {
    if (spec.local && lens.has(channel)) return;
    const trigger = phase === A ? 'open' : 'impact';
    const start = phases[phase][0] + offset;
    tracks.push({ phase, channel, trigger, offset: start - (trigger === 'impact' ? hit : 0), length,
      easing: phase === A ? 'easeIn' : 'easeOut', keys: [[0, from], [length, to]], ...extra });
  }
  const args={...spec,contact};
  for(const phase of PHASES) {
    for(const row of sheet ? sheet.tracks[phase] : TEMPLATES[spec.template][phase](args)) clip(phase,...row);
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
// The editor and shipped recipes share this allowlist. Screen optics and clock
// controls have no score channel; glint denotes light at the contact point.
const instruments = new Set('animation movement body orbit trail dust glint rumble hit tailTone voice shake decal'.split(' '));
const lightContacts=new Set(['walker.slash','mite.pounce','spitter.spit','spitter.pool',
  'skitter.leap','bellows.drop','bellows.skim','lurker.rifle']);
export const isLightContact = id => lightContacts.has(id);
const longEndings = new Set(['matron.transition', 'matron.frenzy', 'regent.transition', 'regent.gale', 'boss.defeat', 'operator.fall']);
export function validate(s) {
  function need(ok, rule) { if (!ok) throw new Error(`${s.id}: ${rule}`); }
  const scoreFields = new Set(['id', 'name', 'slot', 'actor', 'actorKind', 'body', 'ink', 'sound', 'radius',
    'max', 'rank', 'template', 'local', 'livePickup', 'wind', 'tail', 'phrases', 'profile', 'fps', 'phases', 'markers', 'end', 'tracks']);
  const clipFields = new Set(['phase', 'channel', 'trigger', 'offset', 'length', 'easing', 'keys', 'cue',
    'life', 'tau', 'shape', 'axis', 'drift', 'moveRate', 'scaleRate', 'noise', 'births']);
  for (const field of Object.keys(s)) need(scoreFields.has(field), `unknown score field: ${field}`);
  const p = s.phases, h = impactFrames(s);
  need(s.profile === 'skillVfx' && ['A','B'].includes(s.template) && s.fps === 60, 'unknown score format');
  need(Object.keys(p).length === 3 && PHASES.every(k => Array.isArray(p[k]) && p[k].every(Number.isInteger)), 'three phase windows required');
  need(p[A][0] === 0 && p[A][1] > 0 && p[A][1] === p[I][0] && p[I][1] === p[D][0] && p[D][1] === s.end && p[D][1]-p[D][0] >= h*3, 'phase boundaries');
  need(s.markers.open === 0 && s.markers.impact === p[I][0] && p[I][1]-p[I][0] === h, 'impact anchor');
  need(s.wind === p[I][0] && s.tail === s.end-p[D][0], 'transport and phase lengths disagree');
  const lanes = new Map();
  let firstShake;
  for (const t of s.tracks) {
    for (const field of Object.keys(t)) need(clipFields.has(field), `unknown clip field: ${field}`);
    const at = startOf(s,t), w = p[t.phase];
    // Only this release may end between frames; starts and phase windows stay integral.
    const plagueTrim = s.id === 'plagueBurst' && s.rank === 3 && s.template === 'A' && t.channel === 'shake' && t.length === 11.25;
    need(w && Number.isInteger(at) && t.offset >= 0 && (Number.isInteger(t.length) || plagueTrim) && t.length > 0 && at >= w[0] && at+t.length <= w[1], 'clip outside its phase');
    need(!s.local || !lens.has(t.channel), 'local score cannot use a lens channel');
    need(instruments.has(t.channel), 'unknown channel');
    need(t.trigger===(t.phase===A?'open':'impact'), 'clip must follow its phase marker');
    // An impact note starts on the committed contact, including its sound.
    if(t.phase===I) need(at===p[I][0], 'impact clip must start on contact');
    if(t.cue!==undefined) need((t.channel==='hit' && t.cue===s.sound) ||
      (t.channel==='voice' && t.phase===A && s.voice && t.cue===s.voice && at===s.wind-3), 'cue must match its contact or recorded lead');
    const lane = lanes.get(t.channel) || [];
    need(!lane.some(([a,b]) => at<b && at+t.length>a), 'overlapping clips on '+t.channel);
    lane.push([at,at+t.length]); lanes.set(t.channel,lane);
    if(t.shape!==undefined) need(t.channel==='body' && t.phase===D && shapes.has(t.shape), 'unknown release body shape');
    if(t.channel==='hit') need(t.phase===I && t.trigger==='impact' && at===p[I][0], 'hit requires committed contact');
    if(s.template==='B' && t.phase===A) need(!['body','glint','shake'].includes(t.channel), 'warning cannot release');
    if(t.axis!==undefined) need(t.channel==='trail' && t.axis==='bearing', 'unknown trail axis');
    if(t.drift!==undefined) need(t.channel==='dust' && drifts.has(t.drift), 'unknown dust drift');
    if(t.channel==='glint') need(t.phase===I && t.length===1, 'glint is one frame at contact');
    if(t.channel==='trail' || t.channel==='dust') need(t.phase===D && t.trigger==='impact' && Number.isInteger(t.life) && t.life>0 && t.life<=t.length, 'particle lifetime outside emitter');
    if (Object.hasOwn(t, 'births')) {
      need(t.channel === 'trail' || t.channel === 'dust', 'births require a trail or dust clip');
      const limit = t.channel === 'trail' ? 10 : s.template === 'A' ? 8 : 4;
      need(Array.isArray(t.births) && t.births.length >= 1 && t.births.length <= limit, `births require 1 to ${limit} entries`);
      let previous = 0;
      for (const frame of t.births) {
        need(Number.isInteger(frame) && frame >= 0 && frame <= t.length - t.life, `birth frames must be whole frames from 0 to ${t.length - t.life}`);
        need(frame >= previous, 'birth frames must be in non-decreasing order');
        previous = frame;
      }
    }
    if(t.channel==='trail') need(t.moveRate>0 && t.scaleRate===2*t.moveRate, 'trail expansion and travel');
    need(Array.isArray(t.keys) && t.keys.every(key => Array.isArray(key) && (key.length === 2 || key.length === 3)),
      'curve keys require a frame, value and optional easing');
    for (const key of t.keys) {
      if (key.length === 2) continue;
      const ease = key[2];
      need(t.channel !== 'shake' && (ease === 'easeOut' || (t.channel !== 'dust' && ease === 'easeIn') ||
        (ease === 'step' && ['movement','decal','rumble','tailTone'].includes(t.channel))),
        `invalid key easing for ${t.channel}`);
    }
    if(t.phase===D && at+t.length===s.end) need(t.keys.at(-1)[1]===0 && Math.abs(curve(t,t.length-1))<.01, 'final release must return to rest before cutoff');
    need(['easeIn','easeOut','step','exp'].includes(t.easing), 'unknown easing');
    need(t.keys.length >= 2 && t.keys[0][0] === 0 && t.keys.at(-1)[0] === t.length && t.keys.every(([f,v],i) =>
      (Number.isInteger(f) || (plagueTrim && f === t.length)) && Number.isFinite(v) && (!i || f > t.keys[i-1][0])), 'invalid curve keys');
    if (['trail','dust','orbit','body','animation'].includes(t.channel)) need(['easeIn','easeOut'].includes(t.easing), 'motion requires easing');
    const limit=t.channel==='shake'?12:t.channel==='movement' || t.channel==='animation'?1:1.5;
    need(t.keys.every(([,v])=>Math.abs(v)<=limit && (v>=0 || ['animation','movement'].includes(t.channel))), 'value outside channel range');
    if(t.easing==='exp') need(Number.isFinite(t.tau) && t.tau>0,'exponential curves require a time constant');
    if (t.channel === 'dust') need(t.noise?.amp > 0 && t.noise.hz > 0 && t.noise.hz < 5 && t.easing === 'easeOut', 'residual requires slow wobble');
    if (t.channel === 'shake') {
      need(t.phase === D, 'shake must be in the release phase');
      need(lane.length === 1 || (lane.length === 2 && s.rank === 4 && longEndings.has(s.id)), 'only one release shake is allowed');
      const lightTrim = s.rank === 1 && s.template === 'B' && isLightContact(s.id) && t.length === 8;
      need(t.easing === 'exp' && t.tau > 0 && (t.length === 12 || lightTrim || plagueTrim), 'shake envelope');
      if (firstShake) {
        // The endpoint key is zero at cutoff; the join uses the decay's left-hand limit.
        const residual = firstShake.keys[0][1] * Math.exp(-firstShake.length / firstShake.tau);
        need(at === startOf(s,firstShake) + firstShake.length && t.keys.length === 2 &&
          t.keys[0][1] > 0 && t.keys[0][1] <= residual && t.keys[1][1] === 0, 'invalid release shake continuation');
      } else firstShake = t;
    }
  }
  const track=(channel,phase)=>s.tracks.find(t=>t.channel===channel && t.phase===phase);
  const shake=track('shake',D), dust=track('dust',D), impulse=track('hit',I);
  if (!s.local) need(shake && shake.keys.length===2 && shake.keys[1][1]===0 && shake.trigger==='impact' && startOf(s,shake)===p[D][0] && shake.keys[0][1]>0 && shake.keys[0][1]<=(s.template==='A'?6:7) && shake.tau===(s.template==='A'?2.2:2.5), 'recovery shake starts on release');
  need(dust?.trigger==='impact' && dust.life>0 && impulse?.cue && startOf(s,impulse)===p[I][0], 'impact marker and residual');
  for(const channel of ['animation','body']) {
    const t=track(channel,I);
    need(t && startOf(s,t)===p[I][0], 'active frame must align with impact');
  }
  if(s.template==='A'){
    const trail=track('trail',D), glint=track('glint',I);
    need(trail?.trigger==='impact' && trail.scaleRate===2*trail.moveRate && glint?.life===1 && trail.life>glint.life && dust.life>trail.life, 'particle hierarchy');
  }
  const channels = new Set(s.tracks.map(t => t.channel));
  need(channels.size >= (s.template === 'A' && !s.local ? 8 : 5), 'local channel count');
  return s;
}
export function curve(t, age) {
  let i = 0;
  while (i+1 < t.keys.length && age >= t.keys[i+1][0]) i++;
  const [a,v,easing = t.easing] = t.keys[i], next = t.keys[i+1];
  if (!next || easing === 'step') return v;
  const u = Math.max(0,(age-a)/(next[0]-a));
  const k = easing === 'exp' ? 1-Math.exp(-(age-a)/t.tau) : easing === 'easeIn' ? u*u : 1-(1-u)**3;
  return v+(next[1]-v)*k;
}
// The local pose may stay extended over contact, but every frame advances the world.
export function sample(s, frame) {
  const [hit,release] = s.phases.Impact;
  const channels = {}, clips = {};
  for (const t of s.tracks) {
    const age = frame-startOf(s,t);
    if (age < 0 || age >= t.length) continue;
    channels[t.channel] = curve(t,age); clips[t.channel] = t;
  }
  return {frame, visual:frame, channels, clips, phase: frame < hit ? A : frame < release ? I : D};
}

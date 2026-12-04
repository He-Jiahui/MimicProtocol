import { shippedSheets, editedScores } from './edits.js';
import { compose, validate } from './score.js';
import { K } from '../ui/pending-keys.js';
import { SKILL_KITS } from '../sim/skill-data.js';

// Body vocabulary is shared with the catalogue: releases reuse its measured
// geometry; directional strokes, gates and wakes use its native sprite materials.
const pigments={ ice:[.43,.85,1], brass:[1,.69,.24], rose:[1,.25,.54], violet:[.68,.48,1], silk:[.71,.91,1],
  rust:[1,.39,.13], moss:[.52,1,.29], jade:[.24,1,.68], milk:[1,.88,.69], red:[1,.19,.23] };
// Body, pigment, sound, radius (metres). Timing belongs to the sheets.
const kits={
  seamThrust:['thrust','brass','slash',2.4], fuseTack:['seal','rust','deploy',1.8],
  slipStep:['wake','milk','dash',1.6], patternDouble:['gate','brass','ult',2.6],
  tracerIndex:['bolt','violet','shot',2.4], offsetBreak:['rupture','violet','break',2.6],
  chainStep:['chain','silk','dash',1.8], datumStake:['seal','violet','deploy',3.1],
  burstRifle:['salvo','brass','shot',2.3], piercingLine:['laser','ice','rail',4.8],
  tacticalRoll:['wake','ice','dash',1.6], barrage:['salvo','rust','ult',4.2],
  threeStrike:['shear','rose','slash',2.2], latchcut:['thrust','violet','slash3',2.3],
  lunge:['wake','rose','dash',2.4], shearwake:['storm','ice','whirl',5.6],
  markerGrenade:['inkStamp','brass','pop',1.9], deploySentry:['sentryFoot','ice','deploy',1.4],
  tacticalHop:['wardBreak','brass','dash',1.4], switchyardFlight:['airstrike','rust','ult',2.8],
  toxicSpit:['orb','moss','spit',1.3], witherCloud:['pool','jade','hiss',2.7],
  acidSlide:['wake','moss','dash',1.6], plagueBurst:['infection','jade','ult',3.3],
};
// These player scores acknowledge a committed action on the first live frame.
// Delayed releases and warnings keep their own pickup; editor timing is unchanged.
const resolvedPickup=new Set([
  'threeStrike','seamThrust','tracerIndex','markerGrenade','toxicSpit','burstRifle',
  'piercingLine','shearwake','patternDouble','barrage','plagueBurst','datumStake',
  'fuseTack','deploySentry',
]);
const specs=[];
for(const [actor,kit] of Object.entries(SKILL_KITS)) for(const {name,key,behavior:id} of kit){
  const [body,color,sound,radius]=kits[id];
  const spec={id,name,slot:key,actor,body,ink:pigments[color],sound,radius,rank:{M1:1,M2:2,S:2,R:3}[key],max:key==='R',template:'A'};
  if(key==='M1') spec.local=true;
  if(resolvedPickup.has(id)) spec.livePickup=1;
  specs.push(spec);
  if(id==='threeStrike')specs.push({...spec,id:'threeStrike.finisher',name:'Three-Strike Combo · Finisher',sound:'slash3',max:false});
}
// Hostile wind-ups use two to four frames in their authored sheets.
const enemies={
  walker:[['slash','Slash','shear','rose','slash',2.2]],
  mite:[['pounce','Pounce','thrust','red','dive',1.6]],
  spitter:[['spit','Spit','orb','moss','spit',1.2],['pool','Landing pool','pool','jade','hiss',2.1]],
  skitter:[['leap','Leap','wake','rose','dive',2.1]],
  brute:[['slam','Slam','ruptureFront','rust','slam',3.4],['charge','Charge','wake','brass','thump',3],['wall','Wall crash','rupture','brass','slam',2.5]],
  mote:[['beam','Beam','laser','ice','rail',4.8]],
  lobber:[['shell','Cinder shell','cinder','brass','thump',2.4],['landing','Shell landing','rupture','rust','blast',3.4]],
  titan:[['slam','Slam','ruptureFront','rust','slam',4],['wave','Shockwave','sparkNova','red','blast',4.2],['call','Call Mites','gate','brass','wave',2.4]],
  hollow:[['burst','Suicide burst','sparkNova','rust','blast',3.5]],shrike:[['dive','Dive','shear','rose','dive',1.7]],
  coilwick:[['arc','Chain arc','chain','violet','rail',2.4]],slabback:[['slash','Slash','shear','milk','clank',2.2]],
  buffer:[['slash','Shoving slash','shear','brass','thump',2.2]], rimepump:[['shot','Rime shot','frostBolt','ice','spit',2]],
  bellows:[['drop','Dropped sac','orb','brass','thump',1.3],['landing','Sac landing','cinder','rust','blast',2.6],['skim','Low skim','wake','milk','dive',1.6]],
  spindle:[['field','Drag field','drag','ice','impact',2.4]],
  matron:[['slam','Brood Slam','ruptureFront','red','slam',4.2],['swipe','Swipe','shear','brass','slash3',3.1],
    ['rain','Spore Rain','pool','moss','spit',2.5],['roar','Chain Roar','rupture','red','blast',3.5],
    ['swing','Swing landing','shear','rose','slam',3.4],['portal','Summon portal','gate','moss','reveal',1.7],
    ['lastBrood','Last Brood portal','gate','rust','boss',1.8],['intro','Arrival','crown','rose','boss',2.9],['transition','PHASE 2: NEST','crown','violet','break',3.7],['frenzy','PHASE 3: FRENZY','shear','rose','slash3',3.7],
    ['sac','Sac burst','rupture','moss','blast',2.6],['crush','Crush stagger','wardBreak','milk','break',2.5],
    ['fan','Spit fan','pool','jade','spit',2.25],['rush','Rush','wake','rust','thump',2.6],
    ['web','Silk throw','orb','silk','spit',1.2],['snare','Web catch','seal','silk','break',1.2],
    ['egg','Bridle egg','orb','moss','deploy',1.2],['hatch','Egg hatch','gate','moss','reveal',1.3],
    ['cyst','Cyst burst','sparkNova','brass','blast',3.2],['fall','Falling sac','cinder','jade','thump',2.6],['surface','Cyst stagger','rupture','rose','slam',2.8],['stagger','Poise break','wardBreak','brass','break',2.4]],
  regent:[['slam','Slam','ruptureFront','brass','slam',4],['swipe','Swipe','shear','rust','slash3',3],
    ['draft','Downdraft','downburst','ice','dive',3.2],['roar','Chain Roar','ruptureFront','rust','blast',3.6],
    ['portal','Shrike call','gate','ice','wingbeat',1.9],['intro','Roof arrival','crown','brass','boss',2.9],
    ['transition','PHASE 2: UPDRAFT','crown','ice','reveal',3.7],['gale','PHASE 3: GALE','crown','brass','wingbeat',3.7],['stagger','Poise break','wardBreak','milk','break',2.4]],
  elite:[['orb','Voltaic seeking orbs','orb','violet','rail',1.9],['trail','Blazing trail','pool','rust','thump',1.3],
    ['death','Blazing death burst','cinder','rust','blast',3.1],['leech','Leech siphon','siphon','moss','hiss',1.7],
    ['hive','Hivebound brood','gate','jade','reveal',2.1],['plate','Armored plate break','wardBreak','milk','break',1.9],['blink','Phasing blink','wardBreak','violet','dash',1.6]],
  lurker:[['direct','Knuckle Wire','shear','rust','clank',2],['ambush','Folded Palm','thrust','rose','thump',2],
    ['escape','Escape wave','gate','rose','wave',2.1],['crowd','Crowd assimilation','crown','violet','reveal',1.5],
    ['rifle','Escort rifle','bolt','brass','sentry',1.5],['heelprint','Heelprint','seal','brass','impact',2.1],['assimilate','Choir Thread','chain','violet','reveal',1.7]],
};
// Confirmed releases (P12/D10). elite.death is the Blazing affix's delayed
// blast; the kill itself is a separate event. Arrival is not a phase change.
const lightContacts=new Set(['walker.slash','mite.pounce','spitter.spit','spitter.pool',
  'skitter.leap','bellows.drop','bellows.skim','lurker.rifle']);
const phaseChanges=new Set(['matron.transition','matron.frenzy','regent.transition','regent.gale']);
for(const [actor,rows] of Object.entries(enemies)) for(const [key,name,body,color,sound,radius] of rows){
  const id=`${actor}.${key}`;
  const rank=phaseChanges.has(id) ? 4 : actor==='matron' || actor==='regent' ? 3 : lightContacts.has(id) ? 1 : 2;
  specs.push({id,rank,actor,actorKind:['elite','lurker'].includes(actor)?'walker':actor,name,body,ink:pigments[color],sound,radius,template:'B'});
}
// These are outcomes, not kit buttons or the Blazing affix's delayed attack.
// The editor auditions the shared boss/operator sheets on a representative body.
specs.push(
  {id:'boss.defeat',name:K.bossDefeat,actor:'boss',actorKind:'matron',template:'B',rank:4,body:'crown',ink:pigments.brass,sound:'killbig',radius:4.3},
  {id:'elite.defeat',name:K.eliteDefeat,actor:'elite',actorKind:'walker',template:'B',rank:3,body:'wardBreak',ink:pigments.milk,sound:'killbig',radius:2.5},
  {id:'operator.fall',name:K.operatorFall,actor:'rifleman',template:'A',rank:4,body:'wardBreak',ink:pigments.ice,sound:'lose',radius:1.9},
);
export const scores = Object.fromEntries(specs.map(spec => {
  if (!shippedSheets[spec.id]) throw new Error(`Missing shipped sheet: ${spec.id}`);
  return [spec.id, compose(spec, shippedSheets[spec.id](spec))];
}));

// A resolved player action cannot wait out the editor's long breath. Short
// pickups retain their cadence; longer ones fit in the traced shot's 4f window.
export const pickupFrames = s => s.livePickup ?? (s.template==='A' ? Math.min(s.wind,4) : s.wind);

export function readEdit(base, edit) {
  // Drafts saved before ranks existed inherit the class of their shipped ID.
  if(edit && !Object.hasOwn(edit,'rank')) edit={...edit,rank:base.rank};
  // An edit can change choreography, but cannot turn a normal hit into a
  // finisher, replace the caster, or submit a different kind of attack.
  for(const field of ['id','actor','template','body','max','rank','local','wind','tail','post','sound','livePickup','voice']) {
    if(base[field]!==edit[field]) throw new Error(`Score identity mismatch: ${field}`);
  }
  return validate(edit);
}
for(const edit of editedScores) scores[edit.id]=readEdit(scores[edit.id],edit);

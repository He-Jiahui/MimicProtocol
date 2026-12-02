import { editedScores } from './edits.js';
import { compose, validate } from './score.js';
import { SKILL_KITS } from '../sim/skill-data.js';

// Body vocabulary is shared with the catalogue: releases reuse its measured
// geometry; directional strokes, gates and wakes use its native sprite materials.
const pigments={ ice:[.43,.85,1], brass:[1,.69,.24], rose:[1,.25,.54], violet:[.68,.48,1], silk:[.71,.91,1],
  rust:[1,.39,.13], moss:[.52,1,.29], jade:[.24,1,.68], milk:[1,.88,.69], red:[1,.19,.23] };
// Body, pigment, sound, radius (metres), breath and afterglow (frames).
const kits={
  seamThrust:['thrust','brass','slash',2.4,7,19], fuseTack:['seal','rust','deploy',1.8,14,28],
  slipStep:['wake','milk','dash',1.6,6,21], patternDouble:['gate','brass','ult',2.6,27,44],
  tracerIndex:['bolt','violet','shot',2.4,6,18], offsetBreak:['rupture','violet','break',2.6,16,30],
  chainStep:['chain','silk','dash',1.8,7,24], datumStake:['seal','violet','deploy',3.1,22,42],
  burstRifle:['salvo','brass','shot',2.3,6,18], piercingLine:['laser','ice','rail',4.8,24,38],
  tacticalRoll:['wake','ice','dash',1.6,6,22], barrage:['salvo','rust','ult',4.2,26,46],
  threeStrike:['shear','rose','slash',2.2,7,19], latchcut:['thrust','violet','slash3',2.3,14,26],
  lunge:['wake','rose','dash',2.4,6,21], shearwake:['storm','ice','whirl',5.6,25,45],
  markerGrenade:['cinder','brass','thump',1.9,9,22], deploySentry:['seal','ice','deploy',1.4,14,30],
  tacticalHop:['wardBreak','brass','dash',1.4,7,19], switchyardFlight:['airstrike','rust','ult',2.8,25,43],
  toxicSpit:['orb','moss','spit',1.3,7,23], witherCloud:['pool','jade','hiss',2.7,17,34],
  acidSlide:['wake','moss','dash',1.6,7,24], plagueBurst:['infection','jade','ult',3.3,24,46],
};
const specs=[];
for(const [actor,kit] of Object.entries(SKILL_KITS)) for(const {name,key,behavior:id} of kit){
  const [body,color,sound,radius,wind,tail]=kits[id];
  const spec={id,name,slot:key,actor,body,ink:pigments[color],sound,radius,wind,tail,max:key==='R',template:'A'};
  // An instant traced shot already owns the contact: keep its live pickup short.
  if(id==='piercingLine') spec.livePickup=4;
  specs.push(spec);
  if(id==='threeStrike')specs.push({...spec,id:'threeStrike.finisher',name:'Three-Strike Combo · Finisher',wind:10,tail:31,sound:'slash3',max:true});
}
// The post column chooses a single instrument: radial for a directed impact,
// color for a warning/pulse. Pressure is compressed to two to four wind-up frames.
const enemies={
  walker:[['slash','Slash','shear','rose','slash',2.2,3]],
  mite:[['pounce','Pounce','thrust','red','dive',1.6,2,1]],
  spitter:[['spit','Spit','orb','moss','spit',1.2,3,1],['pool','Landing pool','pool','jade','hiss',2.1,2]],
  skitter:[['leap','Leap','wake','rose','dive',2.1,2,1]],
  brute:[['slam','Slam','ruptureFront','rust','slam',3.4,4],['charge','Charge','wake','brass','thump',3,3,1],['wall','Wall crash','rupture','brass','slam',2.5,2]],
  mote:[['beam','Beam','laser','ice','rail',4.8,4,1]],
  lobber:[['shell','Cinder shell','cinder','brass','thump',2.4,3,1],['landing','Shell landing','rupture','rust','blast',3.4,2]],
  titan:[['slam','Slam','ruptureFront','rust','slam',4,4],['wave','Shockwave','sparkNova','red','blast',4.2,4,1],['call','Call Mites','gate','brass','wave',2.4,3]],
  hollow:[['burst','Suicide burst','sparkNova','rust','blast',3.5,3]],shrike:[['dive','Dive','shear','rose','dive',1.7,3,1]],
  coilwick:[['arc','Chain arc','chain','violet','rail',2.4,3,1]],slabback:[['slash','Slash','shear','milk','clank',2.2,4]],
  buffer:[['slash','Shoving slash','shear','brass','thump',2.2,3,1]], rimepump:[['shot','Rime shot','frostBolt','ice','spit',2,3,1]],
  bellows:[['drop','Dropped sac','orb','brass','thump',1.3,3],['landing','Sac landing','cinder','rust','blast',2.6,2],['skim','Low skim','wake','milk','dive',1.6,3,1]],
  spindle:[['field','Drag field','drag','ice','impact',2.4,3]],
  matron:[['slam','Brood Slam','ruptureFront','red','slam',4.2,4],['swipe','Swipe','shear','brass','slash3',3.1,3,1],
    ['rain','Spore Rain','pool','moss','spit',2.5,3],['roar','Chain Roar','rupture','red','blast',3.5,3,1],
    ['swing','Swing landing','shear','rose','slam',3.4,4,1],['portal','Summon portal','gate','moss','reveal',1.7,3],
    ['lastBrood','Last Brood portal','gate','rust','boss',1.8,4],['intro','Arrival','crown','rose','boss',2.9,4],['transition','Phase transition','crown','violet','break',3.7,4],
    ['sac','Sac burst','rupture','moss','blast',2.6,3],['crush','Crush stagger','wardBreak','milk','break',2.5,2],
    ['fan','Spit fan','pool','jade','spit',2.25,3],['rush','Rush','wake','rust','thump',2.6,3,1],
    ['web','Silk throw','orb','silk','spit',1.2,3,1],['snare','Web catch','seal','silk','break',1.2,2],
    ['egg','Bridle egg','orb','moss','deploy',1.2,3],['hatch','Egg hatch','gate','moss','reveal',1.3,3],
    ['cyst','Cyst burst','sparkNova','brass','blast',3.2,3],['fall','Falling sac','cinder','jade','thump',2.6,2],['surface','Cyst stagger','rupture','rose','slam',2.8,3],['stagger','Poise break','wardBreak','brass','break',2.4,2]],
  regent:[['slam','Slam','ruptureFront','brass','slam',4,4],['swipe','Swipe','shear','rust','slash3',3,3,1],
    ['draft','Downdraft','downburst','ice','dive',3.2,4,1],['roar','Chain Roar','ruptureFront','rust','blast',3.6,4,1],
    ['portal','Shrike call','gate','ice','wingbeat',1.9,3],['intro','Roof arrival','crown','brass','boss',2.9,4],
    ['transition','Roof phase transition','crown','ice','reveal',3.7,4],['stagger','Poise break','wardBreak','milk','break',2.4,2]],
  elite:[['orb','Voltaic seeking orbs','orb','violet','rail',1.9,3,1],['trail','Blazing trail','pool','rust','thump',1.3,2],
    ['death','Blazing death burst','cinder','rust','blast',3.1,3],['leech','Leech siphon','siphon','moss','hiss',1.7,3,1],
    ['hive','Hivebound brood','gate','jade','reveal',2.1,3],['plate','Armored plate break','wardBreak','milk','break',1.9,2],['blink','Phasing blink','wardBreak','violet','dash',1.6,2,1]],
  lurker:[['direct','Knuckle Wire','shear','rust','clank',2,3],['ambush','Folded Palm','thrust','rose','thump',2,2,1],
    ['escape','Escape wave','gate','rose','wave',2.1,3],['crowd','Crowd assimilation','crown','violet','reveal',1.5,3],
    ['rifle','Escort rifle','bolt','brass','sentry',1.5,2,1],['heelprint','Heelprint','seal','brass','impact',2.1,3],['assimilate','Choir Thread','chain','violet','reveal',1.7,3,1]],
};
for(const [actor,rows] of Object.entries(enemies)) for(const [key,name,body,color,sound,radius,wind,directional] of rows){
  specs.push({id:`${actor}.${key}`,actor,actorKind:['elite','lurker'].includes(actor)?'walker':actor,name,body,ink:pigments[color],sound,radius,wind,tail:wind*6+6,post:directional?'radial':'color',template:'B'});
}
export const scores=Object.fromEntries(specs.map(s=>[s.id,compose(s)]));

export function readEdit(base, edit) {
  // An edit can change choreography, but cannot turn a normal hit into a
  // finisher, replace the caster, or submit a different kind of attack.
  for(const field of ['id','actor','template','body','max','wind','tail','post','sound']) {
    if(base[field]!==edit[field]) throw new Error(`Score identity mismatch: ${field}`);
  }
  return validate(edit);
}
for(const edit of editedScores) scores[edit.id]=readEdit(scores[edit.id],edit);

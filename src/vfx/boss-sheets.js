// Offsets below are local to a phase. The two held frames do not advance a
// stroke; timed action after contact starts in Dissipation. A warning may only
// show the pickup. It never instantiates a body, a flash, or a release emitter.
// Each call is a playable phrase, not a modifier to a generated boss recipe.
const row = (channel, at, length, first, last, extra) => [channel, at, length, first, last, extra];
const line = (channel, at, length, first, last) => row(channel, at, length, first, last);
const bend = (channel, at, ...keys) => row(channel, at, keys.at(-1)[0], keys[0][1], keys.at(-1)[1], {keys});
const dust = (at, length, level, life, amp, hz, drift) => row('dust', at, length, level, 0, {life, drift, noise:{amp,hz}});
const asShape = (shape, clip) => [...clip.slice(0,5), {...clip[5],shape}];
const trail = (at, length, level, life, rate) => row('trail', at, length, level, 0, {life, moveRate:rate, scaleRate:rate*2});
const bentTrail = (at, life, rate, ...keys) => {
  const clip = bend('trail', at, ...keys);
  return [...clip.slice(0,5), {...clip[5], life, moveRate:rate, scaleRate:rate*2}];
};
const onBearing = clip => [...clip.slice(0,5), {...clip[5],axis:'bearing'}];
const shake = amp => row('shake',0,12,amp,0,{easing:'exp',tau:2.5});
const flash = level => row('flash',0,1,level,0,{life:1});
// Boss contacts all share an audio marker, an arrested pose and exactly one
// post instrument. Each sheet chooses their strengths and all recovery keys.
const contact = (spec, pose, body, post) => [
  line('animation',0,2,pose,pose), line('body',0,2,body,body),
  row('hit',0,1,1,1,{cue:spec.sound}), line(spec.post,0,2,post,post),
];
const sheet = (wind,tail,phrases,Anticipation,Impact,Dissipation) => ({wind,tail,phrases,tracks:{Anticipation,Impact,Dissipation}});

export const bossSheets = {
  'matron.slam': s => sheet(4,33,'Load the forelegs, stamp the cone, let the shell stay down while the last grit settles.',
    [bend('animation',0,[0,0],[2,.25],[4,.98]),line('rumble',1,3,.02,.24)],
    [...contact(s,.85,1,.69),flash(.5)],
    [shake(6.5),bend('body',0,[0,.98],[3,.66],[10,0]),bend('animation',0,[0,.85],[6,.85],[14,0]),line('color',0,4,.69,0),dust(6,27,.68,13,.10,1.5,'ground')]),

  'matron.swipe': s => sheet(3,17,'A tucked wrist flicks out; the short arc vanishes before the fine scratches do.',
    [line('animation',0,3,0,.62)],
    contact(s,-.66,.93,.37),
    [shake(2.7),line('body',0,4,.89,0),line('radial',0,2,.37,0),trail(0,9,.46,4,.52),dust(3,14,.24,7,.06,2.9,'wake')]),

  'matron.rain': s => sheet(2,22,'Each marked spore dents its own pool; the surface smooths before its mist disperses.',
    [line('decal',0,2,.4,.68),line('animation',0,2,0,.23)],
    contact(s,.18,.9,.22),
    [shake(1.4),bend('body',0,[0,.88],[2,.36],[7,.33],[13,0]),dust(1,21,.53,11,.17,1.8,'rise')]),

  'matron.roar': s => sheet(3,24,'The throat closes on one committed roar step; a short pressure wave leaves a low ringing tail.',
    [line('rumble',0,3,.07,.4),bend('animation',0,[0,.12],[1,.6],[3,.7])],
    [...contact(s,-.7,1,.67),line('orbit',0,2,.42,.42)],
    [shake(4.9),line('radial',0,5,.67,0),line('body',0,7,.94,0),bend('tailTone',0,[0,.31],[5,.12],[16,0]),dust(7,17,.34,9,.12,1.5,'ground')]),

  'matron.swing': s => sheet(4,36,'Silk tightens high, the landing flattens the body, then trailing strands slacken over the floor.',
    [line('orbit',0,3,.55,.12),bend('animation',1,[0,-.3],[2,-.3],[3,.76])],
    [...contact(s,.96,1,.79),flash(.59)],
    [shake(6.8),bend('animation',0,[0,.96],[3,.58],[9,-.12],[15,0]),line('radial',0,3,.79,0),line('body',0,8,.97,0),trail(2,21,.61,9,.35),dust(10,26,.46,14,.20,1.4,'fall')]),

  'matron.portal': s => sheet(3,28,'A quiet mouth opens on the summon point; the lip stays visible while a single breath escapes.',
    [line('decal',0,3,.13,.57),line('animation',1,2,0,.33)],
    contact(s,-.22,.76,.28),
    [shake(1.4),bend('body',0,[0,.76],[6,.7],[11,.42],[18,0]),bend('tailTone',3,[0,0],[4,.15],[13,0]),dust(9,19,.29,11,.10,1.3,'rise')]),

  'matron.lastBrood': s => sheet(4,38,'The last mouth squeezes shut, strains open again, then exhales through a ring of grit.',
    [bend('orbit',0,[0,.76],[2,.24],[4,.11]),line('animation',0,4,.1,.8),line('rumble',2,2,.04,.29)],
    [...contact(s,.64,.92,.53),line('orbit',0,2,.17,.17)],
    [shake(4.2),bend('body',0,[0,.92],[4,.33],[8,.67],[19,0]),bend('orbit',0,[0,.17],[6,.6],[14,0]),line('color',0,4,.53,0),dust(13,25,.63,12,.19,1.7,'ground')]),

  'matron.intro': s => sheet(4,40,'A low hum raises the crown; the lens returns first while a thin halo lingers.',
    [line('rumble',0,4,.08,.29),line('zoom',1,3,0,.016),line('animation',1,3,.36,.62)],
    contact(s,-.6,.94,.43),
    [shake(3.6),line('zoom',0,7,.016,0),bend('body',0,[0,.94],[8,.87],[20,.31],[27,0]),bend('orbit',3,[0,.15],[7,.61],[19,0]),dust(14,26,.36,14,.13,1.2,'rise')]),

  'matron.transition': s => sheet(4,34,'The old crown contracts to a pin, breaks, and leaves a widening empty rim.',
    [line('orbit',0,4,.91,.07),bend('animation',0,[0,0],[2,.7],[4,.72])],
    [...contact(s,.67,.97,.81),flash(.69)],
    [shake(5.4),line('body',0,5,.96,0),asShape('wardBreak',line('body',5,6,.63,0)),line('color',0,6,.81,0),bend('decal',1,[0,.24],[7,.81],[18,0]),dust(5,29,.71,15,.15,2.1,'inward')]),

  'matron.frenzy': s => sheet(3,32,'The shell flinches open. Two smaller ribs peel away on unequal beats; loose fragments fall after the second cut.',
    [bend('animation',0,[0,.16],[1,.64],[3,.71]),line('decal',2,1,.28,.28)],
    [...contact(s,-.82,1,.62),flash(.53)],
    [shake(5.65),line('body',0,3,.98,0),line('color',0,4,.62,0),
      asShape('shear',line('body',4,4,.67,0)),asShape('wardBreak',line('body',11,6,.45,0)),
      trail(5,13,.57,5,.65),bend('animation',0,[0,-.82],[4,-.22],[8,.32],[14,0]),dust(13,19,.56,11,.17,2.65,'fall')]),

  'matron.sac': s => sheet(3,21,'A tight membrane pops; the core disappears at once and the wet residue spreads at ground level.',
    [line('decal',0,3,.19,.5),line('animation',1,2,.05,.43)],
    [...contact(s,.4,.91,.34),flash(.3)],
    [shake(2.4),line('body',0,3,.87,0),asShape('pool',line('body',3,9,.58,0)),bend('decal',0,[0,.4],[3,.69],[10,0]),dust(2,19,.44,10,.10,2.2,'ground')]),

  'matron.crush': s => sheet(2,26,'A broken support drops the shell; its crouched pose lasts longer than the cracking ward.',
    [line('animation',0,2,-.21,.62)],
    [...contact(s,1,.96,.45),flash(.35)],
    [shake(4.5),line('body',0,5,.91,0),asShape('shear',line('body',5,4,.32,0)),bend('animation',0,[0,1],[8,.94],[17,0]),line('tailTone',1,7,.18,0),dust(4,22,.46,10,.09,1.6,'fall')]),

  'matron.fan': s => sheet(3,16,'Each of the three real lobes makes one small splash and a short lateral spray.',
    [line('animation',0,3,0,.36),line('decal',2,1,.4,.4)],
    contact(s,.12,.76,.19),
    [shake(1.2),line('body',0,7,.74,0),trail(0,6,.37,3,.33),dust(6,10,.27,6,.08,2.7,'ground')]),

  'matron.rush': s => sheet(3,25,'The body bunches, drives down the lane and disappears into a directional wake.',
    [bend('animation',0,[0,.12],[1,.74],[3,.86]),line('rumble',1,2,.04,.22)],
    contact(s,-.8,.96,.61),
    [shake(4.1),line('radial',0,3,.61,0),bend('body',0,[0,.93],[3,.86],[7,0]),trail(0,19,.88,8,.66),dust(14,11,.27,7,.14,2.5,'wake')]),

  'matron.web': s => sheet(3,18,'A loose thread gathers into a bead and unspools in the air; there is no catch accent at launch.',
    [line('orbit',0,3,.42,.08),line('animation',0,3,0,.37)],
    contact(s,-.32,.69,.16),
    [shake(.95),line('radial',0,2,.16,0),asShape('thrust',line('body',0,3,.67,0)),onBearing(bentTrail(0,5,.28,[0,.76],[5,.39],[12,0])),dust(9,9,.16,6,.19,2.4,'wake')]),

  'matron.snare': s => sheet(2,20,'On an actual catch the seal cinches; its taut rim waits a beat before relaxing.',
    [line('animation',0,2,.06,.55),line('decal',0,2,.58,.24)],
    [...contact(s,.61,.97,.38),line('orbit',0,2,.19,.19)],
    [shake(2.2),bend('body',0,[0,.94],[5,.88],[9,0]),line('orbit',0,4,.19,0),dust(8,12,.22,7,.06,2.9,'inward')]),

  'matron.egg': s => sheet(3,26,'Place a quiet egg, show its weight on the floor, then leave the real incubation to gameplay.',
    [line('animation',0,3,0,.38)],
    contact(s,.31,.64,.13),
    [shake(.8),bend('body',0,[0,.64],[4,.44],[7,.46],[12,0]),line('decal',1,16,.32,0),dust(11,15,.19,8,.06,1.1,'ground')]),

  'matron.hatch': s => sheet(3,21,'A shell rocks once, splits on the spawn, and leaves a bright seam after the opening has gone.',
    [bend('animation',0,[0,.4],[1,.05],[3,.66]),line('rumble',2,1,.08,.08)],
    [...contact(s,-.48,.9,.41),flash(.37)],
    [shake(2.3),asShape('wardBreak',line('body',0,4,.87,0)),bentTrail(2,5,.39,[0,.53],[3,.51],[10,0]),dust(5,16,.35,8,.09,2.1,'rise')]),

  'matron.cyst': s => sheet(3,34,'The loaded cyst bursts in a broad nova and sheds a long, hollow skirt of particles.',
    [line('rumble',0,3,.12,.36),line('decal',0,3,.6,.88),line('animation',1,2,.21,.81)],
    [...contact(s,-.72,1,.77),flash(.66)],
    [shake(5.6),bend('body',0,[0,1],[3,.7],[11,0]),line('color',0,5,.77,0),trail(1,15,.63,7,.57),dust(8,26,.77,13,.22,1.8,'ground')]),

  'matron.fall': s => sheet(2,23,'The falling load makes one dull splat, followed by a delayed stain and a small plume.',
    [line('animation',0,2,-.33,.38),line('decal',0,2,.32,.57)],
    contact(s,.53,.8,.25),
    [shake(2),line('body',0,5,.76,0),asShape('pool',line('body',5,11,.65,0)),bend('decal',3,[0,.12],[3,.48],[12,0]),dust(4,19,.39,9,.12,1.8,'rise')]),

  'matron.surface': s => sheet(3,30,'The floor opens beneath the returning shell; dust rises early and the exposed body settles last.',
    [line('decal',0,3,.28,.73),line('rumble',0,3,.03,.25),line('animation',1,2,.64,.88)],
    contact(s,-.81,1,.57),
    [shake(4.6),line('body',0,8,.95,0),dust(0,20,.65,10,.20,1.9,'rise'),bend('animation',0,[0,-.81],[4,.52],[13,.44],[25,0]),line('tailTone',8,22,.13,0)]),

  'matron.stagger': s => sheet(2,23,'Poise snaps inward; a brief shard fan gives way to the buckled pose.',
    [line('animation',0,2,-.08,.66)],
    contact(s,.83,.91,.35),
    [shake(3.1),line('body',0,4,.88,0),trail(0,8,.47,4,.46),bend('animation',0,[0,.83],[5,.78],[15,0]),dust(7,16,.29,8,.09,2.2,'fall')]),

  'regent.slam': s => sheet(4,32,'The Regent rises against the wind, drives a sharp front down, then throws clear of the dust.',
    [bend('animation',0,[0,.15],[2,-.53],[4,-.58]),line('orbit',2,2,.34,.12)],
    [...contact(s,.94,1,.72),flash(.61)],
    [shake(6.4),bend('body',0,[0,.99],[2,.52],[8,0]),line('color',0,3,.72,0),bend('animation',0,[0,.94],[4,-.39],[10,0]),trail(3,12,.55,6,.57),dust(8,24,.56,11,.20,1.8,'rise')]),

  'regent.swipe': s => sheet(3,19,'A wing rises and rakes across the roof; the bright cut stops while displaced air keeps turning.',
    [line('animation',0,3,.18,-.57),line('orbit',1,2,.14,.46)],
    contact(s,.52,.94,.42),
    [shake(2.9),line('radial',0,3,.42,0),line('body',0,5,.9,0),bend('orbit',0,[0,.46],[3,.65],[9,0]),dust(2,17,.34,9,.22,2.9,'wake')]),

  'regent.draft': s => sheet(4,25,'Compress the air overhead, drive the sleeve into the marked spot, leave the ground haze behind.',
    [line('orbit',0,4,.75,.17),line('animation',2,2,-.24,.48)],
    contact(s,.65,1,.51),
    [shake(2.8),bend('body',0,[0,.98],[3,.84],[7,.24],[13,0]),line('radial',0,4,.51,0),dust(3,22,.53,12,.21,2.3,'ground')]),

  'regent.roar': s => sheet(4,23,'A clipped cry pushes one front along the roof; its short whistle leaves space before the next real step.',
    [bend('rumble',0,[0,.05],[2,.29],[4,.14]),line('animation',1,3,0,.69)],
    [...contact(s,-.71,.98,.66),flash(.37)],
    [shake(4.7),line('radial',0,4,.66,0),line('body',0,6,.95,0),trail(0,13,.64,6,.62),line('tailTone',2,7,.23,0),dust(10,13,.31,7,.14,2.8,'wake')]),

  'regent.portal': s => sheet(3,27,'Wingbeats lift the mouth open; a ring of air outlasts the gate without announcing a spawn.',
    [line('animation',0,3,.13,-.44),line('rumble',1,2,.02,.14)],
    contact(s,-.52,.84,.31),
    [shake(1.8),line('body',0,11,.84,0),bend('orbit',1,[0,.14],[5,.68],[14,0]),trail(5,11,.38,5,.48),dust(15,12,.25,7,.16,2.2,'rise')]),

  'regent.intro': s => sheet(4,37,'A narrow halo widens on descent; the roof arrival ends on a soft landing breath.',
    [line('orbit',0,4,.12,.68),line('animation',0,4,-.52,-.14)],
    [...contact(s,.59,.88,.47),line('orbit',0,2,.71,.71)],
    [shake(3.9),line('orbit',0,8,.71,0),bend('body',0,[0,.88],[4,.54],[9,0]),asShape('downburst',line('body',9,10,.5,0)),line('color',0,3,.47,0),dust(5,32,.47,15,.18,1.5,'ground'),line('tailTone',9,18,.14,0)]),

  'regent.transition': s => sheet(4,39,'The crown lifts in a gust, holds open after the shift, then unwinds into long air filaments.',
    [line('rumble',0,4,.05,.31),line('animation',0,4,.48,-.57),line('orbit',2,2,.21,.54)],
    [...contact(s,-.69,1,.73),line('zoom',0,2,.026,.026)],
    [shake(5.2),bend('body',0,[0,.98],[7,.94],[17,0]),asShape('downburst',line('body',17,10,.62,0)),line('zoom',0,10,.026,0),line('color',0,4,.73,0),trail(5,24,.72,10,.44),dust(18,21,.39,11,.24,1.7,'rise')]),

  'regent.gale': s => sheet(4,37,'Hold the raised wing, snap the crown outwards, then let a low comb of wind run off the roof on the bearing.',
    [line('decal',0,2,.34,.08),bend('animation',0,[0,0],[2,-.74],[4,-.74]),line('rumble',3,1,.17,.17)],
    contact(s,.89,1,.7),
    [shake(5.95),line('radial',0,5,.7,0),line('body',0,4,.97,0),
      asShape('fan',bend('body',6,[0,.51],[4,.71],[9,0])),onBearing(trail(7,20,.73,8,.88)),
      bend('tailTone',1,[0,.22],[4,.08],[8,.14],[15,0]),dust(15,22,.35,12,.13,2.5,'wake')]),

  'regent.stagger': s => sheet(2,22,'A stiff wing loses lift; the broken ward falls silent before the wing finds its resting pose.',
    [line('animation',0,2,-.43,-.58),line('orbit',1,1,.32,.32)],
    [...contact(s,.72,.89,.37),flash(.25)],
    [shake(3.2),line('body',0,3,.85,0),bend('animation',0,[0,.72],[3,.58],[8,-.19],[16,0]),dust(1,21,.31,9,.21,2.6,'fall')]),
};

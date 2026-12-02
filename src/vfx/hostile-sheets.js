// All positions below are relative to the named phase, in 60 Hz frames. Keep the
// caution picture free of release art: the live warning can be cancelled. The
// conductor (two real frames) and the one existing sound belong to the contact.
const envelope = channel => (start, length, from, to, ...between) =>
  [channel, start, length, from, to, {keys:[[0,from], ...between, [length,to]]}];
const pose = envelope('animation'), mark = envelope('decal'), gather = envelope('orbit');
const body = envelope('body'), glint = envelope('flash'), breath = envelope('rumble'), tone = envelope('tailTone');
const radial = envelope('radial');
const shake = amplitude => ['shake',0,12,amplitude,0,{easing:'exp',tau:2.5}];
const dust = (start,length,from,life,hz,drift,amp=.12) =>
  ['dust',start,length,from,0,{life,noise:{hz,amp},drift}];
const strands = (start,length,from,life,moveRate) =>
  ['trail',start,length,from,0,{life,moveRate,scaleRate:2*moveRate}];
// Shared contact notation, not a release recipe. The bearing, recoil, local
// material and exposure are separate notes; the body and sound always coincide.
const strike = (bend,material,exposure,...other) => spec => [
  pose(0,2,bend,bend), body(0,2,material,material), ['hit',0,1,1,1,{cue:spec.sound}],
  [spec.post,0,2,exposure,exposure], ...other,
];
const sheet = (wind,tail,phrases,Anticipation,contact,Dissipation) => spec =>
  ({wind,tail,phrases,tracks:{Anticipation,Impact:contact(spec),Dissipation}});

export const hostileSheets = {
  'walker.slash': sheet(3,14,'Shoulder leads a single cut. The edge tucks back in three frames; only a low scuff remains.',
    [pose(0,3,0,.64,[1,.43])], strike(-.31,.82,.10),
    [shake(1.3),body(0,3,.82,0),pose(0,5,-.31,0),dust(3,11,.27,5,2.3,'ground')]),

  'mite.pounce': sheet(2,13,'Fold tight, spring to a point, then let a narrow thread outrun the feet.',
    [pose(0,2,.24,.93)], strike(-.70,.93,.14),
    [shake(1.2),radial(0,2,.14,0),body(0,2,.92,0),strands(0,7,.47,4,.58),dust(6,7,.20,3,2.7,'wake')]),

  'spitter.spit': sheet(4,16,'A throat pulse precedes one bead; the tiny rebound stays at the mouth, apart from the landing.',
    [pose(0,4,0,.68,[2,.66],[3,.37]),breath(1,3,.02,.09)], strike(-.22,.87,.09),
    [shake(.85),radial(0,2,.09,0),body(0,6,.84,0,[1,.36],[3,.45]),dust(1,15,.22,6,1.6,'rise')]),

  'spitter.pool': sheet(2,24,'The wet imprint spreads low, holds at its rim, then loses its fumes from the centre last.',
    [pose(0,2,0,.22),mark(1,1,.18,.29)], strike(-.08,.85,.14),
    [shake(.8),body(0,16,.8,0,[4,.44],[9,.39]),tone(2,7,.055,0),dust(7,17,.51,9,1.15,'rise')]),

  'skitter.leap': sheet(3,18,'Dip twice before the split wake. The limbs recover before the long parallel streaks die.',
    [pose(0,3,.09,.78,[1,.54],[2,.28])], strike(-.64,.92,.18),
    [shake(1.55),radial(0,3,.18,0),body(0,5,.84,0,[3,.63]),pose(0,4,-.64,0),strands(2,11,.56,6,.83),dust(10,8,.19,4,2.8,'wake')]),

  'brute.slam': sheet(4,25,'Brace over the front wedge; stone plates lift in one stride, then the weight sinks into grit.',
    [mark(0,4,.34,.72),pose(1,3,.18,.96),breath(2,2,.04,.18)], strike(-.74,.98,.46),
    [shake(4.7),body(0,11,.97,0,[3,.58],[6,.53]),tone(0,9,.16,0),dust(5,20,.70,9,1.7,'ground')]),

  'brute.charge': sheet(3,23,'The shoulders pitch before the skid; a flat wake lasts through the shove, with a dirty drag behind it.',
    [pose(0,3,.08,.81,[1,.53]),mark(1,2,.17,.39)], strike(-.49,.88,.30),
    [shake(3.3),radial(0,4,.3,0),body(0,12,.86,0,[6,.70]),strands(0,17,.67,7,.72),pose(3,6,-.30,0),dust(10,13,.41,6,2,'wake')]),

  'brute.wall': sheet(2,22,'An abrupt stop throws chips ahead; a short dead space separates their clatter from the settling rubble.',
    [pose(0,2,-.34,.8)], strike(.91,1,.48,glint(0,1,.53,0)),
    [shake(4.9),body(0,4,.97,0),pose(0,8,.91,0,[2,.66]),strands(4,7,.49,3,.40),dust(8,14,.63,6,2.6,'fall')]),

  'mote.beam': sheet(4,20,'A small iris tightens to a line. Cut its core in two frames and leave only spaced axial filaments.',
    [gather(0,4,.68,.13),pose(2,2,0,.38)], strike(-.18,1,.35,glint(0,1,.30,0)),
    [shake(2.2),radial(0,3,.35,0),body(0,2,.98,0),strands(1,14,.70,7,.66),dust(12,8,.17,4,1.5,'wake')]),

  'lobber.shell': sheet(3,16,'The lob winds against its launch, throws a small spray, and rolls the shoulders back under the shell.',
    [pose(0,3,.1,.88),breath(0,2,.015,.10)], strike(-.70,.83,.15),
    [shake(1.7),radial(0,3,.15,0),body(0,4,.78,0),pose(0,8,-.7,0,[3,.28]),dust(1,15,.39,7,2.2,'rise')]),

  'lobber.landing': sheet(2,27,'A point breaks into a crown of cinders; the ember tail drops after the pressure flash has gone.',
    [mark(0,2,.63,.84),pose(0,2,.04,.3)], strike(-.18,.99,.53,glint(0,1,.57,0)),
    [shake(4.6),body(0,8,.98,0,[2,.69]),strands(2,11,.65,6,.68),tone(1,12,.12,0),dust(9,18,.53,10,1.45,'fall')]),

  'titan.slam': sheet(4,34,'A held brace drives plates up. Keep the crest suspended, then drop its weight into a long floor roll.',
    [pose(0,4,.12,1,[2,.82]),breath(0,4,.05,.25),mark(2,2,.50,.82)], strike(-.96,1,.69),
    [shake(6.8),body(0,18,1,0,[4,.58],[9,.57]),pose(0,13,-.96,0,[4,-.82]),tone(0,17,.25,0),dust(6,28,.85,14,1.1,'ground')]),

  'titan.wave': sheet(4,30,'The marked point sends out a broken wheel. The rim runs ahead of its stretched sparks; dust follows behind.',
    [mark(0,4,.34,.86),pose(1,3,.23,.83)], strike(-.60,1,.56),
    [shake(5.6),radial(0,5,.56,0),body(0,14,.96,0,[2,.56],[8,.25]),strands(1,19,.76,8,.92),dust(12,18,.52,9,1.8,'ground')]),

  'titan.call': sheet(3,32,'An intake opens the nest; two unequal gate breaths subside to a hum rather than a ground strike.',
    [breath(0,3,.07,.26),pose(0,3,0,.6),gather(1,2,.54,.27)], strike(-.25,.80,.27),
    [shake(2.6),body(0,19,.76,0,[3,.28],[7,.62],[11,.25]),tone(3,21,.21,0),dust(11,21,.39,10,1.3,'rise')]),

  'hollow.burst': sheet(3,23,'Fold inward and briefly expose the core. Its shell flies apart immediately, leaving an empty centre.',
    [pose(0,3,0,.97),gather(0,3,.86,.07)], strike(-.81,1,.53,glint(0,1,.66,0)),
    [shake(4.6),body(0,5,1,0),strands(0,13,.79,6,.95),dust(7,16,.52,9,2.15,'fall')]),

  'shrike.dive': sheet(3,19,'A wing tuck cuts one diagonal. Open the wings late, behind the vanishing slash.',
    [pose(0,3,.12,.94,[2,.40])], strike(-.77,.96,.29),
    [shake(2.1),radial(0,3,.29,0),body(0,5,.94,0),strands(1,10,.58,5,.81),pose(4,7,-.35,0,[2,.19]),dust(8,11,.25,5,2.45,'wake')]),

  'coilwick.arc': sheet(3,18,'Tighten the coil; the confirmed mark sparks once, then briefly shows a weaker return current.',
    [pose(0,3,0,.48),gather(1,2,.64,.15)], strike(-.28,.95,.33,glint(0,1,.47,0)),
    [shake(2.3),radial(0,2,.33,0),body(0,3,.91,0),body(5,3,.34,0),strands(4,8,.43,4,.52),dust(8,10,.21,5,2.8,'rise')]),

  'slabback.slash': sheet(4,21,'A low scrape loads the plated shoulder. The blade drags at the end and sheds chips after the recoil.',
    [pose(0,4,.11,.91,[2,.44]),breath(2,2,.025,.11)], strike(-.52,.91,.25),
    [shake(3.1),body(0,9,.88,0,[3,.41],[6,.35]),pose(0,8,-.52,0),dust(6,15,.44,7,2.55,'fall')]),

  'buffer.slash': sheet(3,17,'The shoulder squares up, then follows through; the shear falls away before the shove pose unwinds.',
    [pose(0,3,.12,.86,[1,.55]),mark(2,1,.21,.37)], strike(-.85,.88,.28),
    [shake(3.0),radial(0,3,.28,0),body(0,5,.87,0,[2,.69]),pose(0,10,-.85,0,[4,-.7]),dust(2,15,.39,6,2.1,'wake')]),

  'rimepump.shot': sheet(3,21,'A piston squeezes out one needle; a fine frost fringe lengthens after the nozzle has snapped shut.',
    [pose(0,3,0,.89,[2,.76])], strike(-.57,.95,.22),
    [shake(1.9),radial(0,2,.22,0),body(0,4,.91,0,[1,.48]),pose(0,3,-.57,0),strands(3,13,.61,8,.36),dust(11,10,.26,5,1.25,'fall')]),

  'bellows.drop': sheet(3,17,'The bladder pinches and slips free. A low shoulder rebound and a little falling vapour stay with the Ray.',
    [pose(0,3,.21,.75,[1,.54]),breath(1,2,.02,.08)], strike(-.33,.75,.10),
    [shake(.85),body(0,4,.70,0),pose(1,8,-.33,0,[4,.17]),dust(4,13,.35,7,1.7,'fall')]),

  'bellows.landing': sheet(2,25,'The sac flattens before its skin gives; a second low mist crest replaces the fast cinder crown.',
    [mark(0,2,.44,.68),pose(1,1,.21,.50)], strike(-.43,.94,.39),
    [shake(3.7),body(0,10,.92,0,[2,.78],[4,.45]),tone(3,9,.095,0),dust(4,21,.71,12,1.2,'ground')]),

  'bellows.skim': sheet(4,23,'The wing folds into a low pass. Two pale wakes comb out as the body levels, without a blast.',
    [pose(0,4,.04,.50,[3,.45])], strike(-.16,.62,.045),
    [shake(.48),radial(0,2,.045,0),body(0,11,.58,0,[6,.45]),pose(0,9,-.16,0),strands(3,15,.35,8,.49),dust(13,10,.15,5,1.25,'wake')]),

  'spindle.field': sheet(3,29,'A brake pulse draws the field tight. Let the rim pinch a second time under the long decaying intake.',
    [gather(0,3,.84,.22),pose(1,2,.12,.70)], strike(-.47,.91,.31),
    [shake(2.6),body(0,18,.9,0,[4,.34],[8,.49]),gather(2,8,.61,0),tone(1,19,.14,0),dust(9,20,.42,10,1.4,'inward')]),

  'elite.orb': sheet(4,22,'A compressed halo opens into a three-pronged launch fan. A few ion sparks return to the muzzle after it shuts.',
    [gather(0,4,.96,.17),pose(1,3,.05,.55),breath(2,2,.04,.15)], strike(-.34,.90,.25),
    [shake(2.05),radial(0,3,.25,0),material('fan',0,6,.85,0,[2,.59]),gather(0,5,.48,0),dust(9,13,.30,6,2.35,'inward')]),

  'elite.trail': sheet(2,20,'One soft footprint lays down a smear. Its ember gutters once; only a thin rising wisp follows the step.',
    [pose(0,2,.03,.18)], strike(-.09,.63,.055),
    [shake(.42),body(0,13,.60,0,[4,.28],[7,.36]),dust(6,14,.34,8,1.15,'rise')]),

  'elite.death': sheet(4,31,'Draw heat in, rupture the core, then let the star of sparks dissolve into a long ash fall.',
    [pose(0,4,.09,.98),gather(0,4,.81,.09),breath(2,2,.04,.19)], strike(-.80,1,.63,glint(0,1,.68,0)),
    [shake(5.75),body(0,6,.98,0),material('sparkNova',6,8,.55,0),tone(0,13,.19,0),dust(8,23,.73,13,1.55,'fall')]),

  'elite.leech': sheet(3,26,'Draw the returning energy into the receiver. Narrow its halo under a low sustained tone, then leave the centre clear.',
    [pose(0,3,0,.36),breath(1,2,.025,.09)], strike(-.12,.78,.14),
    [shake(1.05),radial(0,4,.14,0),body(0,12,.77,0,[4,.65]),gather(0,10,.68,0),tone(4,13,.11,0),dust(8,18,.42,10,1.3,'inward')]),

  'elite.hive': sheet(4,28,'A bulge divides the shell. The gate drops back to a flat imprint while the air from the opening rises.',
    [pose(0,4,0,.73,[2,.53]),gather(2,2,.47,.21)], strike(-.45,.92,.25),
    [shake(2.4),body(0,9,.90,0,[4,.61]),material('seal',9,10,.44,0),tone(2,11,.14,0),dust(8,20,.51,10,1.65,'rise')]),

  'elite.plate': sheet(2,19,'A bright seam parts cleanly. The shell vanishes first; staggered flakes and a tiny metal ring remain.',
    [pose(0,2,-.10,.58),mark(1,1,.14,.34)], strike(-.52,.98,.30,glint(0,1,.49,0)),
    [shake(3.3),body(0,4,.96,0),strands(1,10,.59,4,.34),tone(4,6,.06,0),dust(7,12,.38,6,2.9,'fall')]),

  'elite.blink': sheet(2,16,'Pinch the old outline shut. For three frames its outline is gone; a dim ring briefly remembers the departure.',
    [pose(0,2,.12,.54),gather(0,2,.5,.09)], strike(-.22,.88,.20),
    [shake(1.35),radial(0,2,.2,0),body(0,2,.85,0),material('seal',5,5,.32,0),dust(6,10,.21,4,1.9,'inward')]),

  'lurker.direct': sheet(3,17,'The knuckle snaps its wire straight. A short metallic tail carries the return stroke after the hand relaxes.',
    [pose(0,3,.06,.66,[2,.53])], strike(-.40,.91,.21),
    [shake(2.05),body(0,4,.89,0),material('thrust',4,3,.34,0),tone(1,9,.085,0),dust(7,10,.22,5,2.6,'wake')]),

  'lurker.ambush': sheet(2,20,'One tight fold opens into a hard palm. Keep the core brief and let a delayed wrist recoil sell the withdrawal.',
    [pose(0,2,.25,.95)], strike(-.94,1,.47,glint(0,1,.30,0)),
    [shake(4.25),radial(0,3,.47,0),body(0,3,.98,0),pose(0,9,-.94,0,[3,-.25],[5,.41]),strands(4,7,.44,4,.62),dust(8,12,.34,5,2,'wake')]),

  'lurker.escape': sheet(4,27,'A quiet floor mark opens wide under the escaping group. The gate closes into an outgoing wave rather than a hit flash.',
    [mark(0,4,.17,.56),pose(2,2,.07,.38)], strike(-.18,.85,.22),
    [shake(2.25),body(0,8,.82,0,[4,.57]),material('sparkNova',8,9,.43,0),dust(5,22,.41,11,1.85,'ground')]),

  'lurker.crowd': sheet(4,26,'The silhouette draws in below the crown, then unfolds. An upward wisp lingers at the changed pedestrian.',
    [pose(0,4,0,.79,[2,.32]),breath(0,4,.02,.12)], strike(-.39,.81,.23),
    [shake(1.65),body(0,10,.78,0,[6,.46]),pose(0,12,-.39,0,[4,.25]),tone(5,10,.08,0),dust(9,17,.43,8,1.55,'rise')]),

  'lurker.rifle': sheet(2,13,'A level shoulder and one dry muzzle tick. The bolt goes out before a tiny wisp rises from the barrel.',
    [pose(0,2,.02,.24)], strike(-.29,.83,.095,glint(0,1,.21,0)),
    [shake(.8),radial(0,2,.095,0),body(0,2,.8,0),pose(0,4,-.29,0),dust(2,11,.20,5,2,'rise')]),

  'lurker.heelprint': sheet(3,24,'Set the heel at the expired mark. Its print holds level while the foot lifts, then fades into a shallow scuff.',
    [mark(0,3,.22,.7),pose(0,3,.04,.69,[1,.21])], strike(.57,.93,.31),
    [shake(2.95),body(0,15,.88,0,[5,.76],[9,.38]),pose(0,6,.57,0),dust(8,16,.41,8,1.75,'ground')]),

  'lurker.assimilate': sheet(4,30,'The thread takes up slack at the new host; a small crown answers there after the link goes quiet.',
    [pose(0,4,.02,.48),gather(1,3,.56,.18)], strike(-.19,.84,.22),
    [shake(1.7),radial(0,3,.22,0),body(0,6,.82,0),material('crown',8,11,.53,0),tone(5,17,.14,0),dust(14,16,.37,7,1.3,'inward')]),
};

// A change of material is a new body clip, not a new hit or a second conductor.
function material(shape,...args) {
  const row=body(...args);
  row[5].shape=shape;
  return row;
}

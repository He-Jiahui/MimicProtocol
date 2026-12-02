// Storyboard frames at 60 Hz. Each row starts relative to its own phase. Contact
// always freezes the same picture; differences within that hold would never be seen.
const clip = (channel, at, frames, from, to, extra) => [channel, at, frames, from, to, extra];
function curve(channel, at, keys, extra) {
  return clip(channel, at, keys.at(-1)[0], keys[0][1], keys.at(-1)[1], { ...extra, keys });
}
const strike = (s, pose, body, radial, flash) => {
  const held = s.max ? 3 : 2;
  return [clip('animation',0,held,pose,pose), clip('body',0,held,body,body),
    clip('radial',0,held,radial,radial), clip('hit',0,1,1,1,{cue:s.sound}), clip('flash',0,1,flash,0,{life:1})];
};
const shake = px => clip('shake',0,12,px,0,{easing:'exp',tau:2.2});
const stroke = (at, frames, shape, from, to=0) => clip('body',at,frames,from,to,{shape});
const filament = (at, frames, gain, life, speed) => clip('trail',at,frames,gain,0,{life,moveRate:speed,scaleRate:speed*2});
const residue = (at, frames, gain, life, amp, hz, drift) => clip('dust',at,frames,gain,0,{life,noise:{amp,hz},...(drift ? {drift} : {})});
const sheet = (wind,tail,phrases,Anticipation,Impact,Dissipation) => ({wind,tail,phrases,tracks:{Anticipation,Impact,Dissipation}});

export const playerSheets = {
  seamThrust: s => sheet(5,18,'Pin the heel, punch straight through, snap the shaft back before the filings fall.',[
    clip('movement',0,4,0,-.18), clip('animation',2,3,.12,.56), clip('decal',3,2,.12,.4),
  ],[...strike(s,-.32,1,.22,.42),clip('movement',0,2,.29,.29)], [
    shake(1.9),clip('radial',0,2,.22,0),stroke(0,3,'thrust',.88),clip('movement',0,4,.29,0),filament(0,9,.52,4,.65),residue(6,12,.26,8,.06,2.6,'fall'),
  ]),
  fuseTack: s => sheet(12,26,'Squeeze the jaws in two notches; the stamp stays planted while one copper lip springs open.',[
    curve('orbit',0,[[0,.78],[4,.42],[8,.42],[12,.12]]),clip('decal',5,7,.16,.73),clip('animation',8,4,0,.48),
  ],[...strike(s,.36,.83,.12,.37),clip('color',0,2,.22,.22)], [
    shake(1.4),clip('radial',0,2,.12,0),clip('color',0,3,.22,0),curve('body',0,[[0,.83],[5,.8],[8,.34],[15,0]]),clip('orbit',4,6,.48,.06),
    filament(1,9,.26,4,.22),residue(13,13,.31,9,.045,1.5,'ground'),
  ]),
  slipStep: s => sheet(4,19,'Leave an empty first beat, slip the seam sideways, then close the wake behind the heel.',[
    clip('movement',1,3,0,-.11),clip('orbit',2,2,.62,.13),
  ],[...strike(s,-.18,.66,.09,.21),clip('blur',0,2,.13,.13)], [
    shake(.85),clip('radial',0,2,.09,0),curve('movement',0,[[0,.18],[2,-.08],[5,0]]),stroke(0,4,'wake',.55),
    stroke(5,5,'thrust',.37),filament(2,13,.47,5,.85),residue(10,9,.16,7,.035,1.8,'wake'),
  ]),
  patternDouble: s => sheet(23,43,'Draw a gate in two breaths; the bright original closes, and a quieter second impression follows across a gap.',[
    curve('rumble',0,[[0,.02],[6,.24],[10,.04],[21,.39]]),clip('decal',2,19,.1,.8),clip('orbit',8,15,.96,.16),
    curve('animation',11,[[0,0],[6,.6],[9,.31],[12,.73]]),clip('zoom',17,6,0,.035),
  ],[...strike(s,-.38,1,.68,.88),clip('color',0,3,.67,.67)], [
    shake(4.6),clip('radial',0,5,.68,0),clip('color',0,6,.67,0),stroke(0,8,'gate',1),stroke(11,13,'gate',.67),clip('decal',12,13,.58,0),
    clip('tailTone',10,17,.31,0),filament(0,17,.61,7,.34),residue(21,22,.58,17,.14,1.7,'rise'),
  ]),
  tracerIndex: s => sheet(4,16,'Sight pinches once. A single dart snaps clear; the thin index ring closes after the tip is gone.',[
    clip('decal',0,3,.12,.38),clip('zoom',2,2,0,.012),
  ],[...strike(s,-.1,.92,.18,.3),clip('movement',0,2,-.07,-.07)], [
    shake(.95),clip('radial',0,2,.18,0),stroke(0,2,'bolt',.76),clip('orbit',3,5,.33,.025),filament(0,7,.45,3,.8),residue(8,8,.14,6,.028,2.2,'inward'),
  ]),
  offsetBreak: s => sheet(17,30,'Cross the mark twice, then interrupt the sight line. A short fracture opens into the delayed rim.',[
    clip('decal',0,5,.48,0),clip('decal',8,9,.16,.93),clip('vignette',7,10,.02,.26),clip('animation',13,4,0,.49),
  ],[...strike(s,-.26,1,.61,.74),clip('distortion',0,2,.58,.58)], [
    shake(3.6),stroke(0,6,'rupture',.96),clip('radial',0,4,.61,0),stroke(6,9,'sparkNova',.43),
    filament(4,12,.57,5,.56),residue(11,19,.44,13,.10,2.7),
  ]),
  chainStep: s => sheet(6,23,'Take up slack; the leading link bites and the trailing link draws tight after the step.',[
    curve('movement',0,[[0,0],[3,-.13],[6,-.05]]),clip('orbit',3,3,.51,.12),
  ],[...strike(s,-.21,.9,.19,.36),clip('movement',0,2,.24,.24)], [
    shake(1.55),clip('radial',0,3,.19,0),stroke(0,4,'chain',.88),clip('movement',0,7,.24,0),stroke(6,6,'chain',.43),clip('tailTone',6,5,.11,0),
    filament(5,13,.54,5,.59),residue(14,9,.21,8,.04,3.2,'inward'),
  ]),
  datumStake: s => sheet(20,42,'Lower the sight onto a fixed point. The foot locks hard; tethers gather inward after the stamp.',[
    clip('decal',0,20,.16,.94),clip('movement',4,13,0,-.12),clip('rumble',7,13,.03,.28),clip('animation',15,5,.06,.77),
  ],[...strike(s,.63,1,.54,.72),clip('zoom',0,3,.048,.048)], [
    shake(4.5),clip('radial',0,4,.54,0),curve('body',0,[[0,1],[7,.86],[11,.25],[14,0]]),stroke(14,10,'chain',.61),
    clip('orbit',7,19,.94,.035),clip('zoom',0,9,.048,0),filament(2,14,.48,6,.3),residue(20,22,.46,17,.09,1.3,'inward'),
  ]),
  burstRifle: s => sheet(3,16,'Brace once; the first muzzle streak leads two progressively weaker afterimages four frames apart.',[
    clip('animation',0,3,.04,.33),clip('movement',2,1,0,-.07),clip('vignette',1,2,0,.035),
  ],[...strike(s,-.24,1,.16,.45)], [
    shake(1.55),clip('radial',0,2,.16,0),stroke(0,2,'bolt',.85),stroke(2,2,'bolt',.63),stroke(6,2,'bolt',.38),
    curve('movement',0,[[0,-.13],[2,0],[3,-.08],[5,0],[7,-.045],[9,0]]),filament(0,8,.4,3,.74),residue(4,12,.26,8,.07,2.4,'rise'),
  ]),
  piercingLine: s => sheet(24,37,'A long iris narrows to a still point. The held rail owns the trace; its core disappears before its spaced edge filaments.',[
    clip('rumble',0,22,.03,.39),curve('orbit',1,[[0,1.14],[12,.74],[19,.13],[23,.11]]),clip('animation',6,18,.04,.72),
    clip('zoom',12,12,0,.047),clip('vignette',17,7,0,.29),
  ],[...strike(s,-.42,1,.85,.89),clip('movement',0,2,-.22,-.22),clip('distortion',0,2,.53,.53)], [
    shake(4.2),curve('body',0,[[0,.95],[2,.81],[4,.18],[9,0]]),clip('radial',0,7,.85,0),clip('movement',0,6,-.22,0),
    clip('tailTone',1,13,.25,0),filament(0,32,.92,10,.52),residue(17,20,.37,15,.08,1.75,'wake'),
  ]),
  tacticalRoll: s => sheet(5,20,'Tuck low, carry the roll through contact, then uncoil on a second quieter shoulder beat.',[
    clip('animation',0,5,0,.85),clip('movement',2,3,0,-.12),
  ],[...strike(s,.88,.57,.085,.18),clip('blur',0,2,.15,.15)], [
    shake(.8),clip('radial',0,2,.085,0),curve('animation',0,[[0,.88],[4,.72],[8,-.13],[11,0]]),stroke(0,5,'wake',.52),
    clip('movement',3,7,.16,0),filament(1,9,.32,4,.56),residue(6,14,.36,10,.085,1.9,'ground'),
  ]),
  barrage: s => sheet(16,43,'Set the brace, fan the first salvo, then repeat the opening cadence in shrinking packets under a cooling muzzle.',[
    clip('movement',0,13,0,-.19),clip('rumble',2,14,.04,.42),clip('animation',4,12,0,.66),clip('decal',10,6,.15,.62),
  ],[...strike(s,-.47,1,.73,.97),clip('zoom',0,3,.053,.053),clip('color',0,3,.54,.54)], [
    shake(5.3),clip('radial',0,4,.73,0),clip('color',0,5,.54,0),stroke(0,4,'salvo',1),stroke(5,3,'salvo',.81),stroke(10,3,'salvo',.62),stroke(15,3,'salvo',.43),
    curve('tailTone',0,[[0,.36],[4,.12],[6,.28],[10,.11],[12,.2],[19,0]]),clip('zoom',0,14,.053,0),
    filament(2,24,.83,8,.7),residue(16,27,.53,16,.10,2.05,'rise'),
  ]),
  threeStrike: s => sheet(4,15,'Load from the wrist. A shallow cut opens once; sparks peel off the blade while the pose resets for the next swing.',[
    clip('movement',0,2,0,-.09),clip('animation',1,3,0,.41),clip('orbit',2,2,.37,.09),
  ],[...strike(s,-.27,.83,.18,.43),clip('movement',0,2,.13,.13)], [
    shake(1.65),clip('radial',0,2,.18,0),stroke(0,5,'shear',.72),clip('animation',0,4,-.27,0),filament(0,8,.54,4,.58),residue(6,9,.21,6,.05,2.8,'fall'),
  ]),
  'threeStrike.finisher': s => sheet(10,31,'Hang on the backswing, shear through on the third count, then let the broken edge tumble out of the arc.',[
    curve('animation',0,[[0,0],[4,.76],[8,.76],[10,.93]]),clip('movement',0,8,0,-.24),clip('vignette',5,5,0,.32),
  ],[...strike(s,-.57,1,.88,1),clip('movement',0,3,.35,.35),clip('distortion',0,3,.68,.68)], [
    shake(6),stroke(0,7,'shear',1),stroke(8,7,'wardBreak',.61),clip('movement',0,8,.35,0),clip('radial',0,5,.88,0),
    filament(2,16,.8,6,.82),residue(12,19,.54,14,.15,2.75,'fall'),
  ]),
  latchcut: s => sheet(8,25,'Hang on the hook, snatch it taut, then let the hooked edge flick back along the cut.',[
    clip('orbit',0,6,.69,.075),curve('movement',2,[[0,0],[3,-.2],[6,-.19]]),clip('animation',4,4,0,.54),
  ],[...strike(s,-.39,.98,.45,.6),clip('movement',0,2,.28,.28)], [
    shake(2.65),clip('radial',0,4,.45,0),stroke(0,4,'thrust',.92),curve('movement',0,[[0,.28],[3,.21],[6,-.14],[10,0]]),
    stroke(7,7,'shear',.51),filament(3,13,.58,6,.71),residue(13,12,.3,9,.065,2.35,'inward'),
  ]),
  lunge: s => sheet(3,18,'Compress hard at the toes, drive a narrow wake straight out, and coast in a long filament with almost no dust.',[
    clip('animation',0,3,.03,.69),clip('movement',0,3,0,-.23),clip('blur',2,1,.075,0),
  ],[...strike(s,-.46,.97,.39,.48),clip('movement',0,2,.36,.36)], [
    shake(2.15),stroke(0,3,'thrust',.9),clip('movement',0,8,.36,0),clip('radial',0,3,.39,0),
    filament(0,18,.7,6,.98),residue(8,10,.13,8,.035,2.5,'wake'),
  ]),
  shearwake: s => sheet(19,45,'Wind a tight sleeve around the blade. Contact opens a ring; the sleeve turns once more as the outer grit falls away.',[
    clip('rumble',0,17,.05,.38),curve('orbit',0,[[0,1.09],[8,.28],[12,.51],[19,.12]]),clip('animation',8,11,0,.71),
    clip('vignette',11,8,0,.26),clip('decal',14,5,.14,.77),
  ],[...strike(s,-.39,1,.8,.91),clip('orbit',0,3,1.2,1.2),clip('color',0,3,.69,.69)], [
    shake(5.6),curve('body',0,[[0,1],[7,.49],[13,.73],[20,.19],[27,0]]),
    curve('orbit',0,[[0,.98],[8,.67],[14,.88],[24,.04]]),clip('radial',0,6,.8,0),
    filament(0,27,.84,9,.47),residue(16,29,.57,19,.19,2.15,'fall'),clip('tailTone',7,19,.23,0),
  ]),
  markerGrenade: s => sheet(8,24,'Scoop and release the shell. The throw leaves a thin descending spark; a small sight ring closes on its wake.',[
    curve('animation',0,[[0,0],[3,.59],[8,.17]]),clip('movement',3,5,0,.12),clip('decal',5,3,.08,.41),
  ],[...strike(s,-.31,.78,.24,.44)], [
    shake(1.8),clip('radial',0,3,.24,0),stroke(0,6,'cinder',.77),clip('orbit',7,8,.55,.04),filament(1,15,.46,5,.52),residue(12,12,.32,9,.09,2.6,'fall'),
  ]),
  deploySentry: s => sheet(11,29,'Level the mount, stamp its foot, then lift a small sight above the fading base. The final hum follows the latch.',[
    clip('decal',0,11,.19,.82),clip('animation',1,7,0,.6),clip('movement',6,5,0,-.09),
  ],[...strike(s,.46,.89,.12,.33)], [
    shake(1.5),clip('radial',0,2,.12,0),stroke(0,8,'seal',.85),clip('animation',0,6,.46,0),stroke(8,8,'crown',.44),
    clip('tailTone',11,11,.19,0),filament(2,8,.3,4,.2),residue(13,16,.24,10,.05,1.35,'ground'),
  ]),
  tacticalHop: s => sheet(7,20,'Sink, lift, and leave the camera level; the feet settle on a late dust puff and a short radio chirp of light.',[
    curve('animation',0,[[0,0],[3,.74],[7,-.28]]),clip('orbit',4,3,.31,.07),
  ],[...strike(s,-.37,.58,.1,.25),clip('zoom',0,2,.009,.009)], [
    shake(.95),clip('radial',0,2,.1,0),clip('zoom',0,3,.009,0),stroke(0,3,'wardBreak',.46),curve('animation',0,[[0,-.37],[4,.38],[8,0]]),
    clip('decal',5,5,.38,0),filament(1,6,.24,3,.34),residue(7,13,.46,9,.09,2.1,'rise'),
  ]),
  switchyardFlight: s => sheet(21,48,'Transmit two short calls into a closing reticle. A downward strike leads a broad pressure front and a lingering exhaust plume.',[
    clip('rumble',0,5,.02,.19),clip('rumble',8,8,.05,.32),curve('decal',4,[[0,.16],[6,.76],[10,.43],[17,.97]]),
    clip('zoom',12,9,0,.045),clip('animation',16,5,0,.39),
  ],[...strike(s,-.47,1,.95,1),clip('distortion',0,3,.76,.76),clip('blur',0,3,.2,.2)], [
    shake(5.85),stroke(0,8,'airstrike',1),stroke(9,12,'downburst',.65),clip('radial',0,9,.95,0),
    clip('tailTone',5,19,.31,0),filament(4,22,.82,8,.7),residue(18,30,.64,21,.19,1.6,'rise'),
  ]),
  toxicSpit: s => sheet(5,19,'Swell the throat, pop the bead, and let a wet fleck settle in a tiny floor stain.',[
    curve('animation',0,[[0,0],[3,.49],[5,.46]]),clip('rumble',3,2,.015,.09),clip('color',1,4,.015,.085),
  ],[...strike(s,-.18,.76,.105,.26)], [
    shake(1),clip('radial',0,2,.105,0),stroke(0,4,'orb',.7),stroke(5,5,'pool',.34),filament(1,7,.29,3,.35),residue(8,11,.35,8,.08,1.45,'ground'),
  ]),
  witherCloud: s => sheet(14,40,'Cup the mist, release a dull pool, and let the vapor carry the phrase long after the throw has settled.',[
    clip('color',0,13,.015,.15),clip('orbit',2,11,.76,.24),clip('animation',7,7,0,.48),clip('rumble',10,4,.025,.17),
  ],[...strike(s,-.23,.76,.16,.32),clip('color',0,2,.29,.29)], [
    shake(1.85),clip('radial',0,4,.16,0),curve('body',0,[[0,.76],[7,.79],[14,.46],[23,0]]),clip('color',0,18,.29,0),
    filament(0,10,.33,5,.2),residue(4,36,.73,23,.18,1.15,'rise'),clip('tailTone',6,21,.17,0),
  ]),
  acidSlide: s => sheet(5,29,'Fold down onto the slick. The wake runs low, then gives way to a flat puddle and fumes that hug the floor.',[
    clip('animation',0,5,0,.7),clip('color',3,2,.03,.11),
  ],[...strike(s,.66,.71,.15,.27),clip('movement',0,2,.18,.18)], [
    shake(1.2),clip('radial',0,3,.15,0),stroke(0,5,'wake',.7),clip('animation',0,9,.66,0),stroke(5,14,'pool',.53),
    filament(3,16,.49,6,.61),residue(10,19,.45,12,.10,1.55,'ground'),
  ]),
  plagueBurst: s => sheet(18,46,'Two unequal swells collapse onto one host. The infection leaves a smaller throbbing echo, then folds back into quiet residue.',[
    curve('rumble',0,[[0,.02],[5,.2],[9,.045],[18,.44]]),curve('orbit',2,[[0,.82],[5,.22],[9,.62],[16,.08]]),
    clip('vignette',7,11,0,.31),clip('animation',11,7,0,.68),
  ],[...strike(s,-.4,1,.67,.86),clip('color',0,3,.8,.8)], [
    shake(4.9),clip('radial',0,6,.67,0),curve('body',0,[[0,1],[5,.2],[9,.56],[15,.12],[19,.33],[26,0]]),
    curve('color',0,[[0,.8],[7,.2],[12,.35],[22,0]]),clip('orbit',15,12,.55,.045),
    filament(4,19,.67,7,.38),residue(19,27,.61,18,.14,1.4,'inward'),
  ]),
};

// Symbolic notices only. A raid without a presentation listener does no VFX work.
export const strikeScore = {walker:'walker.slash',slabback:'slabback.slash',buffer:'buffer.slash',mite:'mite.pounce',skitter:'skitter.leap',brute:'brute.slam',titan:'titan.slam',hollow:'hollow.burst',spitter:'spitter.spit',lobber:'lobber.shell'};
const blastScores={ 'Spore rain':'matron.rain','Downdraft':'regent.draft','Swing landing':'matron.swing','Falling sac':'matron.fall','Spit fan':'matron.fan','Sac burst':'matron.sac','Cyst burst':'matron.cyst','Cinder shell':'lobber.landing','Dropped sac':'bellows.landing','Shockwave':'titan.wave','Blazing death burst':'elite.death' };
export function blastScore(source,encounter){
  const shared={Slam:'slam',Swipe:'swipe','Chain roar':'roar'}[source];
  return shared && encounter ? `${encounter.roof?'regent':'matron'}.${shared}` : blastScores[source];
}

// Preserve the native event for captions and for listeners outside the score radius.
// Only its matching impact cue can take over playback of this exact event.
export function soundAtRelease(raid,id,actor,point,name,x,z) {
  const sound=raid.sfx(name,x,z);
  raid.onPresentation?.(id,actor,point,null,[sound]);
}

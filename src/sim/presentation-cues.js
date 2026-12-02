// Symbolic notices only. A raid without a presentation listener does no VFX work.
export const strikeScore = {walker:'walker.slash',slabback:'slabback.slash',buffer:'buffer.slash',mite:'mite.pounce',skitter:'skitter.leap',brute:'brute.slam',titan:'titan.slam',hollow:'hollow.burst',spitter:'spitter.spit',lobber:'lobber.shell'};
const blastScores={ 'Spore rain':'matron.rain','Downdraft':'regent.draft','Swing landing':'matron.swing','Falling sac':'matron.fall','Spit fan':'matron.fan','Sac burst':'matron.sac','Cyst burst':'matron.cyst','Cinder shell':'lobber.landing','Dropped sac':'bellows.landing','Shockwave':'titan.wave','Blazing death burst':'elite.death' };
export function blastScore(source,encounter){
  const shared={Slam:'slam',Swipe:'swipe','Chain roar':'roar'}[source];
  return shared && encounter ? `${encounter.roof?'regent':'matron'}.${shared}` : blastScores[source];
}

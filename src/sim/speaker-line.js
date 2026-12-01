// Speaker lines (contract H3, PR-O2; DESIGN 2.0 Speakers, 5.9.3 Conventions).
//
// raid.say(text, { speaker, key, valid, kind }) sends the same { t: 'relay', text, key, valid }
// event that raid.relay() sends, plus who speaks and how the line is delivered. raid.relay() keeps
// its signature and behaviour: its lines carry neither field and the HUD delivers them as before.
//
//   speaker  relay      Relay · Command (the existing Relay portrait)
//            operator   the operator on the radio (Dawn Squad)
//            self       the operator, to self: no radio
//            narration  a caption with no speaker
//            effect     the static before first contact: noise for 2.0 s, no speaker, no text
//            resident   a resident's reply, as a caption tagged "Resident"
//   kind     lesson     stays true: the teaching hold, never withdrawn unread
//            moment     keyed to its task: dropped from the queue once `valid` says it is stale
export const SPEAKERS = ['relay', 'operator', 'self', 'narration', 'effect', 'resident'];
export const LINE_KINDS = ['lesson', 'moment'];

export function speakerLine(text, { speaker = 'relay', key = null, valid = null, kind = 'moment' } = {}) {
  if (!SPEAKERS.includes(speaker)) throw new Error(`raid.say: unknown speaker "${speaker}"`);
  if (!LINE_KINDS.includes(kind)) throw new Error(`raid.say: unknown kind "${kind}"`);
  // The effect is not a line: whatever text a caller passes, nothing is printed or kept.
  return { t: 'relay', text: speaker === 'effect' ? '' : text, key, valid, speaker, kind };
}

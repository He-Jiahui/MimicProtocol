// Speakers in the Relay box (PR-O2, contract H3; DESIGN 2.0, 2.7, 5.9.3).
//
// Every radio line reaches the HUD as a { t: 'relay', text, key, valid } event. A line from
// raid.say() also carries `speaker` and `kind` (src/sim/speaker-line.js); a line from raid.relay()
// carries neither and is delivered exactly as before: keyed lines queue ahead of chatter, chatter
// is capped at two and cut short by a keyed line, a stale keyed line is withdrawn, and the
// teaching hold and LESSON tag go to TEACH_KEYS lines in a teaching mode (relayHold).
//
// A speaker line is scripted: it queues with the keyed lines in the order it was said, and a
// later line normally leaves the current hold intact. Chapter intel can supersede the opening
// brief. Otherwise its kind decides delivery (5.9.3):
//   lesson  the teaching hold in any mode; kept in the live queue regardless of validity.
//   moment  the ordinary hold; dropped from the queue, or taken off the box, once it is stale.
// Every speaker line is kept in the pause sheet's radio reader with its tag; the static effect
// is not a line (2.0 s of noise, no speaker, no text) and is not kept.
//
// The queue functions work on any object holding the HUD's fields (relayQ, relayT, currentRelay,
// radioNotes), so the Hud and the unit tests share them.
import { t } from '../i18n/index.js';
import { relayHold } from './hud-modes.js';
import { SPEAKERS } from '../sim/speaker-line.js';

export { SPEAKERS };
export const EFFECT_SECONDS = 2.0;
// A keyed or spoken line cuts plain chatter on screen to this, and chatter queues at most two deep.
const CHATTER_CUT = 1.2, CHATTER_CAP = 2;

// How each speaker is drawn (2.0, 2.10 decisions 1 and 2, 5.9.3).
//   portrait  'relay' (RELAY_AVATAR), 'operator' (a flat helmet glyph in the kit colour) or null
//   layout    'radio'   the dialogue plate
//             'self'    the plate marked "to self": dashed edge, italic line, no radio
//             'caption' no portrait, the line centred between two rules (set apart by layout)
//             'effect'  the noise pattern alone
//   radio     a line heard over the radio: the cue a hiss would key on (PR-F6 owns the sound)
export const SPEAKER_STYLE = {
  relay: { portrait: 'relay', layout: 'radio', radio: true },
  operator: { portrait: 'operator', layout: 'radio', radio: true },
  self: { portrait: 'operator', layout: 'self', radio: false },
  narration: { portrait: null, layout: 'caption', radio: false },
  effect: { portrait: null, layout: 'effect', radio: true },
  resident: { portrait: null, layout: 'caption', radio: false },
};

// The speaker tag on screen. Narration and the effect carry none.
export function speakerTag(speaker) {
  switch (speaker) {
    case 'relay': return t('Relay · Command');
    case 'operator': return t('Operator');
    case 'self': return `${t('Operator')} · ${t('to self')}`;
    case 'resident': return t('Resident');
    default: return '';
  }
}

// The operator's portrait until a rendered still replaces it (decision 1, PR-F4): a helmet seen
// from the front, one flat fill in currentColor (the kit colour) with the visor cut out.
export const OPERATOR_GLYPH = '<svg viewBox="0 0 24 24" aria-hidden="true">'
  + '<path fill="currentColor" d="M12 2.5c-4.7 0-8 3.6-8 8.2v5.6c0 .9.7 1.6 1.6 1.6h2.1l1.1 3.6h6.4l1.1-3.6h2.1c.9 0 1.6-.7 1.6-1.6v-5.6c0-4.6-3.3-8.2-8-8.2z"/>'
  + '<path fill="#0b1419" d="M6.4 10.2h11.2v3.4c0 .8-.6 1.4-1.4 1.4H7.8c-.8 0-1.4-.6-1.4-1.4z"/>'
  + '<path fill="#0b1419" d="M11.3 3.6h1.4v4.6h-1.4z"/></svg>';

const isChatter = (e) => !e.key && !e.speaker;
// What may still be shown: a lesson always; anything else while the HUD's radioValid holds.
export const lineAlive = (e, valid) => e.kind === 'lesson' || valid(e);
const sameText = (a, b) => a === b || (typeof a === 'object' && typeof b === 'object' && a && b
  && a.source === b.source && a.touch === b.touch && JSON.stringify(a.values) === JSON.stringify(b.values));

// Keep a line for the radio reader. Relay's keyed lines replace their key's older line and drop
// stale ones, as before; a speaker line is kept with every other (5.9.3), once per text.
export function noteLine(s, e, valid) {
  if (e.speaker) {
    if (e.speaker === 'effect') return;
    s.radioNotes = s.radioNotes.filter((n) => !(n.speaker === e.speaker && sameText(n.text, e.text)));
    s.radioNotes.push(e);
  } else if (e.key) {
    s.radioNotes = s.radioNotes.filter((n) => n.speaker || (n.key !== e.key && valid(n)));
    s.radioNotes.push(e);
  }
}

// A line arrives from the sim.
export function queueLine(s, e, valid) {
  noteLine(s, e, valid);
  if (e.key === 'chapterPost') {
    // Only the opening brief and survey order can precede a post as chapter speech.
    // Their reader copies are already filed. Leave earlier post reports in FIFO order.
    const opening = n => n?.key === 'chapter' && n.speaker;
    s.relayQ = s.relayQ.filter(n => !opening(n));
    if (opening(s.currentRelay)) s.relayT = 0;
  }
  if (isChatter(e)) {
    if (s.relayQ.filter(isChatter).length < CHATTER_CAP) s.relayQ.push(e);
    return;
  }
  if (s.currentRelay && isChatter(s.currentRelay)) s.relayT = Math.min(s.relayT, CHATTER_CUT);
  const beforeChatter = s.relayQ.findIndex(isChatter);
  s.relayQ.splice(beforeChatter < 0 ? s.relayQ.length : beforeChatter, 0, e);
}

// How long a line stays up, and whether a Relay line earns the LESSON tag. The effect is a fixed
// 2.0 s; everything else follows relayHold (a speaker line by its kind).
export function lineHold(layout, e, text) {
  if (e.speaker === 'effect') return { seconds: EFFECT_SECONDS, teach: false };
  return relayHold(layout, e, text);
}

// One HUD frame. Returns the line that has just come up with its hold, false when the box should
// be hidden, or null while the current line keeps its time. holdOf(e) gives lineHold's answer.
export function advanceLine(s, dt, valid, holdOf) {
  if (s.currentRelay && !lineAlive(s.currentRelay, valid)) s.relayT = 0;
  if (s.relayT > 0) s.relayT -= dt;
  if (s.relayT > 0) return null;
  while (s.relayQ.length && !lineAlive(s.relayQ[0], valid)) s.relayQ.shift();
  if (!s.relayQ.length) return false;
  const line = s.currentRelay = s.relayQ.shift(), hold = holdOf(line);
  s.relayT = hold.seconds;
  return { line, hold };
}

// The pause sheet's radio reader: each line with its speaker tag. Relay's keyed lines show while
// they hold, as before (their text already names Relay); speaker lines are all kept.
export function readerLines(notes, valid) {
  return notes.filter((n) => n.speaker || valid(n)).map((n) => ({ speaker: n.speaker || null, tag: n.speaker ? speakerTag(n.speaker) : '', text: n.text }));
}
export function readerRow(doc, line, text) {
  const row = doc.createElement('p');
  row.className = 'radioLine';
  if (line.speaker) row.dataset.speaker = line.speaker;
  if (line.tag) {
    const tag = doc.createElement('b');
    tag.className = 'speakerTag';
    tag.textContent = line.tag;
    row.append(tag, ' ');
  }
  row.append(text);
  return row;
}

// Dress the Relay box for the line now up. els: { box, avatar, glyph, tag, noise }. A Relay line
// keeps today's look exactly: the Relay portrait, and the LESSON tag only when it teaches.
export function paintRelayBox(els, line, hold, lessonTag) {
  const style = line.speaker ? SPEAKER_STYLE[line.speaker] : null;
  const layout = style?.layout || null;
  if (line.speaker) els.box.dataset.speaker = line.speaker; else delete els.box.dataset.speaker;
  els.box.classList.toggle('lesson', !style && hold.teach);
  for (const name of ['self', 'caption', 'effect']) els.box.classList.toggle(name, layout === name);
  els.avatar.hidden = !!style && style.portrait !== 'relay';
  els.glyph.hidden = style?.portrait !== 'operator';
  els.noise.hidden = layout !== 'effect';
  els.tag.textContent = style ? speakerTag(line.speaker) : hold.teach ? lessonTag : '';
}

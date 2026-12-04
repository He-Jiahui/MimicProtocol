import { emissionLimit, setBirths, inspectorFields, makeConstant, setField, setKey, setKeyEasing } from '../vfx/score-edit.js';
import { startOf } from '../vfx/score.js';
import { t } from '../i18n/index.js';
import { K } from './pending-keys.js';

const labels = {peak:K.shakePeak, life:K.particleLife, moveRate:K.trailSpeed, axis:K.trailAxis,
  'noise.amp':K.wobbleAmp, 'noise.hz':K.wobbleHz, drift:K.dustDrift, shape:K.bodyShape};

// Track array order is for capture/export. Find the last onset in score time,
// even when an author has appended a packet earlier than the selected one.
export function dissipationCutoffs(score) {
  const last = new Map();
  for (const clip of score.tracks) {
    if (clip.phase !== 'Dissipation') continue;
    const at = startOf(score, clip), previous = last.get(clip.channel);
    if (!previous || at > previous.at) last.set(clip.channel, {at, clip});
  }
  return [...last.values()].filter(({clip}) => clip.keys.at(-1)[1] > .05)
    .map(({at,clip}) => ({channel:clip.channel, frame:at + clip.length, gain:clip.keys.at(-1)[1]}));
}

export function createTimelineInspector(el, commit) {
  const fields = el('typed-fields'), span = el('emission-span'), constant = el('make-constant');
  const advice = el('cutoffs'), list = advice.querySelector('ul');
  let score, index, keyIndex;
  const easeLabel = document.createElement('label'), ease = document.createElement('select');
  easeLabel.append(t(K.outgoingEase), ease);
  el('key-tools').append(easeLabel);
  ease.add(new Option(t(K.clipEase), ''));
  for (const name of ['easeIn','easeOut','step']) ease.add(new Option(t(name), name));
  ease.onchange = () => commit(setKeyEasing(score, index, keyIndex, ease.value || undefined), index, keyIndex);
  const birthLabel = document.createElement('label'), births = document.createElement('input');
  const birthControl = document.createElement('div'), hint = document.createElement('small');
  hint.id = 'tl-birth-hint'; births.setAttribute('aria-describedby', hint.id);
  births.dataset.field = 'births';
  birthLabel.append(t(K.birthFrames), births);
  birthControl.append(birthLabel, hint); span.after(birthControl);
  births.onchange = () => {
    const text = births.value.trim();
    const frames = text ? text.split(',').map(part => /^\d+$/.test(part.trim()) ? Number(part) : NaN) : undefined;
    commit(setBirths(score, index, frames));
  };
  constant.textContent = t(K.makeConstant);
  constant.onclick = () => commit(makeConstant(score, index));
  fields.onchange = ({target}) => {
    const name = target.dataset.field;
    const value = target.type === 'number' ? target.valueAsNumber : target.value || undefined;
    const result = name === 'peak' ? setKey(score, index, 0, 0, value) : setField(score, index, name, value);
    // The validator's sentence takes precedence. The offered authoring range
    // can be narrower than the format (e.g. an imported second shake).
    if (!result.error && !target.validity.valid) commit({error:target.validationMessage});
    else commit(result);
  };
  function control(field) {
    const label = document.createElement('label'), input = document.createElement(field.options ? 'select' : 'input');
    label.append(t(labels[field.name]), input);
    if (field.options) {
      input.add(new Option(t(K.scoreDefault), ''));
      for (const option of field.options) input.add(new Option(t(option), option));
    } else input.type = 'number';
    input.dataset.field = field.name;
    if (field.lockedReason) label.append(t(K[field.lockedReason]));
    return label;
  }
  function inspect(next, i, timingLocked, blocked, key) {
    const clip = next.tracks[i], table = inspectorFields(next, i);
    // Keep focus on the control while refreshing its value and bounds from
    // the accepted draft. A different clip gets its own controls and locks.
    if (score?.id !== next.id || index !== i || score.tracks[index]?.channel !== clip.channel ||
      fields.children.length !== table.length) {
      fields.replaceChildren(...table.map(control));
    }
    score = next; index = i; keyIndex = key;
    easeLabel.hidden = timingLocked;
    ease.disabled = blocked || timingLocked || key == null || key === clip.keys.length - 1;
    ease.options[1].disabled = clip.channel === 'dust';
    ease.options[3].disabled = !['movement','decal','rumble','tailTone'].includes(clip.channel);
    ease.value = clip.keys[key]?.[2] ?? '';
    table.forEach((field, n) => {
      const input = fields.children[n].querySelector('[data-field]');
      if (!field.options) Object.assign(input, {min:field.min, max:field.max, step:field.step});
      input.value = field.value ?? ''; input.disabled = blocked || !!field.lockedReason;
    });
    constant.hidden = timingLocked; constant.disabled = blocked;
    const count = emissionLimit(next, clip);
    birthControl.hidden = span.hidden = !count;
    births.disabled = blocked;
    births.value = clip.births?.join(', ') ?? '';
    hint.textContent = count ? t(K.birthHint, {count, last:clip.length - clip.life}) : '';
    const last = clip.births?.at(-1);
    span.textContent = !count ? '' : last === undefined ? t(K.emissionSpan, {birth:clip.length - clip.life, fade:clip.life})
      : t(K.birthEnd, {last, end:last + clip.life});
  }
  function showCutoffs(next) {
    const items = dissipationCutoffs(next).map(row => {
      const li = document.createElement('li'); li.textContent = t(K.cutoffGain, {...row, channel:t(row.channel)}); return li;
    });
    list.replaceChildren(...items); advice.hidden = !items.length;
  }
  return {inspect, showCutoffs};
}

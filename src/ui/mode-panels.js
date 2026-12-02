// The widgets that hold each mode's objective zone (t377u; ui/hud-modes.js picks one per mode):
// the mainline lesson card, the Annex step card, the practice range's setup card and target
// panel, the hub's deployment strip, and the brief each mode's pause sheet opens with. Pure HTML
// from simulation and profile state, so tests can read them without a page.
import { CLASSES, ENEMIES, tierNumeral } from '../sim/data.js';
import { MAINLINE_TOTAL, deployMode, currentBeat } from '../sim/mainline-track.js';
import { BEATS, chapterMode, chapterStep } from '../sim/chapter-track.js';
import { bossTactic } from './boss-readout.js';
import { chapterCard, chapterField } from './chapter-card.js';
import { mainlineObjective } from '../sim/mainline.js';
import { EVENT } from '../sim/events.js';
import { liftOpen } from '../sim/profile.js';
import { rangeBonuses, rangeSummary, hasDrills, targetNames } from './practice.js';
import { inputHint } from './map-quests.js';
import { K } from './pending-keys.js';
import { t, upper } from '../i18n/index.js';

// A segmented track: filled plates are done, the outlined plate with ▶ is now, hollow plates are
// still to come. Shape tells them apart as well as tint (hud-layout: never colour alone).
export function trackHTML(done, total, label) {
  const plates = Array.from({ length: total }, (_, i) => i < done ? '<i class="done"></i>' : i === done ? '<i class="now">▶</i>' : '<i></i>').join('');
  return `<span class="track" role="img" aria-label="${label}">${plates}</span>`;
}
// The steps of one beat, the current one marked ▶ and done ones ✓.
export function stepsHTML(labels, at) {
  return `<ol class="beatSteps">${labels.map((l, i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}"><b aria-hidden="true">${i < at ? '✓' : i === at ? '▶' : '·'}</b>${t(l)}</li>`).join('')}</ol>`;
}

// Experience gets a single cue from the live step. A smaller viewport must not change
// lesson disclosure (in particular, the full teaching stage never advertises the second device).
const canSuggestSecond = m => m.S.mention && !!m.rec;
export function fieldLessonHTML(raid) {
  if (raid.chapter) return chapterField(raid.chapter);
  const m = raid.mainline;
  let cue;
  if (raid.approach) cue = t(raid.approach.step === 'contact' ? K.stepScan : K.stepHack);
  else if (!m?.gating) return '';
  else {
    const name = t(m.beat.name);
    if (m.step === 'recognize') {
      if (m.recognized) cue = `✓ ${name}`;
      else if (m.secondUse || !canSuggestSecond(m)) cue = t(K.stepTraffic);
      else cue = `${t(K.stepSpot)}? · ${name}`;
    } else if (!m.lesson) cue = raid.zone > 0 ? `${t('Wait')} · ${name}` : `${t('LEAVE')} · ${t('Shelter')}`;
    else if (m.lesson.state === 'falling') cue = `${t('Landing')} · ${name}`;
    else if (m.lesson.state === 'landed') cue = `${t('Hold')} · ${name}`;
    else if (m.beat.kind === 'siren' && m.lesson.state === 'active') cue = `${t('Hold')} · ${EVENT.SIREN_LEASH} m`;
    else cue = `${t('Use')} · ${name}`;
  }
  return `<b class="beat" data-field-task><span aria-hidden="true">▶</span> ${cue}</b>`;
}

// Pause owns the complete lesson, its known steps and its payoff.
export function lessonCardHTML(raid, touch = false) {
  if (raid.chapter) return chapterField(raid.chapter);
  const held = `<div class="held">${t('Other events, field jobs and burst calls wait until this lesson is done.')}</div>`;
  if (raid.approach) {
    const title = t('MAINLINE {n}/{total}', { n: 1, total: MAINLINE_TOTAL });
    const at = raid.approach.step === 'contact' ? 0 : 1;
    const line = at === 0 ? 'Scan the street contact outside Shelter.' : 'Hack the marked terminal to clear an exit.';
    return `<div class="frameTitle">${title}</div>${trackHTML(0, MAINLINE_TOTAL, title)}<b class="beat">${t('First deployment')}</b>${stepsHTML([K.stepScan, K.stepHack], at)}<div class="prog">${t(line)}</div>${held}`;
  }
  const m = raid.mainline, o = mainlineObjective(raid);
  if (!m?.gating || !o) return '';
  const n = m.index + 2, title = t('MAINLINE {n}/{total}', { n, total: MAINLINE_TOTAL });
  const steps = canSuggestSecond(m) ? [K.stepTry, K.stepSpot, K.stepTraffic] : [K.stepTry, K.stepTraffic];
  const at = m.step === 'lesson' ? 0 : (m.secondUse || m.recognized) ? steps.length - 1 : 1;
  return `<div class="frameTitle">${title}</div>${trackHTML(n - 1, MAINLINE_TOTAL, title)}<b class="beat">${t(o.name)}</b>${stepsHTML(steps, at)}<div class="prog">${t(o.line)}</div>${held}`;
}

// The prologue (DESIGN 2.7): "PROLOGUE n/8 · title" and the progress line, from the script's
// objective (the makeTutorial interface). The stub script before PR-O4 has none, so no card.
export function prologueCardHTML(raid, touch = false) {
  const o = raid.script?.objective?.();
  if (!o) return '';
  const title = t('PROLOGUE {step}/{total}', { step: o.index + 1, total: o.total });
  // PR-O4: the step's prompt (2.5) under the progress line; lit while idle help highlights the target.
  const hint = o.hint ? `<div class="prog hint${o.highlight ? ' hi' : ''}">${inputHint(o.hint, touch)}</div>` : '';
  return `<div class="frameTitle">${title}</div>${trackHTML(o.index, o.total, title)}<b class="beat">${t(o.title)}</b><div class="prog">${inputHint(o.progress, touch)}</div>${hint}`;
}

// Annex training: the step, its progress, and how far through the course it sits.
export function trainingCardHTML(raid, touch = false) {
  const o = raid.script?.objective?.();
  if (!o) return '';
  const title = t('TRAINING {step}/{total}', { step: o.index + 1, total: o.total });
  return `<div class="frameTitle">${title}</div>${trackHTML(o.index, o.total, title)}<b class="beat">${t(o.title)}</b><div class="prog">${inputHint(o.progress, touch)}</div>`;
}

// The practice range's own card (practice-range): the selected class, the three independent
// switches each as a word and a glyph, the group, the refresh mode, and the temporary bonuses.
const SWITCHES = [
  ['Movement', 'moving', ['↔', 'Moving'], ['■', 'Stationary']],
  ['Response', 'counter', ['!', 'Counterattacking'], ['○', 'Passive']],
  ['Health', 'mortal', ['✕', 'Mortal'], ['∞', 'Unkillable']],
];
export function rangeCardHTML(session) {
  if (!session) return '';
  const s = session.setup;
  const rows = SWITCHES.filter(([, key]) => key === 'mortal' || hasDrills(s)).map(([label, key, on, off]) => {
    const [glyph, word] = s[key] ? on : off;
    return `<div class="sw" data-on="${!!s[key]}"><span>${t(label)}</span><b><i aria-hidden="true">${glyph}</i>${t(word)}</b></div>`;
  }).join('');
  return `<div class="frameTitle">${upper('Practice range')} · ${upper(CLASSES[s.classId].name)}</div><div class="switches">${rows}</div>
    <div class="sw"><span>${t('Targets')}</span><b>${hasDrills(s) ? `${s.count} × ${t('Lv {level}', { level: s.level })} · ${t('Strength')} ${s.strength}` : s.count}</b></div>
    <div class="sw"><span>${t('Spawn targets')}</span><b>${targetNames(s)}</b></div>
    <div class="sw"><span>${t('Refresh')}</span><b>${t(s.refresh === 'auto' ? 'Refresh on clear' : 'Manual refresh')}</b></div>
    <div class="held">${t(K.rangeNext)}</div>
    <div class="temp"><b>${t(K.rangeTemp)}</b><div>${rangeBonuses(session)}</div><small>${t(K.rangeTempNote)}</small></div>`;
}

// Where the minimap would be: the target group, one plate per target (fill = health, ✕ = down),
// independent of the optional operator meter.
export function rangeTargetsHTML(session) {
  const list = session?.targets || [];
  const alive = list.filter((e) => !e.dead).length;
  const plates = list.map((e) => e.dead ? '<i class="down" aria-hidden="true">✕</i>'
    : `<i style="--hp:${Math.round(100 * Math.max(0, e.hp) / Math.max(1, e.maxHp))}%" aria-hidden="true"></i>`).join('');
  return `<div class="frameTitle"><span class="rosterTitle">${upper('Targets')}</span><span class="rosterLabel">${t(K.rangeStanding, { alive, total: list.length })}</span><span class="rosterCount" role="img" aria-label="${t('Targets')}: ${t(K.rangeStanding, {alive,total:list.length})}">${alive}/${list.length}</span></div><div class="plates">${plates}</div>
    <div class="rt">${t(session?.setup.refresh === 'auto' ? 'Refresh on clear' : 'Manual refresh')}</div>`;
}
// The bar of range controls: retry the same setup, or change it. Leaving lives on the pause sheet.
export function rangeBarHTML(touch = false) {
  return `<button type="button" data-range="again">↻ ${t(K.rangeAgain)}${touch ? '' : '<span class="keyDesktop"> · F</span>'}</button><button type="button" data-range="setup">${t(K.rangeSetup)}</button>`;
}

// The hall's deployment strip: what the lift sends next, at which tier, and whether it is open.
export function deployStripHTML(p) {
  const mode = chapterMode(p), n = chapterStep(p);
  const what = mode === 'explore' ? t('FREE EXPLORATION')
    : `${t('MAINLINE {n}/{total}', { n, total: BEATS.length })} · ${t(BEATS[n - 1].title)}`;
  const open = liftOpen(p);
  // The plate beside it says where to go next; the strip only states the lift, with a glyph.
  const lift = `<span class="lift" data-open="${open}"><b aria-hidden="true">${open ? '▲' : '✕'}</b>${t(open ? K.liftOpen : K.liftShut)}</span>`;
  return `<span class="dsLabel">${t(K.nextDeployment)}</span><b class="dsWhat">${what}</b><span class="dsTier">${t('TIER {tier}', { tier: tierNumeral(mode === 'explore' ? p.tier : 1) })}</span>${lift}`;
}

// Keep the live phase/counterplay cue compact. Pause owns the complete instruction.
export function bossCue(boss) {
  if (!boss?.active || boss.e.dead) return null;
  const name = t(ENEMIES[boss.e.kind].name), phase = t('PHASE {phase}', { phase: boss.phase });
  const [short, detail] = boss.e.staggerT > 0 ? ['STAGGERED', 'STAGGERED']
    : boss.swing ? ['Yoke Sac', 'Cut the Yoke Sac to drop her.']
    : boss.rush ? ['Dodge', 'Reel Run: step out of the amber lane.'] : ['', boss.hint];
  return { name, phase, short: t(short), detail: t(detail) };
}

// What each mode's pause sheet says first, under Resume: the lesson, the run, the range setup or
// the training step or the prologue's task, so the choice to stay or leave is made with the stakes in view.
export function pauseBriefHTML(layout, raid, touch = false) {
  let brief = modeBrief(layout, raid, touch);
  const boss = raid?.boss;
  if (boss?.active && !boss.e.dead) brief += `<p><b>${t(ENEMIES[boss.e.kind].name)} · ${t('PHASE {phase}', {phase: boss.phase})}</b><br>${bossTactic(boss).full}</p>`;
  if (!brief || raid.chapter || layout.id === 'prologue') return brief;
  const p = raid.player;
  const ledger = layout.show.includes('xpRow')
    ? `<p>${t('Level {level} · {xp}/{need} XP', { level: p.level, xp: p.xp, need: raid.xpNeed(p.level) })}${layout.show.includes('credits') ? ` · ${t('{credits} Credits', { credits: p.credits })}` : ''}</p>` : '';
  const links = layout.show.includes('links') && raid.links > 0
    ? `<p>${t('{count} RESONANCE LINK{plural} OPEN', { count: raid.links, plural: raid.links > 1 ? 'S' : '' })}</p>` : '';
  return `${brief}${ledger}${links}${touch ? '' : `<small>${t(layout.hint)}</small>`}`;
}
function modeBrief(layout, raid, touch) {
  if (!layout || !raid) return '';
  if (raid.chapter) return chapterCard(raid.chapter).html;
  switch (layout.pause.brief) {
    case 'lesson': return lessonCardHTML(raid);
    case 'run': return `<b>${t('FREE EXPLORATION')}</b><p>${t(K.exploreBrief, { value: raid.carryValue() })}</p>`;
    case 'range': return raid.practice ? `<b>${t('Practice range')}</b><p>${raid.practice.setup ? rangeSummary(raid.practice) : ''}</p><details><summary>${t('Range settings')}</summary>${rangeCardHTML(raid.practice)}</details>` : '';
    case 'steps': {
      const o = raid.script?.objective?.();
      return o ? `<b>${t('TRAINING {step}/{total}', { step: o.index + 1, total: o.total })} · ${t(o.title)}</b><p>${inputHint(o.progress, touch)}</p>` : '';
    }
    // The prologue's current task (DESIGN 2.7); the radio log and the way out follow on the sheet.
    case 'prologue': {
      const o = raid.script?.objective?.();
      return o ? `<b>${t('PROLOGUE {step}/{total}', { step: o.index + 1, total: o.total })} · ${t(o.title)}</b><p>${inputHint(o.progress, touch)}</p>${o.hint ? `<p>${inputHint(o.hint, touch)}</p>` : ''}` : '';
    }
    default: return '';
  }
}

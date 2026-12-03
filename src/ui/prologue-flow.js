// The prologue around its raid (t390u PR-O5; contract H8; DESIGN 2.2 Skipping, 2.6, 2.8 "Where it
// sits", 2.10 decisions 4, 9, 11 and 12, 7.9). main.js keeps thin hooks; the rules are here:
// - the run: a replay (asked for, or any run on a finished profile) writes nothing, not even a
//   checkpoint; otherwise the script's checkpoint callback saves p.tutorial.prologue (2.6);
// - the skip and the completion write one end state (finishPrologue in sim/profile.js), never
//   p.tutorial.done; prologue completion and opting in to the hub checklist are separate choices;
// - the completion: after the ending shot and its fade (PR-F5), the end card (ui/end-card.js), then
//   the Command Hub. Neither the skip nor the ending enrolls the player in hub training.
//   A replay's card goes back to the title, as an Annex replay does, and writes nothing.
import { finishPrologue, prologueFinished } from '../sim/profile.js';
import { prologueStage, TASKS } from '../sim/prologue.js';
import { t } from '../i18n/index.js';
import { EndCard } from './end-card.js';

// A run that writes nothing: asked for, or a profile that has finished the prologue (or the Annex).
export const prologueReplay = (p, replay = false) => !!replay || prologueFinished(p);

// The run's checkpoint callback (2.6): saves each task start, never on a replay.
export function prologueCheckpoint(game) {
  return (at) => {
    const t = game.profile.tutorial;
    if (!game.replaying && t.prologue !== at) { t.prologue = at; game.save(); }
  };
}

// The saved task as the title names it ("PROLOGUE 4/8 · Open fire"), or '' with no checkpoint.
export function prologueResumeLabel(p) {
  const at = p.tutorial.prologue;
  if (at == null || prologueFinished(p)) return '';
  const task = TASKS[prologueStage(at)];
  return task ? `${t('PROLOGUE {step}/{total}', { step: task.n, total: 8 })} · ${t(task.title)}` : '';
}

// SKIP PROLOGUE, once confirmed: the completion's end state, then the stronghold (decision 4).
export function skipPrologue(game) {
  finishPrologue(game.profile);
  game.save();
  game.openHub();
}

// RESTART PROLOGUE: the checkpoint goes, and the prologue starts from its first camera.
export function restartPrologue(game) {
  delete game.profile.tutorial.prologue;
  game.save();
  game.startPrologue();
}

// The script's onComplete (PR-O4), run after the frame on which the ending shot ended. The record is
// written at once, so a tab closed on the card still counts as finished. Then the card over black;
// the first fresh press opens the hub (or, on a replay, the title).
export function completePrologue(game, { doc = globalThis.document } = {}) {
  if (game.state !== 'prologue') return false;
  const replay = !!game.replaying;
  if (!replay) { finishPrologue(game.profile); game.save(); }
  const held = [...(game.input?.keys || [])];
  game.state = 'endCard';
  game.backdrop();
  game.endCard = new EndCard({
    doc, root: doc.getElementById('screen'), held,
    done: () => {
      game.endCard = null;
      if (replay) game.toTitle(); else game.openHub();
    },
  });
  return true;
}

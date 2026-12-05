// Runs in the disposable game document. Send frames through the same menu controller
// as the standard pad, including native dialog close and focus after a rerender.
import { PAD } from '../src/ui/pad.js';

const active = () => document.activeElement;
const press = (g, key) => g.padInput({ edges: new Set(typeof key === 'number' ? [key] : []), held: new Set(), nav: typeof key === 'string' && key });
const requireState = (ok, message) => { if (!ok) throw Error(message); };
export async function learnAndReturn(g) {
  const tab = active();
  requireState(tab.matches('[role=tab][aria-selected=true]'), 'Opening tab lacks focus');
  press(g, 'down'); const id = active().dataset.node;
  requireState(id === 'lingeringFire', 'Down missed the first upgrade');
  press(g, PAD.A); requireState(active().dataset.act === 'take', 'A missed LEARN');
  press(g, PAD.A);
  requireState(g.treeDrafts.rifleman[id] === 1 && !g.profile.classes.rifleman.tree[id] && g.barracksCard === id &&
    active().matches('dialog[open] [data-card-close]'), 'Learn failed to reopen the same node on Close');
  const closed = new Promise(resolve => active().closest('dialog').addEventListener('close', resolve, { once: true }));
  press(g, PAD.B); await closed;
  requireState(active().dataset.node === id && !g.barracksCard, 'B failed to restore the new tile');
  // Right from a tile visits its neighbor. Return to the tab row to choose the next page.
  press(g, 'up'); requireState(active().matches('[role=tab]'), 'Up missed tabs');
  const from = active().dataset.id; press(g, 'right'); const to = active().dataset.id;
  requireState(active().matches('[role=tab][aria-selected=false]') && Number(to) === Number(from) + 1, 'Tabs activate before A or Right missed');
  press(g, PAD.A); requireState(active().matches('[role=tab][aria-selected=true]') && active().dataset.id === to, 'A did not switch page');
  return { learned: id, returnedToTile: true, switchedTab: to };
}

export function walkPage(g) {
  const start = active(), tiles = [...document.querySelectorAll('#btPage button:enabled')];
  requireState(start.matches('[role=tab][aria-selected=true]') && tiles.length, 'Missing selected tab or tiles');
  // Traverse the graph of actual directional moves from the selected tab. Restore
  // only positions already reached, so disconnected controls cannot pass the walk.
  const seen = new Set([start]);
  for (const el of seen) for (const dir of ['left','right','up','down']) {
    el.focus(); press(g, dir); seen.add(active());
  }
  const stepped = new Set(); start.focus();
  while (!stepped.has(active())) { stepped.add(active()); press(g, PAD.RB); }
  requireState(tiles.every(el => seen.has(el) && stepped.has(el)), 'Page contains an unreachable control');
  start.focus(); return { tiles: tiles.length, directional: seen.size, shoulder: stepped.size };
}

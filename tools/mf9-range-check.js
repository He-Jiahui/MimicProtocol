// Exercise the range draft through its short-touch controls without committing a raid.
export async function checkRangeDraft() {
  const { showPracticeSetup, showBestiary } = await import('../src/ui/practice.js');
  const { PracticeSession } = await import('../src/sim/practice.js');
  const { monsterKinds } = await import('../src/sim/bestiary.js');
  const dialog = document.querySelector('#rangeSetup');
  let applied;
  const session = new PracticeSession(['walker']);
  showPracticeSetup(session, draft => { applied = draft; });
  const tap = sel => {
    const el = dialog.querySelector(sel);
    if (!el?.checkVisibility() || el.disabled) throw Error(`Missing range action ${sel}`);
    // Match a swipe in a real scroll owner; scrollIntoView could also move a clipped ancestor.
    for (let pane = el.parentElement; pane && pane !== dialog; pane = pane.parentElement) {
      if (!/^(auto|scroll)$/.test(getComputedStyle(pane).overflowY)) continue;
      const a = el.getBoundingClientRect(), b = pane.getBoundingClientRect();
      if (a.y < b.y || a.bottom > b.bottom) pane.scrollTop += a.y - b.y;
    }
    const b = el.getBoundingClientRect();
    if (!el.contains(document.elementFromPoint(b.x+b.width/2, b.y+b.height/2))) throw Error(`Covered range action ${sel}`);
    el.click();
  };
  tap('[data-topic="level"]'); tap('[data-field="level"][value="9"]');
  tap('[data-field="page"][value="journal"]'); tap('[data-field="kinds"][value="walker"]');
  const count = dialog.querySelector('[name="count"]'); count.value = '1'; count.dispatchEvent(new Event('input'));
  if (!dialog.querySelector('[type=submit]').disabled || !dialog.querySelector('[data-note][data-invalid]')?.checkVisibility()) throw Error('Undersized mixed group can start');
  count.value = '4'; count.dispatchEvent(new Event('input'));
  tap('[data-range-info]');
  const manifest = dialog.querySelector('.sheetCard[open] .sheetCardBody')?.textContent;
  if (!manifest?.includes(dialog.querySelector('[data-roster]').textContent)) throw Error('Mixed roster missing from inspect card');
  tap('[data-card-close]');
  tap('[data-guide="walker"]'); tap('.sheetCard[open] [data-card-close]');
  tap('[data-field="page"][value="settings"]');
  if (dialog.querySelector('.rangeTopics').scrollTop !== 0) throw Error('Range tab retained scroll');
  tap('[type="submit"]');
  if (applied?.count !== 4 || applied?.level !== 9 || applied?.kinds.join(',') !== 'dummy,walker') throw Error('Range draft lost across tabs');
  showBestiary(monsterKinds);
  tap(`[data-guide="${monsterKinds.at(-1)}"]`);
  const text = dialog.querySelector('.sheetCardBody')?.textContent;
  if (!text) throw Error('Encountered guide lost');
  tap('[data-card-close]'); tap('[data-back]');
  return { count: applied.count, level: applied.level, kinds: applied.kinds, guideLength: text.length, closed: !dialog.open };
}

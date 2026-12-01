// Input locks (t390u PR-O3, contract H4; DESIGN 2.2 "Verbs unlocked as taught" and the input
// lock summary). raid.locks names the verbs a script holds back; while a cutscene holds the
// camera (raid.cutscene, set by render/cutscene.js) every verb is locked and the operator keeps
// the facing they had. stepRaid (sim/raid.js) passes its input through lockInput, so this is the
// one place a lock is honoured: the keyboard, the mouse, a pad, touch and a held Shift press all
// reach the raid through it.
export const LOCK_KEYS = ['move', 'fire', 'm2', 'dodge', 'ult', 'scan', 'use', 'med'];
// The simulation input fields each lock clears.
export const LOCK_FIELDS = {
  move: ['mx', 'mz', 'throttle', 'steer'], fire: ['m1'], m2: ['m2'], dodge: ['dodge'],
  ult: ['ult'], scan: ['scan'], use: ['interact', 'interactPressed'], med: ['quick1'],
};
// The action-bar slot each lock dims (ui/hud.js names the slots; the medkit slot is 'med').
export const LOCK_SLOTS = { fire: 'm1', m2: 'm2', dodge: 's', ult: 'r', scan: 'scan', med: 'med' };

export const openLocks = () => Object.fromEntries(LOCK_KEYS.map((k) => [k, false]));
export const isLocked = (raid, key) => !!(raid && (raid.cutscene || raid.locks?.[key]));

// The input the raid steps on: a copy with every locked verb cleared, or the input itself when
// nothing is locked. The caller's object is never changed.
export function lockInput(raid, input) {
  if (!input || !raid || (!raid.cutscene && !raid.locks)) return input;
  let out = input;
  const own = () => (out === input ? (out = { ...input }) : out);
  for (const key of LOCK_KEYS) {
    if (!isLocked(raid, key)) continue;
    for (const f of LOCK_FIELDS[key]) if (out[f]) own()[f] = typeof out[f] === 'number' ? 0 : false;
  }
  // A camera holds the operator still: the aim stays on their facing, so they do not turn after
  // a cursor that is pointing into the cutscene's picture.
  const p = raid.player;
  if (raid.cutscene && p) {
    const o = own();
    o.aimX = p.x + Math.cos(p.face) * 10; o.aimZ = p.z + Math.sin(p.face) * 10; o.aimPick = 0;
  }
  return out;
}

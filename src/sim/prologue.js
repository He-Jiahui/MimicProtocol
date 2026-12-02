// The prologue script (t390u PR-O4; DESIGN 2.1, 2.2, 2.4, 2.5, 2.6, 7.8, 7.10; ALLOC "PR-O4" and
// contract H5). makePrologue has the makeTutorial interface (start, update, objective, note,
// onContainer, blockExtract) plus interactables and onScan (H7), and runs John's prologue as one
// state per beat:
//
//   P-C1 → P-C2 → P-T1 (a path, b tree, c case, d first contact) → P-T2 → P-T3 → P-S1 → P-T4 → P-T5
//   → P-C3 → P-T6 (third rescue) → P-T7 → P-T8 → P-END
//
// Each state starts on its Trigger, performs its Actions, shows its Prompt, waits for its Done when
// and sets its fact, exactly as 2.4 and 2.5 give them. Lines fire on world facts, never on a
// clock; an idle operator hears the step's line again after 20 s and sees the target highlighted
// after 45 s (2.2 Idle help). Set pieces go through the landed helpers (openMistGate and
// breakBoulder in prologue-world.js, blowWreck in prologue-props.js) and the H5 events; cameras go
// through the PR-O3 runner (a play callback) with placeholder two-key shots until PR-F5 lands its
// shot data. A checkpoint is saved at each task start; a resume rebuilds the world facts of the 2.6
// row without replaying an event, a line or a toast.
//
// What other packages build is reached through sim/prologue-systems.js (PR-A1, PR-A2, PR-O2).
// Teammates, the roll-through tree, the revive wait and the landing-zone wait are PR-A3's: the script
// only offers the revive and the landing zone (H7) and acts on their completion.
import { dist } from '../core/math.js';
import { controlHint, message } from '../i18n/index.js';
import { LOCK_KEYS, openLocks } from './locks.js';
import { openMistGate, breakBoulder } from './prologue-world.js';
import { blowWreck } from './prologue-props.js';
import { initSquad, followSquad, reviveOffers, landingOffer } from './prologue-squad.js';
import {
  sayLine, spawnProloguePack, unlockPrologueLine, startPrologueHorde, pollPrologueHorde,
  prologueCaseMedkit, prologueCaseInteractables, grantPrologueCase, placePrologueSignal, scanPrologueSignal, prologueHordeDrop, CASE_UIDS,
} from './prologue-systems.js';

export const PROLOGUE_BEATS = ['P-C1', 'P-C2', 'P-T1', 'P-T2', 'P-T3', 'P-S1', 'P-T4', 'P-T5', 'P-C3', 'P-T6', 'P-T7', 'P-T8', 'P-END'];
// The rows of the 2.6 resume table (P-C1 stands for both cameras; P-T5 resumes as P-T4).
export const RESUME_ROWS = ['P-C1', 'P-T1', 'P-T2', 'P-T3', 'P-T4', 'P-T6', 'P-T7', 'P-T8'];
const order = (beat) => PROLOGUE_BEATS.indexOf(beat);

// Numbers from DESIGN 2.5 and 7.8 (tuning guesses carried unchanged).
export const WAYPOINT_REACH = 2.2;        // P-T1 a: the Annex radius
export const BOULDER_DELAY = 1.5;         // P-S1: healed, plus 1.5 s
export const PACK_WAIT = 8;               // P-S1: the charge is 4-6 s (2.1); after this the task starts anyway
export { REVIVE_TIME, REVIVE_REACH, LZ_WAIT } from './prologue-squad.js';
export const IDLE_REPEAT = 20, IDLE_HIGHLIGHT = 45;
export const G2_AT = 1.5;                 // P-C3: the clearing thins while the camera pans over it (2.5, 7.10)
export const BANNER_AT = 3;               // the ending: "PROLOGUE COMPLETE" over the skyline frame (7.9)

// ---- Lines (2.5 dialogue tables). The English is the i18n key; the id is for the script and tests. ----
export const LINES = {
  'prologue.t1.static': { speaker: 'effect', kind: 'moment', text: '' },
  'prologue.t1.mayday': { speaker: 'operator', kind: 'lesson', text: message('Mayday Mayday, this is Dawn Squad. We urgently need rescue.') },
  'prologue.t1.hq_reply': { speaker: 'relay', kind: 'lesson', text: message('Copy. We can\'t fix your exact position yet. We\'re trying to lock on through your comms signal. Deploy a signal point first, then power it from your communicator to boost the signal.') },
  'prologue.t2.hq_located': { speaker: 'relay', kind: 'lesson', text: message('Collecting data on your surroundings. Position fixed; rescue is on the way. Hold out while you wait, and find any survivors you can.') },
  'prologue.t2.copy': { speaker: 'operator', kind: 'moment', text: message('Copy.') },
  'prologue.t2.self_aid': { speaker: 'self', kind: 'moment', text: message('I need to treat myself first. Medkit, bandage the wounds.') },
  'prologue.t4.marksman': { speaker: 'narration', kind: 'lesson', text: message('As Dawn Squad\'s marksman, the Rifleman excels at suppressing enemies with precise fire. When an enemy carries 3 stacks of Suppression, your laser chains to the enemies around it.') },
  'prologue.t5.find_team': { speaker: 'operator', kind: 'moment', text: message('I have to find my teammates and get them out.') },
  'prologue.t6.horde': { speaker: 'narration', kind: 'lesson', text: controlHint('The noise has drawn the horde. Fight with everything you have to survive. Press R: your ultimate clears the monsters nearby.', 'The noise has drawn the horde. Fight with everything you have to survive. Tap Ultimate to clear the monsters nearby.') },
  'prologue.t7.helo': { speaker: 'relay', kind: 'lesson', text: message('The rescue team\'s helicopter has arrived. Get to open ground and wait there.') },
  'prologue.t7.copy': { speaker: 'operator', kind: 'moment', text: message('Copy.') },
};
// How long a line holds in the dialogue box (PR-O2's delivery, the current relayHold numbers): the
// static 2.0 s; a lesson the teaching hold; anything else the ordinary hold. The longer of the two
// control schemes' English counts, so the script never moves on before the box has.
const textLength = (text) => Math.max(text?.source?.length ?? String(text || '').length, text?.touch?.length ?? 0);
export function lineHold(line) {
  if (line.speaker === 'effect') return 2;
  const n = textLength(line.text);
  return line.kind === 'lesson' ? Math.max(6, n * 0.075) : Math.max(4, n * 0.055);
}

// ---- The lesson card (2.5 Prompt; 2.7). Titles of 2/8, 3/8 and 5/8 are the task names of 2.1. ----
export const TASKS = {
  'P-T1': { n: 1, title: message('Follow the path') },
  'P-T2': { n: 2, title: message('The temporary signal point') },
  'P-T3': { n: 3, title: message('First aid') },
  'P-T4': { n: 4, title: message('Open fire') },
  'P-T5': { n: 5, title: message('The laser through a marked monster') },
  'P-T6': { n: 6, title: message('Rescue your squad') },
  'P-T7': { n: 7, title: message('Hold them off') },
  'P-T8': { n: 8, title: message('Extraction') },
};
const CARD_OF = { 'P-S1': 'P-T3', 'P-C3': 'P-T5', 'P-END': 'P-T8' };
export const HINTS = {
  move: controlHint('WASD to move, mouse to look', 'Left stick to move, right stick to look'),
  roll: controlHint('Shift: roll through the gap under the tree', 'Tap Dodge: roll through the gap under the tree'),
  take: controlHint('Press E to take the case', 'Tap Use to take the case'),
  signal: controlHint('Press C to activate the signal point', 'Tap Scan to activate the signal point'),
  med: controlHint('Press 1 to use the medkit', 'Tap Medkit'),
  fire: controlHint('Left mouse: fire at the monsters', 'Aim and fire at the monsters'),
  line: controlHint('Paint 3 Suppression on one monster, then right mouse through it', 'Paint 3 Suppression on one monster, then tap Skill'),
  finish: message('Finish them: right mouse through a Suppressed monster'),
  revive: controlHint('Press E beside a downed teammate', 'Tap Use beside a downed teammate'),
  ult: controlHint('Press R', 'Tap Ultimate'),
  loot: controlHint('Take what they dropped (E on each item)', 'Tap Use on each item they dropped'),
  lz: controlHint('Press E at the landing zone', 'Tap Use at the landing zone'),
};
const COL = { path: [0.35, 0.82, 1], case: [0.3, 0.9, 1], mate: [1, 0.62, 0.16], lz: [0.2, 1, 0.45], foe: [1, 0.3, 0.4], drop: [0.82, 0.9, 1] };

// ---- Placeholder shots (H4). Two keys each, framed on the H1 anchors, at 2.1's lengths. PR-F5
// replaces them through the shots option; the script adds the cues and the endings. ----
const at = (p, dy = 0) => ({ x: p.x, z: p.z, y: (p.y ?? 0) + dy });
export const PLACEHOLDER_SHOTS = {
  'P-C1': (raid) => {
    const L = raid.world.prologueData.lz, f = at(L);
    return { handoff: false, end: 12.8, keys: [   // 12 s to the strike, then 0.8 s held (2.4)
      { at: 0, ex: L.x - 4, ey: L.y + 2.2, ez: L.z + 16, tx: L.x + 20, ty: L.y + 40, tz: L.z - 200, fov: 0.55, ext: 60, focus: f },
      { at: 12, ex: L.x - 3, ey: L.y + 2.6, ez: L.z + 12, tx: L.x, ty: L.y + 12, tz: L.z - 60, fov: 0.55, ext: 60, focus: f },
    ] };
  },
  'P-C2': (raid) => {
    const D = raid.world.prologueData, A = D.armory, H = D.hatch;
    return { yaw: 0, keys: [   // lands behind the operator at the hatch, facing north (2.4)
      { at: 0, ex: A.x, ey: A.y + 45, ez: A.z - 40, tx: A.x, ty: A.y, tz: A.z, fov: 0.6, ext: 50, focus: at(A) },
      { at: 25, ex: H.x, ey: H.y + 3, ez: H.z + 6, tx: H.x, ty: H.y + 1.5, tz: H.z - 12, fov: 0.6, ext: 30, focus: at(H) },
    ] };
  },
  'P-C3': (raid) => {
    const p = raid.player, m = raid.world.prologueData.mates[0], py = raid.world.floorAt(p.x, p.z);
    return { end: 4.5, keys: [   // up over the glade, north to mates[0], held; the handoff is the return
      { at: 0, ex: p.x, ey: py + 38, ez: p.z + 6, tx: p.x, ty: py, tz: p.z, fov: 0.6, ext: 40, focus: { x: p.x, z: p.z, y: py } },
      { at: 3.5, ex: m.x, ey: m.y + 38, ez: m.z + 6, tx: m.x, ty: m.y, tz: m.z, fov: 0.6, ext: 40, focus: at(m) },
    ] };
  },
  'P-END': (raid) => {
    const L = raid.world.prologueData.lz, f = at(L);
    return { handoff: false, keys: [   // low at the pad's south edge, tilting up to the skyline (7.9)
      { at: 0, ex: L.x, ey: L.y + 0.9, ez: L.z + 12, tx: L.x, ty: L.y + 6, tz: L.z, fov: 0.6, ext: 40, focus: f },
      { at: 5.5, ex: L.x, ey: L.y + 0.9, ez: L.z + 12, tx: L.x, ty: L.y + 70, tz: L.z - 200, fov: 0.6, ext: 40, focus: f },
    ] };
  },
};

// A checkpoint value, or a developer stage (?prologue=<stage>), as the beat a raid starts at.
// Values: a beat id ('P-T4'), a task number (1-8; 0 is the cameras), a numeric string, or the
// { beat, ... } record P-T8 saves.
export function prologueStage(value) {
  if (value && typeof value === 'object') value = value.beat;
  if (typeof value === 'string' && /^\d+$/.test(value)) value = Number(value);
  if (Number.isInteger(value)) value = value >= 1 && value <= 8 ? 'P-T' + value : 'P-C1';
  if (value === 'P-C2') return 'P-C1';
  if (value === 'P-T5') return 'P-T4';
  return RESUME_ROWS.includes(value) ? value : 'P-C1';
}

// Run fn and drop whatever it emitted: a resume rebuilds facts through the helpers without
// replaying their events (no explosion, no shake, no toast, no line).
function quietly(raid, fn) {
  const n = raid.events.length;
  try { return fn(); } finally { raid.events.length = n; }
}

export function makePrologue({ stage = 0, checkpoint = () => {}, play = null, shots = PLACEHOLDER_SHOTS, onComplete = null } = {}) {
  const S = {
    beat: null, sub: null, t: 0, idle: 0, repeats: 0, highlight: false, progressKey: '', n: 0,
    facts: {}, log: [], said: [], lines: {}, lineEnd: 0, saves: [],
    unlocked: { scan: false, m2: false, ult: false }, pack: null, revived: [false, false, false], idleMate: null,
    pendingShot: null, shot: null, wait: null, scanDown: false, useDown: false, askedAt: -1, scanAskedAt: -1,
    holdHp: null, lineFired: false, barrageSeen: false, boardSent: false, ended: false, resumedAt: null, readUntil: 0,
    blockExtract: false,
  };
  const fact = (raid, name) => { if (S.facts[name] === undefined) S.facts[name] = raid.time; };
  const has = (name) => S.facts[name] !== undefined;

  // ---- Lines: one timeline of what the dialogue box shows, so "shown" and "ended" are known. ----
  const say = (raid, id, valid = null) => {
    if (S.lines[id]) return S.lines[id];   // a line is said once, resume or not
    const L = LINES[id], start = Math.max(raid.time, S.lineEnd), end = start + lineHold(L);
    S.lineEnd = end; S.lines[id] = { start, end }; S.said.push(id);
    sayLine(raid, L.text, { speaker: L.speaker, kind: L.kind, valid });
    return S.lines[id];
  };
  const shown = (raid, id) => !!S.lines[id] && raid.time >= S.lines[id].start;
  const ended = (raid, id) => !!S.lines[id] && raid.time >= S.lines[id].end;

  // ---- Input locks (H4; 2.2 "Verbs unlocked as taught"). ----
  const applyLocks = (raid) => {
    raid.locks = S.beat === 'P-END' ? Object.fromEntries(LOCK_KEYS.map((k) => [k, true]))
      : { ...openLocks(), scan: !S.unlocked.scan, m2: !S.unlocked.m2, ult: !S.unlocked.ult };
  };
  const unlock = (raid, key) => { S.unlocked[key] = true; applyLocks(raid); };

  const pieces = (raid) => (raid.setPieces ??= {});
  const place = (raid, x, z, face = -Math.PI / 2) => {
    const p = raid.player;
    Object.assign(p, { x, z, face });
    if (raid.world.hasHeight) raid.world.place?.(p);
  };

  // ---- Cameras (H4). ----
  const playShot = (raid, id) => {
    const shot = { id, ...shots[id](raid), cues: [] };
    if (id === 'P-C1') shot.onEnd = () => { fact(raid, 'cam1Done'); enter(raid, 'P-C2'); };
    if (id === 'P-C2') shot.onEnd = () => { fact(raid, 'controlGiven'); enter(raid, 'P-T1'); };
    if (id === 'P-C3') {
      shot.cues.push({ at: G2_AT, id: 'G2', run: (info) => openMistGate(raid, 'G2', info.skipped ? { instant: true } : {}) });
      shot.onEnd = () => { openMistGate(raid, 'G2', { instant: true }); fact(raid, 'mateShown'); enter(raid, 'P-T6'); };
    }
    if (id === 'P-END') {
      shot.cues.push({ at: BANNER_AT, id: 'banner', run: () => {
        raid.banner('PROLOGUE COMPLETE', '', '#7ac4ff');
        raid.events[raid.events.length - 1].cine = true;   // shown over the camera (ui/hud.js)
      } });
      shot.onEnd = () => { S.ended = true; fact(raid, 'ended'); onComplete?.(raid); };
    }
    S.shot = id;
    if (play) { play(raid, shot); return; }
    // No camera runner (a headless run): the shot is skipped, as a hold would skip it.
    const info = { skipped: true, raid, shot };
    for (const cue of [...shot.cues].sort((a, b) => a.at - b.at)) cue.run({ ...info, at: cue.at });
    shot.onEnd(info);
  };

  // ---- Interactions (H7). ----
  const offers = (raid) => {
    if (raid.cutscene) return [];
    if (S.beat === 'P-T1' && S.sub === 'c') return prologueCaseInteractables(raid);
    if (S.beat === 'P-T6') return reviveOffers(raid, S.revived, revive);
    if (S.beat === 'P-T8' && !has('prologueComplete')) return [landingOffer(raid, extracted)];
    return [];
  };
  // Until the raid consults interactables itself (PR-A2's hook), the script drives its own offers
  // with the interact.js rules: one press; an instant offer completes, a wait runs while in reach and
  // starts again after the operator leaves it.
  const driveOffers = (raid, dt, input) => {
    const pressed = input.interactPressed ?? (!!input.interact && !S.useDown);
    S.useDown = !!input.interact;
    if (S.askedAt === raid.time) { S.wait = null; return; }
    const list = offers(raid), p = raid.player, reach = (o) => dist(p.x, p.z, o.x, o.z) <= o.r;
    if (S.wait) {
      const o = list.find((x) => x.key === S.wait.key);
      if (!o || !reach(o)) S.wait = null;
      else if ((S.wait.t += dt) >= o.need) { S.wait = null; o.onDone(raid); }
      return;
    }
    if (!pressed) return;
    let best = null;
    for (const o of list) if (reach(o) && (!best || dist(p.x, p.z, o.x, o.z) < dist(p.x, p.z, best.x, best.z))) best = o;
    if (!best) return;
    if (best.mode === 'wait') S.wait = { key: best.key, t: 0 };
    else best.onDone(raid);
  };

  // P-T6: a revive completes (PR-A3 runs the 2.5 s wait). The third sets off the wreck on this frame.
  const revive = (raid, i) => {
    if (S.beat !== 'P-T6' || S.revived[i]) return;
    S.revived[i] = true;
    raid.emit({ t: 'prologue', what: 'mateUp', i });
    if (S.revived.every(Boolean)) thirdRescue(raid);
  };
  const thirdRescue = (raid) => {
    fact(raid, 'threeRevived');
    blowWreck(raid);                 // the 'wreck' event and the 14 m, 0.9-shake explosion, this frame
    openMistGate(raid, 'G3');        // the fire burns the east bank back
    startPrologueHorde(raid);        // wave A starts to walk in behind the wreck
    say(raid, 'prologue.t6.horde');
  };
  // P-T8: the landing-zone wait completes (PR-A3 runs the 6 s wait).
  const extracted = (raid) => {
    if (S.beat !== 'P-T8' || has('prologueComplete')) return;
    fact(raid, 'prologueComplete');
    enter(raid, 'P-END');
  };

  // ---- What the card asks for now (2.5 Prompt), and the step's target (idle help, 2.2). ----
  const prompt = (raid) => {
    const h = raid.prologueHorde;
    switch (S.beat) {
      case 'P-T1': return S.sub === 'a' ? { hint: HINTS.move, progress: message('{count}/3 markers', { count: S.n }) }
        : S.sub === 'b' ? { hint: HINTS.roll } : S.sub === 'c' ? { hint: HINTS.take } : {};
      case 'P-T2': return has('signalActive') ? {} : { hint: HINTS.signal };
      case 'P-T3':
        if (!has('kitUsed')) return { hint: HINTS.med };
        return raid.player.medT > 0 ? {} : { progress: message('done') };
      case 'P-T4': return has('packPinned') ? {} : { hint: HINTS.fire, progress: message('{count}/5 pinned at half health', { count: S.n }) };
      case 'P-T5': return has('packDead') ? {} : { hint: S.lineFired && S.n < 5 ? HINTS.finish : HINTS.line };
      case 'P-T6': return has('threeRevived') ? {} : { hint: HINTS.revive, progress: message('{count}/3 teammates', { count: S.revived.filter(Boolean).length }) };
      case 'P-T7': {
        if (has('hordeCleared')) return {};
        const left = h ? [...h.a, ...h.b].filter((e) => !(e.killed || e.dead)).length : 0;
        if (h && h.b.length && !left) return { hint: HINTS.loot };
        return S.barrageSeen ? { progress: message('{count} monsters left', { count: left }) } : { hint: HINTS.ult };
      }
      case 'P-T8': return has('prologueComplete') ? {} : { hint: HINTS.lz };
      default: return {};
    }
  };
  const target = (raid) => {
    const D = raid.world.prologueData, p = raid.player, near = (list) => list.reduce((b, e) => (!b || dist(p.x, p.z, e.x, e.z) < dist(p.x, p.z, b.x, b.z) ? e : b), null);
    switch (S.beat) {
      case 'P-T1': return S.sub === 'a' ? { ...D.waypoints[S.n], r: WAYPOINT_REACH, col: COL.path } : S.sub === 'b' ? { x: D.tree.gap.x, z: D.tree.gap.z, r: 1.4, col: COL.path }
        : S.sub === 'c' ? { x: D.box.x, z: D.box.z, r: 1.4, col: COL.case } : null;
      case 'P-T2': return { x: D.signal.x, z: D.signal.z, r: 4, col: COL.case };
      case 'P-T4': case 'P-T5': { const e = near((S.pack || []).filter((b) => !(b.killed || b.dead))); return e && { x: e.x, z: e.z, r: 1.2, col: COL.foe }; }
      case 'P-T6': { const m = near(D.mates.filter((_, i) => !S.revived[i])); return m && { x: m.x, z: m.z, r: 1.6, col: COL.mate }; }
      case 'P-T7': {
        const h = raid.prologueHorde, left = h ? [...h.a, ...h.b].filter((e) => !(e.killed || e.dead)) : [];
        const drop = near((h?.drops || []).filter((d) => raid.pickups.includes(d)));
        const e = left.length ? near(left) : drop;
        return e && { x: e.x, z: e.z, r: 1.2, col: left.length ? COL.foe : COL.drop };
      }
      case 'P-T8': return { x: D.lz.x, z: D.lz.z, r: D.lz.r, col: COL.lz };
      default: return null;
    }
  };
  // Markers, one at a time where 2.5 says so: the next waypoint, the case, teammate 1 (2 and 3 only
  // after 20 s idle), the landing zone. A highlighted step puts its target up and marks it hi.
  const markers = (raid) => {
    const D = raid.world.prologueData, list = [];
    if (S.beat === 'P-T1' && (S.sub === 'a' || S.sub === 'c')) list.push(target(raid));
    if (S.beat === 'P-T6') {
      if (!S.revived[0]) list.push({ x: D.mates[0].x, z: D.mates[0].z, r: 1.6, col: COL.mate });
      if (S.idleMate !== null && !S.revived[S.idleMate] && S.idleMate !== 0) list.push({ x: D.mates[S.idleMate].x, z: D.mates[S.idleMate].z, r: 1.6, col: COL.mate });
    }
    if (S.beat === 'P-T8' && !has('prologueComplete')) list.push(target(raid));
    if (S.highlight) {
      const tg = target(raid);
      if (tg && !list.some((m) => m && m.x === tg.x && m.z === tg.z)) list.push(tg);
      return list.filter(Boolean).map((m) => ({ ...m, hi: true }));
    }
    return list.filter(Boolean);
  };

  // ---- Checkpoints (2.6): one at each task start; P-T5 keeps P-T4's. ----
  const save = (raid, beat) => {
    if (S.resumedAt === beat) return;
    const value = beat === 'P-T8'
      ? { beat, x: raid.player.x, z: raid.player.z, hp: raid.player.hp, kit: !!raid.findCargo('prologue-horde-medkit') }
      : beat;
    S.saves.push(value);
    checkpoint(value);
  };

  // ---- Entering a beat: its Trigger has just become true; perform its Actions. ----
  function enter(raid, beat) {
    S.beat = beat; S.sub = null; S.idle = 0; S.repeats = 0; S.highlight = false; S.n = 0; S.idleMate = null;
    S.log.push({ beat, at: raid.time });
    switch (beat) {
      case 'P-C1': case 'P-C2': case 'P-C3': S.pendingShot = beat; break;
      case 'P-T1': save(raid, beat); S.sub = 'a'; break;
      case 'P-T2':
        save(raid, beat);
        unlock(raid, 'scan');
        placePrologueSignal(raid);      // set down automatically: { t: 'prologue', what: 'signalPlaced' }
        break;
      case 'P-T3':
        save(raid, beat);
        // Read back early treatment. Only an untreated operator without a ready kit needs a supply.
        if (has('kitUsed')) S.readUntil = raid.time + lineHold({ kind: 'moment', text: HINTS.med });
        else {
          raid.reweigh();   // feed a packed spare to the quick pocket before checking for a shortage
          if (raid.player.medkits === 0) raid.stowMedkit(prologueCaseMedkit());
        }
        break;
      case 'P-S1':
        breakBoulder(raid);             // 'boulder' event, the cells, the explosion and its 0.35 shake
        openMistGate(raid, 'G1');       // the blast clears the bank behind it in one frame
        S.pack = spawnProloguePack(raid);
        break;
      case 'P-T4': save(raid, beat); break;
      case 'P-T5':
        unlock(raid, 'm2');
        unlockPrologueLine(S.pack || []);
        break;
      case 'P-T6': save(raid, beat); break;
      case 'P-T7': save(raid, beat); break;
      case 'P-T8':
        save(raid, beat);
        openMistGate(raid, 'G4');       // lifts from the clearing toward the pad
        // On a resume the pad is already lit and the helicopter already overhead (raid.setPieces).
        if (S.resumedAt !== beat) {
          raid.emit({ t: 'prologue', what: 'lzLit' });
          raid.emit({ t: 'prologue', what: 'heloArrive' });
        }
        break;
      case 'P-END':
        applyLocks(raid);               // input locks on completion (7.9)
        raid.emit({ t: 'prologue', what: 'liftOff' });
        S.pendingShot = beat;
        break;
      default: break;
    }
  }

  // ---- A resume (2.6): rebuild the row's operator, items and world facts. ----
  function rebuild(raid, beat) {
    const D = raid.world.prologueData, p = raid.player, row = order(beat), past = (b) => row >= order(b);
    const extra = typeof stage === 'object' && stage ? stage : {};
    if (past('P-T2')) {
      place(raid, D.box.x, D.box.z + 1.2);
      quietly(raid, () => grantPrologueCase(raid, { silent: true }));
      pieces(raid).case = false;
      for (const f of ['controlGiven', 'caseTaken', 'firstContact']) fact(raid, f);
    }
    if (past('P-T3')) {
      quietly(raid, () => { placePrologueSignal(raid); scanPrologueSignal(raid); });
      raid.scanFx = null;
      const s = { x: D.signal.x, z: D.signal.z };
      Object.assign(pieces(raid), { signal: s, signalLit: true });
      raid.groundMarks = { ...(raid.groundMarks || {}), signal: s };
      S.unlocked.scan = true;
      fact(raid, 'signalActive');
    }
    if (past('P-T4')) {
      p.hp = p.maxHp;
      const kit = raid.findCargo('prologue-medkit');
      if (kit) { if (kit.where === 'pocket') p.pockets[kit.i] = null; else p.inv.splice(kit.i, 1); raid.reweigh(); }
      quietly(raid, () => { breakBoulder(raid); openMistGate(raid, 'G1', { instant: true }); });
      fact(raid, 'healed');
    }
    if (beat === 'P-T4') { S.pack = spawnProloguePack(raid); fact(raid, 'packArrived'); }
    if (past('P-T6')) {
      S.unlocked.m2 = true;
      quietly(raid, () => openMistGate(raid, 'G2', { instant: true }));
      // The clearing's south edge, where the cut opens onto it.
      const m = D.mates[0], clearing = D.gates.G2.rects.find((r) => m.x >= r.x0 && m.x < r.x1 && m.z >= r.z0 && m.z < r.z1);
      place(raid, D.boulder.x, (clearing ? clearing.z1 : m.z + 30) - 1.5);
      for (const f of ['packArrived', 'packPinned', 'packDead', 'mateShown']) fact(raid, f);
    }
    if (past('P-T7')) {
      S.revived = [true, true, true];
      pieces(raid).mates = [true, true, true];
      quietly(raid, () => { blowWreck(raid); openMistGate(raid, 'G3', { instant: true }); });
      S.unlocked.ult = true;
      const m = D.mates[2];
      place(raid, m.x - 1.6, m.z, 0);
      fact(raid, 'threeRevived');
      S.lines['prologue.t6.horde'] = { start: -Infinity, end: -Infinity };   // said before the save
    }
    if (beat === 'P-T7') quietly(raid, () => startPrologueHorde(raid));
    if (beat === 'P-T8') {
      quietly(raid, () => {
        for (const i of [1, 2]) if (!raid.findCargo('prologue-sample-' + i)) raid.addInv(prologueHordeDrop(i));
        if (extra.kit && !raid.findCargo('prologue-horde-medkit')) raid.stowMedkit(prologueHordeDrop(0));
        openMistGate(raid, 'G4', { instant: true });
      });
      Object.assign(pieces(raid), { lz: true, helo: 'arrive' });
      raid.groundMarks = { ...(raid.groundMarks || {}), pad: true };
      if (Number.isFinite(extra.x) && Number.isFinite(extra.z)) place(raid, extra.x, extra.z);
      else place(raid, D.lz.x, D.gates.G4.rects.reduce((z, r) => Math.max(z, r.z1), -Infinity) + 1);
      if (Number.isFinite(extra.hp)) p.hp = Math.min(p.maxHp, Math.max(1, extra.hp));
      fact(raid, 'hordeCleared');
    }
    S.resumedAt = beat;
  }

  // Before the case's kit the operator stays as hurt as the cold open left them (2.6: P-T2 and P-T3
  // at 15%); starter gear's regeneration would otherwise refill them before the lesson.
  const holdHealth = (raid) => {
    const p = raid.player;
    if (S.holdHp === null) return;
    if (p.medT > 0 || has('healed')) { S.holdHp = null; return; }
    if (p.hp > S.holdHp) p.hp = S.holdHp; else S.holdHp = p.hp;
  };

  // ---- Idle help (2.2): 20 s repeats the step's line; 45 s highlights its target. ----
  const idleHelp = (raid, dt) => {
    const q = prompt(raid);
    if (!q.hint && !q.progress) { S.idle = 0; return; }
    const key = [S.beat, S.sub, S.n, S.revived.join(), JSON.stringify(q.progress ?? '')].join('|');
    if (key !== S.progressKey) { S.progressKey = key; S.idle = 0; S.repeats = 0; S.highlight = false; S.idleMate = null; }
    S.idle += dt;
    if (S.idle >= IDLE_REPEAT * (S.repeats + 1)) {
      S.repeats++;
      const beat = S.beat, sub = S.sub, line = { speaker: 'narration', kind: 'moment', text: q.hint || q.progress };
      const start = Math.max(raid.time, S.lineEnd);
      S.lineEnd = start + lineHold(line);
      sayLine(raid, line.text, { speaker: 'narration', kind: 'moment', valid: () => S.beat === beat && S.sub === sub && (q.hint !== HINTS.med || !has('kitUsed')) });
      // P-T6: the nearest teammate still down gets a marker (2.5).
      if (S.beat === 'P-T6') {
        const D = raid.world.prologueData, p = raid.player;
        let best = null;
        D.mates.forEach((m, i) => { if (!S.revived[i] && (best === null || dist(p.x, p.z, m.x, m.z) < dist(p.x, p.z, D.mates[best].x, D.mates[best].z))) best = i; });
        S.idleMate = best;
      }
    }
    if (S.idle >= IDLE_HIGHLIGHT) S.highlight = true;
  };

  // ---- One frame of the current beat: watch for its Done when. ----
  const step = (raid, dt) => {
    const D = raid.world.prologueData, p = raid.player;
    switch (S.beat) {
      case 'P-T1': {
        if (S.sub === 'a') {
          if (dist(p.x, p.z, D.waypoints[S.n].x, D.waypoints[S.n].z) <= WAYPOINT_REACH) {
            S.n++; raid.sfx('pickup');
            if (S.n >= 3) S.sub = 'b';          // W3 reached: the tree's prompt
          }
        } else if (S.sub === 'b') {
          if (p.z < D.tree.gap.z0) { fact(raid, 'treePassed'); S.sub = 'c'; }   // past the trunk's far line
        } else if (S.sub === 'c') {
          if (CASE_UIDS.every((u) => raid.prologueGrants?.[u])) {
            fact(raid, 'caseTaken');
            pieces(raid).case = false;
            S.sub = 'd';
            say(raid, 'prologue.t1.static');
            say(raid, 'prologue.t1.mayday');
            say(raid, 'prologue.t1.hq_reply');
          }
        } else if (S.sub === 'd' && ended(raid, 'prologue.t1.hq_reply')) { fact(raid, 'firstContact'); enter(raid, 'P-T2'); }
        break;
      }
      case 'P-T2': {
        if (!has('signalActive') && raid.signalActive) {
          fact(raid, 'signalActive');
          say(raid, 'prologue.t2.hq_located');
          say(raid, 'prologue.t2.copy');
          say(raid, 'prologue.t2.self_aid', () => !has('kitUsed'));
        }
        if (shown(raid, 'prologue.t2.self_aid')) enter(raid, 'P-T3');
        break;
      }
      case 'P-T3': {
        const used = S.facts.kitUsed !== undefined;
        if (used && p.medT <= 0 && raid.time >= S.readUntil) fact(raid, 'healed');
        if (has('healed') && raid.time >= S.facts.healed + BOULDER_DELAY) enter(raid, 'P-S1');
        break;
      }
      case 'P-S1': {
        const mouth = D.boulder.rect.z1, live = S.pack.filter((e) => !(e.killed || e.dead));
        if (live.every((e) => e.z >= mouth) || raid.time - S.log[S.log.length - 1].at >= PACK_WAIT) { fact(raid, 'packArrived'); enter(raid, 'P-T4'); }
        break;
      }
      case 'P-T4': {
        // At their floor (PR-A1 holds them there). Before PR-A1, nothing holds them, so a body
        // already dead is counted as pinned rather than stalling the lesson.
        S.n = S.pack.filter((e) => e.killed || e.dead || (e.hpFloor !== undefined && e.hp <= e.hpFloor + 1e-6)).length;
        if (!has('packPinned') && S.n >= 5) { fact(raid, 'packPinned'); say(raid, 'prologue.t4.marksman'); }
        if (shown(raid, 'prologue.t4.marksman')) enter(raid, 'P-T5');
        break;
      }
      case 'P-T5': {
        if (p.cd.m2 > 0) S.lineFired = true;
        S.n = S.pack.filter((e) => e.killed || e.dead).length;
        if (!has('packDead') && S.n >= 5) {
          fact(raid, 'packDead');
          for (const e of S.pack) e.harmless = false;
          say(raid, 'prologue.t5.find_team');
        }
        if (ended(raid, 'prologue.t5.find_team')) enter(raid, 'P-C3');
        break;
      }
      case 'P-T6':
        if (has('threeRevived') && shown(raid, 'prologue.t6.horde')) { unlock(raid, 'ult'); enter(raid, 'P-T7'); }
        break;
      case 'P-T7': {
        pollPrologueHorde(raid);
        if (p.channel?.kind === 'barrage') S.barrageSeen = true;
        const h = raid.prologueHorde;
        if (!has('hordeCleared') && h && h.b.length && [...h.a, ...h.b].every((e) => e.killed || e.dead)
          && h.drops.length >= 3 && h.drops.every((d) => !raid.pickups.includes(d))) {
          fact(raid, 'hordeCleared');
          say(raid, 'prologue.t7.helo');
          say(raid, 'prologue.t7.copy');
        }
        if (shown(raid, 'prologue.t7.copy')) enter(raid, 'P-T8');
        break;
      }
      case 'P-T8':
        // The helicopter comes down as the wait starts (7.9).
        if (!S.boardSent && (raid.interactKey === 'lz' || S.wait?.key === 'lz')) { S.boardSent = true; raid.emit({ t: 'prologue', what: 'board' }); }
        break;
      default: break;
    }
  };

  return Object.assign(S, {
    start(raid) {
      S.raid = raid;
      const beat = prologueStage(stage);
      raid.setPieces ??= {};
      raid.markers = null;
      if (beat !== 'P-C1') rebuild(raid, beat);
      initSquad(raid, S.revived);
      if (order(beat) < order('P-T4')) S.holdHp = raid.player.hp;
      applyLocks(raid);
      enter(raid, beat);
    },
    update(raid, dt, input = {}) {
      S.raid = raid; S.t += dt;
      holdHealth(raid);
      // C at the signal point: the raid asks onScan itself once PR-A2's hook lands; until then a
      // fresh press reaches it here.
      if (input.scan && !S.scanDown && S.scanAskedAt !== raid.time) this.onScan(raid);
      S.scanDown = !!input.scan;
      driveOffers(raid, dt, input);
      followSquad(raid, S.revived, dt);
      // The application clock starts on successful use of any pocket kit; loss of cargo is not treatment.
      if (raid.player.medT > 0 && !has('kitUsed')) fact(raid, 'kitUsed');
      if (S.pendingShot) { const id = S.pendingShot; S.pendingShot = null; playShot(raid, id); }
      if (raid.cutscene || S.beat === 'P-END') { raid.markers = null; return; }
      step(raid, dt);
      if (raid.cutscene || S.pendingShot) { raid.markers = null; return; }
      idleHelp(raid, dt);
      const list = markers(raid);
      raid.markers = list.length ? list : null;
    },
    objective() {
      const id = TASKS[S.beat] ? S.beat : CARD_OF[S.beat];
      if (!id) return null;
      const q = id === S.beat && S.raid ? prompt(S.raid) : {};
      return { id: S.beat, index: TASKS[id].n - 1, total: 8, title: TASKS[id].title, progress: q.progress ?? '', hint: q.hint ?? null, highlight: S.highlight };
    },
    interactables(raid) { S.askedAt = raid.time; return offers(raid); },
    onScan(raid) {
      S.scanAskedAt = raid.time;
      return S.beat === 'P-T2' && !raid.cutscene ? scanPrologueSignal(raid) : false;
    },
    note() {},
    onContainer() { return false; },
    // Internal, for tests and the hooks of later packages.
    beats: PROLOGUE_BEATS,
    lineTimes: (id) => S.lines[id] || null,
  });
}

import { BEATS, CLOSE, RETURN, chapterStep } from './chapter-track.js';
import { chapterStreetProps, streetFrame, wardSurveyLine } from './chapter-streets.js';
import { restoreWorks, siegeFrame } from './chapter-siege.js';
import { setRoute } from './route.js';

const BRIEF = [
  'We studied the creatures that brought your plane down. We call them Mimics. Their ship is still in orbit above Meridian.',
  'Aether makes their hull resonate. That is how we see them, and how they saw us. Down here the buildings scatter our signal.',
  'Your communicator carries the same scanner at street range. We think the ship intercepted your orders. Now we need to know who is hiding in the crowd.',
  'Go in quietly. Gather intelligence and look for weaknesses. We need data we can study.',
];

export function makeChapter(profile, checkpoint) {
  const ctx = { step: chapterStep(profile), facts: structuredClone(profile.chapter?.facts || {}), local: {} };
  let frame, raid, lastTarget;
  const say = text => raid.say(text, { key: 'chapter', kind: 'lesson' });
  const order = () => {
    const step = ctx.step;
    const count = () => (step === 1 ? ctx.facts.intel : ctx.facts.beacons)?.length || 0;
    const initial = count();
    const text = step <= 2 && initial ? wardSurveyLine(step, ctx.facts) : BEATS[step - 1].order;
    raid.say(text, { key: 'chapter', kind: 'moment', valid: () => ctx.step === step && (step > 2 || count() === initial) });
  };
  ctx.save = () => checkpoint?.(ctx.step, ctx.facts);
  ctx.advance = () => {
    if (ctx.step > BEATS.length || raid.over) return;
    ctx.step++; ctx.local = {}; raid.resetInteract(); ctx.save();
    if (ctx.step <= BEATS.length) order();
    else {
      // A falling carrier ends hostile activity; delayed bursts from the last attack
      // must not kill someone reading the close or picking up their own cargo.
      for (const e of raid.enemies) if (e.isMimic) e.dead = true;
      for (const stack of raid.stacks) for (const held of stack.dormant.values()) {
        held.enemies = held.enemies.filter(e => !e.isMimic);
        held.areas = [];
      }
      raid.projectiles = []; raid.areas = []; raid.timers = [];
      raid.player.vDrainT = 0;
      say('Matron down. The strong signal is gone from Spindle Ward. Your readings are with the specialists.');
    }
  };
  function refresh(dt) {
    const current = ctx.step;
    frame = current <= 5 ? streetFrame(raid, ctx, dt) : current <= BEATS.length ? siegeFrame(raid, ctx, dt) : {
      line: CLOSE, target: ctx.local.exit ??= { ...raid.nearestExtraction(), label: RETURN }, offers: [],
    };
    if (current > 5) frame.props = chapterStreetProps(raid, ctx);
    if (ctx.step !== current) return refresh(0); // A combat death can commit during update.
    const pos = frame.target, key = pos ? `chapter:${current}:${pos.id ?? pos.key ?? `${pos.x},${pos.z}`}` : null;
    api.target = pos ? { ...pos, key, kind: 'training', label: pos.label || BEATS[current - 1].title, reach: pos.r ?? 2 } : null;
    raid.markers = pos ? [pos] : null;
    if (lastTarget !== key) { lastTarget = key; setRoute(raid, api.target, true); }
  }
  const api = {
    ctx, get frame() { return frame; }, target: null,
    start(r) {
      raid = r; r.chapter = api;
      for (const [id, items] of Object.entries(ctx.facts.containers || {})) {
        if (!r.cont[id]) continue;
        Object.assign(r.cont[id], { opened: true, items: structuredClone(items) });
        const key = r.world.containers[id]?.key;
        if (key >= 0) { r.keys.add(key); r.keySource.set(key, 'found'); }
      }
      if (ctx.step === 1 && !(ctx.facts.intel?.length)) BRIEF.forEach(say);
      if (ctx.step <= BEATS.length) order();
      else { restoreWorks(r, ctx); say(CLOSE); }
      refresh(0);
    },
    update(r, dt) { if (!r.over) refresh(dt); },
    interactables(r) {
      const current = ctx.step;
      return (frame.offers || []).filter(o => r.sameLevel(o, r.player)).map((o, i) => ({ ...o, type: 'chapter', key: o.key || `chapter:${current}:${o.id ?? i}`, need: o.need ?? 0,
        onDone() { if (ctx.step === current && !r.over) { o.act(); if (!r.over) refresh(0); } },
      }));
    },
    scanSubject(r) { return !r.player.cd.scan && frame.scanSubject?.(); },
    scan() { frame.scan?.(); refresh(0); },
    rememberContainer(id, items) {
      (ctx.facts.containers ??= {})[id] = structuredClone(items || []); ctx.save();
    },
    rememberFloor(key) { (ctx.facts.floor ??= []).push(key); ctx.save(); },
  };
  return api;
}

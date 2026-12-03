// The last four ward tasks reuse Bobbin Court's real storeys and the works' arena.
// Only confirmed deaths are evidence. Leaving a loaded floor, recycling a body,
// or resetting the Matron before commitment must not clear an objective.
import { chapterRoofOrder } from './chapter-track.js';
import { message } from '../i18n/index.js';
import { startBoss, arenaOutside } from './boss.js';
import { clearLoom } from './brood.js';
import { inFoot, MALL } from './towers.js';
import { initNest, openNest, spindleFix } from './nest.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const frame = (line, target, extra) => ({ line, target, offers: [], ...extra });
const pulses = [Array(6).fill('walker'), ['walker', 'walker', 'walker', 'walker', 'skitter', 'skitter'], ['shrike', 'shrike', 'skitter', 'skitter']];
const brood = ['walker', 'walker', 'walker', 'walker', 'skitter', 'skitter', 'spitter', 'brute'];
const towerOf = (raid) => raid.world.towers.find(t => t.name === MALL.b);
const ground = (raid) => Math.abs(raid.bodyY(raid.player)) < 2;
const EMPTY = frame('', null);

function hatch(raid, kind, at, group) {
  raid.groups[group] ??= { alive: 0 };
  const e = raid.spawnEnemy(kind, at.x, at.z, { state: 'hunt', group, flat: true });
  e.noDrop = true;
  return { e, kind, at, group };
}
function replaceRecycled(raid, members) {
  for (const member of members) if (member.e.dead && !member.e.killed) member.e = hatch(raid, member.kind, member.at, member.group).e;
}

function roof(raid, ctx, dt) {
  const t = towerOf(raid), p = raid.player, k = raid.world.stacks[t.id].layer, local = ctx.local;
  const express = ctx.facts.supply === 'well';
  const entry = chapterRoofOrder(ctx.facts.supply);
  if (!inFoot(t, p.x, p.z)) return frame(entry, t.entry);
  const layer = t.layers[k];
  if (k !== t.storeys || raid.bodyY(p) < t.h - 0.6) {
    const lift = express && !k && layer.pois.find(o => o.returnLift && o.toStorey === t.storeys);
    // The first spawn is normally by the stair, but isn't guaranteed; use the
    // actual lower landing of the ascending core for the route instead.
    const c = t.cores[k % 2], [x, z] = t.F.pt(c.u + 1, c.v + (c.side > 0 ? 13 : 1));
    return frame(message('Bobbin Court {floor}/20. {guide}', { floor: k, guide: message(entry) }), lift || { x, z },
      { fieldAction: lift ? 'Take the roof lift' : 'Climb the stairs' });
  }
  local.members ??= [];
  local.pulse ??= 0;
  local.age = (local.age || 0) + dt;
  replaceRecycled(raid, local.members);
  const survivors = local.members.filter(s => !s.e.killed);
  if (local.pulse < pulses.length && (!local.pulse || survivors.length <= 2 || local.age >= 20)) {
    const spots = layer.spawns.filter(q => raid.world.circleFree(q.x, q.z, 0.7) && raid.world.floorAt(q.x, q.z) >= t.h - 0.6);
    const batch = pulses[local.pulse];
    for (let i = 0; i < batch.length; i++) local.members.push(hatch(raid, batch[i], spots[i % spots.length] || layer.anchor, 'chapterRoof'));
    local.pulse++; local.age = 0;
  }
  const killed = local.members.filter(s => s.e.killed).length;
  if (killed === 16) {
    ctx.facts.pad = true;
    raid.say('Landing pad clear. Our spotter has the roof. Look for the nest below.', { key: 'chapter', kind: 'moment', valid: () => ctx.step === 7 });
    ctx.advance(); return EMPTY;
  }
  return frame(message('Keep the landing pad clear. {down}/16 contacts down; wave {wave}/3.', { down: killed, wave: local.pulse }), layer.anchor);
}

function nestTask(raid, ctx) {
  const local = ctx.local, p = raid.player, t = towerOf(raid);
  const nest = local.nest ??= raid.world.pois.filter(o => o.type === 'nest' && distance(o, raid.world.boss) > 60)
    .sort((a, b) => distance(t.entry, a) - distance(t.entry, b))[0];
  if (inFoot(t, p.x, p.z) && raid.world.stacks[t.id].layer > 0) {
    const lift = t.layers[raid.world.stacks[t.id].layer].pois.find(o => o.returnLift);
    return frame('The roof spotter has marked a nest in the street. Take the return lift down.', lift || t.entry);
  }
  // The mass's centre is solid. Point at reachable ground *inside* its wake radius.
  const entry = local.entry ??= reachableRim(raid.world, nest);
  if (ground(raid) && distance(p, nest) < nest.r) {
    if (!local.members) {
      local.members = [];
      const spots = rimSpots(raid.world, nest);
      for (let i = 0; i < brood.length; i++) local.members.push(hatch(raid, brood[i], spots[i % spots.length], 'chapterBrood'));
      raid.poi[nest.id].active = true;
    }
    replaceRecycled(raid, local.members);
  }
  if (!local.members) return frame('The roof spotter marked a street nest. Approach its edge to draw the brood out.', entry);
  const live = local.members.filter(m => !m.e.killed);
  if (!live.length) {
    Object.assign(raid.poi[nest.id], { used: true, active: false }); ctx.facts.nest = nest.id;
    raid.emit({ t: 'explode', x: nest.x, z: nest.z, r: 5, col: [0.54, 0.1, 0.31], shake: 0.2 });
    raid.relay('Relay: The street nest is spent. The signal is still there. That was a bud, not the root.', 'chapter');
    ctx.advance(); return EMPTY;
  }
  return frame(message('Break the brood around the street nest. {n} remaining.', { n: live.length }), live.find(s => !s.e.dead)?.e || entry);
}
function rimSpots(w, nest) {
  const result = [];
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12, x = nest.x + 7 * Math.cos(a), z = nest.z + 7 * Math.sin(a);
    if (w.reach[Math.floor(z) * w.size + Math.floor(x)] && w.floorAt(x, z) === 0 && w.circleFree(x, z, 1)) result.push({ x, z });
  }
  return result;
}
const reachableRim = (w, nest) => rimSpots(w, nest)[0];

export function restoreWorks(raid, ctx) {
  if (!raid.nest) raid.nest = initNest(raid, { chapter: true });
  const n = raid.nest;
  if (raid.world.pois[ctx.facts.nest]?.type === 'nest') raid.poi[ctx.facts.nest].used = true;
  if (!ctx.local.restored) {
    for (const s of n.sites) if (ctx.facts.bearings?.includes(s.id)) s.bearing = Math.atan2(n.gate.z - s.z, n.gate.x - s.x);
    n.fix = spindleFix(n.sites);
    if (ctx.facts.breach && !n.opened) openNest(raid, 'chapter');
    ctx.local.restored = true;
  }
  return n;
}
function bearings(raid, ctx) {
  const n = restoreWorks(raid, ctx), p = raid.player;
  if (n.fix) {
    const label = 'Focus the three spindles on the shell';
    return frame('Three bearings cross below the winding hall. Confirm the focus at the gate to break the shell.', n.threshold, {
      fieldAction: 'Confirm at the gate',
      offers: [{ ...n.threshold, r: 3, key: 'chapterFocus', mode: 'confirm', label, act: () => {
        if (ctx.step !== 8 || n.opened || !n.fix || !ground(raid) || distance(p, n.threshold) > 3) return;
        for (const s of n.sites) raid.emit({ t: 'beam', x: s.x, y: 1.3, z: s.z, x2: n.gate.x, y2: 2, z2: n.gate.z, col: [0.35, 0.85, 1], life: 0.42, w: 0.16, k: 3 });
        raid.emit({ t: 'explode', x: n.gate.x, z: n.gate.z, r: 5, col: [0.55, 0.83, 1], shake: 0.6 });
        openNest(raid, 'chapter'); ctx.facts.breach = true; ctx.advance();
      } }],
    });
  }
  const waiting = n.sites.filter(s => s.bearing === null);
  const here = waiting.find(s => ground(raid) && distance(p, s) <= 3);
  // Keep guidance stable away from a site, but permit every station to be read first.
  const target = here || waiting[0];
  const canScan = () => here && ctx.step === 8 && here.bearing === null && distance(p, here) <= 3 && ground(raid);
  return frame(message('Scan at {site} or another Null Spindle. {n}/3 bearings fixed; all three locate the shell.', { site: message(target.name), n: 3 - waiting.length }), target, {
    scanSubject: () => canScan() ? here.name : null,
    fieldAction: 'Scan the spindle',
    scan: () => {
      if (!canScan()) return false;
      here.bearing = Math.atan2(n.gate.z - here.z, n.gate.x - here.x);
      (ctx.facts.bearings ??= []).push(here.id); n.fix = spindleFix(n.sites);
      raid.relay(message('{site}: bearing {deg} degrees. {n}/3 lines received.', { site: message(here.name), deg: (Math.round(here.bearing * 180 / Math.PI) + 450) % 360, n: ctx.facts.bearings.length }), 'chapter');
      ctx.save(); return true;
    },
  });
}
function matron(raid, ctx) {
  const n = restoreWorks(raid, ctx), a = raid.world.boss;
  if (!raid.boss && !arenaOutside(a, raid.player.x, raid.player.z, 4) && ground(raid)) {
    startBoss(raid, 'works');
    const b = raid.boss;
    // Commit on the lethal hit, before another attack, death or exit can settle this raid.
    // A phase-one retreat retires the old body without killing it.
    b.e.onKilled = () => {
      if (raid.over || ctx.step !== 9 || raid.boss !== b) return;
      clearLoom(raid, b); b.active = false; raid.bossArena.sealed = false;
      raid.banner('MATRON DOWN', 'Chapter 1 complete', '#9fe8ff');
      ctx.facts.matron = true; ctx.advance();
    };
  }
  const b = raid.boss;
  return frame(b ? 'Silence the strong signal. Break the cysts when the unfinished Matron burrows.' : 'Enter the breached winding hall. The unfinished Matron can no longer hide.', b?.e || n.gate);
}
export function siegeFrame(raid, ctx, dt = 0) {
  if (ctx.step === 6) return roof(raid, ctx, dt);
  if (ctx.step === 7) return nestTask(raid, ctx);
  if (ctx.step === 8) return bearings(raid, ctx);
  if (ctx.step === 9) return matron(raid, ctx);
  return EMPTY;
}

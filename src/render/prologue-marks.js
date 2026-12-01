// What the prologue draws on its ground (DESIGN.md 7.11; ALLOC PR-F3). The prologue HUD is 2.7;
// this places its marks in the scene. Nothing is lettered.
// - A waypoint ring round each of the three trail posts (W1 to W3).
// - The signal point's range: once placed, a 4 m ring of light on the ground round it (2.5), so
//   "move closer" can be judged by eye.
// - The pad's four studs, lit in the extraction green, with a faint green rim, once the landing
//   zone is lit.
// The signal and the pad follow the prologue's set-piece events (H5: signalPlaced, lzLit). A
// script may also set raid.groundMarks = { waypoints: [bool, bool, bool], signal: { x, z } | null,
// pad: bool } to say outright which marks show. Teammate beacons and the case's strobe are
// drawn elsewhere (PR-A3, PR-F4).

import { terrainAt } from '../sim/terrain.js';
import { padStuds } from '../sim/prologue-world.js';

export const SIGNAL_RANGE = 4;
const WAYPOINT = [0.35, 0.82, 1.0], SIGNAL = [0.62, 0.95, 1.0], GREEN = [0.2, 1.0, 0.45];
const seen = new WeakMap();   // raid -> marks the set-piece events have turned on

// handleEvents hook: remember what a prologue event turns on.
export function noteGroundMark(raid, e) {
  if (!raid || e.t !== 'prologue') return;
  const m = seen.get(raid) || {};
  if (e.what === 'signalPlaced') m.signal = { x: e.x ?? raid.world.prologueData.signal.x, z: e.z ?? raid.world.prologueData.signal.z };
  if (e.what === 'lzLit') m.pad = true;
  seen.set(raid, m);
}

// What shows now: the script's word if it gave one, else all three posts and what the events lit.
export function groundMarks(raid) {
  const D = raid?.world?.prologueData;
  if (!D) return null;
  const m = seen.get(raid) || {}, own = raid.groundMarks || {};
  return {
    waypoints: own.waypoints ?? D.waypoints.map(() => true),
    signal: own.signal !== undefined ? own.signal : m.signal || null,
    pad: own.pad ?? !!m.pad,
  };
}

// Draw them (scene: the Scene, t: its clock).
export function drawGroundMarks(scene, raid, t) {
  const marks = groundMarks(raid);
  if (!marks) return;
  const w = raid.world, D = w.prologueData, keep = scene.by;
  const at = (x, z) => { scene.by = terrainAt(w, x, z); };
  D.waypoints.forEach((p, i) => {
    if (!marks.waypoints[i]) return;
    at(p.x, p.z);
    const k = 0.9 + 0.3 * Math.sin(t * 2.2 + i);
    scene.ring(p.x, p.z, 1.3, WAYPOINT, k, 0.9, 0.04);
    scene.glow(p.x, 1.3, p.z, 0.35, WAYPOINT, 0.5 * k);
  });
  if (marks.signal) {
    const { x, z } = marks.signal;
    at(x, z);
    scene.ring(x, z, SIGNAL_RANGE, SIGNAL, 0.8 + 0.15 * Math.sin(t * 1.6), 0.94, 0.06);
  }
  if (marks.pad) {
    const k = 1.1 + 0.4 * Math.sin(t * 2.5);
    for (const [x, z] of padStuds()) { at(x, z); scene.glow(x, 0.12, z, 0.7, GREEN, k); scene.ring(x, z, 0.3, GREEN, k * 1.5, 0.4, 0.4); }
    at(D.lz.x, D.lz.z);
    scene.ring(D.lz.x, D.lz.z, D.lz.r, GREEN, 0.5, 0.985, 0.02);
  }
  scene.by = keep;
}

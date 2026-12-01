// What Camera 2 and Camera 1 stage beyond the set pieces (t390u PR-F5; DESIGN 2.4, 2.10 decision 5,
// 7.7): the survivors and the pouncers at the two cabin sections, and the pulse of light down the
// Lantern's bearing. render/prologue-shots.js puts them on the raid (raid.prologuePuppets, the
// pulse on raid.prologueAircraft); render/prologue-props.js calls drawStaged beside the aircraft.
//
// The puppets belong to the cutscene, not to the raid: they are plain records drawn here, never in
// raid.enemies, so nothing kills, drops, counts or targets them. Long shots only, backlit by the
// wreck fire (decision 5): a survivor climbs out unarmed, a pouncer comes out of the dark, one
// pounce, and the body is pulled out of the light; the cut comes before anything resolves. No
// blood, no close-up.
import { MAT, SUB } from '../sim/emit.js';
import { terrainAt } from '../sim/terrain.js';
import { tailoredBody, WEAR } from './wardrobe.js';

const P = MAT.PLAIN, RUB = 9, ARM = 6;   // plain-material sub types, as scene.js names them
const SUIT = [0.07, 0.075, 0.085], DARK = [0.04, 0.042, 0.05], SHELL = [0.13, 0.14, 0.16];
const PULSE = [0.85, 0.95, 1.0];

export function drawStaged(sc, raid, t) {
  const air = raid.prologueAircraft, w = raid.world;
  if (air?.pulse) drawPulse(sc, air.pulse);
  const list = raid.prologuePuppets;
  if (!list) return;
  const keep = sc.by;
  for (const p of list) {
    sc.by = terrainAt(w, p.x, p.z);
    if (p.kind === 'skitter') drawUnlit(sc, () => sc.drawEnemy({ id: p.id, kind: 'skitter', x: p.x, z: p.z, face: p.face, animT: p.animT, moving: !!p.moving, leap: !!p.leap, state: 'puppet', hitFlash: 0, windupT: 0, scale: 1 }, t));
    else drawSurvivor(sc, p, t);
  }
  sc.by = keep;
}

// A pouncer is a shape against the fire (decision 5): the game's own skitter, with its emissive
// accents and its glows left out, so it reads as a silhouette and not as a lit, targetable enemy.
function drawUnlit(sc, draw) {
  const emit = sc.emit, glow = sc.glow, streak = sc.streak;
  sc.emit = (...a) => { a[13] = 0; return emit.apply(sc, a); };
  sc.glow = sc.streak = () => {};
  try { draw(); } finally { sc.emit = emit; sc.glow = glow; sc.streak = streak; }
}

// The line of light: it comes down from the sky along the Lantern's bearing to the aircraft.
function drawPulse(sc, L) {
  const d = L.dir, far = L.len, near = far * (1 - L.reach), k = L.k;
  const x0 = L.x + d[0] * far, y0 = L.y + d[1] * far, z0 = L.z + d[2] * far;
  const x1 = L.x + d[0] * near, y1 = L.y + d[1] * near, z1 = L.z + d[2] * near;
  sc.streak(x0, y0, z0, x1, y1, z1, 0.9, PULSE, 2.4 * k);
  sc.streak(x0, y0, z0, x1, y1, z1, 3.2, PULSE, 0.5 * k);
  if (L.reach >= 1) sc.glow(L.x, L.y, L.z, 14, PULSE, 3 * k);
}

// A survivor in a dark flight suit and helmet, no weapon. States: 'climb' (k 0..1, out of the torn
// end on hands and knees to standing), 'walk' (unsteady steps), 'down' (k 0..1, knocked flat),
// 'dragged' (on their back, pulled along).
function drawSurvivor(sc, p, t) {
  let y = 0, pitch = 0, crouch = 0.12, lean = 0.3, moving = 0, hr = null, hl = null, nod = 0.2;
  if (p.state === 'climb') {
    const k = p.k;
    y = -0.35 * (1 - k); pitch = 0.9 * (1 - k); crouch = 0.12 + 0.3 * (1 - k); lean = 0.3 + 0.4 * (1 - k);
    hr = [0.25, -0.55 + 0.3 * k, 0.45 - 0.2 * k]; hl = [-0.25, -0.55 + 0.3 * k, 0.45 - 0.2 * k];
  } else if (p.state === 'walk') {
    moving = 1; lean = 0.32 + 0.05 * Math.sin(t * 3.1);
  } else {
    const k = p.state === 'dragged' ? 1 : p.k;
    y = -0.3 * k * k; pitch = -1.45 * k; crouch = 0.1; lean = 0.1;
    hr = [0.35, 0.1 * k, 0.3]; hl = [-0.4, 0.25 * k, 0.15]; nod = -0.2;
  }
  sc.begin(p.x, p.z, p.face, y, pitch, 0, 0.1);
  const J = sc.rig({ s: 1, a: (p.u ?? t) * 6.5, m: moving, crouch, lean, stance: 0.25, hr, hl, nod });
  tailoredBody(sc, J, SUIT, SUIT, DARK, 0, 1.06, 0.7);
  for (let k = 0; k < 2; k++) {
    sc.blob(J.ft[k][0], J.ft[k][1] - 0.035, J.ft[k][2] + 0.07, 0.15, 0.17, 0.29, P, DARK, 0, RUB, WEAR.boot);
    sc.blob(J.ha[k][0], J.ha[k][1], J.ha[k][2], 0.09, 0.09, 0.11, P, DARK, 0, RUB);
  }
  const h = J.head;
  sc.blob(h[0], h[1] - 0.014, h[2], 0.2, 0.24, 0.22, P, [0.3, 0.22, 0.18], 0, SUB.FACE, WEAR.face);
  sc.blob(h[0], h[1] + 0.05, h[2] - 0.015, 0.25, 0.2, 0.28, P, SHELL, 0, ARM, WEAR.mantle);
  // The harness the remains are left with: two dark straps over the suit.
  const c = J.chest;
  sc.blob(0, c[1] - 0.05, c[2] + 0.12, 0.3, 0.32, 0.05, P, DARK, 0, RUB);
}

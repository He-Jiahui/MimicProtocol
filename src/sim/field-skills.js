// Field trial kits. All start values are tuning guesses. Device pulses and delayed
// shots never count as deliberate contact with a human-looking figure.
import { dist } from '../core/math.js';
import { CHEST, CLASSES } from './data.js';
import { CLASS_RESOURCE } from './skill-data.js';
import { aimDir, clampAim, landing, dodge } from './skill-movement.js';

const seam = CLASSES.seamwright.color, ink = CLASSES.surveyor.color;
const slow = (e, seconds) => { e.st.slowT = Math.max(e.st.slowT || 0, seconds); };
const point = (raid, p) => ({ x: p.x, z: p.z, fy: raid.bodyY(p) });
const inside = (raid, a, p, r) => raid.sameLevel(a, p) && dist(a.x, a.z, p.x, p.z) <= r;

function pinStitch(raid, x, z, share = 1, heel = false) {
  const m = raid.skillBuild.slots.m2.params, p = raid.player;
  const a = raid.addArea({ kind: 'stitch', x, z, r: m.radius, life: m.life, col: seam,
    salvage: share === 1, armed: !heel, onPulse: (a) => { if (!inside(raid, a, p, a.r)) a.armed = true; },
    onTick: () => {
      if (!a.armed || a.spent) return;
      a.spent = true; a.life = a.t;
      raid.forRadius(x, z, a.r, (e) => {
        if (!raid.isTarget(e)) return;
        slow(e, m.slow); raid.playerHit(e, share * m.damage, 'skill', { m2: true, fx: x, fz: z });
      });
      raid.emit({ t: 'explode', x, z, r: a.r, col: seam, shake: 0.04 });
      raid.sfx('pop', x, z); raid.payoff('stitch');
    },
  });
  raid.sfx('deploy', x, z);
}

function ferruleDriver(raid, p, _input, m) {
  const [dx, dz] = aimDir(p); p.cd.m1 = m.interval;
  raid.fireBullet(p.x, p.z, dx, dz, { kind: 'pin', dmg: m.damage, range: m.range, speed: m.speed, col: seam,
    onHit: (e, valid) => {
      if (!valid) return;
      if (raid.skillBuild.rules.spillSpool && p.ferrules >= CLASS_RESOURCE.seamwright.max) { p.ferrules--; pinStitch(raid, e.x, e.z); }
      else raid.resourceTick(1);
    } });
  raid.sfx('shot'); raid.noise(p.x, p.z, 9);
}
function treadStitch(raid, p, input, m) {
  if (!raid.copying && !p.ferrules) return false;
  const heel = raid.skillBuild.rules.heelPlate;
  const [x, z] = heel ? [p.x, p.z] : landing(raid, p, ...clampAim(p, input, m.range));
  if (!raid.world.circleFree(x, z, 0.25)) return false;
  if (!raid.copying) p.ferrules--;
  pinStitch(raid, x, z, raid.powerMul, heel); raid.setCd('m2', m.cd);
}
const stitches = (raid) => raid.areas.filter((a) => a.kind === 'stitch' && !a.spent && a.t < a.life);
const fold = (a) => { a.spent = true; a.life = a.t; };
function heelFold(raid, p, input, m) {
  const trail = raid.skillBuild.rules.trailSeam;
  if (trail && p.ferrules) { p.ferrules--; pinStitch(raid, p.x, p.z); }
  dodge(raid, input, m, () => {
    if (trail || p.ferrules >= CLASS_RESOURCE.seamwright.max) return;
    const found = stitches(raid).find((a) => a.salvage && inside(raid, a, p, m.pickup));
    if (found) { fold(found); p.ferrules++; raid.sfx('pickup'); }
  });
}
function shelterHem(raid, p, _input, m) {
  const shelter = (x, z, follow) => raid.addArea({ kind: 'shelter', x, z, follow, r: m.radius, life: m.life, col: seam,
    onPulse: (a) => { if (!p.dead && inside(raid, a, p, a.r)) raid.grantShield(m.shield, m.shieldTime); },
    onTick: (e) => slow(e, m.slow) });
  const walking = raid.skillBuild.rules.walkingHem;
  shelter(p.x, p.z, walking ? p : null);
  if (!walking) for (const a of stitches(raid)) { fold(a); shelter(a.x, a.z, null); }
  raid.sfx('ult'); raid.setCd('r', m.cd);
}

// Log the firing position, not where the player stood when the dart landed.
function indexStylus(raid, p, input, m) {
  const from = point(raid, p), [dx, dz] = aimDir(p), y = from.fy + CHEST;
  const line = raid.lineOfFire(from.x, from.z, y);
  const dart = { kind: 'stylus', col: ink, range: m.range, speed: m.speed, dmg: m.damage };
  p.cd.m1 = m.interval;
  raid.fireBullet(from.x, from.z, dx, dz, { ...dart, y, line, onHit: (e, valid) => {
    if (!valid || p.bearings >= CLASS_RESOURCE.surveyor.max) return;
    const last = p.lastReading;
    if (!last || (raid.skillBuild.rules.subjectLedger ? last.id !== e.id : dist(last.x, last.z, from.x, from.z) >= m.baseline)) {
      p.lastReading = { ...from, id: e.id }; raid.resourceTick(1);
    }
  } });
  const post = p.sightPost;
  if (post && post.t < post.life) {
    const converging = raid.skillBuild.rules.converge, a = converging ? Math.atan2(input.aimZ - post.z, input.aimX - post.x) : p.face;
    raid.fireBullet(post.x, post.z, Math.cos(a), Math.sin(a), { ...dart, y: post.fy + CHEST, line: converging ? undefined : line,
      aimed: false, dmg: m.damage * raid.skillBuild.slots.r.params.echo });
  }
  raid.sfx('shot'); raid.noise(p.x, p.z, 12);
}
function offsetTrain(raid, p, _input, m) {
  const from = point(raid, p), [dx, dz] = aimDir(p), fixed = raid.skillBuild.rules.fixedIndex;
  const copy = raid.copying, share = raid.powerMul, line = raid.lineOfFire(from.x, from.z, from.fy + CHEST);
  const count = copy ? (p.lastTrain || 0) : p.bearings;
  if (!copy) { p.lastTrain = count; p.bearings = 0; }
  const fire = (first) => {
    if (p.dead || p.hidden || raid.over) return;
    const origin = fixed ? from : p;
    raid.fireBullet(origin.x, origin.z, dx, dz, { kind: 'indexRound', y: raid.bodyY(origin) + CHEST, line, type: 'skill', m2: true,
      col: ink, dmg: share * m.damage, range: m.range, speed: m.speed, aimed: first && !copy });
    raid.sfx('rail', origin.x, origin.z);
  };
  fire(true);
  for (let i = 1; i <= count; i++) raid.after(i * m.spacing, () => fire(false));
  raid.noise(p.x, p.z, 16); raid.setCd('m2', m.cd);
}
function tripodStep(raid, p, input, m) {
  const [dx, dz] = aimDir(p);
  dodge(raid, raid.skillBuild.rules.reverseScale ? { mx: -dx, mz: -dz } : input, m);
}
function splitBaseline(raid, p, _input, m) {
  p.sightPost = raid.addArea({ kind: 'sightpost', ...point(raid, p), r: 0.9, life: m.life, col: ink });
  raid.sfx('deploy'); raid.setCd('r', m.cd);
}
export const fieldSkills = { ferruleDriver, treadStitch, heelFold, shelterHem, indexStylus, offsetTrain, tripodStep, splitBaseline };

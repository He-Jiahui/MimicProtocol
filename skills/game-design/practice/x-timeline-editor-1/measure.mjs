// X-TIMELINE-EDITOR-1 probe. Reads the score library of any checkout and prints JSON.
// Usage: node measure.mjs <checkout root with node_modules>   (default: current directory)
// It imports game modules and calls pure functions. It writes nothing.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readdirSync, readFileSync } from 'node:fs';

const root = resolve(process.argv[2] || '.');
const load = path => import(pathToFileURL(resolve(root, path)));
const { scores, readEdit, pickupFrames } = await load('src/vfx/library.js');
const { sample, startOf, curve } = await load('src/vfx/score.js');
const { Transport } = await load('src/vfx/transport.js');
const all = Object.values(scores), tally = list => list.reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {});
const clips = all.flatMap(s => s.tracks.map(t => ({ s, t })));
const D = 'Dissipation', first = (s, channel) => s.tracks.find(t => t.channel === channel && t.phase === D);
const core = ['phase', 'channel', 'trigger', 'offset', 'length', 'easing', 'keys'];

const census = {
  scores: all.length, player: all.filter(s => s.template === 'A').length, clips: clips.length,
  clipsPerChannel: tally(clips.map(c => c.t.channel)),
  keysPerClip: tally(clips.map(c => c.t.keys.length)),
  easing: tally(clips.map(c => c.t.easing)),
  optionalFields: tally(clips.flatMap(c => Object.keys(c.t).filter(k => !core.includes(k)))),
  cueChannels: tally(clips.filter(c => c.t.cue).map(c => c.t.channel)),
  shakeClipsPerScore: tally(all.map(s => s.tracks.filter(t => t.channel === 'shake').length)),
  releaseBodyClipsPerScore: tally(all.map(s => s.tracks.filter(t => t.channel === 'body' && t.phase === D).length)),
  movementClips: { player: clips.filter(c => c.t.channel === 'movement' && c.s.template === 'A').length, hostile: clips.filter(c => c.t.channel === 'movement' && c.s.template === 'B').length },
};

// What the importer accepts. Each edit is applied to a clone and passed to readEdit.
const attempt = (id, change) => {
  const s = structuredClone(scores[id]); change(s);
  try { readEdit(scores[id], s); return 'accepted'; } catch (e) { return 'rejected: ' + e.message; }
};
const secondShake = (s, over) => { const t = first(s, 'shake'); s.tracks.push({ ...structuredClone(t), offset: t.offset + 12, ...over }); };
const lastBody = s => s.tracks.filter(t => t.channel === 'body').at(-1);
const validator = {
  overlapSameChannel: attempt('barrage', s => s.tracks.push({ ...lastBody(s) })),
  firstShakeMovedOneFrame: attempt('barrage', s => { first(s, 'shake').offset++; }),
  firstShakePeak7: attempt('barrage', s => { first(s, 'shake').keys[0][1] = 7; }),
  secondShakePeak11: attempt('barrage', s => secondShake(s, { keys: [[0, 11], [12, 0]] })),
  secondShakeTau9: attempt('barrage', s => secondShake(s, { tau: 9, keys: [[0, 3], [12, 0]] })),
  addedBodyPacket: attempt('barrage', s => { const t = lastBody(s); s.tracks.push({ ...structuredClone(t), offset: t.offset + 5, length: 3, keys: [[0, .2], [3, 0]] }); }),
  removedBodyPacket: attempt('barrage', s => { s.tracks.splice(s.tracks.indexOf(lastBody(s)), 1); }),
  cueOnBodyPacket: attempt('barrage', s => { lastBody(s).cue = s.sound; }),
  dustShorterThanLife: attempt('barrage', s => { const t = first(s, 'dust'); t.length = t.life - 1; t.keys = [[0, .5], [t.length, 0]]; }),
  moveRateWithoutScaleRate: attempt('barrage', s => { first(s, 'trail').moveRate = 1; }),
  thirdElementInKeys: attempt('barrage', s => { for (const t of s.tracks) t.keys = t.keys.map(k => [...k, 'nonsense']); }),
  unknownClipField: attempt('barrage', s => { s.tracks[0].nonsense = 1; }),
  unknownScoreField: attempt('barrage', s => { s.events = [{ type: 'spawn' }]; }),
  changedWind: attempt('barrage', s => { s.wind++; }),
};

// sample() itself does not guard overlap; the later clip in the array wins.
const overlapped = structuredClone(scores.burstRifle), b = first(overlapped, 'body');
overlapped.tracks.push({ ...b, keys: [[0, .1], [b.length, 0]] });
const at = startOf(overlapped, b);

// Transport delivery (bypassing validate): a cue in the wind-up is crossed only when the
// cast starts before it. A valid edit cannot hold such a cue; see windUpCueThroughReadEdit.
const heard = frame => {
  const s = structuredClone(scores.barrage), list = [], t = new Transport();
  s.tracks[0].cue = 'windup-cue'; t.start(s, {}, 4, frame); t.advance(2, c => list.push(c)); return list;
};
const crowd = new Transport(), crowdCues = [];
for (let i = 0; i < 33; i++) crowd.start(scores[i ? 'burstRifle' : 'barrage'], {});
crowd.advance(2, c => crowdCues.push(c));

const live = {
  samplerOnOverlap: { authored: sample(scores.burstRifle, at).channels.body, withLaterClip: sample(overlapped, at).channels.body },
  cueInWindUp: { castFromFrame0: heard(0), castFromWindMinus1: heard(scores.barrage.wind - 1) },
  thirtyThirdCastDropsOldestCue: !crowdCues.includes(scores.barrage.sound),
  playerWindUp: all.filter(s => s.template === 'A').map(s => ({ id: s.id, authored: s.wind, live: pickupFrames(s) })),
  expSegmentBeforeAndAtNextKey: [5.999, 6].map(a => curve({ keys: [[0, 4], [6, 2], [12, 0]], easing: 'exp', tau: 2.5 }, a)),
};
// A score named in an onVfxWarning call in src/sim is drawn from the real warning timer
// before its cast starts, so its wind-up is seen at authored speed (LiveScores.windups).
const simDir = resolve(root, 'src/sim'), warned = new Set();
for (const f of readdirSync(simDir)) if (f.endsWith('.js'))
  for (const m of readFileSync(resolve(simDir, f), 'utf8').matchAll(/onVfxWarning\?\.\('([^']+)'/g)) warned.add(m[1]);
for (const r of live.playerWindUp) r.warnedByTimer = warned.has(r.id);
live.playerWindUpShortened = live.playerWindUp.filter(r => r.live < r.authored).length;
live.playerWindUpShortenedWithoutTimer = live.playerWindUp.filter(r => r.live < r.authored && !r.warnedByTimer).map(r => r.id);
// readEdit refuses a cue anywhere except the contact (and a recorded voice lead).
live.windUpCueThroughReadEdit = attempt('barrage', s => { s.tracks[0].cue = s.sound; });
// An Anticipation shake on a player score is not checked by the release-shake rule.
validator.anticipationShakeOnPlayer12 = attempt('barrage', s => s.tracks.push({ phase: 'Anticipation', channel: 'shake', trigger: 'open', offset: 0, length: 12, easing: 'exp', tau: 2.2, keys: [[0, 12], [12, 0]] }));
census.glintWithoutLife = all.filter(s => s.tracks.some(t => t.channel === 'glint' && t.life === undefined)).map(s => s.id);
census.dustLife = Object.fromEntries(['A', 'B'].map(k => { const l = clips.filter(c => c.s.template === k && c.t.channel === 'dust').map(c => c.t.life); return [k, [Math.min(...l), Math.max(...l)]]; }));
census.trailLife = Object.fromEntries(['A', 'B'].map(k => { const l = clips.filter(c => c.s.template === k && c.t.channel === 'trail').map(c => c.t.life); return [k, l.length ? [Math.min(...l), Math.max(...l)] : null]; }));
console.log(JSON.stringify({ census, validator, live }, null, 1));

// Prologue raid mode and HUD composition (t390u PR-O1; DESIGN 2.2, 2.6, 2.7, 2.8, 2.10 decision 3;
// ALLOC contract H9 and the H2 ambient read). A prologue raid runs on the PR-F1 crash-site sheet
// with the Rifleman at 15% health and empty pockets, cannot kill the operator, creates nothing of
// the district mix, and composes its own HUD. Pause, pad and the frame loop treat it as a play
// state through one list (H9), and districts, the Annex and the range are unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateDistrict, generateWorld } from '../src/sim/world.js';
import { PROLOGUE_SEED } from '../src/sim/prologue-world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { ISSUED_MEDS } from '../src/sim/meds.js';
import { SLOTS } from '../src/sim/data.js';
import { starterItem } from '../src/sim/loot.js';
import { PracticeSession } from '../src/sim/practice.js';
import { makeTutorial } from '../src/sim/tutorial.js';
import { newProfile, saveProfile, loadProfile } from '../src/sim/profile.js';
import { PROLOGUE_MODE, PROLOGUE_START_HEALTH, prologueGear, prologueRaidOptions, makePrologueStub } from '../src/sim/prologue-mode.js';
import { HUD_MODES, MODE_IDS, GOVERNED, TEACH_KEYS, hudModeOf, applyHudMode, relayHold, padMapFor } from '../src/ui/hud-modes.js';
import { prologueCardHTML, pauseBriefHTML } from '../src/ui/mode-panels.js';
import { PLAY_STATES, isPlayState, leaveLabel, leaveAction } from '../src/ui/play-states.js';
import { ambientLevel } from '../src/ui/ambient-level.js';
import { escapeAction } from '../src/ui/escape.js';
import { PAD, PAD_PLAY } from '../src/ui/pad.js';
import { PENDING_KEYS } from '../src/ui/pending-keys.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const main = read('../src/main.js'), css = read('../src/ui/style.css'), hudSrc = read('../src/ui/hud.js'), raidSrc = read('../src/sim/raid.js');
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const sheet = generateWorld(PROLOGUE_SEED, { prologue: true });
const district = generateDistrict(1, 0), annex = generateWorld(1, { annex: true });
const prologue = (script = makePrologueStub()) => new Raid(prologueRaidOptions({ world: sheet, script }));
const idle = (r) => ({ mx: 0, mz: 0, aimX: r.player.x, aimZ: r.player.z - 5, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false });
// A body of main.js's game object: from the method's head to the next method at the same indent.
const method = (name) => { const i = main.indexOf(`\n  ${name}(`); assert.ok(i >= 0, name); const j = main.slice(i + 1).search(/\n  [a-zA-Z]+\(/); return main.slice(i, j < 0 ? undefined : i + 1 + j); };

// ---------- the start: the sheet, the Rifleman, 15% health, empty pockets ----------
test('a prologue raid starts on the PR-F1 sheet at the hatch, the Rifleman in starter gear', () => {
  const r = prologue(), p = r.player, w = r.world;
  assert.equal(r.mode, 'prologue');
  assert.ok(w.prologue && !w.annex, 'the crash-site sheet, not the Annex flag');
  assert.deepEqual([p.x, p.z], [sheet.prologueData.hatch.x, sheet.prologueData.hatch.z], 'insertion at the hatch');
  assert.equal(p.classId, 'rifleman');
  assert.equal(r.tier, 1);
  const eq = prologueGear();
  for (const s of SLOTS) assert.deepEqual(eq[s], starterItem(s), `${s}: starter item`);
});

test('the operator starts on 15% of max health with empty pockets: no issued medkits', () => {
  const r = prologue(), p = r.player;
  assert.equal(PROLOGUE_START_HEALTH, 0.15);
  assert.equal(p.hp, Math.floor(p.maxHp * 0.15));
  assert.ok(p.hp >= 1 && p.hp / p.maxHp <= 0.15 && p.hp / p.maxHp > 0.13, `${p.hp} of ${p.maxHp}`);
  assert.ok(p.pockets.length > 0 && p.pockets.every((k) => k === null), 'every pocket is empty');
  assert.equal(p.medkits, 0);
  assert.ok(!p.inv.some((it) => it.kind === 'med'), 'no medkit in the bag either');
  // The mode carries the start, so a prologue raid built without the helper starts the same way.
  const bare = new Raid({ world: sheet, mode: 'prologue' });
  assert.equal(bare.player.hp, Math.floor(bare.player.maxHp * 0.15));
  assert.ok(bare.player.pockets.every((k) => k === null));
});

test('initPack honours issuedMeds; every other mode still issues its two kits at full health', () => {
  assert.equal(ISSUED_MEDS, 2);
  const count = (r) => r.player.pockets.filter(Boolean).length;
  for (const r of [new Raid({ world: district }), new Raid({ world: annex, mode: 'tutorial', script: makeTutorial({ stage: 0 }) }), new PracticeSession().build(annex)]) {
    assert.equal(count(r), ISSUED_MEDS, r.mode);
    assert.equal(r.player.hp, r.player.maxHp, `${r.mode} starts full`);
  }
  assert.equal(count(new Raid({ world: district, issuedMeds: 0 })), 0, 'the option alone empties the pockets');
  assert.equal(count(new Raid({ world: district, issuedMeds: 1 })), 1);
});

// ---------- no death (decision 3) ----------
test('no hit can kill the operator: every hit is floored at 1 HP and the raid goes on', () => {
  const r = prologue(), p = r.player;
  assert.equal(r.noLethal, true);
  for (let i = 0; i < 20; i++) { p.iframes = 0; p.invuln = false; r.damagePlayer(9999, p.x + 1, p.z); }
  r.drain(9999);
  r.fall(40);
  assert.ok(p.hp >= 1, `hp ${p.hp}`);
  assert.ok(!p.dead && !r.over, 'no death, no end');
  // A pack of Husks at the operator's side for half a minute still cannot finish the job.
  const q = prologue(), o = q.player;
  for (let k = 0; k < 5; k++) q.spawnEnemy('walker', o.x + (k - 2) * 0.8, o.z - 1.5, { state: 'hunt' });
  for (let i = 0; i < 60 * 30; i++) { stepRaid(q, 1 / 60, idle(q)); q.events.length = 0; }
  assert.ok(q.hits > 0, 'they did land hits');
  assert.ok(o.hp >= 1 && !o.dead && !q.over);
  // Districts stay lethal; the Annex and the hall stay safe.
  assert.equal(new Raid({ world: district }).noLethal, false);
  assert.equal(new Raid({ world: annex, mode: 'tutorial', script: makeTutorial({ stage: 0 }) }).noLethal, true);
  assert.match(raidSrc, /this\.noLethal = mode === 'tutorial' \|\| mode === 'hub' \|\| mode === PROLOGUE_MODE;/);
});

// ---------- what is absent (DESIGN 2.2) ----------
test('nothing of the district mix exists: no comms, contracts, jobs, events, Clerk, nest or director', () => {
  const r = prologue();
  assert.equal(r.comms, null, 'no burst comms');
  assert.deepEqual(r.contracts, []);
  assert.equal(r.jobs.list.length, 0, 'no field jobs');
  assert.equal(r.evts.list.length, 0, 'no field events');
  assert.equal(r.clerk.on, false, 'no Margin Clerk');
  assert.equal(r.nest, null, 'no nest');
  assert.equal(r.mainline, null);
  assert.equal(r.enemies.length, 0);
  // Two minutes of the frame loop: the horde director, civilians, lurkers and Spindle Kites never arrive.
  for (let i = 0; i < 60 * 120; i++) { stepRaid(r, 1 / 60, idle(r)); r.events.length = 0; }
  assert.equal(r.enemies.length, 0, 'no wave, civilian, lurker or kite was created');
  assert.equal(r.waveN, 0, 'the director never ran a wave');
  assert.equal(r.nl, 0, 'no raid clock, so no curfew and no nightfall drift');
  assert.ok(!r.over);
  assert.equal(r.comms, null);
  assert.equal(r.jobs.list.length + r.evts.list.length, 0);
});

// ---------- the stub script ----------
test('the stub script keeps the makeTutorial interface, shows a banner and writes nothing', () => {
  const saved = [];
  const s = makePrologueStub({ stage: 3, checkpoint: (at) => saved.push(at) });
  for (const k of ['start', 'update', 'objective', 'onContainer', 'note']) assert.equal(typeof s[k], 'function', k);
  assert.equal(s.blockExtract, false);
  assert.equal(s.stage, 3);
  const r = prologue(s);
  assert.deepEqual(r.events.filter((e) => e.t === 'banner').map((e) => e.title), ['PROLOGUE']);
  for (let i = 0; i < 60; i++) stepRaid(r, 1 / 60, idle(r));
  assert.equal(s.objective(), null);
  assert.deepEqual(saved, [], 'no checkpoint from the stub');
});

test('the checkpoint field survives a save and a load (DESIGN 2.6)', () => {
  const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  const p = newProfile();
  p.tutorial.prologue = 4;
  saveProfile(storage, p);
  assert.equal(loadProfile(storage).tutorial.prologue, 4);
});

// ---------- HUD composition (DESIGN 2.7) ----------
test('prologue HUD: the lesson card and the Relay box; no board, route, map, clock, comm, zone, threat or credits', () => {
  assert.equal(hudModeOf(prologue()), 'prologue');
  assert.ok(MODE_IDS.includes('prologue'));
  const L = HUD_MODES.prologue, s = new Set(L.show);
  for (const id of ['actionBar', 'itemRow', 'lessonCard', 'relay']) assert.ok(s.has(id), `shown: ${id}`);
  for (const id of ['questPanel', 'routeChip', 'mapWrap', 'clockRow', 'nightBar', 'commChip', 'zoneChip', 'threat', 'credits', 'deployStrip', 'rangeCard', 'rangeTargets', 'rangeBar']) assert.ok(!s.has(id), `hidden: ${id}`);
  // Nothing else invites: no XP row, carry or load figures, boss bar, scan-mark hint, stall or hall plate.
  assert.deepEqual([...s].sort(), ['actionBar', 'camHint', 'itemRow', 'lessonCard', 'relay', 'scanMarkHint', 'touchMenu']);
  for (const id of [...L.show, ...L.emphasis]) assert.ok(GOVERNED.includes(id), id);
  assert.deepEqual(L.emphasis, ['lessonCard', 'relay']);
  assert.equal(L.objective, 'prologue');
  assert.equal(L.minimap, 'none');
  assert.ok(L.bag && !L.map, 'the bag opens; M opens nothing');
  assert.equal(L.relay.teach, true);
  assert.deepEqual([L.pause.brief, L.pause.radio, L.pause.range, L.pause.quit], ['prologue', 'open', false, 'Leave prologue']);
  assert.deepEqual(L.pause.notes, ['Leaving returns to the title. The prologue resumes from your last checkpoint.']);
  assert.ok(!PENDING_KEYS.includes(L.pause.notes[0]));
  assert.ok(!/\[M\]/.test(L.hint), 'the key hint does not advertise a map the prologue does not have');
  assert.ok(L.decision.length > 20);
  // The toasts, banner, prompt and edge arrows are not governed, so every mode keeps them.
  for (const id of ['toasts', 'banner', 'prompt']) assert.ok(!GOVERNED.includes(id), id);
  assert.match(hudSrc, /Edge arrows to tutorial markers that are off screen\.\s*if \(raid\.markers\)/);
  // Applied on a page: exactly the composition, and it differs from every other mode's.
  const els = new Map(GOVERNED.map((id) => [id, { attrs: new Set(), toggleAttribute(n, on) { if (on) this.attrs.add(n); else this.attrs.delete(n); } }]));
  const doc = { documentElement: { dataset: {} }, getElementById: (id) => els.get(id) || null }, root = { dataset: {} };
  assert.equal(applyHudMode(doc, root, 'prologue'), L);
  assert.equal(root.dataset.mode, 'prologue');
  assert.equal(doc.documentElement.dataset.hudMode, 'prologue');
  assert.deepEqual(GOVERNED.filter((id) => !els.get(id).attrs.has('data-mode-off')).sort(), [...L.show].sort());
  for (const m of MODE_IDS) if (m !== 'prologue') assert.notDeepEqual([...HUD_MODES[m].show].sort(), [...L.show].sort(), m);
  assert.match(css, /#hud\[data-mode="prologue"\]/);
  assert.match(css, /html\[data-hud-mode="prologue"\] #touchMap \{ display: none; \}/);
  assert.equal(padMapFor(L, PAD_PLAY).get(PAD.START), PAD_PLAY.get(PAD.START));
});

test('prologue lines teach: the prologue key gets the lesson hold in this mode', () => {
  assert.ok(TEACH_KEYS.has('prologue'));
  assert.deepEqual(relayHold(HUD_MODES.prologue, { key: 'prologue' }, 'short'), { seconds: 6, teach: true });
  assert.deepEqual(relayHold(HUD_MODES.prologue, { key: undefined }, 'short'), { seconds: 4, teach: false });
});

test('the lesson card and the pause brief read the script: PROLOGUE n/8 · title and the progress line', () => {
  const r = prologue();
  assert.equal(prologueCardHTML(r), '', 'the stub has no task, so no card');
  assert.equal(pauseBriefHTML(HUD_MODES.prologue, r), '');
  const s = { ...makePrologueStub(), objective: () => ({ index: 1, total: 8, title: 'Through the tree', progress: 'Press Shift to slide under the trunk.' }) };
  const q = prologue(s), h = prologueCardHTML(q);
  assert.match(text(h), /^PROLOGUE 2\/8 ▶ Through the tree Press Shift to slide under the trunk\.$/);
  assert.equal((h.match(/<i class="now">/g) || []).length, 1);
  assert.equal((h.match(/<i(?: class="[a-z]+")?>/g) || []).length, 8);
  assert.match(text(pauseBriefHTML(HUD_MODES.prologue, q)), /^PROLOGUE 2\/8 · Through the tree Press Shift/);
  assert.match(hudSrc, /L\?\.objective === 'prologue'\) this\.set\('lessonCard', 'html', prologueCardHTML\(raid, this\.touchMode\)\)/);
});

test('the scan effects run in the prologue (the signal point pulse, P-T2)', () => {
  assert.match(hudSrc, /raid\.mode === 'raid' \|\| raid\.mode === 'tutorial' \|\| raid\.mode === 'prologue'/);
});

// ---------- contract H9: play states ----------
test('H9: one PLAY_STATES list, used by pause, the pad and the frame loop', () => {
  assert.deepEqual([...PLAY_STATES], ['raid', 'tutorial', 'range', 'prologue']);
  for (const s of PLAY_STATES) assert.ok(isPlayState(s), s);
  for (const s of ['title', 'hub', 'debrief', 'boot']) assert.ok(!isPlayState(s), s);
  assert.ok(!/\[\s*'raid',\s*'tutorial',\s*'range'\s*\]/.test(main), 'no literal play-state list is left in main.js');
  assert.match(method('setPaused'), /if \(!isPlayState\(this\.state\) \|\| on === this\.paused\) return;/);
  assert.match(method('padInput'), /const playing = isPlayState\(this\.state\);/);
  assert.match(method('padInput'), /if \(f\.edges\.has\(PAD\.START\)\) \{\s*if \(playing && this\.raid && !this\.raid\.over\) this\.setPaused\(!this\.paused\);/, 'pad Start pauses');
  assert.match(method('tick'), /else if \(isPlayState\(this\.state\)\) \{/);
  // Esc pauses, P toggles, tab-away and a lost pointer lock pause.
  assert.equal(escapeAction({ state: 'prologue', paused: false }), 'pause');
  assert.equal(escapeAction({ state: 'prologue', paused: true }), 'resume');
  assert.match(method('tick'), /if \(input\.take\('KeyP'\) && !raid\.over\) this\.setPaused\(!this\.paused\);/);
  assert.match(main, /game\.input\.onInterrupt = game\.input\.onLockLost = \(\) => game\.setPaused\(true\);/);
});

test('H9: the way out says "Leave prologue", asks once more and returns to the title keeping the checkpoint', () => {
  assert.equal(leaveLabel('prologue'), 'Leave prologue');
  assert.deepEqual(['raid', 'tutorial', 'range'].map(leaveLabel), ['Abandon raid', 'Leave training', 'Leave range']);
  assert.deepEqual(PLAY_STATES.map(leaveAction), ['abandon', 'toTitle', 'leaveRange', 'toTitle']);
  assert.match(method('quitLabel'), /return this\.hud\?\.layout\?\.pause\.quit \|\| leaveLabel\(this\.state\);/);
  const quit = method('quit');
  assert.match(quit, /const how = leaveAction\(this\.state\);/);
  assert.match(quit, /if \(how === 'toTitle'\) \{ this\.toTitle\(\); return; \}/);
  assert.ok(!/tutorial|prologue'/.test(quit.replace(/\/\/.*$/gm, '')), 'no mode check is left in quit()');
  assert.ok(!/checkpoint|tutorial\.prologue\s*=/.test(quit.replace(/\/\/.*$/gm, '')), 'leaving does not touch the checkpoint');
  assert.match(main, /askOnce\(\$\('abandonBtn'\)/, 'the way out asks once more');
  // A prologue raid that ends writes no raid result. PR-O5: a finished one hands off through the
  // end card; any other end goes back to the title, keeping the checkpoint.
  assert.match(method('endRaid'), /if \(this\.state === 'prologue'\) \{ if \(this\.raid\.script\?\.ended\) this\.completePrologue\(\); else this\.toTitle\(\); return; \}/);
});

// ---------- startPrologue, lazy generation, camera, switches ----------
test('startPrologue builds the raid from the helper on a lazily generated sheet, at the district camera distance', () => {
  const sp = method('startPrologue');
  assert.match(sp, /startPrologue\(\{ stage = null, replay = false \} = \{\}\)/);
  assert.match(sp, /this\.prologueWorld \|\|= generateWorld\(PROLOGUE_SEED, \{ prologue: true \}\);/);
  assert.match(sp, /new Raid\(prologueRaidOptions\(\{ world: this\.prologueWorld, script, warning: this\.settings\.warning \}\)\)/);
  assert.match(sp, /makePrologue\(/);   // PR-O4 replaced the stub with the script
  assert.match(sp, /this\.state = 'prologue';\s*this\.begin\(raid, this\.prologueWorld\);/);
  // Risk R16: boot generates the city, the Annex and the hall, never the prologue sheet.
  const boot = main.slice(main.indexOf('async function start('), main.indexOf('export async function boot'));
  assert.ok(!/prologue: true/.test(boot), 'no prologue sheet at boot');
  assert.equal((main.match(/prologue: true/g) || []).length, 1, 'generated in one place');
  // The camera: begin() keeps the Annex's 30 for an annex world only; the sheet has no annex flag.
  assert.match(method('begin'), /c\.dist = world\.annex \? 30 : 36;/);
  assert.equal(sheet.annex, false);
  // Developer switches.
  assert.match(main, /else if \(params\.has\('prologue'\)\) \{ const s = params\.get\('prologue'\); game\.startPrologue\(s \? \{ stage: \/\^\\d\+\$\/\.test\(s\) \? Number\(s\) : s, replay: true \} : \{\}\); \}/);
  const opts = prologueRaidOptions({ world: sheet });
  assert.deepEqual([opts.seed, opts.classId, opts.tier, opts.mode, opts.issuedMeds, opts.startHealth], [1, 'rifleman', 1, PROLOGUE_MODE, 0, 0.15]);
});

// ---------- the ambient read (contract H2, optional until PR-F2) ----------
test('ambient sound reads the world look first, then the old Annex and nightfall rule', () => {
  assert.equal(ambientLevel(annex, 0.5), 0, 'the Annex keeps level zero');
  assert.equal(ambientLevel(district, 0.5), 0.8, 'a district rises with nightfall');
  // PR-F2 (H2) gives the sheet its look profile: the bed is on at look.nl. PR-O1 invents none; the
  // sheet without the profile still reads as a district.
  assert.equal(ambientLevel(sheet, 0), 0.6 + 0.4 * 0.9, 'the sheet with its H2 profile: on, at look.nl');
  assert.deepEqual({ ...sheet.look }, { nl: 0.9, rain: 0.4, mistMul: 2, ambient: true, skyline: 'north' }, 'the profile is PR-F2\'s');
  const looked = (look) => Object.assign(Object.create(sheet), { look });
  assert.equal(ambientLevel(looked({ ambient: 0.75 }), 0), 0.75);
  assert.equal(ambientLevel(looked({ ambient: true, nl: 0.9 }), 0), 0.6 + 0.4 * 0.9);
  assert.equal(ambientLevel(looked({ ambient: false }), 1), 0);
  assert.equal(ambientLevel(looked(undefined), 0), 0.6, 'the sheet without a look profile reads as a district');
  assert.equal(ambientLevel(prologue().world, 0), 0.6 + 0.4 * 0.9, 'a raid reads through its own overlay');
  assert.match(method('tick'), /this\.audio\.setAmbient\(ambientLevel\(raid\.world, raid\.nl\), scene\.frame\.shelter, scene\.frame\.indoors\);/);
});

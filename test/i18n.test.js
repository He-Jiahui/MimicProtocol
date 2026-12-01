import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { itemName, message, selectLanguage, setLanguage, t } from '../src/i18n/index.js';
import zhCN from '../src/i18n/zh-CN.js';
import { ASPECTS, CLASSES, ITEMS, SLOT_LABEL, SLOT_BASE, GEAR_NAMES, PACKS, DRONES, SELLABLES, RARITY, ZONES } from '../src/sim/data.js';
import { loadProfile, newProfile, saveProfile } from '../src/sim/profile.js';
import { CLASS_RESOURCE, CLASS_TREES, FIELD_PATTERNS, PLANNED_VARIANTS } from '../src/sim/skill-data.js';
import { CONTRACTS } from '../src/sim/contracts.js';
import { ENCOUNTERS } from '../src/sim/encounters.js';
import { JOB_NAMES, JOB_TERMS } from '../src/sim/jobs.js';
import { MALL } from '../src/sim/towers.js';
import { trainingContainerItem } from '../src/sim/tutorial.js';
import { treeReason } from '../src/sim/progress.js';

test('language selection prefers an explicit choice over the browser language', () => {
  assert.equal(selectLanguage('en', 'zh-CN'), 'en');
  assert.equal(selectLanguage('zh-CN', 'en-US'), 'zh-CN');
  assert.equal(selectLanguage(null, 'zh-SG'), 'zh-CN');
  assert.equal(selectLanguage('unsupported', 'fr-FR'), 'en');
});

test('dynamic messages translate nested names and fall back to English', () => {
  const contract = message('Contract ready: {contract} (pays on extraction)', { contract: message('Kill 2 elites') });
  try {
    setLanguage('zh-CN');
    assert.equal(t(contract), '合约已达成：击杀 2 名精英（撤离后结算）');
    assert.equal(t('Missing translation for {name}', { name: 'test' }), 'Missing translation for test');
    setLanguage('en');
    assert.equal(t(contract), 'Contract ready: Kill 2 elites (pays on extraction)');
  } finally {
    setLanguage('en');
  }
});

test('existing gear names localize without rewriting the saved profile', () => {
  const saved = new Map();
  const storage = { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved), removeItem: saved.delete.bind(saved) };
  const original = newProfile();
  const armor = { ...original.equipped.body, uid: 'legacy-armor', name: 'Resonant Weave Coat', rarity: 2, starter: false };
  original.stash.push(armor);
  saveProfile(storage, original);
  const loaded = loadProfile(storage);
  try {
    setLanguage('zh-CN');
    assert.equal(itemName(loaded.equipped.weapon), '制式卡宾枪');
    assert.equal(itemName(loaded.stash[0]), '共振织甲外套');
    assert.equal(itemName({ ...loaded.stash[0], unid: true }), '密封稀有装备', 'a sealed piece is named by its quality alone');
    setLanguage('en');
    assert.equal(itemName(loaded.stash[0]), 'Resonant Weave Coat');
    assert.deepEqual(loaded, original);
  } finally {
    setLanguage('en');
  }
});

test('the Chinese catalogue covers static controls and gameplay descriptions', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const keys = [...html.matchAll(/data-i18n(?:-aria)?="([^"]+)"/g)].map((match) => match[1]);
  const records = [
    ...Object.values(CLASSES).flatMap((record) => [record, ...record.skills]),
    ...Object.values(PLANNED_VARIANTS).flatMap(Object.values),
    ...Object.values(ITEMS),
    ...Object.values(ASPECTS),
  ];
  for (const record of records) keys.push(...[record.name, record.role, record.blurb, record.desc, record.tag].filter(Boolean));
  // Worn slots, their base stats and names, field packs, drones and salvage.
  keys.push(...Object.values(SLOT_LABEL), ...Object.values(SLOT_BASE).map((b) => b.label), ...Object.values(GEAR_NAMES).flat());
  keys.push(...Object.values(PACKS).map((d) => d.name), ...Object.values(DRONES).map((d) => d.name), ...SELLABLES.map((s) => s.name), ...RARITY.map((r) => r.name));
  // Class trees: branch and node names, their texts, and every refusal reason (doc 64, Package 7).
  for (const pattern of Object.values(FIELD_PATTERNS)) keys.push(pattern.name, pattern.desc);
  for (const branches of Object.values(CLASS_TREES)) for (const b of branches) keys.push(b.name, ...[b.enh, ...(b.pair || []), b.passive, ...(b.tactics || [])].filter(Boolean).flatMap((n) => [n.name, n.desc]));
  for (const code of ['unknown', 'rank', 'parent', 'exclusive', 'gate', 'points', 'other']) keys.push(treeReason('rifleman', { code, id: 'broadAperture', need: 'lingeringFire', other: 'crowdBurst', branch: 1 }).source);
  keys.push(...ZONES.flatMap(z => [z.name, z.name.toUpperCase(), z.label]), ...Object.values(MALL).flat(), trainingContainerItem(1).name);
  keys.push(...Object.values(CLASS_RESOURCE).map(r => r.label).filter(Boolean));
  keys.push(...Object.values(ENCOUNTERS).flatMap(e => [e.name, e.opening, e.title].filter(Boolean)));
  keys.push(...Object.values(CONTRACTS).flatMap(c => [c.title, c.task]), ...Object.values(JOB_NAMES), ...Object.values(JOB_TERMS).flat());
  // These exact Seamwright, Surveyor and Summoner descriptions ship in English pending the translation pass.
  // A supplied translation must pass the normal checks; unlisted missing entries still fail.
  const pendingEnglish = new Set([
    'Spend a charge to tack a trap at the cursor. After 0.8 s it fires on the hostiles inside: damage, 1.2 s of paralysis and a slow. It holds 12 s after firing, or 30 s unfired. Up to 12 traps share live lines with every trap within 20 m. Your traps leave wreckage.',
    'Summon a double for 20 s. It draws fire without taking damage, copies your thrust, trap and dash, and fights on its own. Each piece of wreckage carried or collected adds 1.5 s and a trap. Its traps leave no wreckage.',
    'Traps fire 0.3 s after they land instead of 0.8 s, but hold only 6 s after firing.',
    'Spend one trap charge as you dash to gain a piece of wreckage.',
    'Instead of setting its own idle trap, your double drags a live line from the newest trap. It still copies Fuse Tack and places traps from wreckage.',
    'Mark hostiles with seeking darts. Detonate the marks to earn death marks, then plant a stake that spends them to pull and burn nearby enemies.',
    'Detonate each mark after 0.5 s. The 10 m blast damages, stuns and slows hostiles. Gain one death mark per explosion, plus one for each hostile killed in its break window. Each such kill takes 3 s off Datum Stake.',
    'Plant a stake here for 15 s. It automatically spends each available death mark to tether another hostile within 40 m. Tethers draw enemies inward and burn them; stronger enemies resist the pull. A tethered death refunds its mark and triggers a break.',
    'Spend 40 Reserve Power to post a gun for 42 s. Aim at a gun to rebuild it; at capacity, replace the oldest. Each gun turns its 100° fan toward the largest group of visible enemies and fires. A sweep that hits restores Radio; guns also transmit Radio nearby.',
    'Aim at occupied ground to spend 30 Radio: hit for 84 within 7 m and call five bombers for 9 s. The wing then bombs random ground within 40 m every 0.75 s at no Radio cost. Every 1.2 s, a grenade can designate a 56-damage bomb for 20 Radio. Each designated pass returns 12 Reserve Power.',
  ]);
  try {
    setLanguage('zh-CN');
    for (const key of keys) {
      if (pendingEnglish.has(key) && !Object.hasOwn(zhCN, key)) assert.equal(t(key), key);
      else assertTranslation(key);
    }
  } finally { setLanguage('en'); }
});

// Keys under the catalogue's "TODO(codex): translate" block wait for the translation pass: they
// must be present, and may repeat the English, only there.
const catalogue = readFileSync(new URL('../src/i18n/zh-CN.js', import.meta.url), 'utf8');
const PENDING = new Set([...(catalogue.split('// TODO(codex): translate')[1] || '').matchAll(/^\s*'((?:\\'|[^'\\])*)':/gm)].map((m) => m[1].replaceAll("\\'", "'")));
// English keys added by the press-E interaction change (t298u item 10). The Simplified Chinese
// pass comes later; until a key has an entry it must fall back to its English source text.
// Once the catalogue has an entry, the normal checks apply to it.
const PENDING_TRANSLATION = new Set([
  'Press again to confirm: {action}', 'Return to resume: {action}', 'Wait', 'Use',
  'W/S: drive or reverse. A/D: steer. Press E to get out.', 'Move stick: up/down to drive or reverse, left/right to steer. Tap Use to get out.',
  'Jammed shutter: press E to force it (loud)',
  'Relay: Press E to search. Open all three containers. Locked ones take longer.', 'Relay: Tap Use to search all three containers.',
  'Relay: Good. Stand in the green ring and press E once. Stay inside for six seconds.', 'Relay: Stand in the green ring and tap Use once. Stay inside for six seconds.',
  'Press E in the green ring, then stay inside', 'Tap Use in the green ring, then stay inside',
]);

test('press-E interaction keys fall back to English until the translation pass', { todo: 'Simplified Chinese entries for the t298u item 10 keys' }, () => {
  try {
    setLanguage('zh-CN');
    for (const key of PENDING_TRANSLATION) if (!Object.hasOwn(zhCN, key)) assert.equal(t(key), key);
    assert.equal(t(message('Press again to confirm: {action}', { action: message('Signal Shrine: pay 25% health for an item') })),
      `Press again to confirm: ${zhCN['Signal Shrine: pay 25% health for an item']}`, 'the named action is still translated');
  } finally {
    setLanguage('en');
  }
  const missing = [...PENDING_TRANSLATION].filter((key) => !Object.hasOwn(zhCN, key));
  assert.ok(missing.length > 0, missing.join(' | '));
});

function assertTranslation(key) {
  if (PENDING_TRANSLATION.has(key) && !Object.hasOwn(zhCN, key)) return;
  assert.ok(Object.hasOwn(zhCN, key) && zhCN[key].trim(), `Missing translation: ${key}`);
  if (PENDING.has(key)) { assert.equal(zhCN[key], key, `Pending key carries its English: ${key}`); return; }
  assert.notEqual(zhCN[key].trim(), key.trim(), `Untranslated English: ${key}`);
}


test('door, container and route text has Chinese entries', () => {
  const keys = new Set(['Locked door', 'No surveyed way through', 'Nothing but stale biscuits', 'Nothing worth taking', 'north', 'south', 'west', 'east', 'shop', 'bar', 'office', 'flat',
    'FOLLOW A ROUTE', 'G next · X clear', 'No route', 'Route: {name}', 'Route cleared', 'here', '{m} m on foot']);
  for (const file of ['doors', 'containers', 'route']) {
    const src = readFileSync(new URL(`../src/sim/${file}.js`, import.meta.url), 'utf8');
    for (const re of [/message\('([^']+)'/g, /toast\('([^']+)'/g, /label(?::| =) '([^']+)'/g, /lockLabel: '([^']+)'/g, /return '([^']+)'/g]) for (const m of src.matchAll(re)) keys.add(m[1]);
  }
  assert.ok(keys.size > 40);
  for (const key of keys) assertTranslation(key);
});

test('literal messages have translations or the scheduled English fallback', () => {
  const root = new URL('../src/', import.meta.url);
  const keys = new Set();
  for (const file of readdirSync(root, { recursive: true })) {
    if (!file.endsWith('.js') || /^i18n[\\/]/.test(file)) continue;
    const src = readFileSync(new URL(file, root), 'utf8');
    // Only the first argument is a message key. A control hint and a banner can have two.
    for (const m of src.matchAll(/\b(?:t|upper|message|stage|stream|readFiles|relay|countdown)\(\s*'((?:\\'|[^'\\])*)'/g)) keys.add(m[1].replaceAll("\\'", "'"));
    for (const m of src.matchAll(/\b(?:controlHint|banner)\(\s*'((?:\\'|[^'\\])*)'(?:,\s*'((?:\\'|[^'\\])*)')?/g)) {
      for (const key of m.slice(1).filter(Boolean)) keys.add(key.replaceAll("\\'", "'"));
    }
    if (/^sim[\\/]/.test(file)) for (const m of src.matchAll(/\.toast\('((?:\\'|[^'\\])*)'/g)) keys.add(m[1].replaceAll("\\'", "'"));
  }
  // t298u ships in English first. Once translated, these keys use the usual checks too.
  const pendingEnglish = [
    // English-first lesson receipts, input hints and range controls (t359u). Exact keys only.
    'Practice range', 'First deployment', 'Clearance granted', 'RESTART TRAINING', 'Uninsured', 'Strength', 'Start / refresh',
    'Apply to start a fresh group. Chest picks survive refresh and respawn; leaving clears them.',
    'Menu: setup / refresh · Use the chest beside spawn', '{count}/3 packed',
    'Relay: Search a container with E. Press E again on Take to pack the find. Bring back all three.',
    'Relay: Tap Use to search, then Use on Take to pack the find. Bring back all three.',
    'Relay: Contact identified. Hack the marked terminal for clearance.',
    'Relay: {exit} is clear. Follow the route to leave, or stay and explore.', '{permission} · {timetable}',
    'Complete · reward secured at debrief', 'Extract to bank partial progress',
    'Replace this line only. Possible replacements:', 'Enter selects or places. Arrow keys move. Esc cancels.',
    'Nav autodrive', 'Vehicle HP', 'On', 'Off',
    'Autodrive stopped: vehicle path blocked.', 'Select a reachable nav route to autodrive.',
    'Auto-sort', 'Ready a packed medkit in a pocket. Using a kit reloads from the bag.',
    'Unknown equipment slot', // t328u: the original slot cannot be recovered.
    // t361u: mainline lessons, the handoff to normal traffic and the lift's mode choice.
    'NORMAL TRAFFIC', 'Lesson done. Normal traffic returns in {s} s.', 'LESSON · reinforcements held · {alive} hostile',
    'MAINLINE {n}/{total}', 'MODE', 'Beat {n}/{total} · {name}', 'Opens after the first deployment',
    // t367u: paced lesson cards by teaching stage, the second-device prompts, the friendlier
    // handoff, field notes, the debrief's beat transition and the lift's mode copy and notice.
    'Next lesson: {name}',
    'The {name} lesson did not pay this time. It runs again on your next mainline deployment.',
    'Lesson learned: {name}. You found the second one on your own.', 'Lesson learned: {name}.',
    'First deployment complete. Free exploration is now open on the Deployment Lift.',
    'Mainline complete. Every deployment is free exploration from here.', 'Next lesson ({n}/{total}): {name}. {stage}',
    'Relay: {name} marked at {ref}. Follow the route when you are ready.',
    'Relay: New lesson: {name}. Step out into the street and Command drops a crate near you. {terms}',
    'Relay: New lesson: {name}. {builds} {terms}', 'Relay: New lesson: {name}. {terms}',
    'Command keeps the district quiet a little longer.',
    'A second crate comes down soon, with no route this time. See if you can reach it.',
    'Another {name} is out there with no marker. See if you can spot it.', 'Relay: Well done. The {name} paid: {payoff} {next}',
    'Relay: That one got away. No harm done: Command has set the {name} up again.',
    'No matter: you will meet the {name} again out there.', 'That is the lesson.',
    'Relay: {lead} Normal traffic is back: events, jobs and calls are live. Extract once you are cleared, or keep exploring.',
    'Relay: You spotted that one yourself. Lesson learned.', 'Relay: Still looking? The other {name} is around {ref}.',
    'Relay: Field note, {name}: {terms}', 'Second {name} found. Normal traffic returns once it settles.',
    'Optional: find another {name} on your own. Normal traffic returns in {s} s.',
    'Step out of the Shelter into the street. Command drops the crate near you.', '{action} You earn: {payoff}',
    'Lesson over. Events, field jobs and burst calls are back.', 'All lessons done',
    'Everything in the district is live from the start: no lesson, no markers. The mainline waits at the {name} whenever you want it.',
    'You have finished the mainline. Everything in the district is live from the start.', 'You earn: {payoff}',
    'The rest of the district stays quiet until you have the lesson.', 'NEW · MAINLINE',
    'Your save carries over. The mainline is a short run of lessons, one district event per deployment, starting with the Supply Drop. Know the district already? Pick Free exploration; you can switch back here any time.',
    'Everything live, no lessons', 'Other events, field jobs and burst calls wait until this lesson is done.',
    'Guided: a gentle first try, and Relay helps you find the second one.',
    'Builds on the {prev}. Relay tells you a second one is out there; finding it is up to you.',
    'Builds on the {prev}, closer to full terms. The second one is yours to spot.',
    'Like holding the crate, but you choose when the fight starts.',
    'Like the siren, you buy a reward with danger, but this cost lands the moment you touch it.',
    'Like the shrine, you pay for the item, but this cost stays with you until you extract.',
    'On standby: Command switches it on after the lesson', 'You have finished the mainline. Free exploration is always open.',
    'Stand by the crate for 30 s while an escort converges. Two medkits and one item of two.',
    'Sound it and hold within 30 m through three waves. The cache pays one item of three.',
    'The horde moves up 15 s and three answer at once. Choose one item of three.',
    'Take one of three curses until extraction. Two sealed pieces and a Prototype choice.',
    // t299u item 14 (the Deployment Lift's steps and the Threat Console's record), ported in t304u.
    'BACK', 'NEXT', 'QUICK BUY', 'BAG BAR', 'Nothing missing', '{count} lifted', 'ALL DEPLOYMENTS', 'DEPLOYMENT #{n}',
    'Each sheet is a schematic: streets are laid out fresh every raid; the named places are always there.',
    'Every purchase goes to the warehouse as an item, the same as at the COUNTER.',
    'Each deployment wears worn pieces; dying wears them more. Repair here or at the Armory.',
    'The Threat Console keeps the record only. Every deployment step is on the Deployment Lift in the north wall.',
    'No deployment on record yet.',
    'Relay: "The hall is yours. Armory and Lab on the west wall, Quartermaster and Barracks on the east. The Threat Console keeps the deployment record; the lift sets your route and takes you up."'];
  try {
    setLanguage('zh-CN');
    for (const key of new Set([...keys, ...pendingEnglish])) {
      if (pendingEnglish.includes(key) && !Object.hasOwn(zhCN, key)) assert.equal(t(key), key);
      else assertTranslation(key);
    }
  } finally { setLanguage('en'); }
});

test('indirect prompts, map labels, encounter hints and startup help have Chinese entries', () => {
  // These keys reach the display through conditional expressions or intermediate records.
  const keys = [
    'Lift', 'Named place', 'Roof Beacon', 'Tower floors', 'Underground entrance', 'Your pin',
    'Ride express lift to +{m} m', 'Ride express lift to the street', 'Ride lift to the street',
    '{name}: return lift to visited floors', '{name}: return lift to the street',
    'Stop taxi', 'Stop car', '[arrows] look around the car', 'Stack mark',
    'Trace complete: an impostor in uniform', 'Trace complete: the soldier is human',
    'Confirm the signal', 'Recover the packet', 'Deliver the packet', 'Command: burst complete. Copy received.',
    'Command: burst timed out. No penalty.', 'Command burst: confirm the marked signal in {ref}.',
    'Command burst: recover the packet in {ref}, then deliver it.', 'Command: packet recovered. Hand it off at the mark in {ref}.',
    'click to follow', 'click to follow, right-click to remove', 'tap to follow', '{m} m along guide',
    'No open ground there for a pin', 'Tap a marker to follow it. Tap open ground to drop a pin.',
    'Click a marker to follow it. Click open ground to drop a pin; right-click a pin to remove it.',
    'Lair gate and fittings', 'Marked Host', 'Passage', 'Broker', 'Contract complete: {title}.',
    'Float Box', 'Set the float box on the desk', 'The float box is on the desk', 'The desk lost its standby power',
    'Sound the roof beacon (wakes the Finial Regent)', 'The beacon is already sounding', 'The Regent settles back onto its roost.',
    'Shrikes dive where their shadow grows. Keep moving between its slams.', 'Three slams in a line. The downdraft rings come faster.',
    'FIRST DISTRICT', 'FAR BANK', "Command's draw", 'ITINERARY', 'The far bank must be a different district',
    'Not a loan', 'Terms do not match', 'One draw per raid', 'Cash is still owed', 'Not enough Cash in the bank',
    'HUD scan effects', 'WRECKAGE x{count}', 'Skill', 'Scan',
    'Open the demo over trusted HTTPS. For local Wi-Fi, run npm run dev:lan on the host and open its HTTPS address on the phone. Plain HTTP on a LAN address cannot enable WebGPU.',
    'Open the HTTPS page directly in an updated browser. This browser or embedded viewer does not provide the WebGPU API.',
    'The browser could not supply a core or compatibility adapter. Check for OS and browser updates, or try a device with WebGPU support.',
    'The browser found a GPU but could not start it. Reload the page or try another WebGPU device.',
    'The WebGPU renderer could not start on this device.',
    'This browser does not expose WebGPU.',
    'This browser could not create a WebGPU canvas.',
  ];
  for (const key of keys) assertTranslation(key);
});

test('catalogue values retain the source placeholders', () => {
  const tokens = text => (text.match(/\{\w+\}|%s/g) || []).sort();
  for (const [key, value] of Object.entries(zhCN)) {
    assertTranslation(key);
    // Chinese counters do not need the optional English plural suffix.
    const expected = tokens(key).filter(token => token !== '{plural}' || value.includes(token));
    assert.deepEqual(tokens(value), expected, key);
  }
});

// These new receipts can combine untranslated teaching copy with already-translated world facts.
test('English-first receipts keep the actual exit, train timetable, pack count and input scheme in either locale', async () => {
  const {inputHint} = await import('../src/ui/map-quests.js');
  const {makeTutorial} = await import('../src/sim/tutorial.js');
  const search = makeTutorial().stages[1].line;
  for (const locale of ['en','zh-CN']) {
    try {
      setLanguage(locale);
      assert.match(inputHint(search,false), /E again on Take/); assert.match(inputHint(search,true), /Use on Take/);
      assert.equal(t('{count}/3 packed',{count:2}), '2/3 packed');
      const exit=message('Shelter Gate');
      assert.ok(t('Relay: {exit} is clear. Follow the route to leave, or stay and explore.',{exit}).includes(t(exit)));
      const timetable=message('Train at the platform for {time}',{time:'0:01'});
      const permission=message('Locked: hack an Intel Terminal or finish a field contract');
      assert.equal(t('{permission} · {timetable}',{permission,timetable}), `${t(permission)} · ${t(timetable)}`);
    } finally {setLanguage('en');}
  }
});

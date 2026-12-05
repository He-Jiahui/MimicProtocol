import { BARRACKS_COPY, SHORT_COPY_KEYS } from '../src/ui/pending-keys.js';
import { ADVANCED, STOCK } from '../src/sim/accessory-data.js';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { itemName, message, selectLanguage, setLanguage, t } from '../src/i18n/index.js';
import zhCN from '../src/i18n/zh-CN.js';
import { ASPECTS, CLASSES, ITEMS, SLOT_LABEL, SLOT_BASE, GEAR_NAMES, PACKS, DRONES, SELLABLES, RARITY, ZONES } from '../src/sim/data.js';
import { loadProfile, newProfile, saveProfile } from '../src/sim/profile.js';
import { CLASS_RESOURCE, CLASS_TREES, FIELD_PATTERNS, PLANNED_VARIANTS } from '../src/sim/skill-data.js';
import { BEATS, CLOSE, RETURN, chapterRoofOrder } from '../src/sim/chapter-track.js';
import { STREET_COPY, wardSurveyLine } from '../src/sim/chapter-streets.js';
import { FIRST_BEAT, MAINLINE_BEATS, STAGES } from '../src/sim/mainline-track.js';
import { EVENT_NAMES, EVENT_TERMS, LESSON_TERMS, LESSON_TERMS_STEPPED } from '../src/sim/events.js';
import { LIFT_TABS, LIFT_SUBS } from '../src/ui/elevator.js';
import { Raid } from '../src/sim/raid.js';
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

test('queued cargo prompts translate rolled names in the language used to read them', () => {
  const item = { kind: 'pack', name: 'Resonant Field Pack' };
  const prompt = message('No room in the pack: {item} left on the floor', { item: Raid.prototype.cargoName(item) });
  try {
    setLanguage('zh-CN');
    const name = zhCN['{prefix} {item}'].replace('{prefix}', zhCN.Resonant).replace('{item}', zhCN['Field Pack']);
    assert.equal(t(prompt), zhCN[prompt.source].replace('{item}', name));
    assert.equal(itemName({ ...trainingContainerItem(1), unid: false }), zhCN['Resonant Carapace']);
    setLanguage('en');
    assert.equal(t(prompt), 'No room in the pack: Resonant Field Pack left on the floor');
  } finally { setLanguage('en'); }
});

test('the Chinese catalogue covers static controls and gameplay descriptions', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const keys = [...html.matchAll(/data-i18n(?:-aria|-title)?="([^"]+)"/g)].map((match) => match[1]);
  const records = [
    ...Object.values(CLASSES).flatMap((record) => [record, ...record.skills]),
    ...Object.values(PLANNED_VARIANTS).flatMap(Object.values),
    ...Object.values(ASPECTS),
  ];
  for (const record of records) keys.push(...[record.name, record.role, record.blurb, record.desc, record.tag].filter(Boolean));
  // Accessory descriptions (including conditional lines) belong to the literal-message gate.
  for (const piece of [...Object.values(ITEMS), ...Object.values(ADVANCED), ...Object.values(STOCK)])
    keys.push(...[piece.name, piece.tag].filter(Boolean));
  // Worn slots, their base stats and names, field packs, drones and salvage.
  keys.push(...Object.values(SLOT_LABEL), ...Object.values(SLOT_BASE).map((b) => b.label), ...Object.values(GEAR_NAMES).flat());
  keys.push(...Object.values(PACKS).map((d) => d.name), ...Object.values(DRONES).map((d) => d.name), ...SELLABLES.map((s) => s.name), ...RARITY.map((r) => r.name));
  // Class trees: branch and node names and their texts (doc 64, Package 7).
  for (const pattern of Object.values(FIELD_PATTERNS)) keys.push(pattern.name, pattern.desc);
  for (const branches of Object.values(CLASS_TREES)) for (const b of branches) keys.push(b.name, ...[b.enh, ...(b.pair || []), b.passive, ...(b.tactics || [])].filter(Boolean).flatMap((n) => [n.name, n.desc]));
  keys.push(...ZONES.flatMap(z => [z.name, z.name.toUpperCase(), z.label]), ...Object.values(MALL).flat(), trainingContainerItem(1).name);
  keys.push(...Object.values(CLASS_RESOURCE).map(r => r.label).filter(Boolean));
  keys.push(...Object.values(ENCOUNTERS).flatMap(e => [e.name, e.opening, e.title].filter(Boolean)));
  keys.push(...Object.values(CONTRACTS).flatMap(c => [c.title, c.task]), ...Object.values(JOB_NAMES), ...Object.values(JOB_TERMS).flat());
  for (const beat of [FIRST_BEAT, ...MAINLINE_BEATS]) keys.push(beat.name, beat.action, beat.payoff, ...(beat.builds ? [beat.builds] : []));
  keys.push(...STAGES.map(stage => stage.line), ...Object.values(EVENT_NAMES), ...Object.values(EVENT_TERMS),
    ...Object.values(LESSON_TERMS), ...Object.values(LESSON_TERMS_STEPPED));
  keys.push(...[...Object.values(LIFT_TABS), ...Object.values(LIFT_SUBS)].map(tab => tab.title));
  for (const key of keys) assertTranslation(key);
});

function assertTranslation(key) {
  assert.ok(Object.hasOwn(zhCN, key) && zhCN[key].trim(), `Missing translation: ${key}`);
  assert.notEqual(zhCN[key].trim(), key.trim(), `Untranslated English: ${key}`);
}

test('chapter orders localize the chosen lead and next survey site at read time', () => {
  for (const key of [...Object.values(STREET_COPY), ...BEATS.flatMap(b => [b.segment, b.title, b.order]),
    chapterRoofOrder('well'), chapterRoofOrder('arcade'), CLOSE, RETURN]) assertTranslation(key);
  const order = wardSurveyLine(1, { intel: ['arcade'] });
  try {
    setLanguage('zh-CN');
    assert.equal(t(order), '先从风标拱廊的线索查起。到引航灯井核对记录（1/3），再把两份记录带到梭芯庭院。');
    setLanguage('en');
    assert.equal(t(order), 'Vane Arcade is the lead. Check the record at Pilot Well (1/3), then bring both accounts to Bobbin Court.');
  } finally { setLanguage('en'); }
});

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

test('literal messages have Chinese translations', () => {
  const root = new URL('../src/', import.meta.url);
  const keys = new Set([...SHORT_COPY_KEYS, ...Object.values(BARRACKS_COPY)]);
  // Keep the runtime refusal keys under the same translation gate as the barracks copy.
  for (const code of ['unknown', 'rank', 'parent', 'exclusive', 'gate', 'points', 'other']) keys.add(treeReason('rifleman', { code, id: 'broadAperture', need: 'lingeringFire', other: 'crowdBurst', branch: 1 }).source);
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
  const missing = [...keys].filter(key => !Object.hasOwn(zhCN, key) || !zhCN[key].trim() || zhCN[key].trim() === key.trim());
  assert.deepEqual(missing, [], 'Missing or untranslated literal messages');
});

test('indirect prompts, map labels, encounter hints and startup help have Chinese entries', () => {
  // These keys reach the display through conditional expressions or intermediate records.
  const keys = [
    'Jammed shutter: press E to force it (loud)',
    'Relay: Press E to search. Open all three containers. Locked ones take longer.',
    'Relay: Tap Use to search all three containers.', 'Clearance granted', 'Vehicle HP', 'On', 'Off',
    'On standby: Command switches it on after the lesson',
    'You have finished the mainline. Free exploration is always open.', 'Directional attack captions', 'Operator damage meter', 'Leave range',
    'Gear', 'Unknown mode', 'Free exploration opens after the first deployment.', 'Passage guard', 'Locked stair',
    'Stair guard', 'Load sac', 'Brood cyst', 'Practice chest · session only', 'Deployment Lift: select a Threat Tier',
    'Open practice chest · temporary bonus', 'Street contact', 'Repeat one cell shot',
    'Scan the remaining civilian in the east bay', 'Fits', 'Insertion', 'Dispatch terminal', 'DEPARTURE',
    'No field pack or medkit in the warehouse. Buy them below.', 'No insurance drone in stock. Buy one below.',
    'WAREHOUSE', 'MAINLINE', 'FREE EXPLORATION', 'Needed before deployment', 'No belt equipped', 'Worn equipment',
    'Outcome', 'Deployed', 'Raid level', 'Contracts done', 'Deaths', 'CONTINUE TRAINING',
    'Select a warehouse item to fit it for this deployment.', 'DEPLOYMENT LIFT', 'Map info filters', 'Quest list',
    'Map legend', 'Only followed links', 'Show whole map', 'Zoom to player', 'Current objective', 'Stairs and drops',
    'Radar contacts', 'Ground pickups', 'Hack for clearance', 'Search for clearance', 'Hunt for clearance',
    'Return radio', 'Clear ramp', 'Return float box', 'Defeat guard to pass', 'Cut sac to stagger Matron',
    'Break cyst to surface Matron', 'Sound beacon to wake Regent', 'Seat recovered fitting', 'Deliver packet',
    'Call dock boat', 'Escort for clearance', 'Finish job for clearance', 'Finish contract for clearance',
    'Lists field jobs', 'Escort patients', 'Fitting held · scan for bearing', 'Collect fitting', 'Fitting or bearing',
    'Powers future rite', 'Key fits door', 'Find door key', 'Sells door key', 'Frees event slot',
    'End fight to leave', 'Finish training', 'Await dropship', 'Fire flare at pad', 'Board during train stop',
    'Unlock door on route', 'Site bearing', 'Scan the street contact outside Shelter.',
    'Hack the marked terminal to clear an exit.', 'Following', 'Follow site', 'Field jobs', 'Events', 'Discovered',
    'Packet recovered', 'Unavailable exit', 'Boss', 'Shrine', 'Terminal', 'Supply cache', 'Spindle', 'Movement',
    'Stationary', 'Moving', 'Response', 'Counterattacking', 'Mortal', 'Unkillable', 'Refresh', 'Manual refresh',
    'Refresh on clear', 'Targets', 'Level', 'Counterattack strength', 'Shrike wingbeat', 'Shrike dive',
    'Incoming charge', 'Armed fuse', 'Incoming attack', '← Left', 'Right →', 'Behind', 'Ahead',
    '2 stars: longer boarding', '{items}/3 fittings · {rays}/3 bearings', 'Fit packs and drones at the Armory.',
    'Drone bay', 'Drones', 'Medkits', 'The Quartermaster does not buy back medkits',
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

test('teaching receipts localize the actual action, exit, timetable, count and input scheme', async () => {
  const { inputHint } = await import('../src/ui/map-quests.js');
  const { makeTutorial } = await import('../src/sim/tutorial.js');
  const search = makeTutorial().stages[1].line;
  const confirm = message('Press again to confirm: {action}', { action: message('Signal Shrine: pay 25% health for an item') });
  const exitKey = 'Relay: {exit} is clear. Follow the route to leave, or stay and explore.';
  const permission = message('Locked: hack an Intel Terminal or finish a field contract');
  const timetable = message('Train at the platform for {time}', { time: '0:01' });
  try {
    for (const locale of ['en', 'zh-CN']) {
      setLanguage(locale);
      const expected = key => locale === 'en' ? key : zhCN[key];
      assert.equal(inputHint(search, false), expected(search.source));
      assert.equal(inputHint(search, true), expected(search.touch));
      assert.notEqual(inputHint(search, true), inputHint(search, false));
      assert.equal(t('{count}/3 packed', { count: 2 }), expected('{count}/3 packed').replace('{count}', '2'));
      assert.equal(t(confirm), expected(confirm.source).replace('{action}', expected(confirm.values.action.source)));
      assert.equal(t(exitKey, { exit: message('Shelter Gate') }), expected(exitKey).replace('{exit}', expected('Shelter Gate')));
      assert.equal(t('{permission} · {timetable}', { permission, timetable }), expected('{permission} · {timetable}')
        .replace('{permission}', expected(permission.source)).replace('{timetable}', expected(timetable.source).replace('{time}', '0:01')));
    }
  } finally { setLanguage('en'); }
});

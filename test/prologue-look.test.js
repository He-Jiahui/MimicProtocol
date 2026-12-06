// The prologue's outdoor look (t390u PR-F2; contract H2; DESIGN 7.4, 7.5 the outdoor night, 7.12
// "Night look against simulation night" and "The skyline on one side", 7.13's first three needs;
// risk R4). The crash-site sheet carries w.look: the renderer draws it at deep night in light rain
// over wet ground, with twice the street mist, the ambient bed on and the city on the northern
// horizon only, while raid.nl stays 0 and a Husk keeps 48 HP. Districts, the hub and the Annex
// carry no profile and draw exactly as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateWorld, generateDistrict } from '../src/sim/world.js';
import { PROLOGUE_SEED } from '../src/sim/prologue-world.js';
import { PROLOGUE_LOOK, lookProfile } from '../src/sim/look-profile.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { prologueRaidOptions, makePrologueStub } from '../src/sim/prologue-mode.js';
import { ENEMIES } from '../src/sim/data.js';
import { Scene, SHOULDER_FOV } from '../src/render/scene.js';
import { GO, skyShader, boxShader, groundShader, fxShader } from '../src/render/shaders.js';
import { nightfall } from '../src/render/nightfall.js';
import { sceneLook, cityBearing, ringPoint, SKYLINE_EDGE, SKYLINE_NORTH, SKYLINE_ROUND, RIDGE_DIST } from '../src/render/look.js';
import { ambientLevel } from '../src/ui/ambient-level.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const sheet = generateWorld(PROLOGUE_SEED, { prologue: true });
const city = generateWorld(20261125), annex = generateWorld(20261125, { annex: true }), hub = generateWorld(20261125, { hub: true });
const district = generateDistrict(1, 0);
const stub = () => ({ globals: new Float32Array(8192), post: new Float32Array(64), opts: { shadows: true, textures: true }, height: 720, texReady: true });
const prologue = () => new Raid(prologueRaidOptions({ world: sheet, script: makePrologueStub() }));
const idle = (r) => ({ mx: 0, mz: 0, aimX: r.player.x, aimZ: r.player.z - 5, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false });
const frame = (s, raid) => s.build(raid, { aimX: raid.player.x, aimZ: raid.player.z - 4, aimHeld: false }, 1 / 60, 16 / 9);
const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);

test('the crash-site sheet carries the H2 look profile; districts, the hub and the Annex carry none', () => {
  assert.deepEqual({ ...sheet.look }, { nl: 0.9, rain: 0.4, mistMul: 2, ambient: true, skyline: 'north' });
  assert.deepEqual({ ...sheet.look }, { ...PROLOGUE_LOOK });
  assert.ok(sheet.prologue && !sheet.annex && !sheet.hub, 'outdoors: never the Annex flag');
  assert.notEqual(sheet.look, generateWorld(PROLOGUE_SEED, { prologue: true }).look, 'each build owns its profile');
  // A raid's world is an overlay of the sheet, so it sees the same profile.
  assert.equal(lookProfile(prologue().world), sheet.look);
  for (const [name, w] of Object.entries({ city, annex, hub, district })) assert.equal(lookProfile(w), null, name);
  // A deployed district already keeps its parcel styles under w.look: a byte array, never a profile.
  assert.ok(ArrayBuffer.isView(district.look), 'the pocket district keeps its parcel-style array');
  assert.match(read('../src/render/gpu.js'), /ArrayBuffer\.isView\(world\.look\) \? world\.look : world\.style/, 'the zone texture reads only the byte array');
});

test('a prologue frame is deep night in light rain over wet ground, with twice the mist and the outdoor answers of R4', () => {
  const raid = prologue(), s = new Scene(stub());
  s.opts.rain = 1;
  const f = frame(s, raid), g = s.r.globals, N = nightfall(0.9);
  assert.equal(raid.nl, 0, 'the simulation night is untouched');
  close(g[GO.ambient + 3], 0.9, 'every nightfall channel is taken at look.nl');
  close(s.lampClock, 0.9, 'lamps switch on at look.nl');
  close(g[GO.zenith], N.zenith[0], 'the sky is the deep-night sky');
  close(g[GO.lightCol], N.lantern[0], 'the Lantern takes its deep-night colour');
  // Not the Annex: outdoors (flag 0), the track's fog instead of the fixed 0.002, wet ground, rain.
  assert.equal(g[GO.world + 2], 0, 'the shaders see an outdoor world');
  close(g[GO.fog + 3], N.fogDensity, 'fog density from the track');
  assert.ok(g[GO.fog + 3] > 0.002);
  close(g[GO.world + 3], N.wetness, 'the ground is as wet as the deep-night track has it');
  assert.ok(N.wetness > 0.9);
  assert.equal(f.rainCount, Math.floor(N.rain * 0.4), 'light rain: 40% of the deep-night drops');
  assert.ok(f.rainCount > 0 && f.rainCount < N.rain);
  close(g[GO.night + 3], N.mist * 2, 'street mist at twice deep night');
  assert.equal(g[GO.lamps + 3], SKYLINE_NORTH, 'the city stands to the north only');
  assert.equal(g[GO.lamps], g[GO.ambient + 3], 'lamps follow the switch-on clock, not the Annex all-on');
  // Light rain makes no storm, and no patrol drone or aircraft crosses the hill.
  for (const t of [43.05, 108.1, 173.2]) { raid.time = t; frame(s, raid); assert.equal(g[GO.flash + 3], 0, `no lightning at ${t}`); assert.equal(s.extra.length, 0, 'no drone searchlights'); }
  // At the top quality the rain is denser but still no storm.
  s.opts.rain = 1.4; raid.time = 43.08; frame(s, raid); assert.equal(g[GO.flash + 3], 0);
});

test('without the profile the same sheet would draw district dusk: the look is what changes the frame', () => {
  const raid = prologue(), plain = Object.create(raid.world);
  plain.look = undefined;
  raid.world = plain;
  const s = new Scene(stub()), f = frame(s, raid), g = s.r.globals, N0 = nightfall(0);
  close(g[GO.ambient + 3], 0, 'dusk');
  close(g[GO.night + 3], N0.mist, 'the dusk mist, once');
  assert.equal(f.rainCount, Math.floor(N0.rain * s.opts.rain), 'full district rain');
  assert.equal(g[GO.lamps + 3], SKYLINE_ROUND);
});

test('the simulation never reads w.look: raid.nl stays 0 and a Husk has 48 HP, the same run with or without the profile', () => {
  assert.equal(ENEMIES.walker.name, 'Husk');
  const run = (withLook) => {
    const raid = prologue();
    if (!withLook) { const w = Object.create(raid.world); w.look = undefined; raid.world = w; }
    const s = new Scene(stub());
    // PR-A1 (merged at X-INT-1) spawns prologue bodies without the district stat scaling, so the flat
    // path and a plain spawn both give 48. raid.nl is 0 as well.
    const husk = raid.spawnEnemy('walker', 150, 240, { state: 'hunt', flat: true });
    assert.equal(husk.hp, 48); assert.equal(husk.maxHp, 48);
    const plain = raid.spawnEnemy('walker', 151, 240, { state: 'hunt' }), { hpMul } = raid.scaleAt('walker', 151, 240);
    close(plain.maxHp, 48 * hpMul, 'district scaling only');
    raid.nl = 0.9; const deep = raid.scaleAt('walker', 151, 240).hpMul; raid.nl = 0;
    // Before PR-A1 this probe read 1 + 0.6 × 0.9: a raid.nl taken from the look would have reached a
    // Husk. PR-A1 bypasses the scaling in the prologue mode, so even a raid.nl set by mistake cannot.
    close(deep / hpMul, 1, 'prologue spawns carry no night factor even with raid.nl set');
    const trace = [];
    for (let i = 0; i < 600; i++) {
      stepRaid(raid, 1 / 60, idle(raid));
      if (i % 60 === 0) { frame(s, raid); assert.equal(raid.nl, 0, 'raid.nl stays 0 under the deep-night frame'); }
      trace.push(raid.player.x, raid.player.z, raid.player.hp, raid.nl, ...raid.enemies.flatMap((e) => [e.x, e.z, e.hp, e.maxHp]));
    }
    close(raid.time, 10, 'sampled ten simulation seconds');
    const late = raid.spawnEnemy('walker', 150, 230, { state: 'hunt', flat: true });
    assert.equal(late.maxHp, 48, 'a Husk spawned ten seconds in still has 48 HP');
    close(raid.spawnEnemy('walker', 150, 231, { state: 'hunt' }).maxHp, plain.maxHp, 'and a scaled one the same as at the start');
    return trace;
  };
  assert.deepEqual(run(true), run(false));
  // And no simulation source asks for the profile.
  const sim = ['raid.js', 'horde.js', 'pressure.js', 'encounters.js', 'prologue-mode.js', 'behave.js'];
  for (const f of sim) assert.doesNotMatch(read(`../src/sim/${f}`), /lookProfile|world\.look|w\.look\b/, f);
});

test('the ambient bed is on through the PR-O1 reader; districts, the hub and the Annex keep the old rule', () => {
  close(ambientLevel(sheet, 0), 0.6 + 0.4 * 0.9, 'on, at look.nl');
  assert.match(read('../src/main.js'), /this\.audio\.setAmbient\(ambientLevel\(raid\.world, raid\.nl\), scene\.frame\.shelter, scene\.frame\.indoors\)/, 'one ambient path');
  for (const nl of [0, 0.5, 1]) {
    close(ambientLevel(district, nl), 0.6 + 0.4 * nl, 'a district (its byte-array w.look is not a profile)');
    close(ambientLevel(city, nl), 0.6 + 0.4 * nl, 'the city');
    assert.equal(ambientLevel(annex, nl), 0, 'the Annex keeps level zero');
  }
});

test('render look: districts, the hub and the Annex keep every value they had', () => {
  for (const nl of [0, 0.3, 1]) {
    assert.deepEqual(sceneLook(city, nl), { nl, dry: false, indoor: 0, rain: 1, mist: 1, skyline: SKYLINE_ROUND, traffic: true });
    assert.deepEqual(sceneLook(district, nl), { nl, dry: false, indoor: 0, rain: 1, mist: 1, skyline: SKYLINE_ROUND, traffic: true });
    assert.deepEqual(sceneLook(annex, nl), { nl, dry: true, indoor: 1, rain: 1, mist: 1, skyline: SKYLINE_ROUND, traffic: true });
    assert.deepEqual(sceneLook(hub, nl), { nl, dry: true, indoor: 2, rain: 1, mist: 1, skyline: SKYLINE_ROUND, traffic: true });
    assert.deepEqual(sceneLook(sheet, nl), { nl: 0.9, dry: false, indoor: 0, rain: 0.4, mist: 2, skyline: SKYLINE_NORTH, traffic: false });
  }
  // A district frame: night channels at raid.nl, the rings all round, the drones overhead.
  const raid = new Raid({ world: city, seed: 8, mode: 'sandbox' }), s = new Scene(stub());
  raid.nl = 0.4; frame(s, raid);
  const g = s.r.globals, N = nightfall(0.4);
  close(g[GO.ambient + 3], 0.4, 'raid.nl'); close(g[GO.night + 3], N.mist, 'mist'); assert.equal(g[GO.lamps + 3], 0);
});

// The rays a shoulder camera at (x, z) facing yaw sees across the frame (yaw 0 is north, -z).
function fan(yaw, aspect = 16 / 9) {
  const half = Math.atan(Math.tan(SHOULDER_FOV / 2) * aspect), out = [];
  for (let k = -20; k <= 20; k++) { const a = yaw + (half * k) / 20; out.push([Math.sin(a), -Math.cos(a)]); }
  return out;
}
const RINGS = [900, 1800, 3600];
const towersSeen = (x, z, yaw) => fan(yaw).map(([dx, dz]) => Math.max(...RINGS.map((D) => { const p = ringPoint(x, z, sheet.size, dx, dz, D); return cityBearing(p.x, p.z, SKYLINE_NORTH); })));

test('the skyline on one side: from W2 and the pad towers only to the north; from the clearing looking south, none', () => {
  const { waypoints, lz } = sheet.prologueData, w2 = waypoints[1], clearing = { x: 151, z: 139 };
  for (const [name, at] of [['W2', w2], ['the pad', lz]]) {
    const north = towersSeen(at.x, at.z, 0);
    assert.ok(north[20] > 0.99, `${name}: towers straight ahead to the north`);
    assert.ok(north.every((v) => v > 0.5), `${name}: the whole northern frame holds the city`);
    assert.ok(towersSeen(at.x, at.z, Math.PI).every((v) => v === 0), `${name}: none looking south`);
    // Every ray that shows a tower meets the ring north of the sheet's middle.
    for (let a = 0; a < 360; a += 3) {
      const r = (a * Math.PI) / 180, dx = Math.sin(r), dz = -Math.cos(r);
      for (const D of RINGS) { const p = ringPoint(at.x, at.z, sheet.size, dx, dz, D); if (cityBearing(p.x, p.z, SKYLINE_NORTH) > 0) assert.ok(p.z < 0, `${name} bearing ${a}`); }
    }
  }
  assert.ok(towersSeen(clearing.x, clearing.z, Math.PI).every((v) => v === 0), 'the clearing looking south: no tower');
  // On a district nothing is masked.
  for (const [dx, dz] of fan(Math.PI)) assert.equal(cityBearing(dx, dz, SKYLINE_ROUND), 1);
});

test('the shaders mask the rings and the glow by bearing and paint the ridge, and are untouched where G.lamps.w is 0', () => {
  for (const s of [skyShader, boxShader, groundShader, fxShader]) {
    assert.ok(s.includes('fn cityBearing(d: vec2f) -> f32 { return mix(1.0, smoothstep(' + SKYLINE_EDGE[0].toFixed(2) + ', ' + SKYLINE_EDGE[1].toFixed(2) + ', -d.y), G.lamps.w); }'), 'one mask, the JS mirror\'s numbers');
    assert.ok(s.includes('let cover = clamp((h - y) / max(px, 0.01) + 0.5, 0.0, 1.0) * cityBearing(p / D);'), 'the towers');
    assert.ok(s.includes('* step(G.world.z, 0.5) * cityBearing(normalize(dir.xz + vec2f(0.0001, 0.0))); }'), 'the city glow');
    assert.ok(s.includes('return ridgeLine(dir, o, d, rise, col);'), 'the ridge');
    assert.ok(s.includes('if (G.lamps.w < 0.5) { return over; }'), 'no ridge on a district');
    assert.ok(s.includes(`let D = ${RIDGE_DIST.toFixed(1)};`));
  }
  // The Annex and the Hub still skip the whole skyline.
  assert.ok(/if \(G\.world\.z > 0\.5 \|\| flat < 1\.0e-3 \|\| dir\.y \/ flat > SKYLINE_TAN\) \{ return over; \}/.test(skyShader));
});

test('the minimap and its scale on the sheet: hidden in the prologue HUD, and drawing it still works', async () => {
  const hud = read('../src/ui/hud.js');
  assert.match(hud, /if \(L\?\.minimap !== 'none'\) this\.minimap\.draw\(this\.mini, 208, raid, raid\.world\.annex \? 80 : 110, signalFx\);/);
  const { HUD_MODES, hudModeOf } = await import('../src/ui/hud-modes.js');
  const raid = prologue();
  assert.equal(HUD_MODES[hudModeOf(raid)]?.minimap ?? HUD_MODES.prologue?.minimap, 'none');
  // A 2D context stub: the district palette and the 110 m scale run on the sheet without a fault.
  const ctx = new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}, set: (t, k, v) => { t[k] = v; return true; } });
  const prev = globalThis.document;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  try {
    const { Minimap } = await import('../src/ui/minimap.js');
    const map = new Minimap(raid.world);
    map.draw(ctx, 208, raid, raid.world.annex ? 80 : 110);
    map.drawFull(ctx, 640, raid);
  } finally { globalThis.document = prev; }
});

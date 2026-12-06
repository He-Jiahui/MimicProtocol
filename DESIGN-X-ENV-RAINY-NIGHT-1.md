# DESIGN X-ENV-RAINY-NIGHT-1: rain that touches the city

**Recommended package title: X-ENV-RAINY-NIGHT-1, "Weather layer: rain on surfaces, storm and air".** The study showed that the work is broader than rain. It covers how rain meets the ground, water and light, the storm as an event, and the structure of the air. It does not repeat the lighting pass. The file name stays as briefed.

Package X-ENV-RAINY-NIGHT-1 (MB-226, John t566u, about 4:53 AM PST on 5 December 2026). Branch `claude/mimic-env-rainy-night-opus-t566u-20261205`, starting tip and parent `acf3f25f2ea2f5d61d6da9fa628c8f23e063b440` (official local `main` = `origin/main` after the t565u X-I18N push). **Design only.** No `src/**`, test, tool, asset or `zh-CN.js` change is made on this branch. Every recommendation here is **E0** and **not accepted by John**. Human and device acceptance is **PENDING**.

**Binding brief (t566u).** Study https://github.com/yisky/rainy-night-webgpu and use its approach to improve the DarkSignal environment. Methods and algorithms only: no code, shader, asset, material, scene layout or expressive structure is copied. Implementation waits for John's nod.

**Evidence levels used in this document.**

| Level | Meaning | Used here |
|---|---|---|
| E0 | Design reasoning, arithmetic, recommendation | Every decision, budget and package |
| E1 | Source read on this tip, cited by `file:line` | DarkSignal at `acf3f25`; the reference at `dd2594b` (read, never run, nothing copied) |
| E2 | A tool run on this tip | `npm test` (1,806 / 1,806 pass); 16 fixed-camera captures and 20 frame-time runs of the real game in headless Chrome 159 on an Apple M6 (Metal through ANGLE) using the repository's own `tools/shots.mjs`, unmodified (section 1.2 explains the in-page workaround). Receipts are in the handoff only, under `captures-acf3f25/` |
| E3 | A real person playing on a desktop | **None.** PENDING |
| E4 | A physical phone or tablet | **None.** PENDING |

---

## 1. Problem

### 1.1 What DarkSignal already does (E1)

DarkSignal is not a blank slate. The golden-line evaluation (t374u) and its implement sessions (t378u steps 2 to 4; t383u steps 5 to 8) already landed on `main`. This package builds on them and does not redo them.

| System | Where | State on this tip |
|---|---|---|
| Nightfall track (fog, ambient, Lantern colour, sky, windows, haze, streaks, bloom, exposure, rain, wetness, mist) | `src/render/nightfall.js:24-60` | One render-only track, 18:30 to 02:00. Rain rises from 500 to 1400 drops, wetness from 0.75 to 1, mist from 0.003 to 0.006 per metre |
| Look profiles (prologue hill, Hub, Annex) | `src/render/look.js:22-33`, `src/sim/look-profile.js:18` | Hub and Annex are `dry`. Prologue: nl 0.9, rain 0.4, mist ×2, city to the north |
| Drop field | `src/render/weather.js:10-35`, drawn at `src/render/gpu.js:788` | Stateless vertex-shader streaks in a 70 m tile wrapped round the operator (`G.focus`). They fall from 17 m above the operator and lean with `windAt`. A drop is discarded under cover from the cover map and below the floor. The colour is a constant `(.16,.20,.26)` (`:34`), whatever the light. The field adapts the MIT RainSystemThreeJS recipe (`assets/CREDITS.md:239`) |
| Shelter (cover) map | `src/render/cover.js` | 2 texels per m, baked once per world: how sheltered the ground is and the height of the lowest cover |
| Ground strikes | `src/render/scene.js:2453-2466` | 90 × rain share CPU strikes in a 30 m tile round the operator. Each draws a flat ring sprite; within 9 m of the shoulder camera it also draws a `FX.splash` crown sprite (Pixelfx `water/rain-splash`, `assets/CREDITS.md:222`) |
| Lit rain under lamps | `src/render/scene.js:2437-2451` | Up to 26 additive streak "shafts" under street lamps, faded by `lampState` |
| Wet ground | `src/render/shaders.js:1700-1995` | Per-surface wetness, puddles from fbm noise plus texture relief (`:1725`, `:1949`), kerbside gutter pools (`:1830-1833`). The ripple normal is two scrolling value noises (`:1953`). A rain-sheen sky term is added (`:1980`) |
| Wet walls | `src/render/shaders.js:1574-1585` and the façade relief | Sill runoff, streaks and kerb splash, only where open to the rain |
| Lighting | `lightingK`, `src/render/shaders.js:397-452` | GGX with a lamp-size lobe and a second broad "rain-beaten" lobe; hemisphere ambient scaled by canyon openness |
| Screen-space passes | `fsSSR` `:2315-2372`, `fsHaze` `:2380-2403`, `fsApply` `:2408-2431` | Half-resolution SSR that takes back exactly the sky it replaces, closed-form lamp haze at quarter resolution, a 5-tap tent on the reflections |
| Air | `hazeColor` `:73`, `fogDepth`/`applyFog` `:481-495` | One atmosphere for sky, fog and reflections; a clear first 22 m; street mist with a closed-form height falloff (9 m scale). No spatial variation |
| Canal | `src/render/canal.js:26-43` | Three summed cosine slopes, fold foam at the banks and crest glints (MIT recipes credited at `assets/CREDITS.md:241-242`) |
| Sky | `skyShader`, `src/render/shaders.js:2009-2044` | Graded CC0 panorama, painted far skyline, city glow, the Lantern, stars (`:2033-2035`) |
| Bloom and composite | `fsPrefilter` `:2175-2186`, `compositeShader` `:2434-2475` | A 6-mip chain, a soft knee, a clamp of 24 and the threshold from the eye. Narkowicz ACES, saturation ×1.08, vignette, grain added **before** the `pow(1/2.2)` encode (`:2472-2474`). t383u captured exact sRGB against `pow(1/2.2)` and kept `pow`; the rest of step 9 (grain, vignette, sharpening, split grade, saturation) is open |
| Eye exposure | `src/render/eye.js` | Context targets and a lightning dazzle capped at 10 % (`:26-27`). `steady` turns dazzle off |
| Lightning | `stormLight`, `src/render/weather.js:4-8`; applied at `scene.js:2903,2928,2931` | One 0.7 s pulse about once every 65 s, only when rain ≥ 0.6, not in `steady` or dry worlds. It lifts the ambient and the sky; **there is no bolt and no thunder** |
| Rain sound | `src/ui/audio.js:11,47`, `src/ui/sound-assets.js:54-56` | An Earshot `rain.ogg` loop. Its gain is 0.16 × (0.2 + 0.8 × level), where the level comes from `ambientLevel` (0.6 + 0.4 × nl on a district, or the look's own level; `main.js:761`, `ambient-level.js`). The Hub passes 0 (`main.js:580`) and the Annex's level is 0, so both still play the loop at the 20 % floor (gain 0.032). The prologue adds a procedural `rainbed`. No thunder; shelter does not change the sound |
| Quality presets | `src/main.js:111-114`, `:129-130` | Rain 0.3 / 0.6 / 1 / 1.4; SSR off on low and medium; haze off on low; bloom 0.8 to 1.1. On a device without MSAA (most phones and the compat path), AO, SSR and haze are forced off whatever the preset (`main.js:129-130`, unless `?fx`). The "Rain density" slider also feeds the storm gate today: `stormLight` gets `opts.rain × look.rain` (`scene.js:2903`) |

### 1.2 What the frames show on this tip (E2)

Captures: seed 3 (city preset), 1600×757, high preset unless named. File names refer to `captures-acf3f25/` in the handoff.

**Capture tool regression, found first.** On this tip `tools/shots.mjs` writes all-black frames. Its setup hides every body child except `#gpu` (`tools/shots.mjs`, the `setup` string). The mobile follow-up wrapped the canvas as `<div id="fieldTouchLayer"><canvas id="gpu">` (`index.html:33`), so the wrapper, and the canvas inside it, are hidden. The state was `raid`, 288 draws, and the frame was still black (`probe/` receipts). I captured by adding one page-side statement to each job's own `eval` that makes `#fieldTouchLayer` visible again. The tool file was not edited. Package ENV0 fixes the tool.

| # | Finding | Capture | Why it matters |
|---|---|---|---|
| F1 | **Splash crowns read as icons.** Each strike within 9 m of the shoulder camera is an opaque, uniform white "fan" glyph 20 to 40 px tall with a ring under it, the same shape every time | `F-street-nl1`, `X-cross-nl1`, crop `crops/splash.png` | They look like pickup or UI markers on the paving (doc 11 §6: loot is cyan or gold "sparkle"). A splash should be the quietest thing on the street |
| F2 | **Sign reflections break into a checkerboard mosaic.** Pink and teal sign reflections on wet asphalt show as stippled square blocks, not streaks. Lamp reflections are soft blobs | `X-cross-nl1`, `E-shoulder-nl1`, `F-street-nl1`, crop `crops/ssr-mosaic.png` | "Every lit sign doubled in the street" is the feeling line's last clause (golden-line §2). Today the double is noise |
| F3 | **Canal water reads as a cellular "leopard" pattern with four-point sparkle crosses**, not as dark water beaten by rain. Lamp reflections on the canal are short | `K-canal-nl1`, `K-canal-shoulder-nl1`, crop `crops/canal.png` | The canal is a landmark and a crossing; it should be the darkest, most mirror-like surface in the frame |
| F4 | **The rain barely meets the light.** Near the camera the drops are few, thin, uniform grey lines that do not brighten near lamps or signs. Rain at middle distance only reads as the uniform mist | `F-street-nl1` vs `F-street-nl1-norain` | The two frames differ mostly in a dozen grey lines. Rain is the core weather (doc 11 §7), yet it hardly changes the frame |
| F5 | **The street mist is a flat milky veil.** Middle distance washes to one blue-grey value with no layers, drift or thicker pockets. The lamp haze halos are good | `F-street-nl1`, `canyon-nl1`, `cover-nl0.5` | Doc 11 pillar 4, "fog layers separate foreground, midground and skyline", is met in amount but not in shape |
| F6 | **Stars in a downpour, drawn as blocky quads.** At deep night (stars 1.0) in heavy rain, the sky over the city shows white parallelograms several pixels across, fringed by chromatic aberration | `skyHW-nl1`, crop `crops/stars.png` | They contradict the weather and read as snow or debris |
| F7 | **The storm has no event.** Lightning is a flat lift of ambient and sky (E1, `weather.js:4-8`). There is no bolt, no directional flash on the wet ground and no thunder | Source; not captured | A 30-minute raid in a storm gets about 27 dim, silent pulses and no sense of where they come from |
| F8 | **Grain is coarse in the darks.** The composite adds ±0.007 noise before `pow(1/2.2)` (`shaders.js:2472-2474`). Near black, +0.007 encodes to about 27 of 255 levels. A dark sky is visibly speckled | `skyHW-nl1`, crop `crops/stars.png` | The golden-line step 9 remainder (grain, vignette, sharpening, split grade, saturation) is still open; the encode was settled by t383u. This is one concrete input to the remainder |
| F9 | **Glints and sparkles alias into diagonal X crosses.** Single bright reflection pixels on rippled water and wet stone show as four-point diagonal crosses. The diagonal shape matches the diagonal 4-tap blurs inside `fsSSR` (`shaders.js:2358-2363`, offsets in full-resolution texels scaled by a blur factor that grows with roughness and hit distance, to several tens at mid roughness) and in the `fsApply` tent (`:2419-2423`) better than bloom. Bloom fireflies may add to it; an SSR-off capture (ENV0) settles the cause | `crops/canal.png`, `crops/splash.png` (top) | They flicker in motion and compete with gameplay sparkle |
| F10 | **Impact rings are identical "o" marks.** Every ground strike draws the same thin ring, so the open road is dotted with uniform small circles; in the tactical view they read as a regular texture | `wetW-nl1`, `T-tac-nl1` | Rings should vary and live in standing water, not on every patch of road |
| F11 | **Blank walls read dry.** Sill runoff streaks read well on windowed façades (`canyon-nl1`, left). The large windowless walls stay one pale, even grey at nl 1 in heavy rain, with no darkening or grazing sheen (right side of `canyon-nl1` and `wetW-nl1`). Lit windows are flat quads with no water on the glass | `canyon-nl1`, `wetW-nl1` | Building read at range: the street's biggest planes carry no weather. The cause (wall wetness at `shaders.js:1574-1585` gated off, or the Lantern key lighting that face) is not yet known |

What already reads well and must be kept: sill runoff on windowed façades; lamp pools and haze halos; wet-street GGX under lamps (`F-street-nl1` foreground); the dusk tint at nl 0.5 (`F-street-nl0.5`); the painted skyline and fogged towers (`skyHW-nl1`); the dry, flat Hub (`H-hub`); the prologue's mist banks and trail read from above (`P-trail-w2`).

### 1.3 What rainy-night does well as a mood reference (E1, read only)

rainy-night-webgpu is a small, static, single-alley scene in three.js r186 `WebGPURenderer`, TSL and React, with no gameplay camera. It does not show DarkSignal's problem of a 500 m city at two camera heights. What it does show is a consistent idea: **every rain system talks to the others**.

- Rain has a place to land. A top-down height bake tells each drop where it stops and where its splash sits, on steps and roofs as well as the street.
- Standing water is a shape. A puddle mask is derived from the concavity of the paving's normal map, broken by world noise and gated to upward-facing surfaces. Ripple rings exist only inside that mask.
- Ripples are impacts. A hashed 3×3 cell field of expanding, decaying rings perturbs both the water normal and the reflection lookup.
- Reflections are streaks. Mirror lookups are stretched along the screen's vertical, blurred by mip level, weighted by Schlick Fresnel and distance-attenuated by the ripple normal.
- Water moves one way. The canal uses several directional waves with non-integer wavelength ratios and a slope cap, drifting along a flow axis computed from the water mesh.
- Light is alive but quiet. Lantern intensity is modulated by two slow and fast sines with seeded phases on an absolute clock. Paper lanterns and string lights get different amplitudes. Nothing changes colour or position.
- The storm has an event and a direction. A bolt is generated by midpoint displacement on a ring beyond the town, in front of the camera's heading. It has a short multi-pulse envelope, a shadowless directional light that makes the wet ground flash, and a thunder clip delayed by distance.
- The air has shape. A post-process height fog integrates an exponential density analytically along the view ray. It keeps a clear start distance and a floor on transmittance, lets slow 3D noise lift and lower the fog top, and adds a directional in-scatter lobe.
- The post stack is restrained and clean. It uses Karis-weighted first downsampling against fireflies, ACES, and a ±1/255 dither applied after the display transform.
- Sound follows sight. A steady rain loop and sparse thunder are drawn from fixed windows of a recording, never repeating the last window, and synchronised to the flash.

---

## 2. Methods map

"Status" is DarkSignal on this tip. "Form" is how the method would be written in DarkSignal's own WGSL and JS. No reference code is transcribed. Each row describes the idea only.

| Reference idea (method) | Status in DarkSignal | Translate? | DarkSignal form | Why |
|---|---|---|---|---|
| **Colliding rain via a per-frame top-down height bake** | **Partly covered** by the static cover map and `floorCell` (`weather.js:29-33`): drops stop at the lowest cover and at the floor | **No new bake.** Reuse what exists | Keep the drop discard as is. Splashes on awnings and canopies need the *top* of the overhang, which the cover map does not hold (its height byte is the underside of the lowest overhang, and it also holds slabs, tree crowns and tower stacks, `cover.js:13-20,48-56,75-91`). ENV1 keeps a CPU-only list of thin, small, non-foliage, non-TALL overhang tops from the same bake | The world is static per raid, so a per-frame orthographic render is wasted. The cover map already holds the heights, and a new pass would cost every tier |
| GPU compute + storage buffers for drop state | Not used; drops are stateless in the vertex shader | **No** | Keep the stateless drop field | Compute and storage add a compat and phone risk for no gain: a stateless hash of time is already deterministic and free |
| Rain volume anchored ahead of the camera | Wrapped round the operator (`weather.js:16`) | **Yes** | Over the shoulder, centre the tile a fixed distance ahead of the camera along its flattened heading, with a dense near layer. In tactical view keep it on the operator | E0: the tile is centred on the operator, a few metres in front of the camera, so roughly half its area lies behind the camera's view plane (F4). The same count reads denser |
| Splash sprites from a frame atlas | Covered, but reads as icons (F1) | **Change the look**, keep the system | A short, low, lamp-tinted burst: a squashed droplet spray and a short-lived ring, under a luminance cap; varied scale and orientation per strike | The method fits. The current glyph's silhouette and contrast do not |
| **Puddle mask from normal-map concavity + world noise + up-facing gate** | **Covered differently**: fbm + texture relief + kerbside gutters (`shaders.js:1725,1830-1833,1949`) | **No** | Keep. Add only a damp rim (darker albedo, mid roughness) a few cm round each pool | DarkSignal's pools already follow joints and kerbs; the generator's surface map is the better source |
| **Procedural impact rings (hashed 3×3 cells, expanding, decaying)** | **Missing**: ripples are scrolling value noise (`:1953`) | **Yes, high** | A WGSL ring field in world xz. Its time is shared with the drop field's rate, and its density is gated by `pool`/`water` × (1 − shelter) × weather share × min(1, slider density) (ENV-D21). It perturbs the normal, so SSR and GGX pick it up. Damp paving keeps the noise | Cheap (9 hashes per wet pixel), stateless, and it makes the rain visibly land everywhere you look down |
| **Planar mirror render for puddles and canal** | SSR plus a sky fallback | **No** (streets); **deferred** (canal, ENV9) | — | A second scene render per frame is the most expensive item in the reference. The golden-line review already declined it unless captures prove SSR fails on a large basin. F3 is a shading problem, not a missing mirror |
| **Reflection streak: stretch along screen vertical, mip blur, Fresnel, ripple-attenuated warp** | **Partly**: half-resolution SSR with a 5-tap isotropic blur (`:2358-2363`, `:2419-2423`) | **Yes, high** | In the reflection resolve, gather along the screen-space vertical with a length set by roughness and mirror weight (both already in the surface buffer), and across only a little. Jitter the phase with DarkSignal's own `ign()` (`shaders.js` `fsSSR`); clamp each tap's luminance; weight each tap by the receiving pixel's mirror weight and depth similarity so reflections do not bleed onto walls and legs. Tap count stays within today's resolve budget and is set by capture tuning | It turns F2's mosaic into the streak every rainy-night photo has, and it removes the checkerboard from the half-resolution trace |
| **Canal: several non-commensurate directional waves, slope cap, flow axis from the water geometry, noise breakup, rain rings** | **Partly**: three cosines, fold foam, crest glints (`canal.js:26-43`) | **Yes** | More waves than today (count set by capture tuning, at most 6 for budget), with irrational wavelength ratios and well-separated directions, each slope-capped, drifting along a per-world channel axis read from the surface map's water runs; impact rings from the ring field; footprint-based roughness handover (golden-line §4) | F3's cellular pattern comes from the fold term and too few waves; the reference method avoids it by construction |
| **Lantern flicker on an absolute clock with seeded phases** | **Partly**: ignition strike and warm-up (`lamps.js` `ignition`), steady state constant | **Partly** | A small share of signs (not street lamps) carry a faulty-tube stutter after ignition, seeded by `lampHash` and off under `steady`. Never on a gameplay emissive | Paper-lantern breathing is Kyoto, not Meridian (section 3). A rare faulty sign is Meridian |
| Window and shop emissive boost | Covered (nightfall `windows`, lamps switch-on) | No | — | Done in t383u step 5 |
| Hemisphere night ambient | Covered (`lightingK` `:404-407`) | No | — | Done |
| Night sky dome with noise cloud | Covered by the panorama and the painted skyline | **Adjust** | Overcast follows rain: stars fade to zero as the weather share rises, and star cells shrink to sub-pixel points (F6) | Stars in a downpour contradict the weather |
| Horizon fill silhouettes | Covered, and better: three painted skyline rings and a ridge (`look.js`) | No | — | Done in t383u step 7 |
| **Lightning: midpoint-displaced bolt on a far ring in the camera's heading, multi-pulse envelope, directional flash, thunder delay by distance** | **Partly**: a flat ambient and sky pulse (F7) | **Yes** | Paint the bolt in the sky pass beyond the skyline ring (no geometry, no new pass), at a per-strike distance and from a deterministic seed per strike. The envelope has two or three pulses. A second, shadowless "flash" direction goes to wet-surface specular only, capped by the eye's dazzle cap. Thunder is delayed by bearing distance, bounded so it still reads as the same event | It is the reference's best mood beat, and DarkSignal already has every hook: sky pass, skyline ring, eye cap, `steady` |
| **Analytic exponential height fog with start distance, transmittance floor, noise-lifted fog top, directional in-scatter** | **Mostly covered**: a closed-form street mist with height falloff and a 22 m clear field (`:481-495`) | **Partly** | Add slow world-xz noise to the mist's scale height (drifting with the wind bearing, sampled at a fixed distance along the view ray so it does not step at depth edges), and a Lantern forward-scatter lobe in `hazeColor`, so sky, fog and reflections stay one atmosphere | F5 is a shape problem. Do not add a post-process fog: DarkSignal fogs per surface, and two fogs would double |
| **Bloom: Karis-weighted first downsample** | **Missing**: the prefilter is a box4 + soft knee + clamp (`:2175-2186`) | **Yes** | Weight the four prefilter taps by 1/(1 + luma) before averaging | It suppresses F9's firefly crosses at no cost. The prefilter is already the first downsample |
| ACES tone map | Covered (Narkowicz fit) | No | — | The encode is settled: t383u compared exact sRGB with `pow(1/2.2)` and kept `pow` |
| **Display-space ±1/255 dither** | **Different**: grain before gamma (F8) | **Yes**, as an input to the golden-line step 9 remainder | Add a triangular-PDF dither of about 1/255 after encoding. Keep film grain as a separate, luminance-weighted term for the step-9 remainder to keep or drop | It fixes banding without speckling the darks |
| **Rain loop + sparse thunder windows, no repeat, delay** | **Partly**: one rain loop (`audio.js:47`), no thunder | **Yes** (method only) | Thunder through DarkSignal's procedural voices (filtered noise and a low sine sweep, `audio.js:11` style) or an Earshot render. Never the reference's MP3s. Shelter muffles the rain loop | The reference's audio files carry no licence (section 10) |
| Camera tour, pose dump, FPS overlay, React loader | — | No | — | Not game systems; DarkSignal has `tools/shots.mjs` and the FPS setting |
| Multiple mirror groups by height, bake skipping by camera delta | — | No | — | Only needed for planar mirrors |

---

## 3. Target look

**Feeling line (golden-line §2, kept):** *"A drowned city at the end of dusk: the last red light low in the west behind the towers, the Lantern's cold teal over everything, rain thickening into night as the shops come on one by one, and every lit sign doubled in the street."*

**Weather sentence this package adds:** *"The rain lands: it rings in every pool you look down at and glints where it crosses a sign, the doubled signs run down the wet road in streaks, the canal lies black under its lamps, and now and then the storm lights the far towers from one side before the thunder rolls in."*

**This is Meridian, not a Kyoto alley.** No paper lanterns, wooden eaves, festival strings or warm-amber dominance. The key stays the Lantern's teal, and accents stay teal, amber, magenta and cyan signs (doc 11 pillars 1 and 3; doc 43). Lightning stands over towers on the skyline ring, never over the play space. The canal is a working channel with quay stone and hulls, not a shrine stream.

| Surface | Shoulder (about 1.6 to 3 m) | Tactical (top-down, 70 m square) |
|---|---|---|
| Open road, deep night | Sign reflections are vertical streaks with their own colour. Rings show in every pool within about 15 m. Drops glint crossing a lamp or sign, and are faint elsewhere | Pools show rings. Streaks shorten from above (Fresnel), and the road stays dark enough for zone strips and rings |
| Under an awning or the viaduct | Dry ground, no rings and no drops; the rain loop muffles; the rain curtain at the awning edge is visible | As today |
| Canal | Near-black water. Lamp reflections are long broken columns along the channel; ring fields in the open; no cellular pattern; rare glints | Dark water with rings; no sparkle field |
| Middle distance | Mist with soft, slow pockets: thicker in low streets, thinner up the façades; towers still fog to the sky behind them | Mist reads as layers between rooftops and streets |
| Sky | Overcast: no stars while it rains hard. The city glow is under the cloud. A bolt now and then on the skyline ring | Not visible |
| Prologue hill (rain 0.4, nl 0.9) | Lighter rain, so fewer rings; pools on the trail; mist banks unchanged; no lightning by default (today's threshold already excludes it) | Unchanged |
| Hub, Annex | Visually unchanged (dry, roofed). The Hub hears muffled rain on its roof | Unchanged |

**Readability guardrails (doc 11 §6; acceptance 11-A-02 and 11-A-04).**
1. No weather effect may be brighter than, or share a silhouette with, a gameplay cue (loot cyan or gold, revealed-Mimic magenta, extraction green, zone strips). Splash and ring luminance is capped below the dimmest gameplay ring at the same distance.
2. A lightning flash may not reduce the contrast of a revealed Mimic's outline against its background by more than 10 % (measured, G6-2). The same holds for lengthened sign reflections and lit drops (G2-2, G3-3). The exposure dazzle stays under its own existing cap (`eye.js:26`). `steady` removes the flash, the bolt's pulse, the sign stutter and any flicker.
3. Dusk (nl 0) is the brightest raid moment the game has; there is no daytime raid. Mist pockets may not lower the dusk street's mean luminance by more than 5 % in fixed captures.
4. Tactical view: ring fields and streaks must not hide the operator's drop shadow or the zone floor strips.
5. Photosensitivity (doc 11 §6, "per-frame intensity limits"; doc 11 §7, "distant lightning is rare and subtle"): with `steady` off, no weather effect produces more than 3 luminance flashes per second, and a stuttering sign is never larger than a small screen area or faster than 3 transitions per second (U5-4, U6-4).

---

## 4. Recommended decisions (defaults John can accept or correct)

| ID | Default | Alternative |
|---|---|---|
| **ENV-D1** | Scope is the weather layer: rain on surfaces, water, storm, air shape and its sound. It is not a new lighting evaluation. Golden-line steps 1 to 8 stay as landed | Narrow to rain on surfaces only (ENV1 to ENV3) and drop storm and air |
| **ENV-D2** | Meridian palette and fiction (section 3). No paper-lantern breathing on street lamps. A faulty-tube stutter on at most 4 % of signs after ignition, off under `steady` | No flicker at all |
| **ENV-D3** | Replace the splash crown's look: a low, lamp-tinted droplet burst plus a short ring, random scale (0.6 to 1.2) and yaw, luminance capped (guardrail 1). Keep the CPU strike count. Ground rings outside standing water become rarer and varied (F10). Add strikes on awning and canopy tops from a CPU-only top list kept by the cover bake (thin, small, non-foliage, non-TALL overhangs only; never car roofs, slabs or tree crowns) | Keep the crown but halve its size and tint it by the nearest lamp |
| **ENV-D4** | Standing water (`pool` and `water`) uses a hashed 3×3 ring field driven by the drop clock, its density set by the weather share × min(1, slider density) (ENV-D21); damp paving keeps the noise ripple; a damp rim round pools | Rings in the canal only |
| **ENV-D5** | Over the shoulder, the drop tile centres ahead of the camera along its flattened heading, with a near layer of short drops within about 6 m. Tactical view keeps the operator centre. Drop counts are unchanged | Keep the operator centre and raise the counts by 1.5× |
| **ENV-D6** | Lit rain: a drop's colour is the ambient plus the summed contribution of the frame's lights that reach it, found by looping over the existing light list with a reach test as `fsHaze` does (at most 4 contributions on high), with a forward-scatter boost when the light is behind the drop (backlit glint), capped at about 3× the base | Lit only inside the existing lamp shafts (cheaper, less visible) |
| **ENV-D7** | Wet reflections resolve as streaks: an anisotropic gather along the screen-space vertical (length from roughness and mirror weight), IGN-jittered, with a per-tap luminance clamp and a mirror-weight and depth test against bleeding. The diagonal blur inside `fsSSR` is replaced by the same rule. Keep SSR at half resolution | Raise SSR to full resolution on ultra only and keep isotropic blur |
| **ENV-D8** | No planar mirrors in streets. A canal planar mirror stays an optional ENV9, started only if ENV4's captures still show SSR failing on the canal | Build a quarter-resolution canal mirror on ultra now |
| **ENV-D9** | Canal: more directional waves than today (count from capture tuning, at most 6), irrational wavelength ratios and a slope cap, drifting along a per-world channel axis baked from the water cells into a capped Globals table. Rings from ENV-D4. Footprint roughness handover. Remove the fold-driven cellular term | Retune the existing three waves and fold only |
| **ENV-D10** | Air: slow world-xz noise on the mist's scale height (drifting with the wind bearing), plus a Lantern forward-scatter lobe inside `hazeColor` (shared by sky, fog and reflections). No post-process fog. Blank walls that read dry (F11) are diagnosed in the same package and darkened if wetness is gated off | Noise only, no lobe |
| **ENV-D11** | Overcast follows rain: stars × (1 − smoothstep of the weather share, ENV-D21); star cells sub-pixel. The prologue (rain 0.4) keeps a few stars in cloud gaps | Keep stars everywhere, but make them sub-pixel |
| **ENV-D12** | The storm event, "rare and subtle" (doc 11 §7): no more than one strike per 45 s at any weather share, mean about 70 s at share 1 and rarer as it falls, never in the first 20 s of a raid or during a cutscene. A painted bolt beyond the skyline ring, at a per-strike distance, within ±50° of the camera heading. A 2 to 3 pulse envelope with pulses at least 1/3 s apart (guardrail 5). A shadowless flash direction added as a specular-only term in `lightingK`, weighted by the surface's wetness, and to the sky, under the eye's dazzle cap. Eligible when `look.rain` ≥ 0.6 and the world is not dry, as today but without the slider (ENV-D21). `steady` removes it | Keep today's sheet light and only add thunder |
| **ENV-D13** | Thunder is synthesized with the existing procedural voices (no new asset), delayed 0.4 to 3 s by bolt distance, muffled under cover and in the Hub. The reference's MP3s are never used | An Earshot-rendered `thunder.ogg` with a CREDITS entry |
| **ENV-D14** | Rain audio follows shelter: under cover the loop drops about 6 dB and loses highs, with a drum-on-canopy band. On a tower storey and in the Hub it becomes a muffled roof bed. The Annex keeps today's 20 % floor (it is not made silent without John's word) | No audio change; or make the Annex silent as `ambient-level.js` documents |
| **ENV-D15** | Post hygiene: a Karis-weighted prefilter; a display-space dither of about 1/255 after the encode; the existing grain is kept, but scaled by luminance, as an explicit input to the golden-line step 9 remainder. The encode itself stays `pow(1/2.2)` (t383u) | Defer both to the step 9 remainder untouched |
| **ENV-D16** | No new settings and no new UI strings. Lightning stays under the existing `steady` switch (labelled "Steady warning edge", `main.js:161`). The "Rain density" slider scales drop and strike counts and pool-ring density only (ENV-D21) | Add a "Distant lightning" checkbox (one candidate key, section 9) |
| **ENV-D17** | Hub and Annex stay visually dry; only the Hub's sound changes (from the bare 20 % floor to the muffled roof bed) | Add rain-streaked skylights to the Hub soffit |
| **ENV-D18** | ENV0 first: repair `tools/shots.mjs` (keep every ancestor of `#gpu` visible) and commit the fixed camera set and receipts this design used | Leave the tool and patch each job's `eval` as this study did |
| **ENV-D19** | Tiering exactly as the section 7.2 table. The streak resolve follows the effective SSR setting (`r.opts.ssr`), not the tier | Same features on every tier, scaled only by density |
| **ENV-D20** | Implementers are official Astra (Codex) for ENV0, ENV1, ENV5, ENV7 and ENV8, and official Opus for the shading-heavy ENV2, ENV3, ENV4 and ENV6. Each package gets an independent review | All Astra |
| **ENV-D21** | The world's weather drives the weather; the slider drives the density. **Storm eligibility** reads `look.rain` alone (≥ 0.6, and never when `look.dry`): the city storms from the start of a raid, as today, and the prologue (0.4) never does. **Weather share** w = `look.rain` × the track's rain ramp normalised to its night value (500/1400 at dusk up to 1), and 0 when `look.dry` (`sceneLook` sets `rain = 1` for the Hub and Annex, `look.js:26`). It scales the storm's frequency, overcast stars and ring density. Rings also scale by min(1, slider density), so that with the slider at 0 no pool rings (and the `norain` baselines stay clean). The "Rain density" slider (`opts.rain`) otherwise scales only drop and strike counts. Today the storm gate reads `opts.rain × look.rain` (`scene.js:2903`): a low preset (0.3) never sees lightning, and a slider at 150 % would bring it to the prologue (0.4 × 1.5 = 0.6) | Keep the slider coupled to every weather term, and reword the tier table |
| **ENV-D22** | Tier flags reach WGSL through one new Globals vec4 (tier, weather share, slider density, spare) added in ENV1. The tier is derived inside `applySettings` (`main.js:125-132`), so every path counts: the preset buttons (`:151`), settings loaded from storage (`:122`) and `tools/shots.mjs`, which sets `g.settings` and calls `applySettings` directly. If `PRESETS[s.preset]` exists, `s.tier` becomes its index. A `custom` preset (set by any slider move, `main.js:156`) keeps the stored `s.tier`, or high (the default preset) if none was ever stored. The slider never changes the tier. `applySettings` passes it into `scene.opts` beside `rain` (`main.js:132`). Shaders branch on the uniform with constant loop bounds and an early exit. No pipeline recompile per preset | Pipeline-overridable constants, recompiled when the preset changes |

---

## 5. Package split (later implement sessions; tests first; each independently reviewable)

Each package is one branch from the then-current official `main`. Each one lands tests first, then code, then E2 captures and frame times against the ENV0 cameras, then an independent review. The tactical gate G-T applies to ENV1, ENV2 and ENV3 in addition to their own gates. No package edits `zh-CN.js`. Docs-only commits only in this session.

| Pkg | Title | Decisions | Order | Size |
|---|---|---|---|---|
| **ENV0** | Capture harness repair and weather camera set | D18 | First | S |
| **ENV1** | The rain lands: impact rings, damp rims, quiet splashes, the weather share and tier slot | D3, D4, D21, D22 | 2 | M |
| **ENV3** | Signs doubled as streaks: anisotropic reflection resolve, firefly clamp | D7, D15 (Karis part) | 3 | M |
| **ENV2** | Drops that meet the light: forward-anchored field and lit rain | D5, D6 | 4 | M |
| **ENV5** | Air and sky: mist pockets, the Lantern's scatter lobe, overcast stars, faulty signs, wet blank walls | D2, D10, D11 | 5 | M |
| **ENV4** | Canal water read | D9 | 6 | M |
| **ENV6** | The storm event: bolt, flash, thunder | D12, D13 | 7 | M |
| **ENV8** | Rain sound follows shelter; the Hub hears its roof | D14, D17 | 8 (may run beside ENV6) | S |
| **ENV7** | Post hygiene inputs to the golden-line step 9 remainder (display dither, luminance-weighted grain) | D15 (dither part) | With the step 9 remainder | S |
| ENV9 | *Optional, deferred:* canal planar mirror | D8 | Only if ENV4 fails G4-3 | L |

### ENV0: capture harness repair and weather camera set
- Fix `tools/shots.mjs` so that the hide pass keeps `#gpu` and all of its ancestors visible. Add a `luma` field to each capture log (the mean and the 1st and 99th percentile of the PNG) so that a black frame fails loudly.
- Observation to verify: a job at nl 1 sets the raid clock to 1800 s, and a probe page read `state: "debrief"` a few seconds after setup. Long jobs (perf, walks) should use nl 0.995, or hold the raid open.
- Commit the weather camera set as `tools/weather-cameras.json`: the 16 jobs this study used (section 8.2), plus a lightning-forced frame (ENV6 adds the hook).
- Commit t383u's `read` jobs (four walkers at (246, 327.5), `notes/jobs-read.json` in its handoff) into the camera set; G2-2, G3-3 and G6-2 depend on them.
- Add two diagnostic captures: `K-canal-nl1` and `X-cross-nl1` with SSR off, to settle F9's cause (reflection blur or bloom).
- Re-baseline the frame times of section 7.1 at nl 0.995 with the game state recorded per run, with at least 5 interleaved runs per camera.
- Tests first: a `node --test` unit that runs the page-side setup string against a stub DOM with `body > div#fieldTouchLayer > canvas#gpu` and asserts that the canvas and its wrapper stay visible.
- Gate: a re-run of the camera set gives non-black frames (p99 luma > 40 of 255 on every raid camera) with state `raid`; the baseline is recorded for every later package.

### ENV1: the rain lands
- Globals: add the ENV-D22 vec4 (tier, weather share, slider density, spare). The weather share is computed in `scene.js` from `look.rain`, `look.dry` and the track (ENV-D21); the tier comes from `applySettings` (ENV-D22). Note that `G.misc.w` is the textures flag (`scene.js:3005`), not free, whatever its WGSL comment says.
- WGSL ring field (a new `rainRings` in `src/render/weather.js`): a hashed 3×3 cell neighbourhood in world xz (2×2 on medium). Each cell's ring radius grows with phase and decays; its period follows the drop clock and its density follows the weather share × min(1, slider density) × (1 − shelter). It returns a tangent perturbation. A JS mirror (as `look.js` mirrors `ringPoint`) is used for the tests.
- The ground shader (`shaders.js:1951-1957`) uses it where `pool` or `water` is above 0.3; damp paving keeps the noise. Add a damp rim: darker albedo and a mid roughness in a 3 to 6 cm band round `pool`.
- Splash rework (`scene.js:2453-2466`): replace the crown sprite with a lamp-tinted droplet burst and a short ring, random scale and yaw, a luminance cap. Ground rings outside standing water become rarer and vary in size (F10).
- Strikes on overhang tops: the cover bake (`cover.js`) also emits a CPU-only list of thin, small-area, non-foliage, non-TALL overhangs with their top height (centre + half-height, not the underside the map stores). The strike loop may land a share of strikes there. No GPU change, no car roofs (they are under the 1.9 m floor and never in the bake). Known limit: an awning under a higher balcony cannot be told apart, because the map keeps only the lowest cover; the list drops any top with other cover above it in the same bake.
- Tests first: the ring field is deterministic, periodic in time, zero under full shelter, zero when the weather share is 0 and zero when the slider density is 0; splash luminance ≤ the cap at every age; no strike under cover at ground height; top strikes sit at the overhang's top ± 0.05 m and never on a slab, tree crown or TALL stack (synthetic world in `cover.test.js` style).

### ENV3: signs doubled as streaks
- `fsApply` reflection resolve (`shaders.js:2417-2423`): replace the diagonal 5-tap tent with an anisotropic gather along the screen-space vertical, within today's tap budget (at most 9 taps; ultra may use more of it than high). The length comes from roughness and mirror weight, which the surface buffer already holds (`SURF_FMT`, `gpu.js:27`; there is no rain-haze channel, and no repack is planned). Tap phase is jittered by DarkSignal's `ign()`; each tap is clamped to a luminance cap (fireflies) and weighted by the receiving pixel's mirror weight and depth similarity, so streaks do not bleed onto walls, kerbs or legs. Across the streak, keep only a tiny blur.
- `fsSSR` (`:2358-2363`): replace its diagonal 4-tap blur of the hit with a vertical one by the same rule, since F9's X crosses likely start there.
- `fsPrefilter` (`:2175-2186`): Karis weighting of the four taps.
- Tests first: shader structure tests in the style of `test/skyline.test.js` (the resolve reads the SSR target only through the new gather; no diagonal offsets remain in `fsSSR`; the prefilter divides by 1 + luma); a JS mirror of the tap weights sums to 1 and gives 0 for a receiver with mirror weight 0 or a depth jump.
- Gate G3-1: in `X-cross-nl1` and `E-shoulder-nl1`, the checkerboard metric (section 8.2) falls by ≥ 60 % in the reflection band. G3-2: no change in frames with SSR off (the low and medium presets) beyond the noise floor, except the Karis change. G3-3: 11-A-02 on t383u's `read` cameras (scan with four walkers at (246, 327.5)): the magenta outline contrast drops ≤ 10 % from baseline. G3-4: no reflection colour on wall or leg silhouettes in `E-shoulder-nl1` (difference image).

### ENV2: drops that meet the light
- `rainStages` vertex (`weather.js:12-25`): a new uniform for the drop-field centre. Over the shoulder it is the camera position + flattened forward × about 18 m, with a near sub-tile of short drops for the first 20 % of the count; in tactical view it stays the operator. The tile size stays 70 m.
- `rainStages` fragment (`:27-35`): colour = base + Σ of light colour × distance attenuation × (1 + forward-scatter boost when the light is behind the drop as seen from the camera), capped. The lights come from the frame's existing list (`G.lights`, `G.misc.x` entries), looped with a reach test as `fsHaze` does, stopping after 4 contributions (2 on medium). That list is ordered operator light (or a portrait key and rim), flashes, extras, prologue set-piece lights, then statics nearest a point 14 m ahead of the operator over the shoulder, or the camera target in the tactical view (`scene.js:2940-2988`); it is not sorted per drop, and no new list is built.
- Tests first: a JS mirror of the centre for both camera modes; the anchor never puts the centre outside the world by more than one tile; the lit colour is never below today's base or above the cap, rises monotonically as a light approaches, and uses at most 4 contributions.
- Gate G2-1: in `F-street-nl1` vs `F-street-nl1-norain`, rain-pixel coverage within 15 m doubles at the same drop count; frame-time delta within budget. G2-2: 11-A-02 on t383u's `read` cameras: magenta outline contrast drops ≤ 10 % from baseline with lit drops near signs.

### ENV5: air and sky
- `fogDepth` (`shaders.js:481-491`): the mist scale height varies by ±35 % with a 2-octave world-xz noise of about 40 to 60 m wavelength, drifting along `windAt`'s bearing at walking pace, sampled at a fixed distance along the view ray, min(depth, 30 m), so it does not step at depth edges beyond 30 m. The closed form is unchanged (only its parameter varies), and the clear first 22 m is kept.
- `hazeColor` (`:73`): add a Lantern forward-scatter lobe (Henyey-Greenstein-shaped, low intensity) toward `G.lightDir`, so sky, fog and reflections stay one function (golden-line rule).
- Sky stars (`:2033-2035`): × overcast(weather share); sub-pixel cells.
- Signs: a stutter for ≤ 4 % of signs after ignition, seeded by `lampHash`, off under `steady` (`src/render/lamps.js` `ignition` and its WGSL twin), at most 3 transitions per second (guardrail 5).
- Blank walls (F11): first find why `shaders.js:1574-1585` leaves large windowless walls pale at nl 1. If the wetness is gated off, extend wet darkening and a grazing sheen to open walls by sky openness; if it is the Lantern key, leave the shading and record that.
- Tests first: `nightfall.test.js` style: the track keys still reproduce exactly; the mist parameter's mean over space equals today's; stars are 0 at weather share 1 and match today at 0; the stutter share ≤ 4 %, zero under `steady`, ≤ 3 transitions per second, and no street lamp is chosen.
- Gate: dusk street mean luminance within 5 % of baseline (guardrail 3); `skyHW-nl1` shows no star quads; F11's walls darken in `canyon-nl1` or the cause is recorded.

### ENV4: canal water read
- Replace `canalWaves` (`canal.js:26-43`) with more directional waves than today (count from capture tuning, at most 6; irrational wavelength ratios, well-separated directions, slope cap) drifting along a per-world channel axis. The axis comes from a principal-axis fit of contiguous water runs, baked once per world in JS. It lives in a Globals extension capped at 16 vec4: 16 runs at one vec4 each (centre and direction), or 32 if packed as half-floats. If a world has more runs, they merge to one axis per block. This is a uniform, not a new binding. Rings come from ENV1. The foam band at banks and hulls is kept; the fold-driven cellular term is removed. Glints are restricted to crests with a footprint handover to roughness.
- Tests first: the channel-axis bake on a synthetic straight and L-shaped canal; wave set invariants (angles, ratios, slope cap); the shader no longer contains the fold term.
- Gate G4-1: in `K-canal-nl1` and `K-canal-shoulder-nl1`, the cellular metric (section 8.2) falls by ≥ 50 %. G4-2: canal mean luminance ≤ baseline. G4-3: lamp reflections on the canal are ≥ 3× longer than wide (if not, ENV9 may be considered).

### ENV6: the storm event
- `weather.js`: replace `stormLight` with a deterministic `storm(time, seed, look, share, steady, cutscene)` that returns `{ env, bearing, dist, seed, thunderAt }`. Eligibility reads `look.rain` and `look.dry`; frequency reads the weather share (ENV-D21); neither reads the slider. It has a Poisson-like schedule from a raid seed, the spacing of ENV-D12, and a 2 to 3 pulse envelope with pulses at least 1/3 s apart.
- Sky pass: draw the bolt beyond the skyline ring at `bearing` and a per-strike distance `dist` (between the outer skyline ring and about twice its radius), by midpoint displacement from `seed` evaluated in the fragment as a distance to a short polyline. It glows with `env` and is drawn before the skyline so that towers occlude it. The cloud base around it brightens.
- Globals: one vec4 for the flash direction and strength (from `bearing`). It is added as a specular-only term and weighted by the surface's wetness. `lightingK` has no wetness argument today (`shaders.js:397`), so ENV6 either adds one or applies the term at the ground and wall call sites that already know wetness. The flash also lights the sky. Ambient lift is kept small.
- Audio: `thunderAt` schedules a procedural rumble in `src/ui/audio.js` (filtered noise burst + low sweep, about 2 to 4 s), gain by distance, muffled by shelter. Because `dist` varies per strike, the delay varies too.
- Tests first: the schedule is deterministic per seed, respects the minimum spacing, nothing fires in the first 20 s, during a cutscene, under `steady`, indoors (`look.dry`), or when `look.rain` < 0.6; the eye's dazzle stays ≤ 10 % (extend `eye.test.js`); the thunder delay is within 0.4 to 3 s and monotonic in `dist`; the envelope has ≤ 3 peaks per second (U6-4).
- Gate: a forced-strike capture shows the bolt behind towers, never in front, and still reads after ENV3's Karis prefilter dims its bloom (G6-1); acceptance 11-A-02 holds on a flash frame (G6-2).

### ENV8: rain sound follows shelter
- `src/ui/audio.js` `setAmbient` takes `(level, shelter, indoors)`; `level` is today's `ambientLevel` value. Shelter is read from the cover map at the operator, already available in `scene.js` via `shelterAt`. Under cover a low-pass and −6 dB apply, with a canopy band. In the Hub (`look.indoor === 2`) a muffled roof bed replaces the bare 20 % floor. The Annex keeps today's 20 % floor (ENV-D14).
- Tests first: a pure gain and filter mapping function, monotonic in shelter; the district and prologue levels equal today's at shelter 0; the Annex equals today's floor; the Hub plays the roof bed.

### ENV7: post hygiene (fold into the golden-line step 9 remainder)
- Composite (`:2472-2474`): dither after encode, triangular PDF, about 1/255. Grain becomes `grain × f(luma)` with f small near black. The step 9 remainder decides its final amplitude. The encode stays `pow(1/2.2)` (t383u).
- Tests first: the shader structure (dither after the encode); a JS mirror shows the dither amplitude ≤ 1.5/255 at every input.

---

## 6. File and system map (later implement; nothing here is changed by this package)

| Area | File | Packages | Kind of change |
|---|---|---|---|
| Capture tool | `tools/shots.mjs`; new `tools/weather-cameras.json` | ENV0 | Visibility fix, luma receipt, camera set |
| Drop field, rings, storm | `src/render/weather.js` | ENV1, ENV2, ENV6 | New `rainRings` WGSL + JS mirror; drop centre uniform; lit-drop colour; `storm()` |
| Wind bearing | `src/render/wind.js` | ENV5 | Read only (bearing for mist drift) |
| Ground, canal, fog, sky, bloom, resolve, composite | `src/render/shaders.js` | ENV1, ENV3, ENV5, ENV6, ENV7 | `:1949-1980` ground; `:73`, `:481-495` air; `:2033-2042` sky; `:2175-2186` prefilter; `:2417-2423` resolve; `:2472-2474` composite |
| Canal | `src/render/canal.js` | ENV4 | New wave set; channel-axis bake |
| Globals layout | `src/render/shaders.js:27-49` (`Globals`), `GO` offsets at `:23` | ENV1, ENV2, ENV4, ENV6 | ENV1: one vec4 (tier, weather share, slider density, spare; ENV-D22). ENV2: one vec4 (drop centre, near-layer share). ENV6: one vec4 (flash direction and strength). ENV4: a canal-axis table capped at 16 vec4. `GLOBALS_FLOATS` grows by 12, plus at most 64 for the canal table. `G.misc.w` is the textures flag (`scene.js:3005`), not free |
| Frame build | `src/render/scene.js` `:2453-2466` (strikes), `:2898-2934` (globals) | ENV1, ENV2, ENV6, ENV8 | Splash rework; fill the new globals; storm state; shelter for audio |
| GPU frame | `src/render/gpu.js:788` (rain draw), `:816-823` (fx and bloom passes) | ENV2, ENV3 | No new pass. Possibly the instance count for the near layer |
| Eye | `src/render/eye.js` | ENV6 | Input renamed from `lightning` to the storm envelope; the cap is unchanged |
| Lamps | `src/render/lamps.js` (`ignition`, `lampWgsl`) | ENV5 | Faulty-sign stutter |
| Cover | `src/render/cover.js` | ENV1, ENV8 | ENV1: the bake also returns a CPU-only list of thin overhang tops for strikes (the texture is unchanged). ENV8: read only (shelter at a point) |
| Cutscene keys | `src/render/cutscene.js` | ENV6 | Read `raid.cutscene` to suppress strikes; no new key by default |
| Audio | `src/ui/audio.js`, `src/ui/ambient-level.js`, the `setAmbient` calls at `src/main.js:580,761` | ENV6, ENV8 | Thunder voice; shelter-aware rain bed; Hub roof bed |
| Presets | `src/main.js:110-130` | ENV1, ENV2, ENV3, ENV4, ENV5, ENV6 | Every tiered package in section 7.2 reads the tier from the ENV-D22 Globals slot. `applySettings` derives it, including for `custom` (ENV-D22), and `scene.js` fills it; no new labels. The no-MSAA rule at `main.js:129-130` is unchanged |
| Tests | `test/weather.test.js` (new), `test/canal-waves.test.js` (new), `test/storm.test.js` (new), `test/rain-audio.test.js` (new), `test/shots-tool.test.js` (new); extend `nightfall.test.js`, `eye.test.js`, `lamps.test.js`, `cover.test.js`, `skyline.test.js`, `prologue-look.test.js` | All | Tests first |
| Design docs | `docs/designs/11-rendering-and-visual-style.md` §7 (weather) | ENV6 | Record the storm rules (rare, directional, capped). The stale §3 stack is step 9's |
| Skill cases | `skills/game-design/` (practice or domain case for weather presentation) | After ENV6 | A short case for "a weather effect never shares a gameplay cue's silhouette or brightness"; written by the implementer, not here |
| Credits | `assets/CREDITS.md` | ENV6 (only under the D13 alternative) | Earshot `thunder.ogg` |

---

## 7. Performance budgets

### 7.1 Measured baseline (E2; Apple M6, headless Chrome 159, Metal through ANGLE, 1600×757, nl 1, 120 frames through `game.tick` each waited on the GPU queue, two interleaved runs)

| Camera / preset | p50 run 1 / run 2 (ms) | p90 (ms) |
|---|---|---|
| F-street, high | 5.6 / 5.5 | 6.1 / 6.2 |
| F-street, low | 2.8 / 2.8 | 3.1 / 3.2 |
| F-street, ultra | 6.0 / 5.9 | 6.3 / 6.4 |
| F-street, high, rain 0 | 5.6 / 5.4 | 5.8 / 5.9 |
| F-street, high, rain 1.5 | 5.7 / 5.4 | 6.2 / 6.0 |
| F-street, high, SSR off | 4.9 / 4.8 | 5.2 / 5.1 |
| F-street, high, haze off | 5.6 / 5.4 | 6.1 / 6.0 |
| T-tac, high | 5.9 / 5.8 | 6.3 / 6.4 |
| T-tac, low | 3.3 / 3.3 | 4.0 / 3.6 |
| K-canal shoulder, high | 6.0 / 6.1 | 6.5 / 6.6 |

**Caveat.** These runs used nl 1. `tools/shots.mjs` sets the raid clock to nl × 1800 s, and a probe at nl 1 read `state: "debrief"` a few seconds after setup (`probe/diag.txt`). The frames still showed the full raid scene with 288 draws, but the table is **provisional**. ENV0 re-baselines at nl 0.995 with the state recorded.

Readings (E0 on E2): the drop field costs nothing measurable (rain 0 to 1.5 is inside the 0.1 to 0.2 ms run-to-run noise). SSR costs about 0.7 ms. Lamp haze is noise-level. p99 is dominated by headless page hitches of 64 to 90 ms on high (t383u saw 40 to 70 ms), and is not used as a gate.

### 7.2 Budgets and tiers (E0)

**Frame budget on this Mac (p50, on each of F-street, T-tac and K-canal, against the ENV0 baseline):** all packages together add **≤ +0.8 ms on high** (about 15 % of 5.5 ms), **≤ +1.0 ms on ultra**, and **≤ +0.2 ms on low**. **The total is binding.** Allocations on high, which sum to the total: ENV1 0.15, ENV2 0.15, ENV3 0.2, ENV4 0.1 (canal camera; its waves replace today's), ENV5 0.1, ENV6 + ENV7 together 0.1 (a flash frame may reach 0.3), ENV8 0 (audio thread). The run-to-run noise is 0.1 to 0.2 ms, so an allocation under 0.2 ms cannot be checked alone. Each package reports its own delta from at least 5 interleaved runs, and the cumulative delta against the ENV0 baseline is the gate. A single-package check that stays inside the noise is reported as WAIVED (unmeasurable), never PASS.

**Structural rules (phones and compat, E0; E4 PENDING):**
- No new render pass, render target or compute pipeline on any tier. ENV9, if it is ever built, is the only exception, and is ultra only.
- No new texture binding in the scene bind group. The ring field and the bolt are procedural; the channel axis is a uniform table.
- Drops: the near layer reuses the existing count (no more instances), and the near drop width is clamped in pixels so that a drop never covers more than about 3×40 px (fill-rate cap for additive quads).
- Lit rain walks the existing light list with a reach test and stops after 4 contributions per drop fragment; drop fragments are thin, so the cost scales with rain-pixel coverage, not screen area.
- The reflection resolve stays at ≤ 9 taps of the half-resolution SSR target; the ring field is ≤ 9 cell hashes per pixel and only where `pool` or `water` > 0.3.
- Lightning is one envelope and one polyline distance evaluated only in sky pixels within the bolt's bearing window.

| Feature | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Quiet splashes (ENV1) | Yes | Yes | Yes | Yes |
| Impact rings in pools (ENV1) | No (noise as today) | Yes, 2×2 cells | Yes, 3×3 | Yes, 3×3, larger radius |
| Streak resolve (ENV3), at most; keyed to `r.opts.ssr` (1 gives 7 taps, 2 gives 9), not the tier | — (SSR off) | — (SSR off) | 7 taps | 9 taps |
| Karis prefilter (ENV3) | Yes | Yes | Yes | Yes |
| Forward-anchored drops (ENV2) | Yes | Yes | Yes | Yes |
| Lit rain (ENV2) | No | 2 lights | 4 lights | 4 lights |
| Mist pockets, scatter lobe (ENV5) | Lobe only | Yes | Yes | Yes |
| Overcast stars (ENV5) | Yes | Yes | Yes | Yes |
| Canal waves (ENV4), at most | 3 new-style waves, no fold term | 5 | 6 | 6 |
| Storm bolt and flash (ENV6) | Flash only, no bolt | Yes | Yes | Yes |
| Thunder, shelter audio (ENV6, ENV8) | Yes | Yes | Yes | Yes |

**Phones and the compat path.** Without MSAA (most phones), `main.js:129-130` forces AO, SSR and haze off whatever the preset. On those devices ENV3's streaks never run and reflections stay on the sky fallback. Everything else follows the preset's column. E4 is PENDING.

---

## 8. Tests, gates and evidence

### 8.1 Unit tests (`node --test`, written first in each package)

| ID | Package | Case |
|---|---|---|
| U0-1 | ENV0 | The page setup keeps `#gpu` and its ancestors visible and hides every other body child |
| U1-1 | ENV1 | The ring field (JS mirror) is deterministic, periodic in time, and 0 at shelter 1, weather share 0 or slider density 0 |
| U1-2 | ENV1 | The splash luminance never exceeds the cap; no ground strike under cover; top strikes sit at the overhang's top ± 0.05 m, never on a slab, tree crown or TALL stack |
| U1-4 | ENV1 | The weather share follows ENV-D21: it is independent of `opts.rain`, ≤ 0.4 in the prologue and 0 when `look.dry`; the tier slot matches the named preset; `custom` keeps the last named preset's tier (high if none), and no slider changes the tier; a preset applied the way `tools/shots.mjs` does gives its own tier; a saved low preset with no stored tier gives low (ENV-D22) |
| U1-3 | ENV1 | Shader structure: the ground shader calls `rainRings` only in the standing-water branch |
| U2-1 | ENV2 | The drop centre for shoulder and tactical modes (JS mirror); it stays inside world + one tile |
| U2-2 | ENV2 | Lit-drop colour ≥ base, ≤ cap, monotonic as a light approaches; at most 4 contributions (2 on medium) |
| U3-1 | ENV3 | Resolve tap weights sum to 1; the per-tap clamp is present; the prefilter divides by 1 + luma; no diagonal blur offsets remain in `fsSSR` |
| U3-2 | ENV3 | A tap's weight is 0 when the receiver's mirror weight is 0 or across a depth jump (no bleed) |
| U4-1 | ENV4 | The channel-axis bake on straight, L-shaped and T-shaped synthetic canals |
| U4-2 | ENV4 | Wave set: count 3 to 6 and above 3 on medium and up, no fold term on any tier, pairwise angles well separated, wavelength ratios not within 2 % of a small-integer ratio, slope ≤ cap; the axis table fits its 16-vec4 cap on seeds 1 to 10 |
| U5-1 | ENV5 | Nightfall keys reproduce exactly (existing test stays green); the spatial mean of the mist parameter equals the track value |
| U5-2 | ENV5 | Stars × overcast = 0 at weather share 1; equal to today at 0 |
| U5-3 | ENV5 | Sign stutter share ≤ 4 %, never a street lamp, 0 under `steady` |
| U5-4 | ENV5 | Stutter transitions ≤ 3 per second on every seed and sign |
| U6-1 | ENV6 | Storm schedule deterministic per seed; spacing ≥ 45 s; none in the first 20 s, in a cutscene, under `steady`, when `look.dry`, or at `look.rain` < 0.6; independent of the "Rain density" slider; the mean interval is about 70 s at weather share 1 and grows as the share falls |
| U6-2 | ENV6 | Eye dazzle ≤ 10 % at every envelope value (extends `eye.test.js:50`) |
| U6-3 | ENV6 | Thunder delay within 0.4 to 3 s and monotonic in the per-strike bolt distance; muffled under cover |
| U6-4 | ENV6 | The envelope has ≤ 3 peaks per second and pulses ≥ 1/3 s apart (guardrail 5) |
| U7-1 | ENV7 | Dither is applied after the encode; amplitude ≤ 1.5/255 |
| U8-1 | ENV8 | The rain bed's gain and cutoff are monotonic in shelter; equal to today at shelter 0; the Hub plays the roof bed; the Annex keeps today's 20 % floor |

The full suite must stay green after every package (1,806 / 1,806 on this tip).

### 8.2 Capture gates (E2, `tools/shots.mjs` after ENV0, the cameras in section 1.2)

Cameras (seed 3 unless noted): `T-tac-nl1`; `F-street-nl0.5`, `F-street-nl1`, `F-street-nl1-norain`; `wetW-nl1`; `canyon-nl1`; `E-shoulder-nl1`; `G-shoulderB-nl1`; `X-cross-nl1`; `cover-nl0.5`; `skyHW-nl1`; `K-canal-nl1`, `K-canal-shoulder-nl1` (canal at x ≈ 398 to 406); prologue `P-hatch-shoulder`, `P-trail-w2`; Hub `H-hub`. ENV6 adds `storm-forced-nl1`, a forced strike behind `skyHW` and on `F-street`.

Metrics are computed by a small script in each package's handoff, not in the repo, on 8-bit PNGs:
- **Checkerboard metric (F2):** in a fixed reflection band rectangle, the ratio of energy at the half-resolution Nyquist (2×2 alternation) to total high-pass energy.
- **Cellular metric (F3):** in a fixed canal rectangle, the share of pixels on closed bright contours (edge detection, then contour closure).
- **Splash cap (F1):** the max luma of splash pixels (difference against a `rain: 0` frame within 9 m) ≤ the luma of a gameplay ring at the same distance.
- **Star quads (F6):** no bright connected component above 4 px area above the skyline in `skyHW-nl1`.
- **Noise floor:** two runs of the unchanged build on every camera; a change counts only above the larger of the two runs' differences.

| Gate | Package | Pass condition |
|---|---|---|
| G0-1 | ENV0 | Every raid camera has p99 luma > 40 |
| G1-1 | ENV1 | Splash cap holds in `F-street-nl1` and `X-cross-nl1`; rings visible in pools within 15 m of `wetW-nl1` (reviewer's judgement plus a difference image) |
| G2-1 | ENV2 | Rain-pixel coverage within 15 m ≥ 2× baseline at the same count; lit drops near lamps in `F-street-nl1` |
| G2-2 | ENV2 | 11-A-02 on t383u's `read` cameras: magenta outline contrast drops ≤ 10 % from baseline |
| G3-1 | ENV3 | Checkerboard metric −60 % in `X-cross-nl1` and `E-shoulder-nl1` |
| G3-2 | ENV3 | Low and medium frames within the noise floor, except the Karis change |
| G3-3 | ENV3 | 11-A-02 on t383u's `read` cameras: magenta outline contrast drops ≤ 10 % from baseline |
| G3-4 | ENV3 | No reflection colour bleeds onto wall or leg silhouettes in `E-shoulder-nl1` (difference image) |
| G4-1 to G4-3 | ENV4 | As in section 5 |
| G5-1 | ENV5 | `F-street-nl0.5` mean luma within 5 % of baseline; star metric passes in `skyHW-nl1` |
| G5-2 | ENV5 | F11: the blank walls in `canyon-nl1` darken when wet, or the report records why they do not |
| G6-1 | ENV6 | The forced bolt is occluded by towers in front of it, never drawn over the play space, and still reads with ENV3's Karis prefilter in place |
| G6-2 | ENV6 | 11-A-02 on a flash frame: re-run t383u's `read` cameras (scan with four walkers at (246, 327.5)) at the flash peak; the magenta outline contrast against its background drops ≤ 10 % from the no-flash frame |
| G6-3 | ENV6 | 11-A-04: with `steady`, the forced-strike frames are identical (within the noise floor) to no-strike frames |
| G-T | ENV1, ENV2, ENV3 | Tactical guardrail 4: in `T-tac-nl1`, the zone-strip and drop-shadow luminance are within the noise floor of baseline |
| P-all | All | Cumulative p50 delta within section 7.2, at least 5 interleaved runs, F-street, T-tac and K-canal, on low, high and ultra; single-package deltas inside the noise are WAIVED, not PASS |

### 8.3 Evidence rules
- Each package's report states its evidence level for every claim. E2 captures and timings are from this Mac and are **not** a phone measurement.
- **WAIVED ≠ PASS.** A gate that cannot run is reported as WAIVED with the reason and stays open. It is never folded into PASS.
- **No E3 or E4 claim** without a real player (desktop) or a physical phone or tablet. `--force-webgpu-compat` in headless Chrome is not a valid compat test (t378u finding).
- Independent review after each implement: a session that did not write the code, read-only, checks the tests, the gates, the budget and the methods-only rule (no reference code, shader, asset or layout).
- **PENDING (human and device), not claimable from any package:** E3 a desktop player judging rain, reflections, storm and readability over a full raid; E3 the prologue and Hub with sound; E4 a phone on the low and medium presets (frame time, heat, rain fill rate); E4 a compat-path device; John's acceptance of the target look.

---

## 9. i18n

**By default (ENV-D16), no new English UI string is needed.** Every package is visual or audio and reuses the existing labels: "Rain density", "Wet reflections", "Lamp haze", "Bloom", "Steady warning edge" (`src/main.js:149-161`).

Candidate keys, only if John picks an alternative. They go into `src/ui/pending-keys.js` under a new `// TODO(codex): X-I18N, X-ENV-RAINY-NIGHT-1` block. `zh-CN.js` is not edited by any package.

| Key (English source) | Where | Needed under |
|---|---|---|
| `Distant lightning` | Settings checkbox | ENV-D16 alternative |
| `Thunder` | Settings checkbox (audio) | Only if John wants thunder separable from lightning |

Note for John: lightning is controlled by the setting labelled "Steady warning edge". That coupling is not discoverable from the label, but changing the label is an i18n change, so it is left as an observation, not a decision.

---

## 10. Out of scope, unchanged, provenance and limits

**Out of scope:** product code; the golden-line step 9 remainder's final decisions (ENV7 only supplies inputs; the encode is already settled); step 10's wind-driven litter; lens droplets (doc 11 §3 step 7); snow and other weather; daytime; new Hub or Annex visuals; X-I18N, MF6, Bag overflow, MF5 coverage, V9a, ZE and Fable work.

**Reference licence and credit facts (E1, `/Volumes/Ext/worktrees/_ref/rainy-night-webgpu` at `dd2594bc35ded70594ef6aa2a8505230123871ef`):**
- There is no top-level `LICENSE` file, and `package.json` is `"private": true` with no `license` field. No licence is granted, so the code, shaders and structure are treated as all rights reserved. **Nothing is copied**; only methods are described here, in my own words.
- `README.md:36` credits the city GLB to Sketchfab "Tanabata evening - Kyoto inspired city scene" by Mathias Tossens, CC-BY-4.0. It is not used, and DarkSignal's scene layout is not derived from it.
- `README.md` says the rain and puddle ripples follow ektogamat/threejs-conference. That repository was not consulted.
- `public/textures/README.md` says the splash, wet-puddle and night-noise textures were copied from another private reference repository under an internal approval. They carry no licence to anyone else and are not used.
- `public/audio/*.mp3` carry no credit or licence and are not used.
- `src/atmosphere/createNightSky.ts` states it was migrated verbatim from that same private repository. Its parameters were not read for use.

**Method of this study.** I read the reference's source and comments for ideas (all 29 `.ts` and 2 `.tsx` files). I did not run, build or install it. DarkSignal was read at the cited lines and run unmodified on a spare port (5266) in headless Chrome, with `npm ci` into the git-ignored `node_modules` of this worktree. No Unreal Engine source was opened.

**Limits.** All frames are from one seed and one GPU (Apple M6). Lightning was not captured (F7 is from source). The reflection and canal metrics in section 8.2 are proposals, not yet calibrated. The budgets assume the M6 ratios carry over to phones, which is unproven until E4.

# DESIGN X-TIMELINE-EDITOR-1: the skill timeline editor

Design and research only. No game, editor, test or sheet code is changed by this package. Every item under "Recommendation" is **E0**: John has not accepted it. Human and device acceptance is **PENDING**.

**Revision.** DarkSignal main `7802ab8151df85da1b0e632d59f2fb75b0f14a8a`. Branch `claude/mimic-timeline-editor-t508u-20261203`.

**Evidence tags.** **E2** measured here by a pure-function probe. **E1** read in source at this revision. **E0** proposal. Nothing is **E3**: nobody used the editor for this study, and no browser was run. Line numbers are at the revision above.

**Receipts.** [probe](skills/game-design/practice/x-timeline-editor-1/measure.mjs) · [output](skills/game-design/practice/x-timeline-editor-1/receipt-7802ab81.json) · [limits](skills/game-design/practice/x-timeline-editor-1/README.md). The eight `test/vfx-*.test.js` files pass on this tip, 41 of 41, run from a scratch export because this worktree has no `node_modules`.

**Read first.** Section 1 for the answer, section 5 for the recommendations, section 7 for the packages, section 8 for what only John can decide.

## 1. The answer in seven sentences

1. Keep the three-phase score, the sampler and the transport. They are seek-safe, and 94 shipped scores use them. Theatre.js is not needed.
2. The score model already holds most of what John named. What is missing is **authoring**: the editor can change four fields of one clip, and nothing can be dragged, added, copied, removed or undone (E1).
3. "Event tracks" should be **lane families derived from the existing channels** (contact, camera, body packets, emission, curves), not a second event system beside the clips.
4. Two small, optional additions to the score format give real new control: **birth frames** for particles (burst timing, generation) and **easing per key**. When they are absent, the output is identical to today.
5. Camera shake stays one locked 12-frame recovery at release. The editor exposes its peak only. The validator has a hole here that should be closed (section 3.4, E2).
6. Displacement stays a drawn offset of the operator in metres. Moving the simulated body from a score would be a combat change, and it is a decision for John.
7. An author can be misled today: **17 of 25 player wind-ups are played faster than authored in a live cast, in 4 frames or fewer**, and nothing in the editor says so (E2). Four more show their wind-up from a real warning timer. The editor must be able to show both.

## 2. Inventory: where things are

| Part | File | Facts (E1 unless tagged) |
|---|---|---|
| Entry | `src/main.js:792` (`?timeline`); link in `src/ui/practice.js:66` | Opens a range-mode raid, not a normal game |
| Editor UI | `src/ui/vfx-timeline.js`, 93 lines, one function | Score select, play, ±1 frame, seek, phase label, lanes by phase, one inspector. No loop, speed, zoom, undo, keyboard commands, or add, copy or remove |
| Editor style | `src/ui/style.css:1066-1069` | `.vfxTimeline`, `.tlLane`, `.tlTiming`, `.tlTransport`; a portrait layout takes the lower 46% of the screen |
| Score format | `src/vfx/score.js` | `compose`, `validate`, `curve`, `sample`, `startOf`. 60 fps, two markers, half-open clip windows |
| Sheets | `player-sheets.js`, `hostile-sheets.js`, `boss-sheets.js` in `src/vfx` | Helper notation that `compose` expands. The editor never writes it |
| Library, edits | `src/vfx/library.js`, `src/vfx/edits.js` | `readEdit` locks `id, actor, template, body, max, wind, tail, post, sound, livePickup, voice`. `editedScores` is empty |
| Clock | `src/vfx/transport.js` | `cuesBetween` fires a cue when the playhead crosses a clip start. `focusWeight` picks one foreground cast |
| Live consumer | `src/ui/live-scores.js` | Starts a cast from `raid.onPresentation`. Draws a warning named by `raid.onVfxWarning` (hostile attacks and four player skills) with `sample` only, from the real remaining time, so a warning never fires a cue. `clear()` drops every cast when play stops or the view is covered (`src/main.js:639`, `:733`) |
| Drawing | `src/render/score-effects.js`, `src/render/scene.js:2378` | `drawScore` is analytic: it rebuilds particles from the frame, with no stored particles |
| Pose | `scene.js:767-778` (operator), `scene.js:2390` (enemies) | Operator: `animation` bends, `movement` shifts the drawn body along its facing. Enemies: `animation` squats, **`movement` is not read** |
| Camera | `writeScoreShake` in `score-effects.js`, called at `scene.js:2868` | Only the foreground cast moves the picture, in CSS pixels, scaled by the player's shake setting. Native `kick()` is a separate path (`scene.js:517`) |
| Sound | `src/ui/score-audio.js` | One quiet oscillator follows `rumble + tailTone` of the foreground cast |
| Tests | `vfx-timeline`, `vfx-sheets`, `vfx-foreground`, `vfx-score-families`, `vfx-live-release`, `vfx-render-review`, `vfx-switchyard-overhaul`, `vfx-continuous-world` | No DOM test exists. The editor UI is exercised only by `tools/capture-vfx-sheets.mjs` in headless Chrome |
| Audit | `tools/audit-vfx-cadence.mjs` | A fingerprint per score of draw-command counts every quarter frame, and one of clip layout |
| Catalog | [timeline-optics-inventory](skills/game-design/domains/vfx-rhythm/operations/score-impact/cases/timeline-optics-inventory.md), [score-impact](skills/game-design/domains/vfx-rhythm/operations/score-impact/SKILL.md), `docs/vfx-sheets/README.md` | 94 scores. Some catalog text still says 92; leave the old receipts as they are |

**Census (E2).** 94 scores (25 player, 69 hostile), 993 clips. 875 clips have two keys, 118 have three to six. Easing is per clip: `easeOut` 700, `easeIn` 199, `exp` 94 (all shake), `step` 0. Every score has exactly **one** shake clip. 28 scores have two to four release body packets. All 94 cues sit on `hit`. `voice` is allowed but has no clip.

## 3. How John's topics work today

### 3.1 Keyframes
Integer clip-local frames, `[frame, value]`, first at 0 and last at `length`. One easing for the clip, applied again in each segment. They are edited as JSON text. Changing `length` without also editing the last key is refused, because the last key must equal `length`. An `exp` segment does not reach its next key: in a probe it reads 2.18 just before a key of 2 (E2). With today's two-key shakes the step is small; a multi-key `exp` clip would show a jump.

### 3.2 VFX lifetime
- `life` is an integer on `trail` (3 to 10 frames shipped) and `dust` (6 to 23 for player scores, 3 to 15 for hostile ones). It may not exceed the clip `length`. Player scores give `glint` a `life` of 1. Nine hostile scores have a `glint` without `life`, which is legal for template B (E2).
- The inspector writes only offset, length, keys and easing, so **`life`, `moveRate`, `noise`, `drift`, `shape` and `tau` cannot be edited in it**. An author has to export JSON and edit it by hand.
- `scaleRate` must equal `2 × moveRate`, and for player scores `glint.life < trail.life < dust.life`.

### 3.3 VFX burst timing
- **Body packets.** Each `stroke(...)` is a short `body` clip. Barrage has four (release +0, 5, 10, 15). Adding or removing one is already legal (E2); the editor has no command for it.
- **Particles.** Filaments (10) and dust cards (8 for players, 4 for hostiles) are born at **even spacing** over `length - life` (`score-effects.js:102` and `:130`). No author can put six at once, wait, then four.
- **Sound.** One cue, at contact. A cue on a packet is refused by the validator (E2).

### 3.4 Camera shake
- The first shake in Dissipation is locked: at release, 12 frames, two keys ending at 0, peak above 0 and at most 6 px (player) or 7 px (hostile), `tau` 2.2 or 2.5.
- **Validator hole (E2).** The check uses `find`, so only the *first* release shake is locked. A second shake 12 frames later with a peak of **11 px** or a `tau` of 9 was **accepted** by `readEdit`. So was a 12 px shake in the Anticipation of a player score. No shipped score has a second shake, so closing the hole changes nothing shipped.
- Two casts never add their shakes. The foreground cast wins.

### 3.5 Character displacement
- `movement` is a scalar, at most ±1. The scene reads it as metres along the facing of the **operator only**. It is drawn, not simulated: position, aim and hits do not change.
- 29 clips, all in player scores. A `movement` clip on a hostile score would validate and do nothing.
- Real dashes, lunges and charges are simulation (`src/sim`) and have their own catalog owner (physical-motion).

### 3.6 Spawn and disappear
- **Generation** is a clip start, or a particle birth inside it. **Disappearance** is a clip end, or a particle reaching `life`.
- Only clips that end at the score's last frame must settle to 0. Other clips may end at any value. That is often intended: a decal stops at contact.
- `Transport` can start one cast but cannot stop one cast. Once started, a cast plays to `end`, even if its actor dies. `Transport.clear()` drops **all** casts at once; `LiveScores` calls it when play stops or the view is covered. A warning disappears as soon as its timer returns 0 (cancelled). The transport keeps 32 casts; the 33rd removes the oldest **and its cue, if that cue has not fired yet** (E2).
- Objects that exist in the game (a sentry, a pool, a summoned body) are created and removed by the simulation, never by a score. The score draws an accent on that event.

### 3.7 Editor against live

| Question | Editor | Live cast |
|---|---|---|
| Wind-up speed | Authored speed | Player, no warning: `pickupFrames`, at most 4 frames, 1 for `burstRifle`. **17 of 25 are shortened** (Barrage 16 to 4, Piercing Line 24 to 4) (E2). Player with a warning (`seamThrust`, `offsetBreak`, `latchcut`, `witherCloud`) and every hostile: the last authored frames, drawn from the real warning timer, then the cast starts at `wind - 1` |
| Where a cast starts | Any frame | Frame 0, or `wind - 1` for a marked or already wound-up attack and for `markerGrenade` |
| Cue in the wind-up | Refused by `validate` (only the contact cue and a recorded voice lead are allowed) | Would be skipped from `wind - 1`; the validator rule is what prevents it (E2) |
| Laser | Straight line from the actor | The real traced segments |
| Foreground | The single cast | `focusWeight` among all casts |
| Motion setting | `steady` follows the system preference | The player's settings |

### 3.8 Drafts and safety
- Drafts are saved in `localStorage` under `vfx-score:3:<id>`, only by Apply.
- If a saved draft no longer validates, `load()` catches the error and shows the shipped score **with no message** (`vfx-timeline.js:49`, E1). The text is still in storage, and the next Apply overwrites it.
- `readEdit` accepts unknown score fields, unknown clip fields and a meaningless third element in a key (E2). A mistyped field passes in silence.

### 3.9 Corrections to the launch notes
- `sample()` does let the later clip win on overlap (E2: 0.85 becomes 0.1), but `validate` refuses overlap on one channel. No valid score overlaps.
- The second shake described in 3.4 is accepted today. "Mandatory" is true of the first one only.
- "Camera" in this score is a pixel offset of the final picture. There is no authored camera path, and this plan does not add one.

## 4. Methods studied, as ideas

General ideas about motion editors and animation montages. The public Theatre.js manual was read as a summary of concepts (sequences, projects, advanced, studio pages). Unreal ideas are general knowledge; no Unreal source, documentation page or file was opened. Nothing below describes another tool's layout, code or names, and Astra must not look for one to imitate.

| Idea | Already here | What this project should take |
|---|---|---|
| A playhead over a fixed range that can be scrubbed and looped | Scrub yes, loop no | Loop, slow speeds, loop one phase (TE8) |
| A value is constant until it is made to vary over time | A clip with two equal keys is constant | Say it plainly: "constant" and "curve" are states of one clip, with one action to switch (TE4) |
| Values are edited where they are seen | No: JSON text | Key handles on the lane (TE3) |
| Easing between two particular keys | One easing per clip | Optional easing per key (TE6) |
| Editor and runtime read the same exported data | Yes: `compose`, `validate`, `sample` | Keep. The editor must never have its own sampler |
| An event at one instant | `hit`, `glint`, cue | Show it as a marker, not as a one-frame bar |
| An event with a duration, with a begin and an end | Every clip | Show it as a bar with two handles |
| Named sections of one performance | Three phases | Phases **are** the sections. Do not add a second section system |
| Separate layers so that one performance does not cancel another | Channels, plus one foreground cast | Keep. Overlap between casts belongs to X-ESC-VFX-1 V7 |
| Blending in and out at the edges | Keys | Edge tools that write ordinary keys (TE3) |

**Why no general event system.** In a montage, an event may run game logic. Here the simulation decides hits, spawns and damage, and the score only draws the result. A general event list would invite gameplay into presentation data, and it would have to be rebuilt on every reverse seek. Clips are already windows and markers with a closed list of effects.

**Theatre.js as a dependency: no, by default.** It would bring a second state format, a second clock and a second editor beside a validator that already knows this game's rules. It would still need a mapping to 13 channels, markers and phase locks. It stays an optional choice for John (decision D5).

## 5. Recommendations

### 5.1 Lane families (no format change)

| Family | Channels | Kind | What the editor allows |
|---|---|---|---|
| **Contact** | `hit`, `glint`, `voice` | Instant | Shown as markers. Position locked at contact (`voice`: three frames before). `glint` gain editable |
| **Camera** | `shake` | Duration, locked | One control: peak, from above 0 to the cap. Time, length and `tau` are shown with a lock and the reason |
| **Body packets** | `body` | Duration | Move, trim, add, copy, repeat, remove; shape select in Dissipation. Appear and disappear edges |
| **Emission** | `trail`, `dust` | Duration with births | Window, `life`, speed, wobble, drift, birth frames |
| **Curves** | `movement`, `animation`, `orbit`, `decal`, `rumble`, `tailTone` | Duration | Keys, easing, trim, move, add, remove |

Families are a lookup from channel to family in editor code. They are **not** saved in the score. Phase headings stay: rows are grouped by phase first, then by family.

### 5.2 Editing time-varying values
- Keys are handles on the lane: drag in time and value, snap to whole frames, clamp to the channel's range. Double-click adds a key. Delete removes an inner key; the first and last keys cannot be removed.
- The JSON field stays as an advanced field, because `tools/capture-vfx-sheets.mjs` uses it and it is precise.
- **Every edit goes through one path:** a pure operation makes a clone, `validate` judges it, then the draft changes. A refused edit leaves the draft untouched and shows the validator's sentence.
- **Trim rule.** Keep inner keys with `frame < newLength`, then write the last key as `[newLength, oldLastValue]`. Never scale keys silently. "Stretch keys" is a separate command that rounds to whole frames and refuses if two keys collide.
- **Easing per key (TE6, format addition, decision D6).** A key may be `[frame, value, ease]`. `ease` governs the segment that **starts** at that key. Absent means the clip's easing. Allowed values: `easeIn`, `easeOut`, and `step` only on `movement`, `decal`, `rumble` and `tailTone`. `exp` is never per key. `shake` may not use it. `dust` keeps `easeOut` only. The final-rest rule is judged on the new result.

### 5.3 Sampling and overlapping windows
- Keep "no two clips of one channel overlap in one score". `clips[channel]` is one clip, and the body shape, trail and dust code depend on that. The editor clamps a dragged clip to its neighbour's edge and to its phase.
- `sample()` and `Transport` do not change in any TE package. Only `curve()` changes (TE6), and only for keys that have a third element.
- Two looks at the same time (a gate and a crown) need a second body channel. That is **not** recommended now: it changes the draw cost, the foreground rules and 94 scores' assumptions.
- Overlap between casts stays with `focusWeight` and belongs to V7.

### 5.4 Camera shake
- Keep the lock. Add the peak control. Close the hole (TE7): **exactly one** `shake` clip per score, so the existing cap and `tau` rule cover it.
- A second accent (for example the last packet of Barrage) is a real wish and also a comfort question. It conflicts with "one accent" thinking in V7 and V8. It is decision D1, and TE7 must not add it.
- If John accepts V2 of X-ESC-VFX-1 in a form that removes shake from M1 scores, the rule becomes "exactly one, or none for a local score". TE7 must read the V2 result first.

### 5.5 Character displacement
- Label the lane "movement, metres along facing, drawn only". Print the current offset in metres beside the frame counter, so the offset can be read without a new drawing path.
- `addClip` refuses a **new** `movement` clip on a template B score, with the reason "enemies do not read movement". Do not add this to `validate`.
- Sideways offset, hostile offset and simulated movement are decision D2.

### 5.6 VFX lifetime
- Number fields for `life` (`trail`, `dust`; `glint` shown only), speed (`moveRate`, which writes `scaleRate = 2 × moveRate` in the same edit), wobble (`noise.amp`, `noise.hz` below 5), `drift` and `axis`.
- On the lane, draw the birth span (`length - life`) and the last particle's fade as two shades of the same bar, so lifetime is visible without playing.
- `glint.life`, where present, is shown locked at 1.

### 5.7 Burst timing
- **Packets:** a "Repeat" command on a `body` clip: copies (1 to 5), gap in frames, gain factor per copy (0.5 to 1). It writes ordinary clips and is refused as a whole if any copy breaks a rule. Nothing new is saved.
- **Particles (TE5, format addition):** an optional `births` on `trail` and `dust`: a non-decreasing list of whole clip-local frames. Rules: 1 to 10 entries for `trail`, 1 to 8 (A) or 1 to 4 (B) for `dust`; each from 0 to `length - life`. Equal entries are a burst.
- The renderer takes `tr.births ? tr.births[j] : <today's formula>` and loops over the list length. The index `j` still chooses angle and position, so a particle keeps its place. The draw is still a pure function of the frame, so reverse seeking works.
- Extra sounds per packet are decision D4. Native events already own many of those sounds, and `LiveScores` claims them one by one, so a second cue can double a sound.

### 5.8 Spawn and disappear

| Author's word | Saved as | Playback |
|---|---|---|
| Appear (a body packet) | First keys. "Cut" starts at full gain; "Rise n" adds a key at frame n | Same in the editor and live |
| Disappear (a body packet) | Last keys. "Cut" ends at the held gain; "Fade n" adds a key n frames before the end and ends at 0 | Same |
| Generate particles | `births` | Same |
| Particle disappears | `life` | Same |
| The whole effect disappears | Score `end`; final clips return to 0 (existing rule) | Same |
| A game object appears or disappears | **Not in a score.** Simulation event, then a score starts | The editor previews the accent on a placeholder anchor, as today for `markerGrenade` and `deploySentry` |
| Stop early because the owner died or was interrupted | Does not exist. Decision D3 | Today the cast plays out |

The editor lists, as advice and not as a rule, each clip that ends in Dissipation above 0.05 with no following clip of the same channel: "cuts off at gain x". Anticipation and Impact are left out, because ending at contact is normal there.

### 5.9 Preview that tells the truth (TE8)
- A select with three modes: **Authored**; **Live** (passes `pickupFrames(score)` to `Transport.start` from frame 0); **Warned** (the Anticipation frames are sampled as `LiveScores.windups` does, at authored speed, and the cast then starts at `wind - 1`). It uses the real `Transport`, not a copy.
- Default mode per score: **Warned** for every template B score and for the player scores named in an `onVfxWarning` call in `src/sim`; **Live** for the other player scores. The list comes from one exported constant in a new `src/vfx/warned.js` that `live-scores.js` does not need to read; TE8 adds a test that compares the constant with a scan of `src/sim`.
- Where the live wind-up is shorter, show "live: 4f of 16f" beside the Anticipation heading. Do not show it for a warned score.
- Loop all, loop phase, and speeds 1, 0.5 and 0.25. Speed scales the seconds given to `Transport.advance`; it never changes the score. Cues are muted below speed 1.

### 5.10 Drafts
- **Every accepted change is stored at once**: Apply, the end of a drag, an inspector field, undo and redo all write the `vfx-score:3:<id>` draft. The storage key and the export format stay as they are. The header shows "Draft saved" or the refusal sentence.
- After every accepted change the inspector is rebuilt from the draft, so Apply can never write stale field values over a drag.
- Undo and redo, 100 steps per score, in memory. The history itself is not saved; a reload starts a new history from the stored draft.
- A stored draft that fails validation shows its reason, offers "Export the stored draft" and "Discard", and is never overwritten without one of those choices.
- Import JSON: paste or file, through `readEdit`. Shipping an edit still means putting the export into `src/vfx/edits.js` by hand.

## 6. Compatibility contract for every TE package

1. A score without the new optional fields samples and draws exactly as today. Proof: the `cadence` and `layout` values of `node tools/audit-vfx-cadence.mjs` are equal for all 94 scores before and after. On this tip, the text made of `id cadence layout` lines (one per row in output order, a newline after each) has SHA-256 `32da1eae373de90e2dab89478e25754eb5ddd6f6d7ea043ab29485e9f03d6b49`. That audit counts draw commands and does not compare positions, so TE5 and TE6 also compare `sample()` and the draw arguments (see their tests).
2. If V1, V2 or another package lands first, take a new baseline on the new parent. Do not force the old hash.
3. `readEdit` identity fields, the marker rule, the phase boundaries, the 2 or 3 frame Impact window, channel ranges and channel-count floors are unchanged.
4. The removed optics stay removed: no grade, flash fill, invert, freeze, zoom, distortion or line channel (t496u, `vfx-timeline` test 3).
5. The channel list does not grow.
6. `tools/capture-vfx-sheets.mjs` depends on these editor details, so keep them: the `data-*` names `score, play, seek, tracks, keys, length, apply, reset, export, status`; lane buttons whose `textContent` is exactly the channel name, in score order, because the tool picks the i-th match; a frame callback **named `tick`**; the status text `Curve saved`; a refused length of 999 whose message contains "phase", so the length field must not clamp silently; and on load, playback without loop, in Authored mode at speed 1. Put new lane labels outside that button, or change the tool in the same package and say so.
7. `zh-CN.js` belongs to X-I18N. The test "literal messages have Chinese translations" scans every `t('…')` in `src`, so a new English string makes it fail until X-I18N adds the entry. Each UI package lists its new keys in its report and shows that this is the only failing test. Do not hide a key from the scan.
8. The editor's look follows the project's flat technical style.

## 7. Packages for official Astra, after John accepts

Small and separate. Do not combine them. Each one ends with the eight `test/vfx-*.test.js` files, its own tests, the cadence comparison, and the full suite.

**Order:** TE0, TE1, TE2, TE3, TE4, TE8, TE5, TE7, TE6. TE1 to TE4 and TE8 give most of what John will notice and do not change the score format.

| Package | Format change | Touches a V-package file | Size |
|---|---|---|---|
| TE0 baseline tests | no | no | XS |
| TE1 edit operations | no | no | S |
| TE2 draft safety, undo, import | no | no | S |
| TE3 lanes, handles, packets | no | no | M |
| TE4 typed inspector | no | no | S |
| TE8 live preview, loop, speed | no | no (reads `library.js`) | S |
| TE5 particle births | optional `births` | `score.js` (V2) | S |
| TE7 one shake, strict fields | stricter import | `score.js` (V2) | XS |
| TE6 easing per key | optional third element | `score.js` (V2) | S |

**Boundary with X-ESC-VFX-1.** V0 works in its own worktree and owns `test/feel-contact.test.js`. Its branch also edits `skills/game-design/domains/vfx-rhythm/operations/score-impact/SKILL.md`, which this package edits too (one inserted paragraph); a three-way merge of the two was clean in the review, and whoever merges second checks it. No TE package edits that file, the probe it came from, `library.js`, `transport.js`, `live-scores.js` or any sheet. TE5, TE6 and TE7 edit `src/vfx/score.js`, which V2 also edits: run them in sequence with V2, never in parallel. V2 was written against `c1af95cb`. This tip has since removed picture holds and lens channels (`c34faa6`), so V2 needs re-reading before anyone starts it. That is not part of this plan.

### TE0. Pin the authoring contract
- **Files:** `test/timeline-contract.test.js` (new).
- **Tests:** 94 scores; one shake per score; no `movement` in template B; the accepted and refused edits of the receipt's `validator` block, with a comment on each row that a later package flips. `secondShakePeak11`, `secondShakeTau9`, `anticipationShakeOnPlayer12`, `unknownClipField`, `unknownScoreField` and `thirdElementInKeys` become refused in TE7. In TE6 a valid easing name as third element becomes accepted again, and `thirdElementInKeys` (a meaningless name) stays refused.
- **Done when:** green on an untouched tip.
- **Must not change:** any file in `src`.

### TE1. Pure edit operations
- **Files:** `src/vfx/score-edit.js` (new), `test/timeline-edit.test.js` (new).
- **Contract:** every function takes a score and returns `{score}` or `{error}`. It clones, edits, calls `validate`, and never changes its input. Operations: `moveClip`, `trimClip` (start or end), `stretchClip`, `setKey`, `addKey`, `removeKey`, `setField` (with the `moveRate`/`scaleRate` pair), `addClip`, `copyClip` (within one score), `copyClipFrom` (from another score: phase, channel and keys come along; the trigger is set for the target phase), `removeClip`, `repeatClip`, `setEdge` (cut, rise, fade), `makeConstant`. Clips are addressed by index. `family(channel)` returns the table of 5.1.
- **`addClip(score, channel, phase, offset)`** starts from a table of starting clips per channel in `score-edit.js`: a short two-key clip in the channel's range with the easing the validator requires, plus `life`, `moveRate` and `scaleRate`, or `noise` and `drift`, for emitters. The validator then judges it as usual. `addClip` refuses `movement` on template B (5.5), and `hit`, `glint`, `voice` and `shake` everywhere, because those are locked.
- **Tests:** input deep-equal after every success and every refusal; trim keeps the last value; `addClip` gives a valid score for every unlocked channel in at least one phase of `barrage` and `walker.slash`, or a named refusal; `repeatClip` on Barrage's last packet with a gap that overlaps is refused as a whole; removing the only shake, `hit` or `dust` is refused by the validator's own message; for each of the 94 scores, a `copyClip` then `removeClip` round trip is equal or the copy is refused.
- **Must not change:** `score.js`, the UI.

### TE2. Drafts that cannot vanish
- **Files:** `src/ui/timeline-drafts.js` (new: undo stack, load, store, import; storage is passed in so that Node can test it), `src/ui/vfx-timeline.js`, `src/ui/style.css`, `test/timeline-drafts.test.js` (new).
- **Behaviour:** section 5.10. Keys: Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z, ignored while a text field has focus.
- **Tests:** an invalid stored draft is reported and its stored text is byte-equal afterwards; every accepted change and every undo or redo leaves storage equal to the shown draft; 101 edits keep 100 steps; undo after a refused edit changes nothing; an import with another `id` is refused by `readEdit`.
- **Acceptance:** the round-trip block of `tools/capture-vfx-sheets.mjs` passes unmodified.
- **Must not change:** the storage key, `readEdit`, the export format.

### TE3. Lanes you can edit
- **Files:** `src/ui/timeline-lanes.js` (new; moves the lane code out of `vfx-timeline.js`), `src/ui/vfx-timeline.js`, `src/ui/style.css`, `test/timeline-lanes.test.js` (new, for the pure frame-to-pixel functions).
- **Behaviour:** sections 5.1, 5.2, 5.5 (the offset readout) and 5.8. Drag a bar to move it, drag an edge to trim it, drag a key. Add, Copy, Repeat and Remove buttons for the selected clip. Left and right arrows nudge the selected clip by one frame; Delete removes the selected key, or the clip if no key is selected. These keys are ignored while an input, select or the seek slider has focus. Everything has a button or a field too, so nothing needs a mouse drag. A drag shows a preview and commits **once** on release, as one undo step.
- **Tests:** pixel to frame to pixel is stable at widths of 120, 400 and 1200 px; a drag past the phase edge clamps; a drag onto a neighbour clamps.
- **Acceptance:** a recorded headless-Chrome run: move a Barrage packet by 2 frames, repeat it once, undo twice, and compare the JSON with the start. Landscape 1280 × 720 and portrait 390 × 844 both show a lane and the inspector without horizontal page scroll.
- **Must not change:** contract item 6. Locked clips (contact, shake) do not move and say why.

### TE4. An inspector that knows the clip
- **Files:** `src/ui/timeline-inspector.js` (new), `src/ui/vfx-timeline.js`, `src/ui/style.css`; the field table (name, range, locked reason) lives in `src/vfx/score-edit.js` and is tested in `test/timeline-edit.test.js`.
- **Behaviour:** sections 5.4 (peak only), 5.6 and the shape select. "Make constant" (`makeConstant`) sets every key to the first value and is one undo step. There is no separate "make curve": add keys, or undo. The Dissipation cut-off advice of 5.8.
- **Tests:** for each channel, each field's lowest and highest offered value is accepted by `validate` on at least one shipped score that has the channel; the shake peak maximum is 6 for A and 7 for B; a speed edit always changes both rates.
- **Must not change:** offset, length, keys and easing keep their current fields.

### TE8. Show the live speed
- **Files:** `src/vfx/warned.js` (new, one constant), `src/ui/vfx-timeline.js`, `src/ui/style.css`, `test/timeline-preview.test.js` (new).
- **Behaviour:** section 5.9. The fixed camera and the audio path stay. No new clock: `Transport.advance` with scaled seconds.
- **Tests:** the warned constant equals the scan of `onVfxWarning?.('…'` names in `src/sim` (the probe does the same scan); Barrage reaches contact after 4 reference frames in "Live" and after 16 in "Authored"; Offset Break defaults to "Warned"; from `wind - 1`, `walker.slash` takes 1 reference frame and `markerGrenade` 0.5 (it starts at `wind - 1` and its wind-up runs at 8/4 speed); at half speed contact takes twice the wall time and the cue list is empty.
- **Must not change:** `library.js`, `transport.js`, `live-scores.js`, any file in `src/sim`. If V1 changes `livePickup`, this package shows the new values with no edit.

### TE5. Burst timing for particles
- **Files:** `src/vfx/score.js` (`validate` only), `src/render/score-effects.js` (the two birth lines and their loop limits), the emission fields in `score-edit.js` and `timeline-inspector.js`, birth ticks in `timeline-lanes.js`, `test/timeline-births.test.js` (new).
- **Tests:** absent `births`: draw arguments deep-equal to the parent commit for all 94 scores at every quarter frame (record a digest before editing); `births` set to today's evenly spaced values, where those are whole numbers, draws the same; `[0,0,0,6,6]` draws 3 filaments at frame 0 and 5 at frame 6 when `life` is above 6; seek forward, back and forward gives equal calls; out-of-range, decreasing, fractional, empty and too-long lists are refused; a laser with traced segments still draws inside its segments.
- **Must not change:** counts of 10, 8 and 4 when absent; any sheet. No shipped score uses `births` in this package.

### TE7. One shake, no silent fields
- **Files:** `src/vfx/score.js` (`validate`), `test/timeline-contract.test.js` (flip the marked rows).
- **Change:** exactly one `shake` clip, which must be the release shake. A closed list of clip fields: `phase, channel, trigger, offset, length, easing, keys, cue, life, tau, shape, axis, drift, moveRate, scaleRate, noise`, plus `births` if TE5 has landed. A key has exactly two elements until TE6 lands. Unknown **score** fields: first list the fields that `compose` really writes for all 94 scores, then close that list too.
- **Tests:** all 94 scores and every `JSON.parse(JSON.stringify(score))` still validate; the second-shake rows are refused.
- **Depends on:** TE2, so that an old draft that becomes invalid is shown and not lost; V2's outcome (5.4).
- **Must not change:** the peak caps, `tau`, the 12-frame length.

### TE6. Easing between two keys. Needs decision D6
- **Files:** `src/vfx/score.js` (`curve`, `validate`), the key part of `score-edit.js` and the UI, `test/timeline-easing.test.js` (new).
- **Change:** section 5.2.
- **Tests:** `sample()` deep-equal to the parent for all 94 scores at every quarter frame; a key easing equal to the clip easing gives the same samples as none; `step` on `body` is refused; any third element on `shake` is refused; the final-rest rule still refuses a cliff made with `step`; trim and copy keep the third element.
- **Must not change:** how two-element keys are read.

### Not in any package
A camera path, full tangent handles, a second body channel, blending between scores, a general event list, writing into sheet source files from the browser, retuning a shipped score, and Theatre.js.

## 8. Decisions for John

No default below is accepted until John says so. The plan works with every "default" left in place.

| ID | Question | Default in this plan | If yes |
|---|---|---|---|
| **D1** | May a score have a second, smaller camera accent (for example the last Barrage packet)? | No. One recovery shake | A new package after V7, with a px cap, a rest time and a comfort check by a person |
| **D2** | Should displacement go further: (a) sideways for the operator, (b) drawn offset for enemies, (c) real simulated movement from the timeline? | None of them | (a) and (b) are small drawing packages. (c) is a combat retune and needs its own design |
| **D3** | Should an effect stop early when its owner dies or is interrupted? | No. It plays out | A `Transport` stop with a short fade, after V7. Say for which events |
| **D4** | May body packets have their own sounds? | No. One contact cue | Needs a rule for who owns each sound, because native events already play many of them |
| **D5** | Theatre.js as a dependency? | No | A separate study of size, licence and state mapping first |
| **D6** | Easing per key (TE6)? | Recommended, last in the order | It makes the score format a little larger for good. Without it, authors add more keys |
| **D7** | Who may retune shipped scores with the new tools, and when? | Nobody in these packages | One score family per package, with before and after captures |

V9b (early-press buffer) and the hold ledger of X-ESC-VFX-1 also wait for John. This plan does not touch either.

## 9. Is this detailed enough for Astra?

**TE0 to TE4 and TE8: yes**, after John accepts this plan. They name files, operations, tests and limits, and they need no open decision. **TE5: yes**, in sequence with V2. **TE7: yes, with one condition**: someone must first settle whether V2 will remove shake from M1 scores. **TE6: only after D6.** D1 to D4 and D7 have **no** package on purpose.

## 10. What remains unknown

- Nobody has used the new lanes. Drag precision, text size and the order of controls need John at the editor after TE3 (E3). Ask: could you find the packet, could you move it, did undo do what you expected?
- No browser ran in this study. The UI facts are read from source.
- The preview shows one cast on one fixed camera. It cannot show crowded fights.
- Dragging on a touch screen is not a goal here; fields and buttons must be enough there.
- The cost of redrawing lanes during a drag was not measured.
- The Theatre.js notes come from a reading of public pages; the pages that were read did not describe events or markers.
- The warned-skill list is a text scan of `src/sim`. A warning raised in another way would be missed.

## 11. Provenance

Ideas only. No Theatre.js or Unreal Engine source was opened, copied or added. Later implementers work from sections 5 to 7 of this document, with no other editor open beside the code.

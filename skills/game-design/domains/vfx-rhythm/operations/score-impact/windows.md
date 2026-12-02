# Window lookup: X-VFX-TL-1 at 60 Hz

Use this sheet with [score-impact](SKILL.md) and the [worked examples](cases/worked.md). The values are **editor durations**, not damage delays. For a row `w / h / d`, read Anticipation `[0,w)`, Impact `[w,w+h)`, Dissipation `[w+h,w+h+d)`. Piercing Line's live pickup and committed warning exceptions are in the examples. At 120 Hz preserve wall time, not the count of display refreshes.

Source: X-VFX-TL-1 `28592f16057c935b27377ac679c860d643695e1a`, `src/vfx/{library,score,edits}.js`. The two inventories in the Mini prologue handoff `REPORT-X-VFX-TL-1.md` (SHA-256 `6fd3c4c5dca2b1b3621b1924d43fe74e94b649fb01bb6849cec292aaf457471f`) supply the matching row names, body and sound. These 92 rows are instances of A/B. At this pin the committed override list is empty. They do not establish that 92 distinct sheets were hand-authored or that 92 attacks were played live. For timing on the later X-VFX-SHEETS-1 pin, start with [the repeated muzzle, finisher, placement and emitter cases](cases/sheets-1.md); do not apply this TL lookup to that revision.

## Template A: 24 kit actions and one Blade finisher

Ordinary = 30 phase-local clips on 19 distinct channels; maximum emphasis (R or third Three-Strike contact) = 31 on 20. Both counts include the one conductor; do not count a channel twice because it has recovery keys.

| Kit | Score ID | Anticipation / Impact / Dissipation (frames) |
|---|---|---|
| seamwright | `seamThrust` | 7 / 2 / 19 |
| seamwright | `fuseTack` | 14 / 2 / 28 |
| seamwright | `slipStep` | 6 / 2 / 21 |
| seamwright | `patternDouble` | 27 / 3 / 44 |
| surveyor | `tracerIndex` | 6 / 2 / 18 |
| surveyor | `offsetBreak` | 16 / 2 / 30 |
| surveyor | `chainStep` | 7 / 2 / 24 |
| surveyor | `datumStake` | 22 / 3 / 42 |
| rifleman | `burstRifle` | 6 / 2 / 18 |
| rifleman | `piercingLine` | 24 / 2 / 38 |
| rifleman | `tacticalRoll` | 6 / 2 / 22 |
| rifleman | `barrage` | 26 / 3 / 46 |
| blade | `threeStrike` | 7 / 2 / 19 |
| blade | `threeStrike.finisher` | 10 / 3 / 31 |
| blade | `latchcut` | 14 / 2 / 26 |
| blade | `lunge` | 6 / 2 / 21 |
| blade | `shearwake` | 25 / 3 / 45 |
| summoner | `markerGrenade` | 9 / 2 / 22 |
| summoner | `deploySentry` | 14 / 2 / 30 |
| summoner | `tacticalHop` | 7 / 2 / 19 |
| summoner | `switchyardFlight` | 25 / 3 / 43 |
| toxic | `toxicSpit` | 7 / 2 / 23 |
| toxic | `witherCloud` | 17 / 2 / 34 |
| toxic | `acidSlide` | 7 / 2 / 24 |
| toxic | `plagueBurst` | 24 / 3 / 46 |

## Template B: 67 monster, boss, affix and lurker presentations

Each ID has 11 phase-local clips on eight channels including the conductor. To look up an ID, join the family in the first column to a suffix in its row: `regent.draft` is **4 / 2 / 30**. The common duration families expose the template reuse; different payloads do not establish different rhythms. A dash means that family has no score in that column.

| Family prefix | 2 / 2 / 18 | 3 / 2 / 24 | 4 / 2 / 30 |
|---|---|---|---|
| `walker` | — | `slash` | — |
| `mite` | `pounce` | — | — |
| `spitter` | `pool` | `spit` | — |
| `skitter` | `leap` | — | — |
| `brute` | `wall` | `charge` | `slam` |
| `mote` | — | — | `beam` |
| `lobber` | `landing` | `shell` | — |
| `titan` | — | `call` | `slam`, `wave` |
| `hollow` | — | `burst` | — |
| `shrike` | — | `dive` | — |
| `coilwick` | — | `arc` | — |
| `slabback` | — | — | `slash` |
| `buffer` | — | `slash` | — |
| `rimepump` | — | `shot` | — |
| `bellows` | `landing` | `drop`, `skim` | — |
| `spindle` | — | `field` | — |
| `matron` | `crush`, `snare`, `fall`, `stagger` | `swipe`, `rain`, `roar`, `portal`, `sac`, `fan`, `rush`, `web`, `egg`, `hatch`, `cyst`, `surface` | `slam`, `swing`, `lastBrood`, `intro`, `transition` |
| `regent` | `stagger` | `swipe`, `portal` | `slam`, `draft`, `roar`, `intro`, `transition` |
| `elite` | `trail`, `plate`, `blink` | `orb`, `death`, `leech`, `hive` | — |
| `lurker` | `ambush`, `rifle` | `direct`, `escape`, `crowd`, `heelprint`, `assimilate` | — |

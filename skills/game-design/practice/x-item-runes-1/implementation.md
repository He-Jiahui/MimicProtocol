# Implementation practice: what bought strength?

The baseline is the design on `a1057e6`. Diagnose the disagreement before choosing a knob:

| Event × channel × importance | Starting observation | Intervention / falsifier |
|---|---|---|
| Sentry shot, stake pulse or late Venom × damage-to-charge × high | A press ticket spends once; the printed label cannot distinguish two Offset Break origins. | Keep damage label fixed; vary actual origin. Exercise the live carriers from all six kits. |
| First reward × action × high | An empty half affords no choice if it never fires. | Every first raid option grants two L1 halves: class-supported sensor and damage effector. Unpaired later halves use half-strength stock needle or 10 points/s in combat. |
| Repeat grant × meter/draw × high | A burst can either lose its remainder or create hundreds of rendered effects. | Compare 30, 35, and 2,890 points at cost 10. The counts and damage must conserve the spend, independent of a six-effect drawing budget. |
| Eight additional picks × levels × medium | The old 16→24 pick interval bought only one median level. | Freeze random seeds and pace. Reduce catch-up, compare levels **and** late offense, and record the weak tail. |
| Ready recipe × station payment × high | The station could lock without using a card. | Count station uses, pending draws, piece levels and locked rows independently before and after reserving and picking. |
| Proc × world/HUD/audio × importance by cost | Six tight meters and frequent flashes can compete with threats. | 3+3 geometry, 500 ms minimum strip highlight separation, 1.2 s bright count, 6 draws/row/step, 24 active effect objects. Test the effect slider at zero while leaving enemy telegraphs active. |

`growth.mjs` uses seed 7, 2,000 runs per policy × pace and common full-pace supply; it is a paper comparison, not the live drafter. In particular it uses class-pooled rates, a simplified first pick, freely optimized or arrival-order pairing, and ignores pool saturation, real positioning, swaps, level-dependent target coverage and the advanced verbs. Reproduce the baseline using its **original defaults**; reproduce the amendment with:

```sh
node skills/game-design/practice/x-item-runes-1/growth.mjs .6 .8 1 1 8 1 best .5
node skills/game-design/practice/x-item-runes-1/growth.mjs .6 .8 1 1 8 1 arrival .5
node skills/game-design/practice/x-item-runes-1/bounds.mjs .6 .8
node tools/accessory-pace.mjs invulnerable:rifleman
```

| Measure | Design | Amended |
|---|---|---|
| κ / offense exponent / F cap | 0.60 / 0.65 / 8 | 0.60 / **0.80** / 8 |
| Catch-up fraction | 0.85 | **0.50** |
| Random 30-min median levels, 16 / 24 / 41 picks | 33 / 34 / 45 | **20 / 27 / 45** |
| Full pace best pairing, recipe median vs HP, 10 / 15 / 20 / 30 min | 1.75 / 1.82 / 1.81 / 1.84 | **2.02 / 2.23 / 2.31 / 2.51** |
| Full pace best pairing, random median vs HP, same times | 1.70 / 1.73 / 1.71 / 1.73 | **1.95 / 2.11 / 2.18 / 2.37** |

The chosen knob raises later damage without changing the first-zone, starting damage per point. The extra eight picks now buy seven median levels, at the expense of the slow line. At minute 30, the slow random arrival-order median is 9.80 / 9.40 = 1.04; its 10th percentile is 6.84 / 9.40 = 0.73. At minute 2 the slow random median is 0.91×. The weaker tail and deeper areas remain intended risks. See [best](implement-growth-best.txt), [arrival](implement-growth-arrival.txt), and the [flood/volley calculation](implement-bounds.txt). The flood uses exactly 54,000 updates, with initially empty buckets. L20's six modeled rows spend 1,159 points/s; **this is a six-row scenario, not a universal numeric ceiling**. Each actual row has its own cap × affinity × sensor scale. Over any interval include starting tokens and meter remainder in the spend bound. Levels are unbounded with logarithmic returns; neither F's cap nor a fixed-level flood is a global all-level damage ceiling. The damage estimate is conditional on the tested loadout and complete hits; separate scan damage is not token spend. At 30 min, F goes from 4.29 to 6.00 in first-zone T1; deepest T3 remains 8.00. G and its cap did not change.

The [seeded live raid](implement-raid.jsonl) is a separate rig: the invulnerable Rifleman bot stopped after 120 seconds without a kill. Do not turn its partial encounter into a measured 30-minute power ratio.

**Persona hypotheses, not player feedback.** Mara, slow random drafter: the seven-level gap rewards staying for eight more draws, but her weaker tenth can fall behind monsters. Ilya, full-speed planner: 95% of recipe-model runs reached an advanced pair, median first time 8.75 min among those; whether spending a card feels worthwhile remains open. Sana, Summoner: a sentry can now pay `charge_tap` after the next skill press, unlike the old ticket; the historical four-seed rate band of 39–52 points/s is an input, not a new live measurement. Wen, low-vision player: six rows, a bright count for 1.2 s and a flash gap of at least 0.5 s are computable; none demonstrates that she can read them through a horde. Human play, physical input, visual recognition and listening are PENDING.

For the old four-level curves beside each new effect, see [numerical migration](numerical-migration.md). See [missing English keys](translation-handoff.md), [independent combat counterexamples](independent-combat-review.md), and [independent economy review](independent-economy-review.md). The reproducible browser receipts and 18 px art proof live in `art-x-item-runes/`.

# What each cast used to do to the picture

X-TIMELINE-FLASH-1. The control is the **composed** library at `c1af95cb`, including score-level additions absent in individual sheets. Enumerate `Object.values(scores)`; count IDs rather than sheet files. There are 25 player scores (24 slots plus the third Blade swing) and 69 opponent, boss and encounter scores. Inspect the producer and consumer outside this table too; [worked comparisons](unheld-contact.md) show why.

Read each row left to right. **Hold** is old whole-picture freeze → new freeze in 60 Hz reference frames; the Impact phase still lasts its original two or three frames. **I/L** gives old full-screen invert and concentration-line mix → new (the old shader used a single gain for both; neither effect now exists in the score). There was no separate white-quad gain in these sheets. **Glint** is old local `flash` → same one-frame local `glint`: a hit-point glow, not a screen fill. A nonzero glint used to be resampled over the whole hold. **Other optics** lists the maximum authored key gain per named channel over all phases; every listed track is now absent. Dashes mean the old score did not request it. Gains describe the score, not luminance, measured screen area or comfort. Shake peaks are CSS pixels; each curve runs for 12 frames from Dissipation and no longer has a frozen picture in front of it. Body, sound and shake values are retained.

| Score | Event / emphasis context | Hold (f) | I/L | Glint | Other optics (old peaks → absent) | Shake (px) | Local body / sound |
|---|---|---:|---|---:|---|---:|---|
| `seamThrust` | M1 · basic | 2 → 0 | 0/0 → 0/0 | .42 | radial .22 | 1.9 | thrust / slash |
| `fuseTack` | M2 · skill | 2 → 0 | 0/0 → 0/0 | .37 | radial .12; color .22 | 1.4 | seal / deploy |
| `slipStep` | S · skill | 2 → 0 | 0/0 → 0/0 | .21 | radial .09; blur .13 | 0.85 | wake / dash |
| `patternDouble` | R · ultimate | 3 → 0 | 1/1 → 0/0 | .88 | radial .68; color .67; zoom .035 | 4.6 | gate / ult |
| `tracerIndex` | M1 · basic | 2 → 0 | 0/0 → 0/0 | .3 | radial .18; zoom .012 | 0.95 | bolt / shot |
| `offsetBreak` | M2 · skill | 2 → 0 | 0/0 → 0/0 | .74 | radial .61; distortion .58; vignette .26 | 3.6 | rupture / break |
| `chainStep` | S · skill | 2 → 0 | 0/0 → 0/0 | .36 | radial .19 | 1.55 | chain / dash |
| `datumStake` | R · ultimate | 3 → 0 | 1/1 → 0/0 | .72 | radial .54; zoom .048 | 4.5 | seal / deploy |
| `burstRifle` | M1 · basic | 2 → 0 | 0/0 → 0/0 | .45 | radial .16; vignette .035 | 1.55 | salvo / shot |
| `piercingLine` | M2 · skill | 2 → 0 | 0/0 → 0/0 | .89 | radial .85; zoom .047; distortion .53; vignette .29 | 4.2 | laser / rail |
| `tacticalRoll` | S · skill | 2 → 0 | 0/0 → 0/0 | .18 | radial .085; blur .15 | 0.8 | wake / dash |
| `barrage` | R · ultimate | 3 → 0 | 1/1 → 0/0 | .97 | radial .73; color .54; zoom .053 | 5.3 | salvo / ult |
| `threeStrike` | M1 · basic | 2 → 0 | 0/0 → 0/0 | .43 | radial .18 | 1.65 | shear / slash |
| `threeStrike.finisher` | M1 · repeatable finisher | 3 → 0 | 1/1 → 0/0 | 1 | radial .88; distortion .68; vignette .32 | 6 | shear / slash3 |
| `latchcut` | M2 · skill | 2 → 0 | 0/0 → 0/0 | .6 | radial .45 | 2.65 | thrust / slash3 |
| `lunge` | S · skill | 2 → 0 | 0/0 → 0/0 | .48 | radial .39; blur .075 | 2.15 | wake / dash |
| `shearwake` | R · ultimate | 3 → 0 | 1/1 → 0/0 | .91 | radial .8; color .69; vignette .26 | 5.6 | storm / whirl |
| `markerGrenade` | M1 · basic | 2 → 0 | 0/0 → 0/0 | .44 | radial .24 | 1.8 | cinder / thump |
| `deploySentry` | M2 · skill | 2 → 0 | 0/0 → 0/0 | .33 | radial .12 | 1.5 | seal / deploy |
| `tacticalHop` | S · skill | 2 → 0 | 0/0 → 0/0 | .25 | radial .1; zoom .009 | 0.95 | wardBreak / dash |
| `switchyardFlight` | R · ultimate | 3 → 0 | 1/1 → 0/0 | 1 | radial .95; zoom .045; distortion .76; blur .2 | 5.85 | airstrike / ult |
| `toxicSpit` | M1 · basic | 2 → 0 | 0/0 → 0/0 | .26 | radial .105; color .085 | 1 | orb / spit |
| `witherCloud` | M2 · skill | 2 → 0 | 0/0 → 0/0 | .32 | radial .16; color .29 | 1.85 | pool / hiss |
| `acidSlide` | S · skill | 2 → 0 | 0/0 → 0/0 | .27 | radial .15; color .11 | 1.2 | wake / dash |
| `plagueBurst` | R · ultimate | 3 → 0 | 1/1 → 0/0 | .86 | radial .67; color .8; vignette .31 | 4.9 | infection / ult |
| `walker.slash` | Slash · hostile | 2 → 0 | 0/0 → 0/0 | 0 | color .1 | 1.3 | shear / slash |
| `mite.pounce` | Pounce · hostile | 2 → 0 | 0/0 → 0/0 | 0 | radial .14 | 1.2 | thrust / dive |
| `spitter.spit` | Spit · hostile | 2 → 0 | 0/0 → 0/0 | 0 | radial .09 | 0.85 | orb / spit |
| `spitter.pool` | Landing pool · hostile | 2 → 0 | 0/0 → 0/0 | 0 | color .14 | 0.8 | pool / hiss |
| `skitter.leap` | Leap · hostile | 2 → 0 | 0/0 → 0/0 | 0 | radial .18 | 1.55 | wake / dive |
| `brute.slam` | Slam · hostile | 2 → 0 | 0/0 → 0/0 | 0 | color .46 | 4.7 | ruptureFront / slam |
| `brute.charge` | Charge · hostile | 2 → 0 | 0/0 → 0/0 | 0 | radial .3 | 3.3 | wake / thump |
| `brute.wall` | Wall crash · hostile | 2 → 0 | 0/0 → 0/0 | .53 | color .48 | 4.9 | rupture / slam |
| `mote.beam` | Beam · hostile | 2 → 0 | 0/0 → 0/0 | .3 | radial .35 | 2.2 | laser / rail |
| `lobber.shell` | Cinder shell · hostile | 2 → 0 | 0/0 → 0/0 | 0 | radial .15 | 1.7 | cinder / thump |
| `lobber.landing` | Shell landing · hostile | 2 → 0 | 0/0 → 0/0 | .57 | color .53 | 4.6 | rupture / blast |
| `titan.slam` | Slam · hostile | 2 → 0 | 0/0 → 0/0 | 0 | color .69 | 6.8 | ruptureFront / slam |
| `titan.wave` | Shockwave · hostile | 2 → 0 | 0/0 → 0/0 | 0 | radial .56 | 5.6 | sparkNova / blast |
| `titan.call` | Call Mites · hostile | 2 → 0 | 0/0 → 0/0 | 0 | color .27 | 2.6 | gate / wave |
| `hollow.burst` | Suicide burst · hostile | 2 → 0 | 0/0 → 0/0 | .66 | color .53 | 4.6 | sparkNova / blast |
| `shrike.dive` | Dive · hostile | 2 → 0 | 0/0 → 0/0 | 0 | radial .29 | 2.1 | shear / dive |
| `coilwick.arc` | Chain arc · hostile | 2 → 0 | 0/0 → 0/0 | .47 | radial .33 | 2.3 | chain / rail |
| `slabback.slash` | Slash · hostile | 2 → 0 | 0/0 → 0/0 | 0 | color .25 | 3.1 | shear / clank |
| `buffer.slash` | Shoving slash · hostile | 2 → 0 | 0/0 → 0/0 | 0 | radial .28 | 3 | shear / thump |
| `rimepump.shot` | Rime shot · hostile | 2 → 0 | 0/0 → 0/0 | 0 | radial .22 | 1.9 | frostBolt / spit |
| `bellows.drop` | Dropped sac · hostile | 2 → 0 | 0/0 → 0/0 | 0 | color .1 | 0.85 | orb / thump |
| `bellows.landing` | Sac landing · hostile | 2 → 0 | 0/0 → 0/0 | 0 | color .39 | 3.7 | cinder / blast |
| `bellows.skim` | Low skim · hostile | 2 → 0 | 0/0 → 0/0 | 0 | radial .045 | 0.48 | wake / dive |
| `spindle.field` | Drag field · hostile | 2 → 0 | 0/0 → 0/0 | 0 | color .31 | 2.6 | drag / impact |
| `matron.slam` | Brood Slam · boss | 2 → 0 | 0/0 → 0/0 | .5 | color .69 | 6.5 | ruptureFront / slam |
| `matron.swipe` | Swipe · boss | 2 → 0 | 0/0 → 0/0 | 0 | radial .37 | 2.7 | shear / slash3 |
| `matron.rain` | Spore Rain · boss | 2 → 0 | 0/0 → 0/0 | 0 | color .22 | 1.4 | pool / spit |
| `matron.roar` | Chain Roar · boss | 2 → 0 | 0/0 → 0/0 | 0 | radial .67 | 4.9 | rupture / blast |
| `matron.swing` | Swing landing · boss | 2 → 0 | 0/0 → 0/0 | .59 | radial .79 | 6.8 | shear / slam |
| `matron.portal` | Summon portal · boss | 2 → 0 | 0/0 → 0/0 | 0 | color .28 | 1.4 | gate / reveal |
| `matron.lastBrood` | Last Brood portal · boss | 2 → 0 | 0/0 → 0/0 | 0 | color .53 | 4.2 | gate / boss |
| `matron.intro` | Arrival · boss | 2 → 0 | 0/0 → 0/0 | 0 | color .43; zoom .016 | 3.6 | crown / boss |
| `matron.transition` | PHASE 2: NEST · boss | 2 → 0 | 0/0 → 0/0 | .69 | color .81 | 5.4 | crown / break |
| `matron.frenzy` | PHASE 3: FRENZY · boss | 2 → 0 | 0/0 → 0/0 | .53 | color .62 | 5.65 | shear / slash3 |
| `matron.sac` | Sac burst · boss | 2 → 0 | 0/0 → 0/0 | .3 | color .34 | 2.4 | rupture / blast |
| `matron.crush` | Crush stagger · boss | 2 → 0 | 0/0 → 0/0 | .35 | color .45 | 4.5 | wardBreak / break |
| `matron.fan` | Spit fan · boss | 2 → 0 | 0/0 → 0/0 | 0 | color .19 | 1.2 | pool / spit |
| `matron.rush` | Rush · boss | 2 → 0 | 0/0 → 0/0 | 0 | radial .61 | 4.1 | wake / thump |
| `matron.web` | Silk throw · boss | 2 → 0 | 0/0 → 0/0 | 0 | radial .16 | 0.95 | orb / spit |
| `matron.snare` | Web catch · boss | 2 → 0 | 0/0 → 0/0 | 0 | color .38 | 2.2 | seal / break |
| `matron.egg` | Bridle egg · boss | 2 → 0 | 0/0 → 0/0 | 0 | color .13 | 0.8 | orb / deploy |
| `matron.hatch` | Egg hatch · boss | 2 → 0 | 0/0 → 0/0 | .37 | color .41 | 2.3 | gate / reveal |
| `matron.cyst` | Cyst burst · boss | 2 → 0 | 0/0 → 0/0 | .66 | color .77 | 5.6 | sparkNova / blast |
| `matron.fall` | Falling sac · boss | 2 → 0 | 0/0 → 0/0 | 0 | color .25 | 2 | cinder / thump |
| `matron.surface` | Cyst stagger · boss | 2 → 0 | 0/0 → 0/0 | 0 | color .57 | 4.6 | rupture / slam |
| `matron.stagger` | Poise break · boss | 2 → 0 | 0/0 → 0/0 | 0 | color .35 | 3.1 | wardBreak / break |
| `regent.slam` | Slam · boss | 2 → 0 | 0/0 → 0/0 | .61 | color .72 | 6.4 | ruptureFront / slam |
| `regent.swipe` | Swipe · boss | 2 → 0 | 0/0 → 0/0 | 0 | radial .42 | 2.9 | shear / slash3 |
| `regent.draft` | Downdraft · boss | 2 → 0 | 0/0 → 0/0 | 0 | radial .51 | 2.8 | downburst / dive |
| `regent.roar` | Chain Roar · boss | 2 → 0 | 0/0 → 0/0 | .37 | radial .66 | 4.7 | ruptureFront / blast |
| `regent.portal` | Shrike call · boss | 2 → 0 | 0/0 → 0/0 | 0 | color .31 | 1.8 | gate / wingbeat |
| `regent.intro` | Roof arrival · boss | 2 → 0 | 0/0 → 0/0 | 0 | color .47 | 3.9 | crown / boss |
| `regent.transition` | PHASE 2: UPDRAFT · boss | 2 → 0 | 0/0 → 0/0 | 0 | color .73; zoom .026 | 5.2 | crown / reveal |
| `regent.gale` | PHASE 3: GALE · boss | 2 → 0 | 0/0 → 0/0 | 0 | radial .7 | 5.95 | crown / wingbeat |
| `regent.stagger` | Poise break · boss | 2 → 0 | 0/0 → 0/0 | .25 | color .37 | 3.2 | wardBreak / break |
| `elite.orb` | Voltaic seeking orbs · elite | 2 → 0 | 0/0 → 0/0 | 0 | radial .25 | 2.05 | orb / rail |
| `elite.trail` | Blazing trail · elite | 2 → 0 | 0/0 → 0/0 | 0 | color .055 | 0.42 | pool / thump |
| `elite.death` | Blazing death burst · elite | 2 → 0 | 0/0 → 0/0 | .68 | color .63 | 5.75 | cinder / blast |
| `elite.leech` | Leech siphon · elite | 2 → 0 | 0/0 → 0/0 | 0 | radial .14 | 1.05 | siphon / hiss |
| `elite.hive` | Hivebound brood · elite | 2 → 0 | 0/0 → 0/0 | 0 | color .25 | 2.4 | gate / reveal |
| `elite.plate` | Armored plate break · elite | 2 → 0 | 0/0 → 0/0 | .49 | color .3 | 3.3 | wardBreak / break |
| `elite.blink` | Phasing blink · elite | 2 → 0 | 0/0 → 0/0 | 0 | radial .2 | 1.35 | wardBreak / dash |
| `lurker.direct` | Knuckle Wire · hostile | 2 → 0 | 0/0 → 0/0 | 0 | color .21 | 2.05 | shear / clank |
| `lurker.ambush` | Folded Palm · hostile | 2 → 0 | 0/0 → 0/0 | .3 | radial .47 | 4.25 | thrust / thump |
| `lurker.escape` | Escape wave · hostile | 2 → 0 | 0/0 → 0/0 | 0 | color .22 | 2.25 | gate / wave |
| `lurker.crowd` | Crowd assimilation · hostile | 2 → 0 | 0/0 → 0/0 | 0 | color .23 | 1.65 | crown / reveal |
| `lurker.rifle` | Escort rifle · hostile | 2 → 0 | 0/0 → 0/0 | .21 | radial .095 | 0.8 | bolt / sentry |
| `lurker.heelprint` | Heelprint · hostile | 2 → 0 | 0/0 → 0/0 | 0 | color .31 | 2.95 | seal / impact |
| `lurker.assimilate` | Choir Thread · hostile | 2 → 0 | 0/0 → 0/0 | 0 | radial .22 | 1.7 | chain / reveal |

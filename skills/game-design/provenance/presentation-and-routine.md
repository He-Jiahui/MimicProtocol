# Presentation and routine evidence (X-ESC-SKILLS-2)

Studied 2026-12-02 and 2026-12-03 (America/Los_Angeles). Serves [rank-and-release](../domains/vfx-rhythm/operations/rank-and-release/SKILL.md) and [behavior-routine](../domains/behavior-routine/SKILL.md). The local reference, its path, hash and rights are in [ESC-REFERENCE](ESC-REFERENCE.md): ideas only, nothing vendored.

## What each tag means here

- **R-E1**: read in the reference's source this session. No reference run was made for these leaves, so no case claims R-E2. A sample of the traced facts was re-read at source by the author; the rest is one reader's tracing.
- **D-E2**: computed in Node from live DarkSignal code by [measure.mjs](../practice/x-esc-skills-2/measure.mjs). Two revisions: `756d4bc1` (official tip at the start) and `76f07f55` (X-M1-FLASH-1). Frozen receipts sit beside it. The fixture is an open sandbox yard, a stationary operator whose health is refilled on every step, with no browser, audio or GPU. It is a **stress fixture**, not a play session.
- **D-E1**: traced in source. Some items were traced by a reader and not repeated by the author: per-channel gains, recovery poses, the missing low-health sound, the boss readout list. Recheck on your tip.
- **Reference cells rechecked by the independent reviewer:** R3, R4, R5, R7, R10, R11, R13, T1, T2 (stun time), T5, N1, N2 and N3. **Not confirmed by the reviewer:** T2's ×1.6 and R12.
- **E0**: proposal. **E3**: none exist.

## Published sources

Read this session; **ideas only**, none of their text, figures or code is reproduced. "Partly" means that not all of it was read.

| Source | Used for | Limit |
|---|---|---|
| Eiserloh, *Juicing Your Cameras* (GDC 2016, [PDF](http://www.mathforgameprogrammers.com/gdc2016/GDC2016_Eiserloh_Squirrel_JuicingYourCameras.pdf)) | Trauma model, shake as a squared or cubed value | Merge rule is a choice, not a law |
| Kao et al., CHI 2024 ([PDF](https://people.csail.mit.edu/dkao/pdf/3613904.3642656.pdf), CC BY-SA 4.0), partly | Success-dependent feedback raised every tested motive; the tested amplification lowered them, "possibly" because it impeded the sense of agency, as the authors write (n = 1,699) | One game, one amplification; not a comfort study |
| Riot, [Clarity in League](https://www.leagueoflegends.com/en-us/news/dev/clarity-in-league/) | The attention that an ability draws should match its importance; preserve hierarchy | Studio opinion |
| Blizzard, [Diablo IV quarterly, Dec 2021](https://news.blizzard.com/en-us/diablo4/23746639/), partly | Visually loud effects reserved for powerful skills; weaker skills sit in the background; telegraphs readable in all lighting | Studio opinion |
| Lawlor, *Overwatch: Play by Sound* (GDC 2016, [text scan](https://archive.org/stream/GDC2016Lawlor/GDC2016-Lawlor_djvu.txt)) | Threat sounds in priority buckets | Scanned text |
| [WCAG 2.3.1](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html), [XAG 118](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/118), [XAG 117](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/117) | Flash and motion limits | Guidelines; luminance not measured here |
| Butcher and Griesemer, [The Illusion of Intelligence](https://www.jmeiners.com/shamans/papers/ai/the_illusion_of_intelligence.pdf) (2002) | A tougher enemy rated "very intelligent" by 43% against 8% for a weak one, and "too easy" by 0% against 36% | One internal playtest; difficulty changed too |
| Isla, [Handling Complexity in the Halo 2 AI](https://www.gamedeveloper.com/programming/gdc-2005-proceeding-handling-complexity-in-the-i-halo-2-i-ai) (2005) | Observer can infer state | Method, not numbers |
| Orkin, [Three States and a Plan](https://www.gamedevs.org/uploads/three-states-plan-ai-of-fear.pdf) (2006), partly | Barks follow a decision | Not used as a design template |
| Sheth, [God of War combat talk](https://www.gdcvault.com/play/mediaProxy.php?sid=1026423) | Aggression tokens from a fixed pool with larger enemies claiming more, off-screen arrows, a screen-edge flash that was misread | Studio figures; some from a reader's notes |
| Dawe, [Beyond the Kung-Fu Circle](https://www.gameaipro.com/GameAIPro/GameAIPro_Chapter28_Beyond_the_Kung-Fu_Circle_A_Flexible_System_for_Managing_NPC_Attacks.pdf) | Attack capacity weights | Only for John's note |
| McIntosh, [Human Enemy AI in The Last of Us](http://www.gameaipro.com/GameAIPro2/GameAIPro2_Chapter34_Human_Enemy_AI_in_The_Last_of_Us.pdf); Botta, [Infected AI](http://www.gameaipro.com/GameAIPro2/GameAIPro2_Chapter33_Infected_AI_in_The_Last_of_Us.pdf) | Detection delay, last-known position, cut what cannot be read | Different genre |
| Booth, [The AI Systems of Left 4 Dead](https://cdn.akamai.steamstatic.com/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf) (2009) | Peak and relax | Co-op pacing |
| Woods et al., [simple reaction time](https://www.frontiersin.org/articles/10.3389/fnhum.2015.00131/full) (2015, n = 1,469) | 231 ms mean simple reaction | One known stimulus, lab or home test, not a fight |
| [GDKeys, anatomy of an attack](https://gdkeys.com/keys-to-combat-design-1-anatomy-of-an-attack/) | Reaction plus action plus buffer | One author |

**Looked at but weak or secondary, so not load-bearing:** SmashWiki's hitlag page, GameDesignerX on hit-stop, the VFX Apprentice tips, the HDR-audio article, the DOOM 2016 and Splinter Cell summaries. **Not read:** Kao 2020, Hicks 2019, the Nijman talk, GMTK, Walsh's original talk, The Last of Us companion chapter.

## Corrections made while writing

- An early note said that the clean dodge had no cue. Source shows `dodged`, a ring, a number and a voice. Case D13 was rewritten as a *keep*.
- An early note said that soldiers have no combat. Source shows that street soldiers fire; the prologue's Dawn Squad does not. Case P3 was rewritten.
- `elite.death` is the Blazing affix's burst, not an elite's defeat. Case D9 says so.
- The independent review found that the suspicious disguise already has a full body tell, that the Matron's enrage is damage and not speed, that Bloat and Lobber do not lock, and that `tele` areas are simulation input. The cases S4, F7, F6, F2 and F3 say so now. The author then called the sentry order's `warn` a live fault; the second review pass found that `giveOrder` has no caller, so F9 records it as uncalled. The second pass also found that a cue keyed on `los` alone would expose an unscanned mimic, so S1 requires `hunt`.
- `RailContact` is called only from a test and a tool at `756d4bc1`, so [instant-rail](../domains/vfx-rhythm/operations/score-impact/cases/instant-rail.md) carries a dated note.

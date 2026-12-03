# Content-experience study: rights, evidence and limits

Study date: **2026-12-02, America/Los_Angeles**. Package X-ESC-SKILLS-1 (MB-197, t486u). Starting revision `756d4bc1abaf0d6420b77e0ad8486657ed050eda`.

## The local reference

| Field | Value |
|---|---|
| Local path | `/Users/johnhe/Documents/git/worktrees/_handoff/esc-t486u-20261202/esc.html` |
| Size / SHA-256 | 42,260,570 bytes / `a8866f4b851b608c91b1bdddd0275a730112c5054e191098bfeb5eca0f6b45b3` |
| Title as found | 逃离虾科夫 |
| Licence | None found in the file. Treated as all rights reserved. |
| Allowed here | Ideas and methods in our own words, short surface labels, measured sizes and timings used as observations |
| Not allowed here | Its code, dialogue, item lists, quest copy, anecdotes, art, screenshots, layout, cast, run skeleton. The file itself is never added to git. |

**How it was studied.** Static reading of a scratch copy with binary blobs stripped, then offline headless runs at a 1600×757 CSS viewport (1600×900 window), isolated profile. Some states were forced through a scratch-only instrumented copy: the stage-6 gate, the hidden quest tab, a death and two downed allies. A forced state proves what renders, not that a player reaches it. Screenshots stayed in scratch. No pad, touch, phone, audio or real co-op session was run.

| Status | Surfaces |
|---|---|
| **LIVE** | First-run offer and six-step lesson; practice bench; world prompts and holds; pressure clock; boss starter; pick-three; workshop stall; between-run shop; codex; result card; rescue pills (co-op) |
| **DORMANT** | Carry-value extraction, timed exit gate, second exit, trader, exit arrow, lock dial, contracts, quest-line tab (backend still pays), lockdown picker, two telegraph shapes |
| **UNCERTAIN** | First-person arrow mirroring; last-hit vignette; stage-6 gate position when opened normally; cost of a missed lock pin |

## DarkSignal evidence

Runs at the starting revision used a scratch `git archive` export in headless Chrome at 1600×757. The ward post run had `&god` on. The lethal hit was forced with no enemy source, so the card's missing cause is E2 for that route and E1 for enemy hits (no `cause` field exists in `raid.result`). Line references drift; search by symbol. **X-QUEST-FLOW-1 (t484u) and X-UI-PROMPT-1 (t485u) were live in parallel**: recheck every "Before" row after integration.

## Evidence tags

**R-E2 / D-E2** executed and measured in the reference / DarkSignal. **R-E1 / D-E1** traced in source. **E0** proposal. **E3** a real person playing: none exist in this domain.

## External techniques

Read 2026-12-02 PST through page extraction unless noted. Paraphrased only. Re-open the source before quoting a figure in a player-facing or published document. ARR = all rights reserved. "None found" means no licence was seen, so it is treated as ARR.

| Used for | Source | What it supports, and where it stops | Rights |
|---|---|---|---|
| Short prompts | [George Fan's GDC 2012 tips](https://www.gamedeveloper.com/design/gdc-2012-10-tutorial-tips-from-i-plants-vs-zombies-i-creator-george-fan) | Eight words on screen as a working ceiling. Designer heuristic, English, no study. | ARR |
| Teach while acting | [Celia Hodent, 2016](https://celiahodent.com/gamers-brain-ux-onboarding/) | Learn by doing; few simultaneous items. Practitioner summary. | None found |
| Text size | [XAG 101](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/101) | 18 px at 1080p on PC, 26 px on console. Rendered size, not CSS font-size. | Microsoft Learn terms |
| Holds | [XAG 107](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/107) | Prolonged holds (2 to 3 s or more) need alternatives. Supports press-once waits. | Microsoft Learn terms |
| Timers | [XAG 116](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/116) | Interface timers need control; essential gameplay timers are treated differently. | Microsoft Learn terms |
| Prompt defaults | [Roblox ProximityPrompt](https://robloxapi.github.io/ref/class/ProximityPrompt.html) | An engine can default to sight test and one prompt per button. Not research. | Engine reference |
| Lights or marker | [Lankes et al., 2026](https://zenodo.org/records/21628572) | Path lights and a marker change pace and challenge. n = 21, mazes, no combat. | CC BY 4.0 |
| Guidance removal | [Khan and Rahman, 2017](https://nkhan2.github.io/papers/khan2017minimap.pdf) | Landmark learners coped better after guidance was removed. n = 34. | None found |
| At-risk value | [Deadlock souls, Dexerto 2024](https://www.dexerto.com/gaming/deadlock-unsecured-souls-what-are-they-and-how-to-secure-them-2878162/) · [Hunt hunters wiki](https://huntshowdown.wiki.gg/wiki/Hunters) | Two loss floors. Live games change, so check the current rules. | ARR · CC BY-SA 4.0 |
| Choice count | [Chernev et al., 2015](https://chernev.com/wp-content/uploads/2017/02/ChoiceOverload_JCP_2015.pdf) | Overload depends on difficulty, complexity, uncertainty and goal. Does not prove three is best. Partial read. | ARR |
| Pick metrics | [Slay the Spire metrics, 2018](https://www.gamedeveloper.com/design/how-i-slay-the-spire-i-s-devs-use-data-to-balance-their-roguelike-deck-builder) | Log offered, picked and beaten options. Developer account, not a controlled study. | ARR |
| Dummy rhythm | [MH Wilds training area](https://monsterhunterwiki.org/wiki/MHWilds/Training_Area) · [Apex range, Dexerto 2023](https://www.dexerto.com/apex-legends/apex-legends-firing-range-gets-major-update-in-season-16-2050310/) | Attack interval, patterns and strength as settings. Community and press accounts. | CC BY-SA 4.0 · ARR |
| Score repeatability | [KovaaK's pilot, Rogers et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC10925653/) | 60 s scores repeatable after familiarisation. n = 10. | CC BY 4.0 |
| Peak and rest | [Left 4 Dead pacing slides, Valve, GDC 2009](https://cdn.fastly.steamstatic.com/apps/valve/2009/GDC2009_ReplayableCooperativeGameDesign_Left4Dead.pdf) | Holds a peak, then relaxes. Different genre. | None found |
| Eccentric cues | [Hirano et al., 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10659946/) | Simple lights: 255 ms at 4°, 270 ms at 12°. Expected stimuli, no game. | CC BY 4.0 |
| Reading load | [Faria and Gabbard, 2025](https://arxiv.org/abs/2505.00879) | Detection fell as HUD reading lines rose. n = 24 drivers. | Not found |
| Interruption distance | [Arora, 2025](https://arxiv.org/abs/2505.09047) | Suggests keeping changing pixels beyond about 8°. Secondary source. The 34 px per degree conversion (27-inch 1080p at 60 cm) is ours. | CC BY 4.0 |

Seen only in search snippets and therefore not used: CHI 2019 peripheral notifications, the Minenko thesis, IEEE CoG 2021 consequences paper, the Capcom manual and Marathon pocket coverage. No primary source was found for Deep Rock Galactic extraction, the Hades codex or downed-teammate outlines.

Operation index: [content-experience](../domains/content-experience/SKILL.md). Review: [X-ESC-SKILLS-1](../practice/x-esc-skills-1/REVIEW.md).

## Addendum, X-ESC-SKILLS-2

X-QUEST-FLOW-1 (`ce7d60e4`), X-UI-PROMPT-1 (`1c2bdfc8`) and X-M1-FLASH-1 (`76f07f55`) have finished on their own branches. None is merged here. Case rows that they solve carry a dated note with the SHA. The reference's presentation and routine rows are **R-E1** only, because no run was made for them. See [presentation and routine](presentation-and-routine.md).

## Addendum, X-ESC-VFX-1

The presentation and hit code was read again, and the game was **run offline** in a headless browser with every network URL blocked. R-E2 covers only one case: a basic swing on a training dummy (press to damage 133 ms, damage with number and body flash together). The dummy skips the enemy damage path, so the voice, spray and knockback of a live hit stay R-E1. Screenshots and the stripped copy stay in a scratch folder outside git. Receipt: [browser figures](../practice/x-esc-vfx-1/browser-receipt.json).

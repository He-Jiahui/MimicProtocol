# One paid rank, one protected hit; a base kit spends nothing

X-CONTENT-FIX-1, 2026-12-02. Owners: accessory draft, combat grant and Barracks. Retrieve [the failed rank trace](second-skin.md), [the retired-branch trace](retired-branches.md) and [the matched-verb exercise](../../../../growth-flow/operations/change-the-verb/cases/worked.md) first. The failures were observed on `2e006837` and recorded on `a3cf8bc6`. These measurements supersede the old case's proposed 10% ceiling for Second Skin.

**Diagnose and attribute.** `buy armor rank × offer and protection × major`: at 100 maximum HP the eighth rank advertised 10.32 and paid 10. `inspect R × spend label × supporting`: Blade and Summoner both rendered a spend status on an empty branch. The first spent a pick. The second could never spend one; deleting abilities or refunding points would solve the wrong problem.

**Search and apply.** Search the [difference rule](../../../rules/difference.md) for `empty-growth` and compare its boundary probe with the actual offer, not only the curve. At 100 and 137 maximum HP buy ranks 6, 7, 8 and 9 independently through a Standard draft. Take a direct hit, then one dealing 10.2% of maximum HP. This second hit lies between the rank 7 and 8 awards, so its cost to health distinguishes the two builds. Separately render both retired R branches and inspect one adjacent populated section per class.

| Rank | Grant on 100 HP (rounded) | HP lost on next 10.2 damage (rounded) |
| --- | ---: | ---: |
| 6 | 9.58 | 0.62 |
| 7 | 10.00 | 0.20 |
| 8 | 10.32 | 0.00 |
| 9 | 10.58 | 0.00 |

**Validate (E2).** [Accessory regression](../../../../../../../test/accessories.test.js): the old runtime failed at rank 8, `10 !== 10.32`. Delivery now follows the existing diminishing rank curve; the obsolete fixed ceiling was removed only for this item. Ranks 1–7 have the same grant, ranks 8+ follow their already printed curve. No grant before eight seconds, a new grant at eight; four seconds of shield. Fractional shield is actually consumed. [Barracks regression](../../../../../../../test/barracks.test.js): 2/2 retired sections show **Base kit**, no spend/gate labels, zero purchase buttons, and both adjacent populated controls still show cost and a purchase target. No class budget changed.

[Chrome receipt](../../../../../../../handoff/content-fix/growth-panels.json): at 390 × 844, both labels fit after scrolling. Blade and Summoner had zero R purchase buttons, compared with five and two buttons respectively in their first branches. Both panel entries were 160 ms. This mount used real panel code and emulated touch, not a physical phone.

**Rule returned from practice.** After proving a raw grant, choose a follow-up hit *between* adjacent grants and observe the resulting HP. A rounded number can hide a functioning fraction; a higher number can advertise a nonfunctioning one. For a branch, check for an actual purchase target before classifying an empty section as a wasted point. Whether operators notice the protection or understand the new description remains unmeasured.

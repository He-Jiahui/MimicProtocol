# Losing settings, kept as controls

Source: X-ITEM-RUNES-1. Ratios are modeled offense growth divided by monster HP growth, both from minute 0, first zone, T1. The first draft of these cases used mixed baselines; the independent review caught that and the numbers below are recomputed. Output: [growth-result.txt](../../../../../practice/x-item-runes-1/growth-result.txt).

## 1. Half a pair does nothing

**Set up.** A player takes one sensor. No effector is owned, so it has nothing to fire.
**Work it.** Without the fix, median offense at minute 2 stays at **1.00×** (40% pace, random picks).
**Decide.** FAIL, empty growth node. The fix: the first card grants a damage effector and a sensor the class can drive, and every pair has a 10 points/s trickle. The same profile then reads 1.39× (random) and 1.38× (planned) at minute 2. Without catch-up it is 1.39× and 1.38×. The weakest tenth reads 1.33×.

## 2. Growth that only suits fast drafters

**Set up.** The stock partner fix from case 1, with no catch-up rule. A 40%-pace player picks at random.
**Work it.** Median ratio at 30 minutes: **0.83** (best pairing). The full-pace planner reads 1.84, so a test of one good player would pass.
**Decide.** Test the slow, random profile first. With one extra level per pick while below a reference line, the ratio is 1.28 with best pairing and 1.09 in arrival order. The weakest tenth reads 0.86 at 30 minutes: an open finding, not a pass.

## 3. The cast ticket

**Set up.** The current accessories let each cast start effects once. Late ticks, sentry shots and copies carry no ticket.
**Work it.** In 12 invulnerable bot runs, the median share of damage from accessories was 4%, then 10%, then 15% across three windows. The range in the last window ran from 0% to 46%.
**Decide.** A per-cast limit makes classes with long-lived skills pay for a rule meant to stop spam. Limit points per second instead, and let every derived hit count.

## 4. A link with several receivers

**Set up.** Five other pairs each receive 20% of the points an effect spends.
**Work it.** One fire returns 5 × 20% = 100%. The loop never shrinks. With one receiver it returns 20%, and the total is at most 1 / (1 − 0.2) = 1.25 times the original.
**Decide.** One receiver per fire, no level multiplier on the link, and the points come from the receiver's token bucket. The link must also be the only path from an item effect to a sensor. Otherwise `mend_gauge` + `mend_draw` can return 1.9 points per point spent (first-draft numbers, level 4, 30 minutes). With the rule, the flood test spends exactly the sum of the caps. Links are argued from the bucket rule, not simulated.

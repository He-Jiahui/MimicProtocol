# Explain the failure and the assist: reference cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## 1. The result names the killer and gives three doors

**Event × channel × importance:** run ended × full-screen card × run.
**Observed (R-E2, forced death).** The card shows how far the run got, a cause sentence under the title, three stat tiles (dealt, taken, kills), the items held, payout total and savings, then three large actions: again, shop, title. Nothing is collapsed.
**R-E1.** Most attacks carry their own cause sentence, stored at the hit. The final blow only is kept.
**Method:** cause first, then numbers, then exits. **Missing:** a counter, an itemised payout, and a suggested fix. The cause is *named, not explained*.

## 2. Assist bars that leave the aim alone (队友倒地)

**Event × channel × importance:** ally downed × edge pills and beam × run.
**Observed (R-E2, two injected allies).** Two pills at top centre, y=138 and y=182, 312×39 px, 13 px type, opacity 0.84, pointer-events off. Bottom edge 221 px; the middle-third box starts at 252 px, so overlap is **0 px²**. Far ally: red, name, 13 m, arrow, "needs help" text. Near ally: green, 2 m, "now" text. World adds a beam and a sign at the body.
**Why it works.** Two channels with different jobs: the pill answers *who, how far, which way*; the world answers *where exactly*. Shape, words and colour change together at reach.

## 3. "Now" that is not now (losing case)

**Event × channel × importance:** reaching an ally × pill colour and key × run.
**R-E1.** The pill turns green at *rounded* distance ≤ 4, so up to about 4.5 m and through walls. The action needs under 4.0 m and clear sight. In first-person the left and right arrows appear mirrored compared with the damage arc (static reading, not confirmed live). The live region rewrites at every metre.
**Test:** sweep 3.0 to 5.0 m in 0.1 m steps, with and without a wall; `pill.now === canRescue` each time. Rotate 8 headings. Announce only state changes.

## 4. Rescue that is worth doing? (mixed)

**Event × channel × importance:** ally revive × pill and action × run.
**R-E1.** In the campaign a fallen guest stands up alone after 5 s at full health, so a rescue saves at most 5 s and the party cannot lose. In endless, rescue is required. Rescue is one press and gives full health and 2 s protection.
**Lesson:** assist urgency on screen must match the sim. Red alarm for a 5 s timer overstates; show the countdown as the main word there.

## 5. Two clocks of failure feedback (losing case)

**Event × channel × importance:** lethal hit or boss arrival × vignette and protection × run.
**R-E1.** The killing blow probably never shows the damage vignette because the player update exits early when dead. Boss arrival protection runs on wall time, so pausing spends it.
**Test:** the last hit must be the *best* signposted hit; pause for 10 s during every protection and compare remaining time.

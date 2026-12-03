# Routine checks: what must be visible, with units

[Theory](../theory/model.md) · [router](../SKILL.md)

**P** existing project value, **G** published guideline, **T** trial setting. A trial finds failures and is not a proven threshold. Times are simulation seconds at warning length ×1.

| ID | Check | Fails when | Operation |
|---|---|---|---|
| **BR-1 tell** | Every attack has a visible body or ground change at least 0.25 s before it can hurt (**T**) | Sound only; a shape that appears on the damage frame | [telegraph-intent](../operations/telegraph-intent/SKILL.md) |
| **BR-2 truth** | Warned area = hit area, and the warning ends when the blow lands, not before | Shape gone while the attack is still coming; decal smaller than hitbox | same |
| **BR-3 answer** | Each tell maps to one of four answers (aside, out, cover, run or kill) and its call and caption name that answer | Twelve kinds share one call and one caption | same |
| **BR-4 lock** | The moment tracking stops is visible: a colour or line step, the same in all kinds | Locked from the start with no sign, or follows to the end | same |
| **BR-5 opening** | A recovery of at least 0.8 s (**T**) has a pose or mark that starts and ends with it | Player must count | same |
| **BR-6 interrupt** | A cancelled wind-up says so once, differently from a plain hit | The shape just disappears | same |
| **BR-7 notice** | A hunter's first frame with sight of the *operator* (`operatorLos`, not `los`) while in `hunt` produces one mark or sound, at the latest on the first frame of its first wind-up, without delaying it. A body that commits without sight is exempt | The tell is the only notice | [stage-contact](../operations/stage-contact/SKILL.md) |
| **BR-8 contact lost** | Lost sight and suspicion each have a visible change at the transition; a *tracked* body that is recycled says so | Body keeps the same pose for ten seconds behind a wall; a contract target vanishes with no event | same |
| **BR-9 off screen** | Anything winding up outside the frame is listed before anything that is not | Nearest twelve hide the attacker | [share-the-attack](../operations/share-the-attack/SKILL.md) |
| **BR-10 crowd** | Report peak simultaneous wind-ups and starts within 200 ms for each group. Above 3 (**T**), file a balance note | Nobody counted | same |
| **BR-11 follower** | Follow, wait, hurt, left behind and arrived each have one edge status | Silent stop | [follow-and-support](../operations/follow-and-support/SKILL.md) |
| **BR-12 numbers stay** | Hit time, damage, range, cooldown, target choice and random draws identical before and after | A readability fix that moves `rAi` | all |

**Importance scaling.** Trash: BR-1, 2, 3. Elite and heavy: add 4, 5, 6. Boss: all, plus a named move in the existing boss slot. Never give trash a banner.

**BR-12 in practice.** Seeded draws are shared. A cue must not call `raid.rAi` or `rSpawn`. Compare the position, health and event stream for one minute with the cue on and off. `raid.areas` is simulation input too (`clerk.js` reads `tele` areas), so add a raid with a Clerk visit.

**One mark at a time.** One body shows at most one state mark at a time, in this order: rescue → wind-up → opening → interrupt → notice → suspicious.

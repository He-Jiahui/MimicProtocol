# Answer what, where and how many: reference cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## 1. The place is painted on the floor

**Event × channel × importance:** crossing into an area × ground decal and corner sign × routine.
**Observed (R-E2).** Large lettering on the floor names the zone underfoot; a corner sign repeats the zone name in a fixed 128×96 px slot; the map marks the final arena with one symbol. The boss area has concentric floor rings visible before any prompt.
**Method:** orientation lives in the world at gameplay scale; the HUD confirms it. A player can say "meet at the dry-goods counter". **Transfer:** stable landmark names used identically in world, map and speech. **Do not transfer:** lettering style or market names.

## 2. A clock with one sentence of meaning (潮汐)

**Event × channel × importance:** phase change × top-centre plate × run.
**Observed (R-E2).** One 344×75 px top-centre plate: phase name, remaining time, bar, one difficulty number. **R-E1:** 130 s then alternating 80 s and 100 s phases on game time; the second kind permanently raises difficulty.
**Why it works.** A single readable pressure source turns wandering into a decision. **Flaw:** the plate says the world gets harder but never what the player pays at the next fight (boss health +14% per cycle).

## 3. The banner that was never seen (losing case)

**Event × channel × importance:** run start × single banner slot × run.
**R-E1.** The run's first banner explains the goal. The hero-entry banner is written to the same slot in the same call and replaces it. Later, two-boss stages erase the boss card the same way.
**Rule:** one slot needs a queue or a priority. Test by logging *displayed ms* per message, not *emitted*.

## 4. A reminder that arrives by stopwatch (losing case)

**Event × channel × importance:** elapsed time × toast × routine.
**R-E1.** Seven hints fire at 2.4 to 48 s of every run, whether or not the player already did the thing, and repeat after the lesson has been completed.
**Repair:** key hints to state ("near a crate, has gold, has never opened one") and retire each by the success fact.

## 5. Guidance changes the kind of play (external comparison)

**Event × channel × importance:** leaving or exploring × world light or marker × routine.
Lankes et al. 2026 compared tinted path lights with a distance marker in mazes (n = 21, exploratory): lights gave longer play (307 s versus 234 s), longer paths and higher perceived challenge, with no difference in curiosity. **Use:** lights and landmarks for *explore*; explicit marker and distance for *leave now*. It had no enemies or clock, so this is a starting hypothesis.

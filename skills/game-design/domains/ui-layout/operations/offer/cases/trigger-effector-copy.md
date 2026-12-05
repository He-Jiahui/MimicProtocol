# Cause, points, effect: trigger and effector copy

Applied at `d04e63f3` to 20 sensors, 22 effectors, 2 stock pieces and 12 Assembled pairs; tables in `DESIGN-X-MOBILE-FOLLOWUP-1.md` section 6. The strings are E0 until John accepts them.

**Binding rule (John t550u).** An effector says only how many points it consumes and what it triggers. A trigger (sensor) says only what causes it and how many points it generates.

**Operational form.**
- Sensor: `<cause> → +<points>`. Effector: `<points> points → <effect>`. Write the effect as shape, count, size, duration and the one defining number; the damage magnitude follows from the cost and is left out.
- Numbers are level 1 and class-neutral; the inspect card carries the live multiplier. A number that depends on the class (a weight-based sensor) is computed for the current class, not described as a formula.
- Anything that is neither cause, points nor effect (caps per second, link shares, "a refire refreshes it", "derived included") leaves the line. If it changes play, give it one "Also:" line in the inspect card.

**Check.** Each sensor string matches `/^.+ → \+/`; each effector string matches `/^\d+ points → /`, and its number equals the data `cost`; the two short lines of any draft card (`{n}` filled, landing line and tags excluded) are ≤ 130 visible characters (today's worst pair, Slip Coil with Plate Cutter for the Blade, is 128).

**What practice showed.** Effectors shrank by 35% (longest 154 → 60 characters). Sensors shrank by only 19%, because most were already short; their gain is consistency. The longest sensors were long because one clause explained how points are *spent*, which belongs to the effector side. When copy is long, look first for a clause that belongs to another object.

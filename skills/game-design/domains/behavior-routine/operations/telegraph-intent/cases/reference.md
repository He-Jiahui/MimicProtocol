# Show the decision: reference cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

Every row is **R-E1**, traced in source and not run. Copy methods only: no names, art, timings as a set, or code.

## T1. The last third of the wind-up is locked (copy the method)

**Event × channel × importance:** boss charge × pose, aim, floor × run.
A charge winds up for 0.88 s (0.62 s enraged). The aim tracks until about 0.3 s remain, then stops, and the body runs for 1.15 s.
**Why it works.** Moving early is safe only after the lock, so the lock is the real signal. **Gap:** nothing on screen marks the lock. **Theory bound:** BR-4.

## T2. A wall turns a miss into the largest opening (copy the method)

**Event × channel × importance:** charge hits scenery × stun and damage multiplier × run.
A wall hit costs the body 2.3 s and ×1.6 damage taken.
**Why it works.** The answer (stand near a wall, step aside) makes geometry a weapon. **DarkSignal twin:** Brute wall recovery 2.0 s against 1.3 s in the open. It already exists, so transfer the *display*, not the number.

## T3. Recovery that remembers the miss (copy the method)

**Event × channel × importance:** committed attack × recovery length × build.
One body recovers 1.0 s after a hit and 1.8 s after a miss.
**Why it works.** A dodge is paid in time. **Do not transfer** as a number: DarkSignal's recoveries are tuned.

## T4. Guard falls during its own attack (copy the method)

**Event × channel × importance:** shielded body × shape, damage multiplier × build.
A shield drops while its owner attacks and the body takes ×1.5. The opening is the attack itself.
**DarkSignal twin:** `frontGuard` falls in recovery. Display that edge.

## T5. Pose only, no sound (losing case)

**Event × channel × importance:** trash melee × pose × routine.
A 0.24 s wind-up has no sound and no floor mark. It is shorter than a simple reaction.
**Theory bound:** BR-1.

## T6. The ring that arrives with the damage (losing case)

**Event × channel × importance:** area attack × floor ring × run.
One ring appears on the damage frame, and some decals are smaller than their hit radius (about 3.85 against 4.2 plus 0.75 of body).
**Test:** plot ring and hitbox on the same axes at t = 0, half and end. **Theory bound:** BR-2.

## T7. The boss that refuses a bad swing (copy the method)

**Event × channel × importance:** out-of-reach commit × early abort × run.
One boss drops to a 0.38 s recovery when the target is out of reach at commit, locks aim 0.18 s before, and keeps its last three moves to avoid repeats.
**Why it works.** It looks like a decision and is cheap to read. **DarkSignal limit:** an AI change. Not in scope.

## T8. Authored shapes nobody uses (losing case)

**Event × channel × importance:** sector and lane telegraphs × floor × run.
Two telegraph shapes exist in code with no caller. The player sees discs for attacks that travel in lines.
**Test:** count callers for each shape; a lane-shaped attack must use a lane.

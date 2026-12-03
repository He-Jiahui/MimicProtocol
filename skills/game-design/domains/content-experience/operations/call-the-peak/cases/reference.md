# Let the player call the peak: reference cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## 1. The bell in the open (method worth keeping)

**Event × channel × importance:** player starts a boss × world object, hold, card × run.
**R-E2 / R-E1.** The arena has floor rings and one prop that can be found at any time in the stage. The longest hold in the game (1.2 s) starts the fight. The player chooses when to stop gathering.
**Notice:** landmark plus ring. **Choose:** gather more or start now. **Recover:** release the key early at no cost.
**Transfer:** the starter is an object the player walks to. **Do not transfer:** the bell, the arena or the stage ladder.

## 2. Starting without the price (losing case)

**Event × channel × importance:** boss start × prompt sentence × run.
**R-E1.** The prompt names the bell but not the boss, not the moved player position, and not that each completed hardening phase added 14% boss health. Two players who start at minute 3 and minute 9 read the same sentence.
**Repair to imitate:** one line with the current consequence, computed at that moment.

## 3. Arrive, then fight

**Event × channel × importance:** boss arrival × card and protection × run.
**R-E1.** A boss card and a short protected window separate arrival from the first attack. **Flaw:** the window uses the wall clock, so opening Pause spends it, and a second banner can erase the card.
**Test:** pause for 10 s during arrival; protection left must be unchanged.

## 4. Release is a real state

**Event × channel × importance:** boss defeated × cleared field × run.
**R-E1.** After the kill: 1.2 s, remaining enemies removed, a choice with the simulation stopped, then no spawns until the player leaves. This gives the peak an end that the player can feel.
**External comparison:** Left 4 Dead's published pacing talk holds a peak for 3 to 5 s and then relaxes for 30 to 45 s (Valve, GDC 2009 slides). Different genre, so use it as a question, not a target: *how long until the next thing can hurt me?*

## 5. Equal bosses, unequal weight (losing case)

**Event × channel × importance:** boss defeated × hit-stop and shake × run.
**R-E1.** One boss kill gets 0.3 s hit-stop and shake 1.4. Other bosses receive the ordinary-monster tier because the code checks one kind.
**Test:** table every boss against every presentation channel. An unexplained blank cell fails.

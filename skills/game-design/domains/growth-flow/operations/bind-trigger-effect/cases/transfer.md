# Transfer cases from other games

Ideas and failure reports only. No names, numbers, art or interface are carried into the game. Community pages are reported, not verified. "Their number" describes the source. "Our rule" is a local decision.

## 1. Lost overflow

**Source.** A player reports that, in one action RPG, a rune stops gaining once it has enough charge, so only a single large grant overflows. [Thread, one player](https://us.forums.blizzard.com/en/d4/t/runes-dont-accumulate-overflow/216769).
**Work it.** A sensor paying 5 points ten times a second then wastes most of its income while the effect waits. A 300-point event does not.
**Decide.** Our effects have no cooldown wait: they spend at once and keep the remainder. The only discarded charge is above the token bucket. Show both numbers on the pair.

## 2. A flat grant overfires on weak enemies

**Source.** Path of Exile 2 reportedly weighted energy by enemy Power after triggers tuned for bosses fired too often while clearing. [Report quoting the developer](https://comicbook.com/gaming/news/path-of-exile-poe-2-update-patch-notes-cast-on-freeze/).
**Work it.** Forty small enemies hit by one area attack would pay forty times the charge of one boss hit.
**Decide.** Tier weight 1 or 1.5, and the first three bodies per step count 1, 0.5 and 0.25. Test: one boss hit against a 40-body area hit. The area may pay at most 1.75 units, against 1.5.

## 3. Proc coefficients and chain masks

**Source.** A roguelite gives each skill a coefficient, commonly 1.0 for a normal hit, 0.1 for pools and 0 for many item procs. [Wiki](https://riskofrain2.wiki.gg/wiki/Proc_Coefficient). One item looped forever when its mask entry was missing. [Wiki](https://riskofrain2.wiki.gg/wiki/Runic_Lens).
**Work it.** Multiply charge by a per-source weight instead of a chance. Give every item hit an explicit `kind:'item'`.
**Decide.** The safe default is "item damage charges nothing". A new effector that forgets its mark must fail closed, not loop.

## 4. Hidden rules and no control

**Source.** One studio announced it would remove hidden cooldown sharing between sigils and describe recharges. [Official preview](https://www.guildwars2.com/en/news/runes-sigils-and-balance-updates/). Players of another trigger system complained of "basically zero control". [Thread](https://us.forums.blizzard.com/en/d4/t/rune-words-are-awful/188755).
**Work it.** Show the cost, the points each event pays, and what the last event did. Let players rebind pairs. Reset the meters on a swap, so control does not become a charge bank.
**Decide.** A player who asks "why did it fire?" should find the answer in the pair's own row.

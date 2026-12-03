# Make a skill check fair to read: DarkSignal cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## A. Do not add a lock dial

**Decision (E0).** Reject the dial for DarkSignal. It puts a panel in the aim box while enemies act, tests a verb used nowhere else, and would turn press-once waits (John t298u) back into demanding input.
**Legal method kept:** *easy → hard with kept progress* can live inside existing waits, scans and judgement beats.

## B. The human-or-mimic judgement is the project's best check

**Today (D-E1, beat 4, `src/sim/chapter-streets.js`).** The task line says to scan first, that each misdirection costs 30 Cash, how many are sent and what is already assessed. A scan removes a mimic from the offers. A wrong pick is fined and the story continues. There is no twitch input, and the stake is told in advance. Keep this.
**Missing notice:** the line says "scan" without the control, and an unlucky stance can select a different body than the one judged ([case C](../../offer-interaction/cases/darksignal.md)).
**After (E0).** Add the glyph once at the first suspect in scan range, and fix selection by aim. The wording of the stake stays.
**Checks:** with scans only, a player can finish with no fine; with no scans, the beat can still finish; facts and fines are unchanged.

## C. The crate race: a stake told at the choice (keep)

**Today (D-E1, beats 2 and 5).** The carrier choice and each socket label state the trade in plain terms: Pilot Well gives 15 extra seconds, two scouts and a powered lift; Vane Arcade gives a shorter deadline, no scouts and stairs. When the timer expires, the crate is intercepted and a replacement comes in 20 s. The clock uses sim time, stops while the claim is held, and is checkpointed.
**Why it is a model.** It is a check of route and judgement, with two honest prices, no dead end and a persistent consequence. The reference has no equivalent.
**Small gap.** Each interception lengthens the next window by 15 s, up to +45 s, and nothing says so. This is mercy, not choice value, so silence is acceptable.
**Optional (E0).** Append `next window +15 s` to the loss line. Change no number.
**Checks:** the text equals the `dropWindow` arithmetic for 0 to 4 interceptions; both carriers still finish the beat.

## D. If a check is ever proposed, file this sheet first

`question · accepted window in ms at 30/60/120 fps · drawn = accepted? · miss cost · leave cost · world paused? · second route · input per device · where on screen`. A blank cell is a FAIL, not a WAIVED. Device feel remains **PENDING** until a person plays it.

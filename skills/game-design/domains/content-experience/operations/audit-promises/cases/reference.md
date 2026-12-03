# Audit what the game says: reference cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## 1. A genre change, frozen in words

**Event × channel × importance:** whole game × all text × run.
**R-E1.** Carry-out loot, a timed exit, a trader, contracts and a lock dial all remain in code with no route to them. Several sentences still describe them. Each was harmless alone. Together they tell a new player about another game.
**Method:** after a direction change, search for the *nouns* of the old direction and classify each hit.

## 2. Silent money

**Event × channel × importance:** run end × savings balance × chapter.
**R-E1.** A quest tab hidden by a style rule still pays at run end. The player sees a balance that does not match the receipt. This is the *silent* status: hiding the panel removed the explanation, not the effect.
**Test:** balance before + every shown receipt = balance after.

## 3. Wrong key on a desk

**Event × channel × importance:** using a desk × key label × routine.
**R-E1.** The career desk names R; the working key is T. Every other prompt also says E on touch and pad.
**Method:** print a control from the binding table, never from a string.

## 4. A field nobody reads

**Event × channel × importance:** finishing a lesson × saved fact × chapter.
**R-E1.** The lesson writes a "done" fact that no code reads; the codex reads a kill count that no code writes. Each side looks finished in its own file.
**Test:** for every persisted field list writers and readers. Either set being empty is a finding.

## 5. Generous clocks on the wrong time (losing case)

**Event × channel × importance:** reading a receipt or surviving an arrival × timer × build to run.
**R-E1.** The growth receipt lasts 6.2 s and boss arrival protection lasts a few seconds, both on the wall clock. Pausing to read spends them.
**Rule:** anything the player must read or survive uses game time, or persists until acknowledged.

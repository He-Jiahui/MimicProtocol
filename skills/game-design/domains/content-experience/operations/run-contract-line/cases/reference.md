# Keep every contract readable and reachable: reference cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## 1. A two-step line that reads in one glance (任务线 layout, hidden)

**Event × channel × importance:** planning × shop tab × run.
**Observed (R-E2, opened by script because players cannot reach it).** Each line is a named group with a one-line purpose and two numbered steps; each step has verb and count on the left, money and unlock on the right.
**Method:** purpose → steps → two kinds of pay in one row. **Status:** DORMANT. The tab is hidden by a late style rule.

## 2. The impossible first step (losing case)

**Event × channel × importance:** accepting a line × quest row × chapter.
**R-E1.** The first line asks for three completed contracts. The contract list is always empty in this build, so the line cannot start. Its second step would also count a death as an extraction.
**Test:** for each step, run a fixture that satisfies it from a fresh profile through normal actions only.

## 3. Money from nowhere (losing case)

**Event × channel × importance:** run end × savings balance × chapter.
**R-E1.** The hidden lines still evaluate at every run end and add their cash to savings with a sound. The returned list is discarded. A run end can raise the balance outside the displayed total. The reachable maximum in one finish is 900 (300 + 600), because each line advances one step at most and the contracts line cannot start.
**Rule:** one ledger. `sum(named receipts) = balance delta` for every settlement.

## 4. Rewards that name missing locks (losing case)

**Event × channel × importance:** step completed × unlock text × chapter.
**R-E1.** Steps promise to open the codex, seal modifiers, two zones, a boss phase and a better drop. None of these has a gate in the running game.
**Test:** every unlock string resolves to a predicate that was false before and true after.

## 5. Career goals that do not count (losing case)

**Event × channel × importance:** career choice × desk list × chapter.
**R-E1.** The specialisation desk lists different training goals per career; experience actually comes from kills and stages for one character only. Others can select a career that does nothing.
**Rule:** the listed goal is the counter, or it is not listed.

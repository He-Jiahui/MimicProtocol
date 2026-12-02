# Cases: Repeat one variable and prove practice cannot settle

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [procedure](../SKILL.md)

These are worked design or review exercises. Existing behavior is identified by source; proposed timings and trial traces are not new game behavior or observed player sessions.

Study trail: t325u practice-range; src/sim/practice.js and test/practice.test.js; agentic invariants and first-divergence methods. [External examples and transfer limits](../../../../../provenance/FIELDNOTES.md).

## 1. Manual replay

**Set up.** Start seed 1, Rifleman, three stationary passive mortal level-1 dummies, strength 1, manual refresh. Base dummy health is 80×level. Record initial positions and cooldowns. Fire one identical input sequence, refresh and repeat.

**Work it.** Compare the opening positions (first at 89,82, next two 6 units apart), HP=80 and per-class cooldowns before the first shot. Next change only moving=true; compare aim tracking, not damage level. Keep counter and mortality fixed.

**Decide.** Unchanged setup reproduces the initial fixture 3/3; changing motion does not silently switch to auto, alter count or health. A larger DPS spread in the moving trial alone is not a balance defect.

## 2. Chest across death and exit

**Set up.** Take two practice chest awards and capture the session loadout. Trigger a death/rebuild, refresh, exit to hub, enter a real raid, reload. Observe profile write calls as well as contents.

**Work it.** Within the range, compare retained picks against the chosen session contract (current rebuild restores session items and links). On exit discard session ownership. Record any unrelated settings save separately by origin.

**Decide.** Expect zero range-originated profile writes at every boundary, identical campaign rewards, no practice picks in the real raid. A temporary write followed by cleanup is a Blocking failure even if end-state hashes match.

## 3. Auto vs immortal

**Set up.** Configure two level-2 dummies (160 HP each), strength 2, auto refresh, counter on, moving off. With mortal on, finish both and count replacement groups. Retest changing only mortal=false.

**Work it.** Mark the last kill and next tick; auto refresh operates on an empty group. Keep one alive in a third trial. Observe counter timing independently (initial eligibility at 2 s; spacing 4 s when conditions permit (X-EVAL-1; the pre-eval fixture used 3 s)).

**Decide.** One replacement group after clearing both; zero after merely damaging immortal targets or retaining one survivor. Do not mislabel immortal HP restoration as effective outgoing damage.

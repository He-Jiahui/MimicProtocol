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

**Decide.** Expect zero range-originated profile writes at every boundary, identical campaign rewards, no practice picks in the real raid. A temporary write followed by cleanup is a Blocking failure even if end-state hashes match. For a measured positive control, inspect X-CONTENT-FIX-1 `083817f7:handoff/content-fix/range-isolation.json`: reload before confirming Reset; 2 picks survive death and refresh, 0 enter fresh practice or a real raid. Range writes = 0; the subsequent real departure produces 4 writes, showing the observer was live.

## 3. Auto vs immortal

**Set up.** Configure two level-2 dummies (160 HP each), strength 2, auto refresh, counter on, moving off. With mortal on, finish both and count replacement groups. Retest changing only mortal=false.

**Work it.** Mark the last kill and next tick; auto refresh operates on an empty group. Keep one alive in a third trial. Observe counter timing independently. At catalog start `d2685cd0` eligibility starts at 2 s and the checks recur every 3 s. X-EVAL-1 `fd454b60` uses alternating 2/4 s onset gaps when the target stays in sight; [measure actual warning expiry](../../../../evaluation-gates/operations/measure/cases/01-range-rhythm.md). A cadence change cannot establish that mortality or refresh works.

**Decide.** One replacement group after clearing both; zero after merely damaging immortal targets or retaining one survivor. Do not mislabel immortal HP restoration as effective outgoing damage.

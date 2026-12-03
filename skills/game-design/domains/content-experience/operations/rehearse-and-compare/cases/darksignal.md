# Let practice answer one question fairly: DarkSignal cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## A. The range does not test my operator

**Before (D-E1).** `PracticeSession.build` calls `new Raid({ world, seed, classId, mode, warning })`. Gear, tree and training are absent, so they default to empty.
**After (E0).** Setup gains `Build: Mine / Standard`. *Mine* passes a deep, frozen copy of gear, tree and training as inputs. *Standard* is today's behaviour. The live line names which is active.
**Checks:** [zero range-originated profile writes](../../../../growth-flow/operations/practice-range/cases/worked.md), including wear; mutate the copy in range and compare the profile object; Standard output equals tip.

## B. Equal-window A/B

**Before (D-E1).** Operator meter exists, off by default, resets segments after idle; `rangeDamage` is an unused key.
**After (E0).** Range-only `Measure` action: press, strike; from first hit collect 10 s of sim time, then freeze `A 412/s`. Change one thing, press again: `B 455/s · +10%`. Leaving the window early prints `not measured`. Uses existing meter events.
**Checks:** identical setup twice with the seed fixed gives identical values; pausing does not consume the window; killing the target early prints time-to-kill instead of a fake 10 s rate.

## C. Visible controls for the room you are in

**Before (D-E1).** `rangeBar` and `rangeCard` are in the hidden `sheet` slot, so the refresh control is shown only in Pause.
**After (E0).** One bottom-edge line in range mode only: `F refresh · E chest · Esc setup`, with device glyphs, inside the existing edge budget. Not a panel.
**Checks:** layout probe for range at all sampled viewports; pad shows Back, touch shows its own button.

## D. Rehearse the project's own verbs

**After (E0).** Two optional target types: **Scan pair** (one resident, one mimic; scan reveals; a wrong pick only marks "wrong") and **Wait point** (a 2 s interaction that runs backward out of reach). They rehearse beat 1 and beat 4 without gating them or fining Cash.
**Checks:** no fine, no bestiary kill, no chapter fact; chapter starts identically with or without range use.

## E. Keep the counterfire rhythm

**Today (D-E1).** First cue at 2 s, then alternating 2 s and 4 s, live telegraphs, separate moving / counter / mortal switches, death respawn. This already beats the reference, whose targets never attack. The reviewed [tempo and recovery bands](../../../../evaluation-gates/rules/personas.md) stay frozen.

# Cases: Turn a numerical reward into a decision comparison

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [procedure](../SKILL.md)

These are worked design or review exercises. Existing behavior is identified by source; proposed timings and trial traces are not new game behavior or observed player sessions.

Study trail: GameForge game-designer; gd-pacing-progression; src/sim/tutorial.js, mainline-track.js and practice.js. [External examples and transfer limits](../../../../../provenance/FIELDNOTES.md).

## 1. One cell, two plans

**Set up.** Annex describes a cell loaded per 24 rounds landed. Use a granted single cell and identical painted targets for two paper trials; verify live requirements before a future capture. Plan A: re-fire M2 during cooldown. Plan B: save the cell for Barrage.

**Work it.** Trace input, cell count and eligible next action at t0, immediately after spend and after cooldown. Keep target HP high so death cannot end the comparison. Then ask a player to choose without a prompt.

**Decide.** Spend path makes one immediate extra Line possible; saving path retains a cell for the ultimate. A damage increase with identical available actions would not illustrate this theory. Whether the choice is legible needs player evidence. The later, runnable control at X-CONTENT-FIX-1 `083817f7:test/content-transfer.test.js` also checks the Annex A5 reader: after one coached cell shot, either another cell shot or Barrage with `channel.cells=1` qualifies. A free Line and empty Barrage do not. A green combat verb test alone would miss a lesson that still demands one specific spender.

## 2. Pair prepared vs fused

**Set up.** The practice chest can raise both halves to at least level 4 without linking them. Start with two legal halves below 4, choose Prepare a pair, then compare a separate trial that explicitly picks the ready link.

**Work it.** Snapshot levels, ready state, active links and next available chest choice after each decision. Compare a half already at 5: preparing should not reduce it. Keep class and target group constant.

**Decide.** Preparatory choice leaves 0 new active links, explicit fusion yields 1. If the only evidence is a higher damage number, the decision under test has not been observed.

## 3. From surviving to choosing when

**Set up.** Compare a crate hold with a siren before its first wave. Match player power and reduce one source of threat during teaching; leave the siren dormant until the player chooses a starting position.

**Work it.** Give one safe rehearsal, then a second encounter with no marker. Log position before activation and whether the player chose to reposition, defer or start. Compare with a control that starts on approach: it eliminates a verb even with identical enemy count.

**Decide.** Require a real opportunity to defer without automatic activation. Never infer “more agency” from 3 waves vs 1; the distinguishing observation is who determines the start.

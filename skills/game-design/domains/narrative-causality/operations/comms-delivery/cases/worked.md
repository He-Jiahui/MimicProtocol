# Cases: Keep an enduring lesson and expire a stale instruction

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [procedure](../SKILL.md)

These are worked design or review exercises. Existing behavior is identified by source; proposed timings and trial traces are not new game behavior or observed player sessions.

Study trail: t325u comms-delivery; src/ui/hud-modes.js relayHold; test/speakers.test.js. [External examples and transfer limits](../../../../../provenance/FIELDNOTES.md).

## 1. Lesson interrupted by combat

**Set up.** For an 80-character teaching line the current reading hold is max(6,80×0.075)=6 s; ordinary line would get max(4,80×0.055)=4.4 s. Queue an ordinary combat moment at +1 s.

**Work it.** Walk the teaching line through the new moment; do not shorten the lesson to a 1 s glimpse. Keep world input live, separate from deliberately opening the radio history. Compare the same words tagged as a moment.

**Decide.** Lesson keeps its teaching hold; no duplicate lesson or forced pause. A calculated 6 s is an E1 timing check, not evidence a first-time player read it.

## 2. Device gone before its call

**Set up.** At t0 queue a Supply Drop direction behind a lesson. Resolve the drop at +2 s before the line could display at +6 s. Repeat with resolution after the direction is already visible.

**Work it.** Tie the direction to the active drop identity, not just a global “drop exists”. In the second trial replace it with another drop of the same type. Check the queue on dequeue and visible state on invalidation.

**Decide.** Zero directions to the old drop in either trace after invalidation; a new drop must not renew the old instruction. A historical lesson may remain available without reentering the live queue.

## 3. Quiet traffic handoff

**Set up.** During a mainline lesson inject three optional side calls followed by one valid lesson line. At handoff check the first two display opportunities and compare against a clean free exploration entry.

**Work it.** Discard muted invitations as they arrive. Generate fresh opportunities using live state once the district opens. Keep any durable lesson available deliberately; queue caps alone would still allow two stale lines to return.

**Decide.** Zero muted calls replayed, one handoff signal, no gameplay input captured by radio. If a post-handoff event is actually new, attribute it by ID rather than counting all chatter as a failure.

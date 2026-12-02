# UI profile: count from the event, not the first painted pixel

Use these rules on the screen owner’s real open/update/close path. An author's duration field alone cannot certify the wiring. `t=0` means the visible state is committed; measure the first *eligible fresh* input from there. The phase is chosen by what the player experiences: delaying an unreadable title and calling it a “settle” does not buy more time.

| Rule | Operational test | When it fails |
| --- | --- | --- |
| Entrance ≤200 ms | Last end of a track that makes the container/content visible, including delay, is ≤200 ms. The first frame already communicates the action. | Remove travel or a second layer; never fade a button from unreadable behind decorations. |
| Exit ≤150 ms | Last visible exit frame, including any child track, occurs by 150 ms. Input ownership is released at 0. Immediate removal is valid (0 ms). | Hide/cancel now; if a tail is necessary use an inert, presentation-only surface. |
| Standard motion 200–300 ms inclusive | Finite, non-enter/exit feedback returns to its base appearance in that interval; no repeat/hold fill. No motion is valid instead. | Replace continuous pulses with a static state and a single edge cue. |
| Exactly one entrance owner per animated container | Count parent entrances **and** nested entrances caused by this event; allow one, or zero for a static surface. | Remove children's slides/reveals. Decorative ink on visible glyphs does not reveal controls. |
| Optional child stagger 20–40 ms, span ≤300 ms | For `n` participating accents compute `(n − 1) × step`. No delayed first item. For ordinary accent motion, **last start + duration ≤300 ms** as well. Thus 4 × 200 ms ink strokes stepped by 40 ms have a legal 120 ms start span but an illegal 320 ms finish; use 24 ms (272 ms finish) or fewer accents. `n=0/1` has span 0. | Limit count, make excess static, or set the whole group simultaneous. Never truncate the choice list. |
| High frequency: zero stagger | On repeated updates, all changes start now; no timer queue, delayed sibling, or cascade via list remount. | Remove the sequence. Retain a static persistent cue for urgent state. |
| Never block | On the first visible frame activate with a fresh pointer, key or pad press; a semantic action occurs exactly once, before any animation completion. Held opener must still be consumed. | Bind the control first, separate old input identity from elapsed time, then paint. |
| Cancel/return to rest | Dismiss or replace at 1 ms and at mid-sequence. No pending action, orphan accent, focus jump or stale surface after the last track. Reduced motion keeps information and access with zero decorative tracks. | Cancel tracks on removed elements; preserve the entrance of a plate that stays mounted. Store durable state in the DOM/model independently of motion. |

A toast may be **readable** for seconds; a warning may stay red as long as danger lasts; neither justifies moving pixels for that duration. Input validation (e.g. invalid practice group size) and intentional modality are semantic, never animation deadlines. [Choose a case](../../../TREE.md).

**Accent the changed fact.** The return screen may include both routine cargo and an assessed penalty. Run the same transition with assessed 0 and 30, including collected 0. Require equal input timing in both; only the assessed receipt earns the additional 200 ms ink track. Try an immediate return and inspect the *detached owner* for lingering tracks. See [assessment, receipt and interrupted return](../operations/mode-shell/cases/checkpoint-receipt.md).

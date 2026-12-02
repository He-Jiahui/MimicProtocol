# Relay: read a lesson after the line has left the field

**Trigger:** receive a teaching line in mainline, then pause and review it. `HUD.readRadio` and `readerLines` distinguish durable lessons from instructions whose world condition expired. Reading a transcript is deliberate even when a teaching-mode pause presents that context on entry.

| IA class | Information on the Relay reading surface |
|---|---|
| Must Show | Valid lines with speaker/content, ordered for reading; visible route back |
| Contextual | Qualifying instruction while its world condition holds; useful empty state when no lines qualify |
| On Demand | Open Pause and inspect the Relay record; collapse/leave to return to the prior command or play |
| Hidden | Stale context-sensitive directions; inactive combat buttons as focus destinations |

**Copy:** give the reader a labelled boundary in the paused surface. A vertical list is correct here: its order represents time, not marketing hierarchy. Permit wrapping and scrolling without moving the entry/return control off the focus path. Preserve the next actionable cue for the field; do not turn all history into a live feed. Read policy may differ in hub/range, where radio history is not a valid action.

**Check:** send one enduring lesson and one instruction whose target ceases to exist. Leave and reopen reading: verify expiry policy rather than assuming every entry survives. Navigate to the end of a long transcript with keyboard/pad, close it, and check no transcript paragraphs remain visible during aiming. Source inspection establishes eligibility; only a rendered, populated reader can establish actual wrapping, scroll reach and focus.

**What practice changed.** Put a named, focused scrolling region inside `#radioReader`, not a second full-screen modal. With 40 eligible synthetic notes and one expired note in the real receiver, the expired note was filtered out. One controller direction moved the scroll by 80 CSS px; a shoulder exited the reading area and B collapsed the reader onto its summary without closing Pause. This proves scroll handling for that fixture, not delivery or comprehension of 40 genuine scripted lines. When a global pause sheet is repurposed for title settings, hide the in-raid receiver.

# Cases: Arrange a command, reader or offer around its decision

[Procedure](../SKILL.md) · [rules and evidence](../../../rules/checks.md).

**Package scope for the five following cases:** X-UI-LAYOUT-1 `4f65b159d1df86e654f9389a9ab57c7a059a929e`, `REPORT-X-UI-LAYOUT-1.md`. Implementation names and fixture results refer to that revision; they do not assert an integrated runtime on this catalog branch. [Geometry and waivers](../../../rules/checks.md).

## 1. Bag: move one piece without losing its place

**Trigger:** deliberately open the bag (Tab / D-pad Down) with a multi-cell item, an occupied neighbor and one empty region. The old `src/ui/bag.js` already has a spatial pack and separate action tools. Preserve their spatial semantics; a column of product cards cannot express packing.

| IA class | Information while operating Bag |
|---|---|
| Must Show | Pack cells/occupants, pockets, current load and a reachable close path |
| Contextual | Selected piece facts and valid actions; no-fit state; broker action only when legal |
| On Demand | Enter bag from the field; choose an item for its details or rotate/move it |
| Hidden | Secret attributes of sealed gear, practice settings, field teaching panel as an input target |

**Copy:** place the pack grid beside its companion information where width permits. Put item commands in a horizontal row near the selection. Let a narrow screen scroll the real grid without redistributing occupied cells; arrow down in a pack means the next row, not the next HTML block. After rendering new cells, focus the corresponding selection/coordinate or explicit close fallback. A glyph must still have the item's name for keyboard/touch inspection.

**Check:** select → rotate → attempt occupied position → cancel → close. Reject losing or duplicating the item, moving a background actor on the same press, or Escape leaving the sheet before cancelling a held selection. For the simple selected case, exactly two Back actions unwind selection then sheet. Verify the public facts and placement match pointer input; orientation is not a free extra pack slot.

**What practice changed.** Keep one Close in the sheet header. Preserve focus when replacing `invBody` by resolving the selected action/item/cell again; a reference to the old DOM node is stale. A configured bag in Chrome exposed 4/4 controls to the synthetic shoulder cycle; a four-step placement moved an item and kept focus inside. Repeat with a full pack when changing the grid. Neither that sample count nor a count of DOM nodes establishes physical device usability.

## 2. Map: choose the cost of a detour

**Trigger:** in free exploration, open Map (`M` / pad Back) while carrying loot. One route is closer to safety; a detour can expose the operator longer for a different opportunity. The Operate surface may occupy the center because the player intentionally switched decisions.

| IA class | Information while operating Map |
|---|---|
| Must Show | Map plot, current position, available navigation/filter controls and Close |
| Contextual | Followed route, held contracts and site detail when present/selected |
| On Demand | Legend, route explanation and expanded quest/connection details |
| Hidden | Full map in the prologue; disabled follow-only action without an eligible link |

**Copy:** anchor plot and companion commands to regions of the map sheet, group filters horizontally and use a true list for alternative routes. World-map coordinates are data and may position symbols inside the plot; do not use those coordinates to lay out the sheet or close button. Expose map commands via focus/selection so no decision depends solely on hover. Close returns to field without leaking a second interaction.

**Check:** compare two real opportunities for distance/clock/risk; do not invent a payoff if data does not distinguish them. Switch a filter, select a route and reach Close without the pointer. Compare programmatic focus to the painted control after zoom. If the player can see an alternative but no command for selecting it is reachable, record FAIL regardless of how clean the map looks.

**What practice changed.** Make the actual plot a focus stop. In `src/ui/layout-focus.js`, a keyboard/pad cursor moves by 1/32 of the canvas span (Shift+arrow: 1/128), projects to client coordinates and invokes the existing pick operation. A shoulder step leaves the plot even though it owns four directions. In the sampled map all 31 eligible controls could be cycled; a scripted move and activation changed pin count from zero to one. The point is an input equivalent for choosing arbitrary ground as well as listed sites.

## 3. Pause: configure and return without crossing a destructive action

**Trigger:** pause during a raid to adjust volume, then resume. The launch shell placed an entire control table, radio, options and quit on the same scrolling surface. Entry into Pause is deliberate, but it does not mean every secondary decision is active at once.

| IA class | Information while operating Pause |
|---|---|
| Must Show | Resume; identifiable settings groups; exit with its consequence distinguishable from Resume |
| Contextual | Range retry/configure only in range; mode brief and valid radio when available |
| On Demand | Specific option values, reference material and full telemetry when opened |
| Hidden | Pointer interactions with field controls beneath the sheet; unavailable mode commands |

**Copy:** prioritize Resume at entry, group related switches horizontally and isolate the way out at the end. An accessible control is both visible *and* usable: left/right on a range/select changes its value, another movement leaves it. A long list of independent settings is defensible inside its own operation; alternating full-width paragraphs with unrelated buttons is not. Keep text references in their reading boundary.

**Check:** open → Resume focused → adjust volume → leave that control → Resume. Count hidden/disabled targets in the live route (expect zero). On a second visit arm Abandon once, move focus away, return: it must be disarmed. Verify the ring survives mouse-to-pad changes. Check standalone hub Settings too: reusing the DOM must not reveal a stale raid transcript.

**What practice changed.** Four disclosure summaries share one horizontal rail. Their closed descendants must not appear in the focus list even if the rendering engine reports a rectangle for them. The native Chrome run visited all 8 enabled stops while closed, then 25/25 after opening Graphics. Directional input picks a visual neighbor, shoulder traversal provides a deterministic cycle, and Back inside an opened pane returns to its summary. A full cycle proves enumeration; it does not prove the directions felt intuitive to a person.

**Input parity case:** hovering a skill is insufficient for a controller player. Put the same six live skill/medkit entries under Pause → Guide → Skill details, also reachable on touch. In a browser fixture, activation of both summaries exposed six named entries and a single Down scrolled the focused Read region by 78 CSS px. Back closes the innermost open disclosure first. This is input-routing evidence, not evidence that players discover the path unaided.

## 4. Relay: read a lesson after the line has left the field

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

## 5. Level-up: choose the outcome, not the decoration
**Trigger:** a level-up opens while the operator is holding a combat key. Use the existing `#choiceCards` and `src/ui/choice-input.js` policy. The Persuade layer presents the alternatives; it must not turn into a title, paragraph and call-to-action repeated down a page.

| IA class | Information while considering the offer |
|---|---|
| Must Show | Available choices, short comparable effects, selection state and claim path |
| Contextual | Discard/resolve capacity conflict when required by the specific draft |
| On Demand | Deliberate focus/inspect on an option; supplementary ownership detail where applicable |
| Hidden | Field interaction targets and unavailable choices; do not advertise an unsupported skip |

**Copy:** use a coherent row of peers with consistent order and icon+label. Numbers and direction keys move selection; separate activation takes the card. For a short viewport preserve reach, even if the row must wrap. On a forced choice, leave policy is governed by the game; do not add a fake dismiss.

**Check:** trigger the draft while pressing Digit1 (also medkit), ensure it cannot commit a reward by itself, visit each offered card by direction, then activate with a fresh press. Count reachable legal choices / all legal choices and observe the selected result once. Inspect each option's actual simulation effect before claiming no empty reward nodes. If a later choreography blocks an already-legal claim, file the measured delay with that owner; do not redesign its presentation timing here.

**Sibling difference.** Layout `4f65b159d1df86e654f9389a9ab57c7a059a929e` measured 3/3 reachable cards **after** its inherited 600 ms guard; that receipt does not prove first-frame access. Choreography `8bb5b1dfb241c30d2bcfd5fac2c36ffdcdfad450` removed the blanket wall and tested deliberate activation on a frozen paint clock. Retain layout’s contrast between selection and claim; adopt the [fresh-edge input test](../../../../ui-choreography/operations/reveal-choice/cases/worked.md) when reconciling the implementations.

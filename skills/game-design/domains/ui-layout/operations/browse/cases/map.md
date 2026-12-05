# Map: choose the cost of a detour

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

**Nested owner test.** Focus Map Zoom, pause, then press P: return to Map Zoom, not the Close fallback. From Pause deliberately open Bag: exactly one sheet is active. Back in the map legend returns to its summary on the same map. Send Start+A in the same synthetic frame: only the transition acts. An input that reached two owners is a failure even if both sheets separately enumerate all their controls. Run `tools/layout-owner-check.mjs` in a disposable raid.

**Phone detour: zoom the place being examined.** At 568×320 in a seed-12 raid, start on the whole district and spread two contacts on the plot from 40 to 80 CSS px. A player-centred preset cannot substitute for this task: the original crop stayed 500 m wide. The pinch crop measured 250 m and the original ground stayed under the midpoint (0 m error away from the district edge). Translate the midpoint 12 CSS px, then drag with one finger. Check displacement against `dragPx × visibleMetres / plotWidthPx`; edge clamping is intentional. A release, cancellation or lost capture must not select a route. Finish by tapping empty ground: exactly one pin and its followed route distinguish working selection from a blanket click block. Keep the existing player/whole-map button for a one-finger shortcut. This receipt measures the input path, not how easily a person discovers it.

**Challenge the input owner mid-pinch.** Hold both contacts at 2× and open Pause without releasing either. An inert map can still receive captured pointer events: on the first implementation, spreading behind Pause changed 2× to 2.5×. Cancel capture when the map yields ownership. Keep both the crop and pin count fixed through stale motion, release and Resume; a new tap or keyboard pick must still work.

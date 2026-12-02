# Range: repeat the encounter without a settings wall

**Trigger:** the player wants to compare two casts against the same dummy group. The original renderer can enumerate movement, retaliation, mortality, target configuration and bonuses alongside active combat instruments. Separate the act of configuring from the act of casting.

| IA class | Information in Experience |
|---|---|
| Must Show | Operator instruments and current target count/plates; direct retry binding remains active |
| Contextual | Active target state and health while there are targets; nearby practice actions |
| On Demand | Pause for retry/configure; exact setup switches/counts and temporary bonus detail |
| Hidden | District clock, contract economy, extraction objective and mainline lesson |

**Copy:** place restart and setup next to each other as related operations. Reserve stable edge space rather than adding a platform settings form above the aiming point. On a standard pad the range overrides the field's Back/map binding with retry (`HUD_MODES.range.pad` → `KeyF`); ensure configuration is reachable separately in Pause. The primary decision is repeat *or* configure; returning from setup is not a fresh campaign deployment.

**Check:** configure one moving and counterattacking setup, repeat it twice and compare its switches/count. Make sure the map action was not advertised for this mode. Test center occupancy with maximum current target plates and normal instruments; a target list that is always drawn belongs in the persistent budget even if it looks like a diagnostic. Do not mark range profile isolation verified from geometry; the range owner tests that separately.

**Current implementation.** The field keeps target count/health in the navigation slot. F or the range pad override repeats directly. Pause groups `rangeAgain` and `rangeConfig`, and the range brief's disclosure exposes switches and temporary bonuses. The old `rangeBar` and permanent configuration card are sheet-class information. For touch, the route to repeat/configure starts at the pause control; do not reserve another permanent action row merely to mirror the keyboard shortcut.

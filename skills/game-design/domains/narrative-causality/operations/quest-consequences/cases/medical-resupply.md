# First aid after the player has already treated the wound

[Procedure](../SKILL.md) · [captured before/after](../../../../../../../handoff/rev-content/first-aid.json) · [executable controls](../../../../../../../test/prologue-script.test.js)

**Decision:** when a required consumable can be used before its lesson, does the objective read the player's action or the item's identity? `P-T3 First aid × objective / spoken instruction / quick pocket × required to continue`. Start at the P-T2 checkpoint, activate the signal and approach First aid in three different states. Seeded simulation at 60 Hz; no physical-device or player retest.

| At First aid | Start tip `083817f7` | Corrected |
| --- | --- | --- |
| Used only the issued kit early; 123/123 HP, zero kits | The prompt still requested key 1, but this trace **did** advance after 5.533 s. | No unusable prompt, no second kit or input, same time to the boulder. |
| Used a different kit, allowed regeneration to finish; the issued kit remains | Key 1 refused at 123/123; still at First aid after 60.017 s. This controlled inventory variant demonstrates the UID dependency, not the reporter's exact save. | Moves to the boulder after 5.533 s; still owns the issued kit. A partially healed, in-flight alternate treatment also counts after application, without consuming the issued kit. |
| Removed the payload without treating; retained the case receipts (negative control) | Zero kits and a false success: the boulder opened at 18.303/123 HP. | Exactly one usable kit at 18/123. Waiting doesn't give a second. One treatment reaches 123/123 and opens the boulder after 3.55 s. |

The writer is a successful medkit use; the reader is the medical task. Wait for the actual application to finish. Hide instructions whose action is already satisfied. For an untreated wound, count usable carried supplies, normalize packed spares into pockets first and issue exactly one if still empty; a full grid is not a full belt. Exercise a real bag move and the unsynchronized-spare boundary; require the original item to survive with a single UID. Leave the normal pre-mission key, treatment times, damage and cooldowns intact. The original player report is separate from these automated traces.

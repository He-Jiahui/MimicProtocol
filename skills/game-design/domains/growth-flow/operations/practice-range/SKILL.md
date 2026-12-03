---
name: practice-range
description: "Repeat one variable and prove practice cannot settle in Mimic Protocol design or review."
---

# Repeat one variable and prove practice cannot settle

[Theory](../../theory/model.md) → [rules and units](../../rules/checks.md) → [worked cases](cases/worked.md).

Start from class selection into a simple practice scene. Use the class’s live combat behavior so the player can judge its feel. The range owns its own HUD and transient session. Show the selected class, active dummy setup and temporary bonuses; keep campaign objectives, extraction payouts and unrelated event chatter out of this mode.

Expose three independent dummy switches: stationary or moving, passive or counterattacking, mortal or unkillable. Keep **refresh mode** separate from **spawn count, level and strength/intensity**. Make it clear whether a change affects the current group or the next refresh. A manual refresh must let the player repeat the same setup; a player should be able to compare one variable without reselecting the others.

Offer an inexhaustible practice chest for trying in-raid bonuses. Its picks belong to the current range session only. Player death respawns the selected class in the range without normal raid settlement. Define which temporary picks survive a respawn, communicate that choice, and clear all practice state on exit. No reward, item, currency, unlock, quest credit or other range write may reach the out-of-raid profile, including through autosave, death, refresh, exit or reload. Avoid writing and then undoing profile changes.

For a later implementation, capture profile state and observe its write boundary while entering, taking repeated chest picks, killing targets, dying, refreshing and exiting or reloading. Expect **zero range-triggered profile writes**, identical profile contents, and no practice buffs in the next real raid. An unchanged final balance alone misses transient writes. Read the [upstream training skill](https://github.com/jammyfu/open-game-skills/blob/cdd133e8fd71b45fb519c49cd3532b1bed3ec83c/skills/disciplines/training-mode/SKILL.md) for reset reproducibility and combat parity. Recording, rollback, frame displays and fighting-game guard modes are optional upstream examples, outside this brief.

Ported from the locally authored t325u brief; reading links point to the original pinned sources.

Freeze the range config, use live combat, then track two ledgers: session loadout and external profile writes. Include retry and leave/reload in the same evidence packet.

Study trail: t325u practice-range; src/sim/practice.js and test/practice.test.js; agentic invariants and first-divergence methods. See [source decisions](../../../../provenance/SOURCES.md).

When the complaint is “the range boss does nothing,” start with [Counterfire, live casts and teardown](cases/boss-skills.md). Identify a concrete `ENCOUNTERS` body, enter through the range selection, and step time with no skill calls. Count the warning, its resolved release, and the time at which the warning or wind-up clears. Compare a quiet dummy and an active ordinary hunter. Reserve phase damage, mixed targets and refresh for separate probes; a valid first cast cannot attest to those paths.

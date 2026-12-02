# Worked trigger-and-effect pairs

Source: X-ITEM-RUNES-1 at tip `756d4bc1`. Nothing here is in the game. Settings are trials; results are model or bot output, never human evidence. Rerun with `node skills/game-design/practice/x-item-runes-1/bounds.mjs` from the repository root.

## 1. One event, three fires

**Set up.** Sensor `trigger_cam` at level 4: 30 points per M1 press, cap 100 per second. Effector cost 10, meter 0.
**Work it.** 30 ≥ 10: fire and keep 20. Fire and keep 10. Fire and keep 0. The HUD shows `×3` and 0%. With a cost of 12: two fires, remainder 6, HUD `×2` and 50%.
**Decide.** Loop while the meter covers the cost. Retarget on every fire, so the second and third do not hit a corpse. Reject an implementation that fires once per event and discards the rest.

## 2. Frequent against rare

**Set up.** M1 cast every 0.45 s paying 18, cost 10. R cast every 25 s paying 750, cost 120. Both halves level 1, 30 engaged minutes.
**Work it.** Model: 40.0 points/s and 240 fires per minute, against 30.0 points/s and 15 fires per minute. One R press produces up to 7 lances of 72 base damage each at minute 0.
**Decide.** Compare points per second for parity and *fires per event* for feel. The rare pair may pay less per second because the player chooses the moment.

## 3. The hit that lands later

**Set up.** Surveyor places a stake with R, then its pulses land. They print as `Offset Break` with `m2:false`. A Toxic pool applies Venom that ticks later.
**Work it.** By the printed label, the stake pulse charges the M2 sensor. By origin, it charges the R sensor. Venom ticks follow the application that added them.
**Decide.** Store the origin on the stake, pool, trap, sentry or timer when it is created. Test by binding an M2 sensor and an R sensor together: one stake must charge only the second.

## 4. An event with no target

**Set up.** `breech_relay` charges when M2 is pressed. `arc_splitter` needs a target. No enemy has been hit.
**Work it.** Every candidate must pass `isTarget`, stand on the same level and be in line of sight. In order: hit target or attacker; nearest legal enemy to the event point within 12 m; nearest to the player within 12 m with line of sight; a seeded random direction.
**Decide.** Every damage effector uses this list. Replay the same seed and input: direction and target must repeat. Include one civilian in range as the control. They must be neither hit nor chosen.

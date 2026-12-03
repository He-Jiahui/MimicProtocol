# X-ITEM-RUNES-1 practice ledger

Design probes for [the sensor and effector design](../../../../DESIGN-X-ITEM-RUNES-1.md). Game code was read and run, never changed. Starting tip `756d4bc1abaf0d6420b77e0ad8486657ed050eda`. Scripted-bot and paper evidence only. No person played.

| File | What it is | Evidence |
|---|---|---|
| [rates.mjs](rates.mjs), [rates-result.json](rates-result.json) | Event rates, damage by slot and item share, bot raids | Measured, bot |
| [charge.mjs](charge.mjs), [econ.json](econ.json), [charge-result.json](charge-result.json) | The proposed sensor table, replayed over real events in 48 bot runs (four seeds, invulnerable and mortal); `pooled` holds median and range per class | Measured events, trial settings |
| [growth.mjs](growth.mjs), [growth-result.txt](growth-result.txt) | Draft Monte Carlo against the monster HP curve; first two blocks are the chosen setting with best and arrival-order pairing, then three rejected controls | Model |
| [bounds.mjs](bounds.mjs), [bounds-result.txt](bounds-result.txt) | 30-minute flood with real bursts, area and damage-pool multipliers, and the two worked pairs. It does not simulate links, and buckets start empty | Model |
| [REVIEW.md](REVIEW.md) | Independent review and dispositions | – |

**Caveats.** The bot picks the first card, scans when ready, rarely dodges and seldom uses Summoner R. Two invulnerable runs stalled (rifleman 1001 and surveyor 1001) and end early in the results. Invulnerable pace is an upper bound. The sensor rates in `growth.mjs` are the pooled medians from `charge-result.json`. They include today's accessory heals and shields, which the design excludes. The three sensors `near_miss`, `still_anchor` and `ward_meter` are starved by the bot. The growth model has no combat, zones deeper than the first, or advanced behaviors.

**Reproduce**, from the repository root after `npm ci`:

```sh
node skills/game-design/practice/x-item-runes-1/bounds.mjs
node skills/game-design/practice/x-item-runes-1/growth.mjs
node skills/game-design/practice/x-item-runes-1/growth.mjs .6 .65 0 1   # no catch-up
node skills/game-design/practice/x-item-runes-1/growth.mjs .6 .65 1 1 8 1 arrival   # no rebinding
node skills/game-design/practice/x-item-runes-1/growth.mjs .6 .65 1 0   # no trickle, unpaired first card
node skills/game-design/practice/x-item-runes-1/charge.mjs blade 1003 mortal
```

**Implementation addendum (t481u).** The entries above describe the design baseline. [Implementation practice](implementation.md) records the amended rules, new model runs, combat witnesses and independent review; the earlier review and its design-only waivers remain historical.

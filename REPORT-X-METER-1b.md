# X-METER-1b · Operator source shares

Branch: `codex/mimic-meter-t410u-20261201`, directly on X-METER-1 (`166af99e78ed6ec75e9ceb4c4147e9bebedc991b`).

Every bar shows **one source’s share of the entire selected category**: `amount / category total × 100%`. A 72-point hit source out of 144 dealt fills exactly half the track, even when only the top two sources are visible. Bar widths use the unrounded ledger amounts; the labels show at most one decimal place. Rows retain the ledger’s descending amount order. An empty category shows zero total and rate with no tracks or fills.

The desktop HUD previews up to three sources. Touch and smaller desktop windows show up to two, or one at heights of 370 pixels or less. Each row includes its source, amount, bar and percentage. The category, total and DPS, HPS or DTPS stay visible. Tapping the touch panel cycles categories; Pause → Combat shows every source. Landscape touch reserves space below Pause for the chart; portrait puts it above the thumb controls. Touch interaction prompts and the stall take priority, as does desktop loot search. Long source names can wrap in Pause.

Only the meter view and its CSS changed in the game. The existing `damageMeter` preference is still off by default. The eight-second combat window, attribution and combat rules are unchanged.

## Practice range stills

The same four-second Blade drill used for X-METER-1 produced the following results through actual attacks, incoming hits, regen and a medkit:

| Category | Total / rate displayed | Sources and shares |
| --- | --- | --- |
| [Damage dealt](shots-x-meter-1b/02-damage-dealt.png) | 144 / 36 DPS | Shearwake 50%, Anticoagulant bleed 20.8%, Three-Strike Combo 15.3%, Red Fray 13.9% |
| [Healing done](shots-x-meter-1b/03-healing-done.png) | 19.8 / 4.9 HPS | Standard Medkit 69.7%, Gear regeneration 30.3% |
| [Damage taken](shots-x-meter-1b/04-damage-taken.png) | 26.4 / 6.6 DTPS | Target Dummy · Counterfire 72.7%, Husk · Slash 27.3% |

[Settings enabled and all four damage sources](shots-x-meter-1b/01-settings-on-full-breakdown.png) shows the checked preference beside the populated pause breakdown. Desktop captures are 1366 × 850. Landscape touch (844 × 390): [dealt](shots-x-meter-1b/05-touch-damage-dealt.png), [healing](shots-x-meter-1b/06-touch-healing-done.png), [taken](shots-x-meter-1b/07-touch-damage-taken.png), and [Pause](shots-x-meter-1b/08-touch-full-breakdown.png). The [portrait capture](shots-x-meter-1b/09-touch-portrait.png) is 390 × 844.

## Verification and limits

- `npm test`: **804 passed, 0 failed, 0 skipped, 0 cancelled**, including all seven focused meter tests. The two new cases check sorted live and full rows across all three categories, full-total widths when a source is omitted, label rounding independent of fill width, and stale bars clearing on an empty or zero-only category.
- Chrome/WebGPU measured the painted fills against each source’s ledger fraction (within 0.1 CSS pixel). Browser touch events cycled all three categories. The compact charts retained two rows on a 1024 × 600 desktop and an 844 × 390 desktop, and one on a 667 × 360 touch viewport. The checked layouts kept range controls, warning captions and thumb controls clear. Separate desktop and touch spot checks found no overlap with visible instructions or controls on entry into the annex, first deployment or free exploration.
- A fresh profile started with the setting off. Enabling it persisted across a reload; the hub stayed quiet; disabling it hid the meter again. The original X-METER-1 report and stills are unchanged. No production build, push or merge was performed.

Touch was emulated in Chrome. Physical-device playtesting and translation remain open.

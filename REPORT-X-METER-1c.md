# X-METER-1c · Operator meter HUD

Branch `codex/mimic-meter-t411u-20261201`, directly on X-METER-1b `27e0d613d48cad6c6353600caf0dcc0824cee9c2`. The source name now sits on the bar. The length, the printed percentage and the category total all answer the same question: how much of this segment came from that source?

## Visual research

Searched the public web for Details!, Recount and Skada with “damage meter”, “screenshots”, “damage done”, “detail window” and “modes”. Inspected author-published in-game examples and project documentation. These are examples of particular configurations, not claims about every skin or version.

| Addon and evidence | What the example shows |
| --- | --- |
| Details! — [main window](https://media.forgecdn.net/attachments/215/323/mainwindow.png), [project documentation](https://www.curseforge.com/wow/addons/details) | A short rectangular window has a damage header above eight descending bands. Each carries an icon, rank and name on the left and a compact amount, rate and percentage on the right. The dark remainder makes the end of each colored fill visible. The documentation separates real-time displays from encounter summaries and chart tools. |
| Recount — [live window](https://media.forgecdn.net/attachments/107/881/MainWindow.jpg), [detail window](https://media.forgecdn.net/attachments/107/882/DetailsView.jpg), [project FAQ](https://www.curseforge.com/wow/addons/recount) | The small window ranks names on bars and groups numbers at the opposite edge. The leader nearly fills the track while its printed share is 28%: bar length and share can tell different stories. The FAQ describes clicking a bar for detail; the larger example breaks out abilities and hit types, with tables and pies. |
| Skada — [in-game bar window](https://media.forgecdn.net/attachments/106/633/skada-legion.png), [project documentation](https://github.com/zarnivoop/skada) | The header identifies both metric and fight. Equal-height bands with a common origin rank contributors; names remain readable over the colored portion while the numeric fields align at right. The documentation distinguishes bar, inline and text displays, and describes navigating to detail. |

**Adopted:** give the bars most of each row, keep a visible remainder, align values for vertical comparison, and reserve individual rates and the complete source list for inspection. These serve the live player's glance and the paused player's closer read.

**Rejected:** a leader-relative scale would make a 50% contribution look complete. Class colors, badges, rank prefixes, icon toolbars, textured skins, copied type or layout grids would add a foreign visual vocabulary to a single-operator HUD. Floating windows, multiple simultaneous meters and pie charts would compete with play space. No reference art, fonts, textures, icons or other addon assets were added to the repository.

## What changed

- Desktop: the leading three sources use 28-pixel-high bands in the game's existing instrument frame. The source sits over the fill; the share sits at the end of the track and the amount in its own aligned column outside it. A small midpoint mark helps distinguish, for example, half the total from a clear majority. The category switch and fill use the same accent; text identifies the category independently of color.
- Pause → Combat: every source gets a 32-pixel band, its share, amount and individual DPS, HPS or DTPS. Each source rate uses the same elapsed segment time as the category rate, including the one-second minimum and frozen quiet tail. Empty categories have no column headings or bars.
- Touch: the same bands carry wrapping source names; the amount sits above the percentage beside the band. Tapping the panel cycles categories. Touch and small desktops retain two sources, or one at heights of 370 pixels or less. The existing placement and prompt priority remain in effect.
- Widths use unrounded `amount / full category total`, even when lower rows are hidden; order remains largest first. Only the HUD markup, view, styles and focused tests changed. The preference remains off by default, the quiet window is eight simulated seconds, and attack, healing, mitigation, attribution and encounter rules are unchanged. No healing sources were added.

## Practice range stills

Same four-second Blade drill as X-METER-1b: a real skill hit and ultimate, damage over time, dummy counterfire, a Husk attack, gear regeneration and a Standard Medkit. The totals matched the earlier stills.

| View | Desktop (1366 × 850) | Landscape touch (844 × 390) | Reading |
| --- | --- | --- | --- |
| Full damage breakdown | [Pause](shots-x-meter-1c/01-settings-on-full-breakdown.png) | [Pause](shots-x-meter-1c/08-touch-full-breakdown.png) | Four sources: 18, 7.5, 5.5 and 5 DPS sum to 36 DPS. |
| Damage dealt | [Live](shots-x-meter-1c/02-damage-dealt.png) | [Live](shots-x-meter-1c/05-touch-damage-dealt.png) | 144 total. Shearwake contributed 72; its band ends at the midpoint. |
| Healing done | [Live](shots-x-meter-1c/03-healing-done.png) | [Live](shots-x-meter-1c/06-touch-healing-done.png) | 19.8 total / 4.9 HPS. Standard Medkit 69.7%, gear regeneration 30.3%. |
| Damage taken | [Live](shots-x-meter-1c/04-damage-taken.png) | [Live](shots-x-meter-1c/07-touch-damage-taken.png) | 26.4 total / 6.6 DTPS. Counterfire 72.7%, Husk slash 27.3%. |

[Portrait touch, 390 × 844](shots-x-meter-1c/09-touch-portrait.png) shows the panel above the thumb controls.

## Verification and limits

- `npm test`: **805 passed, 0 failed, 0 skipped, 0 cancelled**. All eight focused meter tests passed. Coverage includes the sorted preview vs. full list, true widths independent of rounded labels, empty categories, source rates across all three units, the initial rate floor and the frozen segment.
- Chrome/WebGPU: measured visible fill widths against ledger shares (error below 0.1 CSS pixel). Verified real touch events cycle categories; short desktop and touch layouts trim rows; range controls, warning captions and thumb controls remain clear. Verified touch interaction and desktop loot-search priority.
- A fresh profile started with the meter hidden. The preference survived reload, remained suppressed in the hub and hid the meter when turned off. With populated previews, entry checks in the annex, first deployment and free exploration found no intersections with visible objective, lesson, warning or control elements on desktop and landscape touch.
- Touch was emulated; no physical-device or full prologue playthrough was performed. Translation remains for the later pass. No production build, push or merge.

Repository handoff: `main` was `474dceff` at the initial check. Concurrent local merges moved it during this session (the main reflog records separate Seamwright, homing and Shearwake integrations). This worktree only read `main`; it did not merge, reset or restore that ref. The t409u and t410u refs remain at their supplied tips, and this package has only X-METER-1b as its parent.

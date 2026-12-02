# Barracks: distinguish an empty branch from a dead purchase

Historical replay: use `a3cf8bc` for the original receipt; candidate behavior is recorded in the owning case below or in the [case index](../../../../../TREE.md).

`on_open_barracks × HUD/copy × supporting`. Inspect Blade R and Summoner R in `src/sim/skill-data.js`; count `enh`, `pair`, `passive` and `tactics`, then look for a `LEARN` button targeted to either slot in `src/ui/hub.js` (`showBarracks`). Both branches have zero nodes, zero purchasable targets and working base abilities. `treeLastLevel` in `src/sim/progress.js` calculates the budget from the remaining nodes. A header still describes each empty section as open with zero points spent.

Gate on the right claim: the code supplies no way to spend a point on these two sections, so they are **not** two failed paid upgrades. A distinct presentation finding remains: “Open from the start” labels 2/2 informational sections as though they offered choices. Layout/Barracks owner can separate the base-skill description from allocation status; validate zero allocation labels on informational sections while an adjacent populated section still has its gates and buttons. Do not restore retired nodes merely to fill the screen. Player confusion has not been measured.

**Branch retest.** Run `node --test --test-name-pattern="retired R branches" test/barracks.test.js`. Read both class sections from rendered Barracks markup: require Base kit and the skill description, zero allocation prompts or learn targets, and an adjacent populated section that still offers allocation.

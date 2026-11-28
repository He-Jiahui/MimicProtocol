# Raid loadout costs: backpacks and medkits

Decision note for `904deb5`, including `94629a6`. **Recommendation:** keep a zero-Cash deployment at every Threat Tier: the 8-cell Issue Field Pack and two Standard Medkits. Sell individual 16-cell Patrol Packs and individual extra medkits. Make the 20-cell Long-Range Pack the one backpack money cannot buy. Cash buys certainty about what leaves the hub; a find can still change what the operator brings to the exit. All proposed prices and trial thresholds below are tuning guesses, not playtest results.

## What the Quartermaster sells

| Pack | Cargo grid | How to get one for deployment | Where it can be used |
|---|---:|---|---|
| Issue Field Pack | 4×2 = 8 | Free issue, always available. No sale value or stash copy. | I, II, III |
| Patrol Pack | 4×4 = 16 | **160 Cash per copy** after unlocking II; try 140–180. A purchase creates one owned stash item. | II, III |
| Long-Range Pack | 4×5 = 20 | **Never sold.** Find one in III and extract carrying it to own that copy. | III |

Keep the three shipped sizes. Eight more cells make Patrol a meaningful purchase; four more give a Tier III operator a reason to swap even after paying for Patrol. A fourth size would increase the cargo that can leave Meridian before we know what 20 cells do to earnings. Keep current empty weights (1 / 1.4 / 1.8 kg) and normal owned-pack sale values (Patrol 80, Long-Range 160 Cash). Selling a Long-Range removes it; it never creates shop or buyback stock. An unlock gives permission, never a free copy. Packs carry cargo; they add no rating, affixes, or worn slot. The four cargo quick slots and the waist's med pockets remain separate from the grid.

## Which tier counts

Use the Threat Console's **selected raid tier** (`tier`) for use and the profile's **highest unlocked tier** (`tierUnlocked`) for purchases. They already differ: a Tier I extraction opens II, and a Tier II extraction opens III. The tutorial annex does not count. Field-job stars grade individual jobs and pay rewards; class XP in `progress.js` can be earned even on death. Neither is a difficulty unlock.

| Queued raid | Legal pack at entry and in the street | Natural backpack finds for the trial |
|---|---|---|
| I | Issue only, even for a veteran | No better pack drops; no pickup bypass. |
| II | Issue or Patrol | Patrol only. A found Patrol can be used immediately for this raid. |
| III | Issue, Patrol, or owned Long-Range | Patrol or Long-Range. Only the Long-Range find can become an owned copy without a purchase. |

Any owned copy may stay in stash or be sold at any selected tier. Once II is unlocked the operator may buy Patrol **for later**, even with I selected. On switching from III to I with a Long-Range selected, show **“Tier I: Issue Field Pack. Long-Range stays in stash.”** Set the effective selection to Issue at the console and the walk-on lift. Only the pack actually taken is at risk; switching back to III requires selecting the expensive pack again. Check tier legality on field interactions as well as at departure.

Today the general container table has a 3.5% pack roll with a zone-dependent Patrol/Long-Range split, independent of Threat Tier. For the trial, suppress that roll in I, make a successful roll Patrol in II, and keep the existing rate and split in III. Fixtures with their own loot tables keep them. Mark a naturally found Patrol **“Field use only · returned at exit”** before pickup: it lets the operator carry 16 cells to safety, but cannot substitute for buying a hub copy. The extracted cargo still comes home in full. No exit fee, automatic purchase, or sale payout. A previously owned Patrol picked back up from the floor is still that owned item. A wild Long-Range instead reads **“Yours if extracted.”** This is the explicit exception to buying each better pack.

## Selecting, swapping, and settling a pack

At the Quartermaster, put **Buy one** and **Take on next deployment** beside the pack's dimensions, price, owned count and required tier. Buying leaves the item in stash; assigning picks one owned copy, by its existing UID, or the free Issue. Keep purchases closed during the training checklist, as for drones. At the Threat Console and lift show the actual pack, cells, ready medkits/cap, and assigned drone before launch. There is no pack rental fee or automatic replacement purchase after a death.

- **A pickup is a choice; fitting the upgrade is automatic.** In the world interaction and the bag's nearby list, show old → new cells, resulting loaded speed, displaced pack and any pieces left behind. Taking a legal pack with strictly more `width × height` cells fits it in that same action. Walking past it or searching a crate alone does nothing. For example, taking a Long-Range with a Patrol equipped changes 16 → 20 and puts that Patrol at the operator's feet. With these same-width grids, all normally placed cargo keeps its coordinates. Preserve the four quick-slot assignments and all med pockets.
- **Never auto-swap equal or smaller.** Leave the pickup on the floor unless the operator deliberately chooses **Swap back / Change pack**. Keep valid placements, then fit remaining pieces where possible. If anything would spill, name the pieces and require confirmation, even on an apparent upgrade. Drop each unplaced piece beside the old empty pack, reachable on the same floor; nothing is deleted. Undo means interacting with that actual pack while it is still in reach, with a fresh fit preview. It cannot recall gear from across the district or duplicate cargo already taken.
- **At debrief, settle one active pack.** An owned pack extracted in hand stays owned. An extracted wild Long-Range joins stash once and can be selected for III; finding it alone grants nothing. An issued pack or temporary Patrol leaves Issue selected for next time. The starting pack left on the street is lost, even if the operator extracts with its replacement. Death or curfew loses the active pack and any abandoned pack; stash copies that never left are safe. Show pack kept, returned, or lost separately from its cargo.

Insurance uses the same hub choice but a different ending. A Courier costs 120 Cash (2×2 bay, up to 150 Credits); a Hauler costs 300 (2×3, up to 400). An assigned drone returns unused on a normal extraction. On death or curfew it is spent **even if the bay returns nothing**. The debrief chooses whole cargo pieces that fit; neither the active pack nor any medkit is eligible. The pack itself is reusable on successful trips and has no drone benefit of its own.

## Buying the contents of the med pockets

Issue **exactly two Standard Medkits** every raid. All four existing qualities are sold after training, at every tier, including additional Standards. Keep today's effects. Sell singles: quantity three buys three doses occupying three pockets, with no bundle discount.

| Kit | Current heal / base use time | Trial Cash per extra kit | First price band |
|---|---|---:|---:|
| Standard | 35% / 2.0 s | 12 | 10–15 |
| Field | 45% / 1.5 s | 24 | 20–30 |
| Trauma | 60% / 1.2 s | 45 | 35–55 |
| Stabilizer | 80% / 0.9 s | 75 | 65–90 |

Buy into **hub medical stock**, charged once at the counter. Choose quantities from that stock for the next deployment; nothing fills or bills all available pockets by default. At departure, place the two free Standards first, then the selected paid kits in the displayed order. Key 1 still takes the first occupied pocket; the bag still lets the player reorder it. Show, for example, **“2 issued + 2 Field paid = 4/8; 4 empty.”** Only doses actually deployed leave stock; clear that order once. A cancelled departure costs no doses. If the waist changes, trim the selection from the end to fit, show the revised list, and leave excess paid doses in hub stock. Do not move excess orders into the cargo grid. Saving the stock deduction at departure prevents reloading the same paid order twice.

| Worn waist | Ready with no purchase | Maximum purchased extras at entry |
|---|---:|---:|
| None | 2/4 | 2 |
| Common (including issue) | 2/8 | 6 |
| Enhanced / Rare | 2/12 | 10 |
| Prototype / Legendary | 2/16 | 14 |

Preserve `94629a6` field behavior: ground and container kits of any quality cost nothing and prefer an empty med pocket, then a 1×1 grid cell; a kit with no room stays where it was found. Packed spares still feed emptied pockets. Keep the Wardline Kitbox's guaranteed medical find. Only hub purchases can add to the two **at entry**. Once deployed, paid, issued, and found kits share one rule: use them this raid or lose them at its end, including a successful extraction. No med resale, extraction value, refund, or drone recovery. State this at purchase; paid doses left at the hub are safe.

## What the prices should prove

The 300 Cash on a new profile is training money: completing the opening checklist with no raids resets Cash to **zero**. Neither the first Tier I launch nor a recovery run after losses should require a shop visit. An ordinary Tier I Survey contract pays 250 Cash **on completion and extraction**; loose raid Credits normally convert at 50% on extraction. That 250 is a reference purchase, not expected income per raid.

At trial prices, Patrol plus two Field kits costs **208 Cash**; adding a new Courier takes the basket to **328**. On the next successful trip the pack and unused drone need no replacement, but another two Field kits still cost 48. A full top waist of extra Standards costs **168** before insurance or repairs. This makes the last twelve extra pockets a choice, not a subsidy. Repairs and enhancements already use Cash; appraisal uses one **Lab Sample**, not Cash, and a reroll uses both. A player short on Cash can sell a sealed piece instead of spending the Sample to reveal it.

For the first playtest, record start/end Cash, kit spend and actual use, pack losses and replacements, and whether a drone or repair was forgone. Compare first outings separately from repeat II/III runs. If two ordinary successful I runs still leave players unable to buy two extra Standards (24 Cash) without selling worn kit, start at the low end of the price band. If successful III players feel obliged to buy a full belt every raid, compare an issue-only run on the same route: if medical finds arrive too late, fix that before lowering every price. If everyone ignores Patrol and waits for a free field copy, reduce temporary Patrol frequency before enlarging the maximum. These are checks for a trial, not measured outcomes.

## Existing saves and owner decisions

Keep the current profile key and v1 → v2 conversion. A legacy worn backpack already becomes a carried pack; existing v2 stash packs already refresh their dimensions from `PACKS`. **Grandfather each existing owned UID**, including previously free Patrol and Long-Range finds. Keep its type, value and legacy data; no fee, deletion, copies, or retroactive tier unlock. If the saved selection is missing or illegal for the selected raid, select Issue and explain why; keep any real stash item. A Tier I owner of a legacy Long-Range can use it once III is unlocked and selected. Default paid medical stock and the next-raid order to empty. Reopening the same save must grant nothing; do not disturb an unfinished drone lift.

Compared with `904deb5`, found packs gain tier restrictions, wild Patrol no longer becomes free hub stock on extract, and a larger pickup explicitly takes precedence over equal/smaller swaps. The free Issue, owned-pack loss, grid sizes and cargo slots survive. Compared with `94629a6`, the only new medical supply at entry is the amount the player chose to pay for; the free pair, belt capacity, field sources and raid-only kits survive.

1. **Should a street Patrol become permanent for free on extraction?** Recommend **no**: label it for field use before pickup, keep its cargo, and reserve permanent Patrols for separate purchases. Saying yes makes the shop sell guaranteed access rather than exclusive hub supply.
2. **Should unused purchased medkits come home on a successful extraction?** Recommend **no** for the first trial. If paying for unused doses discourages buying any, allow only unused purchased doses back into hub stock; that alternative requires tracking their origin through drops and pocket swaps.

# Second Skin: an eighth rank that adds no shield

**Baseline `2e006837` · FAIL, combat promise.** `on_draft_rank × copy/world-state × major` (one whole accessory pick). The card at rank eight reports 10.32% maximum health against 10% at rank seven. The readout also says there is a 10% shield limit. Can the buyer receive any more protection, duration or frequency from the eighth rank?

Run from the repository root; these are the production eligibility, presentation and combat consumers. The stub removes unrelated hostiles, healing modifiers and cooldown state. `legal` addresses an owned piece; the draft pool filters on `legal` and `giveItem` increments the level on selection (`src/sim/accessory-draft.js`, `src/sim/raid.js`).

```sh
node --input-type=module <<'JS'
import { legal } from './src/sim/accessory-draft.js';
import { readout } from './src/sim/accessory-data.js';
import { survived } from './src/sim/accessory-combat.js';
for (const n of [6,7,8,9]) {
  const player = { items: {second_skin:n}, links:[], maxHp:100, shield:0 };
  survived({player, acc:{charges:{}}, healingFactor:()=>1,
    itemReady:(_key, lockout)=>{ console.log('cooldown',lockout); return true; },
    grantShield:(grant, life)=>console.log(n, legal(player,'second_skin'),
      readout('second_skin',n).values.n, grant, life)}, false);
}
JS
```

Observed `(level, eligible, displayed %, shield on 100 HP, seconds)` at levels 6/7/8/9: `(6,true,9.58,9.58496…,4)`, `(7,true,10,10,4)`, `(8,true,10.32,10,4)`, `(9,true,10.58,10,4)`. All cooldowns 8 s. Level 6→7 is the positive control. No union needs this piece; a high-rank donor can still be useful to a station. This is a combat-value failure, not proof that the item has zero exchange value.

**Original handoff (superseded design direction; baseline FAIL retained):** accessory offer and readout. Retain the 10% ceiling. Choose whether to stop offering capped combat upgrades or explicitly sell a different benefit; compare the offer and actual delivered benefit again. A green test for the raw curve never closes this finding. Economy changes were outside this package.

**Branch retest.** The local fix honors the printed rank rather than capping it. Run `node --test --test-name-pattern="Second Skin pays" test/accessories.test.js`: draft the eighth rank, apply the shield at 100 and 137 max HP, and compare consumed shield, duration and lockout. At 100 HP, ranks 6/7/8/9 deliver 9.585/10/10.322/10.585; the four-second life and eight-second cooldown stay constant. Donor value is not the witness.

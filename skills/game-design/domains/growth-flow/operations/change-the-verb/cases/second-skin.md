# Second Skin: an eighth rank that adds no shield

X-DIAGNOSE-1: measurements compare launch `2e0068373f29a48ac6af8a05b38de5370fe49c71` with package `a3cf8bc6d58a260e04729dc1f65c08b91082027e`. Run named probes at the indicated source revision. No sibling gameplay fixes are included here. **Open FAIL/E2 in this catalog branch’s runtime** (replayed at `d2685cd0`). The separate content-fix retest below does not change that verdict.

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

**Sibling retest · PASS/E2 on X-CONTENT-FIX-1 `083817f70744e5b8d34f16759d98f53f31096777` only.** The unchanged rank curve now reaches the shield consumer without the old ceiling; the offer no longer advertises a cap. At that pin run `node --test --test-name-pattern='Second Skin pays the printed shield' test/accessories.test.js`. Draft each rank at 100 and 137 maximum HP. On 100 HP the grants at ranks 6/7/8/9 round to 9.58/10/10.32/10.58. Strike for 10.2 after triggering the shield: rank 7 loses 0.2 HP; rank 8 loses none. The same fractional strike at 137 HP distinguishes a proportional shield from a fixed grant. Check the 4 s lifetime and attempt new grants at 7.999 s (none) and 8 s (ready).

**Close condition for another build:** rank 8 must either leave the purchase pool or deliver its stated benefit when bought. Test a hit *between* the grants: a smaller strike that both ranks absorb would hide the difference. The old recommendation to keep the 10% cap was one possible remedy, not an invariant. Donor value and a green curve-table test do not satisfy the combat promise.

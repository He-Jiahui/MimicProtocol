# Wager Terminal: locate exactly where the tradeoff ends

X-DIAGNOSE-1: measurements compare launch `2e0068373f29a48ac6af8a05b38de5370fe49c71` with package `a3cf8bc6d58a260e04729dc1f65c08b91082027e`. Run named probes at the indicated source revision. No sibling gameplay fixes are included here. **Open FAIL/E2 for the three-strategy claim in this catalog branch’s runtime** (replayed at `d2685cd0`).

**Baseline `2e006837`.** `on_approach_wager × world-state/copy × major`: walk away and retain 100 credits, or confirm the first wager and fall to 60 before the reveal. Following wagers cost 50 then 63. Posted risks include a blank and an ambush. This is a real decision. `on_reveal_wager × card HUD × supporting` is a different event. The three covers all have the same terms, and `completeEventInteract`'s callback does not accept a card ID. Compare **the same roll** before attributing a decision to them:

```sh
node --input-type=module <<'JS'
import { completeEventInteract } from './src/sim/events.js';
for (const index of [0,1,2]) {
  const ev={id:1,kind:'wager',state:'known',uses:0,zone:2};
  let ids, choose;
  const r={player:{credits:100},evts:{done:0},quality:()=>1,rLoot:{float:()=>0.7},
    offerChoice:(_title,keys,callback)=>{ ids=keys; choose=callback; }, emit(){}, toast(){}};
  completeEventInteract(r,{ev}); choose(ids[index]);
  console.log(ids[index],r.player.credits,ev.last,ev.miss);
}
JS
```

Baseline: `card1`, `card2`, `card3` each produced `60 nothing 1`. Varying the roll would test probability, not choice. `test/events.test.js` separately samples 10,000 evenly spaced rolls and checks pity on the next draw after two misses. Neither gate establishes strategic differences among covers.

**Review decision:** as a choice *among three exploration strategies*, FAIL: 3 button IDs, 0 action-dependent downstream reads. As a labeled blind reveal, the design does not promise card-specific agency; leave the documented odds intact. If a future pitch counts the three buttons as distinct routes, return it to the field-event owner or require distinct revealed costs and a named reader. No claim that real players feel deceived; that calls for observation.

**Sibling retest · PASS/E2 on X-CONTENT-FIX-1 `083817f70744e5b8d34f16759d98f53f31096777` only.** Run `node --test --test-name-pattern='wager terminal: the price climbs' test/events.test.js` there. Stand at the terminal: no debit. Pay once: one `reveal`, invalid second index does nothing. With 500 Credits and repeated roll 0.7, the three **separate paid draws** cost 40/50/63 and yield blank, blank, Enhanced pick. Read the prompt *before* each debit: the first two warn of an ambush; after two misses it promises the guaranteed Enhanced pick. The reveal lists ordinary odds or confirms the guarantee. An ambush also counts as a miss; the guarantee resets misses. The separate 10,000-roll ordinary distribution check resets miss history on every sample. It cannot test the guarantee or what a player was told before paying.

When checking a new target, hold both RNG and terminal history fixed across buttons; then hold RNG fixed and vary only miss history across paid draws. Reject an implementation with one reveal but undisclosed changed terms, or with public guarantee text but no guaranteed payout. A missing second button is correct for the sibling design.

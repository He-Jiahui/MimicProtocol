# Wager Terminal: locate exactly where the tradeoff ends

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

**Branch retest.** The script above reconstructs the historical three-back claim only at `a3cf8bc` or the listed baseline. On the revised branch run `node --test --test-name-pattern="wager terminal" test/events.test.js`. Stand nearby without paying, then confirm and count the stake before opening the single reveal. At fixed roll .7, two blanks leave the next prompt advertising a guaranteed accessory pick before taking 63 Credits; inspect the actual draft and claim the selected item. Cost progression 40/50/63; keep the 10,000-roll distribution control. A floor-1 draft can offer Standard; do not label its guarantee Enhanced.

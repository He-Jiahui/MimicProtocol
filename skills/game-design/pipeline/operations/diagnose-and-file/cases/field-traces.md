# Operation: follow a symptom to its owner

X-DIAGNOSE-1: measurements compare launch `2e0068373f29a48ac6af8a05b38de5370fe49c71` with package `a3cf8bc6d58a260e04729dc1f65c08b91082027e`. Run named probes at the indicated source revision. No sibling gameplay fixes are included here.

### P1 · “This is not juicy enough” on an ordinary rifle hit

At launch `2e00683`, fix sandbox seed 5, player crit 0, ordinary visible mite at +5 m, 100 HP. Call `playerHit` with 10 aimed ballistic damage. Capture the batch **after** the damage resolves, not the earlier trigger pull: 90 HP and `dmg, hit, hitmark`, zero contact sounds. That rejects “the round missed.” Trace `damageEnemy` → `sfx` → main's event drain → `AudioSys.play`. Search the voice lifetime and polyphony boundary (not particle recipes). Use [F1/F2](../../../../domains/feedback-juice/operations/cue-matrix/cases/confirm-contact.md) to reproduce the remedy and its counterexamples. File both: a new hit sound on a previously silent civilian would be a regression. Review should demand separate evidence for audibility in ambient rain.

### P2 · A valley disappears when the map opens

Trigger a 0.22 shake, draw one live frame, open map, render 120 covered frames then resume. At baseline a zero delta held the magnitude but the camera still sampled three fresh offsets per frame. A final screenshot at rest after closing the map would miss the whole failure. Trace the pause boundary before searching for a nicer shake curve; use [F3/F4](../../../../domains/feedback-juice/operations/cue-matrix/cases/settle-motion.md) and reject a fix that disables all zero-delta camera sampling. File interrupted and uninterrupted traces together. If they disagree, change the clock rule rather than the aesthetic brief.

### P3 · A random reveal looks like three route decisions

At the DIAGNOSE pin, replay the Wager Terminal from the same wallet, use count and loot RNG; change only the face-down card. The resolver never receives its ID. Now move the branch point back one action: entering costs Credits, walking past keeps them. Count three reveal affordances, one outcome distribution, one optional stake. Search the distinction between an uninformed pick and a priced decision; see the [choice cases](../../../../domains/growth-flow/operations/replay-choice/cases/wager.md). A quest designer must name a downstream reader before claiming the cards create three routes. Compare the later CONTENT-FIX one-button draw at `083817f7` using the same case; the miss streak has a downstream reader, the old back IDs did not. Preserve the case under its owner instead of modifying every quest.

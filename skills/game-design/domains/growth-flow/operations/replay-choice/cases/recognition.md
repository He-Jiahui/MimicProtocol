# A side search changes the next lesson's hint

X-DIAGNOSE-1: measurements compare launch `2e0068373f29a48ac6af8a05b38de5370fe49c71` with package `a3cf8bc6d58a260e04729dc1f65c08b91082027e`. Run named probes at the indicated source revision. No sibling gameplay fixes are included here.

`on_use_unmarked_device × world-state/guidance × supporting`. In the legacy device course (the default mainline at the launch/diagnose pins, not the authored Spindle Ward chapter), an operator may find and use the unmarked second device during the quiet window or leave it. Comparing only the end-of-lesson reward would miss the consequence. Complete the same Drop lesson in both profiles; vary only recognition, then read the **next** Siren lesson's stage.

```sh
node --input-type=module <<'JS'
import { cleanMainline, advanceMainline, noteRecognized, teachStage, STAGES } from './src/sim/mainline-track.js';
for (const found of [false,true]) {
  const p={mainline:cleanMainline(null)};
  advanceMainline(p,'drop'); if(found) noteRecognized(p,'drop');
  const next=STAGES[teachStage(p)]; console.log(found,next.id,next.hint,p.mainline.proven);
}
JS
```

Observed: skip → `guided`, grid hint after 30 s, no proven beat; recognize → `linked`, grid hint after 60 s, proven `drop`. Cost of recognizing is spending part of the quiet window seeking a device; this probe does **not** measure a typical player's search time. In `test/mainline-pacing.test.js`, “teaching thickens only” also covers the raid-result → profile handoff; its baseline test passed. The separate “guided lesson points…” test exercises the siren activation, but the old test also credits a use *after a grid hint*. It cannot establish independent discovery; compare the [siren attribution case](../../event-onboarding/cases/worked.md#4-a-green-recognition-test-that-rewards-a-supplied-answer).

Adversarial transfer example: imagine saving `proven` but replacing `teachStage`'s input with a constant. A profile-only assertion would still pass. The two rows above would both be guided/30 and fail the required **later reader** gate. This mutation is hypothetical; it was not shipped or applied. Quest-story owns lesson changes; preserve the current positive control when investigating another exploration route.

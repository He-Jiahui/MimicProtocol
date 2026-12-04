# Separate the moving picture from the contact pose

On `fa913077`, a held Blade basic spent 23% of ten seconds above .05 score lens load. The finisher still asked for a 6 px release shake. Yet the score sampler already advanced every frame. Shortening a hold in the renderer would have addressed the wrong owner.

**Rule.** For a frequent basic, budget one moving contact frame and no camera channel. Keep the cast body and its voice on an empty swing. Put the target's flash and contact sound behind a confirmed hit. Check authored sheets, fallback composition and saved imports separately: removing a shipped clip alone leaves the other paths open.

**Replay.** Run `node --test test/vfx-timeline.test.js test/vfx-live-release.test.js test/feel-contact.test.js`. The V2 case exercises six kit basics plus the Blade finisher, 600 submitted pictures each at 60 Hz. Each cast still reaches its body frame. Blade's empty swing retains one shear and one slash dispatch; placing the dummy on the same ray adds a target flash and one contact dispatch. Neither swing owns the lens. As a positive control, Barrage retains a 5.3 px release shake.

Compare the [V1](../../../../../practice/x-esc-vfx-1/receipt-v1.json) and [V2](../../../../../practice/x-esc-vfx-1/receipt-v2.json) receipts. Held Blade lens exposure falls to 0%, with 2.7 hits/s on both revisions. The legacy clock nulls cannot establish zero time loss; measure the delta passed to the scene and the submitted world tick, as in [the retired-clock case](retired-clock.md). These are software observations. Judge visual distinction and comfort separately in a real recording.

# Lift: the last control in a stagger

X-EVAL-1: frozen practice at `fd454b60bd8791567d893a750ac36bc51c719b2b`; launch comparator `2e0068373f29a48ac6af8a05b38de5370fe49c71`. Any replay command here targets the source package.

**Transfer fixture, not an observed lift timing.** For a ROUTE → next-step transition, define t=0 as the accepted input. Four controls all take 120 ms to enter; their delays are 0, 35, 70 and 105 ms. Their nominal end times are 120, 155, 190 and **225 ms**. If the last entrance paint must finish by 200 ms this misses by 25 ms even though every individual tween is short. With unchanged durations, delay step `≤(200−120)/(4−1)=26.67 ms` meets the budget. Do not shorten the final label's reading time to hide latency.

Capture `transitionend`/animation data plus the first successful action or focus movement on the last control; duration from CSS alone is a design-input check, not a sampled frame or input receipt. Repeat for Back and reduced-motion preference. Exit has a distinct ≤150 ms bound. Reserve the 200–300 ms standard-motion band for a different event (for example a nonblocking state emphasis). Preserve that distinction in findings. The `Escape on the Deployment Lift` test in `test/hud-modes.test.js` is a routing anchor only.

Replay `node tools/design-eval/measure-surfaces.mjs` → `timingFixture`. For a separate *decorative* group of four visible glyphs, 200 ms strokes at 40 ms steps start within 120 ms but finish at 320 ms: FAIL. At 24 ms steps the last ends at 272 ms: PASS. These synthetic tracks certify arithmetic only. Measure the first eligible fresh input separately; neither result certifies a usable control.

In the authored [reward score](../../../../ui-choreography/operations/reveal-choice/cases/worked.md), a stagger animates paint only: usable on first visibility, last paint settles at 272 ms. Timing a stagger’s last finish never certifies the first press.

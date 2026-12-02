# Prove a reload cannot settle a practice pick

X-CONTENT-FIX-1 · December 2, 2026. [Procedure](../SKILL.md) · [earlier range/death case](worked.md) · [browser replay](../../../../../../../tools/content-review/range-isolation.mjs).

Decision: which side of a death, refresh, reload and real deployment owns temporary picks? Baseline: `test/bestiary.test.js` already monitored profile writes from simulation events. A fresh `PracticeSession` alone did not exercise browser reload while the reset decision was open. A byte comparison alone would miss write-then-undo. Observe the profile key **and** its staging/backup keys, including remove and clear calls, before the new document runs. Require a later real departure as a positive control for the monitor.

From a disposable desktop Chrome profile on the local build: enter practice using the actual setup form, take 2 chest picks, kill the target group, take lethal damage, wait for the normal respawn, then refresh. Open the reset decision but reload before choosing either answer. Start practice again, leave to title, then start an ordinary raid. The browser replay uses game entrypoints and controlled damage; no one played these steps by hand.

| At automatic respawn | At manual refresh | After real page reload | On real deployment | Profile write count |
| ---: | ---: | ---: | ---: | --- |
| 2 picks | 2 picks | 0 picks in fresh practice | 0 picks in field | **0** across range, reload and exit; **4** on subsequent real departure |

Profile bytes matched the pre-range save after reload. The new document's observer was verified present before re-entry. Reproduce in a new browser profile, an empty localhost origin and a dedicated devtools tab: `CDP_PORT=<port> LAYOUT_TAB=<page-id> node tools/content-review/range-isolation.mjs`. E2 desktop Chrome/WebGPU. Headless SwiftShader failed to start the renderer in this environment; the recorded run used headful Chrome. Physical pad/touch and real-player decisions were not measured.

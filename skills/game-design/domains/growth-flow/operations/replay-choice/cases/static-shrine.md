# Static Shrine: measure the cost on the horde clock

X-DIAGNOSE-1: measurements compare launch `2e0068373f29a48ac6af8a05b38de5370fe49c71` with package `a3cf8bc6d58a260e04729dc1f65c08b91082027e`. Run named probes at the indicated source revision. No sibling gameplay fixes are included here.

`on_confirm_optional_shrine × world-state/reward HUD × major`. In ordinary free exploration, passing the shrine keeps the pressure clock on its usual path and gives no accessory. Confirmation advances pressure immediately, spawns enemies, and offers a pick. Do not use a quiet, stepped mainline lesson as the ordinary control; it charges different terms.

In `test/events.test.js`, use `at('static')` with background waves disabled and record `pressT`; release between the two confirm presses, step the simulation and read the clock, hostile count and choice list. Gate for ordinary exploration: pressure difference within 0.2 s of +20 s (elapsed simulation time), four responding hostiles and three choices for one pick. `node --test --test-name-pattern='static shrine: the horde' test/events.test.js` passed on the starting tip. `src/sim/events.js` owns the event and authored constants. If a refactor leaves the pick but omits both pressure and hostiles, report `exploration-no-tradeoff`; brighter shrine art would not pay the missing cost.

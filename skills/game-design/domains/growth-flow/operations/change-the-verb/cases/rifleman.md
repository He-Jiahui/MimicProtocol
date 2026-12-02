# Rifleman: a target layout that distinguishes the pair

X-DIAGNOSE-1: measurements compare launch `2e0068373f29a48ac6af8a05b38de5370fe49c71` with package `a3cf8bc6d58a260e04729dc1f65c08b91082027e`. Run named probes at the indicated source revision. No sibling gameplay fixes are included here.

`on_spend_pair × world-state × major`. With only an enemy on the centerline the player could spend a point on Crowd Burst and see no change. Before filing an empty node, look for a context that exercises its promise. Use the two mutually exclusive builds with identical prerequisites (`lingeringFire:1`, `broadAperture:1`), weapon and aim.

Copy `test/tree.test.js`, test “rifleman M2 pair”: a dummy has three Suppression stacks 10 m north. Place a flanker 3.5 m west of it and a separate lane dummy 1.5 m east, 15 m north of the operator. Fire one M2, compare actual HP loss on both witnesses. Crowd Burst delivers 35/0 (flanker/lane); Line Discharge delivers 0/35. A test on just the marked target does not isolate that decision. Gate: both differences must reverse when changing only the sibling allocation; do not test just the rule names. Reproduce: `node --test --test-name-pattern='rifleman M2 pair' test/tree.test.js` (one baseline test passed). Owner: `src/sim/skills.js` delivery, `src/sim/skill-data.js` pair definition.

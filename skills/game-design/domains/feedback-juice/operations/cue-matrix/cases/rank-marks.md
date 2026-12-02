# Operation: compare importance in either arrival order

X-DIAGNOSE-1: measurements compare launch `2e0068373f29a48ac6af8a05b38de5370fe49c71` with package `a3cf8bc6d58a260e04729dc1f65c08b91082027e`. Run named probes at the indicated source revision. No sibling gameplay fixes are included here.

### F5 · A later ordinary hit can hide a kill

Pass `[{t:'hitmark',kill:true},{t:'hitmark'}]` to `Hud.handleEvents` before one draw; reverse the order against the same HUD setup. Old behavior: ordinary white in one order, kill red in the other, identical four diagonal strokes. Critical followed by ordinary had the same fault. No damage or palette edit can fix the order dependency. Search W3C G111 for a cue that survives removal of color. Project target: retain exactly one winning mark in both center-aim modes, with four slashes for contact, diamond for crit, barred slashes for a kill. Keep the original 140 ms visible window. Test the three pairings in both orders and compare canvas paths with color and stroke width ignored (`test/diagnose-visual.test.js`). Three different path traces show geometry is encoded; they do not establish discrimination at a particular viewing distance.

### F6 · A busy pack must not hold the finisher indefinitely

Start a kill mark and deliver seven weaker marks 19 ms apart. Inspect at 133 ms and again at 141 ms: kill is still the winner at the first sample and absent at the second, 8 ms after the last weak contact. The next fresh ordinary contact can show immediately. Reset on `setRaid` so a warm range restart cannot inherit a red mark or spread. Distinguish repeated equal-rank results (fresh player events may legitimately renew their own window) from lesser events renewing a stronger one. Cross-check timing with the independently owned `HitStop`: ordinary hit 0, crit 30 ms, elite kill 80 ms, max 100 ms of hold per real second (`test/combat.test.js`). Those values are a control for importance, not a request to extend the HUD or increase camera motion.

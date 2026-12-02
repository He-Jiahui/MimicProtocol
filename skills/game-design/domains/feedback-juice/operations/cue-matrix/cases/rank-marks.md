# Operation: compare importance in either arrival order

### F5 · A later ordinary hit can hide a kill

Pass `[{t:'hitmark',kill:true},{t:'hitmark'}]` to `Hud.handleEvents` before one draw; reverse the order against the same HUD setup. Old behavior: ordinary white in one order, kill red in the other, identical four diagonal strokes. Critical followed by ordinary had the same fault. No damage or palette edit can fix the order dependency. Search W3C G111 for a cue that survives removal of color. Project target: retain exactly one winning mark in both center-aim modes, with four slashes for contact, diamond for crit, barred slashes for a kill. Keep the original 140 ms visible window. Test the three pairings in both orders and compare canvas paths with color and stroke width ignored (`test/diagnose-visual.test.js`). Three different path traces show geometry is encoded; they do not establish discrimination at a particular viewing distance.

### F6 · A busy pack must not hold the finisher indefinitely

Start a kill mark and deliver seven weaker marks 19 ms apart. Inspect at 133 ms and again at 141 ms: kill is still the winner at the first sample and absent at the second, 8 ms after the last weak contact. The next fresh ordinary contact can show immediately. Reset on `setRaid` so a warm range restart cannot inherit a red mark or spread. Distinguish repeated equal-rank results (fresh player events may legitimately renew their own window) from lesser events renewing a stronger one. Cross-check timing with the independently owned `HitStop`: ordinary hit 0, crit 30 ms, elite kill 80 ms, max 100 ms of hold per real second (`test/combat.test.js`). Those values are a control for importance, not a request to extend the HUD or increase camera motion.

### F7 · A late frame spends a new mark’s lifetime before its first draw

At `a3cf8bc`, dispatch a kill at 100 ms after a 100 ms frame, draw, then dispatch a routine hit at 200 ms and draw. The first draw subtracted the preceding interval from a new mark; the second erased the kill just 100 ms after delivery. A sequence calling the old age helper *before* dispatch could pass while the live order failed. Inspect `handleEvents` and the overlay consumer on the same presentation clock.

Use `node --test test/diagnose-visual.test.js`. The kill must win at 239.999 ms, a fresh ordinary hit at 240 ms must show immediately, and that mark must be absent at 380 ms. After a one-second gap a new hit opens spread by .25 only. Use an active-view stall and a covered frame as different controls. Machine timing does not measure recognition.

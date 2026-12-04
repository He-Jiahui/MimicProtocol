# One Rifleman burst, three contacts, one readout

[HUD operation](../SKILL.md) · X-ESC-VFX-1 V6 · control: `76cc02cc`.

A Rifleman fires once at a dummy six metres away. With world seed 192, raid seed 5 and a 60 Hz simulation, the dummy loses 9 HP on ticks 5, 9 and 13. On the control, each contact creates its own number. To distinguish HUD clutter from extra damage, count emitted events, HP loss, meter total and canvas labels separately. V6 keeps the three events, 27 HP loss and meter total of 27, and displays one 27.

Count the **gap since the previous round on that body**: each gap is about 67 ms but the first-to-last span is 133 ms. A fixed window from the first hit splits this burst. A damage label joins at a gap of 120 ms and splits at 121 ms. An unrelated target at the same coordinates must keep its own number. Sum the amounts before rounding and keep any critical on the label. Match neither item-pair ticks, damage over time nor credits through this rule; each retains its existing presentation.

Count **label age from the first contact**. A normal 13 px number measures 15.6, 14.3 and 13 px at 0, 45 and 90 ms; merging changes its value without replaying its entrance. To catch a false pass, delay a frame by 100 ms, deliver the contact just before drawing, and measure again. With reduced motion, all three readings must be 13 px, the anchor stays still and opacity stays full until expiry.

Run `node --test test/vfx-burst-numbers.test.js test/canvas-choreography.test.js`. The simulation witness pins the parent state and event trace. The canvas witness checks ink, font, position and opacity. Both are software measurements; neither measures whether someone can comfortably read the sum during a fight.

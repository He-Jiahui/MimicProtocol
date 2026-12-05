# Follow the release through the first two simulation steps

An armed button, the footprint on the floor, and a paid cast are three distinct observations. Freeze the kit and both thumb positions. Change just the order in which the fingers lift, or the number of simulation steps the next frame runs. Count inputs and payments separately.

| Paired case | Evidence to collect |
|---|---|
| Lift at 179 ms, 12 CSS px from touchdown; repeat at 180 ms or just outside 12 px. | The first lift quick-casts. The others aim. Measure *slop from touchdown*, but *throw from button centre*: half of a 56 px button's 89.6 px throw places a clear-ground Wither Cloud at 8 m. |
| Use a ground skill while the aim finger holds a hostile. Release the skill then the aim finger between frames; reverse the order. | Before MF7 only the first order retained the held body. With MF7, both orders preserve a target captured at skill press. Also lift the aim thumb **before** pressing the skill: spawn a nearer rival on the bearing, press at 600 ms and 601 ms after lift, then delay release and step. Plague Burst must infect the old host at 600, the rival at 601. Neither order may transfer old auto-fire grace to the cast. A dead body is not a target. |
| Release with several fixed steps due, then repeat during Rifleman's recovery. | Inspect the input passed to every step: one M2 edge, one override, ordinary sight on the next step. The recovery tap spends one cell and keeps the free-shot timer. For Barrage, inspect the first *round*, which is later than the opening input; only that round inherits the launch bearing. |
| Keep a hostile centred in the lane and raise it above the shot, or add a human-looking body in front. | Compare the preview with damage to that specific hostile. Horizontal overlap alone incorrectly lights both inverses. |
| Hold the left thumb still and drag a movement dodge across it. Repeat over Cancel. | Movement-family dodges now cast on press (MF6). For an aimed Lunge, the release stays manual and Cancel spends nothing. Check the transient 64 px plate against Menu as well as the skill arc at the shortest width. Resting coverage cannot detect an aimed-only overlap. |

`node --test test/skill-drag.test.js` exercises the gesture and simulation boundary. A headless capture can establish geometry and ordering. It takes a player and a device to tell whether they can keep both thumbs comfortable, read the bracket while moving, and reach the far edge of the throw.

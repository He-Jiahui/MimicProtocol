# A held bracket is not a held trigger

Keep the aim finger still and move a hostile across the Rifleman's lane. Record three independent observations: which body has the bracket, whether the input presses M1, and the bearing of the shot. A hit count alone cannot distinguish a wider trigger from a gun that turned. A lit bracket alone cannot establish either one.

| Change one condition | Expected result |
|---|---|
| Move the body from inside `r + 0.9 m` to 1.49 times that distance from the line. | Keep the same bracket. Keep M1 for less than 150 ms after the last true sample. At the deadline the knob loses its class edge and M1 is released; the bracket stays. |
| Introduce a second body inside the true lane while the first is still in the outer band. | The second body permits M1 immediately. It does not steal the first body's bracket or turn the sight. |
| Place a wall across the line, then stall the frame for 250 ms. | No bracket through the wall and no extra trigger on resume. Measure the deadline on the input clock; summing the simulation's capped deltas incorrectly leaves 50 ms. |
| Lift and press again between rendered frames, with no body inside the true shape. | No inherited bracket or grace. Identify the press itself, not just a Boolean down state or a recycled pointer ID. |
| Put a ranged target 6 m ahead and 0.2 m to one side, with the ground sight 12 m ahead. | Sample the shot's height at 6 m; reading the endpoint height alone can hide a shot passing under the flier. Both horizontal sight coordinates and the camera yaw must stay unchanged. |

For a projectile, check reach along the shot as well as the shape on the ground. A shoulder pick 12 m away on the ground can still place the entire airborne body beyond a 14 m Toxic Spit. Keep this as an inverse for a lower, reachable flier on the same bearing. Grenades use their landing footprint; blades use a sector and vertical reach.

Replay with `node --test test/auto-fire.test.js` and compare the six ten-second cadence rows against the held-button control. Test whether the edge and bracket communicate different states with players separately. Neither frame equality nor a screen capture measures perceived control.

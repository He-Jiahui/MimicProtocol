# X-DASH-IMPULSE-1: study trail, 2026-12-02

Binding project brief: John t464u (near-future physical mechanisms) and t465u (self-propelled dashes use force impulse, not direct velocity). Local comparison: base `756d4bc1abaf0d6420b77e0ad8486657ed050eda`; class values belong to `src/sim/skill-data.js`, hostile masses to the pre-existing hit response. Neither was inferred from another game's feel. Project workflow: diagnose-and-file → physical-motion/launch-burst → review-evidence. See [practice](../practice/x-dash-impulse-1/REVIEW.md).

| Failure tag and specific search | Primary source and parameter transferred | Limits and rights |
|---|---|---|
| `cast-writes-velocity`: Box2D linear impulse, momentum, mass, one shot versus continuous force | [Body API](https://box2d.org/documentation/group__body.html), [Simulation / Forces and Impulses](https://box2d.org/documentation/md_simulation.html). Impulse has units N·s (kg·m/s); do not apply one launch impulse every simulation tick. For contrast, a sustained load is a force integrated over the elapsed time. | Box2D is [MIT](https://github.com/erincatto/box2d/blob/main/LICENSE). Concept and units only; no source, API implementation, assets or document text imported. |
| `timer-endpoint-skips-contact`: Box2D discrete collision tunneling sweep/time of impact | [Collision / Time of Impact](https://box2d.org/documentation/md_collision.html). Two correct endpoint poses can hide a missed collision between them. | Same rights and ideas-only use. Project's radius-bounded samples on its metre grid are **not** Box2D TOI or a general continuous-collision guarantee. No Box2D runtime dependency. |

The choice of mass = 1 for operators, D/T calibration for a drag-free launch, per-body sampling limits, duration, contact rules and tests are local decisions. Sources supply no Dash balance or human acceptance target. No external skill text was vendored or installed.

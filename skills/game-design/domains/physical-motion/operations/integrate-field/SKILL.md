---
name: integrate-field
description: Separate a launch from a changing force field in Mimic Protocol; verify the charge count, path, contacts and return to rest against controlled layouts.
---

# Integrate a field-driven particle

Start with the [physical quantity the player changes](../../theory/model.md) and the [measurement rules](../../rules/checks.md). Locate the first assignment that turns a destination into a position or velocity. If it happens every tick, adding random visual offsets downstream cannot supply inertia or change where a body gets hit.

Run the following trials before judging the drawing. Use the same random input during each layout comparison. Record velocity **at age zero**, then infer acceleration from the velocity change over exactly one integrator step. Do not infer initial aim from the first already-integrated render frame.

| Operation | Worked case and failing control |
|---|---|
| Determine how many particles launch and who sets their direction | [One deployed charge, zero or many neighbors](cases/charge-and-release.md): the old route emitted zero or N from the same charge. |
| Verify force superposition and its numerical scale | [Noncollinear, symmetric and coincident sources](cases/field-sum.md): an attractive-looking curve alone cannot distinguish two sources from one. |
| Change the field while preserving the particle's history | [Move and retire a pole in flight](cases/live-set.md): a particle tied to an endpoint vanishes or changes bearing instantly. |

Use the [practice record](../../../../practice/x-seamwright-sparks-1/README.md) to repeat the checks on this package. Keep observations of the player separate from computations.

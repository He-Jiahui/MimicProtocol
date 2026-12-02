# Blocking: no release in a repeating drill

X-EVAL-1: frozen practice at `fd454b60bd8791567d893a750ac36bc51c719b2b`; launch comparator `2e0068373f29a48ac6af8a05b38de5370fe49c71`. Any replay command here targets the source package.

**Witness:** read the individual onset and expiry arrays in the [baseline](../../../../../practice/x-eval-1/baseline.json), independently of the scheduler's constants. Recalculate the eight deltas with the order reversed as a sanity check: every next cue minus previous expiry is positive and equals 2 s. `max(cue gaps)−min(cue gaps)=0 s` and the longest quiet misses Mara's band by 0.8 s. Ivo's fastest follow-up misses by 0.6 s. Inspect the OFF/no-sight controls to rule out an unchanging environment with no emitted dangers. A change limited to the pitch of the beep cannot repair this row.

| Build / finding | Scope and severity | Evidence, grade and disposition |
| --- | --- | --- |
| Launch / flat drill | Blocking: enabled, visible stationary dummy, standard warning. No distinct peak and release. | Raw pairs above; E2 **BLOCKED** at launch. |
| Launch / Mara | Blocking for the declared recovery task; not a human report. | Projected 2 s vs ≥2.8 s; E2 arithmetic, **hypothesis**, **BLOCKED**. |

For a repair, give the candidate a **different row** and independently compare all complete pairs, actual ring clearance, average exposure, passive mode and reset behavior. A candidate that meets every in-scope limit can receive a new PASS; the old open-on-launch entry remains a true historical failure. A different waiver must not convert this metric into a pass.

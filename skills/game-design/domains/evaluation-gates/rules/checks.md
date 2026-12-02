# Rules: Match the strength of a verdict to its evidence

[Theory and rationale](../theory/model.md)

1. First score hard conditions with artifact, revision, denominator/window, expected, observed and severity. Then walk 3–5 named personas with comfort bands declared before results: e.g. Inez (first raid: ≤1 unfamiliar verb per beat), Rowan (pad: 0 visible dead controls), Mei (reduced motion: 0 camera displacement when disabled), Sol (repeat runner: ≤1 action to repeat a fixed setup). Change bands to match the task, record deviations and probes. These are hypotheses, never player counts.

2. Use the [evidence ladder](../theory/model.md). E0 conjecture, E1 inspection, E2 reproducible machine evidence, E3 recorded real person on the task, E4 independently confirmed human evidence for the same finding. An emulator or physical device alone cannot establish human recognition. Keep each source's original grade; identify what its witness actually measured. FAIL for an observed violation (the eval ledger calls a blocking failure BLOCKED), PENDING for an unmeasured requirement, WAIVED only under explicit scoped authority. Never silently convert a waiver to PASS.

Apply these rules:

- [Measure the event](../operations/measure/SKILL.md) → [derive recovery from actual expiry](../operations/measure/cases/01-range-rhythm.md)
- [Project a named task](../operations/project/SKILL.md) → [compare the baseline with the declared bands](../operations/project/cases/01-flat-drill.md)
- [Decide pass, fail, pending or waiver against a frozen artifact](../operations/review-evidence/SKILL.md) → [case shelf](../operations/review-evidence/cases/worked.md)

## Measurement before interpretation

### 1. Seal the sheet

Diagnose one failure tag with an event, channel, importance and unit (e.g., `flat-counterfire`: danger cue, hostile telegraph, dodge required, seconds). Attribute it to a specific emitter and replay condition; distinguish a silent channel from an absent consumer. Search a specific technique or comparable case, record source and the parameter it informs, then validate locally. Freeze the build, sampling window, units, inclusion rules and thresholds **before tuning**. Record first cue, successive onset times and actual expiry; a sound timestamp is not a deadline. Record missing rows as missing. No persona output until an identifiable metrics sheet exists. A failing sheet may be projected for diagnosis; it never authorizes acceptance.

Match the surface. For UI panels test enter ≤200 ms and exit ≤150 ms; for standard non-enter/exit motion use 200–300 ms, not both rules for one event. Count delay in a stagger's total latency. For persistent HUD use the settled union of visible footprints, apply the [field owner’s measured budget](../../ui-layout/rules/checks.md): target ≤20%, >20–25% is margin, >25% or any positive overlap with the middle-third box fails. For quest segments count required player actions (target 3–7) and verify a successor world change; labels alone do not count. For rhythm capture both a peak and a valley; for feedback compare magnitude by importance and residual after expiry. Declare why unrelated families are outside scope, rather than counting them as passes. Where a project has not set a limit, register a local one with its rationale before comparing builds.

### 2. Project named tasks

Use the [persona table](personas.md) and sealed observations. Keep native units; nobody “likes it 80%.” If a surface demands other limits, publish an explicit new profile version *before* reading candidate outcomes. Report mismatches individually. Never discard a person to make the average look better. No device-specific experience claim from a DOM-free trace.

### 3. Review independently

Hand a frozen candidate and original criteria to a separate reviewer/pass. The reviewer reads raw evidence or reruns probes before reading proposed dispositions, attacks an inverse case, and records a separate ledger: `finding ID | build | severity | claim + scope | observed vs limit | evidence path/selector/conditions | grade | disposition | next trigger`. Distinguish reviewer identity from a human evidence grade. A second agent is a separate pass, not a human participant.

An unsatisfied blocking finding is **BLOCKED** (open failure); never label it PASS. If fixed, retain the baseline failure and identify a separate candidate verification that can pass on new evidence. **WAIVED** accepts a named exception only within recorded scope: give reason, remaining risk, authority under which deferral is permitted, owner and revisit trigger. If the condition is non-waivable or no authority exists, leave it open. A waiver is never a successful measurement. Substantiate exclusion separately; “not in this surface” is not a positive finding. Match the revision, mode and consumer to the claim. Preserve a passing component check alongside a failing integration; neither can stand in for the other. Try [adjudicating a mixed renderer receipt](../operations/review-evidence/cases/witness-scope.md).

When the claim is **first-face visibility**, pair a text/presence check with bounds inside the clipping ancestor. Where the message is conditional on settlement, use a real outcome that changes both its length and its amount. [T4 short-wallet death](../operations/review-evidence/cases/ward-settlement.md).

# Match the strength of a verdict to its evidence

Design specifies the intended decision; Review tries to break it on a frozen candidate. Evidence attaches to a claim, not to a package. A computed curve can disprove a timing constraint while telling you nothing about whether a person enjoyed it. Keep evidence strength independent of severity: one reproducible lost input is Blocking even if several hypothetical players would tolerate it.

Source trail: John t445u; Studios design-review, review-all-gdds, gate-check, test-evidence-review and playtest-report; GameForge QA/playtest; agentic debugging toolkit; gd-design-review. See [source pins and rights](../../../provenance/SOURCES.md) and [studied primary examples](../../../provenance/FIELDNOTES.md).

Apply: [operational rules](../rules/checks.md).

## Which witness supports this claim?

The thing measured, the model's interpretation and a person's response are different claims. A timestamp can settle whether a pad exists. It cannot tell us whether a player used it to regroup. Grade each *finding*, not the whole build or the number of files attached.

| Grade | What qualifies | Boundary in this project |
| --- | --- | --- |
| E0 | Assertion only; no attached supporting evidence. | “Touch players can read this” without an observation. Label any conjecture; never use E0 to close a required check. |
| E1 | Informal single-author inspection or unrecorded glance. Identify who/what was inspected. | An author sees the ring in one desktop preview. No timing or observed participant behavior follows. |
| E2 | Computable metrics, scripts or other machine-checkable evidence with inputs and reproducible output. | Trace pairs, clipped rectangles or deterministic band arithmetic. A simulated persona remains a **hypothesis**; E2 attaches only to its reproducible calculation. Ungrounded simulated reactions are E0. |
| E3 | One real human playtest or review session, with a named participant or stable consented participant ID, recorded conditions, task and observed outcome. | Log build, device, controls, prior familiarity, prompts and observed action/time. A screenshot, code review by an agent or passing suite is not a session. |
| E4 | Replicated or independently confirmed human evidence for the *same finding*. | Two distinct documented real sessions, or independent human review confirming the finding against actual session evidence. Keep both records and discrepancies. Two agents reading one trace cannot elevate E2. |

An E2 existence check can pass while an E3 legibility claim stays untested. Record the narrower pass separately; do not average strength across findings. Grade the evidence actually present for a missing-session finding (e.g. inspected session index), not the required but absent session. In practice documents distinguish severity (blocking/advisory), evidence (E0–E4) and disposition (PASS, FAIL, PENDING or WAIVED; the frozen eval ledger spells a blocking failure BLOCKED).

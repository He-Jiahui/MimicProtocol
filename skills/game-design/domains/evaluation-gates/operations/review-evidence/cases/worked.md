# Cases: Decide pass, fail, pending or waiver against a frozen artifact

[Theory](../../../theory/model.md) · [rules](../../../rules/checks.md) · [procedure](../SKILL.md)

These are worked design or review exercises. Existing behavior is identified by source; proposed timings and trial traces are not new game behavior or observed player sessions.

Study trail: Studios gate and evidence skills; GameForge QA/playtest; agentic debugging toolkit; John t445u. [External examples and transfer limits](../../../../../provenance/FIELDNOTES.md).

## 1. Flat zone plus a persona deviation

**Set up.** Fixture: five mandatory beats score [3,3,3,3,5]. With a 4-beat span ≤1 disallowed for this particular teaching segment, first four span 0; beat 5 also introduces two unfamiliar verbs. No observed players.

**Work it.** Hard check first: window 1–4 violates declared rhythm gate, Blocking. Now Inez (≤1 new verb/beat) deviates by 1 at beat 5; Sol (≤1 repeat action) sees one; Rowan (0 dead controls) cannot be assessed from a beat sheet. Try [1,3,2,4,2], placing the second new verb after recovery; rescore, do not approve the proposal in advance.

**Decide.** FAIL/E1 on flat zone, Inez risk/E0, Sol hypothesis/E0, Rowan PENDING. No persona vote overrides failure. Reviewer asks for a new dated sheet; human rhythm remains PENDING/E3 needed even after the structural check clears.

## 2. A convincing chest video with no early input

**Set up.** Designer submits a 60 fps recording showing a 9-frame (~150 ms) entrance, then a click at 300 ms. Metric turn: entrance duration fits; the trace cannot answer whether the first visible control is usable.

**Work it.** Rerun with fresh pad input at 16.7 ms, not the held opener. If trace shows visible control at f1 and handler installed f8, Rowan's 0-dead-frame band is broken; Mei wants 0 displacement in reduced mode; Inez wants ≤1 new choice instruction at a time. Check reduced mode separately.

**Decide.** Duration can PASS/E2 on the captured candidate; early input FAIL/E2 on the counter-trace. Blocking overall. Simulated comfort stays E0. A later trace from a changed revision must not be mixed into this verdict.

## 3. Waived hardware coverage is not a touch pass

**Set up.** Fixture: E2 emulated 844×390 chest run, zero duplicate picks; physical device not tested. Predeclare June (touch: 0 wrong picks), Rowan (pad: 0 lost focus), Mei (motion off: 0 shake). These are lenses, not participants.

**Work it.** Write separate rows for emulated correctness, physical correctness and human comfort. Example only: if John explicitly defers physical testing for an internal paper milestone, record owner John, reason device unavailable, scope internal only, risk different hit areas/input latency, expiry before the next device acceptance. Without that decision it is PENDING.

**Decide.** Only the exercised emulated condition may PASS. Physical coverage is WAIVED only under the recorded exception; no E3 for June. Keep a retest on a named device with first-visible, middle and settled presses. Never transfer the waiver to shipping.

## 4. Practice reward briefly touched the profile

**Set up.** Start and end profile hashes agree. Intermediate trace shows save at chest commit and compensating save on leave: expected range writes 0, actual 2. Isolate first divergence before touching a proposed repair.

**Work it.** Use the five debugging lessons in one review: list death/reload/leave coverage; declare zero-write invariant; locate first divergent write; try an adversarial reload between the writes; borrow discrete before/after snapshots from turn-based verification without importing its win-rate ladder. Walk Sol (repeat ≤1 action), Inez (≤1 unexplained state change), Rowan (0 lost focus).

**Decide.** FAIL/E2 if trace attached, Blocking regardless of identical hashes; fixture alone is E1 reasoning. Sol's fast retry cannot offset corruption. Rerun with reload between award and leave; then attach a new zero-write trace and next real raid snapshot.

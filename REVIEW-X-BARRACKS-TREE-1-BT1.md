# Independent Review — X-BARRACKS-TREE-1 BT1

Reviewed code: `579554468e1b40049f0f47c06b4a613a57d075f7` (implementation `6f577b8a450798e08b6bf34dc5fb66cd3d48c638` plus a test correction) against base `14fbc03afc1ead2f0644ee6c17582f0810e03db5` and the accepted design at `8933e4fbc00c3fbf6f5175a5eb30eca1786e0627`. A separate read-only reviewer who did not write the changes inspected the code, tests and gate receipts after the implementation commit. This record transcribes that review.

**Independent disposition: WAIVED under §7.3 / BT-D12 for the 52 missing Chinese translations only.** On `5795544`, the reviewer independently read `npm-test-5795544.log` and the exit receipt: 1,804 tests, 1,803 passed, 1 failed, 0 cancelled/skipped/todo; exit 1. The sole failure was `literal messages have Chinese translations`. The real Chrome field-layout test passed. U1, U2 and U10 were met; no unresolved implementation findings.

## Findings

- U1: the model wraps the simulation verdict, including free swaps and blocked partial ranks. The existing render preserves draft versus immediate training semantics. The independent run of the model, barracks and simulation tree tests passed 20/20.
- U2: closed branches and refusals name the correct previous slots and counts. Open branches have no gate sentence. The two simulation messages changed without a new allocation rule or a simulation dependency on UI code.
- Review correction: when X-I18N fills the last key, compiling an empty fallback expression would have split every word into characters and hidden unexpected English. `5795544` keeps the original rendered text intact when there are no fallbacks. The reviewer also supplied translations in memory and deliberately leaked an English node description: only the expected Chinese-screen test failed; the unmodified fixture passed 4/4.
- U10: the independent catalog comparison found the longest swap label is `Swap from Spreading Rupture` (27 characters without its glyph). The new keys appear under the named pending block. All seven runtime refusal cases remain part of a strict translation check; nothing was added to the Chinese catalog. The reviewer found no blocking code or scope issue.

## Translation waiver — owner: X-I18N (Codex)

These are the **52** exact English source keys missing from `zh-CN.js` at the reviewed commit. The reviewer independently verified set equality with `pending-keys-bt1.json`. This includes reserved §2.5 vocabulary; registering a label does not implement its future control. The `Rank {rank} of {ranks}. {reason}` template composes the partially learned, blocked rank with its localized reason. English fallback is intentional under BT-D12. Only the missing Chinese translations are waived.

- `{branch} opens after {slots}: {have}/{need} points`
- `No skill points left`
- `SKILL TREE`
- `OPEN SKILL TREE`
- `Skill points: {count} to spend`
- `All skill points spent`
- `No skill points yet`
- `Training points: {count} to assign`
- `Viewing {class} · you deploy as {deployed}`
- `Choose a class to view`
- `{class} · Lv {level}`
- `Deploying`
- `TREE OPTIONS`
- `About {key} {skill}`
- `Upgrade`
- `Pick one`
- `Field mod`
- `Learned`
- `Can learn · 1 point`
- `Rank {rank}/{ranks} · next 1 point`
- `Rank {rank}/{ranks}`
- `Swap from {node}`
- `Needs {node}`
- `Opens after {slots}: {have}/{need} points`
- `1 point · none left`
- `Taking this gives up {node}:`
- `Changes how {skill} behaves. Costs 1 skill point.`
- `Learn {node} first.`
- `This skill's tree opens after {slots}: {have}/{need} points.`
- `Learned. REFUND returns its point.`
- `Rank {rank} of {ranks}. The next rank costs 1 point.`
- `Can learn. Costs 1 skill point.`
- `The point moves from {node}.`
- `No skill points left. Level {class} to earn more, or refund another node.`
- `Rank {rank} of {ranks}. {reason}`
- `Not applied: {changes}`
- `APPLY · {count}`
- `DISCARD`
- `LEAVE · DISCARD {count}?`
- `Changes stay a preview until you apply them. Refunds are free.`
- `{class} earns 1 skill point at each class level from 2 to {level}.`
- `Base kit: {skill} has nothing to learn.`
- `Training points arrive at class levels {levels}. Next at level {level}.`
- `Training applies at once and is free to re-assign.`
- `Field pattern`
- `RESET · {count} back`
- `Skill points: {count}`
- `TRAINING OPTIONS`
- `{key} {skill}: can learn`
- `{key} {skill}: all learned`
- `{key} {skill}: locked`
- `{key} {skill}: {count} spent`

## Limits

Unit and stub-DOM results cover model and copy. Human/player and physical-device acceptance are PENDING. No BT2/BT3 layout, input or mobile-depth gate is claimed; no E3 or E4 evidence.

# Mimic Protocol game-design catalog: evaluation

Use [Evaluation gates](domains/evaluation-gates/SKILL.md) for decisions and [Review handoff](pipeline/SKILL.md) for the change between owners. The [tree](TREE.md) indexes this branch’s cases. This worktree carries the evaluation subset; the read-only X-SKILLS-RECONCILE-1 catalog at `d2685cd0c05478e988f08d068038e1aca9569f36` owns the full 19-leaf / 112-case index. Local file and practice additions use its `measure`, `project`, `review-evidence` and `diagnose-and-file` operations. The other domains have not been ported here.

`npm run --silent eval:range` measures the current simulation, then projects four named hypotheses, then adjudicates new observations. Read the finding’s path against the **same** output object. A scoped human waiver can exit zero; FAIL and PENDING do not. `node tools/design-eval/measure-surfaces.mjs` separately demonstrates the timing and HUD calculators on invented fixtures and the quest checks on a real simulation. Neither command measures physical devices or player behavior.

[Original practice ledger](practice/x-eval-1/REVIEW.md): its eight JSON receipts and its replay instructions describe X-EVAL-1 at `fd454b60bd8791567d893a750ac36bc51c719b2b`. Keep them frozen. Current tooling also binds sheet identity, raw signal positions, units, the sidestep, and two cross-domain probes. The [approval counterexample](domains/evaluation-gates/operations/review-evidence/cases/05-break-an-approval.md) shows why an archived candidate cannot simply be promoted to a pass on those newer checks.

For earlier DarkSignal entrypoints and upstream rights, see [source decisions](provenance/evaluation-sources.md) and [pacing study](provenance/pacing-study.md).

[Independent X-REV-EVAL-1 review, final frozen receipts and claim limits](practice/x-rev-eval-1/REVIEW.md).

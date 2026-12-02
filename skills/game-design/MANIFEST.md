# Mimic Protocol game-design catalog: evaluation

Use [Evaluation gates](domains/evaluation-gates/SKILL.md) when a playable design needs a decision: hard observations first, then named task projections, then a separately witnessed review. Use [Review handoff](pipeline/SKILL.md) when moving a diagnosed change from its design owner to the evaluator. [TREE](TREE.md) indexes the operating cases and their theoretical parents. These are project-local skills.

**Run the reference case:** from the repo root, `npm run --silent eval:range` prints the current Practice Range sheet, four simulated persona projections, an independent simulation trace, graded findings and the aggregate decision. `BLOCKED` exits nonzero. `WAIVED` can exit zero with a named exemption: inspect the finding before reusing the result. The reference [review ledger](practice/x-eval-1/REVIEW.md) preserves the original rejection and its retest. `npm test` also exercises negative paths, including the losing design.

For earlier DarkSignal domain entrypoints and upstream rights, follow [source decisions](provenance/evaluation-sources.md). For the external technique used on the range, see [pacing study](provenance/pacing-study.md). No global installation or change of workflow is required.

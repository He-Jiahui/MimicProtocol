# Full suite receipts

Command: `npm test` in this worktree. Unmodified npm script runs `node --test "test/*.test.js"`. The suite is simulation/renderer evidence; no browser, physical device or human play session is represented.

## First candidate

[Raw output](first-npm-test.log.gz)

```text
ℹ tests 1188
ℹ suites 0
ℹ pass 1187
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 192771.165375
```

## Repaired candidate

[Raw output](final-npm-test.log.gz)

```text
ℹ tests 1188
ℹ suites 0
ℹ pass 1188
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 127089.783541
```

The first failure was `physical Case captures quality and charges Titan once; ordinary elite keeps its separate loot`: `r.choice.draft.floor` was 0 instead of 3. The underlying test was not changed. Magnetic arrival now stops the pickup at the collection radius; the next eligible update resolves the award. The second run exercised the repaired code.

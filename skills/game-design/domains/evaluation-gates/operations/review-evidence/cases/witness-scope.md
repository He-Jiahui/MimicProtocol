# One adapter, two different claims

Use this case when a green component test is offered as grounds to clear a failed integration. During X-REV-SKILLS-1 the source was X-ACC-TEX-1 `5d6aecfbf81c767499a9c8eff82138fa4f08c507`. The trigger was drawing world pickups; the important difference was **which renderer had to start**. Read the existing receipt without running or modifying the source checkout:

```sh
git show 5d6aecfbf81c767499a9c8eff82138fa4f08c507:art-x-acc-tex/evidence/world-webgpu.json
```

| Claim | Field to inspect | Decision from this receipt |
|---|---|---|
| Native full-game frame drew the three specified cells | `native.cells[*].drawn`, `atlasReady`, `shaderMessages` | **PASS/E2**: 3/3 drawn, atlas ready, no shader messages. |
| Pickup pipeline alone validates on the compatibility adapter | `compatibility.isolated.validation`, `shaderMessages`, `atlasPixels` | **PASS/E2**: null validation error, no shader messages, 768 × 768 atlas. This operation does not create the full game's xray pipeline. |
| The full game starts in compatibility mode | `compatibility.status` and `diagnostic` | **FAIL/E2**: xray creation rejects different write masks on the two color targets. No waiver. |

**Try to break the verdict.** Hide the `isolated` object and read the full-game diagnostic again: it still fails. Hide the diagnostic and status instead: two narrower passes cannot answer the full-game question. An unchanged pipeline descriptor is not a recorded clean-base reproduction. Reopen only the failed row after a full startup on the specified adapter at the candidate revision. These are stored machine observations, not a new renderer run or a human test of icon recognition.

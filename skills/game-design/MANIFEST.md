# DarkSignal game-design catalog: UI choreography

Start with [UI choreography](domains/ui-choreography/SKILL.md) when a game surface takes too long to read or act on, multiple cues compete, or a cue never settles. This package covers when and how an existing screen moves. It does not decide the screen's location, which quest exists, or how combat rewards are calculated.

- [Browse by event and theory](TREE.md) — five operation shelves and 17 case cards.
- [Diagnose and review](pipeline/ui-review.md) — distinguish an authored duration from an observed input delay.
- [t325u decision routes](pipeline/prior-routes.md) — eight earlier project entrypoints applied to these cases.
- [Evidence and rights](provenance/ui-choreography.md) — what was read, retained, and rejected.

Authoring and integration live in [`choreography.js`](../../src/ui/choreography.js). Use the real screen owner; do not create an animation-only preview as evidence of playability. The full multi-domain catalog is separately maintained; this worktree supplies its game-tested UI domain without depending on another branch.

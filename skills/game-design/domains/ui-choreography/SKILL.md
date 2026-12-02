---
name: ui-choreography
description: Diagnose, author and review DarkSignal panel, HUD, modal and reward motion under the UI timing and input constraints.
---

Start with [attention and agency](theory/attention-and-agency.md). Write down the event and what the player is trying to do when it happens. Read [budgets](rules/budgets.md), choose the closest operation in the [tree](../../TREE.md), then exercise it on the actual surface. The [review loop](../../pipeline/ui-review.md) explains how to separate timing evidence from human comfort. Never infer animation ownership from the DOM tree alone: a label update and a fresh offer can share a host without being the same event.

For an editor preview, register `uiMotionProfile` from `src/ui/choreography.js` under the string `ui`. Offer its recipes and immutable constraints; `validate(draft)` returns a list of issues. `preview(plate, draft, { accents: glyphs })` checks the same rules and leaves the last valid preview alone on an error. Use a preview plate with visible labels and decorative glyphs. The preview accepts milliseconds, and does not grant, dismiss, play sound or move focus. The shipped screen uses `playUiMotion` after committing state. Other profiles need their own adapters; no VFX or quest editor is required here.

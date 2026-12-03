# Answer what, where and how many: DarkSignal cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## A. Chapter 1 opens with lore, then the order

**Before (D-E1 arithmetic; D-E2 partial).** Starting beat 1 queues four briefing lines before `order()`. With the Relay hold formula they take 9.0 + 9.2 + 11.3 + 6.5 = **35.9 s**. In the run, the second line was still on screen after arrival at the post. The card (`Read the ward · 0/3`) and route are up at once.
**Accepted (t492u, D-E2).** Keep the four lines, then the spoken order if the player has not read a post. At time zero the field card supplies the verb and count, the route targets Pilot Well, Pause/Map has the full sentence, and the Lift has the spoken order. This is the named CX-8 timing exception; the one-owner requirement remains unmet.
**Interrupt check:** Finish the Pilot Well read while the second lesson is showing, then read Vane Arcade. Both reports reach the live box on their read frame at the sampled pace. The opening speech is already in the Pause reader, in authored order. See `test/chapter-guidance.test.js`. These are delivery checks; whether a first-time player notices the route, especially on touch, is pending.

## B. World marks are already the best part (keep)

**Today (D-E2).** Chevrons run along the walkable route, a bearing arrow shows 114 m, and the route chip names place and distance; at the post, a ring and beam mark the exact object. Keep all of it. The weak link is the last metre: after arrival the route chip says `here` while the verb is at the far-left edge. Fix by [offer-interaction](../../offer-interaction/cases/darksignal.md), not by a bigger card.

## C. Free exploration has no line for its own goal

**Before (D-E1).** In explore, `questPanel` shows only the next live deadline, or hides. Field-contract progress (0/2 elites, 0/8 containers) is map-only. Extraction clearance has no persistent state on the HUD.
**After (E0).** One edge line with the *closest way to clear the exit*: `Exit locked · containers 5/8`; after clearance `Exit clear · Gate 210 m`. It yields to a nearer deadline, and to an active [assist line](../../explain-failure/cases/darksignal.md), and returns. Uses the same slot and footprint.
**Checks:** 36-configuration layout probe still passes; line text derives from `contracts` and `extractUnlocked`, not a copy; unfollowing a route does not hide it.

## D. Offered, not owed

**After (E0), compatible with X-QUEST-FLOW-1.** The mainline card carries an explicit state: `Offered`, `Following`, `Set aside`. Setting aside removes route and spoken reminders, keeps facts, and leaves one entry in Map. Following again resumes the same fact set.
**Gate, solved on a sibling branch.** At `756d4bc1` T1 could not be set aside on a new profile (`chooseChapterMode`, and the disabled card "Opens after the ward survey"). **X-QUEST-FLOW-1 (`ce7d60e4`) removed that gate** and the Lift gates. What stays open here is the visible `Offered / Following / Set aside` state.
**Checks:** set aside at each of T1 to T9, play free for one raid, return: carrier, crate terms and evacuees unchanged; zero spoken orders while set aside.

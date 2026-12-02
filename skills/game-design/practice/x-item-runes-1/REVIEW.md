# Review of X-ITEM-RUNES-1

Design only: no game code. One independent agent (not the author) reviewed the design three times, read-only. It checked claims against the source, reran the probes, and looked for contradictions and exploits. Its reports are summarized here; the numbers are from its runs and the frozen outputs. A bot or paper result is not a human session.

## Pass 1: not ready. Six blocking findings

| # | Finding | Evidence | Disposition |
|---|---|---|---|
| 1 | Growth table compared offense from no items with monster HP from minute 2 | `growth.mjs` baselines | Fixed: both from minute 0. The result was worse than first printed |
| 2 | Model gave 1–3 levels per pick; the game gives 1, 1 or 2 | `accessory-draft.js` line 92 | Fixed in model and design |
| 3 | "F is at most 3.2" was false: heat is applied after the HP clamp | `raid.js` `scaleAt` | Fixed: explicit cap of 8 |
| 4 | "Hard ceiling on output" covered points, not damage, with easy bursts | `bounds.mjs` | Fixed: real bursts, area, pool, zone, armor break and advanced bonus are included. Scan damage is still outside the bound |
| 5 | Free swapping inside a frozen bag let one effector serve every sensor | `main.js` `invOpen` | Fixed on the third attempt: a swap costs 8 s of simulation time |
| 6 | Item heals and shields could feed their own sensor, returning over 1 point per point | Formula check | Fixed: only the 20% link |

Findings 7–26 were majors and minors: a one-seed charge table, a stale migration list, undefined stock parts, missing line-of-sight rules and others. All but the partials below were fixed in pass 2 or 3.

## Pass 2: one blocking finding (N1)

The first rebinding fix allowed swaps only out of combat. In the bot runs the gate was open 90–100% of minutes 5–15. Manual rebinding was nearly unavailable, against the brief. Fixed by the 8 s cost in place of a closed gate. Majors N2 to N6 were also answered (pool payout, pairing assumption, first-card lists, catch-up, advanced-pair budget).

## Pass 3: no blocking finding remains

| Item | Status | Evidence |
|---|---|---|
| N1 rebinding, N2 pools, N3 pairing, N6 budget, N7–N10 | Fixed | Reviewer reran all five growth blocks and the bound, and recomputed cells |
| **N5 catch-up flattens extra picks** | **Open, MAJOR** | 16 random picks: 33 levels; 24: 34; 41: 45. Put to John as question 8 |
| N4 first card, `near_miss` and `still_anchor` | Partly | Bot-starved sensors add little charge. The model draws from pooled lists, not per-class ones |
| Chapter and prologue accessory access | Open | Untraced. Proposed table in the design |
| `thorn_shell` rest rule, Clear Band reset, Assemble cost | Fixed after pass 3 | Text only. **Not retested** by the reviewer |

## Four hard checks (final, from pass 3)

| Check | Disposition | Evidence |
|---|---|---|
| Empty growth nodes | **FAIL** | The first card works (at least 1.38× at minute 2). But 24 random picks give one level more than 16, and `near_miss` levels add almost nothing for the bot. Not accepted as passing; see question 8 |
| Exploration with no tradeoff | PASS on paper | A swap costs 8 s on two rows plus meters, buckets and pools; advanced pairs cost a pick and a lock. No play evidence |
| Juice that never returns to rest | PENDING | Fades are specified. Nothing is built |
| Feedback scaled to event importance | PENDING | Scales by effector cost; `×N` carries event size. Nothing is built |

**Waivers.** Human sessions, hardware, VFX perception and audio masking are WAIVED for this design handoff only, because nothing exists to play. They are not passes.

**Never checked by anyone here:** combat with the new system, HUD area, frame cost, VFX, audio, and the external sources in section 12 of the design. The reviewer did not open them; I read them through an extracting fetch tool.

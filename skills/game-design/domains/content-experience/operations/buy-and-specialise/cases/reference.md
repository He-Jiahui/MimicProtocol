# Land every gain on the verb it changes: reference cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## 1. One purchase, six controls tell you

**Event × channel × importance:** item acquired × receipt, skill rail, shelf × build.
**Observed (R-E2).** Buying a projectile upgrade produced, in one step: a right-edge receipt with icon, rarity stripe, `0 → 1` and the effect; small badges above five of the six skill slots (one "+1", four "×2"); a counter on the shelf; and the total layer count under the rail. The dodge slot, which gains nothing, got no badge.
**Why it works.** The receipt answers "what did I get"; the badge answers "which button is different"; the absence answers "which is not". The player can test it within a second.
**Copy:** badge only affected controls, with the delivered delta. **Do not copy:** receipt art, slot art, item fiction.

## 2. Same card, per-class beneficiary

**Event × channel × importance:** item offered × hint line × build.
**R-E1.** A hint function builds the beneficiary list for the current character from live rules, including an explicit exception where an attribute does nothing for one character's skill. **Flaw:** the useless item still drops for that character.
**Rule:** if you can compute "does nothing for you", use it to filter or replace, not only to apologise.

## 3. An identity promised early

**Event × channel × importance:** scheduled pick × reward cards × build.
**R-E1.** A random specialised slot is set at run start. The second-stage pick raises a mastery to at least 4 of 10; the third raises it to 5, or straight to 10 if already 4 or more. Other picks add 1.
**Method:** two scheduled jumps near a third of the run make a build *feel* chosen before it is complete. **Flaw:** picking a mastery also biases later crates and the card never says so. **Transfer:** schedule a verb-level decision; announce the steering.

## 4. A pick screen that pauses and reads fast, but can be taken by accident (mixed)

**Event × channel × importance:** reward pick × paused modal × build.
**Observed (R-E2).** Three cards and one visible Skip occupy 760×358 px while the simulation is stopped. Each has a number key, skill icon, category, layer change and effect. **R-E1:** keys 1 to 3 commit on press; Escape skips for nothing with no confirmation; no initial focus is set.
**Transfer:** number, icon, category, delta. **Reject:** one-press loss and unfocused modals. DarkSignal already focuses on digit and takes on Enter or fresh click; keep that.

## 5. The shop that cannot be used with a pad (losing case)

**Event × channel × importance:** between-run purchase × shop list × chapter.
**R-E1.** Between-run upgrades show pips, price and text, but the buy controls are clickable boxes that neither Tab nor the pad selector reaches. Two upgrades do nothing for some characters and do not say so.
**Test:** complete one purchase per input method, for each class.

## 6. Silent caps (losing case)

**Event × channel × importance:** repeat purchase × shop card × build.
**R-E1.** Several items keep selling past the effective limit because the cap lives in the consumer, not in the item. Previews are per item while the cap is shared by three items.
**Test:** for every stackable, buy to cap+1 and compare the *delivered* number.

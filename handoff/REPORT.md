# Margin Clerk localization handoff

Base: `72e0006` on `codex/clerk-i18n-t200u-20261128`. Reviewed all 57 Clerk catalog entries: rewrote 48 and retained nine established terms or controls. Revised the existing full descent-line toast and added the stall weight key, `{kg} kg`. No English copy or loan terms changed.

The Clerk now queues English message keys for its banner, toasts, stock, notes and purchase or loan refusals. The Clerk and supply cabinet share the exact descent-line toast key; the item name and description remain separate. The HUD translates parcel weight and refreshes cached counter text on a language change. Only the banner test needed to read the displayed title. The event tracker, routes, nested door/key names and hub settlement notices already passed through the translator.

`npm test`: 327 passed, 0 failed, 0 skipped (19 Clerk and 5 i18n tests). A headless counter render switched from English to Simplified Chinese with a loan confirmation open: 50 Credits required 5,000 Cash in the bank and showed 500 Cash due. Nested door and item names rendered without English fallback. All 59 keys below have a single definition and preserve their placeholders.

Untranslated player copy: none found in the requested scope. Grid references, keyboard legends and currency symbols retain their usual notation. Profile loan validation and scheduling reasons are internal; they are never displayed.

<details><summary>Broadcast, tracker and counter prompts (11 keys)</summary>

- `Margin Clerk`
- `MARGIN CLERK`
- `MARGIN CLERK ON AIR`
- `{ref} · Leaves in {time} · Trades in raid Credits.`
- `Margin Clerk off air`
- `Sells for raid Credits only, then leaves. Ignoring it costs nothing.`
- `{ref} · Leaves in {time} · raid Credits only`
- `{name}, {ref} · leaves in {time}`
- `Margin Clerk: browse the counter (leaves in {time})`
- `Margin Clerk: counter open`
- `Margin Clerk: counter closed, nothing was traded`

</details>

<details><summary>Stock, purchases and refusals (14 keys)</summary>

- `Sealed parcel`
- `Cut door key`
- `Fits {door}. Kept for this raid only.`
- `Clip-on descent line`
- `Quick pocket first, then the pack.`
- `Your next drop of up to 12 m costs nothing.`
- `Clip-on descent line: your next drop of up to 12 m costs nothing`
- `Short by {credits} Credits`
- `Margin Clerk: {item} bought for {credits} Credits`
- `Cut key bought: it fits {door}`
- `Sold out`
- `The price changed: choose again`
- `No room in the pack for a 2x2 parcel`
- `No free pocket or pack cell for a medkit`

</details>

<details><summary>Borrowing and eligibility (15 keys)</summary>

- `No hub account on this deployment`
- `One draw per raid: already borrowed`
- `Clear {owed} Cash owed before borrowing again`
- `Requires {need} Cash in the bank for 1 Credit; you hold {cash}`
- `Choose an amount first`
- `That amount is not available`
- `Loan not recorded: no Credits issued`
- `Margin Clerk: the loan could not be recorded. No Credits issued.`
- `Margin Clerk advanced {credits} Credits · {due} Cash due on extraction or death`
- `Receive {credits} Credits now. Requires {need} Cash. Pay {due} Cash on extraction or death, including an abandoned raid.`
- `If the tab closes during the raid, the same Cash is taken at the next load, with no raid rewards.`
- `Cap {cap} this visit · bank {cash} Cash · you qualify for up to {max} (100 Cash banked per Credit)`
- `Credit advance`
- `Borrow`
- `{due} Cash due`

</details>

<details><summary>Prices, controls and live status (12 keys)</summary>

- `{credits} Credits`
- `{kg} kg`
- `Pay {credits} Credits for: {item}`
- `Confirm`
- `Confirm loan`
- `Back`
- `Release Interact to confirm`
- `Sells for raid Credits only. Never buys back. Credits do not leave with you unless you extract.`
- `Leave the counter`
- `↑↓ choose · Enter select · Backspace back`
- `Leaves in {time}`
- `HP {hp}/{max} · {threats} hostile within 20 m · {credits} Credits`

</details>

<details><summary>Hub and settlement (7 keys)</summary>

- `Raid payout`
- `Earlier Cash owed, cleared`
- `Margin Clerk loan: {credits} Credits, repaid ×10`
- `{paid} paid, {outstanding} outstanding`
- `Margin Clerk: an abandoned raid was settled. {paid} Cash paid, {outstanding} outstanding.`
- `Margin Clerk: an abandoned raid was settled. {paid} Cash paid.`
- `Cash owed`

</details>

Existing translations reused include `Standard Medkit`, `Close`, `Item Power {power}`, `Sealed bid`, `Sealed {quality} equipment`, the parcel rarity names, and `the {side} door of the {use} in {ref}` with its direction and building names.

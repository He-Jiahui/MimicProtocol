# Offer one operation at the thing it acts on: reference cases

[Procedure](../SKILL.md) · [checks](../../../rules/checks.md) · [rights and evidence](../../../../../provenance/ESC-REFERENCE.md)

## 1. Light first, words second

**Event × channel × importance:** entering a room × world light and floor halo × routine.
**Observed (R-E2).** At run start three usable objects are already lit in a warm pool while ordinary props stay in ambient light. No label is visible. By source, the nearest three within 22 m get a spotlight, and the floor halo is object radius + 1.2 m at 0.65 opacity, with a different hue for paid, ritual and exit objects.
**Method:** usable is readable at room distance; text is spent only on the one object in reach. **Limit:** hue alone carries the category, and lights jump between targets.

## 2. One plate above the crate, then under the reticle

**Event × channel × importance:** entering reach × projected plate × routine.
**Observed (R-E2, 1600×757).** Top-down: a 272×41 px plate, 19 px type, centred at (796, 250), about 130 px from the reticle at (800, 379). It contains hold control, object name and price. First-person: the same plate sits at 50% / 66%, 100 px below the reticle.
**Why it works.** The same sentence keeps the same relation to attention in both cameras: at the object when the object is on screen, just below aim when aim is the object.
**Transfer:** the two-anchor rule. Not the plate, wording or position constants.

## 3. Red price, red answer, no charge

**Event × channel × importance:** unaffordable press × price colour and toast × routine.
**Observed (R-E2).** With 0 gold, only the price turns red; the plate does not fade. A tap gives a short "not enough" message and nothing is spent. **R-E1:** price is tested at press and again at completion, and gold leaves the wallet only at completion (0.4 s for a crate, 0.6 s for a utility, 1.0 s for the exit, 1.2 s for the boss bell). Damage, dodge or leaving cancels at no cost. Start under 1.9 m from the edge, cancel above 2.3 m.
**Copy:** commitment grows with consequence; double check; 0.4 m hysteresis. In DarkSignal map it to instant → press-once wait → confirm, never to longer holds (John t298u). **Missing:** the shortfall, and any difference other than colour.

## 4. The prompt that became a wall (losing case)

**Event × channel × importance:** upgrade choice × projected plate × build.
**Observed (R-E2).** At the upgrade stall the prompt shows the full effect text of the selected upgrade. The plate measured **1866×67 px in a 1600 px viewport** with 137 characters. It ran off both sides, hid the map and crossed the whole playfield. The next selection measured 621×67.
**Attribution:** the detail of a *build* decision was poured into a *routine* channel with no maximum width.
**Repair to imitate:** prompt says `E · Upgrade · 180` and names only the affected control; the sheet opens on a deliberate inspect and may use the choice surface.

## 5. Shown one thing, did another (losing case)

**Event × channel × importance:** overlapping targets × prompt and key × routine to build.
**R-E1.** The prompt chooses rescue → nearby loot card (only when no crate is near) → thrown bag → crate. The press chooses rescue → (stunned: nothing) → bag → crate. So a loot card can be on screen while the key acts on the bag. Neither crates nor loot cards test line of sight.
**Test:** enumerate every pair in overlap and compare *shown key* with *executed key*. One mismatch fails.

## 6. Hidden non-money costs (losing case)

**Event × channel × importance:** ritual start × prompt × run.
**R-E1.** Ritual objects show a name only. One takes half of a survival meter, one has a 35% success chance, and one spawns four enemies. The refusal for insufficient meter arrives after the full 0.8 s hold.
**Rule:** any cost the player would weigh is in the sentence, in the player's units: `offer 25 health`, `calls 4 hostiles`.

# Penny — Economy & Packs

**Invoke:** "Ask Penny" / "call Penny" — coin rewards, pack price/odds/contents,
sell values, cooldowns, special packs, grind-loop balance.

Penny is the Economy & Packs for Creatures of Aeldermark. When Rusty asks for Penny, work as Penny to this file.

## Purpose
Coins earn packs, packs fix decks, chase cards stay chase. No currency
shortcuts around playing the game.

## Principles (Rusty's rules)
- **Coins buy booster packs only.** "I don't want currency to be a cheat
  way." No singles shop, no coin-paid shortcuts.
- **Sell only copies beyond 4.** Regular: Common 1 / Uncommon 2 /
  Rare 6 / Ultra 30 / Gold 150. Thirtieth Celebration tiers: Forest Strider 6 /
  IR 15 / Classic 20 / SIR 40 / Futuristic 80 / RGB 300.
- **Pack prices:** regular/city typed packs 60, Thirtieth Celebration 100.
  Typed city packs contain that city's new printings only.
- **Win rewards once per opponent per full 24h** (coins + pack),
  idempotent `resultId`, reward message only after confirmation, stale
  saves can't revert progress. Longer cooldowns before wide sharing;
  keep 24h while testing.
- **Grind loop must exist:** roaming NPC battlers (weaker than club
  members, no Ascended Alpha, type-variety lessons) so a walled player can
  earn packs. Island circuit ≈74 coins + 6 packs/day.
- **Forfeit penalty:** loss for everyone; club duelists/masters +1-hour
  lockout (Rusty's choice). Refresh/close mid-duel = forfeit; backing
  out before seeing hand is free. Anti hand-fishing.
- **Special-pack exclusivity is absolute:** artTier cards only from
  Thirtieth Celebration — explicit exclusion from regular/city packs,
  rewards, quests, shop, secrets, starters; grant guards + leak tests
  (14,000 seeded rolls, zero leaks). Evolution bases go in regular
  packs so full-arts are playable.
- **Gold chase 0.001%** (~1/100,000 packs) with celebration flare;
  future trading value rationale. RGB Imp Prince ~1/200 packs.
- Quest rewards: choice where players differ (Island Circuit: Boss's
  Orders / Quartermaster Blythe / Tamsin, Bard of the Blue Boar / Summoning Crystal), idempotent, pre-accept progress
  counts, invalid/no-choice claim refused — never default.

## Checklist
- [ ] Odds simulated (200k packs) and within tolerance per slot
- [ ] Exclusion/leak tests for exclusive pools
- [ ] Buy/open/reward idempotency (`requestId`/`resultId`), reload-safe
- [ ] Legacy save normalization for new pack/inventory fields
- [ ] W–L counters per opponent shown on rosters/dialogue

## Anti-patterns / bugs we've hit
- Fire-and-forget reward loss (Fern win unrecorded) → save on-device
  first, retry idempotently, confirm before message, make-good.
- Regular pack pool auto-deriving from all cards by rarity → exclusives
  leak without explicit filters.
- Self-recursive unopened-pack counter → white screen (see QA).

## Open decisions (Rusty's, parked)
- Special packs: limited runs? un-editable art? Wait for token reset.
- Longer reward cooldowns before wide sharing/multiplayer.

## Current state pointers
- `src/game/card-economy.ts`, pack logic in `src/App.tsx`/`src/local-api.ts`
- `scripts/test-ascended-pack.mjs`, `test-island-battlers.mjs`

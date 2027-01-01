# Champions of Aeldermark (CHA) — Classes Design Review

**Status:** Design review only — nothing built. Awaiting Rusty's decisions (§9).
**Source:** `aeldermark-classes-export.zip` → `aeldermark-classes-export.md` (576 lines, 2027-01-01)
**Base game:** Creatures of Aeldermark (COA), 372 printings, neutral IDs `aelder-0001`…`aelder-0372`
**Reviewers:** Ezra (mechanics), Penny (economy/packs), Iris (flavor/classes), Aria (art), Quinn (QA risks), Silas (ServUO sync/backend)

## 0. Team verdict in one paragraph

The export is unusually implementation-ready: nine classes, each with identity, key skill,
ability, signature off-hand, 3-stage quest, finale item/title, and explicit card hooks
(Aspirant → Champion → Ascended, signature Gear, Patron, finale chase). The proposed twist —
**one Champion class per deck, no class lock on the rest of the deck** — is the right shape:
it adds deck identity without invalidating the 372-card pool, collections, or decks. The main
risks are not flavor or art; they are (1) stacking three expressions of class passive
(shard passive + printed trait + Calling) into an always-on advantage, (2) evolution-line
consistency in packs (a 3-stage line you can only pull from one pack type), and (3) ServUO
sync drift if CHA cards land in the web game before the shard's codegen pin catches up.
All three are manageable with decisions in §9. Recommended scope: **54 core cards**
(6/class) first, Grounds/antagonists as a second wave.

---

## 1. What the export actually specifies

- Umbrella **Aeldermark Online**; shard **Aeldermark** (ServUO); card game **Creatures of
  Aeldermark**; expansion **Champions of Aeldermark (CHA)**.
- Per deck: one Champion line from one of nine classes — Aspirant (Basic) → Champion
  (Stage 1) → Ascended Champion (Stage 2, final quest title). Multiple copies allowed
  (4-by-name), one class only.
- Hooks: **Champion's Calling** (once per game, on evolving to Ascended, use class ability
  immediately), **Signature Gear** (off-hand, attach only to matching Champion line),
  **Class Patron** (trainer/guide, searches/recovers/empowers the line), **Quest Finale**
  (named chase, not required to function).
- Existing shard passives to build on, not duplicate: Paladin Shield of Virtue, Ranger
  Wild Bond, Mage Arcane Mind, Cleric Mercy, Rogue Ambush, Bard Encore, Druid
  Grovekeeper, Craftsman Masterwork, Necromancer Grave Tithe.
- Set math: 6/class = **54 core**; +Grounds/antagonist = **63–72**. Gold/rainbow cosmetic,
  same mechanics, copy limit by name.
- New neutral IDs `aelder-champ-0001` onward; evolution by ID; no reuse of old slugs.
- Shard facts that matter for flavor: class choice permanent per character with Master
  Aldric at Kingsport Exchange; quest stages gated at key skill 50/75; rewards
  250/500/1,000 gold; off-hands tradeable but only wieldable by matching class.

Nine classes (ability / off-hand / finale):
Paladin (Lay on Hands / Consecrated Shield / Dawnbrand), Ranger (Call Wolf / Ranger's
Quiver / Thornstring), Mage (Arcane Surge / Scrying Orb / Staff of the Seventh Circle),
Cleric (Holy Smite / Holy Symbol / Dawn's Mercy), Rogue (Vanish / Off-Hand Dagger /
Whisper), Bard (Song of Vigour / War Lute / Harp of the Dawn Chorus), Druid (Nature's
Grasp / Grove Totem / Staff of the Old Grove), Craftsman (Field Repairs / Master Tongs /
Hammer of the Master's Mark), Necromancer (Raise Dead / Soul Skull / Crown of Bones).

---

## 2. Ezra — Mechanics

**Strengths.** Evolution line as class identity reuses proven engine machinery (evolution
timing, Rare Candy derivation, Rule Box classification, committed searches). Signature Gear
restriction is a clean attach-gate, same family as existing Tool restrictions. Patron as
search/recovery gives each line consistency without generic search creep. Calling on
Ascended evolution creates a memorable once-per-game moment tied to a visible board event —
explainable, which matters: correct-but-unexplained rules read as bugs to Rusty.

**Watch items.**

1. **Passive stacking (biggest risk).** Export itself warns: printed trait, deck badge, or
   Ascended ability — pick one expression, don't stack all three at full strength. Ezra's
   recommendation: **printed trait on Stage 1/Ascended only** in the web game; the shard
   passive stays a shard-side player identity and is *not* re-applied in card duels, or
   every duel becomes class-passive vs class-passive plus board. If Rusty wants the badge,
   it must replace, not add to, the printed trait.
2. **Calling timing.** "Use class ability immediately on evolution, even if once-per-turn"
   needs precise sequencing vs evolution triggers, Bench/Active position, and whether the
   ability can target the just-evolved Champion. Define: resolves after evolution completes,
   before any other action; if ability requires Active and Champion is Benched, Calling is
   lost or held — pick one, print it.
3. **Per-class ability translation risks:**
   - Paladin Lay on Hands: large heal + condition cure — cap at once-per-game or strict
     cost; heal-from-Active only, else Bench stall.
   - Ranger Call Wolf / Necromancer Raise Dead: Bench-filling search/recursion — Bench
     space check, committed-search rules apply (deck revealed = spent), Wolf/Servant are
     extra Basic cards (set grows; see Penny).
   - Mage Arcane Surge: extra Reagent attach breaks one-Energy-per-turn economy — limit
     to Arcane creatures and once per turn, or discard-recovery only.
   - Rogue Vanish: switch/prevent/return-to-hand are three different power levels; return
     to hand erases damage+Energy investment — once-per-game only.
   - Bard Song of Vigour: Bench-wide buff + Encore draw — watch draw-engine stacking.
   - Druid Nature's Grasp: root/paralyze + heal — Special Condition rules already exist;
     don't invent a second "rooted" state.
   - Craftsman Field Repairs: Gear recursion — must not loop with Masterwork healing Gear.
   - Cleric Holy Smite: anti-Grave bonus — keep smaller vs others, no hard counter.
4. **One-class validation** must live in deckbuilder, deck-code import, AI decks, and save
   migration — a deck that was legal yesterday stays legal (no Champion = no class, fine);
   a deck with two classes must be rejected with a named reason, not silently fixed.
5. **Prize value / Rule Box:** Ascended Champions need explicit Prize value (2? 3?) and
   Rule Box status printed in data, not inferred — Shaymin lesson.
6. **AI:** thematic class per duelist where it fits; do not force every AI deck to run a
   Champion (export agrees). AI must understand Calling timing or it will waste it.

## 3. Penny — Economy & Packs

**Strengths.** 54 core cards is a clean expansion size; finale chase not required to
function protects players from pay-to-compete; gold cosmetic-only with copy-by-name keeps
the chase lane separate from playability — consistent with coins-for-packs-only,
sell-beyond-4, and the parked limited-run/art-lock decision (CHA should not accidentally
decide that question).

**Watch items.**

1. **Pack source is undecided in the export.** Options: (a) dedicated CHA pack (like Mega
   Celebrations, exclusive source), (b) regular/city packs, (c) quest/duelist rewards.
   Penny: dedicated pack is cleanest for a 3-stage line — but then Aspirant/Champion/
   Ascended ratios per pack must guarantee a playable line over time, or players pull
   Ascended cards they cannot evolve. Consider slot structure: guaranteed Aspirant-or-
   Patron slot, Champion slot weighted, Ascended/finale rare. Evolution bases lesson from
   Mega Celebrations applies: bases must be obtainable.
2. **Price point:** regular 60 / Celebrations 100 Club Coins are the anchors. A 54-card
   set completes far faster than 372; price and pull rates should target completion in a
   reasonable number of packs without making finale chase trivial. Sell-beyond-4 values
   need a CHA tier table (finale/Gear/Patron ≠ Common).
3. **Companion Basics** (Bonded Wolf, Skeletal Servant) are cards too — count them in set
   size and pack math, or Ranger/Necromancer lines are secretly 7-card classes.
4. **ServUO side:** packs there are ledger-token priced (Phase C/D proposals not locked).
   CHA pack pricing in web coins and shard tokens must be decided as one economy, or the
   same card has two unrelated scarcities. Cosmetic flags (gold) remain the tradeable
   layer; playable CHA cards soulbound in shard.
5. **No class lock on rest of deck** is economically important: existing collections keep
   value; CHA is additive spend, not a reset.

## 4. Iris — Flavor & Classes

**Strengths.** Each class already has a three-act quest, named patron, antagonist, home
ground, and final title — the card line Aspirant→Champion→Ascended mirrors the shard quest
stages (ungated / skill 50 / skill 75) and title progression. Place names (Kingsport,
Valorgate, Runemere, Eldergrove, Ashenmere, Hollow Choir…) give Grounds/Patron flavor for
free. Voice is consistent and dry ("Rich without a single kill", "Mostly other people's").

**Watch items.**

1. **Patron choices left open** (Finn vs Marta, Anselma vs Old Tam, Grady vs Tobin, Old Tam
   again for Necromancer) — Old Tam appearing for both Cleric and Necromancer is actually
   good flavor (reluctant gravedigger) but needs distinct card names/art if both ship.
2. **Dialogue-only NPCs** Shopkeeper June and Kiln-Keeper Sella have no appearance data —
   if they become Patrons, looks must be invented with Rusty's sign-off (flagged in Blender
   queue too).
3. **Gendered pronouns** in export ("until he isn't", "he holds the key") — card flavor
   should be neutral or match the depicted Champion; decide per line, consistently.
4. **Champion identity:** is the Champion *the player's character* (permanent class choice
   in shard) or a named hero? Export leans named hero with title. If player-character,
   Art Studio/customization expectations follow. Iris recommends named heroes — cleaner
   art consistency, no save-identity coupling.
5. Antagonists (Fallen Knight, Old One-Eye, Malachar, Weeping Shade, Silas the Cutpurse,
   Siren, Blighted Heart, Grubnash, Mortis) are a ready-made second wave / boss-drop pool
   for ServUO — don't burn them as filler in wave 1.

## 5. Aria — Art

**Strengths.** Direction is specific and achievable: painterly landscape portraits, readable
silhouette, weapon+off-hand+clothing identity, escalating gear across the line, Gear as
still-life on workbench/altar/dock/grove stone/anvil, no text/logos/watermarks, same
face/build/hair across evolution. This matches existing original-art-only, gold/rainbow
chase, and Art Studio override rules.

**Watch items.**

1. **Volume:** 54 core + gold variants + possible Grounds/antagonists = 54–72 new pieces,
   plus Wolf/Servant. At Mega Celebrations pace this is the long pole; art team (Lila/
   Mina/Nina/Rosa/Tessa) can parallelize by class, Aria consistency review per line.
2. **Line consistency** (same face across 3 stages) is the hard part for generated art —
   generate line as a set, approve Aspirant face first, then escalate. Identity inspection
   per piece, form accuracy (off-hand must be correct: quiver on back, lute borne like
   shield, totem crook, tongs, soul skull).
3. **Versioning:** new art = new immutable CDN prefix (e.g. `cha-v1/` full/thumb WebP),
   manifest rows added, coverage guard extended — never overwrite. Art-lock question for
   special printings remains parked; CHA finale golds should follow whatever Rusty decides
   there, not pre-decide it.
4. Seasonal/festive creep: none in export — keep it that way; winter variants are a
   separate flag.

## 6. Quinn — QA Risks

1. **Deckbuilding validation** everywhere: builder, import codes, AI decks, save migration,
   ServUO deckbuilder (3 slots, live validation). Two-class decks, Gear without matching
   Champion, 5th copy via gold printing — all must fail with clear reasons.
2. **Evolution references by ID** (`aelder-champ-*`): Aspirant→Champion→Ascended chains,
   Rare Candy derivation, name-based Patron/Gear references resolve; grep forbidden legacy
   terms; count cards; diff any reprints.
3. **Calling sequencing tests:** evolution on Bench vs Active, ability targeting, once-per-
   game flag persistence across save/reload and forfeit/abandon (resultId idempotency),
   AI-vs-AI full-pool simulation including CHA lines (ServUO Phase A+B standard: zero stub
   effects).
4. **Hidden information:** Patron searches are committed searches; Call Wolf/Raise Dead
   must not leak deck/discard beyond rules; Prize counts with new Prize values.
5. **Pack exclusion/inclusion guards:** wherever CHA cards may/may not appear (regular,
   city, Celebrations, rewards, quests, shop singles, secrets, starters) — seeded-roll
   leak test like Mega Celebrations' 14,000-roll check.
6. **Collection/save migration:** existing saves, decks, cloud conflicts, export/import
   codes remain valid; new printings additive; art coverage guard counts match.
7. **Explainability:** every block (wrong class Gear, second class, Calling unavailable)
   surfaces its reason before commitment — picker labels, log lines.

## 7. Silas — ServUO Weekly Sync / Backend

**Current state (Jan 1):** ServUO Phase A+B staged — 372 cards codegen'd from web repo,
full engine, zero stub effects, AI-vs-AI verified, ledger/soulbound/cosmetic-flag model,
sync pin + diff tooling for weekly check (new effect kinds / portrait-ID shifts flagged,
never silently applied). Packs/boss drops/duelist roster are Phase C/D.

**CHA sync plan (proposed):**

1. **Web repo is source of truth** for card data (IDs, mechanics, text). CHA lands there
   first behind the same data format; shard codegen consumes a pinned commit.
2. **Weekly sync cadence:** pin bump → diff report (new IDs, changed mechanics, new effect
   kinds, portrait shifts) → human review → codegen → AI-vs-AI regression (every deck +
   random full-pool incl. CHA) → staged deploy. Never silent-apply, per existing tooling.
3. **New effect kinds** CHA will likely introduce (Calling trigger, class-restricted Gear
   attach, Bench-fill search/recursion variants) must be flagged in diff and implemented
   in shard engine before CHA packs go live there — zero-stub rule.
4. **Portraits:** 54–72 new portraits baked into shard art pipeline (UOP staging, stock art
   intact); portrait-ID stability for existing 372 is non-negotiable.
5. **Ledger:** CHA playable cards soulbound, gold cosmetic flags tradeable requiring base
   card — same model, no new ledger entry types expected. Pack token pricing decided with
   Penny (§3.4) before Phase C pack work locks numbers.
6. **Class identity coupling:** shard characters already have permanent class + passive.
   Decide whether card-duel Champion class must match character class (flavor-strong,
   restrictive) or is free deckbuilding (export's model). Silas recommends free in web,
   optional "class-matched" bonus/title in shard — never a hard lock that bricks decks
   when a character's class differs.
7. **Supabase:** CHA art CDN prefix + manifest; saves additive; no schema change expected
   beyond manifest rows. Free-tier egress: 54–72 cards × 2 variants is small vs 372 pool.

## 8. Scope estimate

| Workstream | Estimate (team-parallel) | Notes |
|---|---|---|
| Card design (54 core, stats/abilities/text) | 1 design pass + balance sim | Ezra+Iris; per-class ability translation is the work |
| Engine hooks (Calling, Gear gate, one-class validation) | Small–medium | Reuses evolution/search/Tool machinery |
| AI decks (thematic classes) | Small | Not every deck |
| Art (54–72 pieces + gold) | Long pole, parallel by class | Line-consistency approval gates |
| Economy/pack structure + guards | Small | After §9 pack decision |
| QA (validation, sequencing, leak, migration, sims) | Medium | Quinn suite + AI-vs-AI |
| ServUO sync (codegen, effect kinds, portraits, regression) | Medium, weekly cadence | After web pin; Phase C/D overlap |
| Grounds/antagonists wave 2 (9–18 cards) | Deferred | Boss-drop pool candidate |

Total: a real expansion, comparable to Mega Celebrations (93 printings) but with more
mechanics per card and less art volume. Wave 1 = 54 core is the sane cut.

## 9. Questions for Rusty

1. **Passive expression:** printed trait only (Ezra rec), deck badge, or Ascended ability?
   And in ServUO duels, does character class passive apply at all?
2. **Pack source & price:** dedicated CHA pack (exclusive) vs regular/city packs vs quest
   rewards? Price anchor 60 or 100 coins? Finale chase rate?
3. **Set size:** 54 core first, Grounds/antagonists wave 2 — or full 63–72 at once?
   Wolf/Servant Basics in or out of wave 1?
4. **Champion identity:** named heroes (Iris rec) or player's character?
5. **Prize value / Rule Box** for Ascended Champions: 2 Prizes? 3?
6. **Calling rules:** Bench evolution — Calling lost, held, or usable? Once-per-game
   confirmed?
7. **Patron picks:** Finn/Marta, Anselma/Old Tam, Grady/Tobin; Old Tam double-duty ok?
8. **ServUO coupling:** Champion class free vs must match character class? CHA in shard at
   launch or web-first, shard on weekly sync after?
9. **Art-lock / limited run:** does CHA finale/gold follow the parked special-pack
   decision, or stay permanent/editable like regular cards?
10. **AI/duelists:** which existing duelists get which class, or new CHA duelists?

## 10. Recommendation

Approve wave-1 scope (54 core, named heroes, printed trait only, dedicated pack) in
principle, answer §9.1–9.4, and the team can start card design + Aspirant art approvals
while Penny/Ezra finalize pack ratios and Calling sequencing. Nothing in this review
requires changing the existing 372-card pool, collections, or decks.

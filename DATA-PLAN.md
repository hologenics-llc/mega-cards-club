# Data Plan

## Context provenance
- `I want to recreate an old gameboy color game Creature TCG, but include current TCG from creature` (verbatim user request)
- `Build the playable web prototype first` (verbatim user request, accepting the assistant proposal)
- Accepted proposal: one club, three starter decks (Ascended Lucario / Ascended Gardevoir / Ascended Greater Dragon), 60–90 current cards, full battle rules, AI opponent, booster pack reward, deck builder with saved progress; own pixel art, no official scans; local card database.
- Build spec handoff: title/continue, starter choice, hub, club member+master, booster, collection, deck builder, full battle engine, AI, help panel. No accounts/payments/multiplayer/external card images.
- Playtest feedback (2026-12-26, verbatim): `I did my first duel, I noticed something, it is not using the creature abilities, I think we need to re-evaluate the cards and make sure the abilities are in there` — treated as a full card-pool Ability audit (see below).

## Ability audit (2026-12-26 edit)
Every creature in the pool was audited against a real current printing; the
set/number is recorded on each card (`setLabel` in `client/src/game/cards.ts`)
and shown on the card face. Composite/invented prototype cards were aligned
to real printings or replaced by real cards fitting the deck, keeping card
IDs stable so existing saves (collection counts + 60-card deck) stay valid:
- `terrakion` → Standing-Stone Warden (Ascension Rising 81)
- `heatran` → Storm Ogre Elder (Delta Sovereignty 31), Magma Elemental's Buddy Boost partner; Storm Ogre (Delta Sovereignty 30) added to the pool
- `rayquaza` → Plague Pheasant Alpha (The Shrouded Tale 38); Skeletal Dragon is now the real Basic (Delta Sovereignty 84) with Ruler's Roar, and Skyler's deck was rebuilt around Fire/Storm Reagent
- Headline Ascension Rising ex with no printed Ability stay attack-only (Ser of Courage MEG 77, Pixie Queen MEG 60, White Wyrm PFL 13); Ability presence comes from supporting lines, as in the real decks.
- Every printed Ability in the pool is implemented in `engine.ts`:
  activated (Lunar Cycle, Refinement, Psychic Embrace, Adrena-Brain,
  Excited Turbo, Buddy Boost, Solar Transfer, Teal Dance, Run Away Draw,
  Quick Search, Flip the Script, Recon Directive), passive (Safeguard,
  Flower Curtain, Curative Bower, Skyliner, Agile, Vamoose, Boosted
  Evolution, Shadowy Concealment, plus the Crystal Bench rule), and triggered
  (Heave-Ho Catcher, Ruler's Roar, Electrical Grounding). Once-per-name and
  as-often-as-you-like limits follow the printed text.
- Card text is paraphrased; mechanics match the printed card. Streamlined
  choices: Phantom Dive puts all 6 counters on 1 Benched creature; Ruler's
  Roar always takes a Basic Reagent it finds; Blustery Wind only discards an
  opponent's Grounds.

### Sources used for the audit (verbatim URLs)
- https://limitlesstcg.com/cards/MEG?display=text
- https://limitlesstcg.com/cards/PFL?display=text
- https://limitlesstcg.com/cards/DLR?display=text
- https://limitlesstcg.com/cards/SCR?display=text
- https://limitlesstcg.com/cards/TWM?display=classic
- https://limitlesstcg.com/cards/MEW?display=text&limit=100
- https://www.creature.com/us/creature-tcg/creature-cards/series/me01/179
- https://www.creature.com/uk/creature-tcg/creature-cards/series/me01/159
- https://www.creature.com/us/creature-tcg/creature-cards/series/me01/3
- https://www.creature.com/us/creature-tcg/creature-cards/series/me06/84
- https://bulbapedia.bulbagarden.net/wiki/Ascended_Rayquaza_ex_(Delta_Reign_84)
- https://www.creature.com/us/creature-tcg/creature-cards/series/me02/56
- https://www.creature.com/us/creature-tcg/creature-cards/series/me02/110
- https://www.creature.com/uk/creature-tcg/creature-cards/sv/sv01/86
- https://www.creature.com/us/creature-tcg/creature-cards/series/me2pt5/99
- https://bulbapedia.bulbagarden.net/wiki/Strider-Shrouded Imp_(SV-P_Promo_134)
- https://www.creature.com/uk/creature-tcg/creature-cards/series/sv06/25
- https://www.creature.com/us/creature-tcg/creature-cards/series/sv10/10
- https://www.creature.com/us/creature-tcg/creature-cards/series/sv08/239
- https://bulbapedia.bulbagarden.net/wiki/Deep Cave Burrower_(Ace_Paradox_111)
- https://www.creature.com/us/creature-tcg/creature-cards/series/sv8pt5/161
- https://www.creature.com/us/creature-tcg/creature-cards/series/sv06/200
- https://www.creature.com/us/creature-tcg/creature-cards/series/sv06/214
- https://www.creature.com/us/creature-tcg/creature-cards/series/sv03/225
- https://bulbapedia.bulbagarden.net/wiki/Pidgeot_ex_(Obsidian_Flames_164)
- https://www.creature.com/us/creature-tcg/creature-cards/series/swsh12/68
- https://www.creature.com/us/creature-tcg/creature-cards/series/sv8pt5/6
- https://www.creature.com/us/creature-tcg/creature-cards/series/me06/31
- https://www.creature.com/us/creature-tcg/creature-cards/series/me06/108
- https://www.creature.com/us/news/play-at-a-creature-tcg-ascended-evolution-delta-reign-prerelease-event
- https://www.creature.com/uk/creature-tcg/creature-cards/series/sv05/128
- https://www.creature.com/uk/creature-tcg/creature-cards/series/sv6pt5/38
- https://www.creature.com/us/creature-tcg/creature-cards/series/sv06/11
- https://www.creature.com/uk/creature-tcg/creature-cards/series/sv06/136
- https://www.creature.com/uk/creature-tcg/creature-cards/series/sv07/61
- https://www.pokedatavault.com/cards/sudowoodo-swsh10-74/
- https://www.pokedatavault.com/cards/stonjourner-me1-81/
- https://www.creature.com/us/news/the-creature-tcg-ascended-evolution-series-begins
- https://rdydeck.com/cards/ascended-lucario-ex.html
- https://bulbapedia.bulbagarden.net/wiki/Ascended_Greater Dragon_X_ex_(Phantasmal_Flames_13)

Duelist/Gear/Grounds/Special Reagent cards use well-known modern names with
paraphrased effects, internally consistent. No runtime external fetch; the
card DB is local code.

## Long-term data behavior
- **Refresh policy**: none; no external data at runtime.
- **Growth**: single save row per artifact (collection counts JSON, deck JSON, wins/medal/packs). Booster wins add counts.
- **Ordering**: collection sorted by category/type/name in UI.
- **Time semantics**: updated_at instant only.
- **Save compatibility**: card IDs are stable across the Ability audit; renamed cards keep their ID so collection counts and the saved 60-card deck remain valid.

## Rejected approaches
- **Tried**: official card scans / Creature TCG API
  **Why rejected**: spec forbids official scans/sprites/logos; API shutdown noted in proposal; local DB + original CSS pixel art instead.
- **Tried**: full 8-club overworld
  **Why rejected**: accepted proposal is playable first slice: one club, member + master.
- **Tried**: inventing Abilities for attack-only Ascension Rising ex
  **Why rejected**: user asked for the real cards' Abilities; the real headline Ascendeds are attack-only, so supporting lines carry the Ability engine.

## Ascended Lizardman Shaman deck + alternate art (2026-12-26 edit)
- User direction: shareable/multiplayer foundation (no official scans, illustrations, sprites, logos, or pixelated/traced official art; paraphrased card text; fan disclaimer in Help; stable card IDs + serializable deck data), a new Tide deck around Serpentfolk Matriarch, and an alternate art style for its creature to test.
- Deck core follows the real Serpentfolk Matriarch League Battle Deck creature line: Lizardman Scout/Lizardman Warrior/Serpentfolk Matriarch (Chaos Unbound 20/21/22; gold chase 122), Lesser Gazer/Ascended Gazer (The Perfected Order 20/21), Tide Ray (Ascension Rising 32), One-Eyed Tom, Alley Alpha (The Perfected Order 62). Serpentfolk Matriarch: Stage 2 Water, 350 HP, Storm Weakness, Retreat 1, Ability Mortal Shuriken, attack Ninja Spinner 120+ — all implemented for player and AI, plus Summoning Jutsu, Jetting Blow, Nebula Beam, Call for Family, Last-Ditch Catch, Tuck Tail.
- New Duelists: Adventurers' Guild Roster (The Perfected Order 81), Oreholm Strait Shallows (Ascension Rising 129), Boots of Fleetness (Ebon Bolt 79). Remaining slots use existing pool Duelists (Mira, Guild Scribe, Captain Rowan's Orders, Master Aldric, Summoning Crystal, Elixir of Growth, Recall Rune, Reagent Pouch, Resurrection Scroll, Soul Vessel) at 12 Spring Water — a prototype adaptation of the League list, not the exact product list.
- Existing Lizardman Scout/Lizardman Warrior IDs were realigned from Masquerade at Dusk to Chaos Unbound printings (names unchanged, saves stay valid).
- Existing saves get a one-time idempotent unlock (collection += deck, "Ascended Lizardman Shaman" preset stored, active deck untouched; "Previous deck" preset stashed on load). New games see it as a fourth starter and do not also receive the unlock.
- Deck codes: `MCC-DECK-1` header + "<count> <card-id>" lines; import validates 60 cards, max 4 per name (except Basic Reagent), ≥1 Basic, known IDs; owned-copy shortfalls are flagged in the Deck Lab before saving.
- Alternate art: original ink-wash pixel portraits (hand-authored pixel maps in `client/src/art.tsx`, new poses, limited palettes, dithered wave backgrounds) for Lizardman Scout, Lizardman Warrior, Serpentfolk Matriarch (+ gold palette), Lesser Gazer, Ascended Gazer, Tide Ray, One-Eyed Tom, Alley Alpha. Other decks keep placeholder sprites for comparison. Gallery in the Art direction test screen.
- Balance: 300 AI-vs-AI simulated duels, no stuck games; Mortal Shuriken / Last-Ditch Catch / Oreholm Strait Shallows / Tuck Tail all fired. Lizardman Shaman beats Skyler and Greater Dragon (Weakness), loses more often to Fern — real-card power level kept.

### Sources used for the Lizardman Shaman deck (verbatim URLs)
- https://creaturecardpricing.com/cards/chaos-rising-ascended-preset-1-ex-122-86
- https://www.creature.com/uk/creature-tcg/product-gallery/ascended-preset-1-ex-league-battle-deck
- https://bulbapedia.bulbagarden.net/wiki/Ascended_Lizardman Shaman_ex_League_Battle_Deck_(TCG)
- https://www.creature.com/us/creature-tcg/creature-cards/series/me04/21
- https://cardboardalpha.com/creature/chaos-rising/froakie-020
- https://cardboardalpha.com/creature/chaos-rising/frogadier-021
- https://bulbapedia.bulbagarden.net/wiki/Ascended_Starmie_ex_(Nihil_Zero_21)
- https://www.mydextcg.com/cards/me3-21
- https://www.mydextcg.com/cards/me3-62
- https://grailcharts.com/creature/cards/ascended-evolution/mantine-32
- https://creaturecardpricing.com/cards/perfect-order-staryu-20-88
- https://www.pokedatavault.com/cards/surfing-beach-me1-129/
- https://www.creature.com/us/creature-tcg/creature-cards/series/30th/126

## Style Test v2 — Gen 5-style sprites + whole-game visual system (2026-12-26 edit)
- User sent a style-reference image (Forest Strider sprite evolution GEN 1 → GEN 3 → GEN 5,
  `workspace/user/media_library/image/image-32f9e588.png`) and asked for the whole game
  to follow that art style, replacing/improving the ink-wash direction, while keeping
  the game fully playable. Target interpreted as the Gen 5 end: clean detailed pixel
  sprites, crisp dark selective outlines, cel shading 3–4 tones + highlight, saturated
  colors, dynamic three-quarter poses, readable silhouettes, minimal backdrops.
- Reference used as STYLE only: no official sprite/illustration copied, traced,
  pixelated, or recreated. All art original and self-contained; no external assets.
- Sample batch: new sprites for Ser of Courage, Pixie Queen, White Wyrm,
  and a Serpentfolk Matriarch redo (gold chase palette swaps included), drawn as original
  vector poses on a 48×48 canvas in `client/src/sprites.tsx`, nearest-neighbor upscaled
  (`image-rendering: pixelated`), soft ground shadow, type-tinted backdrop in card windows.
  Applied in battle, hand, card detail, Collection, Deck Lab, starter/title previews.
- Whole-game system in the same language: title sky/grass scene, town hub buildings
  (stepped roofs, signs, awnings), trees/path/fences, chibi pixel sprites for player,
  Professor, Fern, Skyler, dialogue name tabs, chunky menu/button frames, battle arena
  (grounds sky, mown stripes, HP name plates), booster pack art + card backs, medal/
  trophy/pack/type-glyph icons replacing emoji.
- Gallery renamed "Style Test v2": four Ascendeds large + battle-tile size + gold chase,
  previous Lizardman Shaman ink-wash kept labeled for comparison. Approval gate: full portrait
  rollout to all remaining creature (decks/opponents/booster pool) is the next step.
  Until then the rest of the Lizardman Shaman deck keeps ink-wash and others keep placeholders.
- No gameplay/save changes: battle rules, Abilities, deck builder, booster flow, deck
  codes, per-player saves, and existing progress untouched.

## Lucario-first redo + Ascended Lucario Z Fists of the Current preview (2026-12-26 edit)
- User feedback: Ascended Lucario sprite "looks really bad", others need touch-ups; focus Lucario first, add Ascended Lucario Z ahead of Fists of the Current. Three Lucario references sent (`workspace/user/media_library/image/image-45c8417c.png`, `image-17c650ab.png`, `image-9a1997ab.png`) plus three Knight Errant references (`image-68800845.png`, `image-2e9447f8.png`, `image-5f31df40.png`) — used as form/style reference only; none embedded, traced, pixelated, or copied. All sprites original poses drawn from scratch.
- Ser of Courage redrawn on a larger 64×64 canvas (teal-blue fur, longer cream torso fur, crimson paw/foot spikes, longer crimson-tipped aura appendages, orange eyes, guard stance); gold chase = gold palette variant. Knight Errant matching sprite (big head, wide black mask, floppy black appendages, small yellow collar knot, black chest stripe, blue shorts thighs, long tail). Old Lucario sprite retained only in the gallery as labeled before/after.
- Ser of Courage, Forge-Blessed playable preview, verified card data: Fists of the Current 058/080, Metal, Stage 1 Ascension Rising ex from Knight Errant, 330 HP, Weakness Fire ×2, Resistance Grass −30, Retreat 2, 3 Prizes; Ability Aura Seeker (Active Spot, once per turn, search deck for a Patron); attack Dancing Fist (Metal+Metal, 120, +120 vs creature ex). Text paraphrased, labeled "Fists of the Current 058 · Preview" (English set expected Feb 6, 2027). Ability + conditional attack implemented for player and AI with button/log narration.
- Embersteel Ingot already existed in the pool (deck builder/collection/booster/deck codes handle it, unlimited copies).
- Idempotent one-time unlock (`lucario_z_unlocked`, migration 0005) sequenced after the Lizardman Shaman unlock: adds the 60-card "Aura Seeker — Ascended Lucario Z" preset deck's cards (incl. 12 Embersteel Ingot) to the collection and stores the preset, active deck untouched, "Previous deck" stash on preset load. Ser of Courage, Forge-Blessed in booster Ultra slot + gold Gilded Hyper Rare chase variant (gold palette sprite, labeled preview since English gold unannounced); Collection search/filter covers it (name/Ability/set/type).
- Ascended Lucario Z sprite: original dancing/parrying pose with overhead aura ribbon (not the reference sheet's staff pose), gunmetal head/ears/arms/thighs/tail, teal forearms/legs, bright blue eyes, silver crescent face pattern, long clumped appendages toward the knees, cream torso fur flaring left, fan tail, steel hand/shin backs.
- Gallery updated: Lucario before/after + Knight Errant + gold, Ascended Lucario Z large/battle/gold + card, other Ascendeds kept for their touch-up pass, Lizardman Shaman before/after kept. Saves/deck codes/stable IDs/per-player saves/fan disclaimer preserved; no official assets.

### Sources used for Ser of Courage, Forge-Blessed (verbatim URLs)
- https://press.creature.com/en/MEDIA-ALERT-Z-Ascended-Evolution-Creature-to-Debut-in-New-Creature-Trading-C
- https://www.creature.com/us/news/the-creature-tcg-ascended-evolution-flowing-fists-expansion-arrives-february-6-2027
- https://folio.fyi/licences/creature/en/flowing-fists
- https://lockett-labs.com/blogs/news/creature-flowing-fists-expansion-announced
- https://www.serebii.net/card/flowingfists
- Pit Grappler sprite added in the same pass from three user references (`image-d98a1e87.png`, `image-c5258a75.png`, `image-706e463f.png`, form/style only, not embedded/traced/copied): round yellow body, cream head, leaf topknot, closed determined eyes, pink cheeks, dark gray chest patch and glove hands, tiny feet, sumo stance; shown in the gallery with the Lucario line and used everywhere Pit Grappler appears.
- Pit Grapple-Master sprite added from three user references (`image-06d12471.png`, `image-03e38e14.png`, `image-e24daa1b.png`, form/style only, not embedded/traced/copied): bulky sumo body, cream head with dark blue V stripe, orange neck marking, yellow skirt over dark blue legs, oversized orange three-fingered palm-strike hands; gallery next to Pit Grappler, used everywhere Pit Grapple-Master appears.
- Waystone Idol sprite added from three user references (`image-33f29173.png`, `image-4e4cbf5c.png`, `image-11f53b5a.png`, form/style only, not embedded/traced/copied): pale yellow crescent body, crater rings, large red slit-pupil eye in a thick black ring, beak on the inner curve, original orientation; gallery with the Lucario deck sprites, used everywhere Waystone Idol appears.
- Sunstone Idol sprite added from three user references (`image-fb4b81fc.png`, `image-456bdff2.png`, `image-c38debdf.png`, form/style only, not embedded/traced/copied): orange sun-rock body, pale shards, eight pale-yellow spikes, ringed pale eyes with horizontal black bands and red pupils; gallery beside Waystone Idol, used everywhere Sunstone Idol appears.
- Stonewood Mimic sprite added from three user references (`image-acb73327.png`, `image-fe430477.png`, `image-e0613ab1.png`, form/style only, not embedded/traced/copied): brown trunk body with spots, forked head branch, three green leaf balls per branch arm, dot eyes, root feet; gallery with the Lucario deck sprites, used everywhere Stonewood Mimic appears.
- Standing-Stone Warden sprite added from three user references (`image-b4cecf27.png`, `image-ebaccf47.png`, `image-432ac450.png`, form/style only, not embedded/traced/copied): gray-green trilithon arch body on two pillar legs, small head with pale rectangular eyes, thin raised arms with round rock fists (one pumped higher), mossy spots, brown lower legs with pale X markings; registered under legacy card ID `terrakion`, shown in the gallery completing the Lucario deck set, used everywhere Standing-Stone Warden appears.

## Art Studio + generated Lucario defaults (2026-12-26 edit)
- User verdict on pixel art: "I don't think our pixel art will be good" — pivot
  to the personal-art option. Custom per-card art uploads (Art Studio) are the
  art direction; built-in pixel sprites/placeholders are fallback only, and
  the pixel town/UI/battle arena styling stays.
- Art Studio: every printing listed (104, incl. gold chase, Duelists, Reagent,
  Ser of Courage, Forge-Blessed) with search + All/Has/Missing/deck/category/type filters
  and progress count; per-card upload (file picker + drag-and-drop), previews
  at card/hand/battle sizes, cover/contain, zoom, drag/sliders to pan,
  replace/remove; scope this-printing vs all-printings-of-name (shared blob,
  badge shows scope); bulk import with filename auto-matching
  (case/punctuation-insensitive, gold-aware) and matched/ambiguous/unmatched
  review before applying; art-pack export/import (single JSON file with
  images + mappings + framing, validated, unknown cards skipped).
- Storage: per-player rows in `custom_art` (owner_key like saves) + image
  bytes in ctx.blobs. Client downscales to ≤1024px (PNG keeps alpha, photos
  WebP/JPEG); server caps 3 MB/image and 80 MB/player with a usage bar and
  near-full warnings; failures never touch the game save. Art is not shared
  with the game; it only leaves via a deliberate art-pack export. Help text
  says to upload only art made/permissioned. Saves/decks/codes/unlocks
  untouched; starting a new game keeps custom art.
- Generated defaults: user chose Koda-generated original card art for the
  Lucario deck; 9 verified 1600×1600 PNGs at
  `workspace/mega-card-clubs-art/lucario-deck/` (Knight Errant, Ser of Courage,
  Ser of Courage, Forge-Blessed, Pit Grappler, Pit Grapple-Master, Waystone Idol, Sunstone Idol, Stonewood Mimic,
  Standing-Stone Warden — original art, no text/watermark; no official scans, and the
  user's earlier reference images were not embedded). Downscaled to 768px
  WebP (~120–180 KB each) under `client/src/assets/lucario-deck/`, mapped in
  `client/src/default-art.ts` for all printings incl. gold variants
  (Standing-Stone Warden under legacy ID `terrakion`). Player uploads always win;
  removing custom art reverts to the generated default, not the pixel sprite.

## Selection-menu clarity (2026-12-26 edit)
- Playtest feedback: in target/swap menus the player couldn't tell which
  copy of a creature they were choosing (e.g. the Benched one with Reagent
  already attached, or a Captain Rowan's Orders target).
- Every in-play creature choice (Captain Rowan's Orders/gust, Bailiff's Summons second
  step, retreat/Recall Rune/Oreholm Strait Shallows, promotion, Ability and attack
  targets, heal, Reagent/Gear attach, evolution incl. Elixir of Growth and
  Heave-Ho Catcher) now shows a rich mini-card: artwork, board position
  (Active / Bench 1–5, side included), HP remaining/max with bar and
  damage taken, attached Reagent as type pips with count (Special Reagent
  labeled by name, empty stack stated), Special Conditions, Gear, shield,
  and Prize value for ex/Ascended.
- Incrystalction is tap-to-preview + Confirm (hover/focus also preview on
  desktop): previewing highlights that exact creature on the battle board
  (SELECTED badge, scrolled into view above the bottom sheet) and nothing
  commits until Confirm, so scrolling/stray taps can't pick the wrong
  copy. Prompt headers state what is being chosen and why; Cancel is
  offered wherever the choice isn't mandatory (promotion after a KO has
  no Cancel). Non-creature choices (deck search, discard) keep their
  existing flow, now with an explicit Cancel too.
- Battle board tiles gained position/Prize chips and always show HP,
  damage, Reagent count/pips (or "No Reagent"), Gear, conditions, and
  Ability state at a glance. No rules, save, deck, or art changes.
- Verified in the probe on a temporary duplicate-copy board (two
  Standing-Stone Warden / two Grove Sprite with different Reagent/damage, removed before
  shipping): Captain Rowan's Orders, Healing Draught, Psychic Embrace, Jetting Blow target,
  Reagent attach, and retreat menus all distinguish copies; retreat
  confirmed into the Reagent-loaded Standing-Stone Warden; Cancel leaves cards
  unplayed. Mobile + desktop, no console errors.

## Full-roster + gold/rainbow default art preload (2026-12-26 edit)
- User approved the generated painterly direction ("I really like the ones
  you provided, so going the same route works great") and the
  gold/rainbow chase style ("Use this gold/rainbow style for all chase
  cards": etched-gold creature on deep prismatic rainbow, distinct from
  real gold-on-gold Gilded Hyper Rares).
- Base art: 51 generated 1600×1600 PNGs in
  `workspace/mega-card-clubs-art/full-roster/` ("<Card Name>.png") mapped
  by name to card IDs (legacy IDs preserved: Storm Ogre Elder→`heatran`,
  Plague Pheasant Alpha→`rayquaza`, Grove Warden Alpha→`ogerpon-ex`),
  downscaled to 768px WebP q82 under `client/src/assets/roster/`. With
  the 9 Lucario-deck defaults, all 60 creature in the pool now have
  generated default art. Duelists/Reagent keep pixel/icon fallback.
- Gold chase art: 19 generated PNGs in
  `workspace/mega-card-clubs-art/gold-rainbow/` ("<Card Name> Gold.png" —
  9 Ascendeds incl. Lucario Z + Pixie Courtier, Phoenix Dancer Alpha, One-Eyed Tom, Alley Alpha, Teal
  Mask Ogerpon ex, Plague Pheasant Alpha, Scarlet Sky Wyrm Alpha, Harpy Queen, Hell Hound,
  Lizardman Shaman Alpha, Skeletal Knight Commander), downscaled likewise under
  `client/src/assets/gold/`, mapped in `client/src/default-art.ts` to the
  gold printings specifically. `defaultArtFor` falls back gold→base if a
  future gold printing lacks gold art.
- Gold printings expanded from 6 to all 19 chase cards (additive IDs
  `<base>-gold`, mirroring base stats/Prizes, Gilded Hyper Rare rarity) so
  every gold image is actually obtainable: the booster Gold slot (8%)
  draws from all 19; Collection/detail/hand/battle/booster reveal show
  gold art for gold copies, base art for regular copies. Pool is now 117
  printings. No rules changes; saves/collections/decks/deck codes/
  unlocks/custom art untouched (new IDs only add collection entries).
- Art Studio semantics preserved: uploads override defaults
  (single-printing scope = that printing only; all-printings = base +
  gold), removal reverts to that printing's built-in art. Progress and
  Has/Missing filters now count built-in art, so "Missing" is only
  Duelists/Reagent (38 printings); badges distinguish built-in generated
  vs built-in gold/rainbow chase art.

## Corrected Ascended art (2026-12-26 edit)
- User flagged Elder Reaper / Serpentfolk Matriarch illustrations as regular
  forms; Ancient Lich was also wrong (not half-sunk). Corrected generated
  PNGs overwrote the same source paths in
  `workspace/mega-card-clubs-art/full-roster/` and
  `workspace/mega-card-clubs-art/gold-rainbow/` (1600×1600) with the Ascended
  tells forced in: Venusaur small pink forehead flower + dark forehead
  markings, Lizardman Shaman mostly-black body clinging upside down to its giant
  six-pointed water shuriken, Gengar half-sunk into shadow with third eye;
  gold versions keep the same poses in etched gold on deep prismatic rainbow.
- User reviewed the corrected art against a regular-vs-Ascended Venusaur
  reference (black-bodied Lizardman Shaman, larger back plant + pink forehead
  flower) and approved ("ok looks good"). Base sources are the
  `Ascended {Venusaur,Lizardman Shaman,Gengar} ex v2.png` copies in `full-roster/`;
  gold sources were overwritten in place in `gold-rainbow/`.
- Re-embedded as 768px WebP q82 under new cache-busting filenames
  `client/src/assets/roster/ascended-{venusaur,preset-1,gengar}-ex-v2.webp` and
  `client/src/assets/gold/ascended-{venusaur,preset-1,gengar}-ex-gold-v2.webp`
  (old files deleted; card IDs unchanged, only `default-art.ts` import
  paths updated) so no player keeps cached regular-form art.
  No rules, save, deck, deck-code, unlock, or custom-art changes; Art
  Studio uploads still override, removal reverts to the corrected default.
- Selection menus are click/tap-to-select only (hover and keyboard focus
  never change the preview; focus shows a dashed outline, Enter/Space
  activates), then Confirm commits — applies to every creature choice
  menu via the shared ChoiceModal.

## Walkable overworld + character select (2026-12-26 edit)
- User direction: add the GBC play style before the next club — choose a
  character and walk around the city instead of static house selection.
- Character select: 5 original pixel duelists (Ace/Nova/Rowan/Skye/Jun,
  varied skin/hair/outfits, no official character designs) + name entry
  before starter choice for new games. Existing saves get a one-time
  pick on next load (skip = Ace/"Ally") with collection/deck/wins/
  medal untouched; character/name changeable later at the Professor's
  Lab (Help) or the player's house. Stored per-player in the save
  (`character`, `player_name`, migration 0007) and shown in dialogue,
  battle VS intro, house profile, quick menu, and title Continue.
- Overworld replaces the static hub: 30x21 tile Card Club Town defined
  as data in `client/src/Overworld.tsx` (terrain sets, BUILDINGS,
  SIGNS, NPCS) so future clubs are new building entries. Canvas render,
  camera follows (15x10 view), smooth tile-to-tile walking with
  4-direction 2-frame walk animation, collision on buildings/trees/
  water/fences/signs/NPCs. Buildings with readable signs: Verdant Club
  (Fern/Skyler interior, medal-aware dialogue), Professor's Lab
  (Help + character change), Card Center (Collection/Deck Lab/Art
  Studio counters + preset promos moved from the old hub), Card Shop
  (pack odds), player's house (profile/save status/rest). Walking into
  a door enters; exiting returns to the door-front tile facing out.
- Controls: arrows/WASD (tap = one tile, hold = walk), Enter/Space/Z
  incrystalct, Esc/X quick menu; on-screen D-pad + A/B buttons; tap-to-move
  BFS pathfinding (tap NPC/sign/door to walk there and incrystalct).
  Quick menu overlays Collection/Deck Lab/Art Studio/Card Shop/Help +
  save status so walking is never mandatory.
- NPCs: Professor (patrols by Lab, progress-aware tips, Lab shortcut),
  Milo (town duelist by the shop; win = booster pack via existing
  reward flow, 5-minute rematch cooldown flag after a win, reuses the
  member Wild deck at skill 1), Granny Bea (one-time free booster
  pack, server-guarded `beaGift` flag via claimGift), Pip (patrols main
  street, Ability tip), Finn (pond, gold-chase tip), Cora (deck-code/
  Art Studio tip). GBC dialogue boxes with typewriter + choices.
- Position/facing persist in the save (`pos_x/pos_y/facing`, throttled
  savePosition action); Continue resumes in town where the player left
  off. Town event flags in `flags_json`. recordResult opponent enum
  gained "milo" (total wins + pack only; member/master/medal logic
  unchanged).
- Preserved exactly: saves/per-player saves, collection, decks, deck
  codes, unlocks, medal, custom/default art, battle rules/AI,
  click-only selection menus, full-bleed card art. Navigation only.

## Story opening + tutorial + bug fixes (2026-12-26 edit)
- User direction: erase player deck access until starter pick through
  the story; bedroom wake-up opening (plushies corner, bed middle, TV
  on table vs top wall with game system under it, PC corner for deck
  building at home, wooden plank floor, stairs right of bed), Mom
  downstairs sends player to Professor, tutorial first duel teaching
  coin toss + Prize cards, then starter choice Lizardman Shaman / Greater Dragon /
  regular Lucario (not Z), fairly weak, strengthened via packs.
  Duelist/Reagent generated art deferred to a follow-up pass (card list
  reported for card-for-card generation); this pass fixes their
  icon/gradient rendering (Special Reagent Jet/Luminous/Mist previously
  fell through to a random pixel blob).
- Story state in save flags (`story` stage 1 bedroom / 2 Mom / 3
  Professor / 5 starter pick / 6 free roam; `storyResetV2` one-time
  reset marker). Existing saves reset ONCE on load via `resetForStory`:
  deck/collection/wins/medal/packs cleared, character/name/presets and
  custom Art Studio uploads kept, Granny gift available again. New
  games: character select -> `beginStory` -> bedroom. `chooseStarter`
  merges starter cards into collection and opens free roam. No
  auto-unlock decks during story (Lizardman Shaman/Lucario Z unlock flags set
  so they never grant a deck mid-story; Z cards remain in boosters,
  saved presets kept).
- Interior maps in `client/src/Interior.tsx` (bedroom + downstairs,
  Mom NPC, PC = Deck Lab at home, objective banner, same controls as
  town). Town gates pre-starter: Lab = tutorial intro, house =
  interior, other buildings/Milo/Granny/quick-menu deck screens wait
  for the starter pick with in-world explanations.
- Tutorial duel: stacked loaner decks (`TUTORIAL_PLAYER_DECK` /
  `TUTORIAL_PROFESSOR_DECK` in cards.ts, top card first), scripted coin
  toss (Professor first), gentle AI (skill 0, three Basics, no early
  heal/search). Guided Professor tips at setup (coin toss, Active/
  Bench, Prize stack), first turn (Bench/Reagent/Weakness), evolution,
  and first Prize take. Skippable from the Lab intro; losing offers
  retry or skip. No pack/result recorded for the tutorial.
- Prize audit: engine was correct (6 from top of each deck at setup,
  KO grants 1/2/3 by Rule Box, taken into hand, win at 0 left) but
  nearly invisible (tiny pips + log only). Now: face-down Prize stack
  UI both sides with x/6 count, Prize-taken reveal banner showing the
  actual cards face-up into hand (both players), clearer log/setup
  text. Prize choice (pick which face-down Prize) not implemented —
  auto-take with explicit reveal, per approved fallback.
- Granny pack audit: server grant was correct and exactly-once
  (`beaGift` flag, collection += pack, packsOpened += 1), but the
  reveal said "Add to collection" as if ungranted and showed no owned
  counts, so pulls were indistinguishable from existing copies. Now
  the reveal only appears after server confirmation, states "Added to
  your collection", and shows NEW! badges + owned before/after per
  card, with View-in-collection. Same treatment for duel pack rewards
  (reveal gated on recordResult success).
- Card art audit: all 60 creature + 19 gold printings verified
  structurally (mapping exists, file exists, gold != base) and
  visually (labeled contact sheets): every image depicts the correct
  creature, including legacy IDs (terrakion=Standing-Stone Warden,
  heatran=Storm Ogre Elder, rayquaza=Plague Pheasant Alpha) and corrected Ascended
  Venusaur/Lizardman Shaman/Gengar forms. No broken/wrong mappings found.
  Known illustration flaws from earlier passes remain (Bone Knight
  shark-like, Frenzied Strider surfboard, Oricorio swan neck, etc.) — not
  mapping bugs. Fixed: Special Reagent rendering (see above).
- Starters weakened: Lizardman Shaman/Greater Dragon/Lucario only (Gardevoir cards
  stay in pool/boosters, no longer a starter); Ascended x2, supporting ex
  x1, trimmed draw/search, no gold. Legal 60s, deck codes unchanged
  format (old codes still import; owned-copy shortfalls flagged).

## Duelist/Reagent base art (2026-12-26 edit)
- User: "create some art for our duelist cards, and cards like Jet
  Reagent — put base art for all our cards, like we did our creature."
- Source: 38 original generated PNGs supplied at
  `workspace/mega-card-clubs-art/duelists-reagent/<Card Name>.png`
  (1600x1600; 6 Patrons, 12 Items, 5 Gears, 4 Groundss,
  Jet/Luminous/Mist Special Reagent, 8 Basic Reagent). Visually audited
  via labeled contact sheets: each depicts its card, no baked-in text.
- Treatment identical to creature defaults: downscaled to 768px WebP
  (q82) under `client/src/assets/duelists-reagent/<card-id>.webp`,
  mapped in `client/src/default-art.ts` DEFAULT_ART. Full-bleed 7:5
  art window via existing CardFace/CreatureArt paths; Art Studio
  uploads still override, removal reverts to built-in. Attached
  Reagent on board tiles stays as type pips (ReagentPip unchanged).
- Coverage: 60 creature + 19 gold chases + 38 Duelist/Reagent = all
  117 printings have generated default art; Art Studio missing = 0.
- Preserved: story state/save (no reset re-trigger), decks, custom
  art, rules, overworld. No server/schema changes.

## Playtest notes fix pass (2026-12-26 edit)
- User playtest notes (verbatim themes): Professor taught wrong first-turn
  rules and the tutorial let Drake attack turn one; Tide Ray's Call
  for Family auto-benched random Basics; Prize reveal leaked the
  opponent's Prize cards; Fern's booster pack never visibly landed and
  packs need their own tab (buy later); Skyler stayed locked in the club
  menu until exiting to town; add currency from selling cards (Common 1,
  Uncommon 2 proposed by user; Rare 6 / Ultra Rare 30 / Gilded Chase 150 /
  pack 60 / win coins Milo 5, Fern 15, Skyler 40 proposed by Koda and
  approved), sell only copies beyond 4, win rewards once per full 24h.
- First-turn rules verified against current-rule summaries (2026-12-26):
  first player draws, but cannot attack or play a Patron on turn one;
  neither player evolves on their own first turn unless card text says
  so; second player may attack/play a Patron on their first turn.
  Sources (verbatim URLs):
  - https://cardboardalpha.com/articles/how-to-play-creature-cards-the-rules-step-by-step
  - https://getzukan.com/academy/guides/creature-card-rules-first-turn
  Engine fixed: first player now draws (was incorrectly no-draw);
  tutorial re-scripted with the player going FIRST so turn one teaches
  the restrictions live (draw Dragon, can't evolve/attack/Patron,
  attach + End turn; Professor attacks on his first turn as second
  player; evolve + KO + Prize on player's second turn). Lab/Help/setup
  text corrected everywhere.
- Search choice audit: every player search now picks — Call for Family
  (Tide Ray/Storm Ogre), Stablehand's Mash, Soul Vessel, Gather
  Strength, Summoning Jutsu (sequential up-to-N picker, deck copies
  respected, choose fewer/none allowed), Resurrection Scroll / Dragnet of the Docks /
  Reagent Pouch (discard picks), Ruler's Roar (which Basic Reagent
  from top 4, or decline). Already-picker searches kept (Ultra/Nest/
  Adventurers' Guild Roster/Master Aldric/Quartermaster Blythe/Quick Search/Aura Seeker/Last-Ditch Catch/
  groundss/Recon). Explicit picks are respected exactly by the engine
  (no auto-fill, no substitution); AI picks its best. Deck shuffles
  after searches.
- Hidden information: Prize banner/log name only the player's own taken
  Prizes; opponent takes show count + face-down backs (engine state
  stores no opponent Prize card IDs). Search log names opponent's
  searched card only when card text says "reveal it" (Summoning Crystal, Master Aldric,
  Adventurers' Guild Roster, Quartermaster Blythe, Aura Seeker, Last-Ditch Catch, Summoning Jutsu,
  Gather Strength) or it lands on the Bench (public); Quick Search,
  Soul Vessel, The Dueling Pit of Warhaven, Shinobi Blade, Recon Directive stay
  private (count only). Discard recovery named (discard is public).
  Draw/mulligan logs were already count-only.
- Packs inventory + currency (migration 0008: `currency`,
  `unopened_packs` on saves; reward cooldown timestamps in flags):
  ALL pack rewards (Fern/Skyler/Milo wins, Granny gift, purchases) land
  unopened in the new My Packs screen (quick menu, Card Center, club,
  shop, Collection) with "Booster pack added to your Packs"
  notification; opening consumes exactly one, server-rolled 10 cards
  (server/src/card-economy.ts snapshot of rarities/pools from cards.ts —
  regenerate when the pool changes). Buy pack = 60 Club Coins, the only
  thing coins buy. Sell in Collection: per-card stepper + bulk
  sell-all-extras with preview/confirm; only copies beyond 4 of a
  printing, never copies the active deck uses (Basic Reagent protection),
  server-validated values/counts, no negative balances.
- Win rewards: pack + coins (Milo 5 / Fern 15 / Skyler 40) at most once
  per opponent per full 24h (server clock, flags reward<Opponent>Until);
  rematches inside cooldown playable and count as wins, reward timer
  shown in club menu, shop, Milo dialogue, and game-over panel. Milo's
  old 5-minute rematch lock removed.
- Skyler unlock refresh: recordResult returns the save and the client
  writes it straight into the query cache, so the club menu unlocks
  Skyler in place; game-over panel shows the granted pack/coins (or
  cooldown) before leaving the battle. Fern's pack now visibly lands in
  My Packs. Existing saves: currency/packs start at 0 (old instant-open
  packs were already in the collection, so no retroactive grant);
  story state, collection, decks, codes, presets, custom art untouched.

## Supabase backend integration (2026-12-27 edit)
- User: "can you integrate Supabase for the backend to better manage the assets and loading?" Project `xnphtnhtudwygzyuzjwq` (Rusty's), schema applied by Rusty from `~/workspace/mega-card-clubs-supabase/schema.sql`, art uploaded by parent (234 files verified live).
- Config in `client/src/supabase.ts`: project URL + publishable key only (public by design, RLS is the boundary; no secret/service key in client). Tiny fetch client instead of supabase-js to keep ~100 KB out of the initial bundle.
- Art: public `card-art` bucket, `v1/full/<slug>.webp` (768px) + `v1/thumb/<slug>.webp` (320px), manifest table `card_art` (117 rows, public read) fetched once on boot (3s timeout) so future art versions ship via table update. Game card IDs map to slugified names with 17 aliases (terrakion→stonjourner, heatran→electivire, rayquaza→fezandipiti-ex, ogerpon-ex→teal-mask-ogerpon-ex, boss-orders→bosss-orders, lillie→lillies-determination, buddy-poffin→buddy-buddy-poffin, basic reagents→basic-*-reagent, gold variants likewise); all 117 printings map, none unmapped. Thumbs for grid/hand/board/selection, full for detail/reveal/editor. Bundled art kept as per-image `onerror` fallback + circuit breaker (3 CDN failures = bundled for the session); custom Art Studio uploads override both. Lazy-load + async decode unchanged. Bundle: JS 634 KB + CSS 36 KB initial; 22 MB bundled art files are only fetched on CDN failure now (kept for offline/paused-project play, so total deploy size is unchanged).
- Auth + cloud save: silent anonymous sign-in on boot (session persisted in localStorage, refresh-token rotation, 3s timeouts, no boot blocking). Local artifact save stays canonical/offline-first; debounced (2.5s) upsert of the save blob to `saves` (coins/medals extracted), profile name/character mirrored. Boot reconciliation by canonical hash + last-synced hash: no cloud row → upload local (Rusty's first sync uploads his current save); only local changed → upload; cloud changed / both changed / cloud-only → conflict prompt (never silent overwrite), restore via new `importSave` server action. Sync status in Help + house profile; optional email link via Auth `PUT /user` in Help (same user id, save carries over; guest-account browser-data warning shown).
- Custom art: uploads/framing/removals in Art Studio back up fire-and-forget to private `user-art` bucket (`<user_id>/<card_id>.<ext>`) + `custom_art` rows; boot reconcile uploads local-only art and restores cloud-only art via signed URLs into local storage. Local uploads keep working if cloud fails.
- Failure mode: any Supabase error/paused project = offline status line in Help/house only, no town/battle banners, game boots and plays fully locally.
- Verified live 2026-12-27: manifest 117 rows via publishable key; public art HEAD 200 (sampled full/thumb + all alias slugs); anonymous signup creates user + profile row (trigger); saves upsert/delete under RLS; custom-art upload → row → signed URL → byte-identical download → cleanup. Audit probe (egress lockdown): CDN blocked → bundled fallback rendered, no broken images/console errors, Help shows offline status. Cache note: objects store cacheControl metadata but the gateway still serves `Cache-Control: private, no-cache` with ETag (revalidation works; versioned paths keep correctness) — 234-object cache-fix pass completed, header unchanged.
- Repo export: source backup at `~/workspace/mega-card-clubs-repo/` (no art binaries, no secrets; manifest + schema included).

## Fern reward repair (2026-12-27 edit)
- Report: beat Fern, dialogue said pack was in Packs, but coins stayed 5 (Milo only), no pack to open. Evidence copy of owner save: member_wins 0, total_wins 1, currency 5, unopened_packs 0, no rewardMemberUntil flag — the Fern result was never recorded at all (not a cooldown denial; Skyler also still locked). Root cause class: win dialogue promised the pack unconditionally before server confirmation, and recordResult was fire-and-forget with no retry/persistence, so a failed/lost recording vanished silently; a stale cloud restore could also revert recorded progress.
- Fix: pending duel result persisted in localStorage before sending, retried on load/interval/panel button with a stable resultId; server recordResult is idempotent per resultId (outcome stored in flags) and grants coins+pack+cooldown in one write, cooldown only on payment. Win dialogue/pack message show only after server confirmation; failure shows an in-panel error + retry. Cloud sync: local-ahead-of-cloud auto-uploads instead of prompting to revert, Keep-this-device is the primary conflict choice, and importSave refuses win-regressing restores. Milo/Skyler share the recordResult path; Granny Bea's claimGift was already atomic with post-success messaging.
- Make-whole: migration 0009 credits the owner save exactly once (signature-gated: owner, member_wins 0, total_wins >= 1, no Fern cooldown/repair flag): member_wins +1, total_wins +1, +15 coins (5→20), +1 unopened pack, Fern cooldown from repair time, fernRewardRepairV1 flag; client shows a one-time notice. Verified against the evidence DB copy (applied once, re-run no-op).

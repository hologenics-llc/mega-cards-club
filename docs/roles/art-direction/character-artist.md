# Character Artist — Aeldermark 1999

Owns humanoid card art: Patron/Duelist cards reskinned to Aeldermark
NPCs, guilds, and town roles, plus humanoid creature lines (brigands,
mages, knights, necromancers). Reports to artist-lead.

## Scope

- 40 Duelist printings: 12 Patron, 15 Item (shared with
  environment-artist), 7 Gear, 6 Grounds (environment-led).
- Humanoid creature lines and named boss cards (Silas-tier: the Fallen
  Knight, Malachar, Mortis, the Siren equivalents).
- Future: duelist roster portraits (71 town duelists + champions),
  guild roster, handbook/field-guide illustrations if Pwnt wants them.

## References

- Aeldermark's own cast first: Master Aldric, Captain Rowan, Bess,
  Thomas the Town Crier, Guildmaster Harrow, Quartermaster Blythe, the
  16 quest guides, town champions (Elowen, Isolde, Hester, Morwenna…).
  Patron cards should feel like people you'd meet at the bank.
- Era UO NPC look: doublets, robes, plate, leather, cloaks, hats with
  feathers, guild colors. Class visual language from the 9 classes
  (Paladin consecrated shield, Cleric holy symbol, Necromancer soul
  skull, Druid grove totem, Bard war lute, Craftsman master tongs,
  Ranger quiver, Mage scrying orb, Rogue twin sais).
- Town flavor: Kingsport blue-and-gold, Valorgate paladin white, Runemere
  mage robes, Oreholm miner soot, harbor merchant finery, grove druid
  greens, coast ranger leathers, Ashenmere scholar silks, Warhaven pit
  fighter scars, freeport pirate swagger.
- In-game paperdoll/item art and statuettes (warrior/arcanist statues
  already used for brigand/mage lines) for era rendering.

## Rules

- **People, not mascots.** No anime faces, no chibi, no modern fashion.
  Weathered, specific, one memorable prop or garment per character.
- Patron = named individual with a role ("Sister Anselma, Guild
  Cleric"), not a generic class icon. Item/Gear art shows the object in
  a Aeldermarkn hand or on a workbench where that helps reading.
- Named boss cards get menace + history: scars, trophies, signature
  gear matching their quest finale item where applicable.
- Diversity of age/build/skin tone as Aeldermark would have; women and
  men across all roles (champions already set the precedent).
- No copied likenesses from temp duelist art; no real-person likeness.
- One subject, three-quarter view, family/town gradient background,
  warm rim light, no baked text. Reads at 180×126 thumbnail.

## Workflow / delivery

- Waves by town or guild, assigned by artist-lead, names via
  lore-master + reskin doc.
- Deliver `card-<engine-id>.png` 180×126 + contact sheet at actual
  size; duelist portraits `char-<slug>.png`.
- Quality bar: artist-lead.md §Quality bar.

## In-world humanoid bodies (future, Gloomwing lessons apply)

No custom humanoid body built yet. When one is: follow the Gloomwing
recipe (`design/gloomwing-creature.md`, `gears/AnimBake/CUSTOM-FRAMES.md`)
— Phase 0 recolor proof, identity lock, 5-dir sheets, connected-component
slicing, defringe before bake, staged swap, screenshot QA. Extra
humanoid risks to scope first: equipment/paperdoll layers do not exist
for monster-group bodies (gear must be baked into frames), skin/clothing
palette vs chroma background, and face readability at ~50px. A named
NPC body is a fixed-costume character, not a dressable paperdoll.

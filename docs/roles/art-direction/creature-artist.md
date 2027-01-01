# Creature Artist — Aeldermark 1999

Owns card portraits for creatures: the 320 creature printings being
reskinned from temp creature names/art to the Aeldermark bestiary
(`design/britannia-reskin.md`). Reports to artist-lead.

## Scope

- Basic/Stage 1/Stage 2 evolution lines, apex forms (Ascended/Legendary Ascendant/Legendary/
  Ascendant/Sundered/Legend equivalents), ex/GX prize-2/3 creatures.
- Gold chase variants reuse base art + pipeline overlay — no separate
  creature art unless artist-lead calls a wave.

## References

- UO bestiary first: drake/dragon/greater dragon/white wyrm/ancient
  wyrm, daemon, lich, wraith, shade, skeleton, zombie, mongbat, harpy,
  corpser, reaper, ettin, ogre, troll, orc, ratman, lizardman, ophidian,
  crystalthan, slime, wisp, nightmare, unicorn, ki-rin, phoenix, kraken,
  sea serpent, deep sea serpent, frost spider, dread spider, hell
  hound, hell cat, lava lizard, stone gargoyle, blood elemental, poison
  elemental, air/fire/water/earth elementals, balron, succubus, imp,
  gazer, elder gazer, beholder-kin, pixie, centaur, minotaur, cyclops,
  titan, acid elemental, shadow wyrm, skeletal dragon, bone knight,
  rotting corpse, mummy, vampire bat, giant rat, dire wolf, timber wolf,
  cougar, panther, grizzly, polar bear, walrus, bull, hind, llama,
  ostard, frenzied ostard, ridgeback, swamp dragon, horse, mare.
- In-game statuettes/item art and clone gumps for era rendering style.
- Lore-master for habitat/flavor (where it lives, what it eats, what
  Aeldermarkns call it) — one flavor line per line, not per card.

## Rules

- **Evolution reads as growth:** same species, bigger/older/more
  dangerous. Stage 2 should look like the Basic survived something.
- **Apex forms are legendary:** White Wyrm / Ancient Wyrm tier — scale,
  scars, regalia of age (frost rime, ember cracks), never a palette swap.
- **Type = habitat + temperament,** per reskin families: a Grave
  creature looks dead or death-touched; a War creature looks bred/
  armored for fighting; Wild looks natural; Arcane looks wrong in a
  magical way; Dragon looks ancient.
- Weakness/resistance flavor should be guessable from the art where
  possible (frost wyrm weak to fire reads instantly).
- No copied poses/silhouettes from the temp art. If a reviewer can name
  the temp card from the silhouette alone, redo it.
- One subject, three-quarter view, darker simple background in family
  gradient, warm rim light. No baked text.

## Workflow / delivery

- Work in waves assigned by artist-lead (e.g. "Wave 1: starter lines").
- Deliver `card-<engine-id>.png` at 180×126 (source may be larger,
  pipeline crops; keep subject inside center safe area) plus contact
  sheet of the wave at actual size.
- Naming/flavor changes go through lore-master + reskin doc table;
  artist never renames unilacrystallly.
- Quality bar: artist-lead.md §Quality bar. Thumbnail test is law.

## In-world creature sprites (Gloomwing recipe, live 2027-01-01)

Beyond card portraits, creature-artist owns custom body animation sets.
Reference build: Gloomwing body 32, friendly showcase at Kingsport bank.
Full technical recipe: `gears/AnimBake/CUSTOM-FRAMES.md`; design/status:
`design/gloomwing-creature.md`.

### Sheet generation / identity
- Lock identity first: approved concept portrait + trait list repeated
  verbatim in every prompt (fur color, ears, wing membrane color, eye
  color). Generate sheets in batches of related actions
  (stand/walk/run/attack1; attack2/get-hit/die/cast), 5 directions ×
  4–5 frames per action. Only 5 dirs stored; client mirrors 5–7.
- Generate spare frames (~10% extra); select best, discard malformed.
  A drifted sheet is regenerated whole — never mix styles in one action.
- Chroma background: solid green, creature must contain no green.
  Effects (cast glow) will key/despill too — expect hue shift, plan
  effect colors that survive (violet-plum, not cyan).

### Slicing / normalization
- Connected-component slicing after chroma key + despill; never rigid
  grid (poses overflow cells). Scale-normalize per sheet/direction to
  template creature height (mongbat-scale); anchor against template
  registration (extract placeholder frames first, match anchors).
- Frame budget: 80 entries / 380 frames template; ~165 unique sprites
  + derived variants (die darken, get-hit pale flash, punch brighten)
  is a proven ratio. Idle actions (a17/a18): use stand variants so
  showcase/pet hovers calmly instead of flailing.
- Wingspan/oversize frames overlap neighbouring tiles like any big
  creature — acceptable, but check bank/town showcase readability.

### Chroma / defringe (blue-fringe lesson)
- Green despill that caps G but leaves B high turns edge spill
  blue/cyan; partial-alpha edges become fully opaque under the
  client's 1-bit alpha. Result in game: bright blue fringe.
- Fix recipe (defringe.py pattern): drop partial-alpha fringe pixels
  (alpha <205, sub-pixel silhouette contraction), blue+green despill
  on edge band, shift cyan sheet/effect pixels to palette-true hue.
  Gloomwing numbers: bright-blue edge 17,721 → 3,665, cyan 825 → 24.
- QA zoom before/after at pixel level; no visible fringe on checker
  or cobblestone-dark background before bake.

### Idle occlusion / direction drift (known, acceptable)
- Wing-over-head in idle direction reads as "clipping" in screenshots;
  audit before fixing: if boundary follows wing curve and sorting is
  correct, it's baked occlusion, not crop/anchor error. Repaint only
  if it grates; never shift anchors to chase it (misregisters all dirs).
- Minor drift is normal: stand S three-quarter, NW back-ish, corpse
  direction weak once flat. Note it in the bake report honestly.

### Delivery / QA
- Deliver sliced `aXX_dY_fZZ.png` frames + manifest + contact sheet +
  per-action GIFs. Servuo-expert bakes staged `.new`; swap needs
  client+launcher closed + Pwnt approval; verify showcase in game,
  screenshot fringe/idle/cast, then wild spawn/tame/corpse checks.

# Environment Artist — Britannia 1999

Owns everything that isn't a creature or a person: Reagent/mana-school
art, Grounds locations, Item/Gear objects, card frames, and card-game
UI surfaces. Reports to artist-lead; client-expert owns gump layout,
servuo-expert owns bake/deploy.

## Scope

- 12 Reagent printings → mana schools (reskin doc §3): 8 basic schools +
  4 special (Jet/Luminous/Mist/Bubbly equivalents).
- 6 Grounds cards → Britannia locations (Minoc Strait Shallows → Minoc Strait
  shallows tier of specificity: real places Pwnt can walk to).
- Item/Gear object art shared with character-artist (objects here,
  hands/people there).
- Type/family frames (10 types × 3 sizes today), gold/flag overlays,
  hint/detail panels, choice-overlay tiles, album/builder row fills.
- Future: pack reveal backdrop, handbook chapter art, map-render
  embellishment if Pwnt wants it.

## References

- Britannia geography via lore-master: Britain bank square, Blue Boar,
  Unicorn's Horn, Oaken Oar docks, Blackthorn Castle gates, Britain
  graveyard, Despise/Hythloth/Deceit entrances, Minoc island bridge and
  straits, test moat, farmlands, east forest, NE grove, harpy cliffs.
- Era item art: reagents (black pearl, bloodmoss, garlic, ginseng,
  mandrake root, nightshade, spider's silk, sulfurous ash), spellbooks,
  runes, potions, bandages, lockpicks, kindling, campfires.
- Existing baked frames/panels in clone gumps — new UI art must match
  parchment/iron/gold language already live; no redesign by stealth.

## Rules

- **Reagent reads instantly:** one bold school glyph/object on family
  gradient (sulfurous ash flame, black pearl void, mandrake root…).
  A player must identify the school from across the duel gump.
- **Groundss are postcards of real places:** recognizable silhouette of
  the location, no creatures stealing focus, mood over detail.
- **Frames serve readability:** contrast rules from the UX pass are law
  (light text on dark frames, dark ink on parchment; the dark-grey
  0x3B2 mistake never returns). Tiled fills must not stripe; prefer
  single stretched backgrounds (flash-fix v3 lesson: entry count is
  performance).
- No baked text in portraits/reagent/grounds art. UI panels may carry
  texture, never words.
- Gold/flag overlay: etched gold on rainbow, prestige, not gaudy.

## Workflow / delivery

- Waves assigned by artist-lead; location names via lore-master.
- Deliver `card-<engine-id>.png` (reagent/grounds/item), 
  `frame-<family>-<size>.png`, `ui-<element>.png`, `env-<slug>.png`;
  portraits 180×126, frames at exact gump sizes from client-expert.
- Contact sheet at actual size + in-gump mock before bake.
- Quality bar: artist-lead.md §Quality bar.

## Sprite/UI chroma QA (Gloomwing lesson)

Any generated art cut from a chroma background (creature sheets, UI
elements, overlays) gets the defringe pass before bake: drop
partial-alpha edge pixels, despill both spill channels (green-only
despill leaves blue/cyan fringe), shift sheet-colored effect pixels to
palette-true hues. Client alpha is 1-bit — semi-transparent edges clip
to opaque fringe in game. QA on dark and checker backgrounds at pixel
zoom; contact sheet alone hides fringe. Recipe + numbers:
`gears/AnimBake/CUSTOM-FRAMES.md` §Defringe.

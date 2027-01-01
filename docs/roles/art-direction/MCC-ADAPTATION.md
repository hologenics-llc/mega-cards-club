# Artist skill pack — Creatures of Aeldermark adaptation & conflict register

Installed 2027-01-01 from `artist-skill-mds.zip`. The four pack files in
this folder are copied **verbatim**:

- [artist-lead.md](artist-lead.md)
- [creature-artist.md](creature-artist.md)
- [character-artist.md](character-artist.md)
- [environment-artist.md](environment-artist.md)
- [README.md](README.md) — the pack's own index

## Scope warning (read first)

The pack was written for **Aeldermark 1999**, Rusty's private 1999-era
Ultima Online / ServUO shard and its card-game reskin (original Aeldermark
creatures/characters/places replacing temporary creature-themed imports).
It is **not** a Creatures of Aeldermark style bible. Its transferable craft —
silhouette-first, thumbnail test, identity lock, wave planning, contact
sheets at actual size, evolution-reads-as-growth, defringe/chroma QA,
one subject / simple darker background / warm rim light, no baked text —
is adopted into the MCC playbooks below. Its Aeldermark-specific style,
names, counts, and ServUO bake pipeline apply **only** when the task is
explicitly Aeldermark/ServUO work.

## Mapping to Aria's team

| Pack role | MCC owner | MCC playbook |
|---|---|---|
| Artist lead | **Aria** | [../ART_DIRECTOR.md](../ART_DIRECTOR.md) |
| Creature artist | **Tessa** (card-adjacent/creature portraits, gold chase support) | [../ART_TESSA.md](../ART_TESSA.md) |
| Character artist | **Nina** (players/NPCs, animation) | [../ART_NINA.md](../ART_NINA.md) |
| Environment artist — buildings/places | **Lila** | [../ART_LILA.md](../ART_LILA.md) |
| Environment artist — props/items/terrain | **Mina** | [../ART_MINA.md](../ART_MINA.md) |
| Environment artist — interiors/UI surfaces | **Rosa** | [../ART_ROSA.md](../ART_ROSA.md) |

Specialization remains a default assignment, not a silo (existing rule).

## Locked MCC decisions the pack does NOT override

Flagged conflicts — pack text loses to these in Creatures of Aeldermark work
until Rusty explicitly changes them:

1. **Original art only** — agrees in spirit, different reason: MCC is a
   shareable fan game (no official scans/sprites/logos/TCGplayer pulls,
   paraphrased text, Portrait Studio uploads per-player only). The pack's
   "never copy source-creature silhouettes / reject anything that looks like the
   temp import" is a Aeldermark reskin rule; MCC creatures are
   creature-themed originals and Ascended-form accuracy is required.
2. **Style** — pack: 1999 UO painterly, muted parchment-and-iron, no
   anime/cel/mobile gloss, no chibi. MCC locked: vibrant saturated
   storybook creature-city, painterly card originals, gold/rainbow chase,
   chibi Blender characters. Do not mute MCC art toward Aeldermark.
3. **Non-festive default / seasonal flag** — pack is silent; MCC rule
   stands (wreaths/festoons/red-green only behind the season flag).
4. **Classic 2D default (ServUO iso)** — MCC town view default and the
   ServUO shard's isometric presentation are separate locked choices;
   pack sprite/gump guidance does not change either default.
5. **Blender sprites pipeline** — MCC buildings/characters/props are
   Blender-rendered iso sprites on immutable Supabase CDN prefixes
   (Cycles CPU, 2:1 dimetric ortho camera, depth slices, door-front
   zone, open-door crossfade). The pack's CardArtBake UOP/MUL, gump IDs
   49000–49986, 180×126 portraits, `[cardart on`, AnimBake body slots,
   and client-closed swaps are ServUO-only and must not be applied to
   MCC assets, IDs, or deploys.
6. **Flush face decals** — MCC characters: blush/eyes/mouth are
   zero-thickness decals conforming to a normal round face, flush
   pockets, no nose bump (Rusty, Dec 31). Pack's "people, not mascots /
   no chibi / weathered" character rule does not override this in MCC;
   it governs Aeldermark humanoid portraits only.
7. **People/places/counts** — pack references (Pwnt, lead-vesper,
   lore-master, servuo/client experts, Aeldermark cast/towns, 320
   creature / 40 Ally printings, 71 duelists, Gloomwing body 32,
   `~/workspace/britannia-1999/...` paths) are Aeldermark facts, not MCC
   roster, staffing, or file locations. MCC equivalents: Rusty, Aria,
   Iris (names/flavor), Silas (backend), Lena (placement), Quinn (QA).
8. **Naming** — pack `card-<engine-id>.png` stable-ID principle is
   adopted (never shift IDs); the literal Aeldermark filenames, frame/UI
   naming, and "gold is overlay, never new art" do not replace MCC CDN
   versioning (`card-art/v<N>/`, `town-v<N>/`, `chars-v<N>/`, …) or the
   approved gold/rainbow chase printings. Special-pack art-lock remains
   Rusty's parked open question.

## What IS adopted into MCC playbooks

- Silhouette first; thumbnail/actual-size test is law; contact sheet
  next to approved pieces before integration.
- Identity lock before a set/sheet: approved concept + written trait
  list repeated verbatim; drift = regenerate the sheet/piece, don't
  patch frames. (MCC form: Mega traits, palette, hair/outfit traits.)
- Wave planning: coherent slices (one line / one town / one school),
  name/flavor sign-off before art, one-line source/reference note.
- Evolution/apex reads as growth and grandeur, not recolor; type reads
  from habitat/temperament; weakness flavor guessable where possible.
- One memorable prop/garment per character; named individual over
  generic icon; diversity of age/build/skin tone across roles.
- Reagent/item/place art reads instantly; frames/UI serve readability
  and contrast; no baked text in portrait/energy/stadium art.
- Chroma/defringe QA for any cut-out generated art: drop partial-alpha
  fringe, despill both spill channels, check on dark + checker at
  pixel zoom. (MCC alpha is not 1-bit; the fringe lesson still holds.)
- Source art is never only the baked/shipped copy; masters + scripts
  stay in the workspace, shipped sprites are derived.

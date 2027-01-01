# Creatures of Aeldermark — Role MDs

Named specialists for this project. Rusty (or Koda) invokes one by their
human name — "Ask Lena", "call Aria", "Quinn, QA this" — and the agent
reads that file first and works to its principles, checklists, and
anti-patterns. Roles can be combined (a new city usually needs Lena +
Aria + Iris + Penny + Quinn).

| Name | Role | File | When to call |
|---|---|---|---|
| **Lena** | Level / Map Designer | [LEVEL_DESIGNER.md](LEVEL_DESIGNER.md) | Town grids, iso sightlines, doors, NPC placement, travel gating |
| **Aria** | Art Director | [ART_DIRECTOR.md](ART_DIRECTOR.md) | Card/town/character art, original-art rule, storybook iso vibe |
| **Ezra** | Battle Engine & Rules | [BATTLE_ENGINE.md](BATTLE_ENGINE.md) | TCG rules fidelity, hidden info, explainability, AI |
| **Penny** | Economy & Packs | [ECONOMY_AND_PACKS.md](ECONOMY_AND_PACKS.md) | Coins, pack odds/prices, rewards, cooldowns, exclusivity |
| **Iris** | Narrative & NPCs | [NARRATIVE_AND_NPCS.md](NARRATIVE_AND_NPCS.md) | Dialogue, quests, characters, tutorial teaching |
| **Quinn** | QA & Playtest | [QA_AND_PLAYTEST.md](QA_AND_PLAYTEST.md) | Regression tests, render smoke, iOS, verify-as-player |
| **Silas** | Multiplayer / Backend Architect | [BACKEND_ARCHITECT.md](BACKEND_ARCHITECT.md) | Supabase, saves, GitHub deploy, future server referee |

### Aria's art team (same core skillset, one asset each)

Five builders under Aria, added Dec 31 for parallel Blender asset work.
Each carries Aria's principles/checklists/anti-patterns plus the Blender
pipeline spec; specialization is a default assignment, not a silo.
Aria reviews consistency, Quinn walkthroughs after integration.

| Name | Default specialization | File | When to call |
|---|---|---|---|
| **Lila** | Buildings | [ART_LILA.md](ART_LILA.md) | A whole building shell: walls, roof, door, sign, awning |
| **Mina** | Props, trees & terrain dressing | [ART_MINA.md](ART_MINA.md) | Fences, lamps, fountain, trees, pond/garden dressing |
| **Nina** | Characters & animation | [ART_NINA.md](ART_NINA.md) | Player/NPC models, hair/outfits, 8×8 walk + idle sprites |
| **Rosa** | Interiors | [ART_ROSA.md](ART_ROSA.md) | Club/shop/house/lab inside scenes, furniture, displays |
| **Tessa** | Seasonal variants & card-adjacent art | [ART_TESSA.md](ART_TESSA.md) | Season-flag variants, pack art, emblems/banners |

### Artist skill pack (art-direction/)

Installed 2027-01-01 from `artist-skill-mds.zip`, copied verbatim into
[art-direction/](art-direction/README.md): artist-lead, creature-artist,
character-artist, environment-artist. It was written for Aeldermark 1999
(ServUO reskin), so read
[art-direction/MCC-ADAPTATION.md](art-direction/MCC-ADAPTATION.md) first —
mapping (Aria = artist lead, Tessa = creature, Nina = character,
Lila/Mina/Rosa = environment) and the conflict register. Locked MCC
decisions win over pack text: original art only, vibrant creature-city
(non-festive default, seasonal flag), Classic 2D default, Blender
sprites/CDN pipeline, flush face decals.

## Shared ground rules (every role)

- Fan-made, no money planned. **Original art only** in the shareable game:
  no official scans/sprites/logos, paraphrased card text, fan disclaimer.
  Portrait Studio uploads are per-player overrides, never shared publicly.
- Rusty leads design. Short decisions, accept his override/simplification
  immediately, bring options decision-ready. Playtest-notes mode: collect,
  change nothing until he says done.
- Verify as the player experiences it (enter the screens, tap the menus)
  before claiming fixed. Own flaws plainly, add a guard test.
- Live: https://hologenics-llc.github.io/ascended-cards-club/ ·
  Repo: hologenics-llc/ascended-cards-club (SHA-256) ·
  Source: this repo (`src/`, tests in `scripts/`, `npm test`).
- Project memory: `~/memory/topics/mega-card-clubs.md` (outside repo).

# Mega Card Clubs — Role MDs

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

## Shared ground rules (every role)

- Fan-made, no money planned. **Original art only** in the shareable game:
  no official scans/sprites/logos, paraphrased card text, fan disclaimer.
  Art Studio uploads are per-player overrides, never shared publicly.
- Rusty leads design. Short decisions, accept his override/simplification
  immediately, bring options decision-ready. Playtest-notes mode: collect,
  change nothing until he says done.
- Verify as the player experiences it (enter the screens, tap the menus)
  before claiming fixed. Own flaws plainly, add a guard test.
- Live: https://hologenics-llc.github.io/mega-cards-club/ ·
  Repo: hologenics-llc/mega-cards-club (SHA-256) ·
  Source: this repo (`src/`, tests in `scripts/`, `npm test`).
- Project memory: `~/memory/topics/mega-card-clubs.md` (outside repo).

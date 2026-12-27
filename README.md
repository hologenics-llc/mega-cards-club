# Mega Card Clubs

A fan-made web recreation of the Game Boy Color Pokémon Trading Card Game,
played with current Mega Evolution-era cards and modern rules: walkable
Card Club Town, story opening with a Professor tutorial duel, starter decks
(Mega Greninja ex / Mega Charizard X ex / Mega Lucario ex), club duels,
booster packs, a Club Coins economy, deck building with shareable deck
codes, and an Art Studio for uploading your own card art.

Unofficial fan project, not affiliated with or endorsed by Nintendo,
Creatures, GAME FREAK, or The Pokémon Company. No official card scans,
illustrations, sprites, or logos are included; built-in art is original
work generated for this game, and card text is paraphrased.

## Layout

- `client/src/` — React client: `App.tsx` (screens + battle UI),
  `Overworld.tsx` / `Interior.tsx` (walkable town + house), `ArtStudio.tsx`,
  `components.tsx` / `sprites.tsx` / `art.tsx` (rendering),
  `game/cards.ts` (card database) + `game/engine.ts` (rules + AI),
  `supabase.ts` (cloud art / auth / save sync), `default-art.ts` (bundled
  art mapping).
- `server/src/` — typed server actions (`actions.ts`) + Drizzle schema
  (`schema.ts`); per-player saves and custom-art storage.
- `drizzle/` — SQL migrations for the local save database.
- `supabase/` — Supabase schema, setup summary, and the card-art manifest.
- `DATA-PLAN.md` — build history, sources, and design decisions.

## Card art (not in this repo)

The 117 built-in card illustrations (768px full + 320px thumbs, WebP) are
**not** committed here. They live in:

1. The public Supabase Storage bucket `card-art`
   (`v1/full/<slug>.webp`, `v1/thumb/<slug>.webp`) — the game's primary
   art source at runtime, with the manifest in `supabase/art-manifest.json`
   and the `card_art` table.
2. The original workspace art folders (generated PNG masters + WebP
   derivatives) kept outside this repo.

`client/src/default-art.ts` imports bundled copies from
`client/src/assets/` as an offline fallback. To build the full game from
this repo alone, restore that folder (same filenames) from the art
masters, or remove the bundled imports and rely on the Supabase CDN only.
See `client/src/assets/README.md`.

## Backend

Two layers, local-first:

- **Local save (canonical):** server actions + SQLite (`saves`,
  `custom_art` tables). The game is fully playable offline.
- **Supabase (sync + art CDN):** anonymous guest auth, cloud save mirror
  (`saves` JSONB blob, conflict prompt, never silent overwrite), private
  custom-art backup (`user-art` bucket), public card-art bucket. Any
  Supabase failure degrades to local-only play. Config (project URL +
  publishable key, public by design) is in `client/src/supabase.ts`;
  schema and setup are in `supabase/`.

## Build / run

This source is a Muse web artifact (TypeScript space): React client +
typed server actions, built with Bun.

```sh
bun install
bun run typecheck   # client + server
bun run build       # server actions + client bundle
```

Notes:

- `package.json` references `@hatch/space-sdk` from the Muse runtime;
  outside that environment, substitute the SDK package or stub its
  client/server entry points (`createActionClient`, `defineAction`,
  `SafeAreaTopScrim`, build helper in `client/build.mjs`).
- Restore `client/src/assets/` (see above) before building, or the
  bundled-art imports will not resolve.
- No secrets are needed to build or run: the Supabase publishable key in
  `client/src/supabase.ts` is public, and Row Level Security protects
  per-player data. Never commit a Supabase secret/service-role key or
  database password.

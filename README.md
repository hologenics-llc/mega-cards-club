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

## Play

Once GitHub Pages is enabled (see Deploy below), the game runs at
`https://hologenics-llc.github.io/mega-cards-club/` in any modern browser —
no install, no signup. Progress saves in the browser and syncs to a guest
cloud account automatically.

## Local development

Requires Node 20+ (22 recommended).

```sh
npm install
npm run dev        # dev server with hot reload
npm run typecheck  # TypeScript, no emit
npm run build      # typecheck + production build into dist/
npm run preview    # serve the production build locally
```

`dist/` is a fully static site (relative asset paths), so it can be hosted
from any static host or subpath.

## Deploy (GitHub Pages)

`.github/workflows/deploy.yml` builds and deploys on every push to `main`.
One-time setup by the repo owner: **Settings → Pages → Build and deployment
→ Source: GitHub Actions**. After that, pushes deploy automatically; the
workflow can also be run manually from the Actions tab.

## Layout

- `src/App.tsx` — screens, battle UI, cloud-sync reconciliation, Help
  (including save export/import codes).
- `src/Overworld.tsx` / `src/Interior.tsx` — walkable town + house
  (tile-step movement, crisp name/sign overlay, fps chip).
- `src/ArtStudio.tsx` / `src/custom-art.tsx` — per-card art uploads,
  framing, bulk import, art packs.
- `src/game/cards.ts` — card database + decks; `src/game/engine.ts` —
  rules engine + AI; `src/game/card-economy.ts` — rarities, pack pools,
  sell values (regenerate when the card pool changes).
- `src/local-api.ts` — the game's action surface, standalone edition:
  save in `localStorage` (keyed by Supabase user id, guest fallback),
  custom art in IndexedDB. Duel results keep idempotent `resultId`
  semantics and 24h reward cooldowns.
- `src/supabase.ts` — Supabase art CDN, anonymous/email auth, cloud save
  sync, private custom-art backup. Publishable key only; Row Level
  Security is the boundary.
- `src/default-art.ts` — built-in art = Supabase CDN URLs + baked-in
  card-id list (no bundled image binaries in this repo).
- `supabase/` — schema, setup summary, and the card-art manifest.
- `DATA-PLAN.md` — build history, sources, and design decisions.

## Card art

The 162 built-in illustrations (768px full + 320px thumbs, WebP) live in
the public Supabase Storage bucket `card-art`
(`v1/full/<slug>.webp` + `v1/thumb/<slug>.webp` for the original 117,
`v2/full/<slug>.webp` + `v2/thumb/<slug>.webp` for the 40 Tidehaven
printings, `v3/...` for the 5 starters-v2 printings), with the manifest in
`supabase/art-manifest.json` and the `card_art` table. If the CDN is
unreachable, cards render a generated placeholder and the game stays
playable; Art Studio uploads always override built-in art and are stored
per-player (IndexedDB + private cloud backup), never shared.

## Saves & accounts

- Local save is canonical and offline-first; Supabase mirrors it.
- First visit creates a silent anonymous guest account. Linking an email
  (Help → Cloud save) makes the same account recoverable on other devices.
- Moving between builds/browsers: sign in with the linked email, or use
  Help → Export/Import save code.
- Economy validation runs client-side in this standalone build
  (honor-system anti-cheat — fine for single-player; multiplayer will
  need a server referee).

## Backend

Supabase free tier: Postgres (`profiles`/`saves`/`custom_art`/`card_art`
with RLS), Storage (`card-art` public, `user-art` private), Auth
(anonymous + email magic link). Schema and setup: `supabase/`.
Free projects pause after ~1 week of low activity; the game degrades to
local-only play (placeholder art) until the project is restored.

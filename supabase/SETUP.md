# Supabase setup summary

Project: `https://xnphtnhtudwygzyuzjwq.supabase.co` (free tier).
Publishable key is in `client/src/supabase.ts` (public by design).
**Never** commit or share the secret/service-role key or database password.

## What exists

- Tables (see `schema.sql`, applied in the SQL Editor):
  `profiles`, `saves` (one JSONB save blob per player), `custom_art`,
  `card_art` (public-read art manifest, 117 rows). Row Level Security:
  own-row access everywhere except the public manifest.
- Storage buckets:
  - `card-art` (public): `v1/full/<slug>.webp` (768px) +
    `v1/thumb/<slug>.webp` (320px) for all 117 printings; manifest in
    `art-manifest.json`. Versioned paths — art redos upload a new version
    folder and update `card_art`, never overwrite in place.
  - `user-art` (private): `<user_id>/<card_id>.<ext>` Art Studio backups,
    own-folder RLS, served via signed URLs.
- Auth: anonymous sign-in enabled (guest accounts, no signup wall);
  email provider on for optional account linking (`updateUser` keeps the
  same user id and save).

## Client behavior

- Art loads from the `card-art` CDN (thumbs for grids/hand/board, full
  for detail), bundled art is the per-image offline fallback, custom
  uploads override both.
- Local save is canonical; cloud sync is debounced, hash-compared, and
  prompts on conflict instead of silently overwriting.
- Any Supabase failure (offline, free-tier pause after ~1 week idle,
  quota) = local-only play with an offline status line in Help.

## Recreating from scratch

1. Create a Supabase project; enable Data API, auto-grant, and auto-RLS.
2. Run `schema.sql` in the SQL Editor.
3. Authentication → Providers → enable Anonymous (and Email).
4. Upload art derivatives to `card-art/v1/{full,thumb}/` with the secret
   key from a local script only, then upsert `card_art` rows from
   `art-manifest.json`.
5. Put the project URL + publishable key in `client/src/supabase.ts`.

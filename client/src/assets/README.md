# Bundled card art (not committed)

`client/src/default-art.ts` imports WebP illustrations from this folder
(`lucario-deck/`, `roster/`, `gold/`, `trainers-energy/`, and `thumbs/`
variants) as the offline fallback for the Supabase `card-art` CDN.

The binaries are intentionally excluded from git: they live in the public
Supabase bucket (`v1/full|thumb/<slug>.webp`, see
`supabase/art-manifest.json`) and in the workspace art-master folders.
Restore this folder with the same filenames to build the full game, or
drop the bundled imports and serve art from the CDN only.

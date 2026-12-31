# Mega Card Clubs — Agent Guide

Fan-made Pokémon TCG GBC recreation with current cards. Live:
https://hologenics-llc.github.io/mega-cards-club/

## Roles
Specialist role MDs live in [`docs/roles/`](docs/roles/README.md).
When Rusty invokes one by human name, read that file first and work to it:
**Lena** (Level Designer), **Aria** (Art Director), **Ezra** (Battle
Engine), **Penny** (Economy & Packs), **Iris** (Narrative & NPCs),
**Quinn** (QA & Playtest), **Silas** (Backend Architect).
Aria's art team (same core skillset, one Blender asset each, Aria
reviews consistency, Quinn walkthroughs after integration):
**Lila** (buildings), **Mina** (props/trees/terrain), **Nina**
(characters/animation), **Rosa** (interiors), **Tessa** (seasonal
variants/card-adjacent art) — `docs/roles/ART_<NAME>.md`.

## Ground rules
- Original art only, paraphrased card text, fan disclaimer. Art Studio
  uploads are per-player, never publicly served.
- Rusty leads design; accept overrides immediately; playtest-notes mode
  = collect, change nothing until he says done.
- Verify as the player experiences it before claiming fixed; add a
  regression test for every bug class. `npm test` + typecheck + build
  before deploy; verify live bundle hash after push.
- Secrets never in repo/chat. Supabase secret key lives in Secure Vault.
- Repo is SHA-256; deploy workflow downloads tarball (no checkout).
  Muse cannot push `.github/workflows` — Rusty commits those.

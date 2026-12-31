# Iso town layout notes (2026-12-31 overhaul)

Research takeaways (iso town design guides + Rusty playtest):
- Tall/landmark buildings at back (north), low/open foreground (south) so roofs never hide streets, doors, NPCs.
- Doors only on camera-visible faces (south), centered, with clear apron: path tile, mat, lanterns, sign above door, no trees/props in door column or 1 tile either side.
- Central plaza as outdoor room: buildings frame it, sightlines from plaza to every main entrance, NPCs on plaza/paths where name tags read.
- Spacing: >=2 open tiles between buildings; streets 2 tiles; door aprons 3 wide.
- Border = short fence/hedge, not tree wall. Interior trees sparse, only in gaps/corners, never south of doors/NPCs (canopy occludes).
- Lushness from low decor: flower beds, bushes, lamps, benches, fountain — below character height.
- One grid for classic + iso; saved position falls back to plaza/house front if tile became blocked.

New Card Club Town: north row Lab/Club/Center, mid-west House, mid-east Shop,
central plaza, main street east to Tidehaven, south street, pond SW-center,
fenced garden SE-center, fence border.

## Quinn walkthrough Dec 31 (blockers -> Lena fixes -> re-walk clean)
Quinn blockers: lamp on south street + mailbox/crate in west lane +
house sign sealed route home; 9 solid props + 3 signs on path tiles;
pond/garden north fences chopped south street; duplicate building
signs stacked; unreachable grass pockets; door entry teleported and
door painted over character at threshold.
Lena fixes: all props/signs off path tiles (verges; wall-base visuals
moved to street-prop painter so visual=collision), south street
continuous, building signs removed (facade plaque only), side yards
fenced, door walk-in/out transition with fade + depth override.
Quinn re-walk: automated in scripts/test-iso-town.mjs — all walkable
reachable, 2 disjoint routes to every door, streets continuous.

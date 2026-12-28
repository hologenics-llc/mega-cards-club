// Built-in default artwork, standalone edition: the 255 original
// illustrations live in the public Supabase `card-art` bucket
// (768px full + 320px thumb WebP) and load from the CDN. There are
// no bundled copies in this build — if the CDN is unreachable the
// card renders a generated placeholder (see ArtImage) and the game
// stays fully playable; custom Art Studio uploads always override.
//
// The card-id list below is baked in so "has built-in art" checks
// work before/without the manifest fetch; supabase.ts still fetches
// the card_art manifest on boot so a future art version can ship by
// updating the table, no rebuild needed. Regenerate this list when
// the card pool changes — scripts/test-art-coverage.mjs fails if
// any pool printing is missing here.

import { cloudArtUrl } from "./supabase";

export const BUILT_IN_ART_IDS = new Set<string>([
  "riolu", "mega-lucario-ex", "mega-lucario-z-ex", "makuhita", "hariyama", "lunatone",
  "solrock", "sudowoodo", "terrakion", "ralts", "kirlia", "mega-gardevoir-ex",
  "gardevoir-ex", "munkidori", "drifloon", "drifblim", "mimikyu", "charmander",
  "charmeleon", "mega-charizard-x-ex", "oricorio-ex", "volcanion", "magmar", "magmortar",
  "electabuzz", "heatran", "bulbasaur", "ivysaur", "mega-venusaur-ex", "ogerpon-ex",
  "shaymin", "tropius", "leafeon", "rayquaza", "mega-rayquaza-ex", "latias-ex",
  "dunsparce", "dudunsparce", "pidgey", "pidgeotto", "pidgeot-ex", "pikachu",
  "raichu", "eevee", "umbreon-ex", "gastly", "haunter", "mega-gengar-ex",
  "froakie", "frogadier", "mega-greninja-ex", "staryu", "mega-starmie-ex", "mantine",
  "meowth-ex", "greninja-ex", "dreepy", "drakloak", "dragapult-ex", "snorlax",
  "mega-lucario-ex-gold", "mega-lucario-z-ex-gold", "mega-gardevoir-ex-gold", "mega-charizard-x-ex-gold", "mega-venusaur-ex-gold", "mega-rayquaza-ex-gold",
  "mega-gengar-ex-gold", "mega-greninja-ex-gold", "mega-starmie-ex-gold", "gardevoir-ex-gold", "oricorio-ex-gold", "ogerpon-ex-gold",
  "rayquaza-gold", "latias-ex-gold", "pidgeot-ex-gold", "umbreon-ex-gold", "meowth-ex-gold", "greninja-ex-gold",
  "dragapult-ex-gold", "professors-research", "iono", "boss-orders", "arven", "lillie",
  "dawn", "ultra-ball", "nest-ball", "buddy-poffin", "rare-candy", "switch",
  "potion", "super-rod", "energy-retrieval", "earthen-vessel", "night-stretcher", "poke-pad",
  "prime-catcher", "bravery-charm", "heros-cape", "rescue-board", "muscle-band", "air-balloon",
  "artazon", "spikemuth-gym", "pokemon-center", "surfing-beach", "jet-energy", "luminous-energy",
  "mist-energy", "grass-energy", "fire-energy", "water-energy", "lightning-energy", "psychic-energy",
  "fighting-energy", "darkness-energy", "metal-energy",
  // Tidehaven (City #2) — art under v2/ paths (see ART_V2_IDS in supabase.ts).
  "totodile", "croconaw", "mega-feraligatr-ex", "snorunt", "mega-froslass-ex", "carvanha",
  "mega-sharpedo-ex", "snover", "mega-abomasnow-ex", "psyduck", "golduck", "sneasel",
  "weavile", "regice-ex", "seel", "dewgong", "lapras-ex", "remoraid",
  "octillery", "keldeo", "bergmite", "avalugg", "wimpod", "golisopod",
  "corphish", "crawdaunt", "kyogre", "clauncher", "clawitzer", "snom",
  "frosmoth", "suicune", "great-haul-net", "wallys-compassion", "surfer", "bubbly-water-energy",
  "mega-feraligatr-ex-gold", "mega-froslass-ex-gold", "mega-sharpedo-ex-gold", "mega-abomasnow-ex-gold",
  // Starters v2 — art under v3/ paths (see ART_V3_IDS in supabase.ts).
  "mega-charizard-y-ex", "mega-charizard-y-ex-gold", "squirtle", "wartortle", "blastoise",
  // Stillfist Sanctuary (City 2) — art under v4/ paths (see ART_V4_IDS).
  "abra", "kadabra", "alakazam", "oranguru", "misdreavus", "mismagius-ex",
  "mega-diancie-ex", "clefairy", "mega-clefable-ex", "espurr", "meowstic", "spoink",
  "grumpig", "jynx", "bramblin", "brambleghast", "nacli", "naclstack",
  "garganacl", "rolycoly", "carkol", "coalossal", "hitmonlee", "hitmonchan",
  "hitmontop", "tyrogue", "meditite", "medicham", "gligar", "gliscor",
  "trapinch", "vibrava", "flygon", "regirock-ex", "mega-hawlucha-ex", "mega-zygarde-ex",
  "meditation-bell", "masters-lesson", "focus-sash", "zen-garden", "mismagius-ex-gold", "mega-diancie-ex-gold",
  "mega-clefable-ex-gold", "regirock-ex-gold", "mega-hawlucha-ex-gold", "mega-zygarde-ex-gold",
  // Emberloft (City 3) — art under v5/ paths (see ART_V5_IDS).
  // Mega Zygarde ex (+ gold) also moved to v5 for its art redo.
  "moltres", "reshiram", "charcadet", "ceruledge", "vulpix", "ninetales",
  "fennekin", "braixen", "delphox", "litleo", "mega-pyroar-ex", "numel",
  "mega-camerupt-ex", "tepig", "pignite", "mega-emboar-ex", "entei",
  "ethans-slugma", "ethans-magcargo", "ethans-ho-oh-ex", "salandit",
  "salazzle-ex", "fletchinder", "talonflame", "fletchling", "spearow",
  "fearow", "delibird", "larrys-starly", "larrys-staravia",
  "larrys-staraptor", "fan-rotom", "larrys-rufflet", "larrys-braviary",
  "hops-cramorant", "hoothoot", "noctowl", "drampa", "thermal-updraft",
  "feather-charm", "stoke-the-flames", "ember-pellet",
  "mega-pyroar-ex-gold", "mega-camerupt-ex-gold", "mega-emboar-ex-gold",
  "ethans-ho-oh-ex-gold", "salazzle-ex-gold",
]);

export function hasDefaultArt(cardId: string): boolean {
  return BUILT_IN_ART_IDS.has(cardId);
}

// CDN URL for the built-in art, or undefined when the CDN circuit
// breaker has tripped (repeated failures) or the card has no
// built-in art yet. Callers render a placeholder/pixel fallback.
export function defaultArtFor(cardId: string): string | undefined {
  return hasDefaultArt(cardId) ? cloudArtUrl(cardId, "full") : undefined;
}

export function defaultThumbFor(cardId: string): string | undefined {
  if (hasDefaultArt(cardId)) return cloudArtUrl(cardId, "thumb");
  const base = cardId.replace(/-gold$/, "");
  return hasDefaultArt(base) ? cloudArtUrl(base, "thumb") : undefined;
}

// Built-in default artwork, standalone edition: the 372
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
  // Mega Celebrations — art under v6/ paths (see ART_V6_IDS).
  "exeggcute", "toxel", "litwick", "lampent", "rockruff", "gimmighoul",
  "jangmo-o", "hakamo-o", "tandemaus", "bagon", "shelgon", "skitty",
  "larvitar", "dark-pupitar", "scyther", "beldum", "metang", "palkia",
  "gardevoir-ex-classic-base", "greninja", "cosmog", "cosmoem", "mew-v", "arceus-v",
  "alolan-exeggutor-ir", "moltres-ir", "lapras-ir", "articuno-ir", "zapdos-ir", "toxtricity-ir",
  "morpeko-ir", "drifloon-ir", "chandelure-ir", "lycanroc-ir", "alolan-meowth-ir", "scraggy-ir",
  "galarian-meowth-ir", "gholdengo-ir", "kommo-o-ir", "meowth-ir", "hisuian-zorua-ir", "maushold-ir",
  "fuecoco-ex-sir", "greninja-ex-sir", "pikachu-ex-day", "pikachu-ex-night", "mewtwo-ex-sir", "mew-ex-sir",
  "sylveon-ex-sir", "gengar-ex-sir", "jirachi-ex-sir", "salamence-ex-sir", "mewtwo-ex-fur", "mew-ex-fur",
  "rgb-mew-r", "rgb-mew-g", "rgb-mew-b", "classic-pikachu", "classic-charizard", "classic-misty",
  "classic-erikas-jigglypuff", "classic-sneasel", "classic-shining-celebi", "classic-lugia", "classic-delcatty", "classic-dark-tyranitar",
  "classic-scizor-ex", "classic-metagross", "classic-palkia-lvx", "classic-uxie", "classic-crobat-g", "classic-gengar-prime",
  "classic-legend-top", "classic-legend-bottom", "classic-n", "classic-rayquaza-ex", "classic-genesect-ex", "classic-m-gardevoir-ex",
  "classic-greninja-break", "classic-solgaleo-gx", "classic-buzzwole-gx", "classic-pikachu-zekrom-gx", "classic-zacian-v", "classic-raikou",
  "classic-mew-vmax", "classic-arceus-vstar", "classic-magikarp", "pikachu-01", "pikachu-02", "pikachu-03",
  "pikachu-04", "pikachu-05", "pikachu-06", "pikachu-07", "pikachu-08", "pikachu-09",
  "pikachu-10", "pikachu-11", "pikachu-12", "pikachu-13", "pikachu-14", "pikachu-15",
  "pikachu-16", "pikachu-17", "pikachu-18", "pikachu-19", "pikachu-20", "pikachu-21",
  "pikachu-22", "pikachu-23", "pikachu-24", "pikachu-25", "pikachu-26", "pikachu-27",
  "pikachu-28", "pikachu-29", "pikachu-30",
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

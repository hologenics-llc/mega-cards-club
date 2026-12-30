// Server-side snapshot of card rarities + booster pools, generated
// from src/game/cards.ts so sell values and pack rolls are
// validated/rolled consistently, never trusted from the client.
// Regenerate when the card pool changes (rarities or new printings).
// Pool: 372 printings (255 through Emberloft + 117 Mega
// Celebrations: 93 megaTier + 24 evolution bases).

export const CARD_RARITY: Record<string, string> = {
  "riolu": "Common",
  "mega-lucario-ex": "Ultra Rare",
  "mega-lucario-z-ex": "Ultra Rare",
  "makuhita": "Common",
  "hariyama": "Uncommon",
  "lunatone": "Common",
  "solrock": "Common",
  "sudowoodo": "Uncommon",
  "terrakion": "Rare",
  "ralts": "Common",
  "kirlia": "Uncommon",
  "mega-gardevoir-ex": "Ultra Rare",
  "gardevoir-ex": "Ultra Rare",
  "munkidori": "Rare",
  "drifloon": "Common",
  "drifblim": "Uncommon",
  "mimikyu": "Rare",
  "charmander": "Common",
  "charmeleon": "Uncommon",
  "mega-charizard-x-ex": "Ultra Rare",
  "mega-charizard-y-ex": "Ultra Rare",
  "oricorio-ex": "Ultra Rare",
  "volcanion": "Rare",
  "magmar": "Common",
  "magmortar": "Uncommon",
  "electabuzz": "Common",
  "heatran": "Rare",
  "bulbasaur": "Common",
  "ivysaur": "Uncommon",
  "mega-venusaur-ex": "Ultra Rare",
  "ogerpon-ex": "Ultra Rare",
  "shaymin": "Rare",
  "tropius": "Uncommon",
  "leafeon": "Rare",
  "rayquaza": "Ultra Rare",
  "mega-rayquaza-ex": "Ultra Rare",
  "latias-ex": "Ultra Rare",
  "dunsparce": "Common",
  "dudunsparce": "Rare",
  "pidgey": "Common",
  "pidgeotto": "Uncommon",
  "pidgeot-ex": "Ultra Rare",
  "pikachu": "Common",
  "raichu": "Rare",
  "eevee": "Common",
  "umbreon-ex": "Ultra Rare",
  "gastly": "Common",
  "haunter": "Uncommon",
  "mega-gengar-ex": "Ultra Rare",
  "froakie": "Common",
  "frogadier": "Common",
  "mega-greninja-ex": "Ultra Rare",
  "staryu": "Common",
  "mega-starmie-ex": "Ultra Rare",
  "mantine": "Common",
  "meowth-ex": "Ultra Rare",
  "greninja-ex": "Ultra Rare",
  "dreepy": "Common",
  "drakloak": "Uncommon",
  "dragapult-ex": "Ultra Rare",
  "snorlax": "Rare",
  "squirtle": "Common",
  "wartortle": "Common",
  "blastoise": "Rare",
  "totodile": "Common",
  "croconaw": "Uncommon",
  "mega-feraligatr-ex": "Ultra Rare",
  "snorunt": "Common",
  "mega-froslass-ex": "Ultra Rare",
  "carvanha": "Common",
  "mega-sharpedo-ex": "Ultra Rare",
  "snover": "Common",
  "mega-abomasnow-ex": "Ultra Rare",
  "psyduck": "Common",
  "golduck": "Uncommon",
  "sneasel": "Common",
  "weavile": "Uncommon",
  "regice-ex": "Ultra Rare",
  "seel": "Common",
  "dewgong": "Rare",
  "lapras-ex": "Ultra Rare",
  "remoraid": "Common",
  "octillery": "Common",
  "keldeo": "Rare",
  "bergmite": "Common",
  "avalugg": "Uncommon",
  "wimpod": "Common",
  "golisopod": "Uncommon",
  "corphish": "Common",
  "crawdaunt": "Uncommon",
  "kyogre": "Rare",
  "clauncher": "Common",
  "clawitzer": "Rare",
  "snom": "Common",
  "frosmoth": "Uncommon",
  "suicune": "Rare",
  "abra": "Common",
  "kadabra": "Uncommon",
  "alakazam": "Rare",
  "oranguru": "Rare",
  "misdreavus": "Common",
  "mismagius-ex": "Ultra Rare",
  "mega-diancie-ex": "Ultra Rare",
  "clefairy": "Common",
  "mega-clefable-ex": "Ultra Rare",
  "espurr": "Common",
  "meowstic": "Uncommon",
  "spoink": "Common",
  "grumpig": "Uncommon",
  "jynx": "Uncommon",
  "bramblin": "Common",
  "brambleghast": "Uncommon",
  "nacli": "Common",
  "naclstack": "Common",
  "garganacl": "Rare",
  "rolycoly": "Common",
  "carkol": "Common",
  "coalossal": "Rare",
  "hitmonlee": "Uncommon",
  "hitmonchan": "Uncommon",
  "hitmontop": "Uncommon",
  "tyrogue": "Common",
  "meditite": "Common",
  "medicham": "Uncommon",
  "gligar": "Common",
  "gliscor": "Uncommon",
  "trapinch": "Common",
  "vibrava": "Common",
  "flygon": "Rare",
  "regirock-ex": "Ultra Rare",
  "mega-hawlucha-ex": "Ultra Rare",
  "mega-zygarde-ex": "Ultra Rare",
  "moltres": "Rare",
  "reshiram": "Rare",
  "charcadet": "Common",
  "ceruledge": "Uncommon",
  "vulpix": "Common",
  "ninetales": "Uncommon",
  "fennekin": "Common",
  "braixen": "Common",
  "delphox": "Rare",
  "litleo": "Common",
  "mega-pyroar-ex": "Ultra Rare",
  "numel": "Common",
  "mega-camerupt-ex": "Ultra Rare",
  "tepig": "Common",
  "pignite": "Uncommon",
  "mega-emboar-ex": "Ultra Rare",
  "entei": "Rare",
  "ethans-slugma": "Common",
  "ethans-magcargo": "Rare",
  "ethans-ho-oh-ex": "Ultra Rare",
  "salandit": "Common",
  "salazzle-ex": "Ultra Rare",
  "fletchinder": "Common",
  "talonflame": "Rare",
  "fletchling": "Common",
  "spearow": "Common",
  "fearow": "Uncommon",
  "delibird": "Common",
  "larrys-starly": "Common",
  "larrys-staravia": "Uncommon",
  "larrys-staraptor": "Rare",
  "fan-rotom": "Common",
  "larrys-rufflet": "Common",
  "larrys-braviary": "Uncommon",
  "hops-cramorant": "Uncommon",
  "hoothoot": "Common",
  "noctowl": "Rare",
  "drampa": "Uncommon",
  "mega-lucario-ex-gold": "Mega Hyper Rare",
  "mega-lucario-z-ex-gold": "Mega Hyper Rare",
  "mega-gardevoir-ex-gold": "Mega Hyper Rare",
  "mega-charizard-x-ex-gold": "Mega Hyper Rare",
  "mega-venusaur-ex-gold": "Mega Hyper Rare",
  "mega-rayquaza-ex-gold": "Mega Hyper Rare",
  "mega-gengar-ex-gold": "Mega Hyper Rare",
  "mega-greninja-ex-gold": "Mega Hyper Rare",
  "mega-starmie-ex-gold": "Mega Hyper Rare",
  "gardevoir-ex-gold": "Mega Hyper Rare",
  "oricorio-ex-gold": "Mega Hyper Rare",
  "ogerpon-ex-gold": "Mega Hyper Rare",
  "rayquaza-gold": "Mega Hyper Rare",
  "latias-ex-gold": "Mega Hyper Rare",
  "pidgeot-ex-gold": "Mega Hyper Rare",
  "umbreon-ex-gold": "Mega Hyper Rare",
  "meowth-ex-gold": "Mega Hyper Rare",
  "greninja-ex-gold": "Mega Hyper Rare",
  "dragapult-ex-gold": "Mega Hyper Rare",
  "mega-feraligatr-ex-gold": "Mega Hyper Rare",
  "mega-froslass-ex-gold": "Mega Hyper Rare",
  "mega-sharpedo-ex-gold": "Mega Hyper Rare",
  "mega-abomasnow-ex-gold": "Mega Hyper Rare",
  "mega-charizard-y-ex-gold": "Mega Hyper Rare",
  "mismagius-ex-gold": "Mega Hyper Rare",
  "mega-diancie-ex-gold": "Mega Hyper Rare",
  "mega-clefable-ex-gold": "Mega Hyper Rare",
  "regirock-ex-gold": "Mega Hyper Rare",
  "mega-hawlucha-ex-gold": "Mega Hyper Rare",
  "mega-zygarde-ex-gold": "Mega Hyper Rare",
  "mega-pyroar-ex-gold": "Mega Hyper Rare",
  "mega-camerupt-ex-gold": "Mega Hyper Rare",
  "mega-emboar-ex-gold": "Mega Hyper Rare",
  "ethans-ho-oh-ex-gold": "Mega Hyper Rare",
  "salazzle-ex-gold": "Mega Hyper Rare",
  "professors-research": "Uncommon",
  "iono": "Rare",
  "boss-orders": "Rare",
  "arven": "Uncommon",
  "lillie": "Uncommon",
  "dawn": "Uncommon",
  "ultra-ball": "Uncommon",
  "nest-ball": "Common",
  "buddy-poffin": "Common",
  "rare-candy": "Uncommon",
  "switch": "Common",
  "potion": "Common",
  "super-rod": "Common",
  "energy-retrieval": "Common",
  "earthen-vessel": "Uncommon",
  "night-stretcher": "Common",
  "poke-pad": "Uncommon",
  "prime-catcher": "Ultra Rare",
  "great-haul-net": "Uncommon",
  "wallys-compassion": "Uncommon",
  "surfer": "Common",
  "meditation-bell": "Uncommon",
  "masters-lesson": "Rare",
  "ember-pellet": "Common",
  "stoke-the-flames": "Uncommon",
  "focus-sash": "Uncommon",
  "bravery-charm": "Uncommon",
  "heros-cape": "Ultra Rare",
  "rescue-board": "Common",
  "muscle-band": "Uncommon",
  "air-balloon": "Uncommon",
  "feather-charm": "Uncommon",
  "artazon": "Uncommon",
  "spikemuth-gym": "Uncommon",
  "pokemon-center": "Rare",
  "surfing-beach": "Uncommon",
  "zen-garden": "Uncommon",
  "thermal-updraft": "Uncommon",
  "exeggcute": "Common",
  "toxel": "Common",
  "litwick": "Common",
  "lampent": "Uncommon",
  "rockruff": "Common",
  "gimmighoul": "Common",
  "jangmo-o": "Common",
  "hakamo-o": "Uncommon",
  "tandemaus": "Common",
  "bagon": "Common",
  "shelgon": "Uncommon",
  "skitty": "Common",
  "larvitar": "Common",
  "dark-pupitar": "Uncommon",
  "scyther": "Common",
  "beldum": "Common",
  "metang": "Uncommon",
  "palkia": "Rare",
  "gardevoir-ex-classic-base": "Ultra Rare",
  "greninja": "Rare",
  "cosmog": "Common",
  "cosmoem": "Uncommon",
  "mew-v": "Ultra Rare",
  "arceus-v": "Ultra Rare",
  "alolan-exeggutor-ir": "Illustration Rare",
  "moltres-ir": "Illustration Rare",
  "lapras-ir": "Illustration Rare",
  "articuno-ir": "Illustration Rare",
  "zapdos-ir": "Illustration Rare",
  "toxtricity-ir": "Illustration Rare",
  "morpeko-ir": "Illustration Rare",
  "drifloon-ir": "Illustration Rare",
  "chandelure-ir": "Illustration Rare",
  "lycanroc-ir": "Illustration Rare",
  "alolan-meowth-ir": "Illustration Rare",
  "scraggy-ir": "Illustration Rare",
  "galarian-meowth-ir": "Illustration Rare",
  "gholdengo-ir": "Illustration Rare",
  "kommo-o-ir": "Illustration Rare",
  "meowth-ir": "Illustration Rare",
  "hisuian-zorua-ir": "Illustration Rare",
  "maushold-ir": "Illustration Rare",
  "fuecoco-ex-sir": "Special Illustration Rare",
  "greninja-ex-sir": "Special Illustration Rare",
  "pikachu-ex-day": "Special Illustration Rare",
  "pikachu-ex-night": "Special Illustration Rare",
  "mewtwo-ex-sir": "Special Illustration Rare",
  "mew-ex-sir": "Special Illustration Rare",
  "sylveon-ex-sir": "Special Illustration Rare",
  "gengar-ex-sir": "Special Illustration Rare",
  "jirachi-ex-sir": "Special Illustration Rare",
  "salamence-ex-sir": "Special Illustration Rare",
  "mewtwo-ex-fur": "Futuristic Rare",
  "mew-ex-fur": "Futuristic Rare",
  "rgb-mew-r": "RGB Rare",
  "rgb-mew-g": "RGB Rare",
  "rgb-mew-b": "RGB Rare",
  "classic-pikachu": "Classic Collection",
  "classic-charizard": "Classic Collection",
  "classic-misty": "Classic Collection",
  "classic-erikas-jigglypuff": "Classic Collection",
  "classic-sneasel": "Classic Collection",
  "classic-shining-celebi": "Classic Collection",
  "classic-lugia": "Classic Collection",
  "classic-delcatty": "Classic Collection",
  "classic-dark-tyranitar": "Classic Collection",
  "classic-scizor-ex": "Classic Collection",
  "classic-metagross": "Classic Collection",
  "classic-palkia-lvx": "Classic Collection",
  "classic-uxie": "Classic Collection",
  "classic-crobat-g": "Classic Collection",
  "classic-gengar-prime": "Classic Collection",
  "classic-legend-top": "Classic Collection",
  "classic-legend-bottom": "Classic Collection",
  "classic-n": "Classic Collection",
  "classic-rayquaza-ex": "Classic Collection",
  "classic-genesect-ex": "Classic Collection",
  "classic-m-gardevoir-ex": "Classic Collection",
  "classic-greninja-break": "Classic Collection",
  "classic-solgaleo-gx": "Classic Collection",
  "classic-buzzwole-gx": "Classic Collection",
  "classic-pikachu-zekrom-gx": "Classic Collection",
  "classic-zacian-v": "Classic Collection",
  "classic-raikou": "Classic Collection",
  "classic-mew-vmax": "Classic Collection",
  "classic-arceus-vstar": "Classic Collection",
  "classic-magikarp": "Classic Collection",
  "pikachu-01": "Pikachu Rare",
  "pikachu-02": "Pikachu Rare",
  "pikachu-03": "Pikachu Rare",
  "pikachu-04": "Pikachu Rare",
  "pikachu-05": "Pikachu Rare",
  "pikachu-06": "Pikachu Rare",
  "pikachu-07": "Pikachu Rare",
  "pikachu-08": "Pikachu Rare",
  "pikachu-09": "Pikachu Rare",
  "pikachu-10": "Pikachu Rare",
  "pikachu-11": "Pikachu Rare",
  "pikachu-12": "Pikachu Rare",
  "pikachu-13": "Pikachu Rare",
  "pikachu-14": "Pikachu Rare",
  "pikachu-15": "Pikachu Rare",
  "pikachu-16": "Pikachu Rare",
  "pikachu-17": "Pikachu Rare",
  "pikachu-18": "Pikachu Rare",
  "pikachu-19": "Pikachu Rare",
  "pikachu-20": "Pikachu Rare",
  "pikachu-21": "Pikachu Rare",
  "pikachu-22": "Pikachu Rare",
  "pikachu-23": "Pikachu Rare",
  "pikachu-24": "Pikachu Rare",
  "pikachu-25": "Pikachu Rare",
  "pikachu-26": "Pikachu Rare",
  "pikachu-27": "Pikachu Rare",
  "pikachu-28": "Pikachu Rare",
  "pikachu-29": "Pikachu Rare",
  "pikachu-30": "Pikachu Rare",
  "jet-energy": "Uncommon",
  "luminous-energy": "Rare",
  "mist-energy": "Uncommon",
  "bubbly-water-energy": "Rare",
  "grass-energy": "Common",
  "fire-energy": "Common",
  "water-energy": "Common",
  "lightning-energy": "Common",
  "psychic-energy": "Common",
  "fighting-energy": "Common",
  "darkness-energy": "Common",
  "metal-energy": "Common"
};

export const PACK_POOL: Record<string, string[]> = {"Common":["riolu","makuhita","lunatone","solrock","ralts","drifloon","charmander","magmar","electabuzz","bulbasaur","dunsparce","pidgey","pikachu","eevee","gastly","froakie","frogadier","staryu","mantine","dreepy","squirtle","wartortle","totodile","snorunt","carvanha","snover","psyduck","sneasel","seel","remoraid","octillery","bergmite","wimpod","corphish","clauncher","snom","abra","misdreavus","clefairy","espurr","spoink","bramblin","nacli","naclstack","rolycoly","carkol","tyrogue","meditite","gligar","trapinch","vibrava","charcadet","vulpix","fennekin","braixen","litleo","numel","tepig","ethans-slugma","salandit","fletchinder","fletchling","spearow","delibird","larrys-starly","fan-rotom","larrys-rufflet","hoothoot","nest-ball","buddy-poffin","switch","potion","super-rod","energy-retrieval","night-stretcher","surfer","ember-pellet","rescue-board"],"Uncommon":["hariyama","sudowoodo","kirlia","drifblim","charmeleon","magmortar","ivysaur","tropius","pidgeotto","haunter","drakloak","croconaw","golduck","weavile","avalugg","golisopod","crawdaunt","frosmoth","kadabra","meowstic","grumpig","jynx","brambleghast","hitmonlee","hitmonchan","hitmontop","medicham","gliscor","ceruledge","ninetales","pignite","fearow","larrys-staravia","larrys-braviary","hops-cramorant","drampa","professors-research","arven","lillie","dawn","ultra-ball","rare-candy","earthen-vessel","poke-pad","great-haul-net","wallys-compassion","meditation-bell","stoke-the-flames","focus-sash","bravery-charm","muscle-band","air-balloon","feather-charm","artazon","spikemuth-gym","surfing-beach","zen-garden","thermal-updraft","jet-energy","mist-energy"],"Rare":["terrakion","munkidori","mimikyu","volcanion","heatran","shaymin","leafeon","dudunsparce","raichu","snorlax","blastoise","dewgong","keldeo","kyogre","clawitzer","suicune","alakazam","oranguru","garganacl","coalossal","flygon","moltres","reshiram","delphox","entei","ethans-magcargo","talonflame","larrys-staraptor","noctowl","iono","boss-orders","masters-lesson","pokemon-center","luminous-energy","bubbly-water-energy"],"Ultra":["mega-lucario-ex","mega-lucario-z-ex","mega-gardevoir-ex","gardevoir-ex","mega-charizard-x-ex","mega-charizard-y-ex","oricorio-ex","mega-venusaur-ex","ogerpon-ex","rayquaza","mega-rayquaza-ex","latias-ex","pidgeot-ex","umbreon-ex","mega-gengar-ex","mega-greninja-ex","mega-starmie-ex","meowth-ex","greninja-ex","dragapult-ex","mega-feraligatr-ex","mega-froslass-ex","mega-sharpedo-ex","mega-abomasnow-ex","regice-ex","lapras-ex","mismagius-ex","mega-diancie-ex","mega-clefable-ex","regirock-ex","mega-hawlucha-ex","mega-zygarde-ex","mega-pyroar-ex","mega-camerupt-ex","mega-emboar-ex","ethans-ho-oh-ex","salazzle-ex","prime-catcher","heros-cape"],"Gold":["mega-lucario-ex-gold","mega-lucario-z-ex-gold","mega-gardevoir-ex-gold","mega-charizard-x-ex-gold","mega-venusaur-ex-gold","mega-rayquaza-ex-gold","mega-gengar-ex-gold","mega-greninja-ex-gold","mega-starmie-ex-gold","gardevoir-ex-gold","oricorio-ex-gold","ogerpon-ex-gold","rayquaza-gold","latias-ex-gold","pidgeot-ex-gold","umbreon-ex-gold","meowth-ex-gold","greninja-ex-gold","dragapult-ex-gold","mega-feraligatr-ex-gold","mega-froslass-ex-gold","mega-sharpedo-ex-gold","mega-abomasnow-ex-gold","mega-charizard-y-ex-gold","mismagius-ex-gold","mega-diancie-ex-gold","mega-clefable-ex-gold","regirock-ex-gold","mega-hawlucha-ex-gold","mega-zygarde-ex-gold","mega-pyroar-ex-gold","mega-camerupt-ex-gold","mega-emboar-ex-gold","ethans-ho-oh-ex-gold","salazzle-ex-gold"],"Energy":["grass-energy","fire-energy","water-energy","lightning-energy","psychic-energy","fighting-energy","darkness-energy","metal-energy"]};

export const STILLFIST_PACK_POOL: Record<string, string[]> = {"Common":["abra","misdreavus","clefairy","espurr","spoink","bramblin","nacli","naclstack","rolycoly","carkol","tyrogue","meditite","gligar","trapinch","vibrava"],"Uncommon":["kadabra","meowstic","grumpig","jynx","brambleghast","hitmonlee","hitmonchan","hitmontop","medicham","gliscor","meditation-bell","focus-sash","zen-garden"],"Rare":["alakazam","oranguru","garganacl","coalossal","flygon","masters-lesson"],"Ultra":["mismagius-ex","mega-diancie-ex","mega-clefable-ex","regirock-ex","mega-hawlucha-ex"],"Gold":["mismagius-ex-gold","mega-diancie-ex-gold","mega-clefable-ex-gold","regirock-ex-gold","mega-hawlucha-ex-gold"],"Energy":["psychic-energy","fighting-energy"]};

// Emberloft Pack: Fire + Colorless-flying new printings in
// Pokémon/Trainer slots, Basic Fire Energy in the Energy slot,
// same odds.
export const EMBERLOFT_PACK_POOL: Record<string, string[]> = {"Common":["charcadet","vulpix","fennekin","braixen","litleo","numel","tepig","ethans-slugma","salandit","fletchinder","fletchling","spearow","delibird","larrys-starly","fan-rotom","larrys-rufflet","hoothoot","ember-pellet"],"Uncommon":["ceruledge","ninetales","pignite","fearow","larrys-staravia","larrys-braviary","hops-cramorant","drampa","thermal-updraft","feather-charm","stoke-the-flames"],"Rare":["moltres","reshiram","delphox","entei","ethans-magcargo","talonflame","larrys-staraptor","noctowl"],"Ultra":["mega-pyroar-ex","mega-camerupt-ex","mega-emboar-ex","ethans-ho-oh-ex","salazzle-ex"],"Gold":["mega-pyroar-ex-gold","mega-camerupt-ex-gold","mega-emboar-ex-gold","ethans-ho-oh-ex-gold","salazzle-ex-gold"],"Energy":["fire-energy"]};

export const SELL_VALUE: Record<string, number> = {
  Common: 1, Uncommon: 2, Rare: 6, "Ultra Rare": 30, "Mega Hyper Rare": 150,
  // Mega Celebrations rarity names (tier value below is authoritative;
  // these keep rarity-keyed lookups correct if a printing carries one).
  "Pikachu Rare": 6, "Illustration Rare": 15, Classic: 20, "Classic Collection": 20, SIR: 40,
  "Special Illustration Rare": 40, Futuristic: 80, "Futuristic Rare": 80, RGB: 300, "RGB Rare": 300,
};

export const PACK_PRICE = 60;

// Gold chase odds per pack: 1 in 100,000. Single source of truth —
// the client rollPack in cards.ts imports this same constant.
export const GOLD_CHASE_RATE = 0.00001;

// Same slot mix as the client rollPack: 5 Common, 3 Uncommon,
// 1 Basic Energy, chase slot GOLD_CHASE_RATE gold / 30% Ultra /
// the rest Rare.
function rollFromPool(pool: Record<string, string[]>, rng: () => number): string[] {
  const pick = (arr: string[] | undefined) => arr?.[Math.floor(rng() * arr.length)] ?? "pikachu";
  const pack: string[] = [];
  for (let i = 0; i < 5; i++) pack.push(pick(pool.Common));
  for (let i = 0; i < 3; i++) pack.push(pick(pool.Uncommon));
  pack.push(pick(pool.Energy));
  const roll = rng();
  if (roll < GOLD_CHASE_RATE) pack.push(pick(pool.Gold));
  else if (roll < GOLD_CHASE_RATE + 0.30) pack.push(pick(pool.Ultra));
  else pack.push(pick(pool.Rare));
  return pack;
}
export function rollPackServer(rng: () => number = Math.random): string[] {
  return rollFromPool(PACK_POOL, rng);
}
// Stillfist Pack: Psychic/Fighting new printings in Pokémon slots,
// Psychic/Fighting Basic Energy in the Energy slot, same odds.
export function rollStillfistPackServer(rng: () => number = Math.random): string[] {
  return rollFromPool(STILLFIST_PACK_POOL, rng);
}

// Emberloft Pack roll (see EMBERLOFT_PACK_POOL above).
export function rollEmberloftPackServer(rng: () => number = Math.random): string[] {
  return rollFromPool(EMBERLOFT_PACK_POOL, rng);
}

// ---- Mega Celebrations pack ----
// 100 Club Coins, 10 cards, all full-art celebration printings.
// Contract with cards.ts: each of the 93 celebration printings carries
// CardDef.megaTier; evolution bases and every other card have NO
// megaTier and stay in the regular pool normally. The pool is built
// from the live card list (buildMegaPool) rather than snapshotted
// here, so this file never needs the 93 ids duplicated — and a
// megaTier card can never leak into a regular/city pool built below.
export type MegaTier = "IR" | "SIR" | "FUR" | "Classic" | "Pikachu" | "RGB";
export const MEGA_TIERS: readonly MegaTier[] = ["Pikachu", "IR", "Classic", "SIR", "FUR", "RGB"];
export const MEGA_TIER_LABEL: Record<MegaTier, string> = {
  Pikachu: "Pikachu Rare",
  IR: "Illustration Rare",
  Classic: "Classic",
  SIR: "Special Illustration Rare",
  FUR: "Futuristic Rare",
  RGB: "RGB",
};
export const MEGA_PACK_PRICE = 100;
export const MEGA_PACK_SIZE = 10;
// Sell-beyond-4 values by tier (copies beyond 4 owned, deck copies kept).
export const MEGA_SELL_VALUE: Record<MegaTier, number> = {
  Pikachu: 6, IR: 15, Classic: 20, SIR: 40, FUR: 80, RGB: 300,
};
// Slot odds, one entry per slot (10). Within a tier the pick is
// uniform over that tier's printings. Expected per pack: 1 Pikachu,
// 5.075 IR, 2.85 Classic, 0.95 SIR, 0.12 FUR, 0.005 RGB (RGB is
// about 1 in 200 packs; a specific color about 1 in 600).
export const MEGA_PACK_SLOTS: readonly (readonly { tier: MegaTier; rate: number }[])[] = [
  [{ tier: "Pikachu", rate: 1 }],
  ...Array.from({ length: 5 }, () => [
    { tier: "IR" as MegaTier, rate: 0.70 },
    { tier: "Classic" as MegaTier, rate: 0.30 },
  ]),
  ...Array.from({ length: 3 }, () => [
    { tier: "IR" as MegaTier, rate: 0.50 },
    { tier: "Classic" as MegaTier, rate: 0.35 },
    { tier: "SIR" as MegaTier, rate: 0.15 },
  ]),
  [
    { tier: "SIR", rate: 0.50 },
    { tier: "Classic", rate: 0.30 },
    { tier: "FUR", rate: 0.12 },
    { tier: "IR", rate: 0.075 },
    { tier: "RGB", rate: 0.005 },
  ],
];

export interface MegaCardLike {
  id: string;
  rarity?: string;
  sub?: string;
  megaTier?: string;
}
export function isMegaTier(v: unknown): v is MegaTier {
  return typeof v === "string" && (MEGA_TIERS as readonly string[]).includes(v);
}
export function megaTierOf(card: MegaCardLike | null | undefined): MegaTier | null {
  return card && isMegaTier(card.megaTier) ? card.megaTier : null;
}
export function isMegaCelebrationsCard(card: MegaCardLike | null | undefined): boolean {
  return megaTierOf(card) !== null;
}
// Sell value for one printing: megaTier wins over rarity, always.
export function sellValueFor(card: MegaCardLike): number {
  const tier = megaTierOf(card);
  if (tier) return MEGA_SELL_VALUE[tier];
  return SELL_VALUE[card.rarity ?? ""] ?? 0;
}

export type MegaPool = Record<MegaTier, string[]>;
export function buildMegaPool(cards: readonly MegaCardLike[]): MegaPool {
  const pool: MegaPool = { Pikachu: [], IR: [], Classic: [], SIR: [], FUR: [], RGB: [] };
  for (const c of cards) {
    const tier = megaTierOf(c);
    if (tier) pool[tier].push(c.id);
  }
  return pool;
}
export function megaPoolComplete(pool: MegaPool): boolean {
  return MEGA_TIERS.every((t) => pool[t].length > 0);
}

export function rollMegaCelebrationsPack(pool: MegaPool, rng: () => number = Math.random): string[] {
  if (!megaPoolComplete(pool)) {
    const missing = MEGA_TIERS.filter((t) => pool[t].length === 0);
    throw new Error(`The Mega Celebrations pack isn't ready yet (no ${missing.join("/")} printings in the pool). Your pack was not opened.`);
  }
  const pack: string[] = [];
  for (const slot of MEGA_PACK_SLOTS) {
    let tier: MegaTier = slot[slot.length - 1]!.tier;
    if (slot.length > 1) {
      let roll = rng();
      for (const entry of slot) {
        if (roll < entry.rate) { tier = entry.tier; break; }
        roll -= entry.rate;
      }
    }
    const ids = pool[tier];
    pack.push(ids[Math.floor(rng() * ids.length)]!);
  }
  return pack;
}

// ---- Exclusion: megaTier cards come ONLY from Mega Celebrations ----
// Regular pool built from the live card list with an explicit
// megaTier filter, so new evolution bases (no megaTier) join the
// regular pool normally while celebration printings never can —
// whatever rarity a celebration printing carries.
export function buildRegularPackPool(cards: readonly MegaCardLike[]): Record<string, string[]> {
  const regular = cards.filter((c) => !isMegaCelebrationsCard(c));
  const by = (rarity: string) => regular.filter((c) => c.rarity === rarity).map((c) => c.id);
  return {
    Common: regular.filter((c) => c.rarity === "Common" && c.sub !== "Basic Energy").map((c) => c.id),
    Uncommon: by("Uncommon"),
    Rare: by("Rare"),
    Ultra: by("Ultra Rare"),
    Gold: by("Mega Hyper Rare"),
    Energy: regular.filter((c) => c.sub === "Basic Energy").map((c) => c.id),
  };
}
export function rollRegularPackFromCards(cards: readonly MegaCardLike[], rng: () => number = Math.random): string[] {
  return rollFromPool(buildRegularPackPool(cards), rng);
}
// Strip any megaTier ids out of a curated pool (Stillfist/Emberloft
// snapshots) before rolling — explicit filter, belt and braces.
export function withoutMegaCards(
  pool: Record<string, string[]>,
  cards: readonly MegaCardLike[],
): Record<string, string[]> {
  const mega = new Set(cards.filter(isMegaCelebrationsCard).map((c) => c.id));
  if (mega.size === 0) return pool;
  const out: Record<string, string[]> = {};
  for (const [k, ids] of Object.entries(pool)) out[k] = ids.filter((id) => !mega.has(id));
  return out;
}
export function rollCityPackFromCards(
  pool: Record<string, string[]>,
  cards: readonly MegaCardLike[],
  rng: () => number = Math.random,
): string[] {
  return rollFromPool(withoutMegaCards(pool, cards), rng);
}

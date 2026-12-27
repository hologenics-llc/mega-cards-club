// Built-in default artwork: original illustrations generated for this
// fan game, downscaled to 768px WebP for the web build. Every Pokémon
// in the pool has painterly default art; the 19 gold chase printings
// (9 Megas incl. Lucario Z, plus the other ex chases) have their own
// etched-gold-on-deep-prismatic-rainbow art, distinct from the
// regular printing. A player's own uploaded art in the Art Studio
// always wins over these (single-printing scope overrides only that
// printing; all-printings scope overrides base + gold); removing
// custom art reverts to the correct default for that printing.
// Trainers and Energy (incl. Jet/Luminous/Mist and all 8 Basic
// Energy) have painterly base art too — every printing in the pool
// (117) now has a generated default; pixel/icon art is only a
// last-resort fallback for any future card without art yet.
// Mega Venusaur/Greninja/Gengar use "-v2" filenames: corrected Mega
// forms (Venusaur forehead flower + markings, Greninja black body
// hanging from its giant shuriken, Gengar half-sunk with third eye),
// renamed so no cached regular-form art can linger.

import riolu from "./assets/lucario-deck/riolu.webp";
import megaLucarioEx from "./assets/lucario-deck/mega-lucario-ex.webp";
import megaLucarioZEx from "./assets/lucario-deck/mega-lucario-z-ex.webp";
import makuhita from "./assets/lucario-deck/makuhita.webp";
import hariyama from "./assets/lucario-deck/hariyama.webp";
import lunatone from "./assets/lucario-deck/lunatone.webp";
import solrock from "./assets/lucario-deck/solrock.webp";
import sudowoodo from "./assets/lucario-deck/sudowoodo.webp";
import terrakion from "./assets/lucario-deck/stonjourner.webp";
import ralts from "./assets/roster/ralts.webp";
import kirlia from "./assets/roster/kirlia.webp";
import megaGardevoirEx from "./assets/roster/mega-gardevoir-ex.webp";
import gardevoirEx from "./assets/roster/gardevoir-ex.webp";
import munkidori from "./assets/roster/munkidori.webp";
import drifloon from "./assets/roster/drifloon.webp";
import drifblim from "./assets/roster/drifblim.webp";
import mimikyu from "./assets/roster/mimikyu.webp";
import charmander from "./assets/roster/charmander.webp";
import charmeleon from "./assets/roster/charmeleon.webp";
import megaCharizardXEx from "./assets/roster/mega-charizard-x-ex.webp";
import oricorioEx from "./assets/roster/oricorio-ex.webp";
import volcanion from "./assets/roster/volcanion.webp";
import magmar from "./assets/roster/magmar.webp";
import magmortar from "./assets/roster/magmortar.webp";
import electabuzz from "./assets/roster/electabuzz.webp";
import heatran from "./assets/roster/heatran.webp";
import bulbasaur from "./assets/roster/bulbasaur.webp";
import ivysaur from "./assets/roster/ivysaur.webp";
import megaVenusaurEx from "./assets/roster/mega-venusaur-ex-v2.webp";
import ogerponEx from "./assets/roster/ogerpon-ex.webp";
import shaymin from "./assets/roster/shaymin.webp";
import tropius from "./assets/roster/tropius.webp";
import leafeon from "./assets/roster/leafeon.webp";
import rayquaza from "./assets/roster/rayquaza.webp";
import megaRayquazaEx from "./assets/roster/mega-rayquaza-ex.webp";
import latiasEx from "./assets/roster/latias-ex.webp";
import dunsparce from "./assets/roster/dunsparce.webp";
import dudunsparce from "./assets/roster/dudunsparce.webp";
import pidgey from "./assets/roster/pidgey.webp";
import pidgeotto from "./assets/roster/pidgeotto.webp";
import pidgeotEx from "./assets/roster/pidgeot-ex.webp";
import pikachu from "./assets/roster/pikachu.webp";
import raichu from "./assets/roster/raichu.webp";
import eevee from "./assets/roster/eevee.webp";
import umbreonEx from "./assets/roster/umbreon-ex.webp";
import gastly from "./assets/roster/gastly.webp";
import haunter from "./assets/roster/haunter.webp";
import megaGengarEx from "./assets/roster/mega-gengar-ex-v2.webp";
import froakie from "./assets/roster/froakie.webp";
import frogadier from "./assets/roster/frogadier.webp";
import megaGreninjaEx from "./assets/roster/mega-greninja-ex-v2.webp";
import staryu from "./assets/roster/staryu.webp";
import megaStarmieEx from "./assets/roster/mega-starmie-ex.webp";
import mantine from "./assets/roster/mantine.webp";
import meowthEx from "./assets/roster/meowth-ex.webp";
import greninjaEx from "./assets/roster/greninja-ex.webp";
import dreepy from "./assets/roster/dreepy.webp";
import drakloak from "./assets/roster/drakloak.webp";
import dragapultEx from "./assets/roster/dragapult-ex.webp";
import snorlax from "./assets/roster/snorlax.webp";
import megaLucarioExGold from "./assets/gold/mega-lucario-ex-gold.webp";
import megaLucarioZExGold from "./assets/gold/mega-lucario-z-ex-gold.webp";
import megaGardevoirExGold from "./assets/gold/mega-gardevoir-ex-gold.webp";
import megaCharizardXExGold from "./assets/gold/mega-charizard-x-ex-gold.webp";
import megaVenusaurExGold from "./assets/gold/mega-venusaur-ex-gold-v2.webp";
import megaRayquazaExGold from "./assets/gold/mega-rayquaza-ex-gold.webp";
import megaGengarExGold from "./assets/gold/mega-gengar-ex-gold-v2.webp";
import megaGreninjaExGold from "./assets/gold/mega-greninja-ex-gold-v2.webp";
import megaStarmieExGold from "./assets/gold/mega-starmie-ex-gold.webp";
import gardevoirExGold from "./assets/gold/gardevoir-ex-gold.webp";
import oricorioExGold from "./assets/gold/oricorio-ex-gold.webp";
import ogerponExGold from "./assets/gold/ogerpon-ex-gold.webp";
import rayquazaGold from "./assets/gold/rayquaza-gold.webp";
import latiasExGold from "./assets/gold/latias-ex-gold.webp";
import pidgeotExGold from "./assets/gold/pidgeot-ex-gold.webp";
import umbreonExGold from "./assets/gold/umbreon-ex-gold.webp";
import meowthExGold from "./assets/gold/meowth-ex-gold.webp";
import greninjaExGold from "./assets/gold/greninja-ex-gold.webp";
import dragapultExGold from "./assets/gold/dragapult-ex-gold.webp";
// Trainer + Energy base art (38): Supporters, Items, Tools, Stadiums,
// Special Energy (Jet/Luminous/Mist), and the 8 Basic Energy.
import professorsResearch from "./assets/trainers-energy/professors-research.webp";
import iono from "./assets/trainers-energy/iono.webp";
import bossOrders from "./assets/trainers-energy/boss-orders.webp";
import arven from "./assets/trainers-energy/arven.webp";
import lillie from "./assets/trainers-energy/lillie.webp";
import dawn from "./assets/trainers-energy/dawn.webp";
import ultraBall from "./assets/trainers-energy/ultra-ball.webp";
import nestBall from "./assets/trainers-energy/nest-ball.webp";
import buddyPoffin from "./assets/trainers-energy/buddy-poffin.webp";
import rareCandy from "./assets/trainers-energy/rare-candy.webp";
import switchCard from "./assets/trainers-energy/switch.webp";
import potion from "./assets/trainers-energy/potion.webp";
import superRod from "./assets/trainers-energy/super-rod.webp";
import energyRetrieval from "./assets/trainers-energy/energy-retrieval.webp";
import earthenVessel from "./assets/trainers-energy/earthen-vessel.webp";
import nightStretcher from "./assets/trainers-energy/night-stretcher.webp";
import pokePad from "./assets/trainers-energy/poke-pad.webp";
import primeCatcher from "./assets/trainers-energy/prime-catcher.webp";
import braveryCharm from "./assets/trainers-energy/bravery-charm.webp";
import herosCape from "./assets/trainers-energy/heros-cape.webp";
import rescueBoard from "./assets/trainers-energy/rescue-board.webp";
import muscleBand from "./assets/trainers-energy/muscle-band.webp";
import airBalloon from "./assets/trainers-energy/air-balloon.webp";
import artazon from "./assets/trainers-energy/artazon.webp";
import spikemuthGym from "./assets/trainers-energy/spikemuth-gym.webp";
import pokemonCenter from "./assets/trainers-energy/pokemon-center.webp";
import surfingBeach from "./assets/trainers-energy/surfing-beach.webp";
import jetEnergy from "./assets/trainers-energy/jet-energy.webp";
import luminousEnergy from "./assets/trainers-energy/luminous-energy.webp";
import mistEnergy from "./assets/trainers-energy/mist-energy.webp";
import grassEnergy from "./assets/trainers-energy/grass-energy.webp";
import fireEnergy from "./assets/trainers-energy/fire-energy.webp";
import waterEnergy from "./assets/trainers-energy/water-energy.webp";
import lightningEnergy from "./assets/trainers-energy/lightning-energy.webp";
import psychicEnergy from "./assets/trainers-energy/psychic-energy.webp";
import fightingEnergy from "./assets/trainers-energy/fighting-energy.webp";
import darknessEnergy from "./assets/trainers-energy/darkness-energy.webp";
import metalEnergy from "./assets/trainers-energy/metal-energy.webp";

export const DEFAULT_ART: Record<string, string> = {
  "riolu": riolu,
  "mega-lucario-ex": megaLucarioEx,
  "mega-lucario-z-ex": megaLucarioZEx,
  "makuhita": makuhita,
  "hariyama": hariyama,
  "lunatone": lunatone,
  "solrock": solrock,
  "sudowoodo": sudowoodo,
  "terrakion": terrakion, // Card ID kept stable for saves; the card is Stonjourner.
  "ralts": ralts,
  "kirlia": kirlia,
  "mega-gardevoir-ex": megaGardevoirEx,
  "gardevoir-ex": gardevoirEx,
  "munkidori": munkidori,
  "drifloon": drifloon,
  "drifblim": drifblim,
  "mimikyu": mimikyu,
  "charmander": charmander,
  "charmeleon": charmeleon,
  "mega-charizard-x-ex": megaCharizardXEx,
  "oricorio-ex": oricorioEx,
  "volcanion": volcanion,
  "magmar": magmar,
  "magmortar": magmortar,
  "electabuzz": electabuzz,
  "heatran": heatran, // Card ID kept stable for saves; the card is Electivire.
  "bulbasaur": bulbasaur,
  "ivysaur": ivysaur,
  "mega-venusaur-ex": megaVenusaurEx,
  "ogerpon-ex": ogerponEx,
  "shaymin": shaymin,
  "tropius": tropius,
  "leafeon": leafeon,
  "rayquaza": rayquaza, // Card ID kept stable for saves; the card is Fezandipiti ex.
  "mega-rayquaza-ex": megaRayquazaEx,
  "latias-ex": latiasEx,
  "dunsparce": dunsparce,
  "dudunsparce": dudunsparce,
  "pidgey": pidgey,
  "pidgeotto": pidgeotto,
  "pidgeot-ex": pidgeotEx,
  "pikachu": pikachu,
  "raichu": raichu,
  "eevee": eevee,
  "umbreon-ex": umbreonEx,
  "gastly": gastly,
  "haunter": haunter,
  "mega-gengar-ex": megaGengarEx,
  "froakie": froakie,
  "frogadier": frogadier,
  "mega-greninja-ex": megaGreninjaEx,
  "staryu": staryu,
  "mega-starmie-ex": megaStarmieEx,
  "mantine": mantine,
  "meowth-ex": meowthEx,
  "greninja-ex": greninjaEx,
  "dreepy": dreepy,
  "drakloak": drakloak,
  "dragapult-ex": dragapultEx,
  "snorlax": snorlax,
  // Gold chase printings: gold/rainbow art, distinct from regular.
  "mega-lucario-ex-gold": megaLucarioExGold,
  "mega-lucario-z-ex-gold": megaLucarioZExGold,
  "mega-gardevoir-ex-gold": megaGardevoirExGold,
  "mega-charizard-x-ex-gold": megaCharizardXExGold,
  "mega-venusaur-ex-gold": megaVenusaurExGold,
  "mega-rayquaza-ex-gold": megaRayquazaExGold,
  "mega-gengar-ex-gold": megaGengarExGold,
  "mega-greninja-ex-gold": megaGreninjaExGold,
  "mega-starmie-ex-gold": megaStarmieExGold,
  "gardevoir-ex-gold": gardevoirExGold,
  "oricorio-ex-gold": oricorioExGold,
  "ogerpon-ex-gold": ogerponExGold,
  "rayquaza-gold": rayquazaGold,
  "latias-ex-gold": latiasExGold,
  "pidgeot-ex-gold": pidgeotExGold,
  "umbreon-ex-gold": umbreonExGold,
  "meowth-ex-gold": meowthExGold,
  "greninja-ex-gold": greninjaExGold,
  "dragapult-ex-gold": dragapultExGold,
  // Trainer + Energy base art: every remaining card in the pool.
  "professors-research": professorsResearch,
  "iono": iono,
  "boss-orders": bossOrders,
  "arven": arven,
  "lillie": lillie,
  "dawn": dawn,
  "ultra-ball": ultraBall,
  "nest-ball": nestBall,
  "buddy-poffin": buddyPoffin,
  "rare-candy": rareCandy,
  "switch": switchCard,
  "potion": potion,
  "super-rod": superRod,
  "energy-retrieval": energyRetrieval,
  "earthen-vessel": earthenVessel,
  "night-stretcher": nightStretcher,
  "poke-pad": pokePad,
  "prime-catcher": primeCatcher,
  "bravery-charm": braveryCharm,
  "heros-cape": herosCape,
  "rescue-board": rescueBoard,
  "muscle-band": muscleBand,
  "air-balloon": airBalloon,
  "artazon": artazon,
  "spikemuth-gym": spikemuthGym,
  "pokemon-center": pokemonCenter,
  "surfing-beach": surfingBeach,
  "jet-energy": jetEnergy,
  "luminous-energy": luminousEnergy,
  "mist-energy": mistEnergy,
  "grass-energy": grassEnergy,
  "fire-energy": fireEnergy,
  "water-energy": waterEnergy,
  "lightning-energy": lightningEnergy,
  "psychic-energy": psychicEnergy,
  "fighting-energy": fightingEnergy,
  "darkness-energy": darknessEnergy,
  "metal-energy": metalEnergy,
};

export function defaultArtFor(cardId: string): string | undefined {
  // Gold printings use their gold/rainbow art; if a future gold
  // printing has none yet, fall back to the base generated art.
  return DEFAULT_ART[cardId] ?? (cardId.endsWith("-gold") ? DEFAULT_ART[cardId.replace(/-gold$/, "")] : undefined);
}

// 320px thumbnail variants of the same illustrations, for grids,
// hand/board tiles, and selection menus. Full 768px art above is
// only loaded in card detail and other large views, so scrolling
// the Collection no longer decodes 117 full-size images.
import rioluThumb from "./assets/thumbs/lucario-deck/riolu.webp";
import megaLucarioExThumb from "./assets/thumbs/lucario-deck/mega-lucario-ex.webp";
import megaLucarioZExThumb from "./assets/thumbs/lucario-deck/mega-lucario-z-ex.webp";
import makuhitaThumb from "./assets/thumbs/lucario-deck/makuhita.webp";
import hariyamaThumb from "./assets/thumbs/lucario-deck/hariyama.webp";
import lunatoneThumb from "./assets/thumbs/lucario-deck/lunatone.webp";
import solrockThumb from "./assets/thumbs/lucario-deck/solrock.webp";
import sudowoodoThumb from "./assets/thumbs/lucario-deck/sudowoodo.webp";
import terrakionThumb from "./assets/thumbs/lucario-deck/stonjourner.webp";
import raltsThumb from "./assets/thumbs/roster/ralts.webp";
import kirliaThumb from "./assets/thumbs/roster/kirlia.webp";
import megaGardevoirExThumb from "./assets/thumbs/roster/mega-gardevoir-ex.webp";
import gardevoirExThumb from "./assets/thumbs/roster/gardevoir-ex.webp";
import munkidoriThumb from "./assets/thumbs/roster/munkidori.webp";
import drifloonThumb from "./assets/thumbs/roster/drifloon.webp";
import drifblimThumb from "./assets/thumbs/roster/drifblim.webp";
import mimikyuThumb from "./assets/thumbs/roster/mimikyu.webp";
import charmanderThumb from "./assets/thumbs/roster/charmander.webp";
import charmeleonThumb from "./assets/thumbs/roster/charmeleon.webp";
import megaCharizardXExThumb from "./assets/thumbs/roster/mega-charizard-x-ex.webp";
import oricorioExThumb from "./assets/thumbs/roster/oricorio-ex.webp";
import volcanionThumb from "./assets/thumbs/roster/volcanion.webp";
import magmarThumb from "./assets/thumbs/roster/magmar.webp";
import magmortarThumb from "./assets/thumbs/roster/magmortar.webp";
import electabuzzThumb from "./assets/thumbs/roster/electabuzz.webp";
import heatranThumb from "./assets/thumbs/roster/heatran.webp";
import bulbasaurThumb from "./assets/thumbs/roster/bulbasaur.webp";
import ivysaurThumb from "./assets/thumbs/roster/ivysaur.webp";
import megaVenusaurExThumb from "./assets/thumbs/roster/mega-venusaur-ex-v2.webp";
import ogerponExThumb from "./assets/thumbs/roster/ogerpon-ex.webp";
import shayminThumb from "./assets/thumbs/roster/shaymin.webp";
import tropiusThumb from "./assets/thumbs/roster/tropius.webp";
import leafeonThumb from "./assets/thumbs/roster/leafeon.webp";
import rayquazaThumb from "./assets/thumbs/roster/rayquaza.webp";
import megaRayquazaExThumb from "./assets/thumbs/roster/mega-rayquaza-ex.webp";
import latiasExThumb from "./assets/thumbs/roster/latias-ex.webp";
import dunsparceThumb from "./assets/thumbs/roster/dunsparce.webp";
import dudunsparceThumb from "./assets/thumbs/roster/dudunsparce.webp";
import pidgeyThumb from "./assets/thumbs/roster/pidgey.webp";
import pidgeottoThumb from "./assets/thumbs/roster/pidgeotto.webp";
import pidgeotExThumb from "./assets/thumbs/roster/pidgeot-ex.webp";
import pikachuThumb from "./assets/thumbs/roster/pikachu.webp";
import raichuThumb from "./assets/thumbs/roster/raichu.webp";
import eeveeThumb from "./assets/thumbs/roster/eevee.webp";
import umbreonExThumb from "./assets/thumbs/roster/umbreon-ex.webp";
import gastlyThumb from "./assets/thumbs/roster/gastly.webp";
import haunterThumb from "./assets/thumbs/roster/haunter.webp";
import megaGengarExThumb from "./assets/thumbs/roster/mega-gengar-ex-v2.webp";
import froakieThumb from "./assets/thumbs/roster/froakie.webp";
import frogadierThumb from "./assets/thumbs/roster/frogadier.webp";
import megaGreninjaExThumb from "./assets/thumbs/roster/mega-greninja-ex-v2.webp";
import staryuThumb from "./assets/thumbs/roster/staryu.webp";
import megaStarmieExThumb from "./assets/thumbs/roster/mega-starmie-ex.webp";
import mantineThumb from "./assets/thumbs/roster/mantine.webp";
import meowthExThumb from "./assets/thumbs/roster/meowth-ex.webp";
import greninjaExThumb from "./assets/thumbs/roster/greninja-ex.webp";
import dreepyThumb from "./assets/thumbs/roster/dreepy.webp";
import drakloakThumb from "./assets/thumbs/roster/drakloak.webp";
import dragapultExThumb from "./assets/thumbs/roster/dragapult-ex.webp";
import snorlaxThumb from "./assets/thumbs/roster/snorlax.webp";
import megaLucarioExGoldThumb from "./assets/thumbs/gold/mega-lucario-ex-gold.webp";
import megaLucarioZExGoldThumb from "./assets/thumbs/gold/mega-lucario-z-ex-gold.webp";
import megaGardevoirExGoldThumb from "./assets/thumbs/gold/mega-gardevoir-ex-gold.webp";
import megaCharizardXExGoldThumb from "./assets/thumbs/gold/mega-charizard-x-ex-gold.webp";
import megaVenusaurExGoldThumb from "./assets/thumbs/gold/mega-venusaur-ex-gold-v2.webp";
import megaRayquazaExGoldThumb from "./assets/thumbs/gold/mega-rayquaza-ex-gold.webp";
import megaGengarExGoldThumb from "./assets/thumbs/gold/mega-gengar-ex-gold-v2.webp";
import megaGreninjaExGoldThumb from "./assets/thumbs/gold/mega-greninja-ex-gold-v2.webp";
import megaStarmieExGoldThumb from "./assets/thumbs/gold/mega-starmie-ex-gold.webp";
import gardevoirExGoldThumb from "./assets/thumbs/gold/gardevoir-ex-gold.webp";
import oricorioExGoldThumb from "./assets/thumbs/gold/oricorio-ex-gold.webp";
import ogerponExGoldThumb from "./assets/thumbs/gold/ogerpon-ex-gold.webp";
import rayquazaGoldThumb from "./assets/thumbs/gold/rayquaza-gold.webp";
import latiasExGoldThumb from "./assets/thumbs/gold/latias-ex-gold.webp";
import pidgeotExGoldThumb from "./assets/thumbs/gold/pidgeot-ex-gold.webp";
import umbreonExGoldThumb from "./assets/thumbs/gold/umbreon-ex-gold.webp";
import meowthExGoldThumb from "./assets/thumbs/gold/meowth-ex-gold.webp";
import greninjaExGoldThumb from "./assets/thumbs/gold/greninja-ex-gold.webp";
import dragapultExGoldThumb from "./assets/thumbs/gold/dragapult-ex-gold.webp";
import professorsResearchThumb from "./assets/thumbs/trainers-energy/professors-research.webp";
import ionoThumb from "./assets/thumbs/trainers-energy/iono.webp";
import bossOrdersThumb from "./assets/thumbs/trainers-energy/boss-orders.webp";
import arvenThumb from "./assets/thumbs/trainers-energy/arven.webp";
import lillieThumb from "./assets/thumbs/trainers-energy/lillie.webp";
import dawnThumb from "./assets/thumbs/trainers-energy/dawn.webp";
import ultraBallThumb from "./assets/thumbs/trainers-energy/ultra-ball.webp";
import nestBallThumb from "./assets/thumbs/trainers-energy/nest-ball.webp";
import buddyPoffinThumb from "./assets/thumbs/trainers-energy/buddy-poffin.webp";
import rareCandyThumb from "./assets/thumbs/trainers-energy/rare-candy.webp";
import switchCardThumb from "./assets/thumbs/trainers-energy/switch.webp";
import potionThumb from "./assets/thumbs/trainers-energy/potion.webp";
import superRodThumb from "./assets/thumbs/trainers-energy/super-rod.webp";
import energyRetrievalThumb from "./assets/thumbs/trainers-energy/energy-retrieval.webp";
import earthenVesselThumb from "./assets/thumbs/trainers-energy/earthen-vessel.webp";
import nightStretcherThumb from "./assets/thumbs/trainers-energy/night-stretcher.webp";
import pokePadThumb from "./assets/thumbs/trainers-energy/poke-pad.webp";
import primeCatcherThumb from "./assets/thumbs/trainers-energy/prime-catcher.webp";
import braveryCharmThumb from "./assets/thumbs/trainers-energy/bravery-charm.webp";
import herosCapeThumb from "./assets/thumbs/trainers-energy/heros-cape.webp";
import rescueBoardThumb from "./assets/thumbs/trainers-energy/rescue-board.webp";
import muscleBandThumb from "./assets/thumbs/trainers-energy/muscle-band.webp";
import airBalloonThumb from "./assets/thumbs/trainers-energy/air-balloon.webp";
import artazonThumb from "./assets/thumbs/trainers-energy/artazon.webp";
import spikemuthGymThumb from "./assets/thumbs/trainers-energy/spikemuth-gym.webp";
import pokemonCenterThumb from "./assets/thumbs/trainers-energy/pokemon-center.webp";
import surfingBeachThumb from "./assets/thumbs/trainers-energy/surfing-beach.webp";
import jetEnergyThumb from "./assets/thumbs/trainers-energy/jet-energy.webp";
import luminousEnergyThumb from "./assets/thumbs/trainers-energy/luminous-energy.webp";
import mistEnergyThumb from "./assets/thumbs/trainers-energy/mist-energy.webp";
import grassEnergyThumb from "./assets/thumbs/trainers-energy/grass-energy.webp";
import fireEnergyThumb from "./assets/thumbs/trainers-energy/fire-energy.webp";
import waterEnergyThumb from "./assets/thumbs/trainers-energy/water-energy.webp";
import lightningEnergyThumb from "./assets/thumbs/trainers-energy/lightning-energy.webp";
import psychicEnergyThumb from "./assets/thumbs/trainers-energy/psychic-energy.webp";
import fightingEnergyThumb from "./assets/thumbs/trainers-energy/fighting-energy.webp";
import darknessEnergyThumb from "./assets/thumbs/trainers-energy/darkness-energy.webp";
import metalEnergyThumb from "./assets/thumbs/trainers-energy/metal-energy.webp";

export const DEFAULT_THUMB: Record<string, string> = {
  "riolu": rioluThumb,
  "mega-lucario-ex": megaLucarioExThumb,
  "mega-lucario-z-ex": megaLucarioZExThumb,
  "makuhita": makuhitaThumb,
  "hariyama": hariyamaThumb,
  "lunatone": lunatoneThumb,
  "solrock": solrockThumb,
  "sudowoodo": sudowoodoThumb,
  "terrakion": terrakionThumb,
  "ralts": raltsThumb,
  "kirlia": kirliaThumb,
  "mega-gardevoir-ex": megaGardevoirExThumb,
  "gardevoir-ex": gardevoirExThumb,
  "munkidori": munkidoriThumb,
  "drifloon": drifloonThumb,
  "drifblim": drifblimThumb,
  "mimikyu": mimikyuThumb,
  "charmander": charmanderThumb,
  "charmeleon": charmeleonThumb,
  "mega-charizard-x-ex": megaCharizardXExThumb,
  "oricorio-ex": oricorioExThumb,
  "volcanion": volcanionThumb,
  "magmar": magmarThumb,
  "magmortar": magmortarThumb,
  "electabuzz": electabuzzThumb,
  "heatran": heatranThumb,
  "bulbasaur": bulbasaurThumb,
  "ivysaur": ivysaurThumb,
  "mega-venusaur-ex": megaVenusaurExThumb,
  "ogerpon-ex": ogerponExThumb,
  "shaymin": shayminThumb,
  "tropius": tropiusThumb,
  "leafeon": leafeonThumb,
  "rayquaza": rayquazaThumb,
  "mega-rayquaza-ex": megaRayquazaExThumb,
  "latias-ex": latiasExThumb,
  "dunsparce": dunsparceThumb,
  "dudunsparce": dudunsparceThumb,
  "pidgey": pidgeyThumb,
  "pidgeotto": pidgeottoThumb,
  "pidgeot-ex": pidgeotExThumb,
  "pikachu": pikachuThumb,
  "raichu": raichuThumb,
  "eevee": eeveeThumb,
  "umbreon-ex": umbreonExThumb,
  "gastly": gastlyThumb,
  "haunter": haunterThumb,
  "mega-gengar-ex": megaGengarExThumb,
  "froakie": froakieThumb,
  "frogadier": frogadierThumb,
  "mega-greninja-ex": megaGreninjaExThumb,
  "staryu": staryuThumb,
  "mega-starmie-ex": megaStarmieExThumb,
  "mantine": mantineThumb,
  "meowth-ex": meowthExThumb,
  "greninja-ex": greninjaExThumb,
  "dreepy": dreepyThumb,
  "drakloak": drakloakThumb,
  "dragapult-ex": dragapultExThumb,
  "snorlax": snorlaxThumb,
  "mega-lucario-ex-gold": megaLucarioExGoldThumb,
  "mega-lucario-z-ex-gold": megaLucarioZExGoldThumb,
  "mega-gardevoir-ex-gold": megaGardevoirExGoldThumb,
  "mega-charizard-x-ex-gold": megaCharizardXExGoldThumb,
  "mega-venusaur-ex-gold": megaVenusaurExGoldThumb,
  "mega-rayquaza-ex-gold": megaRayquazaExGoldThumb,
  "mega-gengar-ex-gold": megaGengarExGoldThumb,
  "mega-greninja-ex-gold": megaGreninjaExGoldThumb,
  "mega-starmie-ex-gold": megaStarmieExGoldThumb,
  "gardevoir-ex-gold": gardevoirExGoldThumb,
  "oricorio-ex-gold": oricorioExGoldThumb,
  "ogerpon-ex-gold": ogerponExGoldThumb,
  "rayquaza-gold": rayquazaGoldThumb,
  "latias-ex-gold": latiasExGoldThumb,
  "pidgeot-ex-gold": pidgeotExGoldThumb,
  "umbreon-ex-gold": umbreonExGoldThumb,
  "meowth-ex-gold": meowthExGoldThumb,
  "greninja-ex-gold": greninjaExGoldThumb,
  "dragapult-ex-gold": dragapultExGoldThumb,
  "professors-research": professorsResearchThumb,
  "iono": ionoThumb,
  "boss-orders": bossOrdersThumb,
  "arven": arvenThumb,
  "lillie": lillieThumb,
  "dawn": dawnThumb,
  "ultra-ball": ultraBallThumb,
  "nest-ball": nestBallThumb,
  "buddy-poffin": buddyPoffinThumb,
  "rare-candy": rareCandyThumb,
  "switch": switchCardThumb,
  "potion": potionThumb,
  "super-rod": superRodThumb,
  "energy-retrieval": energyRetrievalThumb,
  "earthen-vessel": earthenVesselThumb,
  "night-stretcher": nightStretcherThumb,
  "poke-pad": pokePadThumb,
  "prime-catcher": primeCatcherThumb,
  "bravery-charm": braveryCharmThumb,
  "heros-cape": herosCapeThumb,
  "rescue-board": rescueBoardThumb,
  "muscle-band": muscleBandThumb,
  "air-balloon": airBalloonThumb,
  "artazon": artazonThumb,
  "spikemuth-gym": spikemuthGymThumb,
  "pokemon-center": pokemonCenterThumb,
  "surfing-beach": surfingBeachThumb,
  "jet-energy": jetEnergyThumb,
  "luminous-energy": luminousEnergyThumb,
  "mist-energy": mistEnergyThumb,
  "grass-energy": grassEnergyThumb,
  "fire-energy": fireEnergyThumb,
  "water-energy": waterEnergyThumb,
  "lightning-energy": lightningEnergyThumb,
  "psychic-energy": psychicEnergyThumb,
  "fighting-energy": fightingEnergyThumb,
  "darkness-energy": darknessEnergyThumb,
  "metal-energy": metalEnergyThumb,
};

export function defaultThumbFor(cardId: string): string | undefined {
  return DEFAULT_THUMB[cardId] ?? (cardId.endsWith("-gold") ? DEFAULT_THUMB[cardId.replace(/-gold$/, "")] : undefined) ?? defaultArtFor(cardId);
}

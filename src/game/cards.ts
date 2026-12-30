// Local card database for the prototype.
//
// Ability audit (2026-12-26): every Pokémon below is aligned to a real
// current printing (set/number in `setLabel`), including its printed
// Ability — or lack of one. Headline Mega Evolution ex that are
// attack-only on the real card (Mega Lucario ex, Mega Gardevoir ex,
// Mega Charizard X ex) stay attack-only; the Ability engine comes from
// their supporting lines, exactly like the real decks. Card text is
// paraphrased, but mechanics match the printed card; every Ability here
// is implemented in engine.ts (activated, passive, and triggered).
// Sources are recorded in DATA-PLAN.md.

import { GOLD_CHASE_RATE } from "./card-economy";

export type EnergyType =
  | "Grass" | "Fire" | "Water" | "Lightning" | "Psychic"
  | "Fighting" | "Darkness" | "Metal" | "Dragon" | "Colorless";

export type Status = "Poisoned" | "Burned" | "Paralyzed" | "Asleep" | "Confused";
export type Rarity =
  | "Common" | "Uncommon" | "Rare" | "Ultra Rare" | "Mega Hyper Rare"
  // Mega Celebrations printings. `megaTier` (below) is the source of
  // truth for pack pools / exclusion; rarity is display + sell value.
  | "Illustration Rare" | "Special Illustration Rare" | "Futuristic Rare"
  | "Classic Collection" | "Pikachu Rare" | "RGB Rare";
export type MegaTier = "IR" | "SIR" | "FUR" | "Classic" | "Pikachu" | "RGB";
export type Category = "Pokemon" | "Trainer" | "Energy";

export type Effect =
  | { kind: "draw"; n: number }
  | { kind: "healSelf"; n: number }
  | { kind: "benchDamage"; n: number } // choose 1 of opponent's Benched (damage)
  | { kind: "eachBenchDamage"; n: number }
  | { kind: "damageAnyOpponent"; n: number; applyWeakResist?: boolean } // 1 of opponent's Pokémon (damage); Explosion Y applies Weakness/Resistance only to Active
  | { kind: "damageTwoOpponent"; n: number } // 2 of opponent's Pokémon (damage)
  | { kind: "countersActive"; n: number } // damage counters on opponent's Active
  | { kind: "countersBench"; n: number } // damage counters on 1 Benched (full amount on one target)
  | { kind: "coinBonus"; flips: number; perHeads: number }
  | { kind: "coinFail" } // tails: attack does nothing
  | { kind: "status"; status: Status }
  | { kind: "statusCoin"; status: Status }
  | { kind: "discardEnergySelf"; n: number }
  | { kind: "discardEnergyOpponent"; n: number }
  | { kind: "attachFromDiscardBench"; energy: EnergyType; n: number }
  | { kind: "attachFromDiscardSelf"; energy: EnergyType; n: number }
  | { kind: "attachFromDeckEachBench"; energy: EnergyType }
  | { kind: "scaleEnergyInPlay"; energy: EnergyType; per: number }
  | { kind: "scaleEnergyTypesInPlay"; energies: EnergyType[]; per: number }
  | { kind: "discardEnergyForDamage"; energy: EnergyType; per: number } // from among your Pokémon
  | { kind: "discardSelfEnergyForDamage"; per: number } // Basic Energy from this Pokémon
  | { kind: "cannotUseNextTurn" } // this attack next turn
  | { kind: "cannotAttackNextTurn" } // any attack next turn
  | { kind: "recoil"; n: number }
  | { kind: "switchSelf" }
  | { kind: "gust" }
  | { kind: "bonusPerBench"; per: number }
  | { kind: "bonusVsEx"; n: number } // Dancing Fist: +n if opponent's Active is a Pokémon ex
  | { kind: "bonusPerActiveEnergy"; per: number } // per Energy on both Actives
  | { kind: "scalePerNamedInPlay"; names: string[]; per: number }
  | { kind: "damageEachNamedOwn"; names: string[]; n: number }
  | { kind: "shieldNextTurn"; n: number }
  | { kind: "preventNextTurn" } // coin flip: prevent damage/effects next turn
  | { kind: "searchEnergyToHand"; n: number }
  | { kind: "searchAnyCard"; n?: number; optional?: boolean } // up to n cards (default 1) to hand; optional = "you may search" (decline BEFORE looking)
  | { kind: "searchPokemonToHand"; n: number; resistance?: EnergyType } // Summoning Jutsu: up to n Pokémon to hand; Fletchling Chirp filters by Resistance
  | { kind: "returnEnergyForBonus"; energy: EnergyType; bonus: number } // Ninja Spinner: may return 1 Energy for +bonus
  | { kind: "returnSelfToHand" } // Tuck Tail: this Pokémon + attached cards to hand
  | { kind: "searchBenchBasics"; n: number; name?: string }
  | { kind: "attachGrassHealBench" } // Leaflet Blessings
  | { kind: "attachEnergyHealSelf"; n: number } // But First, Food
  | { kind: "returnEnergyToHand"; energy: EnergyType; n: number }
  | { kind: "moveEnergySelfToBench" }
  | { kind: "cantRetreatNextTurn" }
  | { kind: "cureSelf" }
  | { kind: "takePrize" }
  | { kind: "discardStadium" }
  | { kind: "requiresAllyBench"; name: string } // attack does nothing without it
  | { kind: "coinRecoil"; n: number }
  | { kind: "statusSelf"; status: Status }
  // Tidehaven (City #2) additions
  | { kind: "bonusIfDamaged"; who: "defending" | "self"; n: number }
  | { kind: "scalePerOpponentHand"; per: number }
  | { kind: "millTopForDamage"; mill: number; energy: EnergyType; per: number }
  | { kind: "bonusPerSelfEnergy"; energy: EnergyType; per: number } // +per for each such Energy on this Pokémon
  | { kind: "scalePerSelfEnergy"; energy: EnergyType; per: number } // per × count is the damage
  | { kind: "coinDiscardOpponentEnergy" }
  | { kind: "riptide"; energy: EnergyType; per: number }
  | { kind: "bonusIfEnergyInPlayAtLeast"; energy: EnergyType; count: number; bonus: number }
  | { kind: "attackLockCoin"; flips: number } // Defending must flip all heads to attack next turn
  | { kind: "preventNextTurnIfKO" }
  // Stillfist Sanctuary (City 2) additions
  | { kind: "countersPerHandCard"; per: number } // Alakazam Powerful Hand: counters on Defending per card in your hand
  | { kind: "scalePerBenchMegaEx"; per: number } // Oranguru Sage's Command
  | { kind: "drawUntil"; n: number } // Mismagius ex Hexa-Magic
  | { kind: "discardSelfEnergyChoiceForDamage"; max: number; per: number } // Mega Diancie ex Garland Ray
  | { kind: "discardHandEnergyForBonus"; max: number; per: number } // Mega Clefable ex Shooting Moons
  | { kind: "bonusPerDefendingEnergy"; per: number } // Meowstic/Jynx Psychic
  | { kind: "countersAnyOpponent"; n: number } // Bramblin Sneaky Placement
  | { kind: "damageEachOpponent"; n: number; applyWeakResist?: boolean } // Hitmonlee Twister Kick (no W/R); Hail/Spinning Tail opt in
  | { kind: "shuffleHandDrawSelf"; n: number } // Hitmontop Spin and Draw
  | { kind: "flipUntilTails"; per: number } // Tyrogue Pow-Pow Punching
  | { kind: "exactHandGate"; n: number } // Medicham Seventh Kick: attack does nothing unless hand size is exactly n
  | { kind: "discardCountGate"; energy: EnergyType; count: number } // Coalossal Tar Cannon
  | { kind: "bonusVsStage2"; n: number } // Regirock ex Giant Rock
  | { kind: "stadiumBonusDiscard"; bonus: number } // Mega Hawlucha ex Somersault Dive
  | { kind: "nullifyingZero"; n: number } // Mega Zygarde ex: flip per opposing Pokémon, heads = n damage
  | { kind: "excitedPunch" } // Hitmonchan: +60 next turn if it uses this attack again
  // Emberloft (City 3) additions
  | { kind: "discardHandEnergyGate"; energy: EnergyType; n: number } // Ceruledge Infernal Slash: discard exactly n Basic Energy of type from hand, else nothing
  | { kind: "moveBenchDamageToActive" } // Ninetales Nine-Tailed Transfer: move all counters from 1 Benched own to opponent's Active
  | { kind: "scaleAllEnergyInPlay"; per: number } // Delphox Energized Storm: per × Energy attached to ALL Pokémon
  | { kind: "attackDebuffNextTurn"; n: number } // Mega Pyroar ex Ferocious Bellow: Defending's attacks do n less next turn
  | { kind: "minusPerSelfCounter"; per: number } // Mega Pyroar ex Fiery Big Bang: −per per damage counter on itself
  | { kind: "bonusIfStatus"; status: Status; n: number } // Mega Camerupt ex Roasting Heat
  | { kind: "bonusIfSelfStatus"; statuses: Status[]; n: number } // Larry's Staraptor Facade
  | { kind: "healAllOwn"; n: number } // Ethan's Ho-Oh ex Shining Feathers
  | { kind: "discardOpponentTools" } // Spearow Pluck: before damage, discard all Tools from opponent's Active
  | { kind: "requiresStadium" } // Fan Rotom Assault Landing: nothing without a Stadium
  | { kind: "prizeCountGate"; counts: number[] } // Hop's Cramorant: nothing unless opponent has exactly one of these Prize counts left
  // Mega Celebrations additions
  | { kind: "scalePerPrizesTaken"; per: number } // Fuecoco ex Cheerful Flame
  | { kind: "scalePerPrizesRemaining"; per: number } // Buzzwole-GX Absorption-GX (your remaining Prizes)
  | { kind: "damageAnyPerSelfCounter"; per: number } // Greninja ex Stealthy Slash: per counter on itself, to 1 opposing Pokémon
  | { kind: "damageEachOpponentEx"; n: number } // Mewtwo ex Photon Bullets
  | { kind: "searchSupporterToHand" } // Lapras Ferry Across (committed search)
  | { kind: "discardTopPickOne"; mill: number } // Morpeko Select a Snack
  | { kind: "shuffleSelfIntoDeck" } // Drifloon Float Up (choice.count 0 declines)
  | { kind: "returnSelfBottomDeck" } // Uxie Psychic Restore (choice.count 0 declines)
  | { kind: "bonusLastTurnDamageTaken" } // Lycanroc Counter
  | { kind: "oppShuffleHandDraw"; n: number } // Scraggy Nitpick
  | { kind: "scalePerHandCard"; per: number } // Galarian Meowth Treasure Rush
  | { kind: "scalePerSelfEnergyAny"; per: number } // Delcatty Max Energy Source / Dark Tyranitar Grind
  | { kind: "celebration30" } // Gholdengo Celebration: exactly 30 in hand → 2 Prizes, shuffle hand in
  | { kind: "attachHandEnergyAny" } // Pikachu ex Night Zip-Zap Frenzy (choice.count caps how many)
  | { kind: "scalePerEnergyTypesAttachedAll"; per: number } // Sylveon ex Colorful Harmony
  | { kind: "recoverDragonBench"; n: number } // Salamence ex Booming Call (any Dragon Pokémon, any stage)
  | { kind: "millSelfTop"; n: number } // Salamence ex Dragon Pulse
  | { kind: "healAllBoth"; n: number } // Erika's Jigglypuff Group Therapy
  | { kind: "bonusIfDefendingUndamaged"; n: number } // Erika's Jigglypuff Pulled Punch
  | { kind: "flipPerOwnPokemon"; per: number } // Sneasel Beat Up
  | { kind: "healingWater" } // Shining Celebi: heal 1 Benched = 10 × Water attached to Celebi
  | { kind: "miracleLeaf" } // Shining Celebi: flip per Energy on Defending; ≥1 heads → Asleep/Confused/Poisoned (choice.cardId)
  | { kind: "bonusVsEvolved"; n: number } // Scizor ex Cross-Cut
  | { kind: "discardAnyEnergyForDamage"; per: number } // Metagross δ Crush and Burn (choice.count)
  | { kind: "moveAllEnergySelfToBench" } // Palkia LV.X Hydro Reflect (choice.count 0 declines)
  | { kind: "toxicPoison"; counters: number } // Crobat G Toxic Fang: Poisoned, that many counters between turns
  | { kind: "hurlIntoDarkness" } // Gengar Prime: look at opponent's hand, Pokémon → Lost Zone up to Psychic attached
  | { kind: "countersDistribute"; n: number } // Gengar Prime Cursed Drop (choice target/secondary/count split)
  | { kind: "lostZoneSelfEnergy"; n: number } // LEGEND Lost Crisis
  | { kind: "moveCountersOpponent" } // LEGEND Moon's Invite (choice target/secondary/count)
  | { kind: "millTopAttachEnergy"; mill: number } // Rayquaza-EX Celestial Roar
  | { kind: "dragonBurst"; types: EnergyType[]; per: number } // Rayquaza-EX: discard all Basic R or all Basic L (choice.cardId)
  | { kind: "searchAttachEnergyDeck"; n: number; energy?: EnergyType; target?: "any" | "one" | "V" } // Solgaleo-GX / Pikachu & Zekrom-GX / Arceus VSTAR (adapted) / Arceus V
  | { kind: "tagBoltBench"; extraEnergy: EnergyType; extra: number; n: number } // Pikachu & Zekrom-GX Tag Bolt-GX
  | { kind: "copyBenchAttack" } // Mew VMAX Cross Fusion Strike (adapted: any Benched Pokémon; choice secondaryUid/count)
  | { kind: "coinBothHeadsBonus"; n: number } // Magikarp Expert Splasher
  | { kind: "revealOpponentHand" } // Pikachu 04 Peer At
  | { kind: "weaknessOverride"; type: EnergyType } // Pikachu 18 Overwriting Bolt
  | { kind: "flipUntilTailsAttachEnergy"; energy: EnergyType } // Pikachu 20 Charge-Up Dash
  | { kind: "recoverEnergyDiscardToHand"; n: number } // Pikachu 26 Store Up
  | { kind: "bonusPerSelfCounter"; per: number } // Pikachu 30 Angry Bolt
  | { kind: "discardAllEnergyTypeSelf"; energy: EnergyType } // Pikachu 29 Lightning Crash
  | { kind: "millOpponentFlipPerNamed"; name: string; mill: number } // Maushold Gnaw Together
  | { kind: "coinDiscardOpponentHand" } // Gimmighoul Astonish
  | { kind: "attachFromDeckSelf"; energy: EnergyType; n: number }; // Lampent Flame Charge

export interface Attack {
  name: string;
  cost: EnergyType[];
  damage: number; // 0 with scaling effects
  damageLabel?: string;
  text: string;
  effects?: Effect[];
  ignoreWeakResist?: boolean;
  ignoreResistance?: boolean; // Naclstack Rock Hurl: Resistance only
  ignoreEffects?: boolean; // Nebula Beam: damage ignores effects on the Defending Pokémon
  reducedCostIfDamaged?: EnergyType[]; // Crawdaunt Cutting Riposte: cheaper while it has damage counters
  gx?: boolean; // GX attack: 1 per game (separate from the VSTAR Power flag)
}

// Every printed Ability in the pool, by category:
//  activated  — used during your turn (once per Pokémon, once per name,
//               or as often as you like, as printed)
//  passive    — always on while in play
//  triggered  — fires on an event (played to Bench, evolved, KO'd)
export type AbilityEffect =
  // activated
  | { kind: "lunarCycle" } // Lunatone: if Solrock in play, discard Basic Fighting from hand, draw 3 (once per name)
  | { kind: "discardDraw"; discard: number; draw: number } // Kirlia Refinement
  | { kind: "psychicEmbrace" } // Gardevoir ex: as often as you like, Basic Psychic from discard to a Psychic Pokémon, 2 counters
  | { kind: "moveDamage"; max: number } // Munkidori Adrena-Brain (needs Darkness attached)
  | { kind: "excitedTurbo" } // Oricorio ex: as often as you like, if Fire Mega ex in play, Basic Fire from hand to Benched Fire
  | { kind: "buddyBoost" } // Magmortar: Basic Fire and/or Basic Lightning from hand to Electivire/Magmortar
  | { kind: "solarTransfer" } // Mega Venusaur ex: as often as you like, move Basic Grass between your Pokémon
  | { kind: "tealDance" } // Ogerpon ex: Basic Grass from hand to self, then draw
  | { kind: "runAwayDraw"; n: number } // Dudunsparce: draw, then shuffle self in
  | { kind: "quickSearch" } // Pidgeot ex (once per name)
  | { kind: "flipTheScript" } // Fezandipiti ex: if your Pokémon KO'd on opponent's last turn, draw 3 (once per name)
  | { kind: "reconDirective" } // Drakloak: look at top 2, take 1, bottom the other
  | { kind: "mortalShuriken"; counters?: number; activeOnly?: boolean } // Mega Greninja ex (6, Active) / Greninja Water Shuriken (3) / Greninja BREAK Giant Water Shuriken (6, Active)
  | { kind: "auraSeeker" } // Mega Lucario Z ex: while Active, search deck for a Supporter
  | { kind: "washOut" } // Dewgong: as often as you like, move a Water Energy from a Benched Pokémon to your Active
  | { kind: "gushingPump" } // Blastoise: Water Pokémon attacks do +30 to Benched Pokémon (doesn't stack)
  // passive
  | { kind: "preventExDamage" } // Mimikyu Safeguard
  | { kind: "flowerCurtain" } // Shaymin: protect Benched non-Rule-Box Pokémon
  | { kind: "curativeBower" } // Tropius: your Pokémon with Grass Energy can't be Confused
  | { kind: "freeRetreatBasics" } // Latias ex Skyliner
  | { kind: "agile" } // Charmander: no Retreat Cost with no Energy attached
  | { kind: "vamoose" } // Sudowoodo: no Retreat Cost while damaged
  | { kind: "boostedEvolution" } // Eevee: can evolve first turn / turn played while Active
  | { kind: "shadowyConcealment" } // Mega Gengar ex: opponent takes 1 fewer Prize for Darkness KO'd by ex attack
  // triggered
  | { kind: "heaveHoCatcher" } // Hariyama: when played to evolve, may gust
  | { kind: "rulersRoar" } // Mega Rayquaza ex: when played to Bench, top 4 → attach a Basic Energy found
  | { kind: "electricalGrounding" } // Raichu: when your Pokémon KO'd by attack damage, move a Lightning Energy to Raichu
  | { kind: "lastDitchCatch" } // Meowth ex: when played to Bench, search deck for a Supporter
  | { kind: "damp" } // Psyduck/Golduck passive: Abilities requiring self-KO can't be used (none in pool yet; gate is live in abilityUsable)
  | { kind: "fallBackToReload" } // Clawitzer triggered: Active→Bench, attach up to 2 Basic Water from hand
  // Stillfist Sanctuary additions
  | { kind: "evolveDraw"; n: number } // Kadabra/Alakazam Psychic Draw (triggered on evolve)
  | { kind: "swirlingProse" } // Mismagius ex: opponent's new Active Confused when theirs moves to Bench (passive trigger)
  | { kind: "diamondCoat"; n: number } // Mega Diancie ex: takes n less damage from attacks
  | { kind: "luminousWing" } // Mega Clefable ex: prevent effects of opponent's Abilities done to it
  | { kind: "energizedSteps" } // Grumpig: on evolve, top 4 → attach Basic Energy found
  | { kind: "prisonPanic" } // Brambleghast: on evolve, opponent's Active Confused
  | { kind: "powerfulASalt"; n: number } // Garganacl: your Fighting attacks +n vs Active
  | { kind: "counterattack"; counters: number } // Hitmonchan: 3 counters on attacker when damaged by attack
  | { kind: "sandyFlapping" } // Flygon: on evolve (or KO'd while Active), mill opponent top 2
  | { kind: "tenaciousBody" } // Mega Hawlucha ex: coin flip to survive KO at 10 HP
  // Emberloft (City 3) additions
  | { kind: "flaringMagic"; n: number } // Delphox: discard Basic Fire from hand, draw until n
  | { kind: "goldenFlame" } // Ethan's Ho-Oh ex: attach up to 2 Basic Fire from hand to 1 Benched Ethan's Pokémon
  | { kind: "skyHunt" } // Talonflame: flip a coin, heads discard a random card from opponent's hand
  | { kind: "fanCall" } // Fan Rotom: first turn only, search up to 3 Colorless ≤100 HP to hand (once per name)
  | { kind: "jewelSeeker" } // Noctowl: on evolve, search up to 2 Trainer cards (printed Tera condition dropped in-game)
  // Mega Celebrations additions
  | { kind: "scaleUp"; energy: EnergyType; count: number; hp: number } // Alolan Exeggutor: +250 HP with 6+ Grass attached (passive)
  | { kind: "birdFlapping"; energy: EnergyType; allies: string[] } // Moltres/Articuno/Zapdos: if the other two birds in play, attach Basic Energy of type from hand to self
  | { kind: "memoryHelix" } // Mew ex: can use attacks of your Benched Pokémon (passive, pay costs)
  | { kind: "faintingSpell" } // Gengar ex: KO'd by attack damage → flip, heads attacker is KO'd (triggered)
  | { kind: "energyBurn" } // Charizard: all Energy on it provides Fire this turn (off with a Special Condition)
  | { kind: "energyDraw" } // Delcatty: discard an Energy from hand, draw up to 3 (choice.count; off with a Special Condition)
  | { kind: "dangerPerception"; hpAtMost: number; bonus: number } // Scizor ex: attacks +40 at ≤60 HP remaining (passive)
  | { kind: "deltaControl" } // Metagross δ: look at top 4, 1 to hand, rest to bottom (choice.cardId / SEARCH_FAIL)
  | { kind: "restructure" } // Palkia LV.X: opponent switches your Active↔Bench, then you switch Defending↔their Bench
  | { kind: "setUp" } // Uxie: when played to Bench, draw until 7 (triggered)
  | { kind: "flashBite" } // Crobat G: when played to Bench, 1 counter on 1 opposing Pokémon (triggered)
  | { kind: "catastrophe" } // Gengar Prime: while Active, opponent's KO'd Pokémon go to the Lost Zone (passive)
  | { kind: "crystalType" } // Lugia: attaching Basic Fire/Water/Psychic from hand makes it that type until end of turn (passive)
  | { kind: "redSignal" } // Genesect-EX, adapted: attach Basic Grass from hand to it, then gust
  | { kind: "ultraRoad" } // Solgaleo-GX: switch Active↔Bench
  | { kind: "intrepidSword" } // Zacian V: look at top 3, attach Metal found to self, rest to hand, turn ends
  | { kind: "starbirth" } // Arceus VSTAR Power: search 2 cards, 1 VSTAR Power per game
  | { kind: "lonelyGaze"; n: number } // Pikachu 06: opponent's Active attacks do n less while this is Active (passive)
  | { kind: "keepHidden" } // Pikachu 11: prevent damage/effects to it while Benched (passive)
  | { kind: "transback" }; // Palkia: when played to Bench, may switch with Active (triggered; choice.count 0 declines)

export interface Ability {
  name: string;
  text: string;
  effect: AbilityEffect;
  kind: "activated" | "passive" | "triggered";
  oncePerName?: boolean; // "You can't use more than 1 [name] Ability each turn"
  asOften?: boolean; // "As often as you like during your turn"
  vstarPower?: boolean; // VSTAR Power: 1 per game (separate from the GX attack flag)
}

export type TrainerEffect =
  | { kind: "discardHandDraw"; n: number }
  | { kind: "shuffleHandDrawPrizes" } // Iono-style
  | { kind: "shuffleHandDraw"; n: number; nIfFullPrizes?: number }
  | { kind: "gust" }
  | { kind: "gustAndSwitch" }
  | { kind: "searchPokemon"; filter: "any" | "basic" | "evolution" | "noRuleBox"; to: "hand" | "bench"; discardCost?: number }
  | { kind: "searchBasicsBench"; maxHp: number; n: number }
  | { kind: "searchItemOrTool" }
  | { kind: "rareCandy" }
  | { kind: "switchOwn" }
  | { kind: "healPokemon"; n: number }
  | { kind: "recoverFromDiscard"; n: number; mode: "shuffleDeck" | "toHand" }
  | { kind: "energyFromDiscard"; n: number }
  | { kind: "searchEnergy"; n: number; discardCost?: number }
  | { kind: "greatHaulNet" } // shuffle up to 3 Water Pokémon and/or up to 3 Basic Water Energy from discard into deck
  | { kind: "wallysCompassion" } // heal all damage from a Mega ex; return its Energy to hand
  | { kind: "switchOwnDrawUntil"; n: number } // Surfer
  | { kind: "healAndCure"; n: number } // Meditation Bell (Stillfist)
  | { kind: "searchTwoTypes" } // Master's Lesson (Stillfist): up to 2 Pokémon of different types
  // Mega Celebrations Classic Trainers
  | { kind: "mistyWaterBonus"; discardCost: number } // Misty, adapted: +20 to your Water Pokémon's attacks this turn
  | { kind: "nShuffleDrawPrizes" }; // N: each player shuffles hand in, draws = own remaining Prizes

export interface CardDef {
  id: string;
  name: string;
  category: Category;
  sub: string; // Basic / Stage 1 / Stage 2 / BREAK / LV.X / LEGEND / VMAX / VSTAR / Item / Supporter / Tool / Stadium / Basic Energy / Special Energy
  type?: EnergyType;
  types?: EnergyType[]; // dual-type Pokémon (Metagross δ Lightning/Metal, LEGEND Darkness/Psychic); `type` stays the primary
  hp?: number;
  evolvesFrom?: string; // card name
  retreat?: number;
  weakness?: EnergyType;
  weaknesses?: EnergyType[]; // dual Weakness (LEGEND: Fighting + Psychic)
  resistance?: EnergyType;
  resistances?: EnergyType[];
  prize: number; // 1, 2 (ex/EX/GX/V/VSTAR/LEGEND), 3 (Mega ex/Tag Team/VMAX)
  ruleBox?: boolean; // explicit Rule Box (ex/EX/GX/V/VMAX/VSTAR/Tag Team/LEGEND yes; Prime/BREAK/LV.X/Shining/Crystal/SP/δ no). Defaults to prize >= 2.
  copyLimit?: number; // per-printing deck cap below 4 (Shining Celebi 1, each LEGEND half 2)
  legendHalf?: "top" | "bottom"; // LEGEND: both halves Bench together as 1 Pokémon
  legendPartner?: string; // card id of the other LEGEND half
  inheritsUnder?: boolean; // BREAK / LV.X: retain the attacks, Abilities, Weakness, Resistance, Retreat of the card under it
  megaTier?: MegaTier; // Mega Celebrations printing tier; source of truth for pack/exclusion (exactly 93 printings)
  rarity: Rarity;
  attacks: Attack[];
  ability?: Ability;
  abilities?: Ability[]; // additional Abilities beyond `ability`
  tera?: boolean; // Tera rule: prevent damage while on the Bench
  trainerEffect?: TrainerEffect;
  trainerText?: string;
  toolEffect?: { hpBonus?: number; damageBonus?: number; damageBonusIfBehind?: number; retreatReduction?: number; focusSash?: boolean };
  stadiumEffect?: { kind: "searchBasicBench" | "searchTypeHand" | "healActive" | "switchWater" | "retreatReductionTypes"; type?: EnergyType; types?: EnergyType[]; n?: number };
  energyProvides?: EnergyType[]; // ["Colorless"] special, or type; Luminous = all
  energyText?: string;
  setLabel: string; // real source printing, e.g. "Mega Evolution 77"
}

const P = (
  id: string, name: string, sub: string, type: EnergyType, hp: number,
  opts: Partial<CardDef> & { attacks: Attack[] },
): CardDef => ({
  id, name, category: "Pokemon", sub, type, hp,
  retreat: 1, prize: 1, rarity: "Common", setLabel: "Prototype Pool",
  ...opts,
});

const T = (
  id: string, name: string, sub: string, rarity: Rarity,
  trainerText: string, trainerEffect: TrainerEffect, extra?: Partial<CardDef>,
): CardDef => ({
  id, name, category: "Trainer", sub, prize: 0, rarity,
  attacks: [], trainerText, trainerEffect, setLabel: "Prototype Pool", ...extra,
});

const E = (id: string, name: string, type: EnergyType): CardDef => ({
  id, name, category: "Energy", sub: "Basic Energy", type, prize: 0,
  rarity: "Common", attacks: [], energyProvides: [type], setLabel: "Prototype Pool",
});

const A = (
  name: string, kind: Ability["kind"], text: string, effect: AbilityEffect,
  extra?: Partial<Ability>,
): Ability => ({ name, kind, text, effect, ...extra });

// Mega Celebrations tier/rarity shorthands (megaTier is the contract).
const M_IR = { megaTier: "IR", rarity: "Illustration Rare" } as const;
const M_SIR = { megaTier: "SIR", rarity: "Special Illustration Rare" } as const;
const M_FUR = { megaTier: "FUR", rarity: "Futuristic Rare" } as const;
const M_CLASSIC = { megaTier: "Classic", rarity: "Classic Collection" } as const;
const M_PIKA = { megaTier: "Pikachu", rarity: "Pikachu Rare" } as const;
const M_RGB = { megaTier: "RGB", rarity: "RGB Rare" } as const;

export const CARDS: CardDef[] = [
  // ---------- Fighting starter line (Mega Evolution) ----------
  P("riolu", "Riolu", "Basic", "Fighting", 80, {
    weakness: "Psychic", retreat: 2, setLabel: "Mega Evolution 76",
    attacks: [
      { name: "Accelerating Stab", cost: ["Fighting"], damage: 30, text: "During your next turn, this Pokémon can't use Accelerating Stab.", effects: [{ kind: "cannotUseNextTurn" }] },
    ],
  }),
  P("mega-lucario-ex", "Mega Lucario ex", "Stage 1", "Fighting", 340, {
    evolvesFrom: "Riolu", retreat: 2, weakness: "Psychic", prize: 3, rarity: "Ultra Rare", setLabel: "Mega Evolution 77",
    // No Ability on the real card — attack-only, as printed.
    attacks: [
      { name: "Aura Jab", cost: ["Fighting"], damage: 130, text: "Attach up to 3 Basic Fighting Energy cards from your discard pile to your Benched Pokémon in any way you like.", effects: [{ kind: "attachFromDiscardBench", energy: "Fighting", n: 3 }] },
      { name: "Mega Brave", cost: ["Fighting", "Fighting"], damage: 270, text: "During your next turn, this Pokémon can't use Mega Brave.", effects: [{ kind: "cannotUseNextTurn" }] },
    ],
  }),
  // Flowing Fists preview (English set expected Feb 2027): the first
  // Z Mega Evolution card. Stats/Ability/attack match the revealed
  // 058/080 printing; text paraphrased. Sources in DATA-PLAN.md.
  P("mega-lucario-z-ex", "Mega Lucario Z ex", "Stage 1", "Metal", 330, {
    evolvesFrom: "Riolu", retreat: 2, weakness: "Fire", resistance: "Grass",
    prize: 3, rarity: "Ultra Rare", setLabel: "Flowing Fists 058 · Preview",
    ability: {
      name: "Aura Seeker", kind: "activated",
      text: "Once during your turn, if this Pokémon is in the Active Spot, you may search your deck for a Supporter card, reveal it, and put it into your hand. Then, shuffle your deck.",
      effect: { kind: "auraSeeker" },
    },
    attacks: [{
      name: "Dancing Fist", cost: ["Metal", "Metal"], damage: 120, damageLabel: "120+",
      text: "If your opponent's Active Pokémon is a Pokémon ex, this attack does 120 more damage.",
      effects: [{ kind: "bonusVsEx", n: 120 }],
    }],
  }),
  P("makuhita", "Makuhita", "Basic", "Fighting", 80, {
    weakness: "Psychic", retreat: 2, setLabel: "Mega Evolution 72",
    attacks: [
      { name: "Corkscrew Punch", cost: ["Fighting"], damage: 10, text: "" },
      { name: "Confront", cost: ["Fighting", "Fighting"], damage: 30, text: "" },
    ],
  }),
  P("hariyama", "Hariyama", "Stage 1", "Fighting", 150, {
    evolvesFrom: "Makuhita", retreat: 3, weakness: "Psychic", rarity: "Uncommon", setLabel: "Mega Evolution 73",
    ability: {
      name: "Heave-Ho Catcher", kind: "triggered",
      text: "Once during your turn, when you play this Pokémon from your hand to evolve 1 of your Pokémon, you may switch in 1 of your opponent's Benched Pokémon to the Active Spot.",
      effect: { kind: "heaveHoCatcher" },
    },
    attacks: [
      { name: "Wild Press", cost: ["Fighting", "Fighting", "Fighting"], damage: 210, text: "This Pokémon also does 70 damage to itself.", effects: [{ kind: "recoil", n: 70 }] },
    ],
  }),
  P("lunatone", "Lunatone", "Basic", "Fighting", 110, {
    weakness: "Grass", retreat: 1, setLabel: "Mega Evolution 74",
    ability: {
      name: "Lunar Cycle", kind: "activated", oncePerName: true,
      text: "Once during your turn, if Solrock is in play, you may discard a Basic Fighting Energy card from your hand in order to draw 3 cards. You can't use more than 1 Lunar Cycle Ability each turn.",
      effect: { kind: "lunarCycle" },
    },
    attacks: [{ name: "Power Gem", cost: ["Fighting", "Fighting"], damage: 50, text: "" }],
  }),
  P("solrock", "Solrock", "Basic", "Fighting", 110, {
    weakness: "Grass", retreat: 1, setLabel: "Mega Evolution 75",
    attacks: [{
      name: "Cosmic Beam", cost: ["Fighting"], damage: 70, ignoreWeakResist: true,
      text: "If you don't have Lunatone on your Bench, this attack does nothing. This attack's damage isn't affected by Weakness or Resistance.",
      effects: [{ kind: "requiresAllyBench", name: "Lunatone" }],
    }],
  }),
  P("sudowoodo", "Sudowoodo", "Basic", "Fighting", 110, {
    weakness: "Grass", retreat: 2, rarity: "Uncommon", setLabel: "Astral Radiance 74",
    ability: {
      name: "Vamoose", kind: "passive",
      text: "If this Pokémon has any damage counters on it, it has no Retreat Cost.",
      effect: { kind: "vamoose" },
    },
    attacks: [
      { name: "Double-Edge", cost: ["Fighting", "Fighting"], damage: 90, text: "This Pokémon also does 30 damage to itself.", effects: [{ kind: "recoil", n: 30 }] },
    ],
  }),
  // ID kept stable for saves; aligned to Stonjourner (Mega Evolution 81).
  P("terrakion", "Stonjourner", "Basic", "Fighting", 130, {
    weakness: "Grass", retreat: 3, rarity: "Rare", setLabel: "Mega Evolution 81",
    attacks: [
      { name: "Stony Kick", cost: ["Fighting"], damage: 20, text: "This attack also does 20 damage to 1 of your opponent's Benched Pokémon.", effects: [{ kind: "benchDamage", n: 20 }] },
      { name: "Boundless Power", cost: ["Fighting", "Fighting", "Colorless"], damage: 140, text: "During your next turn, this Pokémon can't use attacks.", effects: [{ kind: "cannotAttackNextTurn" }] },
    ],
  }),

  // ---------- Psychic starter line ----------
  P("ralts", "Ralts", "Basic", "Psychic", 70, {
    weakness: "Darkness", resistance: "Fighting", retreat: 1, setLabel: "Mega Evolution 58",
    attacks: [
      { name: "Collect", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Draw a card.", effects: [{ kind: "draw", n: 1 }] },
      { name: "Headbutt", cost: ["Psychic"], damage: 10, text: "" },
    ],
  }),
  P("kirlia", "Kirlia", "Stage 1", "Psychic", 80, {
    evolvesFrom: "Ralts", weakness: "Metal", retreat: 2, rarity: "Uncommon", setLabel: "Silver Tempest 68",
    ability: {
      name: "Refinement", kind: "activated",
      text: "You must discard a card from your hand in order to use this Ability. Once during your turn, you may draw 2 cards.",
      effect: { kind: "discardDraw", discard: 1, draw: 2 },
    },
    attacks: [{ name: "Slap", cost: ["Psychic", "Colorless"], damage: 30, text: "" }],
  }),
  P("mega-gardevoir-ex", "Mega Gardevoir ex", "Stage 2", "Psychic", 360, {
    evolvesFrom: "Kirlia", retreat: 2, weakness: "Darkness", resistance: "Fighting", prize: 3, rarity: "Ultra Rare", setLabel: "Mega Evolution 60",
    // No Ability on the real card — attack-only, as printed.
    attacks: [
      { name: "Overflowing Wishes", cost: ["Psychic"], damage: 0, damageLabel: "—", text: "For each of your Benched Pokémon, search your deck for a Basic Psychic Energy card and attach it to that Pokémon. Then, shuffle your deck.", effects: [{ kind: "attachFromDeckEachBench", energy: "Psychic" }] },
      { name: "Mega Symphonia", cost: ["Psychic"], damage: 0, damageLabel: "50×", text: "This attack does 50 damage for each Psychic Energy attached to all of your Pokémon.", effects: [{ kind: "scaleEnergyInPlay", energy: "Psychic", per: 50 }] },
    ],
  }),
  P("gardevoir-ex", "Gardevoir ex", "Stage 2", "Psychic", 310, {
    evolvesFrom: "Kirlia", retreat: 2, weakness: "Darkness", resistance: "Fighting", prize: 2, rarity: "Ultra Rare", setLabel: "Scarlet & Violet 86",
    ability: {
      name: "Psychic Embrace", kind: "activated", asOften: true,
      text: "As often as you like during your turn, you may attach a Basic Psychic Energy card from your discard pile to 1 of your Psychic Pokémon. If you do, put 2 damage counters on that Pokémon. (You can't use this Ability on a Pokémon that would be Knocked Out.)",
      effect: { kind: "psychicEmbrace" },
    },
    attacks: [{ name: "Miracle Force", cost: ["Psychic", "Psychic", "Colorless"], damage: 190, text: "This Pokémon recovers from all Special Conditions.", effects: [{ kind: "cureSelf" }] }],
  }),
  P("munkidori", "Munkidori", "Basic", "Psychic", 110, {
    weakness: "Darkness", resistance: "Fighting", retreat: 1, rarity: "Rare", setLabel: "Twilight Masquerade 95",
    ability: {
      name: "Adrena-Brain", kind: "activated",
      text: "Once during your turn, if this Pokémon has any Darkness Energy attached, you may move up to 3 damage counters from 1 of your Pokémon to 1 of your opponent's Pokémon.",
      effect: { kind: "moveDamage", max: 3 },
    },
    attacks: [{ name: "Mind Bend", cost: ["Psychic", "Colorless"], damage: 60, text: "Your opponent's Active Pokémon is now Confused.", effects: [{ kind: "status", status: "Confused" }] }],
  }),
  P("drifloon", "Drifloon", "Basic", "Psychic", 70, {
    weakness: "Darkness", resistance: "Fighting", retreat: 1, setLabel: "Stellar Crown 60",
    attacks: [{ name: "Expand", cost: ["Psychic"], damage: 10, text: "During your opponent's next turn, this Pokémon takes 10 less damage from attacks.", effects: [{ kind: "shieldNextTurn", n: 10 }] }],
  }),
  P("drifblim", "Drifblim", "Stage 1", "Psychic", 130, {
    evolvesFrom: "Drifloon", weakness: "Darkness", resistance: "Fighting", retreat: 2, rarity: "Uncommon", setLabel: "Stellar Crown 61",
    attacks: [{
      name: "Everyone Explode Now", cost: ["Psychic"], damage: 0, damageLabel: "50×",
      text: "This attack does 50 damage for each of your Drifloon and Drifblim in play. This attack also does 30 damage to each of your Drifloon and Drifblim.",
      effects: [
        { kind: "scalePerNamedInPlay", names: ["Drifloon", "Drifblim"], per: 50 },
        { kind: "damageEachNamedOwn", names: ["Drifloon", "Drifblim"], n: 30 },
      ],
    }],
  }),
  P("mimikyu", "Mimikyu", "Basic", "Psychic", 70, {
    weakness: "Metal", retreat: 1, rarity: "Rare", setLabel: "Paldea Evolved 97",
    ability: {
      name: "Safeguard", kind: "passive",
      text: "Prevent all damage done to this Pokémon by attacks from your opponent's Pokémon ex and Pokémon V.",
      effect: { kind: "preventExDamage" },
    },
    attacks: [{ name: "Ghost Eye", cost: ["Psychic", "Colorless"], damage: 0, damageLabel: "—", text: "Put 7 damage counters on your opponent's Active Pokémon.", effects: [{ kind: "countersActive", n: 7 }] }],
  }),

  // ---------- Fire starter line (Phantasmal Flames / Delta Reign) ----------
  P("charmander", "Charmander", "Basic", "Fire", 80, {
    weakness: "Water", retreat: 2, setLabel: "Phantasmal Flames 11",
    ability: {
      name: "Agile", kind: "passive",
      text: "If this Pokémon has no Energy attached, it has no Retreat Cost.",
      effect: { kind: "agile" },
    },
    attacks: [{ name: "Live Coal", cost: ["Fire"], damage: 20, text: "" }],
  }),
  P("charmeleon", "Charmeleon", "Stage 1", "Fire", 110, {
    evolvesFrom: "Charmander", weakness: "Water", retreat: 2, rarity: "Uncommon", setLabel: "Phantasmal Flames 12",
    attacks: [{ name: "Steady Firebreathing", cost: ["Fire"], damage: 40, text: "" }],
  }),
  P("mega-charizard-x-ex", "Mega Charizard X ex", "Stage 2", "Fire", 360, {
    evolvesFrom: "Charmeleon", retreat: 2, weakness: "Water", prize: 3, rarity: "Ultra Rare", setLabel: "Phantasmal Flames 13",
    // No Ability on the real card — attack-only, as printed.
    attacks: [
      { name: "Inferno X", cost: ["Fire", "Fire"], damage: 0, damageLabel: "90×", text: "Discard any amount of Fire Energy from among your Pokémon, and this attack does 90 damage for each card you discarded in this way.", effects: [{ kind: "discardEnergyForDamage", energy: "Fire", per: 90 }] },
    ],
  }),
  P("mega-charizard-y-ex", "Mega Charizard Y ex", "Stage 2", "Fire", 360, {
    evolvesFrom: "Charmeleon", retreat: 1, weakness: "Water", prize: 3, rarity: "Ultra Rare", setLabel: "Ascended Heroes 22",
    // No Ability on the real card — attack-only, as printed.
    attacks: [
      { name: "Explosion Y", cost: ["Fire", "Fire", "Colorless"], damage: 0, damageLabel: "280", text: "Discard 3 Energy from this Pokémon, and this attack does 280 damage to 1 of your opponent's Pokémon. (Don't apply Weakness and Resistance for Benched Pokémon.)", effects: [{ kind: "damageAnyOpponent", n: 280, applyWeakResist: true }, { kind: "discardEnergySelf", n: 3 }] },
    ],
  }),
  P("oricorio-ex", "Oricorio ex", "Basic", "Fire", 190, {
    weakness: "Water", retreat: 1, prize: 2, rarity: "Ultra Rare", setLabel: "Phantasmal Flames 18",
    ability: {
      name: "Excited Turbo", kind: "activated", asOften: true,
      text: "As often as you like during your turn, if you have any Fire Mega Evolution Pokémon ex in play, you may attach a Basic Fire Energy card from your hand to 1 of your Benched Fire Pokémon.",
      effect: { kind: "excitedTurbo" },
    },
    attacks: [{ name: "Fire Wing", cost: ["Fire", "Fire", "Colorless"], damage: 110, text: "" }],
  }),
  P("volcanion", "Volcanion", "Basic", "Fire", 130, {
    weakness: "Water", retreat: 2, rarity: "Rare", setLabel: "Mega Evolution 25",
    attacks: [
      { name: "Singe", cost: ["Fire"], damage: 0, damageLabel: "—", text: "Your opponent's Active Pokémon is now Burned.", effects: [{ kind: "status", status: "Burned" }] },
      { name: "Backfire", cost: ["Fire", "Fire", "Colorless"], damage: 130, text: "Put 2 Fire Energy attached to this Pokémon into your hand.", effects: [{ kind: "returnEnergyToHand", energy: "Fire", n: 2 }] },
    ],
  }),
  P("magmar", "Magmar", "Basic", "Fire", 90, {
    weakness: "Water", retreat: 2, setLabel: "Delta Reign 20",
    attacks: [
      { name: "Gather Strength", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 Basic Energy cards, reveal them, and put them into your hand. Then, shuffle your deck.", effects: [{ kind: "searchEnergyToHand", n: 2 }] },
      { name: "Combustion", cost: ["Fire", "Colorless"], damage: 30, text: "" },
    ],
  }),
  P("magmortar", "Magmortar", "Stage 1", "Fire", 140, {
    evolvesFrom: "Magmar", weakness: "Water", retreat: 3, rarity: "Uncommon", setLabel: "Delta Reign 21",
    ability: {
      name: "Buddy Boost", kind: "activated",
      text: "Once during your turn, you may use this Ability. Attach a Basic Fire Energy card, a Basic Lightning Energy card, or 1 of each from your hand to your Electivire and Magmortar in any way you like.",
      effect: { kind: "buddyBoost" },
    },
    attacks: [{ name: "Heat Crash", cost: ["Fire", "Fire", "Colorless"], damage: 80, text: "" }],
  }),
  P("electabuzz", "Electabuzz", "Basic", "Lightning", 90, {
    weakness: "Fighting", retreat: 2, setLabel: "Delta Reign 30",
    attacks: [
      { name: "Call for Family", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 Basic Pokémon and put them onto your Bench. Then, shuffle your deck.", effects: [{ kind: "searchBenchBasics", n: 2 }] },
      { name: "Headbutt", cost: ["Lightning", "Lightning", "Colorless"], damage: 60, text: "" },
    ],
  }),
  // ID kept stable for saves; aligned to Electivire (Delta Reign 31), Magmortar's Buddy Boost partner.
  P("heatran", "Electivire", "Stage 1", "Lightning", 140, {
    evolvesFrom: "Electabuzz", weakness: "Fighting", retreat: 3, rarity: "Rare", setLabel: "Delta Reign 31",
    attacks: [
      { name: "Body Slam", cost: ["Colorless", "Colorless"], damage: 30, text: "Flip a coin. If heads, your opponent's Active Pokémon is now Paralyzed.", effects: [{ kind: "statusCoin", status: "Paralyzed" }] },
      { name: "Voltaic Hammer", cost: ["Lightning", "Lightning", "Colorless", "Colorless"], damage: 0, damageLabel: "60×", text: "Discard any amount of Basic Energy from this Pokémon, and this attack does 60 damage for each card you discarded in this way.", effects: [{ kind: "discardSelfEnergyForDamage", per: 60 }] },
    ],
  }),

  // ---------- Grass club (member) ----------
  P("bulbasaur", "Bulbasaur", "Basic", "Grass", 80, {
    weakness: "Fire", retreat: 2, setLabel: "Mega Evolution 1",
    attacks: [{ name: "Bind Down", cost: ["Grass"], damage: 10, text: "During your opponent's next turn, the Defending Pokémon can't retreat.", effects: [{ kind: "cantRetreatNextTurn" }] }],
  }),
  P("ivysaur", "Ivysaur", "Stage 1", "Grass", 110, {
    evolvesFrom: "Bulbasaur", weakness: "Fire", retreat: 3, rarity: "Uncommon", setLabel: "Mega Evolution 2",
    attacks: [{ name: "Razor Leaf", cost: ["Grass", "Grass"], damage: 60, text: "" }],
  }),
  P("mega-venusaur-ex", "Mega Venusaur ex", "Stage 2", "Grass", 380, {
    evolvesFrom: "Ivysaur", retreat: 4, weakness: "Fire", prize: 3, rarity: "Ultra Rare", setLabel: "Mega Evolution 3",
    ability: {
      name: "Solar Transfer", kind: "activated", asOften: true,
      text: "As often as you like during your turn, you may move a Basic Grass Energy from 1 of your Pokémon to another of your Pokémon.",
      effect: { kind: "solarTransfer" },
    },
    attacks: [{ name: "Jungle Dump", cost: ["Grass", "Grass", "Grass", "Grass"], damage: 240, text: "Heal 30 damage from this Pokémon.", effects: [{ kind: "healSelf", n: 30 }] }],
  }),
  P("ogerpon-ex", "Teal Mask Ogerpon ex", "Basic", "Grass", 210, {
    weakness: "Fire", retreat: 1, prize: 2, rarity: "Ultra Rare", tera: true, setLabel: "Twilight Masquerade 25",
    ability: {
      name: "Teal Dance", kind: "activated",
      text: "Once during your turn, you may attach a Basic Grass Energy card from your hand to this Pokémon. If you attached Energy to a Pokémon in this way, draw a card.",
      effect: { kind: "tealDance" },
    },
    attacks: [{
      name: "Myriad Leaf Shower", cost: ["Grass", "Grass", "Grass"], damage: 30, damageLabel: "30+",
      text: "This attack does 30 more damage for each Energy attached to both Active Pokémon.",
      effects: [{ kind: "bonusPerActiveEnergy", per: 30 }],
    }],
  }),
  P("shaymin", "Shaymin", "Basic", "Grass", 80, {
    weakness: "Fire", retreat: 1, rarity: "Rare", setLabel: "Destined Rivals 10",
    ability: {
      name: "Flower Curtain", kind: "passive",
      text: "Prevent all damage done to your Benched Pokémon that don't have a Rule Box by attacks from your opponent's Pokémon.",
      effect: { kind: "flowerCurtain" },
    },
    attacks: [{ name: "Smash Kick", cost: ["Colorless", "Colorless"], damage: 30, text: "" }],
  }),
  P("tropius", "Tropius", "Basic", "Grass", 110, {
    weakness: "Fire", retreat: 1, rarity: "Uncommon", setLabel: "Brilliant Stars 5",
    ability: {
      name: "Curative Bower", kind: "passive",
      text: "Your Pokémon that have any Grass Energy attached can't be Confused, and recover from being Confused.",
      effect: { kind: "curativeBower" },
    },
    attacks: [{ name: "Slicing Blade", cost: ["Grass", "Grass", "Colorless"], damage: 100, text: "" }],
  }),
  P("leafeon", "Leafeon", "Stage 1", "Grass", 120, {
    evolvesFrom: "Eevee", weakness: "Fire", retreat: 1, rarity: "Rare", setLabel: "Twilight Masquerade 11",
    attacks: [
      { name: "Leaflet Blessings", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Attach a Basic Grass Energy card from your hand to 1 of your Benched Pokémon. If you do, heal all damage from that Pokémon.", effects: [{ kind: "attachGrassHealBench" }] },
      { name: "Solar Beam", cost: ["Grass", "Colorless"], damage: 70, text: "" },
    ],
  }),

  // ---------- Master deck ----------
  // ID kept stable for saves; aligned to Fezandipiti ex (Shrouded Fable 38).
  P("rayquaza", "Fezandipiti ex", "Basic", "Darkness", 210, {
    weakness: "Fighting", retreat: 1, prize: 2, rarity: "Ultra Rare", setLabel: "Shrouded Fable 38",
    ability: {
      name: "Flip the Script", kind: "activated", oncePerName: true,
      text: "Once during your turn, if any of your Pokémon were Knocked Out during your opponent's last turn, you may draw 3 cards. You can't use more than 1 Flip the Script Ability each turn.",
      effect: { kind: "flipTheScript" },
    },
    attacks: [{ name: "Cruel Arrow", cost: ["Colorless", "Colorless", "Colorless"], damage: 0, damageLabel: "—", text: "This attack does 100 damage to 1 of your opponent's Pokémon.", effects: [{ kind: "damageAnyOpponent", n: 100 }] }],
  }),
  P("mega-rayquaza-ex", "Mega Rayquaza ex", "Basic", "Colorless", 280, {
    retreat: 2, weakness: "Lightning", resistance: "Fighting", prize: 3, rarity: "Ultra Rare", setLabel: "Delta Reign 84",
    ability: {
      name: "Ruler's Roar", kind: "triggered",
      text: "Once during your turn, when you play this Pokémon from your hand onto your Bench, you may look at the top 4 cards of your deck and attach a Basic Energy card you find there to this Pokémon. Shuffle the other cards and put them on the bottom of your deck.",
      effect: { kind: "rulersRoar" },
    },
    attacks: [{
      name: "Storm Emerald", cost: ["Fire", "Lightning", "Colorless"], damage: 0, damageLabel: "50×",
      text: "This attack does 50 damage for each Fire Energy and each Lightning Energy attached to all of your Pokémon.",
      effects: [{ kind: "scaleEnergyTypesInPlay", energies: ["Fire", "Lightning"], per: 50 }],
    }],
  }),
  P("latias-ex", "Latias ex", "Basic", "Psychic", 210, {
    weakness: "Darkness", resistance: "Fighting", retreat: 2, prize: 2, rarity: "Ultra Rare", setLabel: "Surging Sparks 76",
    ability: {
      name: "Skyliner", kind: "passive",
      text: "Your Basic Pokémon in play have no Retreat Cost.",
      effect: { kind: "freeRetreatBasics" },
    },
    attacks: [{ name: "Eon Blade", cost: ["Psychic", "Psychic", "Colorless"], damage: 200, text: "During your next turn, this Pokémon can't attack.", effects: [{ kind: "cannotAttackNextTurn" }] }],
  }),
  P("dunsparce", "Dunsparce", "Basic", "Colorless", 60, {
    weakness: "Fighting", retreat: 0, setLabel: "Temporal Forces 128",
    attacks: [
      { name: "Gnaw", cost: ["Colorless"], damage: 10, text: "" },
      { name: "Dig", cost: ["Colorless", "Colorless"], damage: 30, text: "Flip a coin. If heads, during your opponent's next turn, prevent all damage from and effects of attacks done to this Pokémon.", effects: [{ kind: "preventNextTurn" }] },
    ],
  }),
  P("dudunsparce", "Dudunsparce", "Stage 1", "Colorless", 140, {
    evolvesFrom: "Dunsparce", weakness: "Fighting", retreat: 3, rarity: "Rare", setLabel: "Temporal Forces 129",
    ability: {
      name: "Run Away Draw", kind: "activated",
      text: "Once during your turn, you may draw 3 cards. If you drew any cards in this way, shuffle this Pokémon and all attached cards into your deck.",
      effect: { kind: "runAwayDraw", n: 3 },
    },
    attacks: [{ name: "Land Crush", cost: ["Colorless", "Colorless", "Colorless"], damage: 90, text: "" }],
  }),
  P("pidgey", "Pidgey", "Basic", "Colorless", 60, {
    weakness: "Lightning", resistance: "Fighting", retreat: 1, setLabel: "Obsidian Flames 162",
    attacks: [{ name: "Gust", cost: ["Colorless"], damage: 20, text: "" }],
  }),
  P("pidgeotto", "Pidgeotto", "Stage 1", "Colorless", 90, {
    evolvesFrom: "Pidgey", weakness: "Lightning", resistance: "Fighting", retreat: 1, rarity: "Uncommon", setLabel: "Obsidian Flames 163",
    attacks: [{ name: "Wing Attack", cost: ["Colorless", "Colorless"], damage: 40, text: "" }],
  }),
  P("pidgeot-ex", "Pidgeot ex", "Stage 2", "Colorless", 280, {
    evolvesFrom: "Pidgeotto", weakness: "Lightning", resistance: "Fighting", retreat: 0, prize: 2, rarity: "Ultra Rare", setLabel: "Obsidian Flames 164",
    ability: {
      name: "Quick Search", kind: "activated", oncePerName: true,
      text: "Once during your turn, you may search your deck for a card and put it into your hand. Then, shuffle your deck. You can't use more than 1 Quick Search Ability each turn.",
      effect: { kind: "quickSearch" },
    },
    attacks: [{ name: "Blustery Wind", cost: ["Colorless", "Colorless"], damage: 120, text: "You may discard a Stadium in play.", effects: [{ kind: "discardStadium" }] }],
  }),

  // ---------- Booster extras ----------
  P("pikachu", "Pikachu", "Basic", "Lightning", 70, {
    weakness: "Fighting", retreat: 1, setLabel: "Temporal Forces 51",
    attacks: [{ name: "Random Spark", cost: ["Lightning"], damage: 0, damageLabel: "—", text: "This attack does 10 damage to 1 of your opponent's Pokémon.", effects: [{ kind: "damageAnyOpponent", n: 10 }] }],
  }),
  P("raichu", "Raichu", "Stage 1", "Lightning", 120, {
    evolvesFrom: "Pikachu", weakness: "Fighting", retreat: 1, rarity: "Rare", setLabel: "151 26",
    ability: {
      name: "Electrical Grounding", kind: "triggered",
      text: "When 1 of your Pokémon is Knocked Out by damage from an attack from your opponent's Pokémon, you may move a Lightning Energy from that Pokémon to this Pokémon.",
      effect: { kind: "electricalGrounding" },
    },
    attacks: [{ name: "Thunder", cost: ["Lightning", "Lightning", "Colorless"], damage: 180, text: "This Pokémon also does 50 damage to itself.", effects: [{ kind: "recoil", n: 50 }] }],
  }),
  P("eevee", "Eevee", "Basic", "Colorless", 50, {
    weakness: "Fighting", retreat: 1, setLabel: "Prismatic Evolutions 74",
    ability: {
      name: "Boosted Evolution", kind: "passive",
      text: "As long as this Pokémon is in the Active Spot, it can evolve during your first turn or the turn you play it.",
      effect: { kind: "boostedEvolution" },
    },
    attacks: [{ name: "Reckless Charge", cost: ["Colorless", "Colorless"], damage: 30, text: "This Pokémon also does 10 damage to itself.", effects: [{ kind: "recoil", n: 10 }] }],
  }),
  P("umbreon-ex", "Umbreon ex", "Stage 1", "Darkness", 280, {
    evolvesFrom: "Eevee", weakness: "Grass", retreat: 2, prize: 2, rarity: "Ultra Rare", tera: true, setLabel: "Prismatic Evolutions 60",
    attacks: [
      { name: "Moon Mirage", cost: ["Darkness", "Colorless", "Colorless"], damage: 160, text: "Your opponent's Active Pokémon is now Confused.", effects: [{ kind: "status", status: "Confused" }] },
      { name: "Onyx", cost: ["Lightning", "Psychic", "Darkness"], damage: 0, damageLabel: "—", text: "Discard all Energy from this Pokémon, and take a Prize card.", effects: [{ kind: "discardEnergySelf", n: 99 }, { kind: "takePrize" }] },
    ],
  }),
  P("gastly", "Gastly", "Basic", "Darkness", 70, {
    weakness: "Fighting", retreat: 1, setLabel: "Phantasmal Flames 54",
    attacks: [{ name: "Petty Grudge", cost: ["Darkness"], damage: 10, text: "" }],
  }),
  P("haunter", "Haunter", "Stage 1", "Darkness", 100, {
    evolvesFrom: "Gastly", weakness: "Fighting", retreat: 1, rarity: "Uncommon", setLabel: "Phantasmal Flames 55",
    attacks: [{ name: "Spooky Shot", cost: ["Darkness"], damage: 40, text: "" }],
  }),
  P("mega-gengar-ex", "Mega Gengar ex", "Stage 2", "Darkness", 350, {
    evolvesFrom: "Haunter", weakness: "Fighting", retreat: 2, prize: 3, rarity: "Ultra Rare", setLabel: "Phantasmal Flames 56",
    ability: {
      name: "Shadowy Concealment", kind: "passive",
      text: "If any of your Darkness Pokémon are Knocked Out by damage from an attack from your opponent's Pokémon ex, that player takes 1 fewer Prize card. (This effect doesn't stack.)",
      effect: { kind: "shadowyConcealment" },
    },
    attacks: [
      { name: "Void Gale", cost: ["Darkness", "Darkness"], damage: 230, text: "Move an Energy from this Pokémon to 1 of your Benched Pokémon.", effects: [{ kind: "moveEnergySelfToBench" }] },
    ],
  }),
  // IDs kept stable for saves; aligned to the Chaos Rising line that
  // evolves into Mega Greninja ex (League Battle Deck printings).
  P("froakie", "Froakie", "Basic", "Water", 70, {
    weakness: "Lightning", retreat: 1, setLabel: "Chaos Rising 20",
    attacks: [
      { name: "Collect", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Draw a card.", effects: [{ kind: "draw", n: 1 }] },
      { name: "Water Gun", cost: ["Water"], damage: 10, text: "" },
    ],
  }),
  P("frogadier", "Frogadier", "Stage 1", "Water", 100, {
    evolvesFrom: "Froakie", weakness: "Lightning", retreat: 1, setLabel: "Chaos Rising 21",
    attacks: [
      { name: "Summoning Jutsu", cost: ["Water"], damage: 0, damageLabel: "—", text: "Search your deck for up to 3 Pokémon, reveal them, and put them into your hand. Then, shuffle your deck.", effects: [{ kind: "searchPokemonToHand", n: 3 }] },
      { name: "Aqua Edge", cost: ["Water", "Water"], damage: 50, text: "" },
    ],
  }),
  P("mega-greninja-ex", "Mega Greninja ex", "Stage 2", "Water", 350, {
    evolvesFrom: "Frogadier", weakness: "Lightning", retreat: 1, prize: 3, rarity: "Ultra Rare", setLabel: "Chaos Rising 22",
    ability: {
      name: "Mortal Shuriken", kind: "activated",
      text: "Once during your turn, if this Pokémon is in the Active Spot, you may discard a Basic Water Energy card from your hand in order to use this Ability. Place 6 damage counters on 1 of your opponent's Pokémon.",
      effect: { kind: "mortalShuriken" },
    },
    attacks: [{
      name: "Ninja Spinner", cost: ["Water", "Water"], damage: 120, damageLabel: "120+",
      text: "You may put a Water Energy attached to this Pokémon into your hand. If you do, this attack does 80 more damage.",
      effects: [{ kind: "returnEnergyForBonus", energy: "Water", bonus: 80 }],
    }],
  }),
  P("staryu", "Staryu", "Basic", "Water", 70, {
    weakness: "Lightning", retreat: 1, setLabel: "Perfect Order 20",
    attacks: [{ name: "Water Gun", cost: ["Water"], damage: 20, text: "" }],
  }),
  P("mega-starmie-ex", "Mega Starmie ex", "Stage 1", "Water", 330, {
    evolvesFrom: "Staryu", weakness: "Lightning", retreat: 2, prize: 3, rarity: "Ultra Rare", setLabel: "Perfect Order 21",
    // No Ability on the real card — attack-only, as printed.
    attacks: [
      { name: "Jetting Blow", cost: ["Water"], damage: 120, text: "This attack also does 50 damage to 1 of your opponent's Benched Pokémon.", effects: [{ kind: "benchDamage", n: 50 }] },
      { name: "Nebula Beam", cost: ["Colorless", "Colorless", "Colorless"], damage: 210, ignoreWeakResist: true, ignoreEffects: true, text: "This attack's damage isn't affected by Weakness or Resistance, or by any effects on your opponent's Active Pokémon." },
    ],
  }),
  P("mantine", "Mantine", "Basic", "Water", 110, {
    weakness: "Lightning", retreat: 1, setLabel: "Mega Evolution 32",
    attacks: [
      { name: "Call for Family", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 Basic Pokémon and put them onto your Bench. Then, shuffle your deck.", effects: [{ kind: "searchBenchBasics", n: 2 }] },
      { name: "Waterfall", cost: ["Water", "Colorless"], damage: 50, text: "" },
    ],
  }),
  P("meowth-ex", "Meowth ex", "Basic", "Colorless", 170, {
    weakness: "Fighting", retreat: 1, prize: 2, rarity: "Ultra Rare", setLabel: "Perfect Order 62",
    ability: {
      name: "Last-Ditch Catch", kind: "triggered", oncePerName: true,
      text: "Once during your turn, when you play this Pokémon from your hand onto your Bench, you may search your deck for a Supporter card, reveal it, and put it into your hand. Then, shuffle your deck.",
      effect: { kind: "lastDitchCatch" },
    },
    attacks: [{
      name: "Tuck Tail", cost: ["Colorless", "Colorless", "Colorless"], damage: 60,
      text: "Put this Pokémon and all attached cards into your hand.",
      effects: [{ kind: "returnSelfToHand" }],
    }],
  }),
  P("greninja-ex", "Greninja ex", "Stage 2", "Fighting", 310, {
    evolvesFrom: "Frogadier", weakness: "Psychic", retreat: 1, prize: 2, rarity: "Ultra Rare", tera: true, setLabel: "Twilight Masquerade 106",
    attacks: [
      { name: "Shinobi Blade", cost: ["Water"], damage: 170, text: "You may search your deck for a card and put it into your hand. Then, shuffle your deck.", effects: [{ kind: "searchAnyCard", optional: true }] },
      { name: "Mirage Barrage", cost: ["Water", "Colorless", "Colorless"], damage: 0, damageLabel: "—", text: "Discard 2 Energy from this Pokémon. This attack does 120 damage to 2 of your opponent's Pokémon.", effects: [{ kind: "discardEnergySelf", n: 2 }, { kind: "damageTwoOpponent", n: 120 }] },
    ],
  }),
  P("dreepy", "Dreepy", "Basic", "Dragon", 70, {
    retreat: 1, setLabel: "Twilight Masquerade 128",
    attacks: [
      { name: "Petty Grudge", cost: ["Psychic"], damage: 10, text: "" },
      { name: "Bite", cost: ["Fire", "Psychic"], damage: 40, text: "" },
    ],
  }),
  P("drakloak", "Drakloak", "Stage 1", "Dragon", 90, {
    evolvesFrom: "Dreepy", retreat: 1, rarity: "Uncommon", setLabel: "Twilight Masquerade 129",
    ability: {
      name: "Recon Directive", kind: "activated",
      text: "Once during your turn, you may look at the top 2 cards of your deck, put 1 of them into your hand, and put the other card on the bottom of your deck.",
      effect: { kind: "reconDirective" },
    },
    attacks: [{ name: "Dragon Headbutt", cost: ["Fire", "Psychic"], damage: 70, text: "" }],
  }),
  P("dragapult-ex", "Dragapult ex", "Stage 2", "Dragon", 320, {
    evolvesFrom: "Drakloak", retreat: 1, prize: 2, rarity: "Ultra Rare", tera: true, setLabel: "Twilight Masquerade 130",
    attacks: [
      { name: "Jet Headbutt", cost: ["Colorless"], damage: 70, text: "" },
      { name: "Phantom Dive", cost: ["Fire", "Psychic"], damage: 200, text: "Put 6 damage counters on your opponent's Benched Pokémon in any way you like. (Prototype: all 6 on 1 Benched Pokémon.)", effects: [{ kind: "countersBench", n: 6 }] },
    ],
  }),
  P("snorlax", "Snorlax", "Basic", "Colorless", 160, {
    weakness: "Fighting", retreat: 4, rarity: "Rare", setLabel: "Twilight Masquerade 136",
    attacks: [
      { name: "But First, Food", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Attach an Energy card from your hand to this Pokémon. If you do, heal 60 damage from this Pokémon.", effects: [{ kind: "attachEnergyHealSelf", n: 60 }] },
      { name: "Heavy Impact", cost: ["Colorless", "Colorless", "Colorless"], damage: 160, text: "" },
    ],
  }),

  // ---------- Blastoise starter line (Flowing Fists preview) ----------
  P("squirtle", "Squirtle", "Basic", "Water", 80, {
    weakness: "Lightning", retreat: 2, setLabel: "Flowing Fists 14 · Preview",
    attacks: [{ name: "Splatter", cost: ["Water"], damage: 0, damageLabel: "—", text: "This attack does 10 damage to 1 of your opponent's Pokémon. (Don't apply Weakness and Resistance for Benched Pokémon.)", effects: [{ kind: "damageAnyOpponent", n: 10 }] }],
  }),
  P("wartortle", "Wartortle", "Stage 1", "Water", 110, {
    evolvesFrom: "Squirtle", weakness: "Lightning", retreat: 2, setLabel: "Flowing Fists 15 · Preview",
    attacks: [{ name: "Bubble Beam", cost: ["Water", "Water"], damage: 50, text: "Flip a coin. If heads, your opponent's Active Pokémon is now Paralyzed.", effects: [{ kind: "statusCoin", status: "Paralyzed" }] }],
  }),
  P("blastoise", "Blastoise", "Stage 2", "Water", 170, {
    evolvesFrom: "Wartortle", weakness: "Lightning", retreat: 3, rarity: "Rare", setLabel: "Flowing Fists 16 · Preview",
    ability: {
      name: "Gushing Pump", kind: "passive",
      text: "As long as this Pokémon is in play, attacks used by your Water Pokémon do 30 more damage to your opponent's Benched Pokémon (before applying Weakness and Resistance). This Ability's effect doesn't stack. (It boosts Bench damage your attacks already do — it doesn't add splash to attacks that only hit the Active Pokémon.)",
      effect: { kind: "gushingPump" },
    },
    attacks: [{ name: "Heavy Splash", cost: ["Water", "Water", "Water"], damage: 140, text: "" }],
  }),

  // ---------- Tidehaven / Tidal Club pool (City #2, Water) ----------
  // Real Mega Evolution-era printings; sources in
  // mega-card-clubs-supabase/harbor-cards-research.md. Text paraphrased.
  P("totodile", "Totodile", "Basic", "Water", 80, {
    weakness: "Lightning", retreat: 1, setLabel: "Ascended Heroes 41",
    attacks: [{ name: "Slight Intrusion", cost: ["Water", "Water"], damage: 40, text: "This Pokémon also does 10 damage to itself.", effects: [{ kind: "recoil", n: 10 }] }],
  }),
  P("croconaw", "Croconaw", "Stage 1", "Water", 100, {
    evolvesFrom: "Totodile", weakness: "Lightning", retreat: 2, rarity: "Uncommon", setLabel: "Ascended Heroes 42",
    attacks: [{ name: "Crunch", cost: ["Water", "Water"], damage: 50, text: "Flip a coin. If heads, discard an Energy from your opponent's Active Pokémon.", effects: [{ kind: "coinDiscardOpponentEnergy" }] }],
  }),
  P("mega-feraligatr-ex", "Mega Feraligatr ex", "Stage 2", "Water", 370, {
    evolvesFrom: "Croconaw", weakness: "Lightning", retreat: 3, prize: 3, rarity: "Ultra Rare", setLabel: "Ascended Heroes 43",
    attacks: [{ name: "Mortal Crunch", cost: ["Water", "Water", "Colorless"], damage: 200, damageLabel: "200+", text: "If your opponent's Active Pokémon already has any damage counters on it, this attack does 200 more damage.", effects: [{ kind: "bonusIfDamaged", who: "defending", n: 200 }] }],
  }),
  P("snorunt", "Snorunt", "Basic", "Water", 70, {
    weakness: "Metal", retreat: 1, setLabel: "Ascended Heroes 46",
    attacks: [{ name: "Chilly", cost: ["Water"], damage: 10, text: "" }],
  }),
  P("mega-froslass-ex", "Mega Froslass ex", "Stage 1", "Water", 310, {
    evolvesFrom: "Snorunt", weakness: "Metal", retreat: 1, prize: 3, rarity: "Ultra Rare", setLabel: "Ascended Heroes 47",
    attacks: [
      { name: "Resentful Refrain", cost: ["Water"], damage: 0, damageLabel: "50×", text: "This attack does 50 damage for each card in your opponent's hand.", effects: [{ kind: "scalePerOpponentHand", per: 50 }] },
      { name: "Absolute Snow", cost: ["Water", "Colorless", "Colorless"], damage: 150, text: "Your opponent's Active Pokémon is now Asleep.", effects: [{ kind: "status", status: "Asleep" }] },
    ],
  }),
  P("carvanha", "Carvanha", "Basic", "Darkness", 70, {
    weakness: "Grass", retreat: 1, setLabel: "Phantasmal Flames 60",
    attacks: [{ name: "Reckless Charge", cost: ["Darkness"], damage: 30, text: "This Pokémon also does 10 damage to itself.", effects: [{ kind: "recoil", n: 10 }] }],
  }),
  P("mega-sharpedo-ex", "Mega Sharpedo ex", "Stage 1", "Darkness", 330, {
    evolvesFrom: "Carvanha", weakness: "Grass", retreat: 0, prize: 3, rarity: "Ultra Rare", setLabel: "Phantasmal Flames 61",
    attacks: [
      { name: "Greedy Fang", cost: ["Darkness"], damage: 70, text: "Draw 2 cards.", effects: [{ kind: "draw", n: 2 }] },
      { name: "Hungry Jaws", cost: ["Darkness", "Darkness"], damage: 120, damageLabel: "120+", text: "If this Pokémon has any damage counters on it, this attack does 150 more damage.", effects: [{ kind: "bonusIfDamaged", who: "self", n: 150 }] },
    ],
  }),
  P("snover", "Snover", "Basic", "Water", 90, {
    weakness: "Metal", retreat: 3, setLabel: "Mega Evolution 35",
    attacks: [
      { name: "Beat", cost: ["Water"], damage: 10, text: "" },
      { name: "Icy Snow", cost: ["Water", "Water"], damage: 30, text: "" },
    ],
  }),
  P("mega-abomasnow-ex", "Mega Abomasnow ex", "Stage 1", "Water", 350, {
    evolvesFrom: "Snover", weakness: "Metal", retreat: 4, prize: 3, rarity: "Ultra Rare", setLabel: "Mega Evolution 36",
    attacks: [
      { name: "Hammer-lanche", cost: ["Water", "Water"], damage: 0, damageLabel: "100×", text: "Discard the top 6 cards of your deck. This attack does 100 damage for each Basic Water Energy card you discarded in this way.", effects: [{ kind: "millTopForDamage", mill: 6, energy: "Water", per: 100 }] },
      { name: "Frost Barrier", cost: ["Water", "Water", "Water"], damage: 200, text: "During your opponent's next turn, this Pokémon takes 30 less damage from attacks.", effects: [{ kind: "shieldNextTurn", n: 30 }] },
    ],
  }),
  P("psyduck", "Psyduck", "Basic", "Water", 70, {
    weakness: "Lightning", retreat: 1, setLabel: "Ascended Heroes 39",
    ability: { name: "Damp", kind: "passive", text: "Pokémon in play (both yours and your opponent's) lose any Ability that requires the Pokémon using it to Knock Out itself.", effect: { kind: "damp" } },
    attacks: [{ name: "Ram", cost: ["Colorless", "Colorless"], damage: 20, text: "" }],
  }),
  P("golduck", "Golduck", "Stage 1", "Water", 120, {
    evolvesFrom: "Psyduck", weakness: "Lightning", retreat: 1, rarity: "Uncommon", setLabel: "Ascended Heroes 40",
    ability: { name: "Damp", kind: "passive", text: "Pokémon in play (both yours and your opponent's) lose any Ability that requires the Pokémon using it to Knock Out itself.", effect: { kind: "damp" } },
    attacks: [{ name: "Hydro Pump", cost: ["Colorless", "Colorless", "Colorless"], damage: 60, damageLabel: "60+", text: "This attack does 20 more damage for each Water Energy attached to this Pokémon.", effects: [{ kind: "bonusPerSelfEnergy", energy: "Water", per: 20 }] }],
  }),
  P("sneasel", "Sneasel", "Basic", "Water", 70, {
    weakness: "Metal", retreat: 1, setLabel: "Ascended Heroes 44",
    attacks: [
      { name: "Cut", cost: ["Water"], damage: 10, text: "" },
      { name: "Beset", cost: ["Water", "Water"], damage: 30, text: "During your opponent's next turn, the Defending Pokémon can't retreat.", effects: [{ kind: "cantRetreatNextTurn" }] },
    ],
  }),
  P("weavile", "Weavile", "Stage 1", "Water", 100, {
    evolvesFrom: "Sneasel", weakness: "Metal", retreat: 1, rarity: "Uncommon", setLabel: "Ascended Heroes 45",
    attacks: [
      { name: "Slash", cost: ["Water"], damage: 40, text: "" },
      { name: "Hail Claw", cost: ["Water", "Water"], damage: 70, text: "Discard all Energy from this Pokémon. Your opponent's Active Pokémon is now Paralyzed.", effects: [{ kind: "discardEnergySelf", n: 99 }, { kind: "status", status: "Paralyzed" }] },
    ],
  }),
  P("regice-ex", "Regice ex", "Basic", "Water", 230, {
    weakness: "Metal", retreat: 3, prize: 2, rarity: "Ultra Rare", setLabel: "Ascended Heroes 48",
    attacks: [
      { name: "Regi Charge", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Attach up to 2 Basic Water Energy cards from your discard pile to this Pokémon.", effects: [{ kind: "attachFromDiscardSelf", energy: "Water", n: 2 }] },
      { name: "Ice Prison", cost: ["Water", "Colorless", "Colorless", "Colorless"], damage: 140, text: "Discard 2 Energy from this Pokémon. Your opponent's Active Pokémon is now Paralyzed.", effects: [{ kind: "discardEnergySelf", n: 2 }, { kind: "status", status: "Paralyzed" }] },
    ],
  }),
  P("seel", "Seel", "Basic", "Water", 80, {
    weakness: "Lightning", retreat: 2, setLabel: "Perfect Order 18",
    attacks: [
      { name: "Rain Splash", cost: ["Water"], damage: 10, text: "" },
      { name: "Wave Splash", cost: ["Water", "Water"], damage: 30, text: "" },
    ],
  }),
  P("dewgong", "Dewgong", "Stage 1", "Water", 130, {
    evolvesFrom: "Seel", weakness: "Lightning", retreat: 2, rarity: "Rare", setLabel: "Perfect Order 19",
    ability: { name: "Wash Out", kind: "activated", asOften: true, text: "As often as you like during your turn, you may move a Water Energy from 1 of your Benched Pokémon to your Active Pokémon.", effect: { kind: "washOut" } },
    attacks: [{ name: "Wave Splash", cost: ["Water", "Water"], damage: 60, text: "" }],
  }),
  P("lapras-ex", "Lapras ex", "Basic", "Water", 210, {
    weakness: "Lightning", retreat: 2, prize: 2, rarity: "Ultra Rare", setLabel: "Perfect Order 22",
    attacks: [
      { name: "Hydro Turn", cost: ["Water"], damage: 0, damageLabel: "30×", text: "This attack does 30 damage for each Water Energy attached to this Pokémon. Switch this Pokémon with 1 of your Benched Pokémon.", effects: [{ kind: "scalePerSelfEnergy", energy: "Water", per: 30 }, { kind: "switchSelf" }] },
      { name: "Surf", cost: ["Water", "Water", "Water"], damage: 140, text: "" },
    ],
  }),
  P("remoraid", "Remoraid", "Basic", "Water", 70, {
    weakness: "Lightning", retreat: 1, setLabel: "Chaos Rising 16",
    attacks: [{ name: "Sharp Fin", cost: ["Water"], damage: 20, text: "" }],
  }),
  P("octillery", "Octillery", "Stage 1", "Water", 110, {
    evolvesFrom: "Remoraid", weakness: "Lightning", retreat: 2, setLabel: "Chaos Rising 17",
    attacks: [
      { name: "Jet of Ink", cost: ["Water"], damage: 30, text: "During your opponent's next turn, if the Defending Pokémon tries to attack, your opponent flips 2 coins. If either of them is tails, that attack doesn't happen.", effects: [{ kind: "attackLockCoin", flips: 2 }] },
      { name: "Tantrum", cost: ["Water", "Colorless"], damage: 120, text: "This Pokémon is now Confused.", effects: [{ kind: "statusSelf", status: "Confused" }] },
    ],
  }),
  P("keldeo", "Keldeo", "Basic", "Water", 110, {
    weakness: "Lightning", retreat: 1, rarity: "Rare", setLabel: "Chaos Rising 19",
    attacks: [
      { name: "Shoot Through", cost: ["Water"], damage: 20, text: "This attack also does 20 damage to 1 of your opponent's Benched Pokémon.", effects: [{ kind: "benchDamage", n: 20 }] },
      { name: "Reflect Energy", cost: ["Water", "Water"], damage: 70, text: "Move an Energy from this Pokémon to 1 of your Benched Pokémon.", effects: [{ kind: "moveEnergySelfToBench" }] },
    ],
  }),
  P("bergmite", "Bergmite", "Basic", "Water", 80, {
    weakness: "Metal", retreat: 2, setLabel: "Chaos Rising 23",
    attacks: [
      { name: "Chilly", cost: ["Water"], damage: 10, text: "" },
      { name: "Frost Breath", cost: ["Water", "Colorless", "Colorless"], damage: 50, text: "" },
    ],
  }),
  P("avalugg", "Avalugg", "Stage 1", "Water", 160, {
    evolvesFrom: "Bergmite", weakness: "Metal", retreat: 4, rarity: "Uncommon", setLabel: "Chaos Rising 24",
    attacks: [
      { name: "Iceberg Breaker", cost: ["Water"], damage: 0, damageLabel: "60×", text: "Discard the top 6 cards of your deck. This attack does 60 damage for each Basic Water Energy card you discarded in this way.", effects: [{ kind: "millTopForDamage", mill: 6, energy: "Water", per: 60 }] },
      { name: "Frost Stamp", cost: ["Water", "Water", "Colorless", "Colorless"], damage: 160, text: "" },
    ],
  }),
  P("wimpod", "Wimpod", "Basic", "Water", 70, {
    weakness: "Lightning", retreat: 2, setLabel: "Chaos Rising 25",
    attacks: [
      { name: "Gnaw", cost: ["Water"], damage: 10, text: "" },
      { name: "Corkscrew Punch", cost: ["Colorless", "Colorless"], damage: 20, text: "" },
    ],
  }),
  P("golisopod", "Golisopod", "Stage 1", "Water", 140, {
    evolvesFrom: "Wimpod", weakness: "Lightning", retreat: 2, rarity: "Uncommon", setLabel: "Chaos Rising 26",
    attacks: [
      { name: "Critical Slash", cost: ["Water"], damage: 30, text: "If your opponent's Pokémon is Knocked Out by damage from this attack, during your opponent's next turn, prevent all damage from and effects of attacks done to this Pokémon.", effects: [{ kind: "preventNextTurnIfKO" }] },
      { name: "Boundless Power", cost: ["Colorless", "Colorless", "Colorless"], damage: 150, text: "During your next turn, this Pokémon can't use attacks.", effects: [{ kind: "cannotAttackNextTurn" }] },
    ],
  }),
  P("corphish", "Corphish", "Basic", "Water", 80, {
    weakness: "Lightning", retreat: 2, setLabel: "Mega Evolution 33",
    attacks: [
      { name: "Vise Grip", cost: ["Colorless"], damage: 10, text: "" },
      { name: "Take Down", cost: ["Colorless", "Colorless"], damage: 30, text: "This Pokémon also does 10 damage to itself.", effects: [{ kind: "recoil", n: 10 }] },
    ],
  }),
  P("crawdaunt", "Crawdaunt", "Stage 1", "Darkness", 130, {
    evolvesFrom: "Corphish", weakness: "Grass", retreat: 3, rarity: "Uncommon", setLabel: "Mega Evolution 85",
    attacks: [
      { name: "Vise Grip", cost: ["Colorless"], damage: 30, text: "" },
      { name: "Cutting Riposte", cost: ["Darkness", "Darkness", "Colorless"], damage: 130, text: "If this Pokémon has any damage counters on it, this attack can be used for 1 Darkness Energy.", reducedCostIfDamaged: ["Darkness"] },
    ],
  }),
  P("kyogre", "Kyogre", "Basic", "Water", 150, {
    weakness: "Lightning", retreat: 3, rarity: "Rare", setLabel: "Mega Evolution 34",
    attacks: [
      { name: "Riptide", cost: ["Water"], damage: 0, damageLabel: "20×", text: "This attack does 20 damage for each Basic Water Energy card in your discard pile. Then, shuffle those cards into your deck.", effects: [{ kind: "riptide", energy: "Water", per: 20 }] },
      { name: "Swirling Waves", cost: ["Water", "Water", "Colorless"], damage: 130, text: "Discard 2 Energy from this Pokémon.", effects: [{ kind: "discardEnergySelf", n: 2 }] },
    ],
  }),
  P("clauncher", "Clauncher", "Basic", "Water", 80, {
    weakness: "Lightning", retreat: 2, setLabel: "Mega Evolution 37",
    attacks: [{ name: "Wave Splash", cost: ["Water", "Water"], damage: 50, text: "" }],
  }),
  P("clawitzer", "Clawitzer", "Stage 1", "Water", 130, {
    evolvesFrom: "Clauncher", weakness: "Lightning", retreat: 2, rarity: "Rare", setLabel: "Mega Evolution 38",
    ability: { name: "Fall Back to Reload", kind: "triggered", text: "Once during your turn, when this Pokémon moves from the Active Spot to your Bench, you may attach up to 2 Basic Water Energy cards from your hand to this Pokémon.", effect: { kind: "fallBackToReload" } },
    attacks: [{ name: "Aqua Launcher", cost: ["Water", "Water", "Water"], damage: 210, text: "Discard all Energy from this Pokémon.", effects: [{ kind: "discardEnergySelf", n: 99 }] }],
  }),
  P("snom", "Snom", "Basic", "Water", 50, {
    weakness: "Metal", retreat: 1, setLabel: "Mega Evolution 42",
    attacks: [{ name: "Hide", cost: ["Water"], damage: 0, damageLabel: "—", text: "Flip a coin. If heads, during your opponent's next turn, prevent all damage from and effects of attacks done to this Pokémon.", effects: [{ kind: "preventNextTurn" }] }],
  }),
  P("frosmoth", "Frosmoth", "Stage 1", "Water", 110, {
    evolvesFrom: "Snom", weakness: "Metal", retreat: 2, rarity: "Uncommon", setLabel: "Mega Evolution 43",
    attacks: [{ name: "Chilling Wings", cost: ["Water"], damage: 20, text: "This attack does 20 damage to each of your opponent's Pokémon. Your opponent's Active Pokémon is now Asleep.", effects: [{ kind: "eachBenchDamage", n: 20 }, { kind: "status", status: "Asleep" }] }],
  }),
  P("suicune", "Suicune", "Basic", "Water", 130, {
    weakness: "Lightning", retreat: 2, rarity: "Rare", setLabel: "Phantasmal Flames 26",
    attacks: [{ name: "Crystal Fall", cost: ["Water", "Water"], damage: 30, damageLabel: "30+", text: "If you have at least 4 Water Energy in play, this attack does 90 more damage.", effects: [{ kind: "bonusIfEnergyInPlayAtLeast", energy: "Water", count: 4, bonus: 90 }] }],
  }),


  // ---------- Stillfist Sanctuary (City 2): Psychic ----------
  // New printings only — none repeat earlier towns. Research + sources:
  // ~/workspace/mega-card-clubs-supabase/stillfist-cards-research.md
  P("abra", "Abra", "Basic", "Psychic", 50, {
    weakness: "Darkness", resistance: "Fighting", retreat: 1, setLabel: "Mega Evolution 54",
    attacks: [{ name: "Teleportation Attack", cost: ["Psychic"], damage: 10, text: "Switch this Pokémon with 1 of your Benched Pokémon.", effects: [{ kind: "switchSelf" }] }],
  }),
  P("kadabra", "Kadabra", "Stage 1", "Psychic", 80, {
    evolvesFrom: "Abra", weakness: "Darkness", resistance: "Fighting", retreat: 1, rarity: "Uncommon", setLabel: "Mega Evolution 55",
    ability: { name: "Psychic Draw", kind: "triggered", text: "Once during your turn, when you play this Pokémon from your hand to evolve 1 of your Pokémon, you may draw 2 cards.", effect: { kind: "evolveDraw", n: 2 } },
    attacks: [{ name: "Super Psy Bolt", cost: ["Psychic"], damage: 30, text: "" }],
  }),
  P("alakazam", "Alakazam", "Stage 2", "Psychic", 140, {
    evolvesFrom: "Kadabra", weakness: "Darkness", resistance: "Fighting", retreat: 1, rarity: "Rare", setLabel: "Mega Evolution 56",
    ability: { name: "Psychic Draw", kind: "triggered", text: "Once during your turn, when you play this Pokémon from your hand to evolve 1 of your Pokémon, you may draw 3 cards.", effect: { kind: "evolveDraw", n: 3 } },
    attacks: [{ name: "Powerful Hand", cost: ["Psychic"], damage: 0, damageLabel: "—", text: "Place 2 damage counters on your opponent's Active Pokémon for each card in your hand.", effects: [{ kind: "countersPerHandCard", per: 2 }] }],
  }),
  P("oranguru", "Oranguru", "Basic", "Psychic", 120, {
    weakness: "Darkness", resistance: "Fighting", retreat: 2, rarity: "Rare", setLabel: "Flowing Fists · Preview",
    attacks: [
      { name: "Whap Down", cost: ["Psychic"], damage: 20, text: "" },
      { name: "Sage's Command", cost: ["Colorless", "Colorless", "Colorless"], damage: 0, damageLabel: "60×", text: "This attack does 60 damage for each Mega Evolution Pokémon ex on your Bench.", effects: [{ kind: "scalePerBenchMegaEx", per: 60 }] },
    ],
  }),
  P("misdreavus", "Misdreavus", "Basic", "Psychic", 70, {
    weakness: "Darkness", resistance: "Fighting", retreat: 1, setLabel: "Phantasmal Flames 35",
    attacks: [{ name: "Petty Grudge", cost: ["Psychic"], damage: 20, text: "" }],
  }),
  P("mismagius-ex", "Mismagius ex", "Stage 1", "Psychic", 260, {
    evolvesFrom: "Misdreavus", weakness: "Darkness", resistance: "Fighting", retreat: 1, prize: 2, rarity: "Ultra Rare", setLabel: "Phantasmal Flames 36",
    ability: { name: "Swirling Prose", kind: "passive", text: "While this Pokémon is in the Active Spot, whenever your opponent's Active Pokémon moves to the Bench during their turn, their new Active Pokémon is now Confused.", effect: { kind: "swirlingProse" } },
    attacks: [{ name: "Hexa-Magic", cost: ["Psychic", "Psychic"], damage: 150, text: "You may draw cards until you have 6 cards in your hand.", effects: [{ kind: "drawUntil", n: 6 }] }],
  }),
  P("mega-diancie-ex", "Mega Diancie ex", "Basic", "Psychic", 270, {
    weakness: "Metal", retreat: 1, prize: 3, rarity: "Ultra Rare", setLabel: "Phantasmal Flames 41",
    ability: { name: "Diamond Coat", kind: "passive", text: "This Pokémon takes 30 less damage from attacks (after applying Weakness and Resistance).", effect: { kind: "diamondCoat", n: 30 } },
    attacks: [{ name: "Garland Ray", cost: ["Psychic", "Psychic"], damage: 0, damageLabel: "120×", text: "Discard up to 2 Energy from this Pokémon. This attack does 120 damage for each card you discarded in this way.", effects: [{ kind: "discardSelfEnergyChoiceForDamage", max: 2, per: 120 }] }],
  }),
  P("clefairy", "Clefairy", "Basic", "Psychic", 70, {
    weakness: "Metal", retreat: 1, setLabel: "Perfect Order 30",
    attacks: [
      { name: "Follow Me", cost: ["Psychic"], damage: 0, damageLabel: "—", text: "Switch in 1 of your opponent's Benched Pokémon to the Active Spot.", effects: [{ kind: "gust" }] },
      { name: "Flop", cost: ["Psychic", "Psychic"], damage: 30, text: "" },
    ],
  }),
  P("mega-clefable-ex", "Mega Clefable ex", "Stage 1", "Psychic", 320, {
    evolvesFrom: "Clefairy", weakness: "Metal", retreat: 1, prize: 3, rarity: "Ultra Rare", setLabel: "Perfect Order 31",
    ability: { name: "Luminous Wing", kind: "passive", text: "Prevent all effects of your opponent's Pokémon's Abilities done to this Pokémon.", effect: { kind: "luminousWing" } },
    attacks: [{ name: "Shooting Moons", cost: ["Psychic", "Psychic"], damage: 120, damageLabel: "120+", text: "You may discard up to 4 Energy cards from your hand. This attack does 40 more damage for each card you discarded in this way.", effects: [{ kind: "discardHandEnergyForBonus", max: 4, per: 40 }] }],
  }),
  P("espurr", "Espurr", "Basic", "Psychic", 60, {
    weakness: "Darkness", resistance: "Fighting", retreat: 1, setLabel: "Perfect Order 33",
    attacks: [
      { name: "Nap", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Heal 20 damage from this Pokémon.", effects: [{ kind: "healSelf", n: 20 }] },
      { name: "Stampede", cost: ["Psychic"], damage: 10, text: "" },
    ],
  }),
  P("meowstic", "Meowstic", "Stage 1", "Psychic", 100, {
    evolvesFrom: "Espurr", weakness: "Darkness", resistance: "Fighting", retreat: 1, rarity: "Uncommon", setLabel: "Perfect Order 34",
    attacks: [
      { name: "Perplex", cost: ["Psychic"], damage: 0, damageLabel: "—", text: "Your opponent's Active Pokémon is now Confused.", effects: [{ kind: "status", status: "Confused" }] },
      { name: "Psychic", cost: ["Psychic"], damage: 30, damageLabel: "30+", text: "This attack does 30 more damage for each Energy attached to your opponent's Active Pokémon.", effects: [{ kind: "bonusPerDefendingEnergy", per: 30 }] },
    ],
  }),
  P("spoink", "Spoink", "Basic", "Psychic", 70, {
    weakness: "Darkness", resistance: "Fighting", retreat: 1, setLabel: "Mega Evolution 62",
    attacks: [{ name: "Triple Spin", cost: ["Psychic"], damage: 0, damageLabel: "10×", text: "Flip 3 coins. This attack does 10 damage for each heads.", effects: [{ kind: "coinBonus", flips: 3, perHeads: 10 }] }],
  }),
  P("grumpig", "Grumpig", "Stage 1", "Psychic", 120, {
    evolvesFrom: "Spoink", weakness: "Darkness", resistance: "Fighting", retreat: 2, rarity: "Uncommon", setLabel: "Mega Evolution 63",
    ability: { name: "Energized Steps", kind: "triggered", text: "Once during your turn, when you play this Pokémon from your hand to evolve 1 of your Pokémon, you may look at the top 4 cards of your deck and attach any number of Basic Energy cards you find there to your Pokémon in any way you like. Shuffle the other cards back into your deck.", effect: { kind: "energizedSteps" } },
    attacks: [{ name: "Psychic Sphere", cost: ["Psychic", "Colorless", "Colorless"], damage: 60, text: "" }],
  }),
  P("jynx", "Jynx", "Basic", "Psychic", 110, {
    weakness: "Darkness", resistance: "Fighting", retreat: 1, rarity: "Uncommon", setLabel: "Mega Evolution 57",
    attacks: [{ name: "Psychic", cost: ["Psychic", "Psychic"], damage: 30, damageLabel: "30+", text: "This attack does 30 more damage for each Energy attached to your opponent's Active Pokémon.", effects: [{ kind: "bonusPerDefendingEnergy", per: 30 }] }],
  }),
  P("bramblin", "Bramblin", "Basic", "Psychic", 50, {
    weakness: "Darkness", resistance: "Fighting", retreat: 1, setLabel: "Phantasmal Flames 46",
    attacks: [{ name: "Sneaky Placement", cost: ["Psychic"], damage: 0, damageLabel: "—", text: "Place 1 damage counter on 1 of your opponent's Pokémon.", effects: [{ kind: "countersAnyOpponent", n: 1 }] }],
  }),
  P("brambleghast", "Brambleghast", "Stage 1", "Psychic", 100, {
    evolvesFrom: "Bramblin", weakness: "Darkness", resistance: "Fighting", retreat: 2, rarity: "Uncommon", setLabel: "Phantasmal Flames 47",
    ability: { name: "Prison Panic", kind: "triggered", text: "Once during your turn, when you play this Pokémon from your hand to evolve 1 of your Pokémon, you may make your opponent's Active Pokémon Confused.", effect: { kind: "prisonPanic" } },
    attacks: [{ name: "Psychic Sphere", cost: ["Psychic", "Colorless", "Colorless"], damage: 80, text: "" }],
  }),

  // ---------- Stillfist Sanctuary (City 2): Fighting ----------
  P("nacli", "Nacli", "Basic", "Fighting", 70, {
    weakness: "Grass", retreat: 2, setLabel: "Mega Evolution 82",
    attacks: [{ name: "Ram", cost: ["Colorless"], damage: 10, text: "" }],
  }),
  P("naclstack", "Naclstack", "Stage 1", "Fighting", 110, {
    evolvesFrom: "Nacli", weakness: "Grass", retreat: 3, setLabel: "Mega Evolution 83",
    attacks: [{ name: "Rock Hurl", cost: ["Fighting", "Colorless"], damage: 50, text: "This attack's damage isn't affected by Resistance.", ignoreResistance: true }],
  }),
  P("garganacl", "Garganacl", "Stage 2", "Fighting", 180, {
    evolvesFrom: "Naclstack", weakness: "Grass", retreat: 4, rarity: "Rare", setLabel: "Mega Evolution 84",
    ability: { name: "Powerful a-Salt", kind: "passive", text: "Attacks used by your Fighting Pokémon do 30 more damage to your opponent's Active Pokémon (before applying Weakness and Resistance).", effect: { kind: "powerfulASalt", n: 30 } },
    attacks: [{ name: "Hammer In", cost: ["Fighting", "Fighting", "Colorless"], damage: 130, text: "" }],
  }),
  P("rolycoly", "Rolycoly", "Basic", "Fighting", 80, {
    weakness: "Grass", retreat: 3, setLabel: "Ascended Heroes 118",
    attacks: [{ name: "Mud-Slap", cost: ["Fighting"], damage: 20, text: "" }],
  }),
  P("carkol", "Carkol", "Stage 1", "Fighting", 110, {
    evolvesFrom: "Rolycoly", weakness: "Grass", retreat: 3, setLabel: "Ascended Heroes 119",
    attacks: [
      { name: "Guard Press", cost: ["Fighting"], damage: 20, text: "During your opponent's next turn, this Pokémon takes 20 less damage from attacks.", effects: [{ kind: "shieldNextTurn", n: 20 }] },
      { name: "Power Gem", cost: ["Fighting", "Colorless", "Colorless"], damage: 60, text: "" },
    ],
  }),
  P("coalossal", "Coalossal", "Stage 2", "Fighting", 180, {
    evolvesFrom: "Carkol", weakness: "Grass", retreat: 4, rarity: "Rare", setLabel: "Ascended Heroes 120",
    attacks: [
      { name: "Tar Cannon", cost: ["Fighting"], damage: 0, damageLabel: "140", text: "If you have 10 or more Basic Fighting Energy cards in your discard pile, this attack does 140 damage to 1 of your opponent's Pokémon. If you don't, this attack does nothing.", effects: [{ kind: "discardCountGate", energy: "Fighting", count: 10 }, { kind: "damageAnyOpponent", n: 140 }] },
      { name: "Bulky Bump", cost: ["Fighting", "Colorless", "Colorless", "Colorless"], damage: 220, text: "Discard 3 Energy from this Pokémon.", effects: [{ kind: "discardEnergySelf", n: 3 }] },
    ],
  }),
  P("hitmonlee", "Hitmonlee", "Basic", "Fighting", 120, {
    weakness: "Psychic", retreat: 2, rarity: "Uncommon", setLabel: "151 106 · Classic",
    attacks: [
      { name: "Twister Kick", cost: ["Fighting"], damage: 0, damageLabel: "10", text: "This attack does 10 damage to each of your opponent's Pokémon. Then, switch this Pokémon with 1 of your Benched Pokémon.", effects: [{ kind: "damageEachOpponent", n: 10 }, { kind: "switchSelf" }] },
      { name: "Low Kick", cost: ["Fighting", "Fighting", "Fighting"], damage: 100, text: "" },
    ],
  }),
  P("hitmonchan", "Hitmonchan", "Basic", "Fighting", 120, {
    weakness: "Psychic", retreat: 1, rarity: "Uncommon", setLabel: "151 107 · Classic",
    ability: { name: "Counterattack", kind: "passive", text: "If this Pokémon is in the Active Spot and is damaged by an attack from your opponent's Pokémon (even if this Pokémon is Knocked Out), put 3 damage counters on the Attacking Pokémon.", effect: { kind: "counterattack", counters: 3 } },
    attacks: [{ name: "Excited Punch", cost: ["Fighting", "Fighting"], damage: 60, damageLabel: "60+", text: "During your next turn, this Pokémon's Excited Punch attack does 60 more damage (before applying Weakness and Resistance).", effects: [{ kind: "excitedPunch" }] }],
  }),
  P("hitmontop", "Hitmontop", "Basic", "Fighting", 100, {
    weakness: "Psychic", retreat: 1, rarity: "Uncommon", setLabel: "Ascended Heroes 102",
    attacks: [
      { name: "Spin and Draw", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Shuffle your hand into your deck. Then, draw 6 cards.", effects: [{ kind: "shuffleHandDrawSelf", n: 6 }] },
      { name: "Low Kick", cost: ["Fighting", "Colorless"], damage: 50, text: "" },
    ],
  }),
  P("tyrogue", "Tyrogue", "Basic", "Fighting", 30, {
    weakness: "Psychic", retreat: 0, setLabel: "Mega Evolution 71",
    attacks: [{ name: "Pow-Pow Punching", cost: [], damage: 10, damageLabel: "10+", text: "Flip a coin until you get tails. This attack does 30 more damage for each heads.", effects: [{ kind: "flipUntilTails", per: 30 }] }],
  }),
  P("meditite", "Meditite", "Basic", "Fighting", 70, {
    weakness: "Psychic", retreat: 1, setLabel: "Ascended Heroes 103",
    attacks: [
      { name: "Collect", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Draw a card.", effects: [{ kind: "draw", n: 1 }] },
      { name: "Gentle Slap", cost: ["Fighting"], damage: 10, text: "" },
    ],
  }),
  P("medicham", "Medicham", "Stage 1", "Fighting", 120, {
    evolvesFrom: "Meditite", weakness: "Psychic", retreat: 1, rarity: "Uncommon", setLabel: "Ascended Heroes 104",
    attacks: [{ name: "Seventh Kick", cost: ["Fighting"], damage: 150, text: "If you don't have exactly 7 cards in your hand, this attack does nothing.", effects: [{ kind: "exactHandGate", n: 7 }] }],
  }),
  P("gligar", "Gligar", "Basic", "Fighting", 70, {
    weakness: "Grass", retreat: 1, setLabel: "Phantasmal Flames 49",
    attacks: [{ name: "Poison Jab", cost: ["Fighting"], damage: 10, text: "Your opponent's Active Pokémon is now Poisoned.", effects: [{ kind: "status", status: "Poisoned" }] }],
  }),
  P("gliscor", "Gliscor", "Stage 1", "Fighting", 120, {
    evolvesFrom: "Gligar", weakness: "Grass", retreat: 1, rarity: "Uncommon", setLabel: "Phantasmal Flames 50",
    attacks: [{ name: "Poison Ring", cost: ["Fighting"], damage: 50, text: "Your opponent's Active Pokémon is now Poisoned. During your opponent's next turn, that Pokémon can't retreat.", effects: [{ kind: "status", status: "Poisoned" }, { kind: "cantRetreatNextTurn" }] }],
  }),
  P("trapinch", "Trapinch", "Basic", "Fighting", 70, {
    weakness: "Grass", retreat: 1, setLabel: "Phantasmal Flames 51",
    attacks: [{ name: "Double Headbutt", cost: ["Fighting"], damage: 0, damageLabel: "10×", text: "Flip 2 coins. This attack does 10 damage for each heads.", effects: [{ kind: "coinBonus", flips: 2, perHeads: 10 }] }],
  }),
  P("vibrava", "Vibrava", "Stage 1", "Fighting", 90, {
    evolvesFrom: "Trapinch", weakness: "Grass", retreat: 1, setLabel: "Phantasmal Flames 52",
    attacks: [{ name: "Super Vibration", cost: ["Fighting", "Fighting"], damage: 60, text: "" }],
  }),
  P("flygon", "Flygon", "Stage 2", "Fighting", 150, {
    evolvesFrom: "Vibrava", weakness: "Grass", retreat: 1, rarity: "Rare", setLabel: "Phantasmal Flames 53",
    ability: { name: "Sandy Flapping", kind: "triggered", text: "Once during your turn, when you play this Pokémon from your hand to evolve 1 of your Pokémon, you may discard the top 2 cards of your opponent's deck. You may also use this Ability if this Pokémon is in the Active Spot and is Knocked Out by damage from an attack from your opponent's Pokémon.", effect: { kind: "sandyFlapping" } },
    attacks: [{ name: "Cutting Wind", cost: ["Fighting", "Fighting"], damage: 130, text: "" }],
  }),
  P("regirock-ex", "Regirock ex", "Basic", "Fighting", 230, {
    weakness: "Grass", retreat: 3, prize: 2, rarity: "Ultra Rare", setLabel: "Ascended Heroes 107",
    attacks: [
      { name: "Regi Charge", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Attach up to 2 Basic Fighting Energy cards from your discard pile to this Pokémon.", effects: [{ kind: "attachFromDiscardSelf", energy: "Fighting", n: 2 }] },
      { name: "Giant Rock", cost: ["Fighting", "Colorless", "Colorless", "Colorless"], damage: 140, damageLabel: "140+", text: "If your opponent's Active Pokémon is a Stage 2 Pokémon, this attack does 140 more damage.", effects: [{ kind: "bonusVsStage2", n: 140 }] },
    ],
  }),
  P("mega-hawlucha-ex", "Mega Hawlucha ex", "Basic", "Fighting", 250, {
    weakness: "Psychic", retreat: 1, prize: 3, rarity: "Ultra Rare", setLabel: "Ascended Heroes 116",
    ability: { name: "Tenacious Body", kind: "passive", text: "If this Pokémon would be Knocked Out by damage from an attack, flip a coin. If heads, this Pokémon is not Knocked Out and its remaining HP becomes 10.", effect: { kind: "tenaciousBody" } },
    attacks: [{ name: "Somersault Dive", cost: ["Fighting", "Fighting", "Colorless"], damage: 120, damageLabel: "120+", text: "If there is a Stadium in play, this attack does 140 more damage. Then, discard that Stadium.", effects: [{ kind: "stadiumBonusDiscard", bonus: 140 }] }],
  }),
  P("mega-zygarde-ex", "Mega Zygarde ex", "Basic", "Fighting", 310, {
    weakness: "Grass", retreat: 2, prize: 3, rarity: "Ultra Rare", setLabel: "Perfect Order 47",
    attacks: [
      { name: "Gaia Wave", cost: ["Fighting", "Fighting", "Fighting"], damage: 200, text: "During your opponent's next turn, this Pokémon takes 30 less damage from attacks.", effects: [{ kind: "shieldNextTurn", n: 30 }] },
      { name: "Nullifying Zero", cost: ["Fighting", "Fighting", "Fighting", "Fighting", "Fighting"], damage: 0, damageLabel: "150×", text: "For each of your opponent's Pokémon, flip a coin. If heads, this attack does 150 damage to that Pokémon. (Don't apply Weakness and Resistance for Benched Pokémon.)", effects: [{ kind: "nullifyingZero", n: 150 }] },
    ],
  }),

  // ---------- Emberloft (City 3): Fire ----------
  // New printings only — none repeat earlier towns. Research + sources:
  // ~/workspace/mega-card-clubs-supabase/city3-cards-research.md
  P("moltres", "Moltres", "Basic", "Fire", 120, {
    weakness: "Water", retreat: 1, rarity: "Rare", setLabel: "Phantasmal Flames 14",
    attacks: [{ name: "Fighting Wings", cost: ["Fire"], damage: 20, damageLabel: "20+", text: "If your opponent's Active Pokémon is a Pokémon ex, this attack does 90 more damage.", effects: [{ kind: "bonusVsEx", n: 90 }] }],
  }),
  P("reshiram", "Reshiram", "Basic", "Fire", 130, {
    weakness: "Water", retreat: 2, rarity: "Rare", setLabel: "Phantasmal Flames 17",
    attacks: [
      { name: "Combustion", cost: ["Fire"], damage: 30, text: "" },
      { name: "Burning Flare", cost: ["Fire", "Fire", "Fire", "Fire"], damage: 240, text: "This Pokémon also does 60 damage to itself.", effects: [{ kind: "recoil", n: 60 }] },
    ],
  }),
  P("charcadet", "Charcadet", "Basic", "Fire", 70, {
    weakness: "Water", retreat: 2, setLabel: "Phantasmal Flames 19",
    attacks: [
      { name: "Gather Strength", cost: ["Fire"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 Basic Energy cards, reveal them, and put them into your hand. Then, shuffle your deck.", effects: [{ kind: "searchEnergyToHand", n: 2 }] },
      { name: "Chop", cost: ["Fire"], damage: 10, text: "" },
    ],
  }),
  P("ceruledge", "Ceruledge", "Stage 1", "Fire", 140, {
    evolvesFrom: "Charcadet", weakness: "Water", retreat: 2, rarity: "Uncommon", setLabel: "Phantasmal Flames 20",
    attacks: [{ name: "Infernal Slash", cost: ["Fire"], damage: 220, text: "Discard 4 Basic Fire Energy cards from your hand. If you can't discard 4 cards in this way, this attack does nothing.", effects: [{ kind: "discardHandEnergyGate", energy: "Fire", n: 4 }] }],
  }),
  P("vulpix", "Vulpix", "Basic", "Fire", 70, {
    weakness: "Water", retreat: 1, setLabel: "Chaos Rising 8",
    attacks: [{ name: "Singe", cost: ["Fire"], damage: 0, damageLabel: "—", text: "Your opponent's Active Pokémon is now Burned.", effects: [{ kind: "status", status: "Burned" }] }],
  }),
  P("ninetales", "Ninetales", "Stage 1", "Fire", 120, {
    evolvesFrom: "Vulpix", weakness: "Water", retreat: 1, rarity: "Uncommon", setLabel: "Chaos Rising 9",
    attacks: [
      { name: "Nine-Tailed Transfer", cost: ["Fire"], damage: 0, damageLabel: "—", text: "Move all damage counters from 1 of your Benched Pokémon to your opponent's Active Pokémon.", effects: [{ kind: "moveBenchDamageToActive" }] },
      { name: "Will-O-Wisp", cost: ["Fire", "Fire"], damage: 70, text: "" },
    ],
  }),
  P("fennekin", "Fennekin", "Basic", "Fire", 70, {
    weakness: "Water", retreat: 1, setLabel: "Chaos Rising 11",
    attacks: [
      { name: "Call for Family", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 Basic Pokémon and put them onto your Bench. Then, shuffle your deck.", effects: [{ kind: "searchBenchBasics", n: 2 }] },
      { name: "Steady Firebreathing", cost: ["Fire"], damage: 10, text: "" },
    ],
  }),
  P("braixen", "Braixen", "Stage 1", "Fire", 100, {
    evolvesFrom: "Fennekin", weakness: "Water", retreat: 1, setLabel: "Chaos Rising 12",
    attacks: [{ name: "Flamethrower", cost: ["Fire", "Fire"], damage: 80, text: "Discard an Energy from this Pokémon.", effects: [{ kind: "discardEnergySelf", n: 1 }] }],
  }),
  P("delphox", "Delphox", "Stage 2", "Fire", 160, {
    evolvesFrom: "Braixen", weakness: "Water", retreat: 2, rarity: "Rare", setLabel: "Chaos Rising 13",
    ability: { name: "Flaring Magic", kind: "activated", text: "Once during your turn, you may discard a Basic Fire Energy card from your hand. If you do, draw cards until you have 7 cards in your hand.", effect: { kind: "flaringMagic", n: 7 } },
    attacks: [{ name: "Energized Storm", cost: ["Fire", "Fire"], damage: 0, damageLabel: "30×", text: "This attack does 30 damage for each Energy attached to all Pokémon.", effects: [{ kind: "scaleAllEnergyInPlay", per: 30 }] }],
  }),
  P("litleo", "Litleo", "Basic", "Fire", 70, {
    weakness: "Water", retreat: 1, setLabel: "Chaos Rising 14",
    attacks: [{ name: "Tackle", cost: ["Colorless"], damage: 10, text: "" }],
  }),
  P("mega-pyroar-ex", "Mega Pyroar ex", "Stage 1", "Fire", 340, {
    evolvesFrom: "Litleo", weakness: "Water", retreat: 2, prize: 3, rarity: "Ultra Rare", setLabel: "Chaos Rising 15",
    attacks: [
      { name: "Ferocious Bellow", cost: ["Fire", "Colorless"], damage: 80, text: "During your opponent's next turn, attacks used by the Defending Pokémon do 50 less damage (before applying Weakness and Resistance).", effects: [{ kind: "attackDebuffNextTurn", n: 50 }] },
      { name: "Fiery Big Bang", cost: ["Fire", "Fire", "Colorless"], damage: 290, damageLabel: "290−", text: "This attack does 10 less damage for each damage counter on this Pokémon.", effects: [{ kind: "minusPerSelfCounter", per: 10 }] },
    ],
  }),
  P("numel", "Numel", "Basic", "Fire", 80, {
    weakness: "Water", retreat: 2, setLabel: "Mega Evolution 21",
    attacks: [
      { name: "Call for Family", cost: ["Fire"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 Basic Pokémon and put them onto your Bench. Then, shuffle your deck.", effects: [{ kind: "searchBenchBasics", n: 2 }] },
      { name: "Flare", cost: ["Fire", "Colorless", "Colorless"], damage: 30, text: "" },
    ],
  }),
  P("mega-camerupt-ex", "Mega Camerupt ex", "Stage 1", "Fire", 340, {
    evolvesFrom: "Numel", weakness: "Water", retreat: 4, prize: 3, rarity: "Ultra Rare", setLabel: "Mega Evolution 22",
    attacks: [
      { name: "Roasting Heat", cost: ["Fire"], damage: 80, damageLabel: "80+", text: "If your opponent's Active Pokémon is Burned, this attack does 160 more damage.", effects: [{ kind: "bonusIfStatus", status: "Burned", n: 160 }] },
      { name: "Volcanic Meteor", cost: ["Fire", "Colorless", "Colorless", "Colorless"], damage: 280, text: "Discard 2 Energy from this Pokémon.", effects: [{ kind: "discardEnergySelf", n: 2 }] },
    ],
  }),
  P("tepig", "Tepig", "Basic", "Fire", 80, {
    weakness: "Water", retreat: 2, setLabel: "Ascended Heroes 29",
    attacks: [{ name: "Steady Firebreathing", cost: ["Fire"], damage: 20, text: "" }],
  }),
  P("pignite", "Pignite", "Stage 1", "Fire", 110, {
    evolvesFrom: "Tepig", weakness: "Water", retreat: 3, rarity: "Uncommon", setLabel: "Ascended Heroes 30",
    attacks: [{ name: "Super Singe", cost: ["Fire", "Fire", "Colorless"], damage: 70, text: "Your opponent's Active Pokémon is now Burned.", effects: [{ kind: "status", status: "Burned" }] }],
  }),
  P("mega-emboar-ex", "Mega Emboar ex", "Stage 2", "Fire", 380, {
    evolvesFrom: "Pignite", weakness: "Water", retreat: 4, prize: 3, rarity: "Ultra Rare", setLabel: "Ascended Heroes 31",
    attacks: [{ name: "Crimson Blast", cost: ["Fire", "Fire", "Colorless"], damage: 320, text: "This Pokémon also does 60 damage to itself.", effects: [{ kind: "recoil", n: 60 }] }],
  }),
  P("entei", "Entei", "Basic", "Fire", 140, {
    weakness: "Water", retreat: 3, rarity: "Rare", setLabel: "Ascended Heroes 25",
    attacks: [{ name: "Flare Fall", cost: ["Fire", "Fire"], damage: 30, damageLabel: "30+", text: "If you have at least 4 Fire Energy in play, this attack does 90 more damage.", effects: [{ kind: "bonusIfEnergyInPlayAtLeast", energy: "Fire", count: 4, bonus: 90 }] }],
  }),
  P("ethans-slugma", "Ethan's Slugma", "Basic", "Fire", 80, {
    weakness: "Water", retreat: 2, setLabel: "Ascended Heroes 23",
    attacks: [{ name: "Steady Firebreathing", cost: ["Fire"], damage: 20, text: "" }],
  }),
  P("ethans-magcargo", "Ethan's Magcargo", "Stage 1", "Fire", 130, {
    evolvesFrom: "Ethan's Slugma", weakness: "Water", retreat: 3, rarity: "Rare", setLabel: "Ascended Heroes 24",
    ability: { name: "Melt Away", kind: "passive", text: "If this Pokémon has no Energy attached, it has no Retreat Cost.", effect: { kind: "agile" } },
    attacks: [{ name: "Lava Burst", cost: ["Fire", "Fire", "Fire"], damage: 0, damageLabel: "70×", text: "Discard up to 5 Fire Energy from this Pokémon. This attack does 70 damage for each card you discarded in this way.", effects: [{ kind: "discardSelfEnergyChoiceForDamage", max: 5, per: 70 }] }],
  }),
  P("ethans-ho-oh-ex", "Ethan's Ho-Oh ex", "Basic", "Fire", 230, {
    weakness: "Water", retreat: 2, prize: 2, rarity: "Ultra Rare", setLabel: "Ascended Heroes 26",
    ability: { name: "Golden Flame", kind: "activated", text: "Once during your turn, you may attach up to 2 Basic Fire Energy cards from your hand to 1 of your Benched Ethan's Pokémon.", effect: { kind: "goldenFlame" } },
    attacks: [{ name: "Shining Feathers", cost: ["Fire", "Fire", "Fire", "Fire"], damage: 160, text: "Heal 50 damage from each of your Pokémon.", effects: [{ kind: "healAllOwn", n: 50 }] }],
  }),
  P("salandit", "Salandit", "Basic", "Fire", 70, {
    weakness: "Water", retreat: 1, setLabel: "Perfect Order 15",
    attacks: [{ name: "Ember", cost: ["Fire"], damage: 30, text: "Discard an Energy from this Pokémon.", effects: [{ kind: "discardEnergySelf", n: 1 }] }],
  }),
  P("salazzle-ex", "Salazzle ex", "Stage 1", "Fire", 260, {
    evolvesFrom: "Salandit", weakness: "Water", retreat: 1, prize: 2, rarity: "Ultra Rare", setLabel: "Perfect Order 16",
    attacks: [
      { name: "Nasty Plot", cost: ["Fire"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 cards and put them into your hand. Then, shuffle your deck.", effects: [{ kind: "searchAnyCard", n: 2 }] },
      { name: "Dire Nails", cost: ["Fire", "Fire"], damage: 100, text: "Your opponent's Active Pokémon is now Burned and Poisoned. Switch this Pokémon with 1 of your Benched Pokémon.", effects: [{ kind: "status", status: "Burned" }, { kind: "status", status: "Poisoned" }, { kind: "switchSelf" }] },
    ],
  }),
  P("fletchinder", "Fletchinder", "Stage 1", "Fire", 90, {
    evolvesFrom: "Fletchling", weakness: "Lightning", resistance: "Fighting", retreat: 1, setLabel: "Perfect Order 13",
    attacks: [{ name: "Flare", cost: ["Fire", "Fire"], damage: 60, text: "" }],
  }),
  P("talonflame", "Talonflame", "Stage 2", "Fire", 150, {
    evolvesFrom: "Fletchinder", weakness: "Lightning", resistance: "Fighting", retreat: 1, rarity: "Rare", setLabel: "Perfect Order 14",
    ability: { name: "Sky Hunt", kind: "activated", text: "Once during your turn, you may flip a coin. If heads, discard a random card from your opponent's hand.", effect: { kind: "skyHunt" } },
    attacks: [{ name: "Fire Wing", cost: ["Fire", "Fire"], damage: 110, text: "" }],
  }),

  // ---------- Emberloft (City 3): Colorless flying ----------
  P("fletchling", "Fletchling", "Basic", "Colorless", 60, {
    weakness: "Lightning", resistance: "Fighting", retreat: 1, setLabel: "Perfect Order 66",
    attacks: [
      { name: "Chirp", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 Pokémon that have Fighting Resistance, reveal them, and put them into your hand. Then, shuffle your deck.", effects: [{ kind: "searchPokemonToHand", n: 2, resistance: "Fighting" }] },
      { name: "Peck", cost: ["Colorless", "Colorless"], damage: 20, text: "" },
    ],
  }),
  P("spearow", "Spearow", "Basic", "Colorless", 60, {
    weakness: "Lightning", resistance: "Fighting", retreat: 1, setLabel: "Mega Evolution 102",
    attacks: [{ name: "Pluck", cost: ["Colorless"], damage: 10, text: "Before doing damage, discard all Pokémon Tools from your opponent's Active Pokémon.", effects: [{ kind: "discardOpponentTools" }] }],
  }),
  P("fearow", "Fearow", "Stage 1", "Colorless", 100, {
    evolvesFrom: "Spearow", weakness: "Lightning", resistance: "Fighting", retreat: 1, rarity: "Uncommon", setLabel: "Mega Evolution 103",
    attacks: [{ name: "Repeating Drill", cost: ["Colorless"], damage: 0, damageLabel: "30×", text: "Flip 5 coins. This attack does 30 damage for each heads.", effects: [{ kind: "coinBonus", flips: 5, perHeads: 30 }] }],
  }),
  P("delibird", "Delibird", "Basic", "Colorless", 90, {
    weakness: "Lightning", resistance: "Fighting", retreat: 1, setLabel: "Mega Evolution 105",
    attacks: [
      { name: "Quick Gift", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Search your deck for a card and put it into your hand. Then, shuffle your deck.", effects: [{ kind: "searchAnyCard" }] },
      { name: "Gentle Slap", cost: ["Colorless", "Colorless"], damage: 30, text: "" },
    ],
  }),
  P("larrys-starly", "Larry's Starly", "Basic", "Colorless", 60, {
    weakness: "Lightning", resistance: "Fighting", retreat: 1, setLabel: "Ascended Heroes 168",
    attacks: [
      { name: "Minor Errand-Running", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 Basic Energy cards, reveal them, and put them into your hand. Then, shuffle your deck.", effects: [{ kind: "searchEnergyToHand", n: 2 }] },
      { name: "Glide", cost: ["Colorless"], damage: 10, text: "" },
    ],
  }),
  P("larrys-staravia", "Larry's Staravia", "Stage 1", "Colorless", 90, {
    evolvesFrom: "Larry's Starly", weakness: "Lightning", resistance: "Fighting", retreat: 1, rarity: "Uncommon", setLabel: "Ascended Heroes 169",
    attacks: [
      { name: "Flap", cost: ["Colorless"], damage: 20, text: "" },
      { name: "Razor Wing", cost: ["Colorless", "Colorless"], damage: 50, text: "" },
    ],
  }),
  P("larrys-staraptor", "Larry's Staraptor", "Stage 2", "Colorless", 150, {
    evolvesFrom: "Larry's Staravia", weakness: "Lightning", resistance: "Fighting", retreat: 1, rarity: "Rare", setLabel: "Ascended Heroes 170",
    attacks: [
      { name: "Facade", cost: ["Colorless"], damage: 60, damageLabel: "60+", text: "If this Pokémon is Burned or Poisoned, this attack does 100 more damage.", effects: [{ kind: "bonusIfSelfStatus", statuses: ["Burned", "Poisoned"], n: 100 }] },
      { name: "Feathery Strike", cost: ["Colorless", "Colorless", "Colorless"], damage: 150, text: "Discard 2 Energy from this Pokémon. This attack also does 50 damage to 1 of your opponent's Benched Pokémon. (Don't apply Weakness and Resistance for Benched Pokémon.)", effects: [{ kind: "discardEnergySelf", n: 2 }, { kind: "benchDamage", n: 50 }] },
    ],
  }),
  P("fan-rotom", "Fan Rotom", "Basic", "Colorless", 70, {
    weakness: "Lightning", resistance: "Fighting", retreat: 1, setLabel: "Ascended Heroes 171",
    ability: { name: "Fan Call", kind: "activated", oncePerName: true, text: "Once during your first turn, you may search your deck for up to 3 Colorless Pokémon with 100 HP or less, reveal them, and put them into your hand. Then, shuffle your deck. You can't use more than 1 Fan Call Ability each turn.", effect: { kind: "fanCall" } },
    attacks: [{ name: "Assault Landing", cost: ["Colorless"], damage: 70, text: "If there is no Stadium in play, this attack does nothing.", effects: [{ kind: "requiresStadium" }] }],
  }),
  P("larrys-rufflet", "Larry's Rufflet", "Basic", "Colorless", 70, {
    weakness: "Lightning", resistance: "Fighting", retreat: 1, setLabel: "Ascended Heroes 173",
    attacks: [{ name: "Peck the Wound", cost: ["Colorless", "Colorless"], damage: 20, damageLabel: "20+", text: "If your opponent's Active Pokémon already has any damage counters on it, this attack does 80 more damage.", effects: [{ kind: "bonusIfDamaged", who: "defending", n: 80 }] }],
  }),
  P("larrys-braviary", "Larry's Braviary", "Stage 1", "Colorless", 130, {
    evolvesFrom: "Larry's Rufflet", weakness: "Lightning", resistance: "Fighting", retreat: 1, rarity: "Uncommon", setLabel: "Ascended Heroes 174",
    attacks: [
      { name: "Clutch", cost: ["Colorless", "Colorless"], damage: 50, text: "During your opponent's next turn, the Defending Pokémon can't retreat.", effects: [{ kind: "cantRetreatNextTurn" }] },
      { name: "Brave Bird", cost: ["Colorless", "Colorless", "Colorless"], damage: 120, text: "This Pokémon also does 30 damage to itself.", effects: [{ kind: "recoil", n: 30 }] },
    ],
  }),
  P("hops-cramorant", "Hop's Cramorant", "Basic", "Colorless", 110, {
    weakness: "Lightning", resistance: "Fighting", retreat: 1, rarity: "Uncommon", setLabel: "Ascended Heroes 177",
    attacks: [{ name: "Fickle Spitting", cost: ["Colorless"], damage: 120, text: "If your opponent doesn't have exactly 3 or 4 Prize cards remaining, this attack does nothing.", effects: [{ kind: "prizeCountGate", counts: [3, 4] }] }],
  }),
  P("hoothoot", "Hoothoot", "Basic", "Colorless", 70, {
    weakness: "Lightning", resistance: "Fighting", retreat: 1, setLabel: "Stellar Crown 114 · Classic",
    attacks: [{ name: "Triple Stab", cost: ["Colorless"], damage: 0, damageLabel: "10×", text: "Flip 3 coins. This attack does 10 damage for each heads.", effects: [{ kind: "coinBonus", flips: 3, perHeads: 10 }] }],
  }),
  P("noctowl", "Noctowl", "Stage 1", "Colorless", 100, {
    evolvesFrom: "Hoothoot", weakness: "Lightning", resistance: "Fighting", retreat: 1, rarity: "Rare", setLabel: "Stellar Crown 115 · Classic",
    ability: { name: "Jewel Seeker", kind: "triggered", text: "Once during your turn, when you play this Pokémon from your hand to evolve 1 of your Pokémon, you may search your deck for up to 2 Trainer cards, reveal them, and put them into your hand. Then, shuffle your deck.", effect: { kind: "jewelSeeker" } },
    attacks: [{ name: "Speed Wing", cost: ["Colorless", "Colorless"], damage: 60, text: "" }],
  }),
  P("drampa", "Drampa", "Basic", "Colorless", 130, {
    weakness: "Fighting", retreat: 2, rarity: "Uncommon", setLabel: "Ascended Heroes 176",
    attacks: [
      { name: "Gentle Slap", cost: ["Colorless", "Colorless"], damage: 50, text: "" },
      { name: "Dragon Strike", cost: ["Colorless", "Colorless", "Colorless"], damage: 120, text: "During your next turn, this Pokémon can't use Dragon Strike.", effects: [{ kind: "cannotUseNextTurn" }] },
    ],
  }),

  // Gold chase variants (same name/stats, gold/rainbow chase styling):
  // every Mega Evolution ex plus the other ex chases, each with its own
  // etched-gold-on-prismatic-rainbow default art (default-art.ts).
  // IDs are additive — existing saves/collections/decks stay valid, and
  // the booster Gold slot draws from all of them.
  ...([
    "mega-lucario-ex", "mega-lucario-z-ex", "mega-gardevoir-ex", "mega-charizard-x-ex",
    "mega-venusaur-ex", "mega-rayquaza-ex", "mega-gengar-ex", "mega-greninja-ex",
    "mega-starmie-ex", "gardevoir-ex", "oricorio-ex", "ogerpon-ex", "rayquaza",
    "latias-ex", "pidgeot-ex", "umbreon-ex", "meowth-ex", "greninja-ex", "dragapult-ex",
    "mega-feraligatr-ex", "mega-froslass-ex", "mega-sharpedo-ex", "mega-abomasnow-ex",
    "mega-charizard-y-ex",
    "mismagius-ex", "mega-diancie-ex", "mega-clefable-ex",
    "regirock-ex", "mega-hawlucha-ex", "mega-zygarde-ex",
    "mega-pyroar-ex", "mega-camerupt-ex", "mega-emboar-ex",
    "ethans-ho-oh-ex", "salazzle-ex",
  ] as const).map(
    (baseId): CardDef => ({
      id: `${baseId}-gold`, name: baseId, category: "Pokemon", sub: "Basic",
      prize: 3, rarity: "Mega Hyper Rare", attacks: [], setLabel: "Gold Chase",
    }),
  ),

  // ---------- Trainers ----------
  T("professors-research", "Professor's Research", "Supporter", "Uncommon",
    "Discard your hand and draw 7 cards.", { kind: "discardHandDraw", n: 7 }),
  T("iono", "Iono", "Supporter", "Rare",
    "Each player shuffles their hand into their deck and draws a card for each of their remaining Prize cards.", { kind: "shuffleHandDrawPrizes" }),
  T("boss-orders", "Boss's Orders", "Supporter", "Rare",
    "Switch 1 of your opponent's Benched Pokémon with their Active Pokémon.", { kind: "gust" }),
  T("arven", "Arven", "Supporter", "Uncommon",
    "Search your deck for an Item card or a Pokémon Tool card, reveal it, and put it into your hand.", { kind: "searchItemOrTool" }),
  T("lillie", "Lillie's Determination", "Supporter", "Uncommon",
    "Shuffle your hand into your deck. Then, draw 6 cards. If you have exactly 6 Prize cards remaining, draw 8 cards instead.", { kind: "shuffleHandDraw", n: 6, nIfFullPrizes: 8 }),
  T("dawn", "Dawn", "Supporter", "Uncommon",
    "Search your deck for an Evolution Pokémon, reveal it, and put it into your hand.", { kind: "searchPokemon", filter: "evolution", to: "hand" }),
  T("ultra-ball", "Ultra Ball", "Item", "Uncommon",
    "Discard 2 cards from your hand. Search your deck for a Pokémon, reveal it, and put it into your hand.", { kind: "searchPokemon", filter: "any", to: "hand", discardCost: 2 }),
  T("nest-ball", "Nest Ball", "Item", "Common",
    "Search your deck for a Basic Pokémon and put it onto your Bench.", { kind: "searchPokemon", filter: "basic", to: "bench" }),
  T("buddy-poffin", "Buddy-Buddy Poffin", "Item", "Common",
    "Search your deck for up to 2 Basic Pokémon with 70 HP or less and put them onto your Bench.", { kind: "searchBasicsBench", maxHp: 70, n: 2 }),
  T("rare-candy", "Rare Candy", "Item", "Uncommon",
    "Choose 1 of your Basic Pokémon in play. If you have a Stage 2 card in your hand that evolves from that Pokémon, put it onto that Pokémon to evolve it. (Can't be used on a Pokémon played this turn or during your first turn.)", { kind: "rareCandy" }),
  T("switch", "Switch", "Item", "Common",
    "Switch your Active Pokémon with 1 of your Benched Pokémon.", { kind: "switchOwn" }),
  T("potion", "Potion", "Item", "Common",
    "Heal 30 damage from 1 of your Pokémon.", { kind: "healPokemon", n: 30 }),
  T("super-rod", "Super Rod", "Item", "Common",
    "Shuffle up to 3 Pokémon and/or Basic Energy cards from your discard pile into your deck.", { kind: "recoverFromDiscard", n: 3, mode: "shuffleDeck" }),
  T("energy-retrieval", "Energy Retrieval", "Item", "Common",
    "Put up to 2 Basic Energy cards from your discard pile into your hand.", { kind: "energyFromDiscard", n: 2 }),
  T("earthen-vessel", "Earthen Vessel", "Item", "Uncommon",
    "Discard a card from your hand. Search your deck for up to 2 Basic Energy cards and put them into your hand.", { kind: "searchEnergy", n: 2, discardCost: 1 }),
  T("night-stretcher", "Night Stretcher", "Item", "Common",
    "Put a Pokémon or a Basic Energy card from your discard pile into your hand.", { kind: "recoverFromDiscard", n: 1, mode: "toHand" }),
  T("poke-pad", "Poké Pad", "Item", "Uncommon",
    "Search your deck for a Pokémon that doesn't have a Rule Box, reveal it, and put it into your hand. Then, shuffle your deck. (Pokémon ex have Rule Boxes.)",
    { kind: "searchPokemon", filter: "noRuleBox", to: "hand" }, { setLabel: "Perfect Order 81" }),
  T("prime-catcher", "Prime Catcher", "Item", "Ultra Rare",
    "ACE SPEC. Switch 1 of your opponent's Benched Pokémon with their Active Pokémon. Then, switch your Active Pokémon with 1 of your Benched Pokémon.", { kind: "gustAndSwitch" }),

  T("great-haul-net", "Great Haul Net", "Item", "Uncommon",
    "Choose 1 or both: Shuffle up to 3 Water Pokémon from your discard pile into your deck. Shuffle up to 3 Basic Water Energy cards from your discard pile into your deck.",
    { kind: "greatHaulNet" }, { setLabel: "Chaos Rising 78" }),
  T("wallys-compassion", "Wally's Compassion", "Supporter", "Uncommon",
    "Heal all damage from 1 of your Mega Evolution Pokémon ex. If you healed any damage in this way, put all Energy attached to that Pokémon into your hand.",
    { kind: "wallysCompassion" }, { setLabel: "Mega Evolution 132" }),
  T("surfer", "Surfer", "Supporter", "Common",
    "Switch your Active Pokémon with 1 of your Benched Pokémon. If you do, draw cards until you have 5 cards in your hand.",
    { kind: "switchOwnDrawUntil", n: 5 }, { setLabel: "Ascended Heroes 200" }),

  // Stillfist Sanctuary Trainers (original designs for this game)
  T("meditation-bell", "Meditation Bell", "Item", "Uncommon",
    "Heal 30 damage from 1 of your Pokémon, and it recovers from all Special Conditions.",
    { kind: "healAndCure", n: 30 }, { setLabel: "Stillfist Sanctuary" }),
  T("masters-lesson", "Master's Lesson", "Supporter", "Rare",
    "Search your deck for up to 2 Pokémon of different types, reveal them, and put them into your hand. Then, shuffle your deck.",
    { kind: "searchTwoTypes" }, { setLabel: "Stillfist Sanctuary" }),

  // Emberloft Trainers (original designs for this game)
  T("ember-pellet", "Ember Pellet", "Item", "Common",
    "Heal 40 damage from 1 of your Pokémon, and it recovers from all Special Conditions.",
    { kind: "healAndCure", n: 40 }, { setLabel: "Emberloft" }),
  T("stoke-the-flames", "Stoke the Flames", "Supporter", "Uncommon",
    "Put up to 2 Basic Energy cards from your discard pile into your hand.",
    { kind: "energyFromDiscard", n: 2 }, { setLabel: "Emberloft" }),

  // Tools
  T("focus-sash", "Focus Sash", "Tool", "Uncommon",
    "If the Pokémon this card is attached to would be Knocked Out by damage from an attack, it is not Knocked Out and its remaining HP becomes 10. Then, discard this card.",
    { kind: "healPokemon", n: 0 }, { toolEffect: { focusSash: true }, setLabel: "Stillfist Sanctuary" }),
  T("bravery-charm", "Bravery Charm", "Tool", "Uncommon",
    "The Pokémon this card is attached to gets +50 HP.", { kind: "healPokemon", n: 0 }, { toolEffect: { hpBonus: 50 } }),
  T("heros-cape", "Hero's Cape", "Tool", "Ultra Rare",
    "ACE SPEC. The Pokémon this card is attached to gets +100 HP.", { kind: "healPokemon", n: 0 }, { toolEffect: { hpBonus: 100 } }),
  T("rescue-board", "Rescue Board", "Tool", "Common",
    "The Retreat Cost of the Pokémon this card is attached to is 1 less.", { kind: "healPokemon", n: 0 }, { toolEffect: { retreatReduction: 1 } }),
  T("muscle-band", "Muscle Band", "Tool", "Uncommon",
    "Attacks used by the Pokémon this card is attached to do 20 more damage to your opponent's Active Pokémon.", { kind: "healPokemon", n: 0 }, { toolEffect: { damageBonus: 20 } }),
  T("air-balloon", "Air Balloon", "Tool", "Uncommon",
    "The Retreat Cost of the Pokémon this card is attached to is 2 less.", { kind: "healPokemon", n: 0 }, { toolEffect: { retreatReduction: 2 }, setLabel: "Black Bolt 79" }),
  T("feather-charm", "Feather Charm", "Tool", "Uncommon",
    "The Pokémon this card is attached to gets +20 HP and its Retreat Cost is 1 less.",
    { kind: "healPokemon", n: 0 }, { toolEffect: { hpBonus: 20, retreatReduction: 1 }, setLabel: "Emberloft" }),

  // Stadiums
  T("artazon", "Artazon", "Stadium", "Uncommon",
    "Once during each player's turn, that player may search their deck for a Basic Pokémon and put it onto their Bench.", { kind: "healPokemon", n: 0 }, { stadiumEffect: { kind: "searchBasicBench" } }),
  T("spikemuth-gym", "Spikemuth Gym", "Stadium", "Uncommon",
    "Once during each player's turn, that player may search their deck for a Darkness Pokémon and put it into their hand.", { kind: "healPokemon", n: 0 }, { stadiumEffect: { kind: "searchTypeHand", type: "Darkness" } }),
  T("pokemon-center", "Pokémon Center", "Stadium", "Rare",
    "Once during each player's turn, that player may heal 20 damage from their Active Pokémon.", { kind: "healPokemon", n: 0 }, { stadiumEffect: { kind: "healActive", n: 20 } }),
  T("surfing-beach", "Surfing Beach", "Stadium", "Uncommon",
    "Once during each player's turn, that player may switch their Active Water Pokémon with 1 of their Benched Water Pokémon.",
    { kind: "healPokemon", n: 0 }, { stadiumEffect: { kind: "switchWater" }, setLabel: "Mega Evolution 129" }),

  T("zen-garden", "Zen Garden", "Stadium", "Uncommon",
    "The Retreat Cost of each Psychic Pokémon and each Fighting Pokémon in play is 1 less.",
    { kind: "healPokemon", n: 0 }, { stadiumEffect: { kind: "retreatReductionTypes", types: ["Psychic", "Fighting"], n: 1 }, setLabel: "Stillfist Sanctuary" }),
  T("thermal-updraft", "Thermal Updraft", "Stadium", "Uncommon",
    "The Retreat Cost of each Fire Pokémon and each Colorless Pokémon in play is 1 less.",
    { kind: "healPokemon", n: 0 }, { stadiumEffect: { kind: "retreatReductionTypes", types: ["Fire", "Colorless"], n: 1 }, setLabel: "Emberloft" }),

  // ---------- Mega Celebrations evolution bases (regular pool) ----------
  // Obtainable from regular packs so the Mega Celebrations evolutions
  // are playable; NOT in the Mega Celebrations pack (no megaTier).
  P("exeggcute", "Exeggcute", "Basic", "Grass", 60, {
    weakness: "Fire", retreat: 1, setLabel: "Paldea Evolved",
    attacks: [{ name: "Absorb", cost: ["Grass"], damage: 10, text: "Heal 10 damage from this Pokémon.", effects: [{ kind: "healSelf", n: 10 }] }],
  }),
  P("toxel", "Toxel", "Basic", "Lightning", 60, {
    weakness: "Fighting", retreat: 1, setLabel: "Surging Sparks",
    attacks: [{ name: "Nuzzle", cost: ["Lightning"], damage: 10, text: "Flip a coin. If heads, your opponent's Active Pokémon is now Paralyzed.", effects: [{ kind: "statusCoin", status: "Paralyzed" }] }],
  }),
  P("litwick", "Litwick", "Basic", "Fire", 60, {
    weakness: "Water", retreat: 1, setLabel: "Twilight Masquerade",
    attacks: [{ name: "Singe", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Your opponent's Active Pokémon is now Burned.", effects: [{ kind: "status", status: "Burned" }] }],
  }),
  P("lampent", "Lampent", "Stage 1", "Fire", 90, {
    evolvesFrom: "Litwick", weakness: "Water", retreat: 1, rarity: "Uncommon", setLabel: "Twilight Masquerade",
    attacks: [
      { name: "Flame Charge", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Search your deck for a Basic Fire Energy card and attach it to this Pokémon. Then, shuffle your deck.", effects: [{ kind: "attachFromDeckSelf", energy: "Fire", n: 1 }] },
      { name: "Flare", cost: ["Fire", "Colorless"], damage: 40, text: "" },
    ],
  }),
  P("rockruff", "Rockruff", "Basic", "Fighting", 70, {
    weakness: "Grass", retreat: 1, setLabel: "Paldea Evolved",
    attacks: [{ name: "Rock Throw", cost: ["Fighting"], damage: 20, text: "" }],
  }),
  P("gimmighoul", "Gimmighoul", "Basic", "Metal", 60, {
    weakness: "Fire", resistance: "Grass", retreat: 1, setLabel: "Paldea Evolved",
    attacks: [{ name: "Astonish", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Flip a coin. If heads, discard a random card from your opponent's hand.", effects: [{ kind: "coinDiscardOpponentHand" }] }],
  }),
  P("jangmo-o", "Jangmo-o", "Basic", "Dragon", 60, {
    retreat: 1, setLabel: "Stellar Crown",
    attacks: [{ name: "Headbutt", cost: ["Fighting"], damage: 20, text: "" }],
  }),
  P("hakamo-o", "Hakamo-o", "Stage 1", "Dragon", 90, {
    evolvesFrom: "Jangmo-o", retreat: 1, rarity: "Uncommon", setLabel: "Stellar Crown",
    attacks: [{ name: "Dragon Claw", cost: ["Fighting", "Colorless"], damage: 50, text: "" }],
  }),
  P("tandemaus", "Tandemaus", "Basic", "Colorless", 50, {
    weakness: "Fighting", retreat: 1, setLabel: "Paldea Evolved",
    attacks: [{ name: "Call for Family", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Search your deck for a Tandemaus and put it onto your Bench. Then, shuffle your deck.", effects: [{ kind: "searchBenchBasics", n: 1, name: "Tandemaus" }] }],
  }),
  P("bagon", "Bagon", "Basic", "Dragon", 60, {
    retreat: 1, setLabel: "Journey Together",
    attacks: [{ name: "Bite", cost: ["Colorless"], damage: 20, text: "" }],
  }),
  P("shelgon", "Shelgon", "Stage 1", "Dragon", 100, {
    evolvesFrom: "Bagon", retreat: 2, rarity: "Uncommon", setLabel: "Journey Together",
    attacks: [{ name: "Ram", cost: ["Colorless", "Colorless"], damage: 40, text: "" }],
  }),
  P("skitty", "Skitty", "Basic", "Colorless", 60, {
    weakness: "Fighting", retreat: 1, setLabel: "Scarlet & Violet",
    attacks: [
      { name: "Sing", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Flip a coin. If heads, your opponent's Active Pokémon is now Asleep.", effects: [{ kind: "statusCoin", status: "Asleep" }] },
      { name: "Tackle", cost: ["Colorless", "Colorless"], damage: 20, text: "" },
    ],
  }),
  P("larvitar", "Larvitar", "Basic", "Fighting", 60, {
    weakness: "Grass", retreat: 1, setLabel: "Obsidian Flames",
    attacks: [{ name: "Bite", cost: ["Fighting"], damage: 20, text: "" }],
  }),
  P("dark-pupitar", "Dark Pupitar", "Stage 1", "Darkness", 80, {
    evolvesFrom: "Larvitar", weakness: "Fighting", resistance: "Psychic", retreat: 1, rarity: "Uncommon", setLabel: "EX Team Rocket Returns 40",
    attacks: [{ name: "Poison Jab", cost: ["Darkness", "Colorless"], damage: 30, text: "Your opponent's Active Pokémon is now Poisoned.", effects: [{ kind: "status", status: "Poisoned" }] }],
  }),
  P("scyther", "Scyther", "Basic", "Grass", 70, {
    weakness: "Fire", retreat: 1, setLabel: "151",
    attacks: [{ name: "Fury Cutter", cost: ["Grass"], damage: 10, damageLabel: "10+", text: "Flip a coin. If heads, this attack does 20 more damage.", effects: [{ kind: "coinBonus", flips: 1, perHeads: 20 }] }],
  }),
  P("beldum", "Beldum", "Basic", "Metal", 60, {
    weakness: "Fire", resistance: "Grass", retreat: 1, setLabel: "Stellar Crown",
    attacks: [{ name: "Take Down", cost: ["Metal"], damage: 30, text: "This Pokémon also does 10 damage to itself.", effects: [{ kind: "recoil", n: 10 }] }],
  }),
  P("metang", "Metang", "Stage 1", "Metal", 100, {
    evolvesFrom: "Beldum", weakness: "Fire", resistance: "Grass", retreat: 2, rarity: "Uncommon", setLabel: "Stellar Crown",
    attacks: [{ name: "Metal Claw", cost: ["Metal", "Colorless"], damage: 40, text: "" }],
  }),
  P("palkia", "Palkia", "Basic", "Water", 110, {
    weakness: "Lightning", retreat: 2, rarity: "Rare", setLabel: "Great Encounters 26",
    ability: A("Transback", "triggered",
      "Once during your turn, when you put this Pokémon from your hand onto your Bench, you may switch it with your Active Pokémon.",
      { kind: "transback" }),
    attacks: [{ name: "Spacial Rend", cost: ["Water", "Water", "Colorless"], damage: 80, text: "" }],
  }),
  P("gardevoir-ex-classic-base", "Gardevoir-EX", "Basic", "Psychic", 170, {
    weakness: "Metal", resistance: "Darkness", retreat: 2, prize: 2, ruleBox: true, rarity: "Ultra Rare", setLabel: "Primal Clash 105",
    attacks: [
      { name: "Shining Wind", cost: ["Psychic", "Colorless"], damage: 50, text: "Heal 30 damage from this Pokémon.", effects: [{ kind: "healSelf", n: 30 }] },
      { name: "Life Leap", cost: ["Psychic", "Colorless", "Colorless"], damage: 110, text: "" },
    ],
  }),
  P("greninja", "Greninja", "Stage 2", "Water", 130, {
    evolvesFrom: "Frogadier", weakness: "Grass", retreat: 1, rarity: "Rare", setLabel: "BREAKpoint 40",
    ability: A("Water Shuriken", "activated",
      "Once during your turn, you may discard a Basic Water Energy card from your hand. If you do, put 3 damage counters on 1 of your opponent's Pokémon.",
      { kind: "mortalShuriken", counters: 3, activeOnly: false }),
    attacks: [{ name: "Mist Slash", cost: ["Water"], damage: 50, ignoreEffects: true, text: "This attack's damage isn't affected by any effects on your opponent's Active Pokémon." }],
  }),
  P("cosmog", "Cosmog", "Basic", "Psychic", 60, {
    weakness: "Darkness", resistance: "Fighting", retreat: 1, setLabel: "Surging Sparks",
    attacks: [{ name: "Teleport", cost: ["Colorless"], damage: 10, text: "Switch this Pokémon with 1 of your Benched Pokémon.", effects: [{ kind: "switchSelf" }] }],
  }),
  P("cosmoem", "Cosmoem", "Stage 1", "Psychic", 90, {
    evolvesFrom: "Cosmog", weakness: "Darkness", resistance: "Fighting", retreat: 2, rarity: "Uncommon", setLabel: "Surging Sparks",
    attacks: [{ name: "Psybeam", cost: ["Psychic"], damage: 30, text: "Flip a coin. If heads, your opponent's Active Pokémon is now Confused.", effects: [{ kind: "statusCoin", status: "Confused" }] }],
  }),
  P("mew-v", "Mew V", "Basic", "Psychic", 70, {
    weakness: "Darkness", resistance: "Fighting", retreat: 0, prize: 2, ruleBox: true, rarity: "Ultra Rare", setLabel: "Fusion Strike 113",
    attacks: [{ name: "Psychic Leap", cost: ["Psychic"], damage: 70, text: "Switch this Pokémon with 1 of your Benched Pokémon.", effects: [{ kind: "switchSelf" }] }],
  }),
  P("arceus-v", "Arceus V", "Basic", "Colorless", 220, {
    weakness: "Fighting", retreat: 2, prize: 2, ruleBox: true, rarity: "Ultra Rare", setLabel: "Brilliant Stars 122",
    attacks: [
      { name: "Trinity Charge", cost: ["Colorless", "Colorless"], damage: 0, damageLabel: "—", text: "Search your deck for up to 3 Basic Energy cards and attach them to your Pokémon V in any way you like. Then, shuffle your deck.", effects: [{ kind: "searchAttachEnergyDeck", n: 3, target: "V" }] },
      { name: "Power Edge", cost: ["Colorless", "Colorless", "Colorless"], damage: 130, text: "" },
    ],
  }),

  // ---------- Mega Celebrations: Illustration Rares 129–146 ----------
  P("alolan-exeggutor-ir", "Alolan Exeggutor", "Stage 1", "Grass", 150, {
    ...M_IR, evolvesFrom: "Exeggcute", weakness: "Fire", retreat: 4, setLabel: "30th Celebration 129",
    ability: A("Scale Up", "passive",
      "If this Pokémon has 6 or more Grass Energy attached to it, it gets +250 HP.",
      { kind: "scaleUp", energy: "Grass", count: 6, hp: 250 }),
    attacks: [{ name: "Mega Drain", cost: ["Grass", "Colorless", "Colorless", "Colorless"], damage: 150, text: "Heal 50 damage from this Pokémon.", effects: [{ kind: "healSelf", n: 50 }] }],
  }),
  P("moltres-ir", "Moltres", "Basic", "Fire", 120, {
    ...M_IR, weakness: "Water", retreat: 1, setLabel: "30th Celebration 130",
    ability: A("Fiery Flapping", "activated",
      "Once during your turn, if Articuno and Zapdos are in play, you may attach a Basic Fire Energy card from your hand to this Pokémon.",
      { kind: "birdFlapping", energy: "Fire", allies: ["Articuno", "Zapdos"] }),
    attacks: [{ name: "Fire Spin", cost: ["Fire", "Fire", "Colorless"], damage: 130, text: "Discard 2 Energy from this Pokémon.", effects: [{ kind: "discardEnergySelf", n: 2 }] }],
  }),
  P("lapras-ir", "Lapras", "Basic", "Water", 130, {
    ...M_IR, weakness: "Metal", retreat: 2, setLabel: "30th Celebration 131",
    attacks: [
      { name: "Ferry Across", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Search your deck for a Supporter card, reveal it, and put it into your hand. Then, shuffle your deck.", effects: [{ kind: "searchSupporterToHand" }] },
      { name: "Ice Beam", cost: ["Water", "Colorless", "Colorless"], damage: 80, text: "Flip a coin. If heads, your opponent's Active Pokémon is now Paralyzed.", effects: [{ kind: "statusCoin", status: "Paralyzed" }] },
    ],
  }),
  P("articuno-ir", "Articuno", "Basic", "Water", 120, {
    ...M_IR, weakness: "Metal", retreat: 1, setLabel: "30th Celebration 132",
    ability: A("Frosty Flapping", "activated",
      "Once during your turn, if Moltres and Zapdos are in play, you may attach a Basic Water Energy card from your hand to this Pokémon.",
      { kind: "birdFlapping", energy: "Water", allies: ["Moltres", "Zapdos"] }),
    attacks: [{ name: "Hail", cost: ["Water", "Water", "Colorless"], damage: 0, damageLabel: "30", text: "This attack does 30 damage to each of your opponent's Pokémon.", effects: [{ kind: "damageEachOpponent", n: 30, applyWeakResist: true }] }],
  }),
  P("zapdos-ir", "Zapdos", "Basic", "Lightning", 120, {
    ...M_IR, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration 133",
    ability: A("Flash-Pop Flapping", "activated",
      "Once during your turn, if Moltres and Articuno are in play, you may attach a Basic Lightning Energy card from your hand to this Pokémon.",
      { kind: "birdFlapping", energy: "Lightning", allies: ["Moltres", "Articuno"] }),
    attacks: [{ name: "Thundering Lightning", cost: ["Lightning", "Lightning", "Lightning", "Colorless"], damage: 210, text: "This Pokémon also does 60 damage to itself.", effects: [{ kind: "recoil", n: 60 }] }],
  }),
  P("toxtricity-ir", "Toxtricity", "Stage 1", "Lightning", 140, {
    ...M_IR, evolvesFrom: "Toxel", weakness: "Fighting", retreat: 2, setLabel: "30th Celebration 134",
    attacks: [
      { name: "Light Punch", cost: ["Lightning"], damage: 40, text: "" },
      { name: "Thunderous Bolt", cost: ["Lightning", "Colorless", "Colorless"], damage: 150, text: "During your next turn, this Pokémon can't attack.", effects: [{ kind: "cannotAttackNextTurn" }] },
    ],
  }),
  P("morpeko-ir", "Morpeko", "Basic", "Lightning", 70, {
    ...M_IR, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration 135",
    attacks: [
      { name: "Select a Snack", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Discard the top 3 cards of your deck, then put 1 of those cards into your hand.", effects: [{ kind: "discardTopPickOne", mill: 3 }] },
      { name: "Slap", cost: ["Lightning"], damage: 30, text: "" },
    ],
  }),
  P("drifloon-ir", "Drifloon", "Basic", "Psychic", 70, {
    ...M_IR, weakness: "Darkness", resistance: "Fighting", retreat: 1, setLabel: "30th Celebration 136",
    attacks: [{ name: "Float Up", cost: ["Psychic"], damage: 20, text: "You may shuffle this Pokémon and all attached cards into your deck.", effects: [{ kind: "shuffleSelfIntoDeck" }] }],
  }),
  P("chandelure-ir", "Chandelure", "Stage 2", "Psychic", 140, {
    ...M_IR, evolvesFrom: "Lampent", weakness: "Darkness", resistance: "Fighting", retreat: 2, setLabel: "30th Celebration 137",
    attacks: [{ name: "Eerie Glow", cost: ["Psychic", "Psychic"], damage: 130, text: "Your opponent's Active Pokémon is now Burned and Confused.", effects: [{ kind: "status", status: "Burned" }, { kind: "status", status: "Confused" }] }],
  }),
  P("lycanroc-ir", "Lycanroc", "Stage 1", "Fighting", 130, {
    ...M_IR, evolvesFrom: "Rockruff", weakness: "Grass", retreat: 2, setLabel: "30th Celebration 138",
    attacks: [
      { name: "Counter", cost: ["Fighting"], damage: 10, damageLabel: "10+", text: "This attack does 10 damage plus the amount of damage this Pokémon took from attacks during your opponent's last turn.", effects: [{ kind: "bonusLastTurnDamageTaken" }] },
      { name: "Boulder Crush", cost: ["Fighting", "Fighting"], damage: 80, text: "" },
    ],
  }),
  P("alolan-meowth-ir", "Alolan Meowth", "Basic", "Darkness", 60, {
    ...M_IR, weakness: "Grass", retreat: 1, setLabel: "30th Celebration 139",
    attacks: [{ name: "Pay Day", cost: [], damage: 10, text: "Draw a card.", effects: [{ kind: "draw", n: 1 }] }],
  }),
  P("scraggy-ir", "Scraggy", "Basic", "Darkness", 80, {
    ...M_IR, weakness: "Grass", retreat: 2, setLabel: "30th Celebration 140",
    attacks: [
      { name: "Nitpick", cost: ["Darkness"], damage: 0, damageLabel: "—", text: "Your opponent shuffles their hand into their deck and draws 4 cards.", effects: [{ kind: "oppShuffleHandDraw", n: 4 }] },
      { name: "Corkscrew Punch", cost: ["Darkness", "Colorless"], damage: 30, text: "" },
    ],
  }),
  P("galarian-meowth-ir", "Galarian Meowth", "Basic", "Metal", 70, {
    ...M_IR, weakness: "Fire", resistance: "Grass", retreat: 1, setLabel: "30th Celebration 141",
    attacks: [
      { name: "Pay Day", cost: ["Colorless"], damage: 10, text: "Draw a card.", effects: [{ kind: "draw", n: 1 }] },
      { name: "Treasure Rush", cost: ["Metal"], damage: 0, damageLabel: "10×", text: "This attack does 10 damage for each card in your hand.", effects: [{ kind: "scalePerHandCard", per: 10 }] },
    ],
  }),
  P("gholdengo-ir", "Gholdengo", "Stage 1", "Metal", 130, {
    ...M_IR, evolvesFrom: "Gimmighoul", weakness: "Fire", resistance: "Grass", retreat: 2, setLabel: "30th Celebration 142",
    attacks: [
      { name: "Celebration", cost: ["Metal"], damage: 0, damageLabel: "—", text: "If you have exactly 30 cards in your hand, take 2 Prize cards. If you do, shuffle your hand into your deck.", effects: [{ kind: "celebration30" }] },
      { name: "Triple Smash", cost: ["Metal"], damage: 0, damageLabel: "50×", text: "Flip 3 coins. This attack does 50 damage for each heads.", effects: [{ kind: "coinBonus", flips: 3, perHeads: 50 }] },
    ],
  }),
  P("kommo-o-ir", "Kommo-o", "Stage 2", "Dragon", 180, {
    ...M_IR, evolvesFrom: "Hakamo-o", retreat: 2, setLabel: "30th Celebration 143",
    attacks: [{ name: "Blazing Uppercut", cost: ["Lightning", "Fighting", "Colorless"], damage: 250, text: "" }],
  }),
  P("meowth-ir", "Meowth", "Basic", "Colorless", 60, {
    ...M_IR, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration 144",
    attacks: [{ name: "Pay Day", cost: ["Colorless", "Colorless"], damage: 30, text: "Draw a card.", effects: [{ kind: "draw", n: 1 }] }],
  }),
  P("hisuian-zorua-ir", "Hisuian Zorua", "Basic", "Colorless", 60, {
    ...M_IR, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration 145",
    attacks: [{ name: "Scratch", cost: ["Colorless"], damage: 20, text: "" }],
  }),
  P("maushold-ir", "Maushold", "Stage 1", "Colorless", 80, {
    ...M_IR, evolvesFrom: "Tandemaus", weakness: "Fighting", retreat: 1, setLabel: "30th Celebration 146",
    attacks: [
      { name: "Gnaw Together", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Flip a coin for each Maushold you have in play. For each heads, discard the top 2 cards of your opponent's deck.", effects: [{ kind: "millOpponentFlipPerNamed", name: "Maushold", mill: 2 }] },
      { name: "Pound", cost: ["Colorless"], damage: 40, text: "" },
    ],
  }),

  // ---------- Mega Celebrations: SIR 147–156, FUR 157–158, RGB Mew ----------
  P("fuecoco-ex-sir", "Fuecoco ex", "Basic", "Fire", 210, {
    ...M_SIR, weakness: "Water", retreat: 2, prize: 2, ruleBox: true, setLabel: "30th Celebration 147",
    attacks: [
      { name: "Singe", cost: ["Fire"], damage: 0, damageLabel: "—", text: "Your opponent's Active Pokémon is now Burned.", effects: [{ kind: "status", status: "Burned" }] },
      { name: "Cheerful Flame", cost: ["Fire", "Fire", "Colorless"], damage: 0, damageLabel: "70×", text: "This attack does 70 damage for each Prize card you have taken.", effects: [{ kind: "scalePerPrizesTaken", per: 70 }] },
    ],
  }),
  P("greninja-ex-sir", "Greninja ex", "Stage 2", "Water", 300, {
    ...M_SIR, evolvesFrom: "Frogadier", weakness: "Lightning", retreat: 1, prize: 2, ruleBox: true, setLabel: "30th Celebration 148",
    attacks: [
      { name: "Stealthy Slash", cost: ["Water"], damage: 0, damageLabel: "30×", text: "This attack does 30 damage to 1 of your opponent's Pokémon for each damage counter on this Pokémon.", effects: [{ kind: "damageAnyPerSelfCounter", per: 30 }] },
      { name: "Aqua Edge", cost: ["Water", "Water"], damage: 160, text: "" },
    ],
  }),
  P("pikachu-ex-day", "Pikachu ex", "Basic", "Lightning", 190, {
    ...M_SIR, weakness: "Fighting", retreat: 1, prize: 2, ruleBox: true, setLabel: "30th Celebration 149 · Day",
    attacks: [
      { name: "Pika-Pika Parade", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Search your deck for any number of Basic Pokémon and put them onto your Bench. Then, shuffle your deck.", effects: [{ kind: "searchBenchBasics", n: 5 }] },
      { name: "Thunderbolt", cost: ["Lightning", "Lightning", "Colorless"], damage: 200, text: "Discard all Energy from this Pokémon.", effects: [{ kind: "discardEnergySelf", n: 99 }] },
    ],
  }),
  P("pikachu-ex-night", "Pikachu ex", "Basic", "Lightning", 190, {
    ...M_SIR, weakness: "Fighting", retreat: 1, prize: 2, ruleBox: true, setLabel: "30th Celebration 150 · Night",
    attacks: [
      { name: "Zip-Zap Frenzy", cost: ["Lightning"], damage: 0, damageLabel: "—", text: "Attach any number of Basic Energy cards from your hand to your Pokémon in any way you like.", effects: [{ kind: "attachHandEnergyAny" }] },
      { name: "Thunder", cost: ["Lightning", "Lightning", "Colorless"], damage: 200, text: "This Pokémon also does 30 damage to itself.", effects: [{ kind: "recoil", n: 30 }] },
    ],
  }),
  P("mewtwo-ex-sir", "Mewtwo ex", "Basic", "Psychic", 230, {
    ...M_SIR, weakness: "Darkness", resistance: "Fighting", retreat: 2, prize: 2, ruleBox: true, setLabel: "30th Celebration 151",
    attacks: [
      { name: "Photon Bullets", cost: ["Psychic", "Psychic"], damage: 0, damageLabel: "50", text: "This attack does 50 damage to each of your opponent's Pokémon ex.", effects: [{ kind: "damageEachOpponentEx", n: 50 }] },
      { name: "Psychic Powers", cost: ["Psychic", "Psychic", "Psychic"], damage: 230, text: "During your next turn, this Pokémon can't attack.", effects: [{ kind: "cannotAttackNextTurn" }] },
    ],
  }),
  P("mew-ex-sir", "Mew ex", "Basic", "Psychic", 160, {
    ...M_SIR, weakness: "Darkness", resistance: "Fighting", retreat: 0, prize: 2, ruleBox: true, setLabel: "30th Celebration 152",
    ability: A("Memory Helix", "passive",
      "This Pokémon can use the attacks of your Benched Pokémon. (You still need the necessary Energy to use each attack.)",
      { kind: "memoryHelix" }),
    attacks: [{ name: "Teleportation Burst", cost: ["Psychic"], damage: 30, text: "You may switch this Pokémon with 1 of your Benched Pokémon.", effects: [{ kind: "switchSelf" }] }],
  }),
  P("sylveon-ex-sir", "Sylveon ex", "Stage 1", "Psychic", 270, {
    ...M_SIR, evolvesFrom: "Eevee", weakness: "Metal", retreat: 2, prize: 2, ruleBox: true, setLabel: "30th Celebration 153",
    attacks: [{ name: "Colorful Harmony", cost: ["Psychic", "Colorless", "Colorless"], damage: 0, damageLabel: "50×", text: "This attack does 50 damage for each type of Basic Energy attached to all of your Pokémon.", effects: [{ kind: "scalePerEnergyTypesAttachedAll", per: 50 }] }],
  }),
  P("gengar-ex-sir", "Gengar ex", "Stage 2", "Darkness", 280, {
    ...M_SIR, evolvesFrom: "Haunter", weakness: "Fighting", retreat: 2, prize: 2, ruleBox: true, setLabel: "30th Celebration 154",
    ability: A("Fainting Spell", "triggered",
      "If this Pokémon is Knocked Out by damage from an attack from your opponent's Pokémon, flip a coin. If heads, the Attacking Pokémon is Knocked Out.",
      { kind: "faintingSpell" }),
    attacks: [{ name: "Chaotic Pain", cost: ["Darkness", "Darkness"], damage: 0, damageLabel: "—", text: "Put 13 damage counters on 1 of your opponent's Pokémon.", effects: [{ kind: "countersAnyOpponent", n: 13 }] }],
  }),
  P("jirachi-ex-sir", "Jirachi ex", "Basic", "Metal", 160, {
    ...M_SIR, weakness: "Fire", resistance: "Grass", retreat: 1, prize: 2, ruleBox: true, setLabel: "30th Celebration 155",
    attacks: [
      { name: "Wish Granter", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Draw cards until you have 7 cards in your hand.", effects: [{ kind: "drawUntil", n: 7 }] },
      { name: "Swift", cost: ["Colorless", "Colorless", "Colorless"], damage: 150, ignoreWeakResist: true, ignoreEffects: true, text: "This attack's damage isn't affected by Weakness, Resistance, or any effects on your opponent's Active Pokémon." },
    ],
  }),
  P("salamence-ex-sir", "Salamence ex", "Stage 2", "Dragon", 330, {
    ...M_SIR, evolvesFrom: "Shelgon", retreat: 2, prize: 2, ruleBox: true, setLabel: "30th Celebration 156",
    attacks: [
      { name: "Booming Call", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Put up to 3 Dragon Pokémon from your discard pile onto your Bench.", effects: [{ kind: "recoverDragonBench", n: 3 }] },
      { name: "Dragon Pulse", cost: ["Fire", "Water"], damage: 240, text: "Discard the top 2 cards of your deck.", effects: [{ kind: "millSelfTop", n: 2 }] },
    ],
  }),
  // Futuristic Rares: duplicate gameplay of the SIR printings.
  P("mewtwo-ex-fur", "Mewtwo ex", "Basic", "Psychic", 230, {
    ...M_FUR, weakness: "Darkness", resistance: "Fighting", retreat: 2, prize: 2, ruleBox: true, setLabel: "30th Celebration 157 · Futuristic",
    attacks: [
      { name: "Photon Bullets", cost: ["Psychic", "Psychic"], damage: 0, damageLabel: "50", text: "This attack does 50 damage to each of your opponent's Pokémon ex.", effects: [{ kind: "damageEachOpponentEx", n: 50 }] },
      { name: "Psychic Powers", cost: ["Psychic", "Psychic", "Psychic"], damage: 230, text: "During your next turn, this Pokémon can't attack.", effects: [{ kind: "cannotAttackNextTurn" }] },
    ],
  }),
  P("mew-ex-fur", "Mew ex", "Basic", "Psychic", 160, {
    ...M_FUR, weakness: "Darkness", resistance: "Fighting", retreat: 0, prize: 2, ruleBox: true, setLabel: "30th Celebration 158 · Futuristic",
    ability: A("Memory Helix", "passive",
      "This Pokémon can use the attacks of your Benched Pokémon. (You still need the necessary Energy to use each attack.)",
      { kind: "memoryHelix" }),
    attacks: [{ name: "Teleportation Burst", cost: ["Psychic"], damage: 30, text: "You may switch this Pokémon with 1 of your Benched Pokémon.", effects: [{ kind: "switchSelf" }] }],
  }),
  // RGB Mew: duplicate gameplay, three color printings.
  P("rgb-mew-r", "Mew", "Basic", "Psychic", 60, {
    ...M_RGB, weakness: "Darkness", resistance: "Fighting", retreat: 1, setLabel: "30th Celebration · RGB Mew (Red)",
    attacks: [{ name: "Psychic", cost: ["Psychic", "Psychic"], damage: 10, damageLabel: "10+", text: "This attack does 40 more damage for each Energy attached to your opponent's Active Pokémon.", effects: [{ kind: "bonusPerDefendingEnergy", per: 40 }] }],
  }),
  P("rgb-mew-g", "Mew", "Basic", "Psychic", 60, {
    ...M_RGB, weakness: "Darkness", resistance: "Fighting", retreat: 1, setLabel: "30th Celebration · RGB Mew (Green)",
    attacks: [{ name: "Psychic", cost: ["Psychic", "Psychic"], damage: 10, damageLabel: "10+", text: "This attack does 40 more damage for each Energy attached to your opponent's Active Pokémon.", effects: [{ kind: "bonusPerDefendingEnergy", per: 40 }] }],
  }),
  P("rgb-mew-b", "Mew", "Basic", "Psychic", 60, {
    ...M_RGB, weakness: "Darkness", resistance: "Fighting", retreat: 1, setLabel: "30th Celebration · RGB Mew (Blue)",
    attacks: [{ name: "Psychic", cost: ["Psychic", "Psychic"], damage: 10, damageLabel: "10+", text: "This attack does 40 more damage for each Energy attached to your opponent's Active Pokémon.", effects: [{ kind: "bonusPerDefendingEnergy", per: 40 }] }],
  }),

  // ---------- Mega Celebrations: Classic Collection (30 cards) ----------
  // Original stats/text, modernized: Weakness ×2, Resistance −30,
  // Fairy → Psychic, no Mega-Evolution turn-end. Dead-as-printed text
  // is adapted to a playable version, noted in the card text.
  P("classic-pikachu", "Pikachu", "Basic", "Lightning", 40, {
    ...M_CLASSIC, weakness: "Fighting", retreat: 1, ruleBox: false, setLabel: "Classic Collection · Base Set 58",
    attacks: [
      { name: "Gnaw", cost: ["Colorless"], damage: 10, text: "" },
      { name: "Thunder Jolt", cost: ["Lightning", "Colorless"], damage: 30, text: "Flip a coin. If tails, this Pokémon also does 10 damage to itself.", effects: [{ kind: "coinRecoil", n: 10 }] },
    ],
  }),
  P("classic-charizard", "Charizard", "Stage 2", "Fire", 120, {
    ...M_CLASSIC, evolvesFrom: "Charmeleon", weakness: "Water", resistance: "Fighting", retreat: 3, ruleBox: false, setLabel: "Classic Collection · Base Set 4",
    ability: A("Energy Burn", "activated",
      "Once during your turn, you may make all Energy attached to this Pokémon provide Fire Energy instead of their usual type until the end of your turn. This Ability can't be used if this Pokémon is affected by a Special Condition.",
      { kind: "energyBurn" }),
    attacks: [{ name: "Fire Spin", cost: ["Fire", "Fire", "Fire", "Fire"], damage: 100, text: "Discard 2 Energy from this Pokémon.", effects: [{ kind: "discardEnergySelf", n: 2 }] }],
  }),
  T("classic-misty", "Misty", "Supporter", "Classic Collection",
    "Discard 2 other cards from your hand. During this turn, attacks used by your Water Pokémon do 20 more damage to your opponent's Active Pokémon. (Adapted for Mega Card Clubs: the original boosted Misty's Pokémon, which aren't in this game.)",
    { kind: "mistyWaterBonus", discardCost: 2 }, { megaTier: "Classic", setLabel: "Classic Collection · Gym Heroes 18" }),
  P("classic-erikas-jigglypuff", "Erika's Jigglypuff", "Basic", "Colorless", 50, {
    ...M_CLASSIC, weakness: "Fighting", resistance: "Psychic", retreat: 1, ruleBox: false, setLabel: "Classic Collection · Gym Challenge 69",
    attacks: [
      { name: "Group Therapy", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Each player heals 10 damage from each of their damaged Pokémon.", effects: [{ kind: "healAllBoth", n: 10 }] },
      { name: "Pulled Punch", cost: ["Colorless", "Colorless"], damage: 10, damageLabel: "10+", text: "If your opponent's Active Pokémon has no damage counters on it, this attack does 30 more damage.", effects: [{ kind: "bonusIfDefendingUndamaged", n: 30 }] },
    ],
  }),
  P("classic-sneasel", "Sneasel", "Basic", "Darkness", 60, {
    ...M_CLASSIC, resistance: "Psychic", retreat: 0, ruleBox: false, setLabel: "Classic Collection · Neo Genesis 25",
    attacks: [
      { name: "Fury Swipes", cost: ["Colorless"], damage: 0, damageLabel: "10×", text: "Flip 3 coins. This attack does 10 damage for each heads.", effects: [{ kind: "coinBonus", flips: 3, perHeads: 10 }] },
      { name: "Beat Up", cost: ["Darkness", "Darkness"], damage: 0, damageLabel: "20×", text: "Flip a coin for each of your Pokémon in play. This attack does 20 damage for each heads.", effects: [{ kind: "flipPerOwnPokemon", per: 20 }] },
    ],
  }),
  P("classic-shining-celebi", "Shining Celebi", "Basic", "Grass", 50, {
    ...M_CLASSIC, weakness: "Fire", retreat: 1, ruleBox: false, copyLimit: 1, setLabel: "Classic Collection · Neo Destiny 106",
    attacks: [
      { name: "Healing Water", cost: ["Water"], damage: 0, damageLabel: "—", text: "Heal damage from 1 of your Benched Pokémon equal to 10 times the amount of Water Energy attached to this Pokémon. You can't have more than 1 Shining Celebi in your deck.", effects: [{ kind: "healingWater" }] },
      { name: "Miracle Leaf", cost: ["Grass", "Psychic"], damage: 10, text: "Flip a coin for each Energy attached to your opponent's Active Pokémon. If any of them are heads, that Pokémon is now Asleep, Confused, or Poisoned (your choice).", effects: [{ kind: "miracleLeaf" }] },
    ],
  }),
  P("classic-lugia", "Lugia", "Basic", "Colorless", 80, {
    ...M_CLASSIC, weakness: "Psychic", retreat: 3, ruleBox: false, setLabel: "Classic Collection · Aquapolis 149",
    ability: A("Crystal Type", "passive",
      "Whenever you attach a Basic Fire, Water, or Psychic Energy card from your hand to this Pokémon, this Pokémon's type becomes that Energy's type until the end of your turn.",
      { kind: "crystalType" }),
    attacks: [
      { name: "Psychic", cost: ["Psychic", "Fire"], damage: 0, damageLabel: "10×", text: "This attack does 10 damage for each Energy attached to your opponent's Active Pokémon.", effects: [{ kind: "bonusPerDefendingEnergy", per: 10 }] },
      { name: "Steam Blast", cost: ["Water", "Water", "Fire", "Colorless"], damage: 50, text: "Discard an Energy from this Pokémon.", effects: [{ kind: "discardEnergySelf", n: 1 }] },
    ],
  }),
  P("classic-delcatty", "Delcatty", "Stage 1", "Colorless", 70, {
    ...M_CLASSIC, evolvesFrom: "Skitty", weakness: "Fighting", retreat: 1, ruleBox: false, setLabel: "Classic Collection · EX Ruby & Sapphire 5",
    ability: A("Energy Draw", "activated",
      "Once during your turn, you may discard an Energy card from your hand. If you do, draw up to 3 cards. This Ability can't be used if this Pokémon is affected by a Special Condition.",
      { kind: "energyDraw" }),
    attacks: [{ name: "Max Energy Source", cost: ["Colorless"], damage: 0, damageLabel: "10×", text: "This attack does 10 damage for each Energy attached to this Pokémon.", effects: [{ kind: "scalePerSelfEnergyAny", per: 10 }] }],
  }),
  P("classic-dark-tyranitar", "Dark Tyranitar", "Stage 2", "Darkness", 120, {
    ...M_CLASSIC, evolvesFrom: "Dark Pupitar", weakness: "Fighting", resistance: "Psychic", retreat: 2, ruleBox: false, setLabel: "Classic Collection · EX Team Rocket Returns 19",
    attacks: [
      { name: "Grind", cost: ["Colorless"], damage: 10, damageLabel: "10+", text: "This attack does 10 damage plus 10 more damage for each Energy attached to this Pokémon.", effects: [{ kind: "scalePerSelfEnergyAny", per: 10 }] },
      { name: "Spinning Tail", cost: ["Darkness", "Colorless", "Colorless"], damage: 0, damageLabel: "20", text: "This attack does 20 damage to each of your opponent's Pokémon.", effects: [{ kind: "damageEachOpponent", n: 20, applyWeakResist: true }] },
      { name: "Bite Off", cost: ["Darkness", "Darkness", "Colorless", "Colorless", "Colorless"], damage: 70, damageLabel: "70+", text: "If your opponent's Active Pokémon is a Pokémon ex, this attack does 50 more damage.", effects: [{ kind: "bonusVsEx", n: 50 }] },
    ],
  }),
  P("classic-scizor-ex", "Scizor ex", "Stage 1", "Metal", 120, {
    ...M_CLASSIC, evolvesFrom: "Scyther", weakness: "Fire", resistance: "Grass", retreat: 1, prize: 2, ruleBox: true, setLabel: "Classic Collection · EX Unseen Forces 108",
    ability: A("Danger Perception", "passive",
      "If this Pokémon has 60 or less HP remaining, its attacks do 40 more damage to your opponent's Active Pokémon.",
      { kind: "dangerPerception", hpAtMost: 60, bonus: 40 }),
    attacks: [
      { name: "Steel Wing", cost: ["Metal", "Colorless"], damage: 40, text: "During your opponent's next turn, this Pokémon takes 20 less damage from attacks.", effects: [{ kind: "shieldNextTurn", n: 20 }] },
      { name: "Cross-Cut", cost: ["Colorless", "Colorless", "Colorless"], damage: 50, damageLabel: "50+", text: "If your opponent's Active Pokémon is an Evolved Pokémon, this attack does 30 more damage.", effects: [{ kind: "bonusVsEvolved", n: 30 }] },
    ],
  }),
  P("classic-metagross", "Metagross", "Stage 2", "Lightning", 100, {
    ...M_CLASSIC, types: ["Lightning", "Metal"], evolvesFrom: "Metang", weakness: "Fire", resistance: "Grass", retreat: 3, ruleBox: false, setLabel: "Classic Collection · EX Delta Species 11",
    ability: A("Delta Control", "activated",
      "Once during your turn, you may look at the top 4 cards of your deck, put 1 of them into your hand, and put the other cards on the bottom of your deck in any order.",
      { kind: "deltaControl" }),
    attacks: [{ name: "Crush and Burn", cost: ["Lightning", "Metal"], damage: 30, damageLabel: "30+", text: "You may discard any number of Energy from your Pokémon. This attack does 20 more damage for each Energy you discarded in this way.", effects: [{ kind: "discardAnyEnergyForDamage", per: 20 }] }],
  }),
  P("classic-palkia-lvx", "Palkia LV.X", "LV.X", "Water", 120, {
    ...M_CLASSIC, evolvesFrom: "Palkia", weakness: "Lightning", retreat: 3, ruleBox: false, inheritsUnder: true, setLabel: "Classic Collection · Great Encounters 106",
    ability: A("Restructure", "activated",
      "Once during your turn, you may have your opponent switch your Active Pokémon with 1 of your Benched Pokémon. Then, switch your opponent's Active Pokémon with 1 of their Benched Pokémon. This Pokémon keeps the attacks and Abilities of the Palkia under it.",
      { kind: "restructure" }),
    attacks: [{ name: "Hydro Reflect", cost: ["Water", "Water", "Water"], damage: 60, text: "You may move all Energy attached to this Pokémon to 1 of your Benched Pokémon.", effects: [{ kind: "moveAllEnergySelfToBench" }] }],
  }),
  P("classic-uxie", "Uxie", "Basic", "Psychic", 70, {
    ...M_CLASSIC, weakness: "Psychic", retreat: 1, ruleBox: false, setLabel: "Classic Collection · Legends Awakened 43",
    ability: A("Set Up", "triggered",
      "Once during your turn, when you put this Pokémon from your hand onto your Bench, you may draw cards until you have 7 cards in your hand.",
      { kind: "setUp" }),
    attacks: [{ name: "Psychic Restore", cost: ["Colorless"], damage: 20, text: "You may put this Pokémon and all attached cards on the bottom of your deck.", effects: [{ kind: "returnSelfBottomDeck" }] }],
  }),
  P("classic-crobat-g", "Crobat G", "Basic", "Psychic", 80, {
    ...M_CLASSIC, weakness: "Lightning", resistance: "Fighting", retreat: 0, ruleBox: false, setLabel: "Classic Collection · Platinum 47",
    ability: A("Flash Bite", "triggered",
      "Once during your turn, when you put this Pokémon from your hand onto your Bench, you may put 1 damage counter on 1 of your opponent's Pokémon.",
      { kind: "flashBite" }),
    attacks: [{ name: "Toxic Fang", cost: ["Psychic", "Colorless"], damage: 0, damageLabel: "—", text: "Your opponent's Active Pokémon is now Poisoned. Put 2 damage counters instead of 1 on that Pokémon between turns.", effects: [{ kind: "toxicPoison", counters: 2 }] }],
  }),
  P("classic-gengar-prime", "Gengar Prime", "Stage 2", "Psychic", 130, {
    ...M_CLASSIC, evolvesFrom: "Haunter", weakness: "Darkness", resistance: "Colorless", retreat: 0, ruleBox: false, setLabel: "Classic Collection · Triumphant 94",
    ability: A("Catastrophe", "passive",
      "If your opponent's Pokémon is Knocked Out while this Pokémon is your Active Pokémon, put that Pokémon and all cards attached to it in the Lost Zone instead of the discard pile.",
      { kind: "catastrophe" }),
    attacks: [
      { name: "Hurl into Darkness", cost: ["Psychic"], damage: 0, damageLabel: "—", text: "Look at your opponent's hand. For each Psychic Energy attached to this Pokémon, choose a Pokémon you find there and put it in the Lost Zone.", effects: [{ kind: "hurlIntoDarkness" }] },
      { name: "Cursed Drop", cost: ["Psychic", "Colorless"], damage: 0, damageLabel: "—", text: "Put 4 damage counters on your opponent's Pokémon in any way you like.", effects: [{ kind: "countersDistribute", n: 4 }] },
    ],
  }),
  // LEGEND: two cards, one Pokémon. Both halves must be in hand and
  // are Benched together; KO discards both halves (to the Lost Zone)
  // and the opponent takes 2 Prizes.
  P("classic-legend-top", "Darkrai & Cresselia LEGEND", "LEGEND", "Darkness", 150, {
    ...M_CLASSIC, types: ["Darkness", "Psychic"], weaknesses: ["Fighting", "Psychic"], retreat: 2,
    prize: 2, ruleBox: true, copyLimit: 2, legendHalf: "top", legendPartner: "classic-legend-bottom",
    setLabel: "Classic Collection · Triumphant 99",
    attacks: [
      { name: "Lost Crisis", cost: ["Darkness", "Darkness", "Colorless", "Colorless"], damage: 100, text: "Put 2 Energy attached to this Pokémon in the Lost Zone. When this Pokémon is Knocked Out, put it and all attached cards in the Lost Zone.", effects: [{ kind: "lostZoneSelfEnergy", n: 2 }] },
      { name: "Moon's Invite", cost: ["Psychic"], damage: 0, damageLabel: "—", text: "Move any number of damage counters on your opponent's Pokémon to their other Pokémon in any way you like.", effects: [{ kind: "moveCountersOpponent" }] },
    ],
  }),
  P("classic-legend-bottom", "Darkrai & Cresselia LEGEND", "LEGEND", "Darkness", 150, {
    ...M_CLASSIC, types: ["Darkness", "Psychic"], weaknesses: ["Fighting", "Psychic"], retreat: 2,
    prize: 2, ruleBox: true, copyLimit: 2, legendHalf: "bottom", legendPartner: "classic-legend-top",
    setLabel: "Classic Collection · Triumphant 100",
    attacks: [
      { name: "Lost Crisis", cost: ["Darkness", "Darkness", "Colorless", "Colorless"], damage: 100, text: "Put 2 Energy attached to this Pokémon in the Lost Zone. When this Pokémon is Knocked Out, put it and all attached cards in the Lost Zone.", effects: [{ kind: "lostZoneSelfEnergy", n: 2 }] },
      { name: "Moon's Invite", cost: ["Psychic"], damage: 0, damageLabel: "—", text: "Move any number of damage counters on your opponent's Pokémon to their other Pokémon in any way you like.", effects: [{ kind: "moveCountersOpponent" }] },
    ],
  }),
  T("classic-n", "N", "Supporter", "Classic Collection",
    "Each player shuffles their hand into their deck and draws a number of cards equal to their remaining Prize cards.",
    { kind: "nShuffleDrawPrizes" }, { megaTier: "Classic", setLabel: "Classic Collection · Noble Victories 101" }),
  P("classic-rayquaza-ex", "Rayquaza-EX", "Basic", "Dragon", 170, {
    ...M_CLASSIC, weakness: "Dragon", retreat: 1, prize: 2, ruleBox: true, setLabel: "Classic Collection · Dragons Exalted 85",
    attacks: [
      { name: "Celestial Roar", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Discard the top 3 cards of your deck. Attach any Basic Energy cards you discarded in this way to this Pokémon.", effects: [{ kind: "millTopAttachEnergy", mill: 3 }] },
      { name: "Dragon Burst", cost: ["Fire", "Lightning"], damage: 0, damageLabel: "60×", text: "Discard all Basic Fire Energy or all Basic Lightning Energy attached to this Pokémon. This attack does 60 damage for each Energy you discarded in this way.", effects: [{ kind: "dragonBurst", types: ["Fire", "Lightning"], per: 60 }] },
    ],
  }),
  P("classic-genesect-ex", "Genesect-EX", "Basic", "Grass", 170, {
    ...M_CLASSIC, weakness: "Fire", retreat: 1, prize: 2, ruleBox: true, setLabel: "Classic Collection · Plasma Blast 11",
    ability: A("Red Signal", "activated",
      "Once during your turn, you may attach a Basic Grass Energy card from your hand to this Pokémon. If you do, switch 1 of your opponent's Benched Pokémon with their Active Pokémon. (Adapted for Mega Card Clubs: the original used Plasma Energy, which isn't in this game.)",
      { kind: "redSignal" }),
    attacks: [{ name: "Megalo Cannon", cost: ["Grass", "Grass", "Colorless"], damage: 100, text: "This attack also does 20 damage to 1 of your opponent's Benched Pokémon.", effects: [{ kind: "benchDamage", n: 20 }] }],
  }),
  P("classic-m-gardevoir-ex", "M Gardevoir-EX", "Mega", "Psychic", 210, {
    ...M_CLASSIC, evolvesFrom: "Gardevoir-EX", weakness: "Metal", resistance: "Darkness", retreat: 2, prize: 2, ruleBox: true, setLabel: "Classic Collection · Primal Clash 106",
    attacks: [{ name: "Brilliant Arrow", cost: ["Psychic", "Colorless", "Colorless"], damage: 0, damageLabel: "30×", text: "This attack does 30 damage for each Psychic Energy attached to all of your Pokémon. (Fairy is Psychic in Mega Card Clubs, and Mega Evolving doesn't end your turn.)", effects: [{ kind: "scaleEnergyInPlay", energy: "Psychic", per: 30 }] }],
  }),
  P("classic-greninja-break", "Greninja BREAK", "BREAK", "Water", 170, {
    ...M_CLASSIC, evolvesFrom: "Greninja", retreat: 1, ruleBox: false, inheritsUnder: true, setLabel: "Classic Collection · BREAKpoint 41",
    ability: A("Giant Water Shuriken", "activated",
      "Once during your turn, if this Pokémon is your Active Pokémon, you may discard a Basic Water Energy card from your hand. If you do, put 6 damage counters on 1 of your opponent's Pokémon. This Pokémon keeps the attacks, Ability, Weakness, Resistance, and Retreat Cost of the Greninja under it.",
      { kind: "mortalShuriken", counters: 6, activeOnly: true }),
    attacks: [],
  }),
  P("classic-solgaleo-gx", "Solgaleo-GX", "Stage 2", "Metal", 250, {
    ...M_CLASSIC, evolvesFrom: "Cosmoem", weakness: "Fire", resistance: "Psychic", retreat: 3, prize: 2, ruleBox: true, setLabel: "Classic Collection · Sun & Moon 89",
    ability: A("Ultra Road", "activated",
      "Once during your turn, you may switch your Active Pokémon with 1 of your Benched Pokémon.",
      { kind: "ultraRoad" }),
    attacks: [
      { name: "Sunsteel Strike", cost: ["Metal", "Metal", "Colorless"], damage: 230, text: "Discard all Energy from this Pokémon.", effects: [{ kind: "discardEnergySelf", n: 99 }] },
      { name: "Sol Burst-GX", cost: ["Metal"], damage: 0, damageLabel: "—", gx: true, text: "Search your deck for up to 5 Basic Energy cards and attach them to your Pokémon in any way you like. Then, shuffle your deck. (You can't use more than 1 GX attack in a game.)", effects: [{ kind: "searchAttachEnergyDeck", n: 5, target: "any" }] },
    ],
  }),
  P("classic-buzzwole-gx", "Buzzwole-GX", "Basic", "Fighting", 190, {
    ...M_CLASSIC, weakness: "Psychic", retreat: 2, prize: 2, ruleBox: true, setLabel: "Classic Collection · Crimson Invasion 57",
    attacks: [
      { name: "Jet Punch", cost: ["Fighting"], damage: 30, text: "This attack also does 30 damage to 1 of your opponent's Benched Pokémon.", effects: [{ kind: "benchDamage", n: 30 }] },
      { name: "Knuckle Impact", cost: ["Fighting", "Fighting", "Fighting"], damage: 160, text: "During your next turn, this Pokémon can't attack.", effects: [{ kind: "cannotAttackNextTurn" }] },
      { name: "Absorption-GX", cost: ["Fighting", "Fighting", "Fighting"], damage: 0, damageLabel: "40×", gx: true, text: "This attack does 40 damage for each of your remaining Prize cards. (You can't use more than 1 GX attack in a game.)", effects: [{ kind: "scalePerPrizesRemaining", per: 40 }] },
    ],
  }),
  P("classic-pikachu-zekrom-gx", "Pikachu & Zekrom-GX", "Basic", "Lightning", 240, {
    ...M_CLASSIC, weakness: "Fighting", resistance: "Metal", retreat: 3, prize: 3, ruleBox: true, setLabel: "Classic Collection · Team Up 33",
    attacks: [
      { name: "Full Blitz", cost: ["Lightning", "Lightning", "Lightning"], damage: 150, text: "Search your deck for up to 3 Basic Lightning Energy cards and attach them to 1 of your Pokémon. Then, shuffle your deck.", effects: [{ kind: "searchAttachEnergyDeck", n: 3, energy: "Lightning", target: "one" }] },
      { name: "Tag Bolt-GX", cost: ["Lightning", "Lightning", "Lightning"], damage: 200, gx: true, text: "If this Pokémon has at least 3 extra Lightning Energy attached to it in addition to this attack's cost, this attack also does 170 damage to 1 of your opponent's Benched Pokémon. (You can't use more than 1 GX attack in a game.)", effects: [{ kind: "tagBoltBench", extraEnergy: "Lightning", extra: 3, n: 170 }] },
    ],
  }),
  P("classic-zacian-v", "Zacian V", "Basic", "Metal", 220, {
    ...M_CLASSIC, weakness: "Fire", resistance: "Grass", retreat: 2, prize: 2, ruleBox: true, setLabel: "Classic Collection · Sword & Shield 138",
    ability: A("Intrepid Sword", "activated",
      "Once during your turn, you may look at the top 3 cards of your deck and attach any Basic Metal Energy cards you find there to this Pokémon. Put the other cards into your hand. If you use this Ability, your turn ends.",
      { kind: "intrepidSword" }),
    attacks: [{ name: "Brave Blade", cost: ["Metal", "Metal", "Metal"], damage: 230, text: "During your next turn, this Pokémon can't attack.", effects: [{ kind: "cannotAttackNextTurn" }] }],
  }),
  P("classic-raikou", "Raikou", "Basic", "Lightning", 110, {
    ...M_CLASSIC, weakness: "Fighting", retreat: 2, ruleBox: false, setLabel: "Classic Collection · Vivid Voltage 50",
    attacks: [{ name: "Amazing Shot", cost: ["Grass", "Lightning", "Metal"], damage: 120, text: "This attack also does 120 damage to 1 of your opponent's Benched Pokémon.", effects: [{ kind: "benchDamage", n: 120 }] }],
  }),
  P("classic-mew-vmax", "Mew VMAX", "VMAX", "Psychic", 310, {
    ...M_CLASSIC, evolvesFrom: "Mew V", weakness: "Darkness", resistance: "Fighting", retreat: 0, prize: 3, ruleBox: true, setLabel: "Classic Collection · Fusion Strike 114",
    attacks: [
      { name: "Cross Fusion Strike", cost: ["Colorless", "Colorless"], damage: 0, damageLabel: "—", text: "Choose 1 of your Benched Pokémon's attacks and use it as this attack. (Adapted for Mega Card Clubs: the original copied Fusion Strike Pokémon, which aren't in this game.)", effects: [{ kind: "copyBenchAttack" }] },
      { name: "Max Miracle", cost: ["Psychic", "Psychic"], damage: 130, ignoreEffects: true, text: "This attack's damage isn't affected by any effects on your opponent's Active Pokémon." },
    ],
  }),
  P("classic-arceus-vstar", "Arceus VSTAR", "VSTAR", "Colorless", 280, {
    ...M_CLASSIC, evolvesFrom: "Arceus V", weakness: "Fighting", retreat: 2, prize: 2, ruleBox: true, setLabel: "Classic Collection · Brilliant Stars 123",
    ability: A("Starbirth", "activated",
      "During your turn, you may search your deck for up to 2 cards and put them into your hand. Then, shuffle your deck. (You can't use more than 1 VSTAR Power in a game.)",
      { kind: "starbirth" }, { vstarPower: true }),
    attacks: [{ name: "Trinity Nova", cost: ["Colorless", "Colorless", "Colorless"], damage: 200, text: "Search your deck for up to 3 Basic Energy cards and attach them to your Pokémon in any way you like. Then, shuffle your deck. (Adapted for Mega Card Clubs: the original attached only to Pokémon V.)", effects: [{ kind: "searchAttachEnergyDeck", n: 3, target: "any" }] }],
  }),
  P("classic-magikarp", "Magikarp", "Basic", "Water", 30, {
    ...M_CLASSIC, weakness: "Lightning", retreat: 1, ruleBox: false, setLabel: "Classic Collection · Paldea Evolved 203",
    attacks: [{ name: "Expert Splasher", cost: ["Water"], damage: 10, damageLabel: "10+", text: "Flip 2 coins. If both of them are heads, this attack does 20 more damage.", effects: [{ kind: "coinBothHeadsBonus", n: 20 }] }],
  }),

  // ---------- Mega Celebrations: 30 Pikachu rares (all distinct) ----------
  // Deck rule (Mega Card Clubs): the 4-copy limit applies per Pikachu
  // printing here (and per Pikachu ex Day/Night printing), not across
  // all 30 Pikachu — see validateDeckCounts.
  P("pikachu-01", "Pikachu", "Basic", "Lightning", 70, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 01/30",
    attacks: [{ name: "Thunder Shock", cost: ["Lightning", "Colorless"], damage: 20, text: "Flip a coin. If heads, your opponent's Active Pokémon is now Paralyzed.", effects: [{ kind: "statusCoin", status: "Paralyzed" }] }] }),
  P("pikachu-02", "Pikachu", "Basic", "Lightning", 70, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 02/30",
    attacks: [{ name: "Volt Tackle", cost: ["Lightning", "Colorless", "Colorless"], damage: 80, text: "This Pokémon also does 30 damage to itself.", effects: [{ kind: "recoil", n: 30 }] }] }),
  P("pikachu-03", "Pikachu", "Basic", "Lightning", 70, { ...M_PIKA, weakness: "Fighting", retreat: 2, setLabel: "30th Celebration Pikachu 03/30",
    attacks: [{ name: "Spark", cost: ["Lightning", "Colorless"], damage: 20, text: "This attack also does 20 damage to 1 of your opponent's Benched Pokémon.", effects: [{ kind: "benchDamage", n: 20 }] }] }),
  P("pikachu-04", "Pikachu", "Basic", "Lightning", 70, { ...M_PIKA, weakness: "Fighting", retreat: 2, setLabel: "30th Celebration Pikachu 04/30",
    attacks: [{ name: "Peer At", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Your opponent reveals their hand.", effects: [{ kind: "revealOpponentHand" }] }] }),
  P("pikachu-05", "Pikachu", "Basic", "Lightning", 80, { ...M_PIKA, weakness: "Fighting", retreat: 3, setLabel: "30th Celebration Pikachu 05/30",
    attacks: [{ name: "Nap", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Heal 30 damage from this Pokémon.", effects: [{ kind: "healSelf", n: 30 }] }] }),
  P("pikachu-06", "Pikachu", "Basic", "Lightning", 60, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 06/30",
    ability: A("Lonely Gaze", "passive", "While this Pokémon is your Active Pokémon, attacks used by your opponent's Active Pokémon do 20 less damage.", { kind: "lonelyGaze", n: 20 }),
    attacks: [{ name: "Pika Ball", cost: ["Lightning", "Colorless"], damage: 20, text: "" }] }),
  P("pikachu-07", "Pikachu", "Basic", "Lightning", 60, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 07/30",
    attacks: [{ name: "Find a Friend", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Search your deck for a Pokémon, reveal it, and put it into your hand. Then, shuffle your deck.", effects: [{ kind: "searchPokemonToHand", n: 1 }] }] }),
  P("pikachu-08", "Pikachu", "Basic", "Lightning", 60, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 08/30",
    attacks: [{ name: "Mach Bolt", cost: ["Lightning"], damage: 30, text: "" }] }),
  P("pikachu-09", "Pikachu", "Basic", "Lightning", 50, { ...M_PIKA, weakness: "Fighting", retreat: 0, setLabel: "30th Celebration Pikachu 09/30",
    attacks: [{ name: "Gnaw", cost: ["Colorless"], damage: 10, text: "" }] }),
  P("pikachu-10", "Pikachu", "Basic", "Lightning", 50, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 10/30",
    attacks: [{ name: "Scurry About", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Switch this Pokémon with 1 of your Benched Pokémon.", effects: [{ kind: "switchSelf" }] }] }),
  P("pikachu-11", "Pikachu", "Basic", "Lightning", 60, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 11/30",
    ability: A("Keep Hidden", "passive", "Prevent all damage from and effects of attacks done to this Pokémon while it's on your Bench.", { kind: "keepHidden" }),
    attacks: [{ name: "Tiny Charge", cost: ["Lightning"], damage: 10, text: "" }] }),
  P("pikachu-12", "Pikachu", "Basic", "Lightning", 70, { ...M_PIKA, weakness: "Fighting", retreat: 2, setLabel: "30th Celebration Pikachu 12/30",
    attacks: [{ name: "Pika Chain", cost: ["Lightning", "Lightning", "Lightning"], damage: 0, damageLabel: "40×", text: "This attack does 40 damage for each Pikachu and Pikachu ex you have in play.", effects: [{ kind: "scalePerNamedInPlay", names: ["Pikachu", "Pikachu ex"], per: 40 }] }] }),
  P("pikachu-13", "Pikachu", "Basic", "Lightning", 60, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 13/30",
    attacks: [{ name: "Rollout", cost: ["Colorless", "Colorless"], damage: 30, text: "" }] }),
  P("pikachu-14", "Pikachu", "Basic", "Lightning", 70, { ...M_PIKA, weakness: "Fighting", retreat: 2, setLabel: "30th Celebration Pikachu 14/30",
    attacks: [{ name: "Slight Intrusion", cost: ["Lightning", "Colorless"], damage: 40, text: "This Pokémon also does 10 damage to itself.", effects: [{ kind: "recoil", n: 10 }] }] }),
  P("pikachu-15", "Pikachu", "Basic", "Lightning", 70, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 15/30",
    attacks: [
      { name: "Energized Tail", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Search your deck for a Basic Energy card, reveal it, and put it into your hand. Then, shuffle your deck.", effects: [{ kind: "searchEnergyToHand", n: 1 }] },
      { name: "Pika Punch", cost: ["Lightning", "Colorless"], damage: 30, text: "" },
    ] }),
  P("pikachu-16", "Pikachu", "Basic", "Lightning", 60, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 16/30",
    attacks: [{ name: "Targeted Spark", cost: ["Lightning"], damage: 0, damageLabel: "20", text: "This attack does 20 damage to 1 of your opponent's Pokémon.", effects: [{ kind: "damageAnyOpponent", n: 20 }] }] }),
  P("pikachu-17", "Pikachu", "Basic", "Lightning", 70, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 17/30",
    attacks: [{ name: "Iron Tail", cost: ["Lightning", "Colorless"], damage: 0, damageLabel: "20×", text: "Flip a coin until you get tails. This attack does 20 damage for each heads.", effects: [{ kind: "flipUntilTails", per: 20 }] }] }),
  P("pikachu-18", "Pikachu", "Basic", "Lightning", 80, { ...M_PIKA, weakness: "Fighting", retreat: 2, setLabel: "30th Celebration Pikachu 18/30",
    attacks: [{ name: "Overwriting Bolt", cost: ["Lightning", "Colorless"], damage: 10, text: "Until the end of your next turn, your opponent's Active Pokémon's Weakness is Lightning.", effects: [{ kind: "weaknessOverride", type: "Lightning" }] }] }),
  P("pikachu-19", "Pikachu", "Basic", "Lightning", 60, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 19/30",
    attacks: [
      { name: "Hang Down", cost: ["Colorless"], damage: 10, text: "" },
      { name: "Zap Kick", cost: ["Lightning", "Colorless", "Colorless"], damage: 40, text: "" },
    ] }),
  P("pikachu-20", "Pikachu", "Basic", "Lightning", 60, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 20/30",
    attacks: [
      { name: "Charge-Up Dash", cost: ["Colorless", "Colorless"], damage: 0, damageLabel: "—", text: "Flip a coin until you get tails. For each heads, search your deck for a Basic Lightning Energy card and attach it to this Pokémon. Then, shuffle your deck.", effects: [{ kind: "flipUntilTailsAttachEnergy", energy: "Lightning" }] },
      { name: "Pika Bolt", cost: ["Lightning", "Lightning", "Colorless"], damage: 50, text: "" },
    ] }),
  P("pikachu-21", "Pikachu", "Basic", "Lightning", 70, { ...M_PIKA, weakness: "Fighting", retreat: 2, setLabel: "30th Celebration Pikachu 21/30",
    attacks: [{ name: "Tropical Vibes", cost: ["Colorless", "Colorless"], damage: 0, damageLabel: "—", text: "This Pokémon is now Asleep. Draw cards until you have 6 cards in your hand.", effects: [{ kind: "statusSelf", status: "Asleep" }, { kind: "drawUntil", n: 6 }] }] }),
  P("pikachu-22", "Pikachu", "Basic", "Lightning", 60, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 22/30",
    attacks: [{ name: "Agility", cost: ["Colorless"], damage: 10, text: "Flip a coin. If heads, prevent all damage from and effects of attacks done to this Pokémon during your opponent's next turn.", effects: [{ kind: "preventNextTurn" }] }] }),
  P("pikachu-23", "Pikachu", "Basic", "Lightning", 60, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 23/30",
    attacks: [
      { name: "Nighttime Stroll", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Draw a card.", effects: [{ kind: "draw", n: 1 }] },
      { name: "Static Shock", cost: ["Lightning", "Colorless"], damage: 20, text: "" },
    ] }),
  P("pikachu-24", "Pikachu", "Basic", "Lightning", 60, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 24/30",
    attacks: [
      { name: "Get Some Air", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "This Pokémon recovers from all Special Conditions.", effects: [{ kind: "cureSelf" }] },
      { name: "Smash Kick", cost: ["Colorless", "Colorless"], damage: 20, text: "" },
    ] }),
  P("pikachu-25", "Pikachu", "Basic", "Lightning", 70, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 25/30",
    attacks: [{ name: "Play Rough", cost: ["Colorless"], damage: 10, damageLabel: "10+", text: "Flip a coin. If heads, this attack does 20 more damage.", effects: [{ kind: "coinBonus", flips: 1, perHeads: 20 }] }] }),
  P("pikachu-26", "Pikachu", "Basic", "Lightning", 60, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 26/30",
    attacks: [{ name: "Store Up", cost: ["Colorless"], damage: 0, damageLabel: "—", text: "Put up to 2 Basic Energy cards from your discard pile into your hand.", effects: [{ kind: "recoverEnergyDiscardToHand", n: 2 }] }] }),
  P("pikachu-27", "Pikachu", "Basic", "Lightning", 80, { ...M_PIKA, weakness: "Fighting", retreat: 3, setLabel: "30th Celebration Pikachu 27/30",
    attacks: [{ name: "Fighting Lightning", cost: ["Lightning", "Colorless", "Colorless"], damage: 20, damageLabel: "20+", text: "If your opponent's Active Pokémon is a Pokémon ex, this attack does 80 more damage.", effects: [{ kind: "bonusVsEx", n: 80 }] }] }),
  P("pikachu-28", "Pikachu", "Basic", "Lightning", 80, { ...M_PIKA, weakness: "Fighting", retreat: 3, setLabel: "30th Celebration Pikachu 28/30",
    attacks: [{ name: "Satisfied Spark", cost: ["Lightning", "Lightning", "Colorless", "Colorless"], damage: 100, text: "" }] }),
  P("pikachu-29", "Pikachu", "Basic", "Lightning", 70, { ...M_PIKA, weakness: "Fighting", retreat: 2, setLabel: "30th Celebration Pikachu 29/30",
    attacks: [{ name: "Lightning Crash", cost: ["Lightning", "Lightning", "Lightning"], damage: 0, damageLabel: "90", text: "Discard all Lightning Energy from this Pokémon. This attack does 90 damage to 1 of your opponent's Pokémon.", effects: [{ kind: "damageAnyOpponent", n: 90 }, { kind: "discardAllEnergyTypeSelf", energy: "Lightning" }] }] }),
  P("pikachu-30", "Pikachu", "Basic", "Lightning", 70, { ...M_PIKA, weakness: "Fighting", retreat: 1, setLabel: "30th Celebration Pikachu 30/30",
    attacks: [{ name: "Angry Bolt", cost: ["Lightning"], damage: 10, damageLabel: "10+", text: "This attack does 10 more damage for each damage counter on this Pokémon.", effects: [{ kind: "bonusPerSelfCounter", per: 10 }] }] }),

  // Special Energy
  {
    id: "jet-energy", name: "Jet Energy", category: "Energy", sub: "Special Energy",
    prize: 0, rarity: "Uncommon", attacks: [], energyProvides: ["Colorless"],
    energyText: "Provides Colorless Energy. When you attach this card from your hand to 1 of your Benched Pokémon, switch that Pokémon with your Active Pokémon.",
    setLabel: "Prototype Pool",
  },
  {
    id: "luminous-energy", name: "Luminous Energy", category: "Energy", sub: "Special Energy",
    prize: 0, rarity: "Rare", attacks: [],
    energyProvides: ["Grass", "Fire", "Water", "Lightning", "Psychic", "Fighting", "Darkness", "Metal", "Colorless"],
    energyText: "Provides every type of Energy, but only 1 Energy at a time.",
    setLabel: "Prototype Pool",
  },
  {
    id: "mist-energy", name: "Mist Energy", category: "Energy", sub: "Special Energy",
    prize: 0, rarity: "Uncommon", attacks: [], energyProvides: ["Colorless"],
    energyText: "Provides Colorless Energy. The Pokémon this card is attached to can't be affected by Special Conditions.",
    setLabel: "Prototype Pool",
  },

  {
    id: "bubbly-water-energy", name: "Bubbly Water Energy", category: "Energy", sub: "Special Energy",
    prize: 0, rarity: "Rare", attacks: [], energyProvides: ["Water"],
    energyText: "Provides Water Energy. The Water Pokémon this card is attached to recovers from all Special Conditions and can't be affected by any Special Conditions.",
    setLabel: "Chaos Rising 84",
  },

  // Basic Energy
  E("grass-energy", "Basic Grass Energy", "Grass"),
  E("fire-energy", "Basic Fire Energy", "Fire"),
  E("water-energy", "Basic Water Energy", "Water"),
  E("lightning-energy", "Basic Lightning Energy", "Lightning"),
  E("psychic-energy", "Basic Psychic Energy", "Psychic"),
  E("fighting-energy", "Basic Fighting Energy", "Fighting"),
  E("darkness-energy", "Basic Darkness Energy", "Darkness"),
  E("metal-energy", "Basic Metal Energy", "Metal"),
];

// Patch gold variants to mirror their base card.
for (const card of CARDS) {
  if (card.id.endsWith("-gold")) {
    const base = CARDS.find((c) => c.id === card.id.replace(/-gold$/, ""));
    if (base) Object.assign(card, {
      ...base, id: card.id, rarity: "Mega Hyper Rare" as Rarity,
      setLabel: card.id === "mega-greninja-ex-gold" ? "Chaos Rising 122"
        : card.id === "mega-lucario-z-ex-gold" ? "Flowing Fists · Gold Chase Preview"
        : card.id === "mega-charizard-y-ex-gold" ? "Ascended Heroes · Gold Chase"
        : "Gold Chase",
    });
  }
}

export const CARD_MAP: Record<string, CardDef> = Object.fromEntries(CARDS.map((c) => [c.id, c]));

// Rule Box: ex/EX/GX/V/VMAX/VSTAR/Tag Team/LEGEND have one;
// Prime/BREAK/LV.X/Shining/Crystal/SP/δ and regular Pokémon do not.
// New printings set `ruleBox` explicitly; older ones encode it in
// prize value (1 = no Rule Box, 2 = ex, 3 = Mega ex).
export const hasRuleBox = (d: CardDef): boolean =>
  d.category === "Pokemon" && (d.ruleBox ?? d.prize >= 2);

// Pokémon ex specifically (not GX/V/LEGEND/Tag Team): name ends in
// " ex" or "-EX" (Mewtwo ex, Rayquaza-EX, M Gardevoir-EX, …).
export const isPokemonEx = (d: CardDef): boolean =>
  d.category === "Pokemon" && /(?:\s|-)ex$/i.test(d.name);

export const defTypes = (d: CardDef): EnergyType[] =>
  d.types ?? (d.type ? [d.type] : []);
export const defWeaknesses = (d: CardDef): EnergyType[] =>
  d.weaknesses ?? (d.weakness ? [d.weakness] : []);
export const defResistances = (d: CardDef): EnergyType[] =>
  d.resistances ?? (d.resistance ? [d.resistance] : []);

// Mega Celebrations evolution bases in the regular pool (no megaTier).
export const MEGA_CELEBRATIONS_BASE_IDS: string[] = [
  "exeggcute", "toxel", "litwick", "lampent", "rockruff", "gimmighoul",
  "jangmo-o", "hakamo-o", "tandemaus", "bagon", "shelgon", "skitty",
  "larvitar", "dark-pupitar", "scyther", "beldum", "metang", "palkia",
  "gardevoir-ex-classic-base", "greninja", "cosmog", "cosmoem", "mew-v", "arceus-v",
];

// Deck copy limits. Default: 4 copies by card NAME (Basic Energy
// exempt). Mega Card Clubs exceptions, documented on the cards:
//  - the 30 Pikachu rares and Pikachu ex Day/Night: 4 per PRINTING
//    (otherwise 30 distinct Pikachu would cap a deck at 4 Pikachu total);
//  - Shining Celebi: 1 per deck; each LEGEND half: 2 per deck.
export function validateDeckCounts(deck: string[]): string[] {
  const errors: string[] = [];
  const byName = new Map<string, number>();
  const byId = new Map<string, number>();
  for (const id of deck) {
    const d = CARD_MAP[id];
    if (!d) continue;
    byId.set(id, (byId.get(id) ?? 0) + 1);
    const perPrinting = d.megaTier === "Pikachu" || id === "pikachu-ex-day" || id === "pikachu-ex-night";
    if (!perPrinting && d.sub !== "Basic Energy") {
      byName.set(d.name, (byName.get(d.name) ?? 0) + 1);
    }
  }
  for (const [name, n] of byName) {
    if (n > 4) errors.push(`${name}: ${n} copies (max 4).`);
  }
  for (const [id, n] of byId) {
    const d = CARD_MAP[id] as CardDef;
    const perPrinting = d.megaTier === "Pikachu" || id === "pikachu-ex-day" || id === "pikachu-ex-night";
    if (!perPrinting && d.copyLimit === undefined) continue;
    const limit = d.copyLimit ?? 4;
    if (d.sub !== "Basic Energy" && n > limit) {
      errors.push(`${d.name} (${id}): ${n} copies (max ${limit} of this printing).`);
    }
  }
  return errors;
}

export function cardDef(id: string): CardDef {
  const def = CARD_MAP[id];
  if (!def) throw new Error(`Unknown card ${id}`);
  return def;
}

export const TYPE_COLORS: Record<EnergyType, string> = {
  Grass: "#3d9970", Fire: "#e4572e", Water: "#2e86de", Lightning: "#f2c418",
  Psychic: "#a55eea", Fighting: "#c96f2e", Darkness: "#3b3b58", Metal: "#8d99ae",
  Dragon: "#b8860b", Colorless: "#d8d3c3",
};

export const TYPE_SYMBOL: Record<EnergyType, string> = {
  Grass: "G", Fire: "R", Water: "W", Lightning: "L", Psychic: "P",
  Fighting: "F", Darkness: "D", Metal: "M", Dragon: "N", Colorless: "C",
};

// ---------- Decks ----------

function deckOf(entries: [string, number][]): string[] {
  const out: string[] = [];
  for (const [id, n] of entries) for (let i = 0; i < n; i++) out.push(id);
  return out;
}

export interface StarterDeck {
  key: string;
  name: string;
  headline: string;
  type: EnergyType;
  style: string;
  keyCards: string[];
  deck: string[];
}

// Starter decks (story opening, 2026-12-27 overhaul): Blastoise /
// Mega Charizard Y ex / Mega Venusaur ex — the Kanto trio. Deliberately
// fairly weak — 2 copies of the headline, trimmed draw/search, no gold
// printings — so booster packs visibly strengthen them. Greninja and
// Lucario lines stay in the card pool and booster packs; they are no
// longer starter choices.
export const STARTERS: StarterDeck[] = [
  {
    key: "blastoise",
    name: "Gushing Pump Deck",
    headline: "Blastoise",
    type: "Water",
    style: "Bench pressure: Blastoise's Gushing Pump adds 30 damage to Bench damage your Water Pokémon already deal (it doesn't grant splash to Active-only attacks like Heavy Splash) — Squirtle's Splatter, Mega Starmie ex's Jetting Blow, and Frosmoth's Chilling Wings all sting harder. Starts lean — win packs to add more Blastoise and Mega Starmie ex. (Flowing Fists preview.)",
    keyCards: ["Blastoise", "Mega Starmie ex", "Frosmoth", "Surfing Beach"],
    deck: deckOf([
      ["squirtle", 4], ["wartortle", 2], ["blastoise", 2],
      ["staryu", 3], ["mega-starmie-ex", 1], ["mantine", 3],
      ["snom", 2], ["frosmoth", 1], ["meowth-ex", 1], ["dunsparce", 1],
      ["lillie", 3], ["boss-orders", 1], ["dawn", 1],
      ["ultra-ball", 2], ["poke-pad", 3], ["rare-candy", 1], ["switch", 2],
      ["potion", 2], ["energy-retrieval", 1], ["night-stretcher", 1],
      ["earthen-vessel", 2], ["air-balloon", 1], ["surfing-beach", 2],
      ["water-energy", 18],
    ]),
  },
  {
    key: "charizard",
    name: "Explosion Y Deck",
    headline: "Mega Charizard Y ex",
    type: "Fire",
    style: "Oricorio ex's Excited Turbo and Magmortar's Buddy Boost flood the board with Energy, then Explosion Y discards 3 Energy to blast any one opposing Pokémon for 280 — even on the Bench. Starts lean — win packs to add more Mega Charizard Y ex and Rare Candy.",
    keyCards: ["Mega Charizard Y ex", "Oricorio ex", "Magmortar", "Rare Candy"],
    deck: deckOf([
      ["charmander", 4], ["charmeleon", 3], ["mega-charizard-y-ex", 2],
      ["oricorio-ex", 2], ["volcanion", 3], ["magmar", 3], ["magmortar", 1],
      ["professors-research", 3], ["iono", 1], ["boss-orders", 1], ["arven", 1], ["dawn", 1],
      ["ultra-ball", 2], ["nest-ball", 2], ["rare-candy", 2], ["switch", 2],
      ["potion", 1], ["energy-retrieval", 2], ["super-rod", 1],
      ["night-stretcher", 1], ["earthen-vessel", 2],
      ["fire-energy", 19], ["jet-energy", 1],
    ]),
  },
  {
    key: "venusaur",
    name: "Solar Transfer Deck",
    headline: "Mega Venusaur ex",
    type: "Grass",
    style: "Modeled on the Verdant Club's Grass core: Mega Venusaur ex moves Grass Energy freely with Solar Transfer and heals as Jungle Dump hits for 240, while Teal Mask Ogerpon ex accelerates and Shaymin shields your Bench. Starts lean — win packs to add more Mega Venusaur ex and Ogerpon ex.",
    keyCards: ["Mega Venusaur ex", "Teal Mask Ogerpon ex", "Shaymin", "Leafeon"],
    deck: deckOf([
      ["bulbasaur", 4], ["ivysaur", 3], ["mega-venusaur-ex", 2], ["ogerpon-ex", 1],
      ["shaymin", 1], ["tropius", 2], ["eevee", 2], ["leafeon", 2],
      ["professors-research", 2], ["iono", 1], ["boss-orders", 1], ["arven", 1], ["dawn", 1],
      ["ultra-ball", 2], ["nest-ball", 2], ["rare-candy", 1], ["switch", 2],
      ["potion", 3], ["energy-retrieval", 2], ["night-stretcher", 1],
      ["bravery-charm", 1], ["pokemon-center", 1],
      ["grass-energy", 20], ["mist-energy", 1], ["jet-energy", 1],
    ]),
  },
];

// Professor tutorial loaner decks. These are STACKED (top card first,
// no shuffle) so the first duel teaches in order: opening hand with
// Basics + Energy, 6 Prize cards from the top of each deck, then a
// Charmeleon draw for the evolution lesson. The player's first Prize
// is a Nest Ball — immediately playable, proving Prizes go to hand.
// The Professor plays gently: three Grass/Colorless Basics, no search,
// no healing early, so Fire Weakness (x2) carries the player to a win
// and three Prize cards along the way.
export const TUTORIAL_PLAYER_DECK: string[] = [
  // Opening hand (7)
  "charmander", "charmander", "magmar",
  "fire-energy", "fire-energy", "fire-energy", "potion",
  // Prize cards (next 6, face-down)
  "nest-ball", "fire-energy", "switch", "charmander", "potion", "fire-energy",
  // Early draws: evolve, attach, keep attacking
  "charmeleon", "fire-energy", "fire-energy", "potion", "magmar",
  "fire-energy", "switch", "fire-energy", "charmander", "fire-energy",
  // Rest of the loaner deck
  ...deckOf([
    ["charmeleon", 2], ["volcanion", 2], ["magmar", 2],
    ["professors-research", 2], ["iono", 1], ["boss-orders", 1],
    ["ultra-ball", 2], ["nest-ball", 2], ["rare-candy", 1],
    ["energy-retrieval", 2], ["night-stretcher", 1], ["muscle-band", 1],
    ["rescue-board", 1], ["potion", 1],
    ["fire-energy", 16],
  ]),
];

export const TUTORIAL_PROFESSOR_DECK: string[] = [
  // Opening hand (7): three Basics the player must Knock Out
  "bulbasaur", "bulbasaur", "eevee",
  "grass-energy", "grass-energy", "grass-energy", "grass-energy",
  // Prize cards (next 6, face-down)
  "grass-energy", "grass-energy", "grass-energy",
  "grass-energy", "grass-energy", "grass-energy",
  // Early draws: Energy only — the Professor is teaching, not hunting
  "grass-energy", "grass-energy", "grass-energy", "grass-energy",
  "grass-energy", "grass-energy", "grass-energy", "grass-energy",
  // Rest of the deck (no more Basics, so the lesson ends cleanly)
  ...deckOf([
    ["potion", 2], ["switch", 2], ["energy-retrieval", 2],
    ["night-stretcher", 1], ["grass-energy", 32],
  ]),
];

// Legacy preset deck (no longer a starter): kept so saved presets and
// deck codes referencing it keep working.
export const GRENINJA_DECK: string[] = deckOf([
  ["froakie", 4], ["frogadier", 2], ["mega-greninja-ex", 2],
  ["staryu", 4], ["mega-starmie-ex", 1], ["mantine", 3], ["meowth-ex", 1],
  ["snorlax", 1], ["dunsparce", 1],
  ["lillie", 3], ["boss-orders", 1], ["dawn", 1],
  ["ultra-ball", 2], ["poke-pad", 3], ["rare-candy", 1], ["switch", 2],
  ["potion", 2], ["energy-retrieval", 1], ["night-stretcher", 1],
  ["earthen-vessel", 2], ["air-balloon", 1], ["surfing-beach", 2],
  ["water-energy", 19],
]);

export const LUCARIO_Z_PRESET_NAME = "Aura Seeker — Mega Lucario Z";

// Flowing Fists preview deck: Mega Lucario Z ex in the Active Spot
// fetches the exact Supporter each turn with Aura Seeker (Boss's
// Orders to drag up ex targets for a 240 Dancing Fist, draw Supporters
// to refill, Dawn to find the next Mega). Colorless attackers
// (Meowth ex, Fezandipiti ex, Snorlax, Dudunsparce) run on Metal
// Energy so the whole deck shares one Energy type.
export const LUCARIO_Z_DECK: string[] = deckOf([
  ["riolu", 4], ["mega-lucario-z-ex", 3], ["meowth-ex", 2], ["rayquaza", 1],
  ["snorlax", 2], ["dunsparce", 3], ["dudunsparce", 2],
  ["professors-research", 2], ["iono", 2], ["boss-orders", 3],
  ["lillie", 2], ["arven", 1], ["dawn", 2],
  ["ultra-ball", 4], ["nest-ball", 3], ["poke-pad", 2], ["switch", 2],
  ["earthen-vessel", 2], ["energy-retrieval", 1], ["night-stretcher", 1],
  ["muscle-band", 2], ["rescue-board", 1], ["artazon", 1],
  ["metal-energy", 12],
]);

// ---------- Deck codes (shareable, multiplayer-ready) ----------
// Stable format: a header line, then "<count> <card-id>" per line, sorted
// Pokémon → Trainer → Energy, then by name. Card IDs never change, so a
// code shared today still imports after future updates.
export function encodeDeckCode(deck: string[]): string {
  const counts: Record<string, number> = {};
  for (const id of deck) counts[id] = (counts[id] ?? 0) + 1;
  const rank = (id: string) => {
    const c = CARD_MAP[id]?.category;
    return c === "Pokemon" ? 0 : c === "Trainer" ? 1 : 2;
  };
  const lines = Object.entries(counts)
    .sort(([a], [b]) => rank(a) - rank(b) || (CARD_MAP[a]?.name ?? a).localeCompare(CARD_MAP[b]?.name ?? b))
    .map(([id, n]) => `${n} ${id}`);
  return ["MCC-DECK-1", ...lines].join("\n");
}

export function parseDeckCode(text: string): { deck: string[]; errors: string[] } {
  const errors: string[] = [];
  const deck: string[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return { deck: [], errors: ["Paste a deck code first."] };
  for (const line of lines) {
    if (/^MCC-DECK-\d+$/i.test(line)) continue;
    const m = line.match(/^(\d+)\s*[x×]?\s+([a-z0-9-]+)$/i) ?? line.match(/^([a-z0-9-]+)\s*[x×]\s*(\d+)$/i);
    if (!m) { errors.push(`Couldn't read line: “${line}” (use “4 froakie”).`); continue; }
    const count = Number(m[1]) > 0 && /^\d+$/.test(m[1] as string) ? Number(m[1]) : Number(m[2]);
    const id = (/^\d+$/.test(m[1] as string) ? m[2] : m[1]) as string;
    if (!CARD_MAP[id]) { errors.push(`Unknown card id: “${id}”.`); continue; }
    if (!Number.isInteger(count) || count < 1 || count > 60) { errors.push(`Bad count for ${id}: ${count}.`); continue; }
    for (let i = 0; i < count; i++) deck.push(id);
  }
  if (deck.length !== 60) errors.push(`Deck has ${deck.length} cards — it needs exactly 60.`);
  let basics = 0;
  for (const id of deck) {
    const d = cardDef(id);
    if (d.category === "Pokemon" && d.sub === "Basic") basics++;
  }
  errors.push(...validateDeckCounts(deck));
  if (deck.length > 0 && basics === 0) errors.push("Deck needs at least 1 Basic Pokémon.");
  return { deck, errors };
}

export const MEMBER_DECK = deckOf([
  ["bulbasaur", 4], ["ivysaur", 3], ["mega-venusaur-ex", 2], ["ogerpon-ex", 2],
  ["shaymin", 2], ["tropius", 2], ["eevee", 2], ["leafeon", 2],
  ["professors-research", 3], ["iono", 2], ["boss-orders", 1], ["dawn", 2],
  ["ultra-ball", 2], ["nest-ball", 3], ["rare-candy", 2], ["switch", 2],
  ["potion", 3], ["energy-retrieval", 2], ["night-stretcher", 1],
  ["bravery-charm", 2], ["pokemon-center", 1],
  ["grass-energy", 14], ["mist-energy", 1],
]);

export const MASTER_DECK = deckOf([
  ["mega-rayquaza-ex", 3], ["rayquaza", 1], ["latias-ex", 2],
  ["dunsparce", 3], ["dudunsparce", 2], ["pidgey", 3], ["pidgeotto", 2], ["pidgeot-ex", 2],
  ["professors-research", 3], ["iono", 2], ["boss-orders", 3], ["arven", 2],
  ["ultra-ball", 3], ["nest-ball", 2], ["rare-candy", 2], ["switch", 2],
  ["prime-catcher", 1], ["night-stretcher", 2], ["super-rod", 1],
  ["muscle-band", 2], ["heros-cape", 1],
  ["fire-energy", 5], ["lightning-energy", 5], ["psychic-energy", 2],
  ["luminous-energy", 2], ["jet-energy", 2],
]);

// ---------- Tidal Club decks (Tidehaven) ----------
export const HARBOR_MEMBER1_DECK = deckOf([
  ["snorunt", 4], ["mega-froslass-ex", 3], ["snom", 2], ["frosmoth", 2],
  ["seel", 2], ["dewgong", 2], ["mantine", 2], ["regice-ex", 1], ["keldeo", 1],
  ["lillie", 3], ["boss-orders", 1], ["surfer", 2], ["wallys-compassion", 1], ["dawn", 1],
  ["ultra-ball", 2], ["nest-ball", 3], ["poke-pad", 2], ["switch", 2],
  ["great-haul-net", 1], ["night-stretcher", 1], ["energy-retrieval", 1],
  ["surfing-beach", 2],
  ["water-energy", 15], ["bubbly-water-energy", 2], ["potion", 2],
]);

export const HARBOR_MEMBER2_DECK = deckOf([
  ["carvanha", 4], ["mega-sharpedo-ex", 3], ["corphish", 3], ["crawdaunt", 2],
  ["umbreon-ex", 2], ["dunsparce", 2], ["dudunsparce", 2],
  ["professors-research", 3], ["iono", 2], ["boss-orders", 2], ["wallys-compassion", 2], ["surfer", 1],
  ["ultra-ball", 3], ["nest-ball", 3], ["poke-pad", 2], ["switch", 2],
  ["night-stretcher", 1], ["energy-retrieval", 1], ["muscle-band", 1], ["bravery-charm", 1],
  ["darkness-energy", 14], ["luminous-energy", 2], ["potion", 2],
]);

export const HARBOR_MASTER_DECK = deckOf([
  ["totodile", 4], ["croconaw", 2], ["mega-feraligatr-ex", 3],
  ["froakie", 2], ["frogadier", 2], ["mega-greninja-ex", 2],
  ["staryu", 2], ["mega-starmie-ex", 2], ["munkidori", 1],
  ["lapras-ex", 1], ["kyogre", 1],
  ["lillie", 3], ["boss-orders", 2], ["wallys-compassion", 2], ["surfer", 1],
  ["ultra-ball", 3], ["nest-ball", 2], ["rare-candy", 3], ["switch", 2],
  ["great-haul-net", 2], ["night-stretcher", 1], ["surfing-beach", 2],
  ["water-energy", 11], ["bubbly-water-energy", 2], ["luminous-energy", 2],
]);


// ---------- Roaming island battlers (tutorial island) ----------
// Optional street duels for the grind loop: deliberately weaker than
// club members (no Mega ex, at most one regular ex, thinner search),
// one clear type lesson each. Existing pool cards only. Rewards are
// a regular booster pack + 10-15 coins once per opponent per 24h
// (see REWARD_COINS in App.tsx / local-api.ts).
export const ISLAND_SASHA_DECK = deckOf([ // Fire — the Fern answer
  ["charmander", 4], ["charmeleon", 2], ["vulpix", 3], ["ninetales", 1],
  ["magmar", 3], ["magmortar", 1], ["volcanion", 2],
  ["professors-research", 2], ["lillie", 2], ["boss-orders", 1], ["arven", 1],
  ["ultra-ball", 2], ["nest-ball", 3], ["poke-pad", 2], ["switch", 2],
  ["potion", 3], ["energy-retrieval", 2], ["night-stretcher", 1],
  ["earthen-vessel", 2], ["muscle-band", 1], ["buddy-poffin", 2], ["rescue-board", 1],
  ["fire-energy", 16], ["jet-energy", 1],
]);
export const ISLAND_TESS_DECK = deckOf([ // Lightning — the Tidal answer
  ["pikachu", 4], ["raichu", 2], ["electabuzz", 3], ["heatran", 1],
  ["eevee", 2], ["dunsparce", 2], ["dudunsparce", 1],
  ["professors-research", 2], ["lillie", 2], ["iono", 1], ["boss-orders", 1],
  ["ultra-ball", 2], ["nest-ball", 3], ["poke-pad", 3], ["switch", 2],
  ["potion", 2], ["energy-retrieval", 2], ["night-stretcher", 1],
  ["earthen-vessel", 2], ["air-balloon", 1], ["buddy-poffin", 2],
  ["lightning-energy", 18], ["jet-energy", 1],
]);
export const ISLAND_HOLLIS_DECK = deckOf([ // Colorless — retreat/switch lesson
  ["pidgey", 4], ["pidgeotto", 2], ["larrys-starly", 3], ["larrys-staravia", 2],
  ["dunsparce", 3], ["dudunsparce", 1], ["snorlax", 1], ["eevee", 2],
  ["lillie", 3], ["professors-research", 2], ["boss-orders", 1], ["arven", 1],
  ["ultra-ball", 2], ["nest-ball", 3], ["poke-pad", 2], ["switch", 3],
  ["potion", 2], ["night-stretcher", 1], ["rescue-board", 2], ["air-balloon", 1],
  ["buddy-poffin", 1],
  ["fire-energy", 8], ["lightning-energy", 8], ["jet-energy", 2],
]);
export const ISLAND_SABLE_DECK = deckOf([ // Darkness — the Psychic answer
  ["eevee", 3], ["umbreon-ex", 1], ["gastly", 3], ["haunter", 2],
  ["carvanha", 3], ["corphish", 2], ["crawdaunt", 1], ["munkidori", 1],
  ["professors-research", 2], ["lillie", 2], ["iono", 1], ["boss-orders", 1],
  ["ultra-ball", 2], ["nest-ball", 3], ["poke-pad", 2], ["switch", 2],
  ["potion", 2], ["energy-retrieval", 1], ["night-stretcher", 1],
  ["bravery-charm", 1], ["muscle-band", 1], ["buddy-poffin", 2],
  ["darkness-energy", 16], ["psychic-energy", 4], ["luminous-energy", 1],
]);
export const ISLAND_OPAL_DECK = deckOf([ // Psychic — the Fighting answer
  ["ralts", 4], ["kirlia", 2], ["espurr", 3], ["meowstic", 1],
  ["drifloon", 3], ["drifblim", 1], ["mimikyu", 1], ["oranguru", 1],
  ["professors-research", 2], ["lillie", 3], ["boss-orders", 1], ["dawn", 1],
  ["ultra-ball", 2], ["nest-ball", 3], ["poke-pad", 3], ["switch", 2],
  ["potion", 3], ["energy-retrieval", 1], ["night-stretcher", 1],
  ["bravery-charm", 1], ["buddy-poffin", 2],
  ["psychic-energy", 18], ["luminous-energy", 1],
]);
export const ISLAND_KADE_DECK = deckOf([ // Fighting — Darkness/Colorless answer
  ["riolu", 3], ["makuhita", 3], ["hariyama", 1], ["hitmonchan", 2],
  ["hitmonlee", 2], ["sudowoodo", 2], ["terrakion", 1], ["tyrogue", 2],
  ["professors-research", 2], ["lillie", 2], ["boss-orders", 2], ["arven", 1],
  ["ultra-ball", 2], ["nest-ball", 3], ["poke-pad", 2], ["switch", 2],
  ["potion", 2], ["energy-retrieval", 2], ["night-stretcher", 1],
  ["earthen-vessel", 2], ["focus-sash", 1], ["muscle-band", 1], ["buddy-poffin", 1],
  ["fighting-energy", 17], ["jet-energy", 1],
]);

// ---------- Stillfist Club decks (City 2, duo masters) ----------
// Trainer decks share NO Pokémon with either master's deck.
export const STILLFIST_WREN_DECK = deckOf([
  ["oranguru", 2], ["espurr", 4], ["meowstic", 2], ["misdreavus", 3], ["mega-diancie-ex", 1],
  ["jynx", 3], ["bramblin", 3],
  ["lillie", 3], ["masters-lesson", 2], ["boss-orders", 1], ["dawn", 1],
  ["nest-ball", 3], ["ultra-ball", 2], ["poke-pad", 2], ["switch", 2],
  ["meditation-bell", 3], ["potion", 2], ["energy-retrieval", 1], ["night-stretcher", 1],
  ["zen-garden", 2],
  ["psychic-energy", 16], ["luminous-energy", 1],
]);
export const STILLFIST_PELL_DECK = deckOf([
  ["abra", 4], ["kadabra", 3], ["alakazam", 3], ["spoink", 3], ["grumpig", 3],
  ["clefairy", 2], ["mega-clefable-ex", 1],
  ["professors-research", 2], ["lillie", 3], ["masters-lesson", 1], ["boss-orders", 1], ["dawn", 2],
  ["ultra-ball", 3], ["nest-ball", 2], ["rare-candy", 2], ["poke-pad", 2],
  ["switch", 2], ["meditation-bell", 1], ["energy-retrieval", 2], ["night-stretcher", 1],
  ["zen-garden", 1],
  ["psychic-energy", 15], ["luminous-energy", 1],
]);
export const STILLFIST_BRAM_DECK = deckOf([
  ["nacli", 3], ["naclstack", 2], ["garganacl", 3], ["rolycoly", 3], ["carkol", 2], ["coalossal", 3],
  ["regirock-ex", 1],
  ["professors-research", 3], ["masters-lesson", 1], ["boss-orders", 2], ["arven", 1],
  ["ultra-ball", 3], ["nest-ball", 3], ["rare-candy", 2], ["switch", 4],
  ["earthen-vessel", 2], ["energy-retrieval", 2], ["night-stretcher", 1], ["focus-sash", 2],
  ["zen-garden", 1],
  ["fighting-energy", 16],
]);
export const STILLFIST_AYA_DECK = deckOf([
  ["hitmonchan", 3], ["hitmonlee", 3], ["tyrogue", 2], ["hitmontop", 3],
  ["meditite", 3], ["medicham", 2], ["gligar", 2], ["gliscor", 2],
  ["lillie", 3], ["masters-lesson", 2], ["boss-orders", 2],
  ["nest-ball", 3], ["ultra-ball", 2], ["poke-pad", 3], ["switch", 2],
  ["meditation-bell", 1], ["focus-sash", 2], ["energy-retrieval", 1], ["night-stretcher", 1],
  ["zen-garden", 2],
  ["fighting-energy", 15], ["luminous-energy", 1],
]);
export const STILLFIST_SERENE_DECK = deckOf([
  ["ralts", 4], ["kirlia", 3], ["mega-gardevoir-ex", 2], ["gardevoir-ex", 2],
  ["munkidori", 2], ["drifloon", 3], ["drifblim", 2], ["mimikyu", 1],
  ["professors-research", 3], ["iono", 2], ["boss-orders", 2], ["masters-lesson", 1], ["dawn", 1],
  ["ultra-ball", 3], ["nest-ball", 2], ["rare-candy", 2], ["poke-pad", 2],
  ["switch", 2], ["meditation-bell", 1], ["night-stretcher", 2], ["energy-retrieval", 2],
  ["zen-garden", 1],
  ["psychic-energy", 13], ["darkness-energy", 2],
]);
export const STILLFIST_KAITO_DECK = deckOf([
  ["riolu", 4], ["mega-lucario-ex", 3], ["makuhita", 3], ["hariyama", 3],
  ["lunatone", 2], ["solrock", 2], ["terrakion", 1],
  ["professors-research", 3], ["iono", 1], ["boss-orders", 2], ["masters-lesson", 1], ["arven", 1],
  ["ultra-ball", 3], ["nest-ball", 3], ["poke-pad", 2], ["switch", 2],
  ["earthen-vessel", 2], ["energy-retrieval", 2], ["night-stretcher", 1], ["focus-sash", 1],
  ["muscle-band", 2], ["zen-garden", 1],
  ["fighting-energy", 15],
]);

// Stillfist Pack: Pokémon slots are Psychic/Fighting new printings
// only; Trainer/Energy slots may repeat the wider pool. Same slot
// mix and gold odds as the regular pack.
export const STILLFIST_NEW_IDS: string[] = [
  "abra", "kadabra", "alakazam", "oranguru", "misdreavus", "mismagius-ex", "mega-diancie-ex",
  "clefairy", "mega-clefable-ex", "espurr", "meowstic", "spoink", "grumpig", "jynx",
  "bramblin", "brambleghast",
  "nacli", "naclstack", "garganacl", "rolycoly", "carkol", "coalossal", "hitmonlee",
  "hitmonchan", "hitmontop", "tyrogue", "meditite", "medicham", "gligar", "gliscor",
  "trapinch", "vibrava", "flygon", "regirock-ex", "mega-hawlucha-ex",
  "meditation-bell", "masters-lesson", "focus-sash", "zen-garden",
];
// Mega Zygarde ex (+ gold) was pulled from the Stillfist Pack
// (2026-12-28) — it stays in the overall pool / regular packs so
// existing collections and saves keep working.
export const STILLFIST_GOLD_IDS: string[] = [
  "mismagius-ex-gold", "mega-diancie-ex-gold", "mega-clefable-ex-gold",
  "regirock-ex-gold", "mega-hawlucha-ex-gold",
];
export const STILLFIST_PACK_POOL: Record<string, string[]> = {
  Common: STILLFIST_NEW_IDS.filter((id) => cardDef(id).rarity === "Common"),
  Uncommon: STILLFIST_NEW_IDS.filter((id) => cardDef(id).rarity === "Uncommon"),
  Rare: STILLFIST_NEW_IDS.filter((id) => cardDef(id).rarity === "Rare"),
  Ultra: STILLFIST_NEW_IDS.filter((id) => cardDef(id).rarity === "Ultra Rare"),
  Gold: STILLFIST_GOLD_IDS,
  // Trainer/Energy repeat slots: Psychic/Fighting Energy + the new
  // Stillfist Trainers ride along in their rarity slots above; the
  // Energy slot is Psychic or Fighting only.
  Energy: ["psychic-energy", "fighting-energy"],
};
export function rollStillfistPack(rng: () => number = Math.random): string[] {
  const pick = (pool: string[]) => pool[Math.floor(rng() * pool.length)] ?? "meditite";
  const pack: string[] = [];
  for (let i = 0; i < 5; i++) pack.push(pick(STILLFIST_PACK_POOL.Common ?? []));
  for (let i = 0; i < 3; i++) pack.push(pick(STILLFIST_PACK_POOL.Uncommon ?? []));
  pack.push(pick(STILLFIST_PACK_POOL.Energy ?? []));
  const roll = rng();
  if (roll < GOLD_CHASE_RATE) pack.push(pick(STILLFIST_PACK_POOL.Gold ?? []));
  else if (roll < GOLD_CHASE_RATE + 0.30) pack.push(pick(STILLFIST_PACK_POOL.Ultra ?? []));
  else pack.push(pick(STILLFIST_PACK_POOL.Rare ?? []));
  return pack;
}


// ---------- Emberloft Updraft Club decks (City 3) ----------
// Trainer decks share NO Pokémon species with Master Aurelia's deck.
export const EMBER_PIPPA_DECK = deckOf([
  ["larrys-starly", 4], ["larrys-staravia", 3], ["larrys-staraptor", 2],
  ["spearow", 3], ["fearow", 2], ["fan-rotom", 3], ["delibird", 2],
  ["thermal-updraft", 3], ["nest-ball", 3], ["ultra-ball", 2], ["poke-pad", 2],
  ["switch", 2], ["potion", 3], ["feather-charm", 2], ["professors-research", 2],
  ["lillie", 3], ["boss-orders", 1], ["arven", 1], ["energy-retrieval", 2],
  ["night-stretcher", 1], ["ember-pellet", 2],
  ["fire-energy", 12],
]);
export const EMBER_DARIO_DECK = deckOf([
  ["tepig", 4], ["pignite", 3], ["mega-emboar-ex", 2],
  ["salandit", 3], ["salazzle-ex", 2], ["moltres", 2],
  ["numel", 3], ["mega-camerupt-ex", 1],
  ["professors-research", 3], ["lillie", 2], ["boss-orders", 2], ["dawn", 2],
  ["ultra-ball", 3], ["nest-ball", 2], ["rare-candy", 2], ["switch", 2],
  ["potion", 2], ["ember-pellet", 2], ["stoke-the-flames", 2],
  ["thermal-updraft", 2], ["arven", 1],
  ["fire-energy", 13],
]);
export const EMBER_JUNO_DECK = deckOf([
  ["fletchling", 4], ["fletchinder", 3], ["talonflame", 2],
  ["larrys-rufflet", 3], ["larrys-braviary", 2], ["hops-cramorant", 1],
  ["hoothoot", 3], ["noctowl", 2],
  ["professors-research", 3], ["lillie", 2], ["boss-orders", 2], ["dawn", 2],
  ["ultra-ball", 3], ["nest-ball", 2], ["rare-candy", 1], ["switch", 3],
  ["feather-charm", 2], ["thermal-updraft", 2], ["potion", 2],
  ["poke-pad", 2], ["arven", 1],
  ["fire-energy", 13],
]);
export const EMBER_AURELIA_DECK = deckOf([
  ["charmander", 4], ["charmeleon", 3], ["mega-charizard-x-ex", 2],
  ["oricorio-ex", 2], ["volcanion", 2], ["magmar", 3], ["magmortar", 2],
  ["professors-research", 3], ["lillie", 2], ["boss-orders", 2], ["dawn", 1],
  ["ultra-ball", 3], ["nest-ball", 2], ["rare-candy", 2], ["switch", 2],
  ["stoke-the-flames", 3], ["energy-retrieval", 2], ["night-stretcher", 1],
  ["thermal-updraft", 2], ["feather-charm", 1], ["potion", 1],
  ["fire-energy", 15],
]);
// Ash Roost secret: the wild legendary roost duel (post-medal).
export const EMBER_ROOST_DECK = deckOf([
  ["moltres", 3], ["reshiram", 2], ["entei", 2],
  ["ethans-ho-oh-ex", 1], ["ethans-slugma", 2], ["ethans-magcargo", 1],
  ["fletchling", 2], ["fletchinder", 1], ["talonflame", 1],
  ["charcadet", 2], ["ceruledge", 1], ["vulpix", 2], ["ninetales", 1],
  ["professors-research", 3], ["lillie", 2], ["boss-orders", 2], ["dawn", 1],
  ["ultra-ball", 3], ["nest-ball", 2], ["switch", 2], ["potion", 2],
  ["ember-pellet", 2], ["stoke-the-flames", 2], ["thermal-updraft", 2],
  ["feather-charm", 1], ["energy-retrieval", 1],
  ["fire-energy", 14],
]);

// Emberloft Pack: Pokémon/Trainer slots are the Fire + Colorless-
// flying new printings only; the Energy slot is Basic Fire Energy.
// Same slot mix and gold odds as the regular pack.
export const EMBERLOFT_NEW_IDS: string[] = [
  "moltres", "reshiram", "charcadet", "ceruledge", "vulpix", "ninetales",
  "fennekin", "braixen", "delphox", "litleo", "mega-pyroar-ex", "numel",
  "mega-camerupt-ex", "tepig", "pignite", "mega-emboar-ex", "entei",
  "ethans-slugma", "ethans-magcargo", "ethans-ho-oh-ex", "salandit",
  "salazzle-ex", "fletchinder", "talonflame",
  "fletchling", "spearow", "fearow", "delibird", "larrys-starly",
  "larrys-staravia", "larrys-staraptor", "fan-rotom", "larrys-rufflet",
  "larrys-braviary", "hops-cramorant", "hoothoot", "noctowl", "drampa",
  "thermal-updraft", "feather-charm", "stoke-the-flames", "ember-pellet",
];
export const EMBERLOFT_GOLD_IDS: string[] = [
  "mega-pyroar-ex-gold", "mega-camerupt-ex-gold", "mega-emboar-ex-gold",
  "ethans-ho-oh-ex-gold", "salazzle-ex-gold",
];
export const EMBERLOFT_PACK_POOL: Record<string, string[]> = {
  Common: EMBERLOFT_NEW_IDS.filter((id) => cardDef(id).rarity === "Common"),
  Uncommon: EMBERLOFT_NEW_IDS.filter((id) => cardDef(id).rarity === "Uncommon"),
  Rare: EMBERLOFT_NEW_IDS.filter((id) => cardDef(id).rarity === "Rare"),
  Ultra: EMBERLOFT_NEW_IDS.filter((id) => cardDef(id).rarity === "Ultra Rare"),
  Gold: EMBERLOFT_GOLD_IDS,
  Energy: ["fire-energy"],
};
export function rollEmberloftPack(rng: () => number = Math.random): string[] {
  const pick = (pool: string[]) => pool[Math.floor(rng() * pool.length)] ?? "larrys-starly";
  const pack: string[] = [];
  for (let i = 0; i < 5; i++) pack.push(pick(EMBERLOFT_PACK_POOL.Common ?? []));
  for (let i = 0; i < 3; i++) pack.push(pick(EMBERLOFT_PACK_POOL.Uncommon ?? []));
  pack.push(pick(EMBERLOFT_PACK_POOL.Energy ?? []));
  const roll = rng();
  if (roll < GOLD_CHASE_RATE) pack.push(pick(EMBERLOFT_PACK_POOL.Gold ?? []));
  else if (roll < GOLD_CHASE_RATE + 0.30) pack.push(pick(EMBERLOFT_PACK_POOL.Ultra ?? []));
  else pack.push(pick(EMBERLOFT_PACK_POOL.Rare ?? []));
  return pack;
}

// Booster pack pool by rarity slot.
// Regular pack pool. Mega Celebrations printings (megaTier set) are
// excluded — they come only from the Mega Celebrations pack. The
// evolution bases (no megaTier) DO enter here.
export const PACK_POOL: Record<string, string[]> = {
  Common: CARDS.filter((c) => !c.megaTier && c.rarity === "Common" && c.sub !== "Basic Energy").map((c) => c.id),
  Uncommon: CARDS.filter((c) => !c.megaTier && c.rarity === "Uncommon").map((c) => c.id),
  Rare: CARDS.filter((c) => !c.megaTier && c.rarity === "Rare").map((c) => c.id),
  Ultra: CARDS.filter((c) => !c.megaTier && c.rarity === "Ultra Rare").map((c) => c.id),
  Gold: CARDS.filter((c) => !c.megaTier && c.rarity === "Mega Hyper Rare").map((c) => c.id),
  Energy: CARDS.filter((c) => c.sub === "Basic Energy").map((c) => c.id),
};

export function rollPack(rng: () => number = Math.random): string[] {
  const pick = (pool: string[]) => pool[Math.floor(rng() * pool.length)] ?? "pikachu";
  const pack: string[] = [];
  for (let i = 0; i < 5; i++) pack.push(pick(PACK_POOL.Common ?? []));
  for (let i = 0; i < 3; i++) pack.push(pick(PACK_POOL.Uncommon ?? []));
  pack.push(pick(PACK_POOL.Energy ?? []));
  const roll = rng();
  // Chase slot: gold at GOLD_CHASE_RATE (1 in 100,000, shared with
  // card-economy's rollPackServer), then 30% Ultra, else Rare.
  if (roll < GOLD_CHASE_RATE) pack.push(pick(PACK_POOL.Gold ?? []));
  else if (roll < GOLD_CHASE_RATE + 0.30) pack.push(pick(PACK_POOL.Ultra ?? []));
  else pack.push(pick(PACK_POOL.Rare ?? []));
  return pack;
}

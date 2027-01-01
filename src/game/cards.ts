// Local card database for the prototype.
//
// Ability audit (2026-12-26): every creature below is aligned to a real
// current printing (set/number in `setLabel`), including its printed
// Ability — or lack of one. Headline Ascension Rising Alpha that are
// attack-only on the real card (Ser of Courage, Pixie Queen,
// White Wyrm) stay attack-only; the Ability engine comes from
// their supporting lines, exactly like the real decks. Card text is
// paraphrased, but mechanics match the printed card; every Ability here
// is implemented in engine.ts (activated, passive, and triggered).
// Sources are recorded in DATA-PLAN.md.

import { GOLD_CHASE_RATE } from "./card-economy";
import { migrateCardId } from "./legacy-migration";

export type Family =
  | "Wild" | "Ember" | "Tide" | "Storm" | "Arcane"
  | "War" | "Grave" | "Forge" | "Dragon" | "Mundane";

export type Status = "Poisoned" | "Burned" | "Paralyzed" | "Asleep" | "Confused";
export type Rarity =
  | "Common" | "Uncommon" | "Rare" | "Ultra Rare" | "Gilded Hyper Rare"
  // Thirtieth Celebration printings. `artTier` (below) is the source of
  // truth for pack pools / exclusion; rarity is display + sell value.
  | "Illustrated Rare" | "Special Illustrated Rare" | "Visionary Rare"
  | "Heritage Collection" | "Celebration Rare" | "Prism Rare";
export type ArtTier = "Illustrated" | "Special Illustrated" | "Visionary" | "Heritage" | "Celebration" | "Prism";
export type Category = "Creature" | "Ally" | "Reagent";

export type Effect =
  | { kind: "draw"; n: number }
  | { kind: "healSelf"; n: number }
  | { kind: "benchDamage"; n: number } // choose 1 of opponent's Benched (damage)
  | { kind: "eachBenchDamage"; n: number }
  | { kind: "damageAnyOpponent"; n: number; applyWeakResist?: boolean } // 1 of opponent's creature (damage); Explosion Y applies Weakness/Resistance only to Active
  | { kind: "damageTwoOpponent"; n: number } // 2 of opponent's creature (damage)
  | { kind: "countersActive"; n: number } // damage counters on opponent's Active
  | { kind: "countersBench"; n: number } // damage counters on 1 Benched (full amount on one target)
  | { kind: "coinBonus"; flips: number; perHeads: number }
  | { kind: "coinFail" } // tails: attack does nothing
  | { kind: "status"; status: Status }
  | { kind: "statusCoin"; status: Status }
  | { kind: "discardReagentSelf"; n: number }
  | { kind: "discardReagentOpponent"; n: number }
  | { kind: "attachFromDiscardBench"; reagent: Family; n: number }
  | { kind: "attachFromDiscardSelf"; reagent: Family; n: number }
  | { kind: "attachFromDeckEachBench"; reagent: Family }
  | { kind: "scaleReagentInPlay"; reagent: Family; per: number }
  | { kind: "scaleReagentFamiliesInPlay"; reagents: Family[]; per: number }
  | { kind: "discardReagentForDamage"; reagent: Family; per: number } // from among your creature
  | { kind: "discardSelfReagentForDamage"; per: number } // Basic Reagent from this creature
  | { kind: "cannotUseNextTurn" } // this attack next turn
  | { kind: "cannotAttackNextTurn" } // any attack next turn
  | { kind: "recoil"; n: number }
  | { kind: "switchSelf" }
  | { kind: "gust" }
  | { kind: "bonusPerBench"; per: number }
  | { kind: "bonusVsAlpha"; n: number } // Dancing Fist: +n if opponent's Active is a Alpha creature
  | { kind: "bonusPerActiveReagent"; per: number } // per Reagent on both Actives
  | { kind: "scalePerNamedInPlay"; names: string[]; per: number }
  | { kind: "damageEachNamedOwn"; names: string[]; n: number }
  | { kind: "shieldNextTurn"; n: number }
  | { kind: "preventNextTurn" } // coin flip: prevent damage/effects next turn
  | { kind: "searchReagentToHand"; n: number }
  | { kind: "searchAnyCard"; n?: number; optional?: boolean } // up to n cards (default 1) to hand; optional = "you may search" (decline BEFORE looking)
  | { kind: "searchCreatureToHand"; n: number; resistance?: Family } // Summoning Jutsu: up to n creature to hand; Hearth Robin Chirp filters by Resistance
  | { kind: "returnReagentForBonus"; reagent: Family; bonus: number } // Ninja Spinner: may return 1 Reagent for +bonus
  | { kind: "returnSelfToHand" } // Tuck Tail: this creature + attached cards to hand
  | { kind: "searchBenchBasics"; n: number; name?: string }
  | { kind: "attachWildHealBench" } // Leaflet Blessings
  | { kind: "attachReagentHealSelf"; n: number } // But First, Food
  | { kind: "returnReagentToHand"; reagent: Family; n: number }
  | { kind: "moveReagentSelfToBench" }
  | { kind: "cantRetreatNextTurn" }
  | { kind: "cureSelf" }
  | { kind: "takePrize" }
  | { kind: "discardGrounds" }
  | { kind: "requiresAllyBench"; name: string } // attack does nothing without it
  | { kind: "coinRecoil"; n: number }
  | { kind: "statusSelf"; status: Status }
  // Tidehaven (City #2) additions
  | { kind: "bonusIfDamaged"; who: "defending" | "self"; n: number }
  | { kind: "scalePerOpponentHand"; per: number }
  | { kind: "millTopForDamage"; mill: number; reagent: Family; per: number }
  | { kind: "bonusPerSelfReagent"; reagent: Family; per: number } // +per for each such Reagent on this creature
  | { kind: "scalePerSelfReagent"; reagent: Family; per: number } // per × count is the damage
  | { kind: "coinDiscardOpponentReagent" }
  | { kind: "leviathanRiptide"; reagent: Family; per: number }
  | { kind: "bonusIfReagentInPlayAtLeast"; reagent: Family; count: number; bonus: number }
  | { kind: "attackLockCoin"; flips: number } // Defending must flip all heads to attack next turn
  | { kind: "preventNextTurnIfKO" }
  // Stillfist Sanctuary (City 2) additions
  | { kind: "countersPerHandCard"; per: number } // Archmage of Runemere Powerful Hand: counters on Defending per card in your hand
  | { kind: "scalePerBenchAscendedAlpha"; per: number } // Lyceum Sage Ape Sage's Command
  | { kind: "drawUntil"; n: number } // Banshee Queen Hexa-Magic
  | { kind: "discardSelfReagentChoiceForDamage"; max: number; per: number } // Crystal Gargoyle Garland Ray
  | { kind: "discardHandReagentForBonus"; max: number; per: number } // Moon Wisp Matriarch Shooting Moons
  | { kind: "bonusPerDefendingReagent"; per: number } // Mage's Familiar/Winter Hag Arcane
  | { kind: "countersAnyOpponent"; n: number } // Haunted Bramble Sneaky Placement
  | { kind: "damageEachOpponent"; n: number; applyWeakResist?: boolean } // Kicker of the Dueling Pit Twister Kick (no W/R); Hail/Spinning Tail opt in
  | { kind: "shuffleHandDrawSelf"; n: number } // Whirling Duelist of Warhaven Spin and Draw
  | { kind: "flipUntilTails"; per: number } // Dueling Pit Page Pow-Pow Punching
  | { kind: "exactHandGate"; n: number } // Abbey of Mercy Monk Seventh Kick: attack does nothing unless hand size is exactly n
  | { kind: "discardCountGate"; reagent: Family; count: number } // Elder Coal Golem Tar Cannon
  | { kind: "bonusVsStage2"; n: number } // Ancient Earth Elemental Giant Rock
  | { kind: "groundsBonusDiscard"; bonus: number } // Brigand Champion Somersault Dive
  | { kind: "titansNullification"; n: number } // Titan: flip per opposing creature, heads = n damage
  | { kind: "pitJab" } // Boxer of the Dueling Pit: +60 next turn if it uses this attack again
  // Emberloft (City 3) additions
  | { kind: "discardHandReagentGate"; reagent: Family; n: number } // Knight of Cinders Infernal Slash: discard exactly n Basic Reagent of type from hand, else nothing
  | { kind: "moveBenchDamageToActive" } // Elder Foxfire Nine-Tailed Transfer: move all counters from 1 Benched own to opponent's Active
  | { kind: "scaleAllReagentInPlay"; per: number } // Cinder Oracle Energized Storm: per × Reagent attached to ALL creature
  | { kind: "attackDebuffNextTurn"; n: number } // Hell Cat Alpha Ferocious Bellow: Defending's attacks do n less next turn
  | { kind: "minusPerSelfCounter"; per: number } // Hell Cat Alpha Fiery Big Bang: −per per damage counter on itself
  | { kind: "bonusIfStatus"; status: Status; n: number } // Lava Beast Roasting Heat
  | { kind: "bonusIfSelfStatus"; statuses: Status[]; n: number } // Starling Hawk Facade
  | { kind: "healAllOwn"; n: number } // Phoenix Alpha Shining Feathers
  | { kind: "discardOpponentGears" } // Hedge Sparrow Pluck: before damage, discard all Gears from opponent's Active
  | { kind: "requiresGrounds" } // Hearth Imp Assault Landing: nothing without a Grounds
  | { kind: "prizeCountGate"; counts: number[] } // Dock Cormorant: nothing unless opponent has exactly one of these Prize counts left
  // Thirtieth Celebration additions
  | { kind: "scalePerPrizesTaken"; per: number } // Cinder Croc Alpha Cheerful Flame
  | { kind: "scalePerPrizesRemaining"; per: number } // Bog Mosquito Brute Absorption-GX (your remaining Prizes)
  | { kind: "damageAnyPerSelfCounter"; per: number } // Lizardman Shaman Alpha Stealthy Slash: per counter on itself, to 1 opposing creature
  | { kind: "damageEachOpponentAlpha"; n: number } // Pit Fiend Photon Bullets
  | { kind: "searchPatronToHand" } // Kraken Calf Ferry Across (committed search)
  | { kind: "discardTopPickOne"; mill: number } // Storm Granary Mouse Select a Snack
  | { kind: "shuffleSelfIntoDeck" } // Drifting Soul Float Up (choice.count 0 declines)
  | { kind: "returnSelfBottomDeck" } // Sprite of Candor Arcane Restore (choice.count 0 declines)
  | { kind: "bonusLastTurnDamageTaken" } // Dire Wolf Counter
  | { kind: "oppShuffleHandDraw"; n: number } // Cutpurse Whelp Nitpick
  | { kind: "scalePerHandCard"; per: number } // Forge Cat Treasure Rush
  | { kind: "scalePerSelfReagentAny"; per: number } // House Cat Matriarch Max Reagent Source / Tyrant of Oreholm Mines Grind
  | { kind: "thirtiethCelebration" } // Golden Vault Lord Celebration: exactly 30 in hand → 2 Prizes, shuffle hand in
  | { kind: "attachHandReagentAny" } // Forest Strider Alpha Night Zip-Zap Frenzy (choice.count caps how many)
  | { kind: "scalePerReagentFamiliesAttachedAll"; per: number } // Ki-rin Colorful Harmony
  | { kind: "recoverDragonBench"; n: number } // Dread Wyvern Booming Call (any Dragon creature, any stage)
  | { kind: "millSelfTop"; n: number } // Dread Wyvern Dragon Pulse
  | { kind: "healAllBoth"; n: number } // Song Sprite of the Blue Boar Group Therapy
  | { kind: "bonusIfDefendingUndamaged"; n: number } // Song Sprite of the Blue Boar Pulled Punch
  | { kind: "flipPerOwnCreature"; per: number } // Snow Weasel Beat Up
  | { kind: "shrineWater" } // Radiant Grove Sprite: heal 1 Benched = 10 × Tide attached to Radiant Grove Sprite
  | { kind: "miracleFrond" } // Radiant Grove Sprite: flip per Reagent on Defending; ≥1 heads → Asleep/Confused/Poisoned (choice.cardId)
  | { kind: "bonusVsEvolved"; n: number } // Spiderfolk Avenger Cross-Cut
  | { kind: "discardAnyReagentForDamage"; per: number } // Lodestone Elder δ Crush and Burn (choice.count)
  | { kind: "moveAllReagentSelfToBench" } // Pearl Sea Wyrm Ascendant Hydro Reflect (choice.count 0 declines)
  | { kind: "toxicPoison"; counters: number } // Greater Gloomwing Toxic Fang: Poisoned, that many counters between turns
  | { kind: "hurlIntoTheGrave" } // Lich: look at opponent's hand, creature → Lost Zone up to Arcane attached
  | { kind: "countersDistribute"; n: number } // Lich Cursed Drop (choice target/secondary/count split)
  | { kind: "lostZoneSelfReagent"; n: number } // Legend Lost Crisis
  | { kind: "moveCountersOpponent" } // Legend Moon's Invite (choice target/secondary/count)
  | { kind: "millTopAttachReagent"; mill: number } // Shadow Wyrm Alpha Celestial Roar
  | { kind: "shadowBurst"; types: Family[]; per: number } // Shadow Wyrm Alpha: discard all Basic R or all Basic L (choice.cardId)
  | { kind: "searchAttachReagentDeck"; n: number; reagent?: Family; target?: "any" | "one" | "legendary" } // Sun Lion / Forest Strider & the Storm Wyrm / Shrine Elder Ascendant (adapted) / Shrine Elder Alpha
  | { kind: "twinBoltBench"; extraReagent: Family; extra: number; n: number } // Forest Strider & the Storm Wyrm Tag Bolt-GX
  | { kind: "copyBenchAttack" } // Imp King Cross The Guildbond (adapted: any Benched creature; choice secondaryUid/count)
  | { kind: "coinBothHeadsBonus"; n: number } // Harbor Carp Expert Splasher
  | { kind: "revealOpponentHand" } // Forest Strider 04 Peer At
  | { kind: "weaknessOverride"; type: Family } // Forest Strider 18 Overwriting Bolt
  | { kind: "flipUntilTailsAttachReagent"; reagent: Family } // Forest Strider 20 Charge-Up Dash
  | { kind: "recoverReagentDiscardToHand"; n: number } // Forest Strider 26 Store Up
  | { kind: "bonusPerSelfCounter"; per: number } // Forest Strider 30 Angry Bolt
  | { kind: "discardAllReagentFamilySelf"; reagent: Family } // Forest Strider 29 Storm Crash
  | { kind: "millOpponentFlipPerNamed"; name: string; mill: number } // Barn Mouse Clan Gnaw Together
  | { kind: "coinDiscardOpponentHand" } // Vault Wraith Astonish
  | { kind: "attachFromDeckSelf"; reagent: Family; n: number }; // Lantern Wraith Flame Charge

export interface Attack {
  name: string;
  cost: Family[];
  damage: number; // 0 with scaling effects
  damageLabel?: string;
  text: string;
  effects?: Effect[];
  ignoreWeakResist?: boolean;
  ignoreResistance?: boolean; // Salt Golem Rock Hurl: Resistance only
  ignoreEffects?: boolean; // Nebula Beam: damage ignores effects on the Defending creature
  reducedCostIfDamaged?: Family[]; // Dread Dock Crab Cutting Riposte: cheaper while it has damage counters
  legendaryDeed?: boolean; // GX attack: 1 per game (separate from the Legendary Power flag)
}

// Every printed Ability in the pool, by category:
//  activated  — used during your turn (once per creature, once per name,
//               or as often as you like, as printed)
//  passive    — always on while in play
//  triggered  — fires on an event (played to Bench, evolved, KO'd)
export type AbilityEffect =
  // activated
  | { kind: "cycleOfTheMoon" } // Waystone Idol: if Sunstone Idol in play, discard Basic War from hand, draw 3 (once per name)
  | { kind: "discardDraw"; discard: number; draw: number } // Pixie Handmaiden Refinement
  | { kind: "embraceOfTheCourt" } // Pixie Courtier: as often as you like, Basic Arcane from discard to a Arcane creature, 2 counters
  | { kind: "moveDamage"; max: number } // Nightshade Monkey Adrena-Brain (needs Grave attached)
  | { kind: "fanTheAscension" } // Phoenix Dancer Alpha: as often as you like, if Ember Ascended Alpha in play, Basic Fire from hand to Benched Fire
  | { kind: "forgeKinTithe" } // Magma Elemental: Basic Fire and/or Basic Storm from hand to Storm Ogre Elder/Magma Elemental
  | { kind: "sapflow" } // Elder Reaper: as often as you like, move Basic Wild between your creature
  | { kind: "danceOfTheGrove" } // Grove Warden Alpha: Basic Wild from hand to self, then draw
  | { kind: "burrowAway"; n: number } // Deep Cave Burrower: draw, then shuffle self in
  | { kind: "keenSearch" } // Harpy Queen (once per name)
  | { kind: "turnTheTale" } // Plague Pheasant Alpha: if your creature KO'd on opponent's last turn, draw 3 (once per name)
  | { kind: "knightsReconnaissance" } // Bone Knight: look at top 2, take 1, bottom the other
  | { kind: "mortalThrowingStar"; counters?: number; activeOnly?: boolean } // Serpentfolk Matriarch (6, Active) / Lizardman Shaman Water Shuriken (3) / Lizardman Battle-Shaman Giant Water Shuriken (6, Active)
  | { kind: "seekerOfCourage" } // Ser of Courage, Forge-Blessed: while Active, search deck for a Patron
  | { kind: "washAshore" } // White Harbor Seal: as often as you like, move a Tide Reagent from a Benched creature to your Active
  | { kind: "tidecallersSurge" } // Deep Sea Serpent: Tide creature attacks do +30 to Benched creature (doesn't stack)
  // passive
  | { kind: "preventAlphaDamage" } // Strider-Shrouded Imp Safeguard
  | { kind: "petalWard" } // Grove Sprite: protect Benched non-Rule-Box creature
  | { kind: "bowerOfClarity" } // Old Groveback: your creature with Wild Reagent can't be Confused
  | { kind: "freeRetreatBasics" } // Scarlet Sky Wyrm Alpha Skyliner
  | { kind: "lightfoot" } // Drake: no Retreat Cost with no Reagent attached
  | { kind: "scamperOff" } // Stonewood Mimic: no Retreat Cost while damaged
  | { kind: "eagerGrowth" } // Wildwood Kit: can evolve first turn / turn played while Active
  | { kind: "concealmentOfShadow" } // Ancient Lich: opponent takes 1 fewer Prize for Grave KO'd by ex attack
  // triggered
  | { kind: "heaveHoThrow" } // Pit Grapple-Master: when played to evolve, may gust
  | { kind: "deathsRoar" } // Skeletal Dragon: when played to Bench, top 4 → attach a Basic Reagent found
  | { kind: "groundTheStorm" } // Frenzied Strider: when your creature KO'd by attack damage, move a Storm Reagent to Frenzied Strider
  | { kind: "spymastersTip" } // One-Eyed Tom, Alley Alpha: when played to Bench, search deck for a Patron
  | { kind: "dampening" } // Dizzy Pond Duck/Swift River Duck passive: Abilities requiring self-KO can't be used (none in pool yet; gate is live in abilityUsable)
  | { kind: "fallBackAndReload" } // Bombard Shrimp triggered: Active→Bench, attach up to 2 Basic Water from hand
  // Stillfist Sanctuary additions
  | { kind: "evolveDraw"; n: number } // Runemere Journeyman/Archmage of Runemere Arcane Draw (triggered on evolve)
  | { kind: "swirlingDirge" } // Banshee Queen: opponent's new Active Confused when theirs moves to Bench (passive trigger)
  | { kind: "crystalCoat"; n: number } // Crystal Gargoyle: takes n less damage from attacks
  | { kind: "moonlitWing" } // Moon Wisp Matriarch: prevent effects of opponent's Abilities done to it
  | { kind: "pearlDanceSteps" } // Arcane Pearl Boar: on evolve, top 4 → attach Basic Reagent found
  | { kind: "thornPrison" } // Bramble Wraith: on evolve, opponent's Active Confused
  | { kind: "powerOfSalt"; n: number } // Elder Salt Golem: your War attacks +n vs Active
  | { kind: "counterpunch"; counters: number } // Boxer of the Dueling Pit: 3 counters on attacker when damaged by attack
  | { kind: "sandWingbeats" } // Sand Wyrm: on evolve (or KO'd while Active), mill opponent top 2
  | { kind: "brigandsTenacity" } // Brigand Champion: coin flip to survive KO at 10 HP
  // Emberloft (City 3) additions
  | { kind: "fireReading"; n: number } // Cinder Oracle: discard Basic Fire from hand, draw until n
  | { kind: "goldenPhoenixFlame" } // Phoenix Alpha: attach up to 2 Basic Fire from hand to 1 Benched bonded creature
  | { kind: "huntFromTheThermals" } // Flame Falcon: flip a coin, heads discard a random card from opponent's hand
  | { kind: "hearthCall" } // Hearth Imp: first turn only, search up to 3 Mundane ≤100 HP to hand (once per name)
  | { kind: "seekerOfBrightThings" } // Library Night Owl: on evolve, search up to 2 Duelist cards (printed Crystal condition dropped in-game)
  // Thirtieth Celebration additions
  | { kind: "toweringGrowth"; reagent: Family; count: number; hp: number } // Ashenmere Palm Reaper: +250 HP with 6+ Wild attached (passive)
  | { kind: "birdFlapping"; reagent: Family; allies: string[] } // Ash Phoenix/Frost Phoenix/Storm Roc: if the other two birds in play, attach Basic Reagent of type from hand to self
  | { kind: "helixOfMemory" } // Imp Prince Alpha: can use attacks of your Benched creature (passive, pay costs)
  | { kind: "spellOfFainting" } // Lich Alpha: KO'd by attack damage → flip, heads attacker is KO'd (triggered)
  | { kind: "stokeTheInnerFire" } // Greater Dragon: all Reagent on it provides Fire this turn (off with a Special Condition)
  | { kind: "drawOfStores" } // House Cat Matriarch: discard an Reagent from hand, draw up to 3 (choice.count; off with a Special Condition)
  | { kind: "dungeonSenses"; hpAtMost: number; bonus: number } // Spiderfolk Avenger: attacks +40 at ≤60 HP remaining (passive)
  | { kind: "eldersControl" } // Lodestone Elder δ: look at top 4, 1 to hand, rest to bottom (choice.cardId / SEARCH_FAIL)
  | { kind: "tidesReshaped" } // Pearl Sea Wyrm Ascendant: opponent switches your Active↔Bench, then you switch Defending↔their Bench
  | { kind: "spritesPreparation" } // Sprite of Candor: when played to Bench, draw until 7 (triggered)
  | { kind: "flashingBite" } // Greater Gloomwing: when played to Bench, 1 counter on 1 opposing creature (triggered)
  | { kind: "lichsCatastrophe" } // Lich: while Active, opponent's KO'd creature go to the Lost Zone (passive)
  | { kind: "crystalPlumage" } // Silver Roc of the Strait: attaching Basic Fire/Water/Arcane from hand makes it that type until end of turn (passive)
  | { kind: "signalOfTheHunt" } // Clockwork Scythe-Mantis, adapted: attach Basic Wild from hand to it, then gust
  | { kind: "roadOfTheSun" } // Sun Lion: switch Active↔Bench
  | { kind: "intrepidEmbersteelSword" } // Embersteel Blade Wolf: look at top 3, attach Forge found to self, rest to hand, turn ends
  | { kind: "birthOfStars" } // Shrine Elder Ascendant Power: search 2 cards, 1 Legendary Power per game
  | { kind: "lonelyStriderGaze"; n: number } // Forest Strider 06: opponent's Active attacks do n less while this is Active (passive)
  | { kind: "keepToTheHedge" } // Forest Strider 11: prevent damage/effects to it while Benched (passive)
  | { kind: "pearlTideReturn" }; // Pearl Sea Wyrm: when played to Bench, may switch with Active (triggered; choice.count 0 declines)

export interface Ability {
  name: string;
  text: string;
  effect: AbilityEffect;
  kind: "activated" | "passive" | "triggered";
  oncePerName?: boolean; // "You can't use more than 1 [name] Ability each turn"
  asOften?: boolean; // "As often as you like during your turn"
  legendaryDeed?: boolean; // Legendary Power: 1 per game (separate from the GX attack flag)
}

export type AllyEffect =
  | { kind: "discardHandDraw"; n: number }
  | { kind: "shuffleHandDrawPrizes" } // Tamsin, Bard of the Blue Boar-style
  | { kind: "shuffleHandDraw"; n: number; nIfFullPrizes?: number }
  | { kind: "gust" }
  | { kind: "gustAndSwitch" }
  | { kind: "searchCreature"; filter: "any" | "basic" | "evolution" | "noRuleBox"; to: "hand" | "bench"; discardCost?: number }
  | { kind: "searchBasicsBench"; maxHp: number; n: number }
  | { kind: "searchItemOrGear" }
  | { kind: "elixirOfGrowth" }
  | { kind: "switchOwn" }
  | { kind: "healCreature"; n: number }
  | { kind: "recoverFromDiscard"; n: number; mode: "shuffleDeck" | "toHand" }
  | { kind: "reagentFromDiscard"; n: number }
  | { kind: "searchReagent"; n: number; discardCost?: number }
  | { kind: "docksideSeine" } // shuffle up to 3 Tide creature and/or up to 3 Spring Water from discard into deck
  | { kind: "healerAnselmaOfKingsport" } // heal all damage from an Ascended Alpha; return its Reagent to hand
  | { kind: "switchOwnDrawUntil"; n: number } // Ferryman of the Strait
  | { kind: "healAndCure"; n: number } // Bell of the Abbey of Mercy (Stillfist)
  | { kind: "searchTwoFamilies" } // Guildmaster's Lesson (Stillfist): up to 2 creature of different types
  // Thirtieth Celebration Classic Duelists
  | { kind: "harborMistBonus"; discardCost: number } // Mistress of the Harbor, adapted: +20 to your Tide creature's attacks this turn
  | { kind: "shuffleDrawPrizesBoth" }; // N: each player shuffles hand in, draws = own remaining Prizes

export interface CardDef {
  id: string;
  name: string;
  category: Category;
  sub: string; // Basic / Stage 1 / Stage 2 / Sundered / Ascendant / Legend / Legendary Ascendant / Legendary / Item / Patron / Gear / Grounds / Basic Reagent / Special Reagent
  type?: Family;
  types?: Family[]; // dual-type creature (Lodestone Elder δ Storm/Forge, Legend Grave/Arcane); `type` stays the primary
  hp?: number;
  evolvesFrom?: string; // card name
  retreat?: number;
  weakness?: Family;
  weaknesses?: Family[]; // dual Weakness (Legend: War + Arcane)
  resistance?: Family;
  resistances?: Family[];
  prize: number; // 1, 2 (ex/EX/GX/V/Legendary/Legend), 3 (Ascended Alpha/Tag Team/Legendary Ascendant)
  ruleBox?: boolean; // explicit Rule Box (ex/EX/GX/V/Legendary Ascendant/Legendary/Tag Team/Legend yes; Prime/Sundered/Ascendant/Shining/Crystal/SP/δ no). Defaults to prize >= 2.
  copyLimit?: number; // per-printing deck cap below 4 (Radiant Grove Sprite 1, each Legend half 2)
  legendHalf?: "top" | "bottom"; // Legend: both halves Bench together as 1 creature
  legendPartner?: string; // card id of the other Legend half
  inheritsUnder?: boolean; // Sundered / Ascendant: retain the attacks, Abilities, Weakness, Resistance, Retreat of the card under it
  artTier?: ArtTier; // Thirtieth Celebration printing tier; source of truth for pack/exclusion (exactly 93 printings)
  rarity: Rarity;
  attacks: Attack[];
  ability?: Ability;
  abilities?: Ability[]; // additional Abilities beyond `ability`
  crystal?: boolean; // Crystal rule: prevent damage while on the Bench
  allyEffect?: AllyEffect;
  allyText?: string;
  gearEffect?: { hpBonus?: number; damageBonus?: number; damageBonusIfBehind?: number; retreatReduction?: number; focusSash?: boolean };
  groundsEffect?: { kind: "searchBasicBench" | "searchFamilyHand" | "healActive" | "switchTide" | "retreatReductionFamilies"; type?: Family; types?: Family[]; n?: number };
  provides?: Family[]; // ["Mundane"] special, or type; Luminous = all
  reagentText?: string;
  flavor?: string;
  alpha?: boolean;
  legendary?: boolean;
  bondGroup?: string;
  gold?: boolean;
  baseId?: string;
  perPrintingCopyLimit?: boolean;
  evolvesFromIds?: string[];
  setLabel: string; // subset/printing label within the set
  setCode?: "COA" | "CHA"; // COA = Creatures of Aeldermark (base), CHA = Champions of Aeldermark (reserved expansion)
}

const P = (
  id: string, name: string, sub: string, type: Family, hp: number,
  opts: Partial<CardDef> & { attacks: Attack[] },
): CardDef => ({
  id, name, category: "Creature", sub, type, hp,
  retreat: 1, prize: 1, rarity: "Common", setLabel: "Founders' Pool",
  ...opts,
});

const T = (
  id: string, name: string, sub: string, rarity: Rarity,
  allyText: string, allyEffect: AllyEffect, extra?: Partial<CardDef>,
): CardDef => ({
  id, name, category: "Ally", sub, prize: 0, rarity,
  attacks: [], allyText, allyEffect, setLabel: "Founders' Pool", ...extra,
});

const E = (id: string, name: string, type: Family): CardDef => ({
  id, name, category: "Reagent", sub: "Basic Reagent", type, prize: 0,
  rarity: "Common", attacks: [], provides: [type], setLabel: "Founders' Pool",
});

const A = (
  name: string, kind: Ability["kind"], text: string, effect: AbilityEffect,
  extra?: Partial<Ability>,
): Ability => ({ name, kind, text, effect, ...extra });

// Thirtieth Celebration tier/rarity shorthands (artTier is the contract).
const M_IR = { artTier: "Illustrated", rarity: "Illustrated Rare" } as const;
const M_SIR = { artTier: "Special Illustrated", rarity: "Special Illustrated Rare" } as const;
const M_FUR = { artTier: "Visionary", rarity: "Visionary Rare" } as const;
const M_CLASSIC = { artTier: "Heritage", rarity: "Heritage Collection" } as const;
const M_CELEB = { artTier: "Celebration", rarity: "Celebration Rare" } as const;
const M_RGB = { artTier: "Prism", rarity: "Prism Rare" } as const;

export const CARDS: CardDef[] = [
  // ---------- War starter line (Ascension Rising) ----------
  P("aelder-0001", "Knight Errant", "Basic", "War", 80, {
    weakness: "Arcane", retreat: 2, setLabel: "Ascension Rising 76",
    attacks: [
      { name: "Accelerating Stab", cost: ["War"], damage: 30, text: "During your next turn, this creature can't use Accelerating Stab.", effects: [{ kind: "cannotUseNextTurn" }] },
    ],
  }),
  P("aelder-0002", "Ser of Courage", "Stage 1", "War", 340, {
    evolvesFrom: "Knight Errant", retreat: 2, weakness: "Arcane", prize: 3, rarity: "Ultra Rare", setLabel: "Ascension Rising 77",
    // No Ability on the real card — attack-only, as printed.
    attacks: [
      { name: "Aura Jab", cost: ["War"], damage: 130, text: "Attach up to 3 Redmoss Tonic cards from your discard pile to your Benched creature in any way you like.", effects: [{ kind: "attachFromDiscardBench", reagent: "War", n: 3 }] },
      { name: "Ascended Brave", cost: ["War", "War"], damage: 270, text: "During your next turn, this creature can't use Ascended Brave.", effects: [{ kind: "cannotUseNextTurn" }] },
    ],
  }),
  // Fists of the Current preview (English set expected Feb 2027): the first
  // Z Ascension Rising card. Stats/Ability/attack match the revealed
  // 058/080 printing; text paraphrased. Sources in DATA-PLAN.md.
  P("aelder-0003", "Ser of Courage, Forge-Blessed", "Stage 1", "Forge", 330, {
    evolvesFrom: "Knight Errant", retreat: 2, weakness: "Ember", resistance: "Wild",
    prize: 3, rarity: "Ultra Rare", setLabel: "Fists of the Current 058 · Preview",
    ability: {
      name: "Aura Seeker", kind: "activated",
      text: "Once during your turn, if this creature is in the Active Spot, you may search your deck for a Patron card, reveal it, and put it into your hand. Then, shuffle your deck.",
      effect: { kind: "seekerOfCourage" },
    },
    attacks: [{
      name: "Dancing Fist", cost: ["Forge", "Forge"], damage: 120, damageLabel: "120+",
      text: "If your opponent's Active creature is a Alpha creature, this attack does 120 more damage.",
      effects: [{ kind: "bonusVsAlpha", n: 120 }],
    }],
  }),
  P("aelder-0004", "Pit Grappler", "Basic", "War", 80, {
    weakness: "Arcane", retreat: 2, setLabel: "Ascension Rising 72",
    attacks: [
      { name: "Corkscrew Punch", cost: ["War"], damage: 10, text: "" },
      { name: "Confront", cost: ["War", "War"], damage: 30, text: "" },
    ],
  }),
  P("aelder-0005", "Pit Grapple-Master", "Stage 1", "War", 150, {
    evolvesFrom: "Pit Grappler", retreat: 3, weakness: "Arcane", rarity: "Uncommon", setLabel: "Ascension Rising 73",
    ability: {
      name: "Heave-Ho Catcher", kind: "triggered",
      text: "Once during your turn, when you play this creature from your hand to evolve 1 of your creature, you may switch in 1 of your opponent's Benched creature to the Active Spot.",
      effect: { kind: "heaveHoThrow" },
    },
    attacks: [
      { name: "Wild Press", cost: ["War", "War", "War"], damage: 210, text: "This creature also does 70 damage to itself.", effects: [{ kind: "recoil", n: 70 }] },
    ],
  }),
  P("aelder-0006", "Waystone Idol", "Basic", "War", 110, {
    weakness: "Wild", retreat: 1, setLabel: "Ascension Rising 74",
    ability: {
      name: "Lunar Cycle", kind: "activated", oncePerName: true,
      text: "Once during your turn, if Sunstone Idol is in play, you may discard a Redmoss Tonic card from your hand in order to draw 3 cards. You can't use more than 1 Lunar Cycle Ability each turn.",
      effect: { kind: "cycleOfTheMoon" },
    },
    attacks: [{ name: "Power Gem", cost: ["War", "War"], damage: 50, text: "" }],
  }),
  P("aelder-0007", "Sunstone Idol", "Basic", "War", 110, {
    weakness: "Wild", retreat: 1, setLabel: "Ascension Rising 75",
    attacks: [{
      name: "Cosmic Beam", cost: ["War"], damage: 70, ignoreWeakResist: true,
      text: "If you don't have Waystone Idol on your Bench, this attack does nothing. This attack's damage isn't affected by Weakness or Resistance.",
      effects: [{ kind: "requiresAllyBench", name: "Waystone Idol" }],
    }],
  }),
  P("aelder-0008", "Stonewood Mimic", "Basic", "War", 110, {
    weakness: "Wild", retreat: 2, rarity: "Uncommon", setLabel: "Starlight Radiance 74",
    ability: {
      name: "Vamoose", kind: "passive",
      text: "If this creature has any damage counters on it, it has no Retreat Cost.",
      effect: { kind: "scamperOff" },
    },
    attacks: [
      { name: "Double-Edge", cost: ["War", "War"], damage: 90, text: "This creature also does 30 damage to itself.", effects: [{ kind: "recoil", n: 30 }] },
    ],
  }),
  // ID kept stable for saves; aligned to Standing-Stone Warden (Ascension Rising 81).
  P("aelder-0009", "Standing-Stone Warden", "Basic", "War", 130, {
    weakness: "Wild", retreat: 3, rarity: "Rare", setLabel: "Ascension Rising 81",
    attacks: [
      { name: "Stony Kick", cost: ["War"], damage: 20, text: "This attack also does 20 damage to 1 of your opponent's Benched creature.", effects: [{ kind: "benchDamage", n: 20 }] },
      { name: "Boundless Power", cost: ["War", "War", "Mundane"], damage: 140, text: "During your next turn, this creature can't use attacks.", effects: [{ kind: "cannotAttackNextTurn" }] },
    ],
  }),

  // ---------- Arcane starter line ----------
  P("aelder-0010", "Pixie Sprite", "Basic", "Arcane", 70, {
    weakness: "Grave", resistance: "War", retreat: 1, setLabel: "Ascension Rising 58",
    attacks: [
      { name: "Collect", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Draw a card.", effects: [{ kind: "draw", n: 1 }] },
      { name: "Headbutt", cost: ["Arcane"], damage: 10, text: "" },
    ],
  }),
  P("aelder-0011", "Pixie Handmaiden", "Stage 1", "Arcane", 80, {
    evolvesFrom: "Pixie Sprite", weakness: "Forge", retreat: 2, rarity: "Uncommon", setLabel: "Tempest of Silver 68",
    ability: {
      name: "Refinement", kind: "activated",
      text: "You must discard a card from your hand in order to use this Ability. Once during your turn, you may draw 2 cards.",
      effect: { kind: "discardDraw", discard: 1, draw: 2 },
    },
    attacks: [{ name: "Slap", cost: ["Arcane", "Mundane"], damage: 30, text: "" }],
  }),
  P("aelder-0012", "Pixie Queen", "Stage 2", "Arcane", 360, {
    evolvesFrom: "Pixie Handmaiden", retreat: 2, weakness: "Grave", resistance: "War", prize: 3, rarity: "Ultra Rare", setLabel: "Ascension Rising 60",
    // No Ability on the real card — attack-only, as printed.
    attacks: [
      { name: "Overflowing Wishes", cost: ["Arcane"], damage: 0, damageLabel: "—", text: "For each of your Benched creature, search your deck for a Nightshade card and attach it to that creature. Then, shuffle your deck.", effects: [{ kind: "attachFromDeckEachBench", reagent: "Arcane" }] },
      { name: "Ascended Symphonia", cost: ["Arcane"], damage: 0, damageLabel: "50×", text: "This attack does 50 damage for each Arcane Reagent attached to all of your creature.", effects: [{ kind: "scaleReagentInPlay", reagent: "Arcane", per: 50 }] },
    ],
  }),
  P("aelder-0013", "Pixie Courtier", "Stage 2", "Arcane", 310, {
    evolvesFrom: "Pixie Handmaiden", retreat: 2, weakness: "Grave", resistance: "War", prize: 2, rarity: "Ultra Rare", setLabel: "Crimson and Amethyst 86",
    ability: {
      name: "Arcane Embrace", kind: "activated", asOften: true,
      text: "As often as you like during your turn, you may attach a Nightshade card from your discard pile to 1 of your Arcane creature. If you do, put 2 damage counters on that creature. (You can't use this Ability on a creature that would be Knocked Out.)",
      effect: { kind: "embraceOfTheCourt" },
    },
    attacks: [{ name: "Miracle Force", cost: ["Arcane", "Arcane", "Mundane"], damage: 190, text: "This creature recovers from all Special Conditions.", effects: [{ kind: "cureSelf" }] }],
  }),
  P("aelder-0014", "Nightshade Monkey", "Basic", "Arcane", 110, {
    weakness: "Grave", resistance: "War", retreat: 1, rarity: "Rare", setLabel: "Masquerade at Dusk 95",
    ability: {
      name: "Adrena-Brain", kind: "activated",
      text: "Once during your turn, if this creature has any Grave Reagent attached, you may move up to 3 damage counters from 1 of your creature to 1 of your opponent's creature.",
      effect: { kind: "moveDamage", max: 3 },
    },
    attacks: [{ name: "Mind Bend", cost: ["Arcane", "Mundane"], damage: 60, text: "Your opponent's Active creature is now Confused.", effects: [{ kind: "status", status: "Confused" }] }],
  }),
  P("aelder-0015", "Drifting Soul", "Basic", "Arcane", 70, {
    weakness: "Grave", resistance: "War", retreat: 1, setLabel: "Crown of Stars 60",
    attacks: [{ name: "Expand", cost: ["Arcane"], damage: 10, text: "During your opponent's next turn, this creature takes 10 less damage from attacks.", effects: [{ kind: "shieldNextTurn", n: 10 }] }],
  }),
  P("aelder-0016", "Soul Barge", "Stage 1", "Arcane", 130, {
    evolvesFrom: "Drifting Soul", weakness: "Grave", resistance: "War", retreat: 2, rarity: "Uncommon", setLabel: "Crown of Stars 61",
    attacks: [{
      name: "Everyone Explode Now", cost: ["Arcane"], damage: 0, damageLabel: "50×",
      text: "This attack does 50 damage for each of your Drifting Soul and Soul Barge in play. This attack also does 30 damage to each of your Drifting Soul and Soul Barge.",
      effects: [
        { kind: "scalePerNamedInPlay", names: ["Drifting Soul", "Soul Barge"], per: 50 },
        { kind: "damageEachNamedOwn", names: ["Drifting Soul", "Soul Barge"], n: 30 },
      ],
    }],
  }),
  P("aelder-0017", "Strider-Shrouded Imp", "Basic", "Arcane", 70, {
    weakness: "Forge", retreat: 1, rarity: "Rare", setLabel: "Evolved Realms 97",
    ability: {
      name: "Safeguard", kind: "passive",
      text: "Prevent all damage done to this creature by attacks from your opponent's Alpha creature and creature V.",
      effect: { kind: "preventAlphaDamage" },
    },
    attacks: [{ name: "Ghost Eye", cost: ["Arcane", "Mundane"], damage: 0, damageLabel: "—", text: "Put 7 damage counters on your opponent's Active creature.", effects: [{ kind: "countersActive", n: 7 }] }],
  }),

  // ---------- Fire starter line (Wyrmfire Phantoms / Delta Sovereignty) ----------
  P("aelder-0018", "Drake", "Basic", "Ember", 80, {
    weakness: "Tide", retreat: 2, setLabel: "Wyrmfire Phantoms 11",
    ability: {
      name: "Agile", kind: "passive",
      text: "If this creature has no Reagent attached, it has no Retreat Cost.",
      effect: { kind: "lightfoot" },
    },
    attacks: [{ name: "Live Coal", cost: ["Ember"], damage: 20, text: "" }],
  }),
  P("aelder-0019", "Dragon", "Stage 1", "Ember", 110, {
    evolvesFrom: "Drake", weakness: "Tide", retreat: 2, rarity: "Uncommon", setLabel: "Wyrmfire Phantoms 12",
    attacks: [{ name: "Steady Firebreathing", cost: ["Ember"], damage: 40, text: "" }],
  }),
  P("aelder-0020", "White Wyrm", "Stage 2", "Ember", 360, {
    evolvesFrom: "Dragon", retreat: 2, weakness: "Tide", prize: 3, rarity: "Ultra Rare", setLabel: "Wyrmfire Phantoms 13",
    // No Ability on the real card — attack-only, as printed.
    attacks: [
      { name: "Inferno X", cost: ["Ember", "Ember"], damage: 0, damageLabel: "90×", text: "Discard any amount of Ember Reagent from among your creature, and this attack does 90 damage for each card you discarded in this way.", effects: [{ kind: "discardReagentForDamage", reagent: "Ember", per: 90 }] },
    ],
  }),
  P("aelder-0021", "Ancient Wyrm", "Stage 2", "Ember", 360, {
    evolvesFrom: "Dragon", retreat: 1, weakness: "Tide", prize: 3, rarity: "Ultra Rare", setLabel: "Heroes Ascendant 22",
    // No Ability on the real card — attack-only, as printed.
    attacks: [
      { name: "Explosion Y", cost: ["Ember", "Ember", "Mundane"], damage: 0, damageLabel: "280", text: "Discard 3 Reagent from this creature, and this attack does 280 damage to 1 of your opponent's creature. (Don't apply Weakness and Resistance for Benched creature.)", effects: [{ kind: "damageAnyOpponent", n: 280, applyWeakResist: true }, { kind: "discardReagentSelf", n: 3 }] },
    ],
  }),
  P("aelder-0022", "Phoenix Dancer Alpha", "Basic", "Ember", 190, {
    weakness: "Tide", retreat: 1, prize: 2, rarity: "Ultra Rare", setLabel: "Wyrmfire Phantoms 18",
    ability: {
      name: "Excited Turbo", kind: "activated", asOften: true,
      text: "As often as you like during your turn, if you have any Fire Ascension Rising Alpha creature in play, you may attach a Brimstone Ash card from your hand to 1 of your Benched Ember creature.",
      effect: { kind: "fanTheAscension" },
    },
    attacks: [{ name: "Fire Wing", cost: ["Ember", "Ember", "Mundane"], damage: 110, text: "" }],
  }),
  P("aelder-0023", "Steam Beast of the Emberdeep", "Basic", "Ember", 130, {
    weakness: "Tide", retreat: 2, rarity: "Rare", setLabel: "Ascension Rising 25",
    attacks: [
      { name: "Singe", cost: ["Ember"], damage: 0, damageLabel: "—", text: "Your opponent's Active creature is now Burned.", effects: [{ kind: "status", status: "Burned" }] },
      { name: "Backfire", cost: ["Ember", "Ember", "Mundane"], damage: 130, text: "Put 2 Ember Reagent attached to this creature into your hand.", effects: [{ kind: "returnReagentToHand", reagent: "Ember", n: 2 }] },
    ],
  }),
  P("aelder-0024", "Lava Lizard", "Basic", "Ember", 90, {
    weakness: "Tide", retreat: 2, setLabel: "Delta Sovereignty 20",
    attacks: [
      { name: "Gather Strength", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 Basic Reagent cards, reveal them, and put them into your hand. Then, shuffle your deck.", effects: [{ kind: "searchReagentToHand", n: 2 }] },
      { name: "Combustion", cost: ["Ember", "Mundane"], damage: 30, text: "" },
    ],
  }),
  P("aelder-0025", "Magma Elemental", "Stage 1", "Ember", 140, {
    evolvesFrom: "Lava Lizard", weakness: "Tide", retreat: 3, rarity: "Uncommon", setLabel: "Delta Sovereignty 21",
    ability: {
      name: "Buddy Boost", kind: "activated",
      text: "Once during your turn, you may use this Ability. Attach a Brimstone Ash card, a Storm Pearl card, or 1 of each from your hand to your Storm Ogre Elder and Magma Elemental in any way you like.",
      effect: { kind: "forgeKinTithe" },
    },
    attacks: [{ name: "Heat Crash", cost: ["Ember", "Ember", "Mundane"], damage: 80, text: "" }],
  }),
  P("aelder-0026", "Storm Ogre", "Basic", "Storm", 90, {
    weakness: "War", retreat: 2, setLabel: "Delta Sovereignty 30",
    attacks: [
      { name: "Call for Family", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 Basic creature and put them onto your Bench. Then, shuffle your deck.", effects: [{ kind: "searchBenchBasics", n: 2 }] },
      { name: "Headbutt", cost: ["Storm", "Storm", "Mundane"], damage: 60, text: "" },
    ],
  }),
  // ID kept stable for saves; aligned to Storm Ogre Elder (Delta Sovereignty 31), Magma Elemental's Buddy Boost partner.
  P("aelder-0027", "Storm Ogre Elder", "Stage 1", "Storm", 140, {
    evolvesFrom: "Storm Ogre", weakness: "War", retreat: 3, rarity: "Rare", setLabel: "Delta Sovereignty 31",
    attacks: [
      { name: "Body Slam", cost: ["Mundane", "Mundane"], damage: 30, text: "Flip a coin. If heads, your opponent's Active creature is now Paralyzed.", effects: [{ kind: "statusCoin", status: "Paralyzed" }] },
      { name: "Voltaic Hammer", cost: ["Storm", "Storm", "Mundane", "Mundane"], damage: 0, damageLabel: "60×", text: "Discard any amount of Basic Reagent from this creature, and this attack does 60 damage for each card you discarded in this way.", effects: [{ kind: "discardSelfReagentForDamage", per: 60 }] },
    ],
  }),

  // ---------- Wild club (member) ----------
  P("aelder-0028", "Corpser Sprout", "Basic", "Wild", 80, {
    weakness: "Ember", retreat: 2, setLabel: "Ascension Rising 1",
    attacks: [{ name: "Bind Down", cost: ["Wild"], damage: 10, text: "During your opponent's next turn, the Defending creature can't retreat.", effects: [{ kind: "cantRetreatNextTurn" }] }],
  }),
  P("aelder-0029", "Corpser", "Stage 1", "Wild", 110, {
    evolvesFrom: "Corpser Sprout", weakness: "Ember", retreat: 3, rarity: "Uncommon", setLabel: "Ascension Rising 2",
    attacks: [{ name: "Razor Leaf", cost: ["Wild", "Wild"], damage: 60, text: "" }],
  }),
  P("aelder-0030", "Elder Reaper", "Stage 2", "Wild", 380, {
    evolvesFrom: "Corpser", retreat: 4, weakness: "Ember", prize: 3, rarity: "Ultra Rare", setLabel: "Ascension Rising 3",
    ability: {
      name: "Solar Transfer", kind: "activated", asOften: true,
      text: "As often as you like during your turn, you may move a Mandrake Root from 1 of your creature to another of your creature.",
      effect: { kind: "sapflow" },
    },
    attacks: [{ name: "Jungle Dump", cost: ["Wild", "Wild", "Wild", "Wild"], damage: 240, text: "Heal 30 damage from this creature.", effects: [{ kind: "healSelf", n: 30 }] }],
  }),
  P("aelder-0031", "Grove Warden Alpha", "Basic", "Wild", 210, {
    weakness: "Ember", retreat: 1, prize: 2, rarity: "Ultra Rare", crystal: true, setLabel: "Masquerade at Dusk 25",
    ability: {
      name: "Teal Dance", kind: "activated",
      text: "Once during your turn, you may attach a Mandrake Root card from your hand to this creature. If you attached Reagent to a creature in this way, draw a card.",
      effect: { kind: "danceOfTheGrove" },
    },
    attacks: [{
      name: "Myriad Leaf Shower", cost: ["Wild", "Wild", "Wild"], damage: 30, damageLabel: "30+",
      text: "This attack does 30 more damage for each Reagent attached to both Active creature.",
      effects: [{ kind: "bonusPerActiveReagent", per: 30 }],
    }],
  }),
  P("aelder-0032", "Grove Sprite", "Basic", "Wild", 80, {
    weakness: "Ember", retreat: 1, rarity: "Rare", setLabel: "Fated Rivals 10",
    ability: {
      name: "Flower Curtain", kind: "passive",
      text: "Prevent all damage done to your Benched creature that don't have a Rule Box by attacks from your opponent's creature.",
      effect: { kind: "petalWard" },
    },
    attacks: [{ name: "Smash Kick", cost: ["Mundane", "Mundane"], damage: 30, text: "" }],
  }),
  P("aelder-0033", "Old Groveback", "Basic", "Wild", 110, {
    weakness: "Ember", retreat: 1, rarity: "Uncommon", setLabel: "The Brilliant Sky 5",
    ability: {
      name: "Curative Bower", kind: "passive",
      text: "Your creature that have any Wild Reagent attached can't be Confused, and recover from being Confused.",
      effect: { kind: "bowerOfClarity" },
    },
    attacks: [{ name: "Slicing Blade", cost: ["Wild", "Wild", "Mundane"], damage: 100, text: "" }],
  }),
  P("aelder-0034", "Leafmane", "Stage 1", "Wild", 120, {
    evolvesFrom: "Wildwood Kit", weakness: "Ember", retreat: 1, rarity: "Rare", setLabel: "Masquerade at Dusk 11",
    attacks: [
      { name: "Leaflet Blessings", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Attach a Mandrake Root card from your hand to 1 of your Benched creature. If you do, heal all damage from that creature.", effects: [{ kind: "attachWildHealBench" }] },
      { name: "Solar Beam", cost: ["Wild", "Mundane"], damage: 70, text: "" },
    ],
  }),

  // ---------- Master deck ----------
  // ID kept stable for saves; aligned to Plague Pheasant Alpha (The Shrouded Tale 38).
  P("aelder-0035", "Plague Pheasant Alpha", "Basic", "Grave", 210, {
    weakness: "War", retreat: 1, prize: 2, rarity: "Ultra Rare", setLabel: "The Shrouded Tale 38",
    ability: {
      name: "Flip the Script", kind: "activated", oncePerName: true,
      text: "Once during your turn, if any of your creature were Knocked Out during your opponent's last turn, you may draw 3 cards. You can't use more than 1 Flip the Script Ability each turn.",
      effect: { kind: "turnTheTale" },
    },
    attacks: [{ name: "Cruel Arrow", cost: ["Mundane", "Mundane", "Mundane"], damage: 0, damageLabel: "—", text: "This attack does 100 damage to 1 of your opponent's creature.", effects: [{ kind: "damageAnyOpponent", n: 100 }] }],
  }),
  P("aelder-0036", "Skeletal Dragon", "Basic", "Mundane", 280, {
    retreat: 2, weakness: "Storm", resistance: "War", prize: 3, rarity: "Ultra Rare", setLabel: "Delta Sovereignty 84",
    ability: {
      name: "Ruler's Roar", kind: "triggered",
      text: "Once during your turn, when you play this creature from your hand onto your Bench, you may look at the top 4 cards of your deck and attach a Basic Reagent card you find there to this creature. Shuffle the other cards and put them on the bottom of your deck.",
      effect: { kind: "deathsRoar" },
    },
    attacks: [{
      name: "Storm Emerald", cost: ["Ember", "Storm", "Mundane"], damage: 0, damageLabel: "50×",
      text: "This attack does 50 damage for each Ember Reagent and each Storm Reagent attached to all of your creature.",
      effects: [{ kind: "scaleReagentFamiliesInPlay", reagents: ["Ember", "Storm"], per: 50 }],
    }],
  }),
  P("aelder-0037", "Scarlet Sky Wyrm Alpha", "Basic", "Arcane", 210, {
    weakness: "Grave", resistance: "War", retreat: 2, prize: 2, rarity: "Ultra Rare", setLabel: "Storm Surge 76",
    ability: {
      name: "Skyliner", kind: "passive",
      text: "Your Basic creature in play have no Retreat Cost.",
      effect: { kind: "freeRetreatBasics" },
    },
    attacks: [{ name: "Eon Blade", cost: ["Arcane", "Arcane", "Mundane"], damage: 200, text: "During your next turn, this creature can't attack.", effects: [{ kind: "cannotAttackNextTurn" }] }],
  }),
  P("aelder-0038", "Cave Burrower", "Basic", "Mundane", 60, {
    weakness: "War", retreat: 0, setLabel: "Forces of Time 128",
    attacks: [
      { name: "Gnaw", cost: ["Mundane"], damage: 10, text: "" },
      { name: "Dig", cost: ["Mundane", "Mundane"], damage: 30, text: "Flip a coin. If heads, during your opponent's next turn, prevent all damage from and effects of attacks done to this creature.", effects: [{ kind: "preventNextTurn" }] },
    ],
  }),
  P("aelder-0039", "Deep Cave Burrower", "Stage 1", "Mundane", 140, {
    evolvesFrom: "Cave Burrower", weakness: "War", retreat: 3, rarity: "Rare", setLabel: "Forces of Time 129",
    ability: {
      name: "Run Away Draw", kind: "activated",
      text: "Once during your turn, you may draw 3 cards. If you drew any cards in this way, shuffle this creature and all attached cards into your deck.",
      effect: { kind: "burrowAway", n: 3 },
    },
    attacks: [{ name: "Land Crush", cost: ["Mundane", "Mundane", "Mundane"], damage: 90, text: "" }],
  }),
  P("aelder-0040", "Harpy Fledgling", "Basic", "Mundane", 60, {
    weakness: "Storm", resistance: "War", retreat: 1, setLabel: "Blackglass Flames 162",
    attacks: [{ name: "Gust", cost: ["Mundane"], damage: 20, text: "" }],
  }),
  P("aelder-0041", "Harpy", "Stage 1", "Mundane", 90, {
    evolvesFrom: "Harpy Fledgling", weakness: "Storm", resistance: "War", retreat: 1, rarity: "Uncommon", setLabel: "Blackglass Flames 163",
    attacks: [{ name: "Wing Attack", cost: ["Mundane", "Mundane"], damage: 40, text: "" }],
  }),
  P("aelder-0042", "Harpy Queen", "Stage 2", "Mundane", 280, {
    evolvesFrom: "Harpy", weakness: "Storm", resistance: "War", retreat: 0, prize: 2, rarity: "Ultra Rare", setLabel: "Blackglass Flames 164",
    ability: {
      name: "Quick Search", kind: "activated", oncePerName: true,
      text: "Once during your turn, you may search your deck for a card and put it into your hand. Then, shuffle your deck. You can't use more than 1 Quick Search Ability each turn.",
      effect: { kind: "keenSearch" },
    },
    attacks: [{ name: "Blustery Wind", cost: ["Mundane", "Mundane"], damage: 120, text: "You may discard a Grounds in play.", effects: [{ kind: "discardGrounds" }] }],
  }),

  // ---------- Booster extras ----------
  P("aelder-0043", "Forest Strider", "Basic", "Storm", 70, {
    weakness: "War", retreat: 1, setLabel: "Forces of Time 51",
    attacks: [{ name: "Random Spark", cost: ["Storm"], damage: 0, damageLabel: "—", text: "This attack does 10 damage to 1 of your opponent's creature.", effects: [{ kind: "damageAnyOpponent", n: 10 }] }],
  }),
  P("aelder-0044", "Frenzied Strider", "Stage 1", "Storm", 120, {
    evolvesFrom: "Forest Strider", weakness: "War", retreat: 1, rarity: "Rare", setLabel: "The First Bestiary 26",
    ability: {
      name: "Electrical Grounding", kind: "triggered",
      text: "When 1 of your creature is Knocked Out by damage from an attack from your opponent's creature, you may move a Storm Reagent from that creature to this creature.",
      effect: { kind: "groundTheStorm" },
    },
    attacks: [{ name: "Thunder", cost: ["Storm", "Storm", "Mundane"], damage: 180, text: "This creature also does 50 damage to itself.", effects: [{ kind: "recoil", n: 50 }] }],
  }),
  P("aelder-0045", "Wildwood Kit", "Basic", "Mundane", 50, {
    weakness: "War", retreat: 1, setLabel: "Prismatic Ascensions 74",
    ability: {
      name: "Boosted Evolution", kind: "passive",
      text: "As long as this creature is in the Active Spot, it can evolve during your first turn or the turn you play it.",
      effect: { kind: "eagerGrowth" },
    },
    attacks: [{ name: "Reckless Charge", cost: ["Mundane", "Mundane"], damage: 30, text: "This creature also does 10 damage to itself.", effects: [{ kind: "recoil", n: 10 }] }],
  }),
  P("aelder-0046", "Hell Hound", "Stage 1", "Grave", 280, {
    evolvesFrom: "Wildwood Kit", weakness: "Wild", retreat: 2, prize: 2, rarity: "Ultra Rare", crystal: true, setLabel: "Prismatic Ascensions 60",
    attacks: [
      { name: "Moon Mirage", cost: ["Grave", "Mundane", "Mundane"], damage: 160, text: "Your opponent's Active creature is now Confused.", effects: [{ kind: "status", status: "Confused" }] },
      { name: "Onyx", cost: ["Storm", "Arcane", "Grave"], damage: 0, damageLabel: "—", text: "Discard all Reagent from this creature, and take a Prize card.", effects: [{ kind: "discardReagentSelf", n: 99 }, { kind: "takePrize" }] },
    ],
  }),
  P("aelder-0047", "Shade", "Basic", "Grave", 70, {
    weakness: "War", retreat: 1, setLabel: "Wyrmfire Phantoms 54",
    attacks: [{ name: "Petty Grudge", cost: ["Grave"], damage: 10, text: "" }],
  }),
  P("aelder-0048", "Wraith", "Stage 1", "Grave", 100, {
    evolvesFrom: "Shade", weakness: "War", retreat: 1, rarity: "Uncommon", setLabel: "Wyrmfire Phantoms 55",
    attacks: [{ name: "Spooky Shot", cost: ["Grave"], damage: 40, text: "" }],
  }),
  P("aelder-0049", "Ancient Lich", "Stage 2", "Grave", 350, {
    evolvesFrom: "Wraith", weakness: "War", retreat: 2, prize: 3, rarity: "Ultra Rare", setLabel: "Wyrmfire Phantoms 56",
    ability: {
      name: "Shadowy Concealment", kind: "passive",
      text: "If any of your Grave creature are Knocked Out by damage from an attack from your opponent's Alpha creature, that player takes 1 fewer Prize card. (This effect doesn't stack.)",
      effect: { kind: "concealmentOfShadow" },
    },
    attacks: [
      { name: "Void Gale", cost: ["Grave", "Grave"], damage: 230, text: "Move an Reagent from this creature to 1 of your Benched creature.", effects: [{ kind: "moveReagentSelfToBench" }] },
    ],
  }),
  // IDs kept stable for saves; aligned to the Chaos Unbound line that
  // evolves into Serpentfolk Matriarch (League Battle Deck printings).
  P("aelder-0050", "Lizardman Scout", "Basic", "Tide", 70, {
    weakness: "Storm", retreat: 1, setLabel: "Chaos Unbound 20",
    attacks: [
      { name: "Collect", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Draw a card.", effects: [{ kind: "draw", n: 1 }] },
      { name: "Water Gun", cost: ["Tide"], damage: 10, text: "" },
    ],
  }),
  P("aelder-0051", "Lizardman Warrior", "Stage 1", "Tide", 100, {
    evolvesFrom: "Lizardman Scout", weakness: "Storm", retreat: 1, setLabel: "Chaos Unbound 21",
    attacks: [
      { name: "Summoning Jutsu", cost: ["Tide"], damage: 0, damageLabel: "—", text: "Search your deck for up to 3 creature, reveal them, and put them into your hand. Then, shuffle your deck.", effects: [{ kind: "searchCreatureToHand", n: 3 }] },
      { name: "Aqua Edge", cost: ["Tide", "Tide"], damage: 50, text: "" },
    ],
  }),
  P("aelder-0052", "Serpentfolk Matriarch", "Stage 2", "Tide", 350, {
    evolvesFrom: "Lizardman Warrior", weakness: "Storm", retreat: 1, prize: 3, rarity: "Ultra Rare", setLabel: "Chaos Unbound 22",
    ability: {
      name: "Mortal Shuriken", kind: "activated",
      text: "Once during your turn, if this creature is in the Active Spot, you may discard a Spring Water card from your hand in order to use this Ability. Place 6 damage counters on 1 of your opponent's creature.",
      effect: { kind: "mortalThrowingStar" },
    },
    attacks: [{
      name: "Ninja Spinner", cost: ["Tide", "Tide"], damage: 120, damageLabel: "120+",
      text: "You may put a Tide Reagent attached to this creature into your hand. If you do, this attack does 80 more damage.",
      effects: [{ kind: "returnReagentForBonus", reagent: "Tide", bonus: 80 }],
    }],
  }),
  P("aelder-0053", "Lesser Gazer", "Basic", "Tide", 70, {
    weakness: "Storm", retreat: 1, setLabel: "The Perfected Order 20",
    attacks: [{ name: "Water Gun", cost: ["Tide"], damage: 20, text: "" }],
  }),
  P("aelder-0054", "Ascended Gazer", "Stage 1", "Tide", 330, {
    evolvesFrom: "Lesser Gazer", weakness: "Storm", retreat: 2, prize: 3, rarity: "Ultra Rare", setLabel: "The Perfected Order 21",
    // No Ability on the real card — attack-only, as printed.
    attacks: [
      { name: "Jetting Blow", cost: ["Tide"], damage: 120, text: "This attack also does 50 damage to 1 of your opponent's Benched creature.", effects: [{ kind: "benchDamage", n: 50 }] },
      { name: "Nebula Beam", cost: ["Mundane", "Mundane", "Mundane"], damage: 210, ignoreWeakResist: true, ignoreEffects: true, text: "This attack's damage isn't affected by Weakness or Resistance, or by any effects on your opponent's Active creature." },
    ],
  }),
  P("aelder-0055", "Tide Ray", "Basic", "Tide", 110, {
    weakness: "Storm", retreat: 1, setLabel: "Ascension Rising 32",
    attacks: [
      { name: "Call for Family", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 Basic creature and put them onto your Bench. Then, shuffle your deck.", effects: [{ kind: "searchBenchBasics", n: 2 }] },
      { name: "Waterfall", cost: ["Tide", "Mundane"], damage: 50, text: "" },
    ],
  }),
  P("aelder-0056", "One-Eyed Tom, Alley Alpha", "Basic", "Mundane", 170, {
    weakness: "War", retreat: 1, prize: 2, rarity: "Ultra Rare", setLabel: "The Perfected Order 62",
    ability: {
      name: "Last-Ditch Catch", kind: "triggered", oncePerName: true,
      text: "Once during your turn, when you play this creature from your hand onto your Bench, you may search your deck for a Patron card, reveal it, and put it into your hand. Then, shuffle your deck.",
      effect: { kind: "spymastersTip" },
    },
    attacks: [{
      name: "Tuck Tail", cost: ["Mundane", "Mundane", "Mundane"], damage: 60,
      text: "Put this creature and all attached cards into your hand.",
      effects: [{ kind: "returnSelfToHand" }],
    }],
  }),
  P("aelder-0057", "Lizardman Shaman Alpha", "Stage 2", "War", 310, {
    evolvesFrom: "Lizardman Warrior", weakness: "Arcane", retreat: 1, prize: 2, rarity: "Ultra Rare", crystal: true, setLabel: "Masquerade at Dusk 106",
    attacks: [
      { name: "Shinobi Blade", cost: ["Tide"], damage: 170, text: "You may search your deck for a card and put it into your hand. Then, shuffle your deck.", effects: [{ kind: "searchAnyCard", optional: true }] },
      { name: "Mirage Barrage", cost: ["Tide", "Mundane", "Mundane"], damage: 0, damageLabel: "—", text: "Discard 2 Reagent from this creature. This attack does 120 damage to 2 of your opponent's creature.", effects: [{ kind: "discardReagentSelf", n: 2 }, { kind: "damageTwoOpponent", n: 120 }] },
    ],
  }),
  P("aelder-0058", "Bone Squire", "Basic", "Dragon", 70, {
    retreat: 1, setLabel: "Masquerade at Dusk 128",
    attacks: [
      { name: "Petty Grudge", cost: ["Arcane"], damage: 10, text: "" },
      { name: "Bite", cost: ["Ember", "Arcane"], damage: 40, text: "" },
    ],
  }),
  P("aelder-0059", "Bone Knight", "Stage 1", "Dragon", 90, {
    evolvesFrom: "Bone Squire", retreat: 1, rarity: "Uncommon", setLabel: "Masquerade at Dusk 129",
    ability: {
      name: "Recon Directive", kind: "activated",
      text: "Once during your turn, you may look at the top 2 cards of your deck, put 1 of them into your hand, and put the other card on the bottom of your deck.",
      effect: { kind: "knightsReconnaissance" },
    },
    attacks: [{ name: "Dragon Headbutt", cost: ["Ember", "Arcane"], damage: 70, text: "" }],
  }),
  P("aelder-0060", "Skeletal Knight Commander", "Stage 2", "Dragon", 320, {
    evolvesFrom: "Bone Knight", retreat: 1, prize: 2, rarity: "Ultra Rare", crystal: true, setLabel: "Masquerade at Dusk 130",
    attacks: [
      { name: "Jet Headbutt", cost: ["Mundane"], damage: 70, text: "" },
      { name: "Phantom Dive", cost: ["Ember", "Arcane"], damage: 200, text: "Put 6 damage counters on your opponent's Benched creature in any way you like. (Prototype: all 6 on 1 Benched creature.)", effects: [{ kind: "countersBench", n: 6 }] },
    ],
  }),
  P("aelder-0061", "Slumbering Hill Bear", "Basic", "Mundane", 160, {
    weakness: "War", retreat: 4, rarity: "Rare", setLabel: "Masquerade at Dusk 136",
    attacks: [
      { name: "But First, Food", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Attach an Reagent card from your hand to this creature. If you do, heal 60 damage from this creature.", effects: [{ kind: "attachReagentHealSelf", n: 60 }] },
      { name: "Heavy Impact", cost: ["Mundane", "Mundane", "Mundane"], damage: 160, text: "" },
    ],
  }),

  // ---------- Deep Sea Serpent starter line (Fists of the Current preview) ----------
  P("aelder-0062", "River Serpent Fry", "Basic", "Tide", 80, {
    weakness: "Storm", retreat: 2, setLabel: "Fists of the Current 14 · Preview",
    attacks: [{ name: "Splatter", cost: ["Tide"], damage: 0, damageLabel: "—", text: "This attack does 10 damage to 1 of your opponent's creature. (Don't apply Weakness and Resistance for Benched creature.)", effects: [{ kind: "damageAnyOpponent", n: 10 }] }],
  }),
  P("aelder-0063", "Sea Serpent", "Stage 1", "Tide", 110, {
    evolvesFrom: "River Serpent Fry", weakness: "Storm", retreat: 2, setLabel: "Fists of the Current 15 · Preview",
    attacks: [{ name: "Bubble Beam", cost: ["Tide", "Tide"], damage: 50, text: "Flip a coin. If heads, your opponent's Active creature is now Paralyzed.", effects: [{ kind: "statusCoin", status: "Paralyzed" }] }],
  }),
  P("aelder-0064", "Deep Sea Serpent", "Stage 2", "Tide", 170, {
    evolvesFrom: "Sea Serpent", weakness: "Storm", retreat: 3, rarity: "Rare", setLabel: "Fists of the Current 16 · Preview",
    ability: {
      name: "Gushing Pump", kind: "passive",
      text: "As long as this creature is in play, attacks used by your Tide creature do 30 more damage to your opponent's Benched creature (before applying Weakness and Resistance). This Ability's effect doesn't stack. (It boosts Bench damage your attacks already do — it doesn't add splash to attacks that only hit the Active creature.)",
      effect: { kind: "tidecallersSurge" },
    },
    attacks: [{ name: "Heavy Splash", cost: ["Tide", "Tide", "Tide"], damage: 140, text: "" }],
  }),

  // ---------- Tidehaven / Tidal Club pool (City #2, Water) ----------
  // Real Ascension Rising-era printings; sources in
  // mega-card-clubs-supabase/harbor-cards-research.md. Text paraphrased.
  P("aelder-0065", "Alligator Hatchling", "Basic", "Tide", 80, {
    weakness: "Storm", retreat: 1, setLabel: "Heroes Ascendant 41",
    attacks: [{ name: "Slight Intrusion", cost: ["Tide", "Tide"], damage: 40, text: "This creature also does 10 damage to itself.", effects: [{ kind: "recoil", n: 10 }] }],
  }),
  P("aelder-0066", "Alligator", "Stage 1", "Tide", 100, {
    evolvesFrom: "Alligator Hatchling", weakness: "Storm", retreat: 2, rarity: "Uncommon", setLabel: "Heroes Ascendant 42",
    attacks: [{ name: "Crunch", cost: ["Tide", "Tide"], damage: 50, text: "Flip a coin. If heads, discard an Reagent from your opponent's Active creature.", effects: [{ kind: "coinDiscardOpponentReagent" }] }],
  }),
  P("aelder-0067", "Elder Alligator", "Stage 2", "Tide", 370, {
    evolvesFrom: "Alligator", weakness: "Storm", retreat: 3, prize: 3, rarity: "Ultra Rare", setLabel: "Heroes Ascendant 43",
    attacks: [{ name: "Mortal Crunch", cost: ["Tide", "Tide", "Mundane"], damage: 200, damageLabel: "200+", text: "If your opponent's Active creature already has any damage counters on it, this attack does 200 more damage.", effects: [{ kind: "bonusIfDamaged", who: "defending", n: 200 }] }],
  }),
  P("aelder-0068", "Frost Spiderling", "Basic", "Tide", 70, {
    weakness: "Forge", retreat: 1, setLabel: "Heroes Ascendant 46",
    attacks: [{ name: "Chilly", cost: ["Tide"], damage: 10, text: "" }],
  }),
  P("aelder-0069", "White Witch of the Strait", "Stage 1", "Tide", 310, {
    evolvesFrom: "Frost Spiderling", weakness: "Forge", retreat: 1, prize: 3, rarity: "Ultra Rare", setLabel: "Heroes Ascendant 47",
    attacks: [
      { name: "Resentful Refrain", cost: ["Tide"], damage: 0, damageLabel: "50×", text: "This attack does 50 damage for each card in your opponent's hand.", effects: [{ kind: "scalePerOpponentHand", per: 50 }] },
      { name: "Absolute Snow", cost: ["Tide", "Mundane", "Mundane"], damage: 150, text: "Your opponent's Active creature is now Asleep.", effects: [{ kind: "status", status: "Asleep" }] },
    ],
  }),
  P("aelder-0070", "Reef Shark Pup", "Basic", "Grave", 70, {
    weakness: "Wild", retreat: 1, setLabel: "Wyrmfire Phantoms 60",
    attacks: [{ name: "Reckless Charge", cost: ["Grave"], damage: 30, text: "This creature also does 10 damage to itself.", effects: [{ kind: "recoil", n: 10 }] }],
  }),
  P("aelder-0071", "Deep Shark", "Stage 1", "Grave", 330, {
    evolvesFrom: "Reef Shark Pup", weakness: "Wild", retreat: 0, prize: 3, rarity: "Ultra Rare", setLabel: "Wyrmfire Phantoms 61",
    attacks: [
      { name: "Greedy Fang", cost: ["Grave"], damage: 70, text: "Draw 2 cards.", effects: [{ kind: "draw", n: 2 }] },
      { name: "Hungry Jaws", cost: ["Grave", "Grave"], damage: 120, damageLabel: "120+", text: "If this creature has any damage counters on it, this attack does 150 more damage.", effects: [{ kind: "bonusIfDamaged", who: "self", n: 150 }] },
    ],
  }),
  P("aelder-0072", "Frost Troll Whelp", "Basic", "Tide", 90, {
    weakness: "Forge", retreat: 3, setLabel: "Ascension Rising 35",
    attacks: [
      { name: "Beat", cost: ["Tide"], damage: 10, text: "" },
      { name: "Icy Snow", cost: ["Tide", "Tide"], damage: 30, text: "" },
    ],
  }),
  P("aelder-0073", "Frost Troll", "Stage 1", "Tide", 350, {
    evolvesFrom: "Frost Troll Whelp", weakness: "Forge", retreat: 4, prize: 3, rarity: "Ultra Rare", setLabel: "Ascension Rising 36",
    attacks: [
      { name: "Hammer-lanche", cost: ["Tide", "Tide"], damage: 0, damageLabel: "100×", text: "Discard the top 6 cards of your deck. This attack does 100 damage for each Spring Water card you discarded in this way.", effects: [{ kind: "millTopForDamage", mill: 6, reagent: "Tide", per: 100 }] },
      { name: "Frost Barrier", cost: ["Tide", "Tide", "Tide"], damage: 200, text: "During your opponent's next turn, this creature takes 30 less damage from attacks.", effects: [{ kind: "shieldNextTurn", n: 30 }] },
    ],
  }),
  P("aelder-0074", "Dizzy Pond Duck", "Basic", "Tide", 70, {
    weakness: "Storm", retreat: 1, setLabel: "Heroes Ascendant 39",
    ability: { name: "Damp", kind: "passive", text: "creature in play (both yours and your opponent's) lose any Ability that requires the creature using it to Knock Out itself.", effect: { kind: "dampening" } },
    attacks: [{ name: "Ram", cost: ["Mundane", "Mundane"], damage: 20, text: "" }],
  }),
  P("aelder-0075", "Swift River Duck", "Stage 1", "Tide", 120, {
    evolvesFrom: "Dizzy Pond Duck", weakness: "Storm", retreat: 1, rarity: "Uncommon", setLabel: "Heroes Ascendant 40",
    ability: { name: "Damp", kind: "passive", text: "creature in play (both yours and your opponent's) lose any Ability that requires the creature using it to Knock Out itself.", effect: { kind: "dampening" } },
    attacks: [{ name: "Hydro Pump", cost: ["Mundane", "Mundane", "Mundane"], damage: 60, damageLabel: "60+", text: "This attack does 20 more damage for each Tide Reagent attached to this creature.", effects: [{ kind: "bonusPerSelfReagent", reagent: "Tide", per: 20 }] }],
  }),
  P("aelder-0076", "Snow Weasel", "Basic", "Tide", 70, {
    weakness: "Forge", retreat: 1, setLabel: "Heroes Ascendant 44",
    attacks: [
      { name: "Cut", cost: ["Tide"], damage: 10, text: "" },
      { name: "Beset", cost: ["Tide", "Tide"], damage: 30, text: "During your opponent's next turn, the Defending creature can't retreat.", effects: [{ kind: "cantRetreatNextTurn" }] },
    ],
  }),
  P("aelder-0077", "Snow Weasel Packlord", "Stage 1", "Tide", 100, {
    evolvesFrom: "Snow Weasel", weakness: "Forge", retreat: 1, rarity: "Uncommon", setLabel: "Heroes Ascendant 45",
    attacks: [
      { name: "Slash", cost: ["Tide"], damage: 40, text: "" },
      { name: "Hail Claw", cost: ["Tide", "Tide"], damage: 70, text: "Discard all Reagent from this creature. Your opponent's Active creature is now Paralyzed.", effects: [{ kind: "discardReagentSelf", n: 99 }, { kind: "status", status: "Paralyzed" }] },
    ],
  }),
  P("aelder-0078", "Ancient Ice Elemental", "Basic", "Tide", 230, {
    weakness: "Forge", retreat: 3, prize: 2, rarity: "Ultra Rare", setLabel: "Heroes Ascendant 48",
    attacks: [
      { name: "Regi Charge", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Attach up to 2 Spring Water cards from your discard pile to this creature.", effects: [{ kind: "attachFromDiscardSelf", reagent: "Tide", n: 2 }] },
      { name: "Ice Prison", cost: ["Tide", "Mundane", "Mundane", "Mundane"], damage: 140, text: "Discard 2 Reagent from this creature. Your opponent's Active creature is now Paralyzed.", effects: [{ kind: "discardReagentSelf", n: 2 }, { kind: "status", status: "Paralyzed" }] },
    ],
  }),
  P("aelder-0079", "Harbor Seal Pup", "Basic", "Tide", 80, {
    weakness: "Storm", retreat: 2, setLabel: "The Perfected Order 18",
    attacks: [
      { name: "Rain Splash", cost: ["Tide"], damage: 10, text: "" },
      { name: "Wave Splash", cost: ["Tide", "Tide"], damage: 30, text: "" },
    ],
  }),
  P("aelder-0080", "White Harbor Seal", "Stage 1", "Tide", 130, {
    evolvesFrom: "Harbor Seal Pup", weakness: "Storm", retreat: 2, rarity: "Rare", setLabel: "The Perfected Order 19",
    ability: { name: "Wash Out", kind: "activated", asOften: true, text: "As often as you like during your turn, you may move a Tide Reagent from 1 of your Benched creature to your Active creature.", effect: { kind: "washAshore" } },
    attacks: [{ name: "Wave Splash", cost: ["Tide", "Tide"], damage: 60, text: "" }],
  }),
  P("aelder-0081", "Kraken", "Basic", "Tide", 210, {
    weakness: "Storm", retreat: 2, prize: 2, rarity: "Ultra Rare", setLabel: "The Perfected Order 22",
    attacks: [
      { name: "Hydro Turn", cost: ["Tide"], damage: 0, damageLabel: "30×", text: "This attack does 30 damage for each Tide Reagent attached to this creature. Recall Rune this creature with 1 of your Benched creature.", effects: [{ kind: "scalePerSelfReagent", reagent: "Tide", per: 30 }, { kind: "switchSelf" }] },
      { name: "Surf", cost: ["Tide", "Tide", "Tide"], damage: 140, text: "" },
    ],
  }),
  P("aelder-0082", "Harbor Remora", "Basic", "Tide", 70, {
    weakness: "Storm", retreat: 1, setLabel: "Chaos Unbound 16",
    attacks: [{ name: "Sharp Fin", cost: ["Tide"], damage: 20, text: "" }],
  }),
  P("aelder-0083", "Octopus Bombardier", "Stage 1", "Tide", 110, {
    evolvesFrom: "Harbor Remora", weakness: "Storm", retreat: 2, setLabel: "Chaos Unbound 17",
    attacks: [
      { name: "Jet of Ink", cost: ["Tide"], damage: 30, text: "During your opponent's next turn, if the Defending creature tries to attack, your opponent flips 2 coins. If either of them is tails, that attack doesn't happen.", effects: [{ kind: "attackLockCoin", flips: 2 }] },
      { name: "Tantrum", cost: ["Tide", "Mundane"], damage: 120, text: "This creature is now Confused.", effects: [{ kind: "statusSelf", status: "Confused" }] },
    ],
  }),
  P("aelder-0084", "Kelpie of the Oreholm Strait", "Basic", "Tide", 110, {
    weakness: "Storm", retreat: 1, rarity: "Rare", setLabel: "Chaos Unbound 19",
    attacks: [
      { name: "Shoot Through", cost: ["Tide"], damage: 20, text: "This attack also does 20 damage to 1 of your opponent's Benched creature.", effects: [{ kind: "benchDamage", n: 20 }] },
      { name: "Reflect Reagent", cost: ["Tide", "Tide"], damage: 70, text: "Move an Reagent from this creature to 1 of your Benched creature.", effects: [{ kind: "moveReagentSelfToBench" }] },
    ],
  }),
  P("aelder-0085", "Frostback Hatchling", "Basic", "Tide", 80, {
    weakness: "Forge", retreat: 2, setLabel: "Chaos Unbound 23",
    attacks: [
      { name: "Chilly", cost: ["Tide"], damage: 10, text: "" },
      { name: "Frost Breath", cost: ["Tide", "Mundane", "Mundane"], damage: 50, text: "" },
    ],
  }),
  P("aelder-0086", "Frostback Elder", "Stage 1", "Tide", 160, {
    evolvesFrom: "Frostback Hatchling", weakness: "Forge", retreat: 4, rarity: "Uncommon", setLabel: "Chaos Unbound 24",
    attacks: [
      { name: "Iceberg Breaker", cost: ["Tide"], damage: 0, damageLabel: "60×", text: "Discard the top 6 cards of your deck. This attack does 60 damage for each Spring Water card you discarded in this way.", effects: [{ kind: "millTopForDamage", mill: 6, reagent: "Tide", per: 60 }] },
      { name: "Frost Stamp", cost: ["Tide", "Tide", "Mundane", "Mundane"], damage: 160, text: "" },
    ],
  }),
  P("aelder-0087", "Shore Skitter", "Basic", "Tide", 70, {
    weakness: "Storm", retreat: 2, setLabel: "Chaos Unbound 25",
    attacks: [
      { name: "Gnaw", cost: ["Tide"], damage: 10, text: "" },
      { name: "Corkscrew Punch", cost: ["Mundane", "Mundane"], damage: 20, text: "" },
    ],
  }),
  P("aelder-0088", "Armored Shore Lord", "Stage 1", "Tide", 140, {
    evolvesFrom: "Shore Skitter", weakness: "Storm", retreat: 2, rarity: "Uncommon", setLabel: "Chaos Unbound 26",
    attacks: [
      { name: "Critical Slash", cost: ["Tide"], damage: 30, text: "If your opponent's creature is Knocked Out by damage from this attack, during your opponent's next turn, prevent all damage from and effects of attacks done to this creature.", effects: [{ kind: "preventNextTurnIfKO" }] },
      { name: "Boundless Power", cost: ["Mundane", "Mundane", "Mundane"], damage: 150, text: "During your next turn, this creature can't use attacks.", effects: [{ kind: "cannotAttackNextTurn" }] },
    ],
  }),
  P("aelder-0089", "Dock Crab", "Basic", "Tide", 80, {
    weakness: "Storm", retreat: 2, setLabel: "Ascension Rising 33",
    attacks: [
      { name: "Vise Grip", cost: ["Mundane"], damage: 10, text: "" },
      { name: "Take Down", cost: ["Mundane", "Mundane"], damage: 30, text: "This creature also does 10 damage to itself.", effects: [{ kind: "recoil", n: 10 }] },
    ],
  }),
  P("aelder-0090", "Dread Dock Crab", "Stage 1", "Grave", 130, {
    evolvesFrom: "Dock Crab", weakness: "Wild", retreat: 3, rarity: "Uncommon", setLabel: "Ascension Rising 85",
    attacks: [
      { name: "Vise Grip", cost: ["Mundane"], damage: 30, text: "" },
      { name: "Cutting Riposte", cost: ["Grave", "Grave", "Mundane"], damage: 130, text: "If this creature has any damage counters on it, this attack can be used for 1 Grave Reagent.", reducedCostIfDamaged: ["Grave"] },
    ],
  }),
  P("aelder-0091", "Leviathan of the Deep", "Basic", "Tide", 150, {
    weakness: "Storm", retreat: 3, rarity: "Rare", setLabel: "Ascension Rising 34",
    attacks: [
      { name: "Riptide", cost: ["Tide"], damage: 0, damageLabel: "20×", text: "This attack does 20 damage for each Spring Water card in your discard pile. Then, shuffle those cards into your deck.", effects: [{ kind: "leviathanRiptide", reagent: "Tide", per: 20 }] },
      { name: "Swirling Waves", cost: ["Tide", "Tide", "Mundane"], damage: 130, text: "Discard 2 Reagent from this creature.", effects: [{ kind: "discardReagentSelf", n: 2 }] },
    ],
  }),
  P("aelder-0092", "Pistol Shrimp of the Strait", "Basic", "Tide", 80, {
    weakness: "Storm", retreat: 2, setLabel: "Ascension Rising 37",
    attacks: [{ name: "Wave Splash", cost: ["Tide", "Tide"], damage: 50, text: "" }],
  }),
  P("aelder-0093", "Bombard Shrimp", "Stage 1", "Tide", 130, {
    evolvesFrom: "Pistol Shrimp of the Strait", weakness: "Storm", retreat: 2, rarity: "Rare", setLabel: "Ascension Rising 38",
    ability: { name: "Fall Back to Reload", kind: "triggered", text: "Once during your turn, when this creature moves from the Active Spot to your Bench, you may attach up to 2 Spring Water cards from your hand to this creature.", effect: { kind: "fallBackAndReload" } },
    attacks: [{ name: "Aqua Launcher", cost: ["Tide", "Tide", "Tide"], damage: 210, text: "Discard all Reagent from this creature.", effects: [{ kind: "discardReagentSelf", n: 99 }] }],
  }),
  P("aelder-0094", "Rime Grub", "Basic", "Tide", 50, {
    weakness: "Forge", retreat: 1, setLabel: "Ascension Rising 42",
    attacks: [{ name: "Hide", cost: ["Tide"], damage: 0, damageLabel: "—", text: "Flip a coin. If heads, during your opponent's next turn, prevent all damage from and effects of attacks done to this creature.", effects: [{ kind: "preventNextTurn" }] }],
  }),
  P("aelder-0095", "Rimewing Moth", "Stage 1", "Tide", 110, {
    evolvesFrom: "Rime Grub", weakness: "Forge", retreat: 2, rarity: "Uncommon", setLabel: "Ascension Rising 43",
    attacks: [{ name: "Chilling Wings", cost: ["Tide"], damage: 20, text: "This attack does 20 damage to each of your opponent's creature. Your opponent's Active creature is now Asleep.", effects: [{ kind: "eachBenchDamage", n: 20 }, { kind: "status", status: "Asleep" }] }],
  }),
  P("aelder-0096", "Beast of the North Wind", "Basic", "Tide", 130, {
    weakness: "Storm", retreat: 2, rarity: "Rare", setLabel: "Wyrmfire Phantoms 26",
    attacks: [{ name: "Crystal Fall", cost: ["Tide", "Tide"], damage: 30, damageLabel: "30+", text: "If you have at least 4 Tide Reagent in play, this attack does 90 more damage.", effects: [{ kind: "bonusIfReagentInPlayAtLeast", reagent: "Tide", count: 4, bonus: 90 }] }],
  }),


  // ---------- Stillfist Sanctuary (City 2): Arcane ----------
  // New printings only — none repeat earlier towns. Research + sources:
  // ~/workspace/mega-card-clubs-supabase/stillfist-cards-research.md
  P("aelder-0097", "Runemere Apprentice", "Basic", "Arcane", 50, {
    weakness: "Grave", resistance: "War", retreat: 1, setLabel: "Ascension Rising 54",
    attacks: [{ name: "Teleportation Attack", cost: ["Arcane"], damage: 10, text: "Recall Rune this creature with 1 of your Benched creature.", effects: [{ kind: "switchSelf" }] }],
  }),
  P("aelder-0098", "Runemere Journeyman", "Stage 1", "Arcane", 80, {
    evolvesFrom: "Runemere Apprentice", weakness: "Grave", resistance: "War", retreat: 1, rarity: "Uncommon", setLabel: "Ascension Rising 55",
    ability: { name: "Arcane Draw", kind: "triggered", text: "Once during your turn, when you play this creature from your hand to evolve 1 of your creature, you may draw 2 cards.", effect: { kind: "evolveDraw", n: 2 } },
    attacks: [{ name: "Super Psy Bolt", cost: ["Arcane"], damage: 30, text: "" }],
  }),
  P("aelder-0099", "Archmage of Runemere", "Stage 2", "Arcane", 140, {
    evolvesFrom: "Runemere Journeyman", weakness: "Grave", resistance: "War", retreat: 1, rarity: "Rare", setLabel: "Ascension Rising 56",
    ability: { name: "Arcane Draw", kind: "triggered", text: "Once during your turn, when you play this creature from your hand to evolve 1 of your creature, you may draw 3 cards.", effect: { kind: "evolveDraw", n: 3 } },
    attacks: [{ name: "Powerful Hand", cost: ["Arcane"], damage: 0, damageLabel: "—", text: "Place 2 damage counters on your opponent's Active creature for each card in your hand.", effects: [{ kind: "countersPerHandCard", per: 2 }] }],
  }),
  P("aelder-0100", "Lyceum Sage Ape", "Basic", "Arcane", 120, {
    weakness: "Grave", resistance: "War", retreat: 2, rarity: "Rare", setLabel: "Fists of the Current · Preview",
    attacks: [
      { name: "Whap Down", cost: ["Arcane"], damage: 20, text: "" },
      { name: "Sage's Command", cost: ["Mundane", "Mundane", "Mundane"], damage: 0, damageLabel: "60×", text: "This attack does 60 damage for each Ascension Rising Alpha creature on your Bench.", effects: [{ kind: "scalePerBenchAscendedAlpha", per: 60 }] },
    ],
  }),
  P("aelder-0101", "Banshee Sprite", "Basic", "Arcane", 70, {
    weakness: "Grave", resistance: "War", retreat: 1, setLabel: "Wyrmfire Phantoms 35",
    attacks: [{ name: "Petty Grudge", cost: ["Arcane"], damage: 20, text: "" }],
  }),
  P("aelder-0102", "Banshee Queen", "Stage 1", "Arcane", 260, {
    evolvesFrom: "Banshee Sprite", weakness: "Grave", resistance: "War", retreat: 1, prize: 2, rarity: "Ultra Rare", setLabel: "Wyrmfire Phantoms 36",
    ability: { name: "Swirling Prose", kind: "passive", text: "While this creature is in the Active Spot, whenever your opponent's Active creature moves to the Bench during their turn, their new Active creature is now Confused.", effect: { kind: "swirlingDirge" } },
    attacks: [{ name: "Hexa-Magic", cost: ["Arcane", "Arcane"], damage: 150, text: "You may draw cards until you have 6 cards in your hand.", effects: [{ kind: "drawUntil", n: 6 }] }],
  }),
  P("aelder-0103", "Crystal Gargoyle", "Basic", "Arcane", 270, {
    weakness: "Forge", retreat: 1, prize: 3, rarity: "Ultra Rare", setLabel: "Wyrmfire Phantoms 41",
    ability: { name: "Diamond Coat", kind: "passive", text: "This creature takes 30 less damage from attacks (after applying Weakness and Resistance).", effect: { kind: "crystalCoat", n: 30 } },
    attacks: [{ name: "Garland Ray", cost: ["Arcane", "Arcane"], damage: 0, damageLabel: "120×", text: "Discard up to 2 Reagent from this creature. This attack does 120 damage for each card you discarded in this way.", effects: [{ kind: "discardSelfReagentChoiceForDamage", max: 2, per: 120 }] }],
  }),
  P("aelder-0104", "Moon Wisp Maiden", "Basic", "Arcane", 70, {
    weakness: "Forge", retreat: 1, setLabel: "The Perfected Order 30",
    attacks: [
      { name: "Follow Me", cost: ["Arcane"], damage: 0, damageLabel: "—", text: "Recall Rune in 1 of your opponent's Benched creature to the Active Spot.", effects: [{ kind: "gust" }] },
      { name: "Flop", cost: ["Arcane", "Arcane"], damage: 30, text: "" },
    ],
  }),
  P("aelder-0105", "Moon Wisp Matriarch", "Stage 1", "Arcane", 320, {
    evolvesFrom: "Moon Wisp Maiden", weakness: "Forge", retreat: 1, prize: 3, rarity: "Ultra Rare", setLabel: "The Perfected Order 31",
    ability: { name: "Luminous Wing", kind: "passive", text: "Prevent all effects of your opponent's creature's Abilities done to this creature.", effect: { kind: "moonlitWing" } },
    attacks: [{ name: "Shooting Moons", cost: ["Arcane", "Arcane"], damage: 120, damageLabel: "120+", text: "You may discard up to 4 Reagent cards from your hand. This attack does 40 more damage for each card you discarded in this way.", effects: [{ kind: "discardHandReagentForBonus", max: 4, per: 40 }] }],
  }),
  P("aelder-0106", "Mage-Shop Cat", "Basic", "Arcane", 60, {
    weakness: "Grave", resistance: "War", retreat: 1, setLabel: "The Perfected Order 33",
    attacks: [
      { name: "Nap", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Heal 20 damage from this creature.", effects: [{ kind: "healSelf", n: 20 }] },
      { name: "Stampede", cost: ["Arcane"], damage: 10, text: "" },
    ],
  }),
  P("aelder-0107", "Mage's Familiar", "Stage 1", "Arcane", 100, {
    evolvesFrom: "Mage-Shop Cat", weakness: "Grave", resistance: "War", retreat: 1, rarity: "Uncommon", setLabel: "The Perfected Order 34",
    attacks: [
      { name: "Perplex", cost: ["Arcane"], damage: 0, damageLabel: "—", text: "Your opponent's Active creature is now Confused.", effects: [{ kind: "status", status: "Confused" }] },
      { name: "Arcane", cost: ["Arcane"], damage: 30, damageLabel: "30+", text: "This attack does 30 more damage for each Reagent attached to your opponent's Active creature.", effects: [{ kind: "bonusPerDefendingReagent", per: 30 }] },
    ],
  }),
  P("aelder-0108", "Arcane Piglet", "Basic", "Arcane", 70, {
    weakness: "Grave", resistance: "War", retreat: 1, setLabel: "Ascension Rising 62",
    attacks: [{ name: "Triple Spin", cost: ["Arcane"], damage: 0, damageLabel: "10×", text: "Flip 3 coins. This attack does 10 damage for each heads.", effects: [{ kind: "coinBonus", flips: 3, perHeads: 10 }] }],
  }),
  P("aelder-0109", "Arcane Pearl Boar", "Stage 1", "Arcane", 120, {
    evolvesFrom: "Arcane Piglet", weakness: "Grave", resistance: "War", retreat: 2, rarity: "Uncommon", setLabel: "Ascension Rising 63",
    ability: { name: "Energized Steps", kind: "triggered", text: "Once during your turn, when you play this creature from your hand to evolve 1 of your creature, you may look at the top 4 cards of your deck and attach any number of Basic Reagent cards you find there to your creature in any way you like. Shuffle the other cards back into your deck.", effect: { kind: "pearlDanceSteps" } },
    attacks: [{ name: "Arcane Sphere", cost: ["Arcane", "Mundane", "Mundane"], damage: 60, text: "" }],
  }),
  P("aelder-0110", "Winter Hag", "Basic", "Arcane", 110, {
    weakness: "Grave", resistance: "War", retreat: 1, rarity: "Uncommon", setLabel: "Ascension Rising 57",
    attacks: [{ name: "Arcane", cost: ["Arcane", "Arcane"], damage: 30, damageLabel: "30+", text: "This attack does 30 more damage for each Reagent attached to your opponent's Active creature.", effects: [{ kind: "bonusPerDefendingReagent", per: 30 }] }],
  }),
  P("aelder-0111", "Haunted Bramble", "Basic", "Arcane", 50, {
    weakness: "Grave", resistance: "War", retreat: 1, setLabel: "Wyrmfire Phantoms 46",
    attacks: [{ name: "Sneaky Placement", cost: ["Arcane"], damage: 0, damageLabel: "—", text: "Place 1 damage counter on 1 of your opponent's creature.", effects: [{ kind: "countersAnyOpponent", n: 1 }] }],
  }),
  P("aelder-0112", "Bramble Wraith", "Stage 1", "Arcane", 100, {
    evolvesFrom: "Haunted Bramble", weakness: "Grave", resistance: "War", retreat: 2, rarity: "Uncommon", setLabel: "Wyrmfire Phantoms 47",
    ability: { name: "Prison Panic", kind: "triggered", text: "Once during your turn, when you play this creature from your hand to evolve 1 of your creature, you may make your opponent's Active creature Confused.", effect: { kind: "thornPrison" } },
    attacks: [{ name: "Arcane Sphere", cost: ["Arcane", "Mundane", "Mundane"], damage: 80, text: "" }],
  }),

  // ---------- Stillfist Sanctuary (City 2): War ----------
  P("aelder-0113", "Salt Sprite", "Basic", "War", 70, {
    weakness: "Wild", retreat: 2, setLabel: "Ascension Rising 82",
    attacks: [{ name: "Ram", cost: ["Mundane"], damage: 10, text: "" }],
  }),
  P("aelder-0114", "Salt Golem", "Stage 1", "War", 110, {
    evolvesFrom: "Salt Sprite", weakness: "Wild", retreat: 3, setLabel: "Ascension Rising 83",
    attacks: [{ name: "Rock Hurl", cost: ["War", "Mundane"], damage: 50, text: "This attack's damage isn't affected by Resistance.", ignoreResistance: true }],
  }),
  P("aelder-0115", "Elder Salt Golem", "Stage 2", "War", 180, {
    evolvesFrom: "Salt Golem", weakness: "Wild", retreat: 4, rarity: "Rare", setLabel: "Ascension Rising 84",
    ability: { name: "Powerful a-Salt", kind: "passive", text: "Attacks used by your War creature do 30 more damage to your opponent's Active creature (before applying Weakness and Resistance).", effect: { kind: "powerOfSalt", n: 30 } },
    attacks: [{ name: "Hammer In", cost: ["War", "War", "Mundane"], damage: 130, text: "" }],
  }),
  P("aelder-0116", "Mine Coal Sprite", "Basic", "War", 80, {
    weakness: "Wild", retreat: 3, setLabel: "Heroes Ascendant 118",
    attacks: [{ name: "Mud-Slap", cost: ["War"], damage: 20, text: "" }],
  }),
  P("aelder-0117", "Coal Cart Golem", "Stage 1", "War", 110, {
    evolvesFrom: "Mine Coal Sprite", weakness: "Wild", retreat: 3, setLabel: "Heroes Ascendant 119",
    attacks: [
      { name: "Guard Press", cost: ["War"], damage: 20, text: "During your opponent's next turn, this creature takes 20 less damage from attacks.", effects: [{ kind: "shieldNextTurn", n: 20 }] },
      { name: "Power Gem", cost: ["War", "Mundane", "Mundane"], damage: 60, text: "" },
    ],
  }),
  P("aelder-0118", "Elder Coal Golem", "Stage 2", "War", 180, {
    evolvesFrom: "Coal Cart Golem", weakness: "Wild", retreat: 4, rarity: "Rare", setLabel: "Heroes Ascendant 120",
    attacks: [
      { name: "Tar Cannon", cost: ["War"], damage: 0, damageLabel: "140", text: "If you have 10 or more Redmoss Tonic cards in your discard pile, this attack does 140 damage to 1 of your opponent's creature. If you don't, this attack does nothing.", effects: [{ kind: "discardCountGate", reagent: "War", count: 10 }, { kind: "damageAnyOpponent", n: 140 }] },
      { name: "Bulky Bump", cost: ["War", "Mundane", "Mundane", "Mundane"], damage: 220, text: "Discard 3 Reagent from this creature.", effects: [{ kind: "discardReagentSelf", n: 3 }] },
    ],
  }),
  P("aelder-0119", "Kicker of the Dueling Pit", "Basic", "War", 120, {
    weakness: "Arcane", retreat: 2, rarity: "Uncommon", setLabel: "The First Bestiary 106 · Classic",
    attacks: [
      { name: "Twister Kick", cost: ["War"], damage: 0, damageLabel: "10", text: "This attack does 10 damage to each of your opponent's creature. Then, switch this creature with 1 of your Benched creature.", effects: [{ kind: "damageEachOpponent", n: 10 }, { kind: "switchSelf" }] },
      { name: "Low Kick", cost: ["War", "War", "War"], damage: 100, text: "" },
    ],
  }),
  P("aelder-0120", "Boxer of the Dueling Pit", "Basic", "War", 120, {
    weakness: "Arcane", retreat: 1, rarity: "Uncommon", setLabel: "The First Bestiary 107 · Classic",
    ability: { name: "Councrystalttack", kind: "passive", text: "If this creature is in the Active Spot and is damaged by an attack from your opponent's creature (even if this creature is Knocked Out), put 3 damage counters on the Attacking creature.", effect: { kind: "counterpunch", counters: 3 } },
    attacks: [{ name: "Excited Punch", cost: ["War", "War"], damage: 60, damageLabel: "60+", text: "During your next turn, this creature's Excited Punch attack does 60 more damage (before applying Weakness and Resistance).", effects: [{ kind: "pitJab" }] }],
  }),
  P("aelder-0121", "Whirling Duelist of Warhaven", "Basic", "War", 100, {
    weakness: "Arcane", retreat: 1, rarity: "Uncommon", setLabel: "Heroes Ascendant 102",
    attacks: [
      { name: "Spin and Draw", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Shuffle your hand into your deck. Then, draw 6 cards.", effects: [{ kind: "shuffleHandDrawSelf", n: 6 }] },
      { name: "Low Kick", cost: ["War", "Mundane"], damage: 50, text: "" },
    ],
  }),
  P("aelder-0122", "Dueling Pit Page", "Basic", "War", 30, {
    weakness: "Arcane", retreat: 0, setLabel: "Ascension Rising 71",
    attacks: [{ name: "Pow-Pow Punching", cost: [], damage: 10, damageLabel: "10+", text: "Flip a coin until you get tails. This attack does 30 more damage for each heads.", effects: [{ kind: "flipUntilTails", per: 30 }] }],
  }),
  P("aelder-0123", "Abbey of Mercy Novice", "Basic", "War", 70, {
    weakness: "Arcane", retreat: 1, setLabel: "Heroes Ascendant 103",
    attacks: [
      { name: "Collect", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Draw a card.", effects: [{ kind: "draw", n: 1 }] },
      { name: "Gentle Slap", cost: ["War"], damage: 10, text: "" },
    ],
  }),
  P("aelder-0124", "Abbey of Mercy Monk", "Stage 1", "War", 120, {
    evolvesFrom: "Abbey of Mercy Novice", weakness: "Arcane", retreat: 1, rarity: "Uncommon", setLabel: "Heroes Ascendant 104",
    attacks: [{ name: "Seventh Kick", cost: ["War"], damage: 150, text: "If you don't have exactly 7 cards in your hand, this attack does nothing.", effects: [{ kind: "exactHandGate", n: 7 }] }],
  }),
  P("aelder-0125", "Gloomwing", "Basic", "War", 70, {
    weakness: "Wild", retreat: 1, setLabel: "Wyrmfire Phantoms 49",
    attacks: [{ name: "Poison Jab", cost: ["War"], damage: 10, text: "Your opponent's Active creature is now Poisoned.", effects: [{ kind: "status", status: "Poisoned" }] }],
  }),
  P("aelder-0126", "Gargoyle", "Stage 1", "War", 120, {
    evolvesFrom: "Gloomwing", weakness: "Wild", retreat: 1, rarity: "Uncommon", setLabel: "Wyrmfire Phantoms 50",
    attacks: [{ name: "Poison Ring", cost: ["War"], damage: 50, text: "Your opponent's Active creature is now Poisoned. During your opponent's next turn, that creature can't retreat.", effects: [{ kind: "status", status: "Poisoned" }, { kind: "cantRetreatNextTurn" }] }],
  }),
  P("aelder-0127", "Antlion of the Shattered Coast", "Basic", "War", 70, {
    weakness: "Wild", retreat: 1, setLabel: "Wyrmfire Phantoms 51",
    attacks: [{ name: "Double Headbutt", cost: ["War"], damage: 0, damageLabel: "10×", text: "Flip 2 coins. This attack does 10 damage for each heads.", effects: [{ kind: "coinBonus", flips: 2, perHeads: 10 }] }],
  }),
  P("aelder-0128", "Winged Antlion", "Stage 1", "War", 90, {
    evolvesFrom: "Antlion of the Shattered Coast", weakness: "Wild", retreat: 1, setLabel: "Wyrmfire Phantoms 52",
    attacks: [{ name: "Super Vibration", cost: ["War", "War"], damage: 60, text: "" }],
  }),
  P("aelder-0129", "Sand Wyrm", "Stage 2", "War", 150, {
    evolvesFrom: "Winged Antlion", weakness: "Wild", retreat: 1, rarity: "Rare", setLabel: "Wyrmfire Phantoms 53",
    ability: { name: "Sandy Flapping", kind: "triggered", text: "Once during your turn, when you play this creature from your hand to evolve 1 of your creature, you may discard the top 2 cards of your opponent's deck. You may also use this Ability if this creature is in the Active Spot and is Knocked Out by damage from an attack from your opponent's creature.", effect: { kind: "sandWingbeats" } },
    attacks: [{ name: "Cutting Wind", cost: ["War", "War"], damage: 130, text: "" }],
  }),
  P("aelder-0130", "Ancient Earth Elemental", "Basic", "War", 230, {
    weakness: "Wild", retreat: 3, prize: 2, rarity: "Ultra Rare", setLabel: "Heroes Ascendant 107",
    attacks: [
      { name: "Regi Charge", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Attach up to 2 Redmoss Tonic cards from your discard pile to this creature.", effects: [{ kind: "attachFromDiscardSelf", reagent: "War", n: 2 }] },
      { name: "Giant Rock", cost: ["War", "Mundane", "Mundane", "Mundane"], damage: 140, damageLabel: "140+", text: "If your opponent's Active creature is a Stage 2 creature, this attack does 140 more damage.", effects: [{ kind: "bonusVsStage2", n: 140 }] },
    ],
  }),
  P("aelder-0131", "Brigand Champion", "Basic", "War", 250, {
    weakness: "Arcane", retreat: 1, prize: 3, rarity: "Ultra Rare", setLabel: "Heroes Ascendant 116",
    ability: { name: "Tenacious Body", kind: "passive", text: "If this creature would be Knocked Out by damage from an attack, flip a coin. If heads, this creature is not Knocked Out and its remaining HP becomes 10.", effect: { kind: "brigandsTenacity" } },
    attacks: [{ name: "Somersault Dive", cost: ["War", "War", "Mundane"], damage: 120, damageLabel: "120+", text: "If there is a Grounds in play, this attack does 140 more damage. Then, discard that Grounds.", effects: [{ kind: "groundsBonusDiscard", bonus: 140 }] }],
  }),
  P("aelder-0132", "Titan", "Basic", "War", 310, {
    weakness: "Wild", retreat: 2, prize: 3, rarity: "Ultra Rare", setLabel: "The Perfected Order 47",
    attacks: [
      { name: "Gaia Wave", cost: ["War", "War", "War"], damage: 200, text: "During your opponent's next turn, this creature takes 30 less damage from attacks.", effects: [{ kind: "shieldNextTurn", n: 30 }] },
      { name: "Nullifying Zero", cost: ["War", "War", "War", "War", "War"], damage: 0, damageLabel: "150×", text: "For each of your opponent's creature, flip a coin. If heads, this attack does 150 damage to that creature. (Don't apply Weakness and Resistance for Benched creature.)", effects: [{ kind: "titansNullification", n: 150 }] },
    ],
  }),

  // ---------- Emberloft (City 3): Fire ----------
  // New printings only — none repeat earlier towns. Research + sources:
  // ~/workspace/mega-card-clubs-supabase/city3-cards-research.md
  P("aelder-0133", "Ash Phoenix", "Basic", "Ember", 120, {
    weakness: "Tide", retreat: 1, rarity: "Rare", setLabel: "Wyrmfire Phantoms 14",
    attacks: [{ name: "War Wings", cost: ["Ember"], damage: 20, damageLabel: "20+", text: "If your opponent's Active creature is a Alpha creature, this attack does 90 more damage.", effects: [{ kind: "bonusVsAlpha", n: 90 }] }],
  }),
  P("aelder-0134", "Ember Wyrm", "Basic", "Ember", 130, {
    weakness: "Tide", retreat: 2, rarity: "Rare", setLabel: "Wyrmfire Phantoms 17",
    attacks: [
      { name: "Combustion", cost: ["Ember"], damage: 30, text: "" },
      { name: "Burning Flare", cost: ["Ember", "Ember", "Ember", "Ember"], damage: 240, text: "This creature also does 60 damage to itself.", effects: [{ kind: "recoil", n: 60 }] },
    ],
  }),
  P("aelder-0135", "Forge Page", "Basic", "Ember", 70, {
    weakness: "Tide", retreat: 2, setLabel: "Wyrmfire Phantoms 19",
    attacks: [
      { name: "Gather Strength", cost: ["Ember"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 Basic Reagent cards, reveal them, and put them into your hand. Then, shuffle your deck.", effects: [{ kind: "searchReagentToHand", n: 2 }] },
      { name: "Chop", cost: ["Ember"], damage: 10, text: "" },
    ],
  }),
  P("aelder-0136", "Knight of Cinders", "Stage 1", "Ember", 140, {
    evolvesFrom: "Forge Page", weakness: "Tide", retreat: 2, rarity: "Uncommon", setLabel: "Wyrmfire Phantoms 20",
    attacks: [{ name: "Infernal Slash", cost: ["Ember"], damage: 220, text: "Discard 4 Brimstone Ash cards from your hand. If you can't discard 4 cards in this way, this attack does nothing.", effects: [{ kind: "discardHandReagentGate", reagent: "Ember", n: 4 }] }],
  }),
  P("aelder-0137", "Foxfire Kit", "Basic", "Ember", 70, {
    weakness: "Tide", retreat: 1, setLabel: "Chaos Unbound 8",
    attacks: [{ name: "Singe", cost: ["Ember"], damage: 0, damageLabel: "—", text: "Your opponent's Active creature is now Burned.", effects: [{ kind: "status", status: "Burned" }] }],
  }),
  P("aelder-0138", "Elder Foxfire", "Stage 1", "Ember", 120, {
    evolvesFrom: "Foxfire Kit", weakness: "Tide", retreat: 1, rarity: "Uncommon", setLabel: "Chaos Unbound 9",
    attacks: [
      { name: "Nine-Tailed Transfer", cost: ["Ember"], damage: 0, damageLabel: "—", text: "Move all damage counters from 1 of your Benched creature to your opponent's Active creature.", effects: [{ kind: "moveBenchDamageToActive" }] },
      { name: "Will-O-Wisp", cost: ["Ember", "Ember"], damage: 70, text: "" },
    ],
  }),
  P("aelder-0139", "Cinder Fox Kit", "Basic", "Ember", 70, {
    weakness: "Tide", retreat: 1, setLabel: "Chaos Unbound 11",
    attacks: [
      { name: "Call for Family", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 Basic creature and put them onto your Bench. Then, shuffle your deck.", effects: [{ kind: "searchBenchBasics", n: 2 }] },
      { name: "Steady Firebreathing", cost: ["Ember"], damage: 10, text: "" },
    ],
  }),
  P("aelder-0140", "Cinder Vixen", "Stage 1", "Ember", 100, {
    evolvesFrom: "Cinder Fox Kit", weakness: "Tide", retreat: 1, setLabel: "Chaos Unbound 12",
    attacks: [{ name: "Flamethrower", cost: ["Ember", "Ember"], damage: 80, text: "Discard an Reagent from this creature.", effects: [{ kind: "discardReagentSelf", n: 1 }] }],
  }),
  P("aelder-0141", "Cinder Oracle", "Stage 2", "Ember", 160, {
    evolvesFrom: "Cinder Vixen", weakness: "Tide", retreat: 2, rarity: "Rare", setLabel: "Chaos Unbound 13",
    ability: { name: "Flaring Magic", kind: "activated", text: "Once during your turn, you may discard a Brimstone Ash card from your hand. If you do, draw cards until you have 7 cards in your hand.", effect: { kind: "fireReading", n: 7 } },
    attacks: [{ name: "Energized Storm", cost: ["Ember", "Ember"], damage: 0, damageLabel: "30×", text: "This attack does 30 damage for each Reagent attached to all creature.", effects: [{ kind: "scaleAllReagentInPlay", per: 30 }] }],
  }),
  P("aelder-0142", "Hell Cat Cub", "Basic", "Ember", 70, {
    weakness: "Tide", retreat: 1, setLabel: "Chaos Unbound 14",
    attacks: [{ name: "Tackle", cost: ["Mundane"], damage: 10, text: "" }],
  }),
  P("aelder-0143", "Hell Cat Alpha", "Stage 1", "Ember", 340, {
    evolvesFrom: "Hell Cat Cub", weakness: "Tide", retreat: 2, prize: 3, rarity: "Ultra Rare", setLabel: "Chaos Unbound 15",
    attacks: [
      { name: "Ferocious Bellow", cost: ["Ember", "Mundane"], damage: 80, text: "During your opponent's next turn, attacks used by the Defending creature do 50 less damage (before applying Weakness and Resistance).", effects: [{ kind: "attackDebuffNextTurn", n: 50 }] },
      { name: "Fiery Big Bang", cost: ["Ember", "Ember", "Mundane"], damage: 290, damageLabel: "290−", text: "This attack does 10 less damage for each damage counter on this creature.", effects: [{ kind: "minusPerSelfCounter", per: 10 }] },
    ],
  }),
  P("aelder-0144", "Lava Calf", "Basic", "Ember", 80, {
    weakness: "Tide", retreat: 2, setLabel: "Ascension Rising 21",
    attacks: [
      { name: "Call for Family", cost: ["Ember"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 Basic creature and put them onto your Bench. Then, shuffle your deck.", effects: [{ kind: "searchBenchBasics", n: 2 }] },
      { name: "Flare", cost: ["Ember", "Mundane", "Mundane"], damage: 30, text: "" },
    ],
  }),
  P("aelder-0145", "Lava Beast", "Stage 1", "Ember", 340, {
    evolvesFrom: "Lava Calf", weakness: "Tide", retreat: 4, prize: 3, rarity: "Ultra Rare", setLabel: "Ascension Rising 22",
    attacks: [
      { name: "Roasting Heat", cost: ["Ember"], damage: 80, damageLabel: "80+", text: "If your opponent's Active creature is Burned, this attack does 160 more damage.", effects: [{ kind: "bonusIfStatus", status: "Burned", n: 160 }] },
      { name: "Volcanic Meteor", cost: ["Ember", "Mundane", "Mundane", "Mundane"], damage: 280, text: "Discard 2 Reagent from this creature.", effects: [{ kind: "discardReagentSelf", n: 2 }] },
    ],
  }),
  P("aelder-0146", "Ember Piglet", "Basic", "Ember", 80, {
    weakness: "Tide", retreat: 2, setLabel: "Heroes Ascendant 29",
    attacks: [{ name: "Steady Firebreathing", cost: ["Ember"], damage: 20, text: "" }],
  }),
  P("aelder-0147", "Ember Boar", "Stage 1", "Ember", 110, {
    evolvesFrom: "Ember Piglet", weakness: "Tide", retreat: 3, rarity: "Uncommon", setLabel: "Heroes Ascendant 30",
    attacks: [{ name: "Super Singe", cost: ["Ember", "Ember", "Mundane"], damage: 70, text: "Your opponent's Active creature is now Burned.", effects: [{ kind: "status", status: "Burned" }] }],
  }),
  P("aelder-0148", "Ember Boar Lord", "Stage 2", "Ember", 380, {
    evolvesFrom: "Ember Boar", weakness: "Tide", retreat: 4, prize: 3, rarity: "Ultra Rare", setLabel: "Heroes Ascendant 31",
    attacks: [{ name: "Crimson Blast", cost: ["Ember", "Ember", "Mundane"], damage: 320, text: "This creature also does 60 damage to itself.", effects: [{ kind: "recoil", n: 60 }] }],
  }),
  P("aelder-0149", "Pyre Lion of the Emberdeep", "Basic", "Ember", 140, {
    weakness: "Tide", retreat: 3, rarity: "Rare", setLabel: "Heroes Ascendant 25",
    attacks: [{ name: "Flare Fall", cost: ["Ember", "Ember"], damage: 30, damageLabel: "30+", text: "If you have at least 4 Ember Reagent in play, this attack does 90 more damage.", effects: [{ kind: "bonusIfReagentInPlayAtLeast", reagent: "Ember", count: 4, bonus: 90 }] }],
  }),
  P("aelder-0150", "Lava Slug", "Basic", "Ember", 80, {
    weakness: "Tide", retreat: 2, setLabel: "Heroes Ascendant 23",
    attacks: [{ name: "Steady Firebreathing", cost: ["Ember"], damage: 20, text: "" }],
  }),
  P("aelder-0151", "Magma Snail", "Stage 1", "Ember", 130, {
    evolvesFrom: "Lava Slug", weakness: "Tide", retreat: 3, rarity: "Rare", setLabel: "Heroes Ascendant 24",
    ability: { name: "Melt Away", kind: "passive", text: "If this creature has no Reagent attached, it has no Retreat Cost.", effect: { kind: "lightfoot" } },
    attacks: [{ name: "Lava Burst", cost: ["Ember", "Ember", "Ember"], damage: 0, damageLabel: "70×", text: "Discard up to 5 Ember Reagent from this creature. This attack does 70 damage for each card you discarded in this way.", effects: [{ kind: "discardSelfReagentChoiceForDamage", max: 5, per: 70 }] }],
  }),
  P("aelder-0152", "Phoenix Alpha", "Basic", "Ember", 230, {
    weakness: "Tide", retreat: 2, prize: 2, rarity: "Ultra Rare", setLabel: "Heroes Ascendant 26",
    ability: { name: "Golden Flame", kind: "activated", text: "Once during your turn, you may attach up to 2 Brimstone Ash cards from your hand to 1 of your Benched bonded creature.", effect: { kind: "goldenPhoenixFlame" } },
    attacks: [{ name: "Shining Feathers", cost: ["Ember", "Ember", "Ember", "Ember"], damage: 160, text: "Heal 50 damage from each of your creature.", effects: [{ kind: "healAllOwn", n: 50 }] }],
  }),
  P("aelder-0153", "Fire Salamander", "Basic", "Ember", 70, {
    weakness: "Tide", retreat: 1, setLabel: "The Perfected Order 15",
    attacks: [{ name: "Ember", cost: ["Ember"], damage: 30, text: "Discard an Reagent from this creature.", effects: [{ kind: "discardReagentSelf", n: 1 }] }],
  }),
  P("aelder-0154", "Salamander Queen", "Stage 1", "Ember", 260, {
    evolvesFrom: "Fire Salamander", weakness: "Tide", retreat: 1, prize: 2, rarity: "Ultra Rare", setLabel: "The Perfected Order 16",
    attacks: [
      { name: "Nasty Plot", cost: ["Ember"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 cards and put them into your hand. Then, shuffle your deck.", effects: [{ kind: "searchAnyCard", n: 2 }] },
      { name: "Dire Nails", cost: ["Ember", "Ember"], damage: 100, text: "Your opponent's Active creature is now Burned and Poisoned. Recall Rune this creature with 1 of your Benched creature.", effects: [{ kind: "status", status: "Burned" }, { kind: "status", status: "Poisoned" }, { kind: "switchSelf" }] },
    ],
  }),
  P("aelder-0155", "Ember Robin", "Stage 1", "Ember", 90, {
    evolvesFrom: "Hearth Robin", weakness: "Storm", resistance: "War", retreat: 1, setLabel: "The Perfected Order 13",
    attacks: [{ name: "Flare", cost: ["Ember", "Ember"], damage: 60, text: "" }],
  }),
  P("aelder-0156", "Flame Falcon", "Stage 2", "Ember", 150, {
    evolvesFrom: "Ember Robin", weakness: "Storm", resistance: "War", retreat: 1, rarity: "Rare", setLabel: "The Perfected Order 14",
    ability: { name: "Sky Hunt", kind: "activated", text: "Once during your turn, you may flip a coin. If heads, discard a random card from your opponent's hand.", effect: { kind: "huntFromTheThermals" } },
    attacks: [{ name: "Fire Wing", cost: ["Ember", "Ember"], damage: 110, text: "" }],
  }),

  // ---------- Emberloft (City 3): Mundane flying ----------
  P("aelder-0157", "Hearth Robin", "Basic", "Mundane", 60, {
    weakness: "Storm", resistance: "War", retreat: 1, setLabel: "The Perfected Order 66",
    attacks: [
      { name: "Chirp", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 creature that have War Resistance, reveal them, and put them into your hand. Then, shuffle your deck.", effects: [{ kind: "searchCreatureToHand", n: 2, resistance: "War" }] },
      { name: "Peck", cost: ["Mundane", "Mundane"], damage: 20, text: "" },
    ],
  }),
  P("aelder-0158", "Hedge Sparrow", "Basic", "Mundane", 60, {
    weakness: "Storm", resistance: "War", retreat: 1, setLabel: "Ascension Rising 102",
    attacks: [{ name: "Pluck", cost: ["Mundane"], damage: 10, text: "Before doing damage, discard all creature Gears from your opponent's Active creature.", effects: [{ kind: "discardOpponentGears" }] }],
  }),
  P("aelder-0159", "Dread Sparrowhawk", "Stage 1", "Mundane", 100, {
    evolvesFrom: "Hedge Sparrow", weakness: "Storm", resistance: "War", retreat: 1, rarity: "Uncommon", setLabel: "Ascension Rising 103",
    attacks: [{ name: "Repeating Drill", cost: ["Mundane"], damage: 0, damageLabel: "30×", text: "Flip 5 coins. This attack does 30 damage for each heads.", effects: [{ kind: "coinBonus", flips: 5, perHeads: 30 }] }],
  }),
  P("aelder-0160", "Post Bird of Kingsport", "Basic", "Mundane", 90, {
    weakness: "Storm", resistance: "War", retreat: 1, setLabel: "Ascension Rising 105",
    attacks: [
      { name: "Quick Gift", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Search your deck for a card and put it into your hand. Then, shuffle your deck.", effects: [{ kind: "searchAnyCard" }] },
      { name: "Gentle Slap", cost: ["Mundane", "Mundane"], damage: 30, text: "" },
    ],
  }),
  P("aelder-0161", "Kingsport Starling", "Basic", "Mundane", 60, {
    weakness: "Storm", resistance: "War", retreat: 1, setLabel: "Heroes Ascendant 168",
    attacks: [
      { name: "Minor Errand-Running", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Search your deck for up to 2 Basic Reagent cards, reveal them, and put them into your hand. Then, shuffle your deck.", effects: [{ kind: "searchReagentToHand", n: 2 }] },
      { name: "Glide", cost: ["Mundane"], damage: 10, text: "" },
    ],
  }),
  P("aelder-0162", "Greater Starling", "Stage 1", "Mundane", 90, {
    evolvesFrom: "Kingsport Starling", weakness: "Storm", resistance: "War", retreat: 1, rarity: "Uncommon", setLabel: "Heroes Ascendant 169",
    attacks: [
      { name: "Flap", cost: ["Mundane"], damage: 20, text: "" },
      { name: "Razor Wing", cost: ["Mundane", "Mundane"], damage: 50, text: "" },
    ],
  }),
  P("aelder-0163", "Starling Hawk", "Stage 2", "Mundane", 150, {
    evolvesFrom: "Greater Starling", weakness: "Storm", resistance: "War", retreat: 1, rarity: "Rare", setLabel: "Heroes Ascendant 170",
    attacks: [
      { name: "Facade", cost: ["Mundane"], damage: 60, damageLabel: "60+", text: "If this creature is Burned or Poisoned, this attack does 100 more damage.", effects: [{ kind: "bonusIfSelfStatus", statuses: ["Burned", "Poisoned"], n: 100 }] },
      { name: "Feathery Strike", cost: ["Mundane", "Mundane", "Mundane"], damage: 150, text: "Discard 2 Reagent from this creature. This attack also does 50 damage to 1 of your opponent's Benched creature. (Don't apply Weakness and Resistance for Benched creature.)", effects: [{ kind: "discardReagentSelf", n: 2 }, { kind: "benchDamage", n: 50 }] },
    ],
  }),
  P("aelder-0164", "Hearth Imp", "Basic", "Mundane", 70, {
    weakness: "Storm", resistance: "War", retreat: 1, setLabel: "Heroes Ascendant 171",
    ability: { name: "Fan Call", kind: "activated", oncePerName: true, text: "Once during your first turn, you may search your deck for up to 3 Mundane creature with 100 HP or less, reveal them, and put them into your hand. Then, shuffle your deck. You can't use more than 1 Fan Call Ability each turn.", effect: { kind: "hearthCall" } },
    attacks: [{ name: "Assault Landing", cost: ["Mundane"], damage: 70, text: "If there is no Grounds in play, this attack does nothing.", effects: [{ kind: "requiresGrounds" }] }],
  }),
  P("aelder-0165", "Eaglet of Courage", "Basic", "Mundane", 70, {
    weakness: "Storm", resistance: "War", retreat: 1, setLabel: "Heroes Ascendant 173",
    attacks: [{ name: "Peck the Wound", cost: ["Mundane", "Mundane"], damage: 20, damageLabel: "20+", text: "If your opponent's Active creature already has any damage counters on it, this attack does 80 more damage.", effects: [{ kind: "bonusIfDamaged", who: "defending", n: 80 }] }],
  }),
  P("aelder-0166", "Eagle of Courage", "Stage 1", "Mundane", 130, {
    evolvesFrom: "Eaglet of Courage", weakness: "Storm", resistance: "War", retreat: 1, rarity: "Uncommon", setLabel: "Heroes Ascendant 174",
    attacks: [
      { name: "Clutch", cost: ["Mundane", "Mundane"], damage: 50, text: "During your opponent's next turn, the Defending creature can't retreat.", effects: [{ kind: "cantRetreatNextTurn" }] },
      { name: "Brave Bird", cost: ["Mundane", "Mundane", "Mundane"], damage: 120, text: "This creature also does 30 damage to itself.", effects: [{ kind: "recoil", n: 30 }] },
    ],
  }),
  P("aelder-0167", "Dock Cormorant", "Basic", "Mundane", 110, {
    weakness: "Storm", resistance: "War", retreat: 1, rarity: "Uncommon", setLabel: "Heroes Ascendant 177",
    attacks: [{ name: "Fickle Spitting", cost: ["Mundane"], damage: 120, text: "If your opponent doesn't have exactly 3 or 4 Prize cards remaining, this attack does nothing.", effects: [{ kind: "prizeCountGate", counts: [3, 4] }] }],
  }),
  P("aelder-0168", "Library Owlet", "Basic", "Mundane", 70, {
    weakness: "Storm", resistance: "War", retreat: 1, setLabel: "Crown of Stars 114 · Classic",
    attacks: [{ name: "Triple Stab", cost: ["Mundane"], damage: 0, damageLabel: "10×", text: "Flip 3 coins. This attack does 10 damage for each heads.", effects: [{ kind: "coinBonus", flips: 3, perHeads: 10 }] }],
  }),
  P("aelder-0169", "Library Night Owl", "Stage 1", "Mundane", 100, {
    evolvesFrom: "Library Owlet", weakness: "Storm", resistance: "War", retreat: 1, rarity: "Rare", setLabel: "Crown of Stars 115 · Classic",
    ability: { name: "Jewel Seeker", kind: "triggered", text: "Once during your turn, when you play this creature from your hand to evolve 1 of your creature, you may search your deck for up to 2 Duelist cards, reveal them, and put them into your hand. Then, shuffle your deck.", effect: { kind: "seekerOfBrightThings" } },
    attacks: [{ name: "Speed Wing", cost: ["Mundane", "Mundane"], damage: 60, text: "" }],
  }),
  P("aelder-0170", "Grandfather Wyrm", "Basic", "Mundane", 130, {
    weakness: "War", retreat: 2, rarity: "Uncommon", setLabel: "Heroes Ascendant 176",
    attacks: [
      { name: "Gentle Slap", cost: ["Mundane", "Mundane"], damage: 50, text: "" },
      { name: "Dragon Strike", cost: ["Mundane", "Mundane", "Mundane"], damage: 120, text: "During your next turn, this creature can't use Dragon Strike.", effects: [{ kind: "cannotUseNextTurn" }] },
    ],
  }),

  // Gold chase variants (same name/stats, gold/rainbow chase styling):
  // every Ascension Rising Alpha plus the other Alpha chases, each with its own
  // etched-gold-on-prismatic-rainbow default art (default-art.ts).
  // IDs are additive — existing saves/collections/decks stay valid, and
  // the booster Gold slot draws from all of them.
  ...([
    "aelder-0002", "aelder-0003", "aelder-0012", "aelder-0020",
    "aelder-0030", "aelder-0036", "aelder-0049", "aelder-0052",
    "aelder-0054", "aelder-0013", "aelder-0022", "aelder-0031", "aelder-0035",
    "aelder-0037", "aelder-0042", "aelder-0046", "aelder-0056", "aelder-0057", "aelder-0060",
    "aelder-0067", "aelder-0069", "aelder-0071", "aelder-0073",
    "aelder-0021",
    "aelder-0102", "aelder-0103", "aelder-0105",
    "aelder-0130", "aelder-0131", "aelder-0132",
    "aelder-0143", "aelder-0145", "aelder-0148",
    "aelder-0152", "aelder-0154",
  ] as const).map(
    (baseId, i): CardDef => ({
      id: `aelder-${String(171 + i).padStart(4, "0")}`, name: baseId, category: "Creature", sub: "Basic",
      prize: 3, rarity: "Gilded Hyper Rare", attacks: [], setLabel: "Gilded Chase",
    }),
  ),

  // ---------- Duelists ----------
  T("aelder-0206", "Archivist Fenwick's Research", "Patron", "Uncommon",
    "Discard your hand and draw 7 cards.", { kind: "discardHandDraw", n: 7 }),
  T("aelder-0207", "Tamsin, Bard of the Blue Boar", "Patron", "Rare",
    "Each player shuffles their hand into their deck and draws a card for each of their remaining Prize cards.", { kind: "shuffleHandDrawPrizes" }),
  T("aelder-0208", "Captain Rowan's Orders", "Patron", "Rare",
    "Recall Rune 1 of your opponent's Benched creature with their Active creature.", { kind: "gust" }),
  T("aelder-0209", "Quartermaster Blythe", "Patron", "Uncommon",
    "Search your deck for an Item card or a creature Gear card, reveal it, and put it into your hand.", { kind: "searchItemOrGear" }),
  T("aelder-0210", "Mira, Guild Scribe", "Patron", "Uncommon",
    "Shuffle your hand into your deck. Then, draw 6 cards. If you have exactly 6 Prize cards remaining, draw 8 cards instead.", { kind: "shuffleHandDraw", n: 6, nIfFullPrizes: 8 }),
  T("aelder-0211", "Master Aldric", "Patron", "Uncommon",
    "Search your deck for an Evolution creature, reveal it, and put it into your hand.", { kind: "searchCreature", filter: "evolution", to: "hand" }),
  T("aelder-0212", "Summoning Crystal", "Item", "Uncommon",
    "Discard 2 cards from your hand. Search your deck for a creature, reveal it, and put it into your hand.", { kind: "searchCreature", filter: "any", to: "hand", discardCost: 2 }),
  T("aelder-0213", "Herdsman's Call", "Item", "Common",
    "Search your deck for a Basic creature and put it onto your Bench.", { kind: "searchCreature", filter: "basic", to: "bench" }),
  T("aelder-0214", "Stablehand's Mash", "Item", "Common",
    "Search your deck for up to 2 Basic creature with 70 HP or less and put them onto your Bench.", { kind: "searchBasicsBench", maxHp: 70, n: 2 }),
  T("aelder-0215", "Elixir of Growth", "Item", "Uncommon",
    "Choose 1 of your Basic creature in play. If you have a Stage 2 card in your hand that evolves from that creature, put it onto that creature to evolve it. (Can't be used on a creature played this turn or during your first turn.)", { kind: "elixirOfGrowth" }),
  T("aelder-0216", "Recall Rune", "Item", "Common",
    "Recall Rune your Active creature with 1 of your Benched creature.", { kind: "switchOwn" }),
  T("aelder-0217", "Healing Draught", "Item", "Common",
    "Heal 30 damage from 1 of your creature.", { kind: "healCreature", n: 30 }),
  T("aelder-0218", "Dragnet of the Docks", "Item", "Common",
    "Shuffle up to 3 creature and/or Basic Reagent cards from your discard pile into your deck.", { kind: "recoverFromDiscard", n: 3, mode: "shuffleDeck" }),
  T("aelder-0219", "Reagent Pouch", "Item", "Common",
    "Put up to 2 Basic Reagent cards from your discard pile into your hand.", { kind: "reagentFromDiscard", n: 2 }),
  T("aelder-0220", "Soul Vessel", "Item", "Uncommon",
    "Discard a card from your hand. Search your deck for up to 2 Basic Reagent cards and put them into your hand.", { kind: "searchReagent", n: 2, discardCost: 1 }),
  T("aelder-0221", "Resurrection Scroll", "Item", "Common",
    "Put a creature or a Basic Reagent card from your discard pile into your hand.", { kind: "recoverFromDiscard", n: 1, mode: "toHand" }),
  T("aelder-0222", "Adventurers' Guild Roster", "Item", "Uncommon",
    "Search your deck for a creature that doesn't have a Rule Box, reveal it, and put it into your hand. Then, shuffle your deck. (Alpha creature have Rule Boxes.)",
    { kind: "searchCreature", filter: "noRuleBox", to: "hand" }, { setLabel: "The Perfected Order 81" }),
  T("aelder-0223", "Bailiff's Summons", "Item", "Ultra Rare",
    "ACE SPEC. Recall Rune 1 of your opponent's Benched creature with their Active creature. Then, switch your Active creature with 1 of your Benched creature.", { kind: "gustAndSwitch" }),

  T("aelder-0224", "Dockside Seine", "Item", "Uncommon",
    "Choose 1 or both: Shuffle up to 3 Tide creature from your discard pile into your deck. Shuffle up to 3 Spring Water cards from your discard pile into your deck.",
    { kind: "docksideSeine" }, { setLabel: "Chaos Unbound 78" }),
  T("aelder-0225", "Healer Anselma of Kingsport", "Patron", "Uncommon",
    "Heal all damage from 1 of your Ascension Rising Alpha creature. If you healed any damage in this way, put all Reagent attached to that creature into your hand.",
    { kind: "healerAnselmaOfKingsport" }, { setLabel: "Ascension Rising 132" }),
  T("aelder-0226", "Ferryman of the Strait", "Patron", "Common",
    "Recall Rune your Active creature with 1 of your Benched creature. If you do, draw cards until you have 5 cards in your hand.",
    { kind: "switchOwnDrawUntil", n: 5 }, { setLabel: "Heroes Ascendant 200" }),

  // Stillfist Sanctuary Duelists (original designs for this game)
  T("aelder-0227", "Bell of the Abbey of Mercy", "Item", "Uncommon",
    "Heal 30 damage from 1 of your creature, and it recovers from all Special Conditions.",
    { kind: "healAndCure", n: 30 }, { setLabel: "Stillfist Sanctuary" }),
  T("aelder-0228", "Guildmaster's Lesson", "Patron", "Rare",
    "Search your deck for up to 2 creature of different types, reveal them, and put them into your hand. Then, shuffle your deck.",
    { kind: "searchTwoFamilies" }, { setLabel: "Stillfist Sanctuary" }),

  // Emberloft Duelists (original designs for this game)
  T("aelder-0229", "Cinder Pellet", "Item", "Common",
    "Heal 40 damage from 1 of your creature, and it recovers from all Special Conditions.",
    { kind: "healAndCure", n: 40 }, { setLabel: "Emberloft" }),
  T("aelder-0230", "Forge-Tender's Stoke", "Patron", "Uncommon",
    "Put up to 2 Basic Reagent cards from your discard pile into your hand.",
    { kind: "reagentFromDiscard", n: 2 }, { setLabel: "Emberloft" }),

  // Gears
  T("aelder-0231", "Sash of Second Wind", "Gear", "Uncommon",
    "If the creature this card is attached to would be Knocked Out by damage from an attack, it is not Knocked Out and its remaining HP becomes 10. Then, discard this card.",
    { kind: "healCreature", n: 0 }, { gearEffect: { focusSash: true }, setLabel: "Stillfist Sanctuary" }),
  T("aelder-0232", "Charm of Courage", "Gear", "Uncommon",
    "The creature this card is attached to gets +50 HP.", { kind: "healCreature", n: 0 }, { gearEffect: { hpBonus: 50 } }),
  T("aelder-0233", "Cape of Valorgate Courage", "Gear", "Ultra Rare",
    "ACE SPEC. The creature this card is attached to gets +100 HP.", { kind: "healCreature", n: 0 }, { gearEffect: { hpBonus: 100 } }),
  T("aelder-0234", "Dockside Lifeboard", "Gear", "Common",
    "The Retreat Cost of the creature this card is attached to is 1 less.", { kind: "healCreature", n: 0 }, { gearEffect: { retreatReduction: 1 } }),
  T("aelder-0235", "Ogre-Might Band", "Gear", "Uncommon",
    "Attacks used by the creature this card is attached to do 20 more damage to your opponent's Active creature.", { kind: "healCreature", n: 0 }, { gearEffect: { damageBonus: 20 } }),
  T("aelder-0236", "Boots of Fleetness", "Gear", "Uncommon",
    "The Retreat Cost of the creature this card is attached to is 2 less.", { kind: "healCreature", n: 0 }, { gearEffect: { retreatReduction: 2 }, setLabel: "Ebon Bolt 79" }),
  T("aelder-0237", "Harpy Feather Talisman", "Gear", "Uncommon",
    "The creature this card is attached to gets +20 HP and its Retreat Cost is 1 less.",
    { kind: "healCreature", n: 0 }, { gearEffect: { hpBonus: 20, retreatReduction: 1 }, setLabel: "Emberloft" }),

  // Groundss
  T("aelder-0238", "East Forest Grove", "Grounds", "Uncommon",
    "Once during each player's turn, that player may search their deck for a Basic creature and put it onto their Bench.", { kind: "healCreature", n: 0 }, { groundsEffect: { kind: "searchBasicBench" } }),
  T("aelder-0239", "The Dueling Pit of Warhaven", "Grounds", "Uncommon",
    "Once during each player's turn, that player may search their deck for a Grave creature and put it into their hand.", { kind: "healCreature", n: 0 }, { groundsEffect: { kind: "searchFamilyHand", type: "Grave" } }),
  T("aelder-0240", "Kingsport Healer's Hall", "Grounds", "Rare",
    "Once during each player's turn, that player may heal 20 damage from their Active creature.", { kind: "healCreature", n: 0 }, { groundsEffect: { kind: "healActive", n: 20 } }),
  T("aelder-0241", "Oreholm Strait Shallows", "Grounds", "Uncommon",
    "Once during each player's turn, that player may switch their Active Tide creature with 1 of their Benched Tide creature.",
    { kind: "healCreature", n: 0 }, { groundsEffect: { kind: "switchTide" }, setLabel: "Ascension Rising 129" }),

  T("aelder-0242", "Abbey of Mercy Garden", "Grounds", "Uncommon",
    "The Retreat Cost of each Arcane creature and each War creature in play is 1 less.",
    { kind: "healCreature", n: 0 }, { groundsEffect: { kind: "retreatReductionFamilies", types: ["Arcane", "War"], n: 1 }, setLabel: "Stillfist Sanctuary" }),
  T("aelder-0243", "Thermals of the Ash Roost", "Grounds", "Uncommon",
    "The Retreat Cost of each Ember creature and each Mundane creature in play is 1 less.",
    { kind: "healCreature", n: 0 }, { groundsEffect: { kind: "retreatReductionFamilies", types: ["Ember", "Mundane"], n: 1 }, setLabel: "Emberloft" }),

  // ---------- Thirtieth Celebration evolution bases (regular pool) ----------
  // Obtainable from regular packs so the Thirtieth Celebration evolutions
  // are playable; NOT in the Thirtieth Celebration pack (no artTier).
  P("aelder-0244", "Corpser Seedpod", "Basic", "Wild", 60, {
    weakness: "Ember", retreat: 1, setLabel: "Evolved Realms",
    attacks: [{ name: "Absorb", cost: ["Wild"], damage: 10, text: "Heal 10 damage from this creature.", effects: [{ kind: "healSelf", n: 10 }] }],
  }),
  P("aelder-0245", "Storm Newt", "Basic", "Storm", 60, {
    weakness: "War", retreat: 1, setLabel: "Storm Surge",
    attacks: [{ name: "Nuzzle", cost: ["Storm"], damage: 10, text: "Flip a coin. If heads, your opponent's Active creature is now Paralyzed.", effects: [{ kind: "statusCoin", status: "Paralyzed" }] }],
  }),
  P("aelder-0246", "Candle Shade", "Basic", "Ember", 60, {
    weakness: "Tide", retreat: 1, setLabel: "Masquerade at Dusk",
    attacks: [{ name: "Singe", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Your opponent's Active creature is now Burned.", effects: [{ kind: "status", status: "Burned" }] }],
  }),
  P("aelder-0247", "Lantern Wraith", "Stage 1", "Ember", 90, {
    evolvesFrom: "Candle Shade", weakness: "Tide", retreat: 1, rarity: "Uncommon", setLabel: "Masquerade at Dusk",
    attacks: [
      { name: "Flame Charge", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Search your deck for a Brimstone Ash card and attach it to this creature. Then, shuffle your deck.", effects: [{ kind: "attachFromDeckSelf", reagent: "Ember", n: 1 }] },
      { name: "Flare", cost: ["Ember", "Mundane"], damage: 40, text: "" },
    ],
  }),
  P("aelder-0248", "Grey Wolf Pup", "Basic", "War", 70, {
    weakness: "Wild", retreat: 1, setLabel: "Evolved Realms",
    attacks: [{ name: "Rock Throw", cost: ["War"], damage: 20, text: "" }],
  }),
  P("aelder-0249", "Vault Wraith", "Basic", "Forge", 60, {
    weakness: "Ember", resistance: "Wild", retreat: 1, setLabel: "Evolved Realms",
    attacks: [{ name: "Astonish", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Flip a coin. If heads, discard a random card from your opponent's hand.", effects: [{ kind: "coinDiscardOpponentHand" }] }],
  }),
  P("aelder-0250", "Scaled Whelp", "Basic", "Dragon", 60, {
    retreat: 1, setLabel: "Crown of Stars",
    attacks: [{ name: "Headbutt", cost: ["War"], damage: 20, text: "" }],
  }),
  P("aelder-0251", "Scaled Knight", "Stage 1", "Dragon", 90, {
    evolvesFrom: "Scaled Whelp", retreat: 1, rarity: "Uncommon", setLabel: "Crown of Stars",
    attacks: [{ name: "Dragon Claw", cost: ["War", "Mundane"], damage: 50, text: "" }],
  }),
  P("aelder-0252", "Barn Mice", "Basic", "Mundane", 50, {
    weakness: "War", retreat: 1, setLabel: "Evolved Realms",
    attacks: [{ name: "Call for Family", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Search your deck for a Barn Mice and put it onto your Bench. Then, shuffle your deck.", effects: [{ kind: "searchBenchBasics", n: 1, name: "Barn Mice" }] }],
  }),
  P("aelder-0253", "Wyvern Hatchling", "Basic", "Dragon", 60, {
    retreat: 1, setLabel: "The Shared Road",
    attacks: [{ name: "Bite", cost: ["Mundane"], damage: 20, text: "" }],
  }),
  P("aelder-0254", "Wyvern Chrysalis", "Stage 1", "Dragon", 100, {
    evolvesFrom: "Wyvern Hatchling", retreat: 2, rarity: "Uncommon", setLabel: "The Shared Road",
    attacks: [{ name: "Ram", cost: ["Mundane", "Mundane"], damage: 40, text: "" }],
  }),
  P("aelder-0255", "House Cat", "Basic", "Mundane", 60, {
    weakness: "War", retreat: 1, setLabel: "Crimson and Amethyst",
    attacks: [
      { name: "Sing", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Flip a coin. If heads, your opponent's Active creature is now Asleep.", effects: [{ kind: "statusCoin", status: "Asleep" }] },
      { name: "Tackle", cost: ["Mundane", "Mundane"], damage: 20, text: "" },
    ],
  }),
  P("aelder-0256", "Mine Whelp", "Basic", "War", 60, {
    weakness: "Wild", retreat: 1, setLabel: "Blackglass Flames",
    attacks: [{ name: "Bite", cost: ["War"], damage: 20, text: "" }],
  }),
  P("aelder-0257", "Mine Chrysalis", "Stage 1", "Grave", 80, {
    evolvesFrom: "Mine Whelp", weakness: "War", resistance: "Arcane", retreat: 1, rarity: "Uncommon", setLabel: "Return of the Ashen Guild 40",
    attacks: [{ name: "Poison Jab", cost: ["Grave", "Mundane"], damage: 30, text: "Your opponent's Active creature is now Poisoned.", effects: [{ kind: "status", status: "Poisoned" }] }],
  }),
  P("aelder-0258", "Spiderfolk Drone", "Basic", "Wild", 70, {
    weakness: "Ember", retreat: 1, setLabel: "The First Bestiary",
    attacks: [{ name: "Fury Cutter", cost: ["Wild"], damage: 10, damageLabel: "10+", text: "Flip a coin. If heads, this attack does 20 more damage.", effects: [{ kind: "coinBonus", flips: 1, perHeads: 20 }] }],
  }),
  P("aelder-0259", "Lodestone Sprite", "Basic", "Forge", 60, {
    weakness: "Ember", resistance: "Wild", retreat: 1, setLabel: "Crown of Stars",
    attacks: [{ name: "Take Down", cost: ["Forge"], damage: 30, text: "This creature also does 10 damage to itself.", effects: [{ kind: "recoil", n: 10 }] }],
  }),
  P("aelder-0260", "Lodestone Golem", "Stage 1", "Forge", 100, {
    evolvesFrom: "Lodestone Sprite", weakness: "Ember", resistance: "Wild", retreat: 2, rarity: "Uncommon", setLabel: "Crown of Stars",
    attacks: [{ name: "Forge Claw", cost: ["Forge", "Mundane"], damage: 40, text: "" }],
  }),
  P("aelder-0261", "Pearl Sea Wyrm", "Basic", "Tide", 110, {
    weakness: "Storm", retreat: 2, rarity: "Rare", setLabel: "Encounters of Legend 26",
    ability: A("Transback", "triggered",
      "Once during your turn, when you put this creature from your hand onto your Bench, you may switch it with your Active creature.",
      { kind: "pearlTideReturn" }),
    attacks: [{ name: "Spacial Rend", cost: ["Tide", "Tide", "Mundane"], damage: 80, text: "" }],
  }),
  P("aelder-0262", "Pixie Duchess", "Basic", "Arcane", 170, {
    weakness: "Forge", resistance: "Grave", retreat: 2, prize: 2, ruleBox: true, rarity: "Ultra Rare", setLabel: "Clash of Ancients 105",
    attacks: [
      { name: "Shining Wind", cost: ["Arcane", "Mundane"], damage: 50, text: "Heal 30 damage from this creature.", effects: [{ kind: "healSelf", n: 30 }] },
      { name: "Life Leap", cost: ["Arcane", "Mundane", "Mundane"], damage: 110, text: "" },
    ],
  }),
  P("aelder-0263", "Lizardman Shaman", "Stage 2", "Tide", 130, {
    evolvesFrom: "Lizardman Warrior", weakness: "Wild", retreat: 1, rarity: "Rare", setLabel: "Sundering Point 40",
    ability: A("Water Shuriken", "activated",
      "Once during your turn, you may discard a Spring Water card from your hand. If you do, put 3 damage counters on 1 of your opponent's creature.",
      { kind: "mortalThrowingStar", counters: 3, activeOnly: false }),
    attacks: [{ name: "Mist Slash", cost: ["Tide"], damage: 50, ignoreEffects: true, text: "This attack's damage isn't affected by any effects on your opponent's Active creature." }],
  }),
  P("aelder-0264", "Star Wisp", "Basic", "Arcane", 60, {
    weakness: "Grave", resistance: "War", retreat: 1, setLabel: "Storm Surge",
    attacks: [{ name: "Teleport", cost: ["Mundane"], damage: 10, text: "Recall Rune this creature with 1 of your Benched creature.", effects: [{ kind: "switchSelf" }] }],
  }),
  P("aelder-0265", "Waystone Chrysalis", "Stage 1", "Arcane", 90, {
    evolvesFrom: "Star Wisp", weakness: "Grave", resistance: "War", retreat: 2, rarity: "Uncommon", setLabel: "Storm Surge",
    attacks: [{ name: "Psybeam", cost: ["Arcane"], damage: 30, text: "Flip a coin. If heads, your opponent's Active creature is now Confused.", effects: [{ kind: "statusCoin", status: "Confused" }] }],
  }),
  P("aelder-0266", "Imp Prince, Veiled", "Basic", "Arcane", 70, {
    weakness: "Grave", resistance: "War", retreat: 0, prize: 2, ruleBox: true, rarity: "Ultra Rare", setLabel: "The Guildbond 113",
    attacks: [{ name: "Arcane Leap", cost: ["Arcane"], damage: 70, text: "Recall Rune this creature with 1 of your Benched creature.", effects: [{ kind: "switchSelf" }] }],
  }),
  P("aelder-0267", "Shrine Elder Alpha", "Basic", "Mundane", 220, {
    weakness: "War", retreat: 2, prize: 2, ruleBox: true, rarity: "Ultra Rare", setLabel: "The Brilliant Sky 122",
    attacks: [
      { name: "Trinity Charge", cost: ["Mundane", "Mundane"], damage: 0, damageLabel: "—", text: "Search your deck for up to 3 Basic Reagent cards and attach them to your creature V in any way you like. Then, shuffle your deck.", effects: [{ kind: "searchAttachReagentDeck", n: 3, target: "legendary" }] },
      { name: "Power Edge", cost: ["Mundane", "Mundane", "Mundane"], damage: 130, text: "" },
    ],
  }),

  // ---------- Thirtieth Celebration: Illustration Rares 129–146 ----------
  P("aelder-0268", "Ashenmere Palm Reaper", "Stage 1", "Wild", 150, {
    ...M_IR, evolvesFrom: "Corpser Seedpod", weakness: "Ember", retreat: 4, setLabel: "Thirtieth Celebration 129",
    ability: A("Scale Up", "passive",
      "If this creature has 6 or more Wild Reagent attached to it, it gets +250 HP.",
      { kind: "toweringGrowth", reagent: "Wild", count: 6, hp: 250 }),
    attacks: [{ name: "Ascended Drain", cost: ["Wild", "Mundane", "Mundane", "Mundane"], damage: 150, text: "Heal 50 damage from this creature.", effects: [{ kind: "healSelf", n: 50 }] }],
  }),
  P("aelder-0269", "Ash Phoenix", "Basic", "Ember", 120, {
    ...M_IR, weakness: "Tide", retreat: 1, setLabel: "Thirtieth Celebration 130",
    ability: A("Fiery Flapping", "activated",
      "Once during your turn, if Frost Phoenix and Storm Roc are in play, you may attach a Brimstone Ash card from your hand to this creature.",
      { kind: "birdFlapping", reagent: "Ember", allies: ["Frost Phoenix", "Storm Roc"] }),
    attacks: [{ name: "Fire Spin", cost: ["Ember", "Ember", "Mundane"], damage: 130, text: "Discard 2 Reagent from this creature.", effects: [{ kind: "discardReagentSelf", n: 2 }] }],
  }),
  P("aelder-0270", "Kraken Calf", "Basic", "Tide", 130, {
    ...M_IR, weakness: "Forge", retreat: 2, setLabel: "Thirtieth Celebration 131",
    attacks: [
      { name: "Ferry Across", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Search your deck for a Patron card, reveal it, and put it into your hand. Then, shuffle your deck.", effects: [{ kind: "searchPatronToHand" }] },
      { name: "Ice Beam", cost: ["Tide", "Mundane", "Mundane"], damage: 80, text: "Flip a coin. If heads, your opponent's Active creature is now Paralyzed.", effects: [{ kind: "statusCoin", status: "Paralyzed" }] },
    ],
  }),
  P("aelder-0271", "Frost Phoenix", "Basic", "Tide", 120, {
    ...M_IR, weakness: "Forge", retreat: 1, setLabel: "Thirtieth Celebration 132",
    ability: A("Frosty Flapping", "activated",
      "Once during your turn, if Ash Phoenix and Storm Roc are in play, you may attach a Spring Water card from your hand to this creature.",
      { kind: "birdFlapping", reagent: "Tide", allies: ["Ash Phoenix", "Storm Roc"] }),
    attacks: [{ name: "Hail", cost: ["Tide", "Tide", "Mundane"], damage: 0, damageLabel: "30", text: "This attack does 30 damage to each of your opponent's creature.", effects: [{ kind: "damageEachOpponent", n: 30, applyWeakResist: true }] }],
  }),
  P("aelder-0272", "Storm Roc", "Basic", "Storm", 120, {
    ...M_IR, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration 133",
    ability: A("Flash-Pop Flapping", "activated",
      "Once during your turn, if Ash Phoenix and Frost Phoenix are in play, you may attach a Storm Pearl card from your hand to this creature.",
      { kind: "birdFlapping", reagent: "Storm", allies: ["Ash Phoenix", "Frost Phoenix"] }),
    attacks: [{ name: "Thundering Storm", cost: ["Storm", "Storm", "Storm", "Mundane"], damage: 210, text: "This creature also does 60 damage to itself.", effects: [{ kind: "recoil", n: 60 }] }],
  }),
  P("aelder-0273", "Storm Newt Elder", "Stage 1", "Storm", 140, {
    ...M_IR, evolvesFrom: "Storm Newt", weakness: "War", retreat: 2, setLabel: "Thirtieth Celebration 134",
    attacks: [
      { name: "Light Punch", cost: ["Storm"], damage: 40, text: "" },
      { name: "Thunderous Bolt", cost: ["Storm", "Mundane", "Mundane"], damage: 150, text: "During your next turn, this creature can't attack.", effects: [{ kind: "cannotAttackNextTurn" }] },
    ],
  }),
  P("aelder-0274", "Storm Granary Mouse", "Basic", "Storm", 70, {
    ...M_IR, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration 135",
    attacks: [
      { name: "Select a Snack", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Discard the top 3 cards of your deck, then put 1 of those cards into your hand.", effects: [{ kind: "discardTopPickOne", mill: 3 }] },
      { name: "Slap", cost: ["Storm"], damage: 30, text: "" },
    ],
  }),
  P("aelder-0275", "Drifting Soul", "Basic", "Arcane", 70, {
    ...M_IR, weakness: "Grave", resistance: "War", retreat: 1, setLabel: "Thirtieth Celebration 136",
    attacks: [{ name: "Float Up", cost: ["Arcane"], damage: 20, text: "You may shuffle this creature and all attached cards into your deck.", effects: [{ kind: "shuffleSelfIntoDeck" }] }],
  }),
  P("aelder-0276", "Chandelier Spectre", "Stage 2", "Arcane", 140, {
    ...M_IR, evolvesFrom: "Lantern Wraith", weakness: "Grave", resistance: "War", retreat: 2, setLabel: "Thirtieth Celebration 137",
    attacks: [{ name: "Eerie Glow", cost: ["Arcane", "Arcane"], damage: 130, text: "Your opponent's Active creature is now Burned and Confused.", effects: [{ kind: "status", status: "Burned" }, { kind: "status", status: "Confused" }] }],
  }),
  P("aelder-0277", "Dire Wolf", "Stage 1", "War", 130, {
    ...M_IR, evolvesFrom: "Grey Wolf Pup", weakness: "Wild", retreat: 2, setLabel: "Thirtieth Celebration 138",
    attacks: [
      { name: "Counter", cost: ["War"], damage: 10, damageLabel: "10+", text: "This attack does 10 damage plus the amount of damage this creature took from attacks during your opponent's last turn.", effects: [{ kind: "bonusLastTurnDamageTaken" }] },
      { name: "Boulder Crush", cost: ["War", "War"], damage: 80, text: "" },
    ],
  }),
  P("aelder-0278", "Graveyard Cat", "Basic", "Grave", 60, {
    ...M_IR, weakness: "Wild", retreat: 1, setLabel: "Thirtieth Celebration 139",
    attacks: [{ name: "Pay Day", cost: [], damage: 10, text: "Draw a card.", effects: [{ kind: "draw", n: 1 }] }],
  }),
  P("aelder-0279", "Cutpurse Whelp", "Basic", "Grave", 80, {
    ...M_IR, weakness: "Wild", retreat: 2, setLabel: "Thirtieth Celebration 140",
    attacks: [
      { name: "Nitpick", cost: ["Grave"], damage: 0, damageLabel: "—", text: "Your opponent shuffles their hand into their deck and draws 4 cards.", effects: [{ kind: "oppShuffleHandDraw", n: 4 }] },
      { name: "Corkscrew Punch", cost: ["Grave", "Mundane"], damage: 30, text: "" },
    ],
  }),
  P("aelder-0280", "Forge Cat", "Basic", "Forge", 70, {
    ...M_IR, weakness: "Ember", resistance: "Wild", retreat: 1, setLabel: "Thirtieth Celebration 141",
    attacks: [
      { name: "Pay Day", cost: ["Mundane"], damage: 10, text: "Draw a card.", effects: [{ kind: "draw", n: 1 }] },
      { name: "Treasure Rush", cost: ["Forge"], damage: 0, damageLabel: "10×", text: "This attack does 10 damage for each card in your hand.", effects: [{ kind: "scalePerHandCard", per: 10 }] },
    ],
  }),
  P("aelder-0281", "Golden Vault Lord", "Stage 1", "Forge", 130, {
    ...M_IR, evolvesFrom: "Vault Wraith", weakness: "Ember", resistance: "Wild", retreat: 2, setLabel: "Thirtieth Celebration 142",
    attacks: [
      { name: "Celebration", cost: ["Forge"], damage: 0, damageLabel: "—", text: "If you have exactly 30 cards in your hand, take 2 Prize cards. If you do, shuffle your hand into your deck.", effects: [{ kind: "thirtiethCelebration" }] },
      { name: "Triple Smash", cost: ["Forge"], damage: 0, damageLabel: "50×", text: "Flip 3 coins. This attack does 50 damage for each heads.", effects: [{ kind: "coinBonus", flips: 3, perHeads: 50 }] },
    ],
  }),
  P("aelder-0282", "Scaled Warlord", "Stage 2", "Dragon", 180, {
    ...M_IR, evolvesFrom: "Scaled Knight", retreat: 2, setLabel: "Thirtieth Celebration 143",
    attacks: [{ name: "Blazing Uppercut", cost: ["Storm", "War", "Mundane"], damage: 250, text: "" }],
  }),
  P("aelder-0283", "Alley Cat", "Basic", "Mundane", 60, {
    ...M_IR, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration 144",
    attacks: [{ name: "Pay Day", cost: ["Mundane", "Mundane"], damage: 30, text: "Draw a card.", effects: [{ kind: "draw", n: 1 }] }],
  }),
  P("aelder-0284", "Shroud Fox Kit", "Basic", "Mundane", 60, {
    ...M_IR, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration 145",
    attacks: [{ name: "Scratch", cost: ["Mundane"], damage: 20, text: "" }],
  }),
  P("aelder-0285", "Barn Mouse Clan", "Stage 1", "Mundane", 80, {
    ...M_IR, evolvesFrom: "Barn Mice", weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration 146",
    attacks: [
      { name: "Gnaw Together", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Flip a coin for each Barn Mouse Clan you have in play. For each heads, discard the top 2 cards of your opponent's deck.", effects: [{ kind: "millOpponentFlipPerNamed", name: "Barn Mouse Clan", mill: 2 }] },
      { name: "Pound", cost: ["Mundane"], damage: 40, text: "" },
    ],
  }),

  // ---------- Thirtieth Celebration: SIR 147–156, FUR 157–158, RGB Imp Prince ----------
  P("aelder-0286", "Cinder Croc Alpha", "Basic", "Ember", 210, {
    ...M_SIR, weakness: "Tide", retreat: 2, prize: 2, ruleBox: true, setLabel: "Thirtieth Celebration 147",
    attacks: [
      { name: "Singe", cost: ["Ember"], damage: 0, damageLabel: "—", text: "Your opponent's Active creature is now Burned.", effects: [{ kind: "status", status: "Burned" }] },
      { name: "Cheerful Flame", cost: ["Ember", "Ember", "Mundane"], damage: 0, damageLabel: "70×", text: "This attack does 70 damage for each Prize card you have taken.", effects: [{ kind: "scalePerPrizesTaken", per: 70 }] },
    ],
  }),
  P("aelder-0287", "Lizardman Shaman Alpha", "Stage 2", "Tide", 300, {
    ...M_SIR, evolvesFrom: "Lizardman Warrior", weakness: "Storm", retreat: 1, prize: 2, ruleBox: true, setLabel: "Thirtieth Celebration 148",
    attacks: [
      { name: "Stealthy Slash", cost: ["Tide"], damage: 0, damageLabel: "30×", text: "This attack does 30 damage to 1 of your opponent's creature for each damage counter on this creature.", effects: [{ kind: "damageAnyPerSelfCounter", per: 30 }] },
      { name: "Aqua Edge", cost: ["Tide", "Tide"], damage: 160, text: "" },
    ],
  }),
  P("aelder-0288", "Forest Strider Alpha", "Basic", "Storm", 190, {
    ...M_SIR, weakness: "War", retreat: 1, prize: 2, ruleBox: true, setLabel: "Thirtieth Celebration 149 · Day",
    attacks: [
      { name: "Pika-Pika Parade", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Search your deck for any number of Basic creature and put them onto your Bench. Then, shuffle your deck.", effects: [{ kind: "searchBenchBasics", n: 5 }] },
      { name: "Thunderbolt", cost: ["Storm", "Storm", "Mundane"], damage: 200, text: "Discard all Reagent from this creature.", effects: [{ kind: "discardReagentSelf", n: 99 }] },
    ],
  }),
  P("aelder-0289", "Forest Strider Alpha", "Basic", "Storm", 190, {
    ...M_SIR, weakness: "War", retreat: 1, prize: 2, ruleBox: true, setLabel: "Thirtieth Celebration 150 · Night",
    attacks: [
      { name: "Zip-Zap Frenzy", cost: ["Storm"], damage: 0, damageLabel: "—", text: "Attach any number of Basic Reagent cards from your hand to your creature in any way you like.", effects: [{ kind: "attachHandReagentAny" }] },
      { name: "Thunder", cost: ["Storm", "Storm", "Mundane"], damage: 200, text: "This creature also does 30 damage to itself.", effects: [{ kind: "recoil", n: 30 }] },
    ],
  }),
  P("aelder-0290", "Pit Fiend", "Basic", "Arcane", 230, {
    ...M_SIR, weakness: "Grave", resistance: "War", retreat: 2, prize: 2, ruleBox: true, setLabel: "Thirtieth Celebration The First Bestiary",
    attacks: [
      { name: "Photon Bullets", cost: ["Arcane", "Arcane"], damage: 0, damageLabel: "50", text: "This attack does 50 damage to each of your opponent's Alpha creature.", effects: [{ kind: "damageEachOpponentAlpha", n: 50 }] },
      { name: "Arcane Powers", cost: ["Arcane", "Arcane", "Arcane"], damage: 230, text: "During your next turn, this creature can't attack.", effects: [{ kind: "cannotAttackNextTurn" }] },
    ],
  }),
  P("aelder-0291", "Imp Prince Alpha", "Basic", "Arcane", 160, {
    ...M_SIR, weakness: "Grave", resistance: "War", retreat: 0, prize: 2, ruleBox: true, setLabel: "Thirtieth Celebration 152",
    ability: A("Memory Helix", "passive",
      "This creature can use the attacks of your Benched creature. (You still need the necessary Reagent to use each attack.)",
      { kind: "helixOfMemory" }),
    attacks: [{ name: "Teleportation Burst", cost: ["Arcane"], damage: 30, text: "You may switch this creature with 1 of your Benched creature.", effects: [{ kind: "switchSelf" }] }],
  }),
  P("aelder-0292", "Ki-rin", "Stage 1", "Arcane", 270, {
    ...M_SIR, evolvesFrom: "Wildwood Kit", weakness: "Forge", retreat: 2, prize: 2, ruleBox: true, setLabel: "Thirtieth Celebration 153",
    attacks: [{ name: "Colorful Harmony", cost: ["Arcane", "Mundane", "Mundane"], damage: 0, damageLabel: "50×", text: "This attack does 50 damage for each type of Basic Reagent attached to all of your creature.", effects: [{ kind: "scalePerReagentFamiliesAttachedAll", per: 50 }] }],
  }),
  P("aelder-0293", "Lich Alpha", "Stage 2", "Grave", 280, {
    ...M_SIR, evolvesFrom: "Wraith", weakness: "War", retreat: 2, prize: 2, ruleBox: true, setLabel: "Thirtieth Celebration 154",
    ability: A("Fainting Spell", "triggered",
      "If this creature is Knocked Out by damage from an attack from your opponent's creature, flip a coin. If heads, the Attacking creature is Knocked Out.",
      { kind: "spellOfFainting" }),
    attacks: [{ name: "Chaotic Pain", cost: ["Grave", "Grave"], damage: 0, damageLabel: "—", text: "Put 13 damage counters on 1 of your opponent's creature.", effects: [{ kind: "countersAnyOpponent", n: 13 }] }],
  }),
  P("aelder-0294", "Wishing Star Sprite Alpha", "Basic", "Forge", 160, {
    ...M_SIR, weakness: "Ember", resistance: "Wild", retreat: 1, prize: 2, ruleBox: true, setLabel: "Thirtieth Celebration 155",
    attacks: [
      { name: "Wish Granter", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Draw cards until you have 7 cards in your hand.", effects: [{ kind: "drawUntil", n: 7 }] },
      { name: "Swift", cost: ["Mundane", "Mundane", "Mundane"], damage: 150, ignoreWeakResist: true, ignoreEffects: true, text: "This attack's damage isn't affected by Weakness, Resistance, or any effects on your opponent's Active creature." },
    ],
  }),
  P("aelder-0295", "Dread Wyvern", "Stage 2", "Dragon", 330, {
    ...M_SIR, evolvesFrom: "Wyvern Chrysalis", retreat: 2, prize: 2, ruleBox: true, setLabel: "Thirtieth Celebration 156",
    attacks: [
      { name: "Booming Call", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Put up to 3 Dragon creature from your discard pile onto your Bench.", effects: [{ kind: "recoverDragonBench", n: 3 }] },
      { name: "Dragon Pulse", cost: ["Ember", "Tide"], damage: 240, text: "Discard the top 2 cards of your deck.", effects: [{ kind: "millSelfTop", n: 2 }] },
    ],
  }),
  // Futuristic Rares: duplicate gameplay of the SIR printings.
  P("aelder-0296", "Pit Fiend", "Basic", "Arcane", 230, {
    ...M_FUR, weakness: "Grave", resistance: "War", retreat: 2, prize: 2, ruleBox: true, setLabel: "Thirtieth Celebration 157 · Futuristic",
    attacks: [
      { name: "Photon Bullets", cost: ["Arcane", "Arcane"], damage: 0, damageLabel: "50", text: "This attack does 50 damage to each of your opponent's Alpha creature.", effects: [{ kind: "damageEachOpponentAlpha", n: 50 }] },
      { name: "Arcane Powers", cost: ["Arcane", "Arcane", "Arcane"], damage: 230, text: "During your next turn, this creature can't attack.", effects: [{ kind: "cannotAttackNextTurn" }] },
    ],
  }),
  P("aelder-0297", "Imp Prince Alpha", "Basic", "Arcane", 160, {
    ...M_FUR, weakness: "Grave", resistance: "War", retreat: 0, prize: 2, ruleBox: true, setLabel: "Thirtieth Celebration 158 · Futuristic",
    ability: A("Memory Helix", "passive",
      "This creature can use the attacks of your Benched creature. (You still need the necessary Reagent to use each attack.)",
      { kind: "helixOfMemory" }),
    attacks: [{ name: "Teleportation Burst", cost: ["Arcane"], damage: 30, text: "You may switch this creature with 1 of your Benched creature.", effects: [{ kind: "switchSelf" }] }],
  }),
  // RGB Imp Prince: duplicate gameplay, three color printings.
  P("aelder-0298", "Imp Prince", "Basic", "Arcane", 60, {
    ...M_RGB, weakness: "Grave", resistance: "War", retreat: 1, setLabel: "Thirtieth Celebration · RGB Imp Prince (Red)",
    attacks: [{ name: "Arcane", cost: ["Arcane", "Arcane"], damage: 10, damageLabel: "10+", text: "This attack does 40 more damage for each Reagent attached to your opponent's Active creature.", effects: [{ kind: "bonusPerDefendingReagent", per: 40 }] }],
  }),
  P("aelder-0299", "Imp Prince", "Basic", "Arcane", 60, {
    ...M_RGB, weakness: "Grave", resistance: "War", retreat: 1, setLabel: "Thirtieth Celebration · RGB Imp Prince (Green)",
    attacks: [{ name: "Arcane", cost: ["Arcane", "Arcane"], damage: 10, damageLabel: "10+", text: "This attack does 40 more damage for each Reagent attached to your opponent's Active creature.", effects: [{ kind: "bonusPerDefendingReagent", per: 40 }] }],
  }),
  P("aelder-0300", "Imp Prince", "Basic", "Arcane", 60, {
    ...M_RGB, weakness: "Grave", resistance: "War", retreat: 1, setLabel: "Thirtieth Celebration · RGB Imp Prince (Blue)",
    attacks: [{ name: "Arcane", cost: ["Arcane", "Arcane"], damage: 10, damageLabel: "10+", text: "This attack does 40 more damage for each Reagent attached to your opponent's Active creature.", effects: [{ kind: "bonusPerDefendingReagent", per: 40 }] }],
  }),

  // ---------- Thirtieth Celebration: Classic Collection (30 cards) ----------
  // Original stats/text, modernized: Weakness ×2, Resistance −30,
  // Fairy → Arcane, no Ascended-Evolution turn-end. Dead-as-printed text
  // is adapted to a playable version, noted in the card text.
  P("aelder-0301", "Forest Strider", "Basic", "Storm", 40, {
    ...M_CLASSIC, weakness: "War", retreat: 1, ruleBox: false, setLabel: "Classic Collection · Base Set 58",
    attacks: [
      { name: "Gnaw", cost: ["Mundane"], damage: 10, text: "" },
      { name: "Thunder Jolt", cost: ["Storm", "Mundane"], damage: 30, text: "Flip a coin. If tails, this creature also does 10 damage to itself.", effects: [{ kind: "coinRecoil", n: 10 }] },
    ],
  }),
  P("aelder-0302", "Greater Dragon", "Stage 2", "Ember", 120, {
    ...M_CLASSIC, evolvesFrom: "Dragon", weakness: "Tide", resistance: "War", retreat: 3, ruleBox: false, setLabel: "Classic Collection · Base Set 4",
    ability: A("Reagent Burn", "activated",
      "Once during your turn, you may make all Reagent attached to this creature provide Ember Reagent instead of their usual type until the end of your turn. This Ability can't be used if this creature is affected by a Special Condition.",
      { kind: "stokeTheInnerFire" }),
    attacks: [{ name: "Fire Spin", cost: ["Ember", "Ember", "Ember", "Ember"], damage: 100, text: "Discard 2 Reagent from this creature.", effects: [{ kind: "discardReagentSelf", n: 2 }] }],
  }),
  T("aelder-0303", "Mistress of the Harbor", "Patron", "Heritage Collection",
    "Discard 2 other cards from your hand. During this turn, attacks used by your Tide creature do 20 more damage to your opponent's Active creature. (Adapted for Creatures of Aeldermark: the original boosted Mistress of the Harbor's creature, which aren't in this game.)",
    { kind: "harborMistBonus", discardCost: 2 }, { artTier: "Heritage", setLabel: "Classic Collection · Gym Heroes 18" }),
  P("aelder-0304", "Song Sprite of the Blue Boar", "Basic", "Mundane", 50, {
    ...M_CLASSIC, weakness: "War", resistance: "Arcane", retreat: 1, ruleBox: false, setLabel: "Classic Collection · Gym Challenge 69",
    attacks: [
      { name: "Group Therapy", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Each player heals 10 damage from each of their damaged creature.", effects: [{ kind: "healAllBoth", n: 10 }] },
      { name: "Pulled Punch", cost: ["Mundane", "Mundane"], damage: 10, damageLabel: "10+", text: "If your opponent's Active creature has no damage counters on it, this attack does 30 more damage.", effects: [{ kind: "bonusIfDefendingUndamaged", n: 30 }] },
    ],
  }),
  P("aelder-0305", "Snow Weasel", "Basic", "Grave", 60, {
    ...M_CLASSIC, resistance: "Arcane", retreat: 0, ruleBox: false, setLabel: "Classic Collection · Neo Genesis 25",
    attacks: [
      { name: "Fury Swipes", cost: ["Mundane"], damage: 0, damageLabel: "10×", text: "Flip 3 coins. This attack does 10 damage for each heads.", effects: [{ kind: "coinBonus", flips: 3, perHeads: 10 }] },
      { name: "Beat Up", cost: ["Grave", "Grave"], damage: 0, damageLabel: "20×", text: "Flip a coin for each of your creature in play. This attack does 20 damage for each heads.", effects: [{ kind: "flipPerOwnCreature", per: 20 }] },
    ],
  }),
  P("aelder-0306", "Radiant Grove Sprite", "Basic", "Wild", 50, {
    ...M_CLASSIC, weakness: "Ember", retreat: 1, ruleBox: false, copyLimit: 1, setLabel: "Classic Collection · Neo Destiny 106",
    attacks: [
      { name: "Healing Water", cost: ["Tide"], damage: 0, damageLabel: "—", text: "Heal damage from 1 of your Benched creature equal to 10 times the amount of Tide Reagent attached to this creature. You can't have more than 1 Radiant Grove Sprite in your deck.", effects: [{ kind: "shrineWater" }] },
      { name: "Miracle Leaf", cost: ["Wild", "Arcane"], damage: 10, text: "Flip a coin for each Reagent attached to your opponent's Active creature. If any of them are heads, that creature is now Asleep, Confused, or Poisoned (your choice).", effects: [{ kind: "miracleFrond" }] },
    ],
  }),
  P("aelder-0307", "Silver Roc of the Strait", "Basic", "Mundane", 80, {
    ...M_CLASSIC, weakness: "Arcane", retreat: 3, ruleBox: false, setLabel: "Classic Collection · Aquapolis 149",
    ability: A("Crystal Type", "passive",
      "Whenever you attach a Basic Fire, Water, or Arcane Reagent card from your hand to this creature, this creature's type becomes that Reagent's type until the end of your turn.",
      { kind: "crystalPlumage" }),
    attacks: [
      { name: "Arcane", cost: ["Arcane", "Ember"], damage: 0, damageLabel: "10×", text: "This attack does 10 damage for each Reagent attached to your opponent's Active creature.", effects: [{ kind: "bonusPerDefendingReagent", per: 10 }] },
      { name: "Steam Blast", cost: ["Tide", "Tide", "Ember", "Mundane"], damage: 50, text: "Discard an Reagent from this creature.", effects: [{ kind: "discardReagentSelf", n: 1 }] },
    ],
  }),
  P("aelder-0308", "House Cat Matriarch", "Stage 1", "Mundane", 70, {
    ...M_CLASSIC, evolvesFrom: "House Cat", weakness: "War", retreat: 1, ruleBox: false, setLabel: "Classic Collection · EX Ruby & Sapphire 5",
    ability: A("Reagent Draw", "activated",
      "Once during your turn, you may discard an Reagent card from your hand. If you do, draw up to 3 cards. This Ability can't be used if this creature is affected by a Special Condition.",
      { kind: "drawOfStores" }),
    attacks: [{ name: "Max Reagent Source", cost: ["Mundane"], damage: 0, damageLabel: "10×", text: "This attack does 10 damage for each Reagent attached to this creature.", effects: [{ kind: "scalePerSelfReagentAny", per: 10 }] }],
  }),
  P("aelder-0309", "Tyrant of Oreholm Mines", "Stage 2", "Grave", 120, {
    ...M_CLASSIC, evolvesFrom: "Mine Chrysalis", weakness: "War", resistance: "Arcane", retreat: 2, ruleBox: false, setLabel: "Classic Collection · Return of the Ashen Guild 19",
    attacks: [
      { name: "Grind", cost: ["Mundane"], damage: 10, damageLabel: "10+", text: "This attack does 10 damage plus 10 more damage for each Reagent attached to this creature.", effects: [{ kind: "scalePerSelfReagentAny", per: 10 }] },
      { name: "Spinning Tail", cost: ["Grave", "Mundane", "Mundane"], damage: 0, damageLabel: "20", text: "This attack does 20 damage to each of your opponent's creature.", effects: [{ kind: "damageEachOpponent", n: 20, applyWeakResist: true }] },
      { name: "Bite Off", cost: ["Grave", "Grave", "Mundane", "Mundane", "Mundane"], damage: 70, damageLabel: "70+", text: "If your opponent's Active creature is a Alpha creature, this attack does 50 more damage.", effects: [{ kind: "bonusVsAlpha", n: 50 }] },
    ],
  }),
  P("aelder-0310", "Spiderfolk Avenger", "Stage 1", "Forge", 120, {
    ...M_CLASSIC, evolvesFrom: "Spiderfolk Drone", weakness: "Ember", resistance: "Wild", retreat: 1, prize: 2, ruleBox: true, setLabel: "Classic Collection · EX Unseen Forces 108",
    ability: A("Danger Perception", "passive",
      "If this creature has 60 or less HP remaining, its attacks do 40 more damage to your opponent's Active creature.",
      { kind: "dungeonSenses", hpAtMost: 60, bonus: 40 }),
    attacks: [
      { name: "Steel Wing", cost: ["Forge", "Mundane"], damage: 40, text: "During your opponent's next turn, this creature takes 20 less damage from attacks.", effects: [{ kind: "shieldNextTurn", n: 20 }] },
      { name: "Cross-Cut", cost: ["Mundane", "Mundane", "Mundane"], damage: 50, damageLabel: "50+", text: "If your opponent's Active creature is an Evolved creature, this attack does 30 more damage.", effects: [{ kind: "bonusVsEvolved", n: 30 }] },
    ],
  }),
  P("aelder-0311", "Lodestone Elder", "Stage 2", "Storm", 100, {
    ...M_CLASSIC, types: ["Storm", "Forge"], evolvesFrom: "Lodestone Golem", weakness: "Ember", resistance: "Wild", retreat: 3, ruleBox: false, setLabel: "Classic Collection · EX Delta Species 11",
    ability: A("Delta Control", "activated",
      "Once during your turn, you may look at the top 4 cards of your deck, put 1 of them into your hand, and put the other cards on the bottom of your deck in any order.",
      { kind: "eldersControl" }),
    attacks: [{ name: "Crush and Burn", cost: ["Storm", "Forge"], damage: 30, damageLabel: "30+", text: "You may discard any number of Reagent from your creature. This attack does 20 more damage for each Reagent you discarded in this way.", effects: [{ kind: "discardAnyReagentForDamage", per: 20 }] }],
  }),
  P("aelder-0312", "Pearl Sea Wyrm Ascendant", "Ascendant", "Tide", 120, {
    ...M_CLASSIC, evolvesFrom: "Pearl Sea Wyrm", weakness: "Storm", retreat: 3, ruleBox: false, inheritsUnder: true, setLabel: "Classic Collection · Encounters of Legend 106",
    ability: A("Restructure", "activated",
      "Once during your turn, you may have your opponent switch your Active creature with 1 of your Benched creature. Then, switch your opponent's Active creature with 1 of their Benched creature. This creature keeps the attacks and Abilities of the Pearl Sea Wyrm under it.",
      { kind: "tidesReshaped" }),
    attacks: [{ name: "Hydro Reflect", cost: ["Tide", "Tide", "Tide"], damage: 60, text: "You may move all Reagent attached to this creature to 1 of your Benched creature.", effects: [{ kind: "moveAllReagentSelfToBench" }] }],
  }),
  P("aelder-0313", "Sprite of Candor", "Basic", "Arcane", 70, {
    ...M_CLASSIC, weakness: "Arcane", retreat: 1, ruleBox: false, setLabel: "Classic Collection · Legends Awakened 43",
    ability: A("Set Up", "triggered",
      "Once during your turn, when you put this creature from your hand onto your Bench, you may draw cards until you have 7 cards in your hand.",
      { kind: "spritesPreparation" }),
    attacks: [{ name: "Arcane Restore", cost: ["Mundane"], damage: 20, text: "You may put this creature and all attached cards on the bottom of your deck.", effects: [{ kind: "returnSelfBottomDeck" }] }],
  }),
  P("aelder-0314", "Greater Gloomwing", "Basic", "Arcane", 80, {
    ...M_CLASSIC, weakness: "Storm", resistance: "War", retreat: 0, ruleBox: false, setLabel: "Classic Collection · Platinum 47",
    ability: A("Flash Bite", "triggered",
      "Once during your turn, when you put this creature from your hand onto your Bench, you may put 1 damage counter on 1 of your opponent's creature.",
      { kind: "flashingBite" }),
    attacks: [{ name: "Toxic Fang", cost: ["Arcane", "Mundane"], damage: 0, damageLabel: "—", text: "Your opponent's Active creature is now Poisoned. Put 2 damage counters instead of 1 on that creature between turns.", effects: [{ kind: "toxicPoison", counters: 2 }] }],
  }),
  P("aelder-0315", "Lich", "Stage 2", "Arcane", 130, {
    ...M_CLASSIC, evolvesFrom: "Wraith", weakness: "Grave", resistance: "Mundane", retreat: 0, ruleBox: false, setLabel: "Classic Collection · Triumphant 94",
    ability: A("Catastrophe", "passive",
      "If your opponent's creature is Knocked Out while this creature is your Active creature, put that creature and all cards attached to it in the Lost Zone instead of the discard pile.",
      { kind: "lichsCatastrophe" }),
    attacks: [
      { name: "Hurl into Grave", cost: ["Arcane"], damage: 0, damageLabel: "—", text: "Look at your opponent's hand. For each Arcane Reagent attached to this creature, choose a creature you find there and put it in the Lost Zone.", effects: [{ kind: "hurlIntoTheGrave" }] },
      { name: "Cursed Drop", cost: ["Arcane", "Mundane"], damage: 0, damageLabel: "—", text: "Put 4 damage counters on your opponent's creature in any way you like.", effects: [{ kind: "countersDistribute", n: 4 }] },
    ],
  }),
  // Legend: two cards, one creature. Both halves must be in hand and
  // are Benched together; KO discards both halves (to the Lost Zone)
  // and the opponent takes 2 Prizes.
  P("aelder-0316", "Mare of Nightmares & Mare of Dreams", "Legend", "Grave", 150, {
    ...M_CLASSIC, types: ["Grave", "Arcane"], weaknesses: ["War", "Arcane"], retreat: 2,
    prize: 2, ruleBox: true, copyLimit: 2, legendHalf: "top", legendPartner: "aelder-0317",
    setLabel: "Classic Collection · Triumphant 99",
    attacks: [
      { name: "Lost Crisis", cost: ["Grave", "Grave", "Mundane", "Mundane"], damage: 100, text: "Put 2 Reagent attached to this creature in the Lost Zone. When this creature is Knocked Out, put it and all attached cards in the Lost Zone.", effects: [{ kind: "lostZoneSelfReagent", n: 2 }] },
      { name: "Moon's Invite", cost: ["Arcane"], damage: 0, damageLabel: "—", text: "Move any number of damage counters on your opponent's creature to their other creature in any way you like.", effects: [{ kind: "moveCountersOpponent" }] },
    ],
  }),
  P("aelder-0317", "Mare of Nightmares & Mare of Dreams", "Legend", "Grave", 150, {
    ...M_CLASSIC, types: ["Grave", "Arcane"], weaknesses: ["War", "Arcane"], retreat: 2,
    prize: 2, ruleBox: true, copyLimit: 2, legendHalf: "bottom", legendPartner: "aelder-0316",
    setLabel: "Classic Collection · Triumphant 100",
    attacks: [
      { name: "Lost Crisis", cost: ["Grave", "Grave", "Mundane", "Mundane"], damage: 100, text: "Put 2 Reagent attached to this creature in the Lost Zone. When this creature is Knocked Out, put it and all attached cards in the Lost Zone.", effects: [{ kind: "lostZoneSelfReagent", n: 2 }] },
      { name: "Moon's Invite", cost: ["Arcane"], damage: 0, damageLabel: "—", text: "Move any number of damage counters on your opponent's creature to their other creature in any way you like.", effects: [{ kind: "moveCountersOpponent" }] },
    ],
  }),
  T("aelder-0318", "N", "Patron", "Heritage Collection",
    "Each player shuffles their hand into their deck and draws a number of cards equal to their remaining Prize cards.",
    { kind: "shuffleDrawPrizesBoth" }, { artTier: "Heritage", setLabel: "Classic Collection · Noble Victories 101" }),
  P("aelder-0319", "Shadow Wyrm Alpha", "Basic", "Dragon", 170, {
    ...M_CLASSIC, weakness: "Dragon", retreat: 1, prize: 2, ruleBox: true, setLabel: "Classic Collection · Dragons Exalted 85",
    attacks: [
      { name: "Celestial Roar", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Discard the top 3 cards of your deck. Attach any Basic Reagent cards you discarded in this way to this creature.", effects: [{ kind: "millTopAttachReagent", mill: 3 }] },
      { name: "Dragon Burst", cost: ["Ember", "Storm"], damage: 0, damageLabel: "60×", text: "Discard all Brimstone Ash or all Storm Pearl attached to this creature. This attack does 60 damage for each Reagent you discarded in this way.", effects: [{ kind: "shadowBurst", types: ["Ember", "Storm"], per: 60 }] },
    ],
  }),
  P("aelder-0320", "Clockwork Scythe-Mantis", "Basic", "Wild", 170, {
    ...M_CLASSIC, weakness: "Ember", retreat: 1, prize: 2, ruleBox: true, setLabel: "Classic Collection · Plasma Blast 11",
    ability: A("Red Signal", "activated",
      "Once during your turn, you may attach a Mandrake Root card from your hand to this creature. If you do, switch 1 of your opponent's Benched creature with their Active creature. (Adapted for Creatures of Aeldermark: the original used Plasma Reagent, which isn't in this game.)",
      { kind: "signalOfTheHunt" }),
    attacks: [{ name: "Ascendedlo Cannon", cost: ["Wild", "Wild", "Mundane"], damage: 100, text: "This attack also does 20 damage to 1 of your opponent's Benched creature.", effects: [{ kind: "benchDamage", n: 20 }] }],
  }),
  P("aelder-0321", "Pixie Queen Ascendant", "Ascended", "Arcane", 210, {
    ...M_CLASSIC, evolvesFrom: "Pixie Duchess", weakness: "Forge", resistance: "Grave", retreat: 2, prize: 2, ruleBox: true, setLabel: "Classic Collection · Clash of Ancients 106",
    attacks: [{ name: "Brilliant Arrow", cost: ["Arcane", "Mundane", "Mundane"], damage: 0, damageLabel: "30×", text: "This attack does 30 damage for each Arcane Reagent attached to all of your creature. (Fairy is Arcane in Creatures of Aeldermark, and Ascended Evolving doesn't end your turn.)", effects: [{ kind: "scaleReagentInPlay", reagent: "Arcane", per: 30 }] }],
  }),
  P("aelder-0322", "Lizardman Battle-Shaman", "Sundered", "Tide", 170, {
    ...M_CLASSIC, evolvesFrom: "Lizardman Shaman", retreat: 1, ruleBox: false, inheritsUnder: true, setLabel: "Classic Collection · Sundering Point 41",
    ability: A("Giant Water Shuriken", "activated",
      "Once during your turn, if this creature is your Active creature, you may discard a Spring Water card from your hand. If you do, put 6 damage counters on 1 of your opponent's creature. This creature keeps the attacks, Ability, Weakness, Resistance, and Retreat Cost of the Lizardman Shaman under it.",
      { kind: "mortalThrowingStar", counters: 6, activeOnly: true }),
    attacks: [],
  }),
  P("aelder-0323", "Sun Lion", "Stage 2", "Forge", 250, {
    ...M_CLASSIC, evolvesFrom: "Waystone Chrysalis", weakness: "Ember", resistance: "Arcane", retreat: 3, prize: 2, ruleBox: true, setLabel: "Classic Collection · Sun & Moon 89",
    ability: A("Ultra Road", "activated",
      "Once during your turn, you may switch your Active creature with 1 of your Benched creature.",
      { kind: "roadOfTheSun" }),
    attacks: [
      { name: "Sunsteel Strike", cost: ["Forge", "Forge", "Mundane"], damage: 230, text: "Discard all Reagent from this creature.", effects: [{ kind: "discardReagentSelf", n: 99 }] },
      { name: "Sol Burst-GX", cost: ["Forge"], damage: 0, damageLabel: "—", legendaryDeed: true, text: "Search your deck for up to 5 Basic Reagent cards and attach them to your creature in any way you like. Then, shuffle your deck. (You can't use more than 1 GX attack in a game.)", effects: [{ kind: "searchAttachReagentDeck", n: 5, target: "any" }] },
    ],
  }),
  P("aelder-0324", "Bog Mosquito Brute", "Basic", "War", 190, {
    ...M_CLASSIC, weakness: "Arcane", retreat: 2, prize: 2, ruleBox: true, setLabel: "Classic Collection · Crimson Invasion 57",
    attacks: [
      { name: "Jet Punch", cost: ["War"], damage: 30, text: "This attack also does 30 damage to 1 of your opponent's Benched creature.", effects: [{ kind: "benchDamage", n: 30 }] },
      { name: "Knuckle Impact", cost: ["War", "War", "War"], damage: 160, text: "During your next turn, this creature can't attack.", effects: [{ kind: "cannotAttackNextTurn" }] },
      { name: "Absorption-GX", cost: ["War", "War", "War"], damage: 0, damageLabel: "40×", legendaryDeed: true, text: "This attack does 40 damage for each of your remaining Prize cards. (You can't use more than 1 GX attack in a game.)", effects: [{ kind: "scalePerPrizesRemaining", per: 40 }] },
    ],
  }),
  P("aelder-0325", "Forest Strider & the Storm Wyrm", "Basic", "Storm", 240, {
    ...M_CLASSIC, weakness: "War", resistance: "Forge", retreat: 3, prize: 3, ruleBox: true, setLabel: "Classic Collection · Team Up 33",
    attacks: [
      { name: "Full Blitz", cost: ["Storm", "Storm", "Storm"], damage: 150, text: "Search your deck for up to 3 Storm Pearl cards and attach them to 1 of your creature. Then, shuffle your deck.", effects: [{ kind: "searchAttachReagentDeck", n: 3, reagent: "Storm", target: "one" }] },
      { name: "Tag Bolt-GX", cost: ["Storm", "Storm", "Storm"], damage: 200, legendaryDeed: true, text: "If this creature has at least 3 extra Storm Reagent attached to it in addition to this attack's cost, this attack also does 170 damage to 1 of your opponent's Benched creature. (You can't use more than 1 GX attack in a game.)", effects: [{ kind: "twinBoltBench", extraReagent: "Storm", extra: 3, n: 170 }] },
    ],
  }),
  P("aelder-0326", "Embersteel Blade Wolf", "Basic", "Forge", 220, {
    ...M_CLASSIC, weakness: "Ember", resistance: "Wild", retreat: 2, prize: 2, ruleBox: true, setLabel: "Classic Collection · Sword & Shield 138",
    ability: A("Intrepid Sword", "activated",
      "Once during your turn, you may look at the top 3 cards of your deck and attach any Embersteel Ingot cards you find there to this creature. Put the other cards into your hand. If you use this Ability, your turn ends.",
      { kind: "intrepidEmbersteelSword" }),
    attacks: [{ name: "Brave Blade", cost: ["Forge", "Forge", "Forge"], damage: 230, text: "During your next turn, this creature can't attack.", effects: [{ kind: "cannotAttackNextTurn" }] }],
  }),
  P("aelder-0327", "Storm Tiger", "Basic", "Storm", 110, {
    ...M_CLASSIC, weakness: "War", retreat: 2, ruleBox: false, setLabel: "Classic Collection · Vivid Voltage 50",
    attacks: [{ name: "Amazing Shot", cost: ["Wild", "Storm", "Forge"], damage: 120, text: "This attack also does 120 damage to 1 of your opponent's Benched creature.", effects: [{ kind: "benchDamage", n: 120 }] }],
  }),
  P("aelder-0328", "Imp King", "Legendary Ascendant", "Arcane", 310, {
    ...M_CLASSIC, evolvesFrom: "Imp Prince, Veiled", weakness: "Grave", resistance: "War", retreat: 0, prize: 3, ruleBox: true, setLabel: "Classic Collection · The Guildbond 114",
    attacks: [
      { name: "Cross The Guildbond", cost: ["Mundane", "Mundane"], damage: 0, damageLabel: "—", text: "Choose 1 of your Benched creature's attacks and use it as this attack. (Adapted for Creatures of Aeldermark: the original copied The Guildbond creature, which aren't in this game.)", effects: [{ kind: "copyBenchAttack" }] },
      { name: "Max Miracle", cost: ["Arcane", "Arcane"], damage: 130, ignoreEffects: true, text: "This attack's damage isn't affected by any effects on your opponent's Active creature." },
    ],
  }),
  P("aelder-0329", "Shrine Elder Ascendant", "Legendary", "Mundane", 280, {
    ...M_CLASSIC, evolvesFrom: "Shrine Elder Alpha", weakness: "War", retreat: 2, prize: 2, ruleBox: true, setLabel: "Classic Collection · The Brilliant Sky 123",
    ability: A("Starbirth", "activated",
      "During your turn, you may search your deck for up to 2 cards and put them into your hand. Then, shuffle your deck. (You can't use more than 1 Legendary Power in a game.)",
      { kind: "birthOfStars" }, { legendaryDeed: true }),
    attacks: [{ name: "Trinity Nova", cost: ["Mundane", "Mundane", "Mundane"], damage: 200, text: "Search your deck for up to 3 Basic Reagent cards and attach them to your creature in any way you like. Then, shuffle your deck. (Adapted for Creatures of Aeldermark: the original attached only to creature V.)", effects: [{ kind: "searchAttachReagentDeck", n: 3, target: "any" }] }],
  }),
  P("aelder-0330", "Harbor Carp", "Basic", "Tide", 30, {
    ...M_CLASSIC, weakness: "Storm", retreat: 1, ruleBox: false, setLabel: "Classic Collection · Evolved Realms 203",
    attacks: [{ name: "Expert Splasher", cost: ["Tide"], damage: 10, damageLabel: "10+", text: "Flip 2 coins. If both of them are heads, this attack does 20 more damage.", effects: [{ kind: "coinBothHeadsBonus", n: 20 }] }],
  }),

  // ---------- Thirtieth Celebration: 30 Forest Strider rares (all distinct) ----------
  // Deck rule (Creatures of Aeldermark): the 4-copy limit applies per Forest Strider
  // printing here (and per Forest Strider Alpha Day/Night printing), not across
  // all 30 Forest Strider — see validateDeckCounts.
  P("aelder-0331", "Forest Strider", "Basic", "Storm", 70, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 01/30",
    attacks: [{ name: "Thunder Shock", cost: ["Storm", "Mundane"], damage: 20, text: "Flip a coin. If heads, your opponent's Active creature is now Paralyzed.", effects: [{ kind: "statusCoin", status: "Paralyzed" }] }] }),
  P("aelder-0332", "Forest Strider", "Basic", "Storm", 70, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 02/30",
    attacks: [{ name: "Volt Tackle", cost: ["Storm", "Mundane", "Mundane"], damage: 80, text: "This creature also does 30 damage to itself.", effects: [{ kind: "recoil", n: 30 }] }] }),
  P("aelder-0333", "Forest Strider", "Basic", "Storm", 70, { ...M_CELEB, weakness: "War", retreat: 2, setLabel: "Thirtieth Celebration Forest Strider 03/30",
    attacks: [{ name: "Spark", cost: ["Storm", "Mundane"], damage: 20, text: "This attack also does 20 damage to 1 of your opponent's Benched creature.", effects: [{ kind: "benchDamage", n: 20 }] }] }),
  P("aelder-0334", "Forest Strider", "Basic", "Storm", 70, { ...M_CELEB, weakness: "War", retreat: 2, setLabel: "Thirtieth Celebration Forest Strider 04/30",
    attacks: [{ name: "Peer At", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Your opponent reveals their hand.", effects: [{ kind: "revealOpponentHand" }] }] }),
  P("aelder-0335", "Forest Strider", "Basic", "Storm", 80, { ...M_CELEB, weakness: "War", retreat: 3, setLabel: "Thirtieth Celebration Forest Strider 05/30",
    attacks: [{ name: "Nap", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Heal 30 damage from this creature.", effects: [{ kind: "healSelf", n: 30 }] }] }),
  P("aelder-0336", "Forest Strider", "Basic", "Storm", 60, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 06/30",
    ability: A("Lonely Gaze", "passive", "While this creature is your Active creature, attacks used by your opponent's Active creature do 20 less damage.", { kind: "lonelyStriderGaze", n: 20 }),
    attacks: [{ name: "Pika Ball", cost: ["Storm", "Mundane"], damage: 20, text: "" }] }),
  P("aelder-0337", "Forest Strider", "Basic", "Storm", 60, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 07/30",
    attacks: [{ name: "Find a Friend", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Search your deck for a creature, reveal it, and put it into your hand. Then, shuffle your deck.", effects: [{ kind: "searchCreatureToHand", n: 1 }] }] }),
  P("aelder-0338", "Forest Strider", "Basic", "Storm", 60, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 08/30",
    attacks: [{ name: "Mach Bolt", cost: ["Storm"], damage: 30, text: "" }] }),
  P("aelder-0339", "Forest Strider", "Basic", "Storm", 50, { ...M_CELEB, weakness: "War", retreat: 0, setLabel: "Thirtieth Celebration Forest Strider 09/30",
    attacks: [{ name: "Gnaw", cost: ["Mundane"], damage: 10, text: "" }] }),
  P("aelder-0340", "Forest Strider", "Basic", "Storm", 50, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 10/30",
    attacks: [{ name: "Scurry About", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Recall Rune this creature with 1 of your Benched creature.", effects: [{ kind: "switchSelf" }] }] }),
  P("aelder-0341", "Forest Strider", "Basic", "Storm", 60, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 11/30",
    ability: A("Keep Hidden", "passive", "Prevent all damage from and effects of attacks done to this creature while it's on your Bench.", { kind: "keepToTheHedge" }),
    attacks: [{ name: "Tiny Charge", cost: ["Storm"], damage: 10, text: "" }] }),
  P("aelder-0342", "Forest Strider", "Basic", "Storm", 70, { ...M_CELEB, weakness: "War", retreat: 2, setLabel: "Thirtieth Celebration Forest Strider 12/30",
    attacks: [{ name: "Strider Chain", cost: ["Storm", "Storm", "Storm"], damage: 0, damageLabel: "40×", text: "This attack does 40 damage for each Forest Strider and Forest Strider Alpha you have in play.", effects: [{ kind: "scalePerNamedInPlay", names: ["Forest Strider", "Forest Strider Alpha"], per: 40 }] }] }),
  P("aelder-0343", "Forest Strider", "Basic", "Storm", 60, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 13/30",
    attacks: [{ name: "Rollout", cost: ["Mundane", "Mundane"], damage: 30, text: "" }] }),
  P("aelder-0344", "Forest Strider", "Basic", "Storm", 70, { ...M_CELEB, weakness: "War", retreat: 2, setLabel: "Thirtieth Celebration Forest Strider 14/30",
    attacks: [{ name: "Slight Intrusion", cost: ["Storm", "Mundane"], damage: 40, text: "This creature also does 10 damage to itself.", effects: [{ kind: "recoil", n: 10 }] }] }),
  P("aelder-0345", "Forest Strider", "Basic", "Storm", 70, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 15/30",
    attacks: [
      { name: "Energized Tail", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Search your deck for a Basic Reagent card, reveal it, and put it into your hand. Then, shuffle your deck.", effects: [{ kind: "searchReagentToHand", n: 1 }] },
      { name: "Pika Punch", cost: ["Storm", "Mundane"], damage: 30, text: "" },
    ] }),
  P("aelder-0346", "Forest Strider", "Basic", "Storm", 60, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 16/30",
    attacks: [{ name: "Targeted Spark", cost: ["Storm"], damage: 0, damageLabel: "20", text: "This attack does 20 damage to 1 of your opponent's creature.", effects: [{ kind: "damageAnyOpponent", n: 20 }] }] }),
  P("aelder-0347", "Forest Strider", "Basic", "Storm", 70, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 17/30",
    attacks: [{ name: "Iron Tail", cost: ["Storm", "Mundane"], damage: 0, damageLabel: "20×", text: "Flip a coin until you get tails. This attack does 20 damage for each heads.", effects: [{ kind: "flipUntilTails", per: 20 }] }] }),
  P("aelder-0348", "Forest Strider", "Basic", "Storm", 80, { ...M_CELEB, weakness: "War", retreat: 2, setLabel: "Thirtieth Celebration Forest Strider 18/30",
    attacks: [{ name: "Overwriting Bolt", cost: ["Storm", "Mundane"], damage: 10, text: "Until the end of your next turn, your opponent's Active creature's Weakness is Storm.", effects: [{ kind: "weaknessOverride", type: "Storm" }] }] }),
  P("aelder-0349", "Forest Strider", "Basic", "Storm", 60, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 19/30",
    attacks: [
      { name: "Hang Down", cost: ["Mundane"], damage: 10, text: "" },
      { name: "Zap Kick", cost: ["Storm", "Mundane", "Mundane"], damage: 40, text: "" },
    ] }),
  P("aelder-0350", "Forest Strider", "Basic", "Storm", 60, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 20/30",
    attacks: [
      { name: "Charge-Up Dash", cost: ["Mundane", "Mundane"], damage: 0, damageLabel: "—", text: "Flip a coin until you get tails. For each heads, search your deck for a Storm Pearl card and attach it to this creature. Then, shuffle your deck.", effects: [{ kind: "flipUntilTailsAttachReagent", reagent: "Storm" }] },
      { name: "Pika Bolt", cost: ["Storm", "Storm", "Mundane"], damage: 50, text: "" },
    ] }),
  P("aelder-0351", "Forest Strider", "Basic", "Storm", 70, { ...M_CELEB, weakness: "War", retreat: 2, setLabel: "Thirtieth Celebration Forest Strider 21/30",
    attacks: [{ name: "Tropical Vibes", cost: ["Mundane", "Mundane"], damage: 0, damageLabel: "—", text: "This creature is now Asleep. Draw cards until you have 6 cards in your hand.", effects: [{ kind: "statusSelf", status: "Asleep" }, { kind: "drawUntil", n: 6 }] }] }),
  P("aelder-0352", "Forest Strider", "Basic", "Storm", 60, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 22/30",
    attacks: [{ name: "Agility", cost: ["Mundane"], damage: 10, text: "Flip a coin. If heads, prevent all damage from and effects of attacks done to this creature during your opponent's next turn.", effects: [{ kind: "preventNextTurn" }] }] }),
  P("aelder-0353", "Forest Strider", "Basic", "Storm", 60, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 23/30",
    attacks: [
      { name: "Nighttime Stroll", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Draw a card.", effects: [{ kind: "draw", n: 1 }] },
      { name: "Static Shock", cost: ["Storm", "Mundane"], damage: 20, text: "" },
    ] }),
  P("aelder-0354", "Forest Strider", "Basic", "Storm", 60, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 24/30",
    attacks: [
      { name: "Get Some Air", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "This creature recovers from all Special Conditions.", effects: [{ kind: "cureSelf" }] },
      { name: "Smash Kick", cost: ["Mundane", "Mundane"], damage: 20, text: "" },
    ] }),
  P("aelder-0355", "Forest Strider", "Basic", "Storm", 70, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 25/30",
    attacks: [{ name: "Play Rough", cost: ["Mundane"], damage: 10, damageLabel: "10+", text: "Flip a coin. If heads, this attack does 20 more damage.", effects: [{ kind: "coinBonus", flips: 1, perHeads: 20 }] }] }),
  P("aelder-0356", "Forest Strider", "Basic", "Storm", 60, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 26/30",
    attacks: [{ name: "Store Up", cost: ["Mundane"], damage: 0, damageLabel: "—", text: "Put up to 2 Basic Reagent cards from your discard pile into your hand.", effects: [{ kind: "recoverReagentDiscardToHand", n: 2 }] }] }),
  P("aelder-0357", "Forest Strider", "Basic", "Storm", 80, { ...M_CELEB, weakness: "War", retreat: 3, setLabel: "Thirtieth Celebration Forest Strider 27/30",
    attacks: [{ name: "War Storm", cost: ["Storm", "Mundane", "Mundane"], damage: 20, damageLabel: "20+", text: "If your opponent's Active creature is a Alpha creature, this attack does 80 more damage.", effects: [{ kind: "bonusVsAlpha", n: 80 }] }] }),
  P("aelder-0358", "Forest Strider", "Basic", "Storm", 80, { ...M_CELEB, weakness: "War", retreat: 3, setLabel: "Thirtieth Celebration Forest Strider 28/30",
    attacks: [{ name: "Satisfied Spark", cost: ["Storm", "Storm", "Mundane", "Mundane"], damage: 100, text: "" }] }),
  P("aelder-0359", "Forest Strider", "Basic", "Storm", 70, { ...M_CELEB, weakness: "War", retreat: 2, setLabel: "Thirtieth Celebration Forest Strider 29/30",
    attacks: [{ name: "Storm Crash", cost: ["Storm", "Storm", "Storm"], damage: 0, damageLabel: "90", text: "Discard all Storm Reagent from this creature. This attack does 90 damage to 1 of your opponent's creature.", effects: [{ kind: "damageAnyOpponent", n: 90 }, { kind: "discardAllReagentFamilySelf", reagent: "Storm" }] }] }),
  P("aelder-0360", "Forest Strider", "Basic", "Storm", 70, { ...M_CELEB, weakness: "War", retreat: 1, setLabel: "Thirtieth Celebration Forest Strider 30/30",
    attacks: [{ name: "Angry Bolt", cost: ["Storm"], damage: 10, damageLabel: "10+", text: "This attack does 10 more damage for each damage counter on this creature.", effects: [{ kind: "bonusPerSelfCounter", per: 10 }] }] }),

  // Special Reagent
  {
    id: "aelder-0361", name: "Swiftwind Rune", category: "Reagent", sub: "Special Reagent",
    prize: 0, rarity: "Uncommon", attacks: [], provides: ["Mundane"],
    reagentText: "Provides Mundane Reagent. When you attach this card from your hand to 1 of your Benched creature, switch that creature with your Active creature.",
    setLabel: "Founders' Pool",
  },
  {
    id: "aelder-0362", name: "Waystone", category: "Reagent", sub: "Special Reagent",
    prize: 0, rarity: "Rare", attacks: [],
    provides: ["Wild", "Ember", "Tide", "Storm", "Arcane", "War", "Grave", "Forge", "Mundane"],
    reagentText: "Provides every type of Reagent, but only 1 Reagent at a time.",
    setLabel: "Founders' Pool",
  },
  {
    id: "aelder-0363", name: "Mist of the Strait", category: "Reagent", sub: "Special Reagent",
    prize: 0, rarity: "Uncommon", attacks: [], provides: ["Mundane"],
    reagentText: "Provides Mundane Reagent. The creature this card is attached to can't be affected by Special Conditions.",
    setLabel: "Founders' Pool",
  },

  {
    id: "aelder-0364", name: "Moonwell Water", category: "Reagent", sub: "Special Reagent",
    prize: 0, rarity: "Rare", attacks: [], provides: ["Tide"],
    reagentText: "Provides Tide Reagent. The Tide creature this card is attached to recovers from all Special Conditions and can't be affected by any Special Conditions.",
    setLabel: "Chaos Unbound 84",
  },

  // Basic Reagent
  E("aelder-0365", "Mandrake Root", "Wild"),
  E("aelder-0366", "Brimstone Ash", "Ember"),
  E("aelder-0367", "Spring Water", "Tide"),
  E("aelder-0368", "Storm Pearl", "Storm"),
  E("aelder-0369", "Nightshade", "Arcane"),
  E("aelder-0370", "Redmoss Tonic", "War"),
  E("aelder-0371", "Grave Dirt", "Grave"),
  E("aelder-0372", "Embersteel Ingot", "Forge"),
];



// Rename-export flags/flavor (alpha = former ex tier, legendary = former
// V tier, bondGroup = bonded-line grouping) + gold mirroring by baseId.
const ALPHA_IDS = new Set(["aelder-0002", "aelder-0003", "aelder-0012", "aelder-0013", "aelder-0020", "aelder-0021", "aelder-0022", "aelder-0030", "aelder-0031", "aelder-0035", "aelder-0036", "aelder-0037", "aelder-0042", "aelder-0046", "aelder-0049", "aelder-0052", "aelder-0054", "aelder-0056", "aelder-0057", "aelder-0060", "aelder-0067", "aelder-0069", "aelder-0071", "aelder-0073", "aelder-0078", "aelder-0081", "aelder-0102", "aelder-0103", "aelder-0105", "aelder-0130", "aelder-0131", "aelder-0132", "aelder-0143", "aelder-0145", "aelder-0148", "aelder-0152", "aelder-0154", "aelder-0171", "aelder-0172", "aelder-0173", "aelder-0174", "aelder-0175", "aelder-0176", "aelder-0177", "aelder-0178", "aelder-0179", "aelder-0180", "aelder-0181", "aelder-0182", "aelder-0183", "aelder-0184", "aelder-0185", "aelder-0186", "aelder-0187", "aelder-0188", "aelder-0189", "aelder-0190", "aelder-0191", "aelder-0192", "aelder-0193", "aelder-0194", "aelder-0195", "aelder-0196", "aelder-0197", "aelder-0198", "aelder-0199", "aelder-0200", "aelder-0201", "aelder-0202", "aelder-0203", "aelder-0204", "aelder-0205", "aelder-0262", "aelder-0286", "aelder-0287", "aelder-0288", "aelder-0289", "aelder-0290", "aelder-0291", "aelder-0292", "aelder-0293", "aelder-0294", "aelder-0295", "aelder-0296", "aelder-0297", "aelder-0310", "aelder-0319", "aelder-0320", "aelder-0321"]);
const LEGENDARY_IDS = new Set(["aelder-0266", "aelder-0267", "aelder-0326", "aelder-0328", "aelder-0329"]);
const BOND_IDS = new Set(["aelder-0150", "aelder-0151", "aelder-0152", "aelder-0204"]);
const GOLD_BASE: Record<string, string> = {"aelder-0171": "aelder-0002", "aelder-0172": "aelder-0003", "aelder-0173": "aelder-0012", "aelder-0174": "aelder-0020", "aelder-0175": "aelder-0030", "aelder-0176": "aelder-0036", "aelder-0177": "aelder-0049", "aelder-0178": "aelder-0052", "aelder-0179": "aelder-0054", "aelder-0180": "aelder-0013", "aelder-0181": "aelder-0022", "aelder-0182": "aelder-0031", "aelder-0183": "aelder-0035", "aelder-0184": "aelder-0037", "aelder-0185": "aelder-0042", "aelder-0186": "aelder-0046", "aelder-0187": "aelder-0056", "aelder-0188": "aelder-0057", "aelder-0189": "aelder-0060", "aelder-0190": "aelder-0067", "aelder-0191": "aelder-0069", "aelder-0192": "aelder-0071", "aelder-0193": "aelder-0073", "aelder-0194": "aelder-0021", "aelder-0195": "aelder-0102", "aelder-0196": "aelder-0103", "aelder-0197": "aelder-0105", "aelder-0198": "aelder-0130", "aelder-0199": "aelder-0131", "aelder-0200": "aelder-0132", "aelder-0201": "aelder-0143", "aelder-0202": "aelder-0145", "aelder-0203": "aelder-0148", "aelder-0204": "aelder-0152", "aelder-0205": "aelder-0154"};
const FLAVOR: Record<string, string> = {"aelder-0001": "A squire hound with a wooden sword and a heart too big for it.", "aelder-0002": "Hester's ace ascended: a Ser of Courage, brave beyond caution.", "aelder-0003": "Seraphine's ace: the Ser ascended and forge-blessed, seeking courage by aura.", "aelder-0004": "It hugs opponents the way bears hug trees.", "aelder-0005": "The pit boards groan when he takes his stance.", "aelder-0006": "A shrine idol of waystone; it wakes when its sun-kin stands near.", "aelder-0007": "A shrine idol of sunstone, paired with the Waystone Idol.", "aelder-0008": "It is not a tree. It is very committed to the suggestion.", "aelder-0009": "A standing stone that decided, one day, to stand elsewhere.", "aelder-0010": "It hides in Saffron's reagent jars and giggles at customers.", "aelder-0011": "It dances attendance on the Pixie Queen, and the shop dust settles in patterns.", "aelder-0012": "Aldous's ace ascended: the Pixie Queen, and the court holds its breath.", "aelder-0013": "First of the Pixie Queen's court, embracing power like a dance partner.", "aelder-0014": "It eats nightshade berries and grins at things unseen.", "aelder-0015": "A soul that missed its road, drifting over the graveyard wall.", "aelder-0016": "It ferries the unquiet dead across the night sky, toll unpaid.", "aelder-0017": "It sewed itself an strider costume, hoping to be loved like one.", "aelder-0018": "A Wyrmroost hatchling, tail-flame sputtering, already too proud to flee.", "aelder-0019": "Grown into its fire, it answers every challenge with a mouthful of flame.", "aelder-0020": "Hypatia's ace ascended: the White Wyrm, and the sky turns to fire.", "aelder-0021": "Ascended beyond dragonkind, it is less a beast than a burning verdict.", "aelder-0022": "It dances in forge-sparks at Warhaven, and the embers dance attendance.", "aelder-0023": "Where the Emberdeep's vents meet the sea, it breathes scalding fog.", "aelder-0024": "It basks on cooling flows and hoards coals like a miser hoards coin.", "aelder-0025": "A walking furnace; smiths leave offerings and keep their distance.", "aelder-0026": "A mountain-pass ogre that gathers its kin before it starts swinging.", "aelder-0027": "The elder of the pass, hammering lightning into the stones.", "aelder-0028": "It roots in Kingsport churchyard soil and grows fat on old sorrow.", "aelder-0029": "The bloom on its back opens only where the dead are restless.", "aelder-0030": "Ascended in the deep grove, it harvests strength and returns it as sap.", "aelder-0031": "The teal-masked warden of Eldergrove's deep woods, dancing the seasons round.", "aelder-0032": "Where it naps, flowers open out of season and the grove keeps watch.", "aelder-0033": "A slow elder of the East Forest, its boughs heavy with clarifying fruit.", "aelder-0034": "Its mane turns with the seasons, green in spring, gold before the frost.", "aelder-0035": "Beautiful and poisonous; the marshes keep their distance.", "aelder-0036": "Elowen's ace. Death ascended, and the sky made room.", "aelder-0037": "A scarlet streak over the Blue Boar at closing time.", "aelder-0038": "It digs where the Sunken Warrens' tunnels soften, and is gone before torches arrive.", "aelder-0039": "Segment upon segment, it drills where the Sunken Warrens go dark.", "aelder-0040": "Downy, screeching, and already stealing shiny things.", "aelder-0041": "She nests on the cliffs north-west of Kingsport and hates visitors.", "aelder-0042": "The Siren of the cliffs, crowned in stolen gold.", "aelder-0043": "The face of the game: a forest strider, cheek-sparks crackling, beloved in every town.", "aelder-0044": "Grown frenzied and storm-fed, it outruns the thunder it calls down.", "aelder-0045": "No two grow alike; the wildwood decides what each kit becomes.", "aelder-0046": "Its rings glow when the moon does; Prudence walks it at dusk.", "aelder-0047": "Prudence feeds the graveyard shades; they keep the thieves honest.", "aelder-0048": "Its claws pass through armor and arrive cold.", "aelder-0049": "The Ancient Lich ascended; even other liches keep counsel.", "aelder-0050": "A lizardman scout of the strait marshes, quick and quiet.", "aelder-0051": "A lizardman warrior, water-edge blades flashing.", "aelder-0052": "Isambard's ace ascended: the Serpentfolk Matriarch, dealing death from the shallows.", "aelder-0053": "A drifting eye of the deep, drawn to lantern-light on night water.", "aelder-0054": "When it ascends, every eye opens at once and the sea goes still.", "aelder-0055": "It glides the strait in slow circles, and the shoals follow in its shadow.", "aelder-0056": "King of the Kingsport docks; every guild secret passes his whiskers first.", "aelder-0057": "Alpha of the lizardman shamans, dealing death from the marsh mist.", "aelder-0058": "A bone squire, small, dead, and eager to serve.", "aelder-0059": "A bone knight, carrying its squire into every battle.", "aelder-0060": "The skeletal knight commander, launching its squires like siege shot.", "aelder-0061": "Hazel's picnic blanket has a heartbeat. Do not wake it.", "aelder-0062": "A hatchling of the Kingsport river shallows, all appetite and spray.", "aelder-0063": "Grown bold in the strait currents, it coils where the Oreholm boats pass.", "aelder-0064": "Old sailors swear its passing raises a wake that swamps lesser boats.", "aelder-0065": "A marsh hatchling, jaws snapping at shadows and ankles alike.", "aelder-0066": "Grown into its jaws, it owns every bank it haunts.", "aelder-0067": "Ascended elder of the marshes; its crunch ends arguments.", "aelder-0068": "It spins frost-silk in the cold corners of the docks.", "aelder-0069": "Ned's ace. When she ascends, the strait skins over with ice.", "aelder-0070": "All teeth and appetite, patrolling the harbor mouth.", "aelder-0071": "Morwenna's ace ascended: the Deep Shark, all hunger and teeth.", "aelder-0072": "A frost troll whelp, shaking snow from its boughs at travellers.", "aelder-0073": "Ascended, the frost troll brings the avalanche down with it.", "aelder-0074": "A dizzy pond duck of the Kingsport river, holding its aching head.", "aelder-0075": "The swift river duck; the headache lifted, and so did the speed.", "aelder-0076": "A snow weasel thief, quick-clawed and quicker to vanish.", "aelder-0077": "Packlord of the snow weasels, crowned in frost and spite.", "aelder-0078": "Older than the strait, and colder than the deep beneath it.", "aelder-0079": "It begs fish at the Oaken Oar and always gets them.", "aelder-0080": "White as spume, it shepherds the seal pups through the strait.", "aelder-0081": "The full-grown Kraken; ships change course at the sight of it.", "aelder-0082": "A harbor remora, sharp-finned and always in a bigger fish's shadow.", "aelder-0083": "An octopus bombardier, lobbing ink from the harbor rocks.", "aelder-0084": "It runs the strait at dawn, hooves striking sparks from the waves.", "aelder-0085": "A frostback hatchling, a living iceberg with a frozen shell-back.", "aelder-0086": "The frostback elder; whole coves freeze in its slow passing.", "aelder-0087": "A timid shore skitter, gone before the gulls notice it.", "aelder-0088": "The armored shore lord, terror of every quiet cove.", "aelder-0089": "It pinches dockhands who leave crates too near the water.", "aelder-0090": "Old Ned swears it remembers every boot that ever kicked it.", "aelder-0091": "The great sea-beast sailors name only in port, and quietly.", "aelder-0092": "A pistol shrimp of the strait; its snap cracks like a siege engine.", "aelder-0093": "The bombard shrimp, grown into a living cannon of the shallows.", "aelder-0094": "It sleeps through winter in the snowfields, dreaming of wings.", "aelder-0095": "Its wing-dust settles like first frost and lulls watchmen to sleep.", "aelder-0096": "The beast of the north wind, trio-kin to the Pyre Lion and Storm Tiger.", "aelder-0097": "It naps through lectures and wakes three rooms away.", "aelder-0098": "Spoon in hand, it draws power the way scribes draw ink.", "aelder-0099": "The Archmage's hand is gentle, and utterly final.", "aelder-0100": "It has read every book in the Lyceum, twice, and judges you for none.", "aelder-0101": "It shrieks over Eldergrove Cemetery for the sheer joy of the echo.", "aelder-0102": "Queen of the banshee sprites; her dirge empties whole streets.", "aelder-0103": "Ascended in crystal, it wears a garland of light no blade can cut.", "aelder-0104": "A maiden of moonlight, beckoning travellers off the safe path.", "aelder-0105": "Ascended under a full moon, her wings shed luminous dust.", "aelder-0106": "It sleeps on the spellbooks. Nobody moves it. Nobody.", "aelder-0107": "Its ears unfold and the candles lean away.", "aelder-0108": "It bounces on its own pearl of power and never stops grinning.", "aelder-0109": "Grown grand on pearl-magic, it dances its power into step.", "aelder-0110": "The hag of the Eldergrove woods, whose kiss leaves frost on the lips.", "aelder-0111": "A tumble of grave-brambles that rolls where no wind blows.", "aelder-0112": "A bramble wraith; the haunted bramble learned to hunt.", "aelder-0113": "A sprite of the Oreholm salt mines, seasoning every tunnel it haunts.", "aelder-0114": "Stacked salt given legs, and a grudge against the damp.", "aelder-0115": "The elder of the salt golems; its touch preserves and punishes.", "aelder-0116": "A coal sprite of the Kingsport mine, rolling sparks behind it.", "aelder-0117": "A mine cart that stood up, loaded itself, and kept the gem.", "aelder-0118": "The elder coal golem, tar-bellied and patient as the deep earth.", "aelder-0119": "His kicks arrive before the bell finishes ringing.", "aelder-0120": "Gareth taught him footwork; the pit taught him the rest.", "aelder-0121": "The spinning fighter of the pit; the bell is still ringing.", "aelder-0122": "He carries the towels and dreams of the main bout.", "aelder-0123": "A novice of the Abbey of Mercy, gathering calm before the strike.", "aelder-0124": "The monk's seventh kick lands like a bell toll.", "aelder-0125": "A cave gloomwing, poison-tailed and grinning in the dark.", "aelder-0126": "Grown stone-winged, it rings its prey in poison.", "aelder-0127": "An antlion of the Shattered Coast, jaws waiting under the sand.", "aelder-0128": "The winged antlion, humming over the Shattered Coast pits.", "aelder-0129": "A sand wyrm of the Shattered Coast, singing in the dunes.", "aelder-0130": "Older than Oreholm's mines, and harder than the mountain they cut.", "aelder-0131": "Ascended champion of the brigand camps, masked and magnificent.", "aelder-0132": "The Titan ascended; the earth itself takes a side.", "aelder-0133": "The wild phoenix of the Ash Roost, wings beating embers.", "aelder-0134": "A white wyrm wreathed in forge-fire, Wyrmroost kin.", "aelder-0135": "A squire of living coals, gathering strength for its knighthood.", "aelder-0136": "The forge page knighted, cinder-blade burning violet.", "aelder-0137": "Its tails smoulder like banked coals; Rosalind keeps one by the hearth.", "aelder-0138": "Nine tails, nine grudges, all of them patient.", "aelder-0139": "A cinder fox kit; its ear-tufts smoulder when it is pleased.", "aelder-0140": "The cinder vixen carries a burning twig and a duelist's temper.", "aelder-0141": "The cinder oracle reads futures in forge-fire and speaks in sparks.", "aelder-0142": "A hell cat cub, already practising the family glare.", "aelder-0143": "Ascended alpha of Kingsport's hell cats; its roar sets dry grass alight.", "aelder-0144": "A pack-calf of the volcanic slopes, calling its herd to the warmth.", "aelder-0145": "Ascended lava beast; its meteors roast whole hillsides.", "aelder-0146": "A farmyard piglet gone forge-wild, snorting sparks.", "aelder-0147": "It singes first and asks questions never.", "aelder-0148": "Ascended lord of the ember boars, blast-furnace proud.", "aelder-0149": "A maned fire-beast that walks the Emberdeep's vents at dusk.", "aelder-0150": "Slow kin of the Lava Lizard, breathing steady fire.", "aelder-0151": "Its shell is cooling magma; its temper is not.", "aelder-0152": "The Phoenix Alpha, golden-feathered herald of the roost.", "aelder-0153": "The old bestiary salamander, born in flame and thriving there.", "aelder-0154": "Queen of the fire salamanders, plotting in the coals.", "aelder-0155": "Kindled into ember plumage, it flares over the rooftops.", "aelder-0156": "A falcon of flame, hunting from the high thermals.", "aelder-0157": "A hearth robin, chirping sparks from the chimney pots.", "aelder-0158": "A hedgerow sparrow with a thief's eye for bright things.", "aelder-0159": "Its drill-beak has opened more helms than any arrow.", "aelder-0160": "The provisioner's post bird, gifts in its tail-sack, slap ready.", "aelder-0161": "It steals Hazel's picnic crumbs with military precision.", "aelder-0162": "The park flock follows it like a feathered militia.", "aelder-0163": "The Kingsport starlings' dread elder, stooping like a hawk.", "aelder-0164": "An imp in the tavern hearth-fan, calling its kin down the chimney.", "aelder-0165": "Warhaven's eaglet, pecking at wounds twice its size.", "aelder-0166": "The Eagle of Courage, clutching banners and foes alike.", "aelder-0167": "The Kingsport docks cormorant, spitting whatever it swallowed.", "aelder-0168": "An owlet of the Kingsport Public Library, stabbing at page corners.", "aelder-0169": "The library's night owl, hoarding jewels and marginalia.", "aelder-0170": "A grandfather wyrm of the Eldergrove woods, kindly and very old.", "aelder-0171": "Hester's ace ascended: a Ser of Courage, brave beyond caution.", "aelder-0172": "Seraphine's ace: the Ser ascended and forge-blessed, seeking courage by aura.", "aelder-0173": "Aldous's ace ascended: the Pixie Queen, and the court holds its breath.", "aelder-0174": "Hypatia's ace ascended: the White Wyrm, and the sky turns to fire.", "aelder-0175": "Ascended in the deep grove, it harvests strength and returns it as sap.", "aelder-0176": "Elowen's ace. Death ascended, and the sky made room.", "aelder-0177": "The Ancient Lich ascended; even other liches keep counsel.", "aelder-0178": "Isambard's ace ascended: the Serpentfolk Matriarch, dealing death from the shallows.", "aelder-0179": "When it ascends, every eye opens at once and the sea goes still.", "aelder-0180": "First of the Pixie Queen's court, embracing power like a dance partner.", "aelder-0181": "It dances in forge-sparks at Warhaven, and the embers dance attendance.", "aelder-0182": "The teal-masked warden of Eldergrove's deep woods, dancing the seasons round.", "aelder-0183": "Beautiful and poisonous; the marshes keep their distance.", "aelder-0184": "A scarlet streak over the Blue Boar at closing time.", "aelder-0185": "The Siren of the cliffs, crowned in stolen gold.", "aelder-0186": "Its rings glow when the moon does; Prudence walks it at dusk.", "aelder-0187": "King of the Kingsport docks; every guild secret passes his whiskers first.", "aelder-0188": "Alpha of the lizardman shamans, dealing death from the marsh mist.", "aelder-0189": "The skeletal knight commander, launching its squires like siege shot.", "aelder-0190": "Ascended elder of the marshes; its crunch ends arguments.", "aelder-0191": "Ned's ace. When she ascends, the strait skins over with ice.", "aelder-0192": "Morwenna's ace ascended: the Deep Shark, all hunger and teeth.", "aelder-0193": "Ascended, the frost troll brings the avalanche down with it.", "aelder-0194": "Ascended beyond dragonkind, it is less a beast than a burning verdict.", "aelder-0195": "Queen of the banshee sprites; her dirge empties whole streets.", "aelder-0196": "Ascended in crystal, it wears a garland of light no blade can cut.", "aelder-0197": "Ascended under a full moon, her wings shed luminous dust.", "aelder-0198": "Older than Oreholm's mines, and harder than the mountain they cut.", "aelder-0199": "Ascended champion of the brigand camps, masked and magnificent.", "aelder-0200": "The Titan ascended; the earth itself takes a side.", "aelder-0201": "Ascended alpha of Kingsport's hell cats; its roar sets dry grass alight.", "aelder-0202": "Ascended lava beast; its meteors roast whole hillsides.", "aelder-0203": "Ascended lord of the ember boars, blast-furnace proud.", "aelder-0204": "The Phoenix Alpha, golden-feathered herald of the roost.", "aelder-0205": "Queen of the fire salamanders, plotting in the coals.", "aelder-0206": "Fenwick of the Kingsport Public Library discards a draft without blinking.", "aelder-0207": "One verse from Tamsin and every hand at the table is dealt anew.", "aelder-0208": "The Watch captain points, and someone is dragged into the open.", "aelder-0209": "Blythe requisitions anything the guild owns, usually before being asked.", "aelder-0210": "\"Begin again, and begin better.\" - Mira's counsel to every new adventurer.", "aelder-0211": "He looks at a young creature and sees plainly what it will become.", "aelder-0212": "Pay the crystal its price in memories, and it calls what you name.", "aelder-0213": "A two-note whistle every young beast on the farmsteads knows.", "aelder-0214": "One whiff and every young beast in the stable comes running.", "aelder-0215": "One draught, and a season of growing happens between heartbeats.", "aelder-0216": "Mark the rune, speak the word, and stand where your ally stood.", "aelder-0217": "The alchemist's staple, bitter as candor and twice as welcome.", "aelder-0218": "What the harbor takes, the dragnet sometimes argues back.", "aelder-0219": "A good mage never leaves spent reagents lying in the mud.", "aelder-0220": "Clay fired with grave-earth; it holds power the way a cup holds rain.", "aelder-0221": "Read it over the fallen, and the road back is shorter than feared.", "aelder-0222": "Every unproven name in Aeldermark, inked and ready to be called.", "aelder-0223": "The bailiff drags a chosen foe into the open, papers served.", "aelder-0224": "The great net of the Kingsport docks, hauled at first light.", "aelder-0225": "Her mercy mends what bandages cannot reach.", "aelder-0226": "He trades places with the current and charges in stories.", "aelder-0227": "One toll from the abbey bell and every wound remembers stillness.", "aelder-0228": "Guildmaster Harrow's first lesson: bring the right kin for the road.", "aelder-0229": "A pellet of forge cinders that mends as it warms.", "aelder-0230": "The forge-tender stokes, and spent reagents glow anew.", "aelder-0231": "Woven for duelists who refuse to fall the first time.", "aelder-0232": "Struck at Warhaven for those who stand when standing is hardest.", "aelder-0233": "It has outlived three heroes and expects a fourth.", "aelder-0234": "Grab hold; the docks look after their own.", "aelder-0235": "It lends the wearer an ogre's arm, briefly and rudely.", "aelder-0236": "Cobblers of Coinhaven swear the wearer is halfway gone before turning.", "aelder-0237": "A charm of harpy feathers; the wearer is lighter, and harder to hold.", "aelder-0238": "The grove east of Kingsport, where young beasts are called by name.", "aelder-0239": "Warhaven's dueling pit, where the town settles its arguments.", "aelder-0240": "North-east of the bank, where the healers ask no questions.", "aelder-0241": "Warm shallows where Tide creatures trade places with the current.", "aelder-0242": "The abbey garden at Eldergrove, where even retreat is a kind of prayer.", "aelder-0243": "Rising thermals over the Ash Roost, where Ember wings rest easy.", "aelder-0244": "A cluster of grave-seeds, each whispering where the roots should go.", "aelder-0245": "A storm newt of the marshes, poison and lightning in a small skin.", "aelder-0246": "A candle shade; follow its flame in the Sunken Warrens and you will not come back.", "aelder-0247": "A lantern wraith, drifting the graveyard paths with stolen light.", "aelder-0248": "A grey wolf pup of the Kingsport farmlands, all ears and courage.", "aelder-0249": "A vault wraith, haunting a chest it will not leave.", "aelder-0250": "A scaled whelp, drilling with the other dragon-kin at dawn.", "aelder-0251": "A scaled knight, its scales ringing like mail.", "aelder-0252": "A pair of barn mice, inseparable and up to something.", "aelder-0253": "A wyvern hatchling, dreaming of the sky it cannot yet reach.", "aelder-0254": "A wyvern chrysalis, armored and waiting for wings.", "aelder-0255": "A Kingsport house cat, singing at windowsills for supper.", "aelder-0256": "A mine whelp, gnawing ore in the dark below Oreholm.", "aelder-0257": "A mine chrysalis, sleeping in stone and dreaming of tyranny.", "aelder-0258": "A bladed drone of the Spiderfolk hive, scythes honed on dungeon stone.", "aelder-0259": "A lodestone sprite, a magnetic forge-automaton of Oreholm.", "aelder-0260": "A lodestone golem, two sprites fused into one stubborn engine.", "aelder-0261": "A pearl-scaled sea wyrm of the deep strait, older than the charts.", "aelder-0262": "The Pixie Duchess, of the Heritage court and a rival royal line.", "aelder-0263": "A lizardman shaman of the strait marshes, quiet as rising water.", "aelder-0264": "A star wisp, a child of the night sky over Runemere.", "aelder-0265": "A waystone chrysalis, sleeping until its sun wakes it.", "aelder-0266": "The Imp Prince, veiled, travelling Aeldermark incognito.", "aelder-0267": "A shrine elder alpha, elder beast of the eight shrines of the Principles.", "aelder-0268": "It rooted on Ashenmere's shore and grew taller than the palms it mimics.", "aelder-0269": "Painted at the Ash Roost at dawn, wings beating embers into the thermals.", "aelder-0270": "A kraken calf, gentle yet, ferrying lost sailors toward shore.", "aelder-0271": "The frost phoenix of the northern strait, counterpart to the Ash Phoenix.", "aelder-0272": "A storm roc that rides the strait storms, spiked and screaming.", "aelder-0273": "The storm newt elder, strumming thunder out of the marsh air.", "aelder-0274": "A storm granary mouse, ever-hungry and crackling with static.", "aelder-0275": "Painted at graveyard dawn: a drifting soul, still missing its road.", "aelder-0276": "A chandelier spectre, grand and hungry, haunting halls no one built.", "aelder-0277": "A dire wolf, grown from farmland pup to forest legend.", "aelder-0278": "The graveyard cat, Grave-dark cousin of the Alley Cat.", "aelder-0279": "A cutpurse whelp of the brigand camps, learning the trade.", "aelder-0280": "A forge cat of Oreholm, iron-furred and coin-eyed.", "aelder-0281": "The golden vault lord, grown rich on a thousand hauntings.", "aelder-0282": "A scaled warlord, whose scales sound the charge.", "aelder-0283": "The ordinary Kingsport alley cat, kin to One-Eyed Tom the Alley Alpha.", "aelder-0284": "A shroud fox kit, grave-shrouded kin to the Foxfire line.", "aelder-0285": "A barn mouse clan, a whole family in one small frame.", "aelder-0286": "A prize alpha of the swamp crocs, ember-throated and merry about it.", "aelder-0287": "The shaman alpha at dusk, when the marsh belongs to it alone.", "aelder-0288": "The Forest Strider Alpha at dawn, parading the whole flock behind it.", "aelder-0289": "The Forest Strider Alpha at dusk, when its sparks show brightest.", "aelder-0290": "The Pit Fiend, daemon-lord of the Emberdeep's depths, painted in fire.", "aelder-0291": "The Imp Prince Alpha, painted in the Lyceum gardens at play.", "aelder-0292": "The Ki-rin, ribboned and serene, a Wildwood Kit grown holy.", "aelder-0293": "A lich alpha, painted grinning in the graveyard dark.", "aelder-0294": "A wishing star sprite alpha; wish carefully, it is listening.", "aelder-0295": "The dread wyvern, painted over Wyrmroost at blood-red dusk.", "aelder-0296": "The Pit Fiend in futuristic foil; even the Emberdeep keeps its distance.", "aelder-0297": "The Imp Prince Alpha in futuristic foil; the court pretends not to stare.", "aelder-0298": "The Imp Prince in red: the first of three Prism art variants.", "aelder-0299": "The Imp Prince in green: the second of three Prism art variants.", "aelder-0300": "The Imp Prince in blue: the third of three Prism art variants.", "aelder-0301": "The heritage printing: the Forest Strider as Kingsport first knew it.", "aelder-0302": "The Greater Dragon of Wyrmroost, neither hatchling nor legend - merely ruinous.", "aelder-0303": "The Mistress of the Harbor, Heritage Patron of Kingsport's docks.", "aelder-0304": "A song sprite of the Blue Boar; the whole tavern sings along.", "aelder-0305": "The Grave-dark printing: the same snow weasel, hunting by night.", "aelder-0306": "A radiant cousin of the Grove Sprite, seen at shrines at dawn.", "aelder-0307": "The silver roc of the strait, guardian of the deep crossing.", "aelder-0308": "The house cat matriarch, Heritage elder of every warm hearth.", "aelder-0309": "The Tyrant of Oreholm Mines, woken, and the mountain remembers.", "aelder-0310": "The hive's avenger; its chitin wings ring like drawn steel.", "aelder-0311": "The lodestone elder; the forge's oldest engine, still deciding.", "aelder-0312": "The pearl sea wyrm ascendant, and the tides rearrange around it.", "aelder-0313": "A sprite of Candor, keeping Runemere's knowledge in trust.", "aelder-0314": "The greater gloomwing, Heritage terror of the deep caves.", "aelder-0315": "The Lich, prime and patient, at the heart of the haunting.", "aelder-0316": "The top half of the Legend: the Mare of Nightmares, one creature in two printings.", "aelder-0317": "The bottom half of the Legend: the Mare of Dreams, one creature in two printings.", "aelder-0318": "The Nameless Pilgrim, a Heritage Patron whose name is withheld.", "aelder-0319": "The Shadow Wyrm Alpha, Heritage lord of the high dark.", "aelder-0320": "A tinker-built mantis of Oreholm brass; nobody admits to winding it.", "aelder-0321": "The Pixie Queen ascendant; the whole court kneels in light.", "aelder-0322": "The battle-shaman, broken from its old form into something warlike.", "aelder-0323": "The sun lion, woken from waystone; its road is the dawn.", "aelder-0324": "A bog mosquito brute, swamp-born and ogre-sized.", "aelder-0325": "The mascot paired with the Storm Wyrm; a prize legend of the Heritage set.", "aelder-0326": "An embersteel blade wolf, bearing its blade like a sworn knight.", "aelder-0327": "A storm tiger of the open plains, thunder in its stride.", "aelder-0328": "The Imp King ascended, and every imp in the Emberdeep bows.", "aelder-0329": "The shrine elder ascendant; the shrines answer when it calls.", "aelder-0330": "The humble Kingsport harbor carp; no greater form in the pool - yet.", "aelder-0331": "Celebration art: the Forest Strider at the Kingsport Exchange, posing.", "aelder-0332": "Celebration art: the Forest Strider charging across Kingsport Park.", "aelder-0333": "Celebration art: the Forest Strider scattering sparks over the docks.", "aelder-0334": "Celebration art: the Forest Strider peering into a traveller's pack.", "aelder-0335": "Celebration art: the Forest Strider napping outside the Blue Boar.", "aelder-0336": "Celebration art: the Forest Strider alone at the East Forest edge, waiting.", "aelder-0337": "Celebration art: the Forest Strider calling a stablemate from the farmlands.", "aelder-0338": "Celebration art: the Forest Strider outrunning a storm over the strait.", "aelder-0339": "Celebration art: the Forest Strider gnawing a fencepost at the stables.", "aelder-0340": "Celebration art: the Forest Strider scurrying through the Kingsport market.", "aelder-0341": "Celebration art: the Forest Strider hiding in a hedgerow near Eldergrove.", "aelder-0342": "Celebration art: a chain of Forest Striders, cheek to cheek, sparking.", "aelder-0343": "Celebration art: the Forest Strider rolling down the Oreholm hills.", "aelder-0344": "Celebration art: the Forest Strider intruding, slightly, on a picnic.", "aelder-0345": "Celebration art: the Forest Strider sparring at the Warhaven dueling pit.", "aelder-0346": "Celebration art: the Forest Strider aiming a spark at a practice dummy.", "aelder-0347": "Celebration art: the Forest Strider's tail, iron-hard, at the Oreholm forge.", "aelder-0348": "Celebration art: the Forest Strider rewriting a storm over Runemere.", "aelder-0349": "Celebration art: the Forest Strider hanging from an Eldergrove bough, kicking sparks.", "aelder-0350": "Celebration art: the Forest Strider charging up the Valorgate road.", "aelder-0351": "Celebration art: the Forest Strider in Ashenmere's sea breeze, utterly content.", "aelder-0352": "Celebration art: the Forest Strider dodging through Coinhaven's canals.", "aelder-0353": "Celebration art: the Forest Strider on a night stroll past the graveyard gate.", "aelder-0354": "Celebration art: the Forest Strider leaping for air off the Kingsport docks.", "aelder-0355": "Celebration art: the Forest Strider playing rough with the harbor seals.", "aelder-0356": "Celebration art: the Forest Strider storing a storm in its cheeks at Skerry.", "aelder-0357": "Celebration art: the Forest Strider warring with lightning over Cutthroat Cay.", "aelder-0358": "Celebration art: the Forest Strider, contented, outside the Abbey of Mercy.", "aelder-0359": "Celebration art: the Forest Strider calling crashing lightning to the Ash Roost.", "aelder-0360": "Celebration art: the Forest Strider wrathful on the Wyrmroost road, cheeks ablaze.", "aelder-0361": "Cut with a tailwind; attune it and the bearer is already charging.", "aelder-0362": "A stone that remembers every school of magic at once.", "aelder-0363": "Bottled where the strait fog swallows lantern-light whole.", "aelder-0364": "It fizzes with moonlight and will not sit still in the cup.", "aelder-0365": "Pulled screaming from rich earth; the Wild school's first reagent.", "aelder-0366": "Scraped from volcanic stone; the Ember school's first reagent.", "aelder-0367": "Drawn at dawn from a clear spring; the Tide school's first reagent.", "aelder-0368": "It hums before a storm; the Storm school's reagent.", "aelder-0369": "Beautiful, poisonous, precise; the Arcane school's reagent.", "aelder-0370": "Bitter, red, and bracing; the War school swears by it.", "aelder-0371": "Turned earth from a quiet grave; the Grave school's reagent.", "aelder-0372": "An embersteel ingot, green-veined and stubborn; the Forge school's reagent."};
for (const card of CARDS) {
  card.setCode = "COA"; // all 372 base-set printings; CHA has no printings yet
  card.flavor = FLAVOR[card.id] ?? "";
  if (ALPHA_IDS.has(card.id)) card.alpha = true;
  if (LEGENDARY_IDS.has(card.id)) card.legendary = true;
  if (BOND_IDS.has(card.id)) card.bondGroup = "ember-bond";
  card.perPrintingCopyLimit = card.artTier === "Celebration";
  const baseId = GOLD_BASE[card.id];
  if (baseId) {
    const base = CARDS.find((c) => c.id === baseId);
    if (base) Object.assign(card, { ...base, id: card.id, rarity: "Gilded Hyper Rare" as Rarity,
      setLabel: card.setLabel, gold: true, baseId, flavor: FLAVOR[card.id] ?? base.flavor });
  }
}
// Rename-export attack/ability names + card text (mechanics unchanged).
const CARD_TEXT: Record<string, { a: [string, string][]; ab: [string, string] | null; t: string; s: string; n: string }> = {"aelder-0001": {"a": [["Eager Thrust", "During your next turn, this creature can't use Eager Thrust."]], "ab": null, "t": "", "s": "Ascension Rising 76", "n": "Knight Errant"}, "aelder-0002": {"a": [["Courage Jab", "Attach up to 3 Redmoss Tonic cards from your discard pile to your Benched creature in any way you like."], ["Brave Ascension", "During your next turn, this creature can't use Brave Ascension."]], "ab": null, "t": "", "s": "Ascension Rising 77", "n": "Ser of Courage"}, "aelder-0003": {"a": [["Dancing Fist of Courage", "If your opponent's Active creature is a Alpha creature, this attack does 120 more damage."]], "ab": ["Seeker of Courage", "Once during your turn, if this creature is in the Active Spot, you may search your deck for a Patron card, reveal it, and put it into your hand. Then, shuffle your deck."], "t": "", "s": "Fists of the Current 058 · Preview", "n": "Ser of Courage, Forge-Blessed"}, "aelder-0004": {"a": [["Spiral Punch", ""], ["Stand Your Ground", ""]], "ab": null, "t": "", "s": "Ascension Rising 72", "n": "Pit Grappler"}, "aelder-0005": {"a": [["Crushing Press", "This creature also does 70 damage to itself."]], "ab": ["Heave-Ho Throw", "Once during your turn, when you play this creature from your hand to evolve 1 of your creature, you may switch in 1 of your opponent's Benched creature to the Active Spot."], "t": "", "s": "Ascension Rising 73", "n": "Pit Grapple-Master"}, "aelder-0006": {"a": [["Moon Gem", ""]], "ab": ["Cycle of the Moon", "Once during your turn, if Sunstone Idol is in play, you may discard a Redmoss Tonic card from your hand in order to draw 3 cards. You can't use more than 1 Cycle of the Moon Ability each turn."], "t": "", "s": "Ascension Rising 74", "n": "Waystone Idol"}, "aelder-0007": {"a": [["Sun Beam", "If you don't have Waystone Idol on your Bench, this attack does nothing. This attack's damage isn't affected by Weakness or Resistance."]], "ab": null, "t": "", "s": "Ascension Rising 75", "n": "Sunstone Idol"}, "aelder-0008": {"a": [["Stonewood Slam", "This creature also does 30 damage to itself."]], "ab": ["Scamper Off", "If this creature has any damage counters on it, it has no Retreat Cost."], "t": "", "s": "Starlight Radiance 74", "n": "Stonewood Mimic"}, "aelder-0009": {"a": [["Stone Kick", "This attack also does 20 damage to 1 of your opponent's Benched creature."], ["Warden's Might", "During your next turn, this creature can't use attacks."]], "ab": null, "t": "", "s": "Ascension Rising 81", "n": "Standing-Stone Warden"}, "aelder-0010": {"a": [["Gather", "Draw a card."], ["Sprite Butt", ""]], "ab": null, "t": "", "s": "Ascension Rising 58", "n": "Pixie Sprite"}, "aelder-0011": {"a": [["Pixie Slap", ""]], "ab": ["Refining Dance", "You must discard a card from your hand in order to use this Ability. Once during your turn, you may draw 2 cards."], "t": "", "s": "Tempest of Silver 68", "n": "Pixie Handmaiden"}, "aelder-0012": {"a": [["Queen's Wishes", "For each of your Benched creature, search your deck for a Nightshade card and attach it to that creature. Then, shuffle your deck."], ["Symphonia of the Court", "This attack does 50 damage for each Arcane reagent attached to all of your creature."]], "ab": null, "t": "", "s": "Ascension Rising 60", "n": "Pixie Queen"}, "aelder-0013": {"a": [["Courtly Miracle", "This creature recovers from all Special Conditions."]], "ab": ["Embrace of the Court", "As often as you like during your turn, you may attach a Nightshade card from your discard pile to 1 of your Arcane creature. If you do, put 2 damage counters on that creature. (You can't use this Ability on a creature that would be Knocked Out.)"], "t": "", "s": "Crimson and Amethyst 86", "n": "Pixie Courtier"}, "aelder-0014": {"a": [["Mind Twist", "Your opponent's Active creature is now Confused."]], "ab": ["Nightshade Rush", "Once during your turn, if this creature has any Grave reagent attached, you may move up to 3 damage counters from 1 of your creature to 1 of your opponent's creature."], "t": "", "s": "Masquerade at Dusk 95", "n": "Nightshade Monkey"}, "aelder-0015": {"a": [["Swell", "During your opponent's next turn, this creature takes 10 less damage from attacks."]], "ab": null, "t": "", "s": "Crown of Stars 60", "n": "Drifting Soul"}, "aelder-0016": {"a": [["All Souls Burst", "This attack does 50 damage for each of your Drifting Soul and Soul Barge in play. This attack also does 30 damage to each of your Drifting Soul and Soul Barge."]], "ab": null, "t": "", "s": "Crown of Stars 61", "n": "Soul Barge"}, "aelder-0017": {"a": [["Imp's Eye", "Put 7 damage counters on your opponent's Active creature."]], "ab": ["Shroud Guard", "Prevent all damage done to this creature by attacks from your opponent's Alpha creature and Legendary creature."], "t": "", "s": "Evolved Realms 97", "n": "Strider-Shrouded Imp"}, "aelder-0018": {"a": [["Ember Spit", ""]], "ab": ["Lightfoot", "If this creature has no reagent attached, it has no Retreat Cost."], "t": "", "s": "Wyrmfire Phantoms 11", "n": "Drake"}, "aelder-0019": {"a": [["Dragonfire", ""]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 12", "n": "Dragon"}, "aelder-0020": {"a": [["White Inferno", "Discard any amount of Ember reagent from among your creature, and this attack does 90 damage for each card you discarded in this way."]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 13", "n": "White Wyrm"}, "aelder-0021": {"a": [["Wyrmfire Cataclysm", "Discard 3 reagents from this creature, and this attack does 280 damage to 1 of your opponent's creature. (Don't apply Weakness and Resistance for Benched creature.)"]], "ab": null, "t": "", "s": "Heroes Ascendant 22", "n": "Ancient Wyrm"}, "aelder-0022": {"a": [["Wing of Flame", ""]], "ab": ["Fan the Ascension", "As often as you like during your turn, if you have any Ember Ascension Alpha creature in play, you may attach a Brimstone Ash card from your hand to 1 of your Benched Ember creature."], "t": "", "s": "Wyrmfire Phantoms 18", "n": "Phoenix Dancer Alpha"}, "aelder-0023": {"a": [["Scald", "Your opponent's Active creature is now Burned."], ["Vent the Boiler", "Put 2 Ember reagent attached to this creature into your hand."]], "ab": null, "t": "", "s": "Ascension Rising 25", "n": "Steam Beast of the Emberdeep"}, "aelder-0024": {"a": [["Stoke the Forge", "Search your deck for up to 2 basic reagent cards, reveal them, and put them into your hand. Then, shuffle your deck."], ["Cinder Blast", ""]], "ab": null, "t": "", "s": "Delta Sovereignty 20", "n": "Lava Lizard"}, "aelder-0025": {"a": [["Furnace Charge", ""]], "ab": ["Forge-Kin Tithe", "Once during your turn, you may use this Ability. Attach a Brimstone Ash card, a Storm Pearl card, or 1 of each from your hand to your Storm Ogre Elder and Magma Elemental in any way you like."], "t": "", "s": "Delta Sovereignty 21", "n": "Magma Elemental"}, "aelder-0026": {"a": [["Call the Pass-Kin", "Search your deck for up to 2 Basic creature and put them onto your Bench. Then, shuffle your deck."], ["Ogre Headbutt", ""]], "ab": null, "t": "", "s": "Delta Sovereignty 30", "n": "Storm Ogre"}, "aelder-0027": {"a": [["Ogre Slam", "Flip a coin. If heads, your opponent's Active creature is now Paralyzed."], ["Storm Hammer", "Discard any amount of basic reagent from this creature, and this attack does 60 damage for each card you discarded in this way."]], "ab": null, "t": "", "s": "Delta Sovereignty 31", "n": "Storm Ogre Elder"}, "aelder-0028": {"a": [["Rootbind", "During your opponent's next turn, the Defending creature can't retreat."]], "ab": null, "t": "", "s": "Ascension Rising 1", "n": "Corpser Sprout"}, "aelder-0029": {"a": [["Scything Fronds", ""]], "ab": null, "t": "", "s": "Ascension Rising 2", "n": "Corpser"}, "aelder-0030": {"a": [["Gravebloom Crush", "Heal 30 damage from this creature."]], "ab": ["Sapflow", "As often as you like during your turn, you may move a Mandrake Root from 1 of your creature to another of your creature."], "t": "", "s": "Ascension Rising 3", "n": "Elder Reaper"}, "aelder-0031": {"a": [["Shower of a Thousand Leaves", "This attack does 30 more damage for each reagent attached to both Active creature."]], "ab": ["Dance of the Grove", "Once during your turn, you may attach a Mandrake Root card from your hand to this creature. If you attached reagent to a creature in this way, draw a card."], "t": "", "s": "Masquerade at Dusk 25", "n": "Grove Warden Alpha"}, "aelder-0032": {"a": [["Thorn Kick", ""]], "ab": ["Petal Ward", "Prevent all damage done to your Benched creature that don't have a Rule Box by attacks from your opponent's creature."], "t": "", "s": "Fated Rivals 10", "n": "Grove Sprite"}, "aelder-0033": {"a": [["Scything Bough", ""]], "ab": ["Bower of Clarity", "Your creature that have any Wild reagent attached can't be Confused, and recover from being Confused."], "t": "", "s": "The Brilliant Sky 5", "n": "Old Groveback"}, "aelder-0034": {"a": [["Blessing of Leaves", "Attach a Mandrake Root card from your hand to 1 of your Benched creature. If you do, heal all damage from that creature."], ["Beam of Sunlight", ""]], "ab": null, "t": "", "s": "Masquerade at Dusk 11", "n": "Leafmane"}, "aelder-0035": {"a": [["Plague Arrow", "This attack does 100 damage to 1 of your opponent's creature."]], "ab": ["Turn the Tale", "Once during your turn, if any of your creature were Knocked Out during your opponent's last turn, you may draw 3 cards. You can't use more than 1 Turn the Tale Ability each turn."], "t": "", "s": "The Shrouded Tale 38", "n": "Plague Pheasant Alpha"}, "aelder-0036": {"a": [["Storm of Bone", "This attack does 50 damage for each Ember reagent and each Storm reagent attached to all of your creature."]], "ab": ["Death's Roar", "Once during your turn, when you play this creature from your hand onto your Bench, you may look at the top 4 cards of your deck and attach a basic reagent card you find there to this creature. Shuffle the other cards and put them on the bottom of your deck."], "t": "", "s": "Delta Sovereignty 84", "n": "Skeletal Dragon"}, "aelder-0037": {"a": [["Sky Blade", "During your next turn, this creature can't attack."]], "ab": ["Sky Dancer", "Your Basic creature in play have no Retreat Cost."], "t": "", "s": "Storm Surge 76", "n": "Scarlet Sky Wyrm Alpha"}, "aelder-0038": {"a": [["Worrying Bite", ""], ["Burrow Deep", "Flip a coin. If heads, during your opponent's next turn, prevent all damage from and effects of attacks done to this creature."]], "ab": null, "t": "", "s": "Forces of Time 128", "n": "Cave Burrower"}, "aelder-0039": {"a": [["Cave-In Crush", ""]], "ab": ["Burrow Away", "Once during your turn, you may draw 3 cards. If you drew any cards in this way, shuffle this creature and all attached cards into your deck."], "t": "", "s": "Forces of Time 129", "n": "Deep Cave Burrower"}, "aelder-0040": {"a": [["Wing Gust", ""]], "ab": null, "t": "", "s": "Blackglass Flames 162", "n": "Harpy Fledgling"}, "aelder-0041": {"a": [["Talon Strike", ""]], "ab": null, "t": "", "s": "Blackglass Flames 163", "n": "Harpy"}, "aelder-0042": {"a": [["Queen's Gale", "You may discard a Grounds in play."]], "ab": ["Keen Search", "Once during your turn, you may search your deck for a card and put it into your hand. Then, shuffle your deck. You can't use more than 1 Keen Search Ability each turn."], "t": "", "s": "Blackglass Flames 164", "n": "Harpy Queen"}, "aelder-0043": {"a": [["Cheek Spark", "This attack does 10 damage to 1 of your opponent's creature."]], "ab": null, "t": "", "s": "Forces of Time 51", "n": "Forest Strider"}, "aelder-0044": {"a": [["Thunderclap", "This creature also does 50 damage to itself."]], "ab": ["Ground the Storm", "When 1 of your creature is Knocked Out by damage from an attack from your opponent's creature, you may move a Storm reagent from that creature to this creature."], "t": "", "s": "The First Bestiary 26", "n": "Frenzied Strider"}, "aelder-0045": {"a": [["Headlong Charge", "This creature also does 10 damage to itself."]], "ab": ["Eager Growth", "As long as this creature is in the Active Spot, it can evolve during your first turn or the turn you play it."], "t": "", "s": "Prismatic Ascensions 74", "n": "Wildwood Kit"}, "aelder-0046": {"a": [["Moonlit Mirage", "Your opponent's Active creature is now Confused."], ["Waystone Tithe", "Discard all reagents from this creature, and take a Prize card."]], "ab": null, "t": "", "s": "Prismatic Ascensions 60", "n": "Hell Hound"}, "aelder-0047": {"a": [["Grave Grudge", ""]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 54", "n": "Shade"}, "aelder-0048": {"a": [["Wraith Bolt", ""]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 55", "n": "Wraith"}, "aelder-0049": {"a": [["Gale of the Void", "Move an reagent from this creature to 1 of your Benched creature."]], "ab": ["Concealment of Shadow", "If any of your Grave creature are Knocked Out by damage from an attack from your opponent's Alpha creature, that player takes 1 fewer Prize card. (This effect doesn't stack.)"], "t": "", "s": "Wyrmfire Phantoms 56", "n": "Ancient Lich"}, "aelder-0050": {"a": [["Marsh Gathering", "Draw a card."], ["Marsh Spout", ""]], "ab": null, "t": "", "s": "Chaos Unbound 20", "n": "Lizardman Scout"}, "aelder-0051": {"a": [["Marsh Summoning", "Search your deck for up to 3 creature, reveal them, and put them into your hand. Then, shuffle your deck."], ["Tide Edge", ""]], "ab": null, "t": "", "s": "Chaos Unbound 21", "n": "Lizardman Warrior"}, "aelder-0052": {"a": [["Matriarch's Whirl", "You may put a Tide reagent attached to this creature into your hand. If you do, this attack does 80 more damage."]], "ab": ["Mortal Throwing-Star", "Once during your turn, if this creature is in the Active Spot, you may discard a Spring Water card from your hand in order to use this Ability. Place 6 damage counters on 1 of your opponent's creature."], "t": "", "s": "Chaos Unbound 22", "n": "Serpentfolk Matriarch"}, "aelder-0053": {"a": [["Spout", ""]], "ab": null, "t": "", "s": "The Perfected Order 20", "n": "Lesser Gazer"}, "aelder-0054": {"a": [["Tidal Lance", "This attack also does 50 damage to 1 of your opponent's Benched creature."], ["Void Gaze", "This attack's damage isn't affected by Weakness or Resistance, or by any effects on your opponent's Active creature."]], "ab": null, "t": "", "s": "The Perfected Order 21", "n": "Ascended Gazer"}, "aelder-0055": {"a": [["Call of the Shoal", "Search your deck for up to 2 Basic creature and put them onto your Bench. Then, shuffle your deck."], ["Breaking Wave", ""]], "ab": null, "t": "", "s": "Ascension Rising 32", "n": "Tide Ray"}, "aelder-0056": {"a": [["Slip the Watch", "Put this creature and all attached cards into your hand."]], "ab": ["Spymaster's Tip", "Once during your turn, when you play this creature from your hand onto your Bench, you may search your deck for a Patron card, reveal it, and put it into your hand. Then, shuffle your deck."], "t": "", "s": "The Perfected Order 62", "n": "One-Eyed Tom, Alley Alpha"}, "aelder-0057": {"a": [["Shaman's Blade", "You may search your deck for a card and put it into your hand. Then, shuffle your deck."], ["Mirage of the Marsh", "Discard 2 reagents from this creature. This attack does 120 damage to 2 of your opponent's creature."]], "ab": null, "t": "", "s": "Masquerade at Dusk 106", "n": "Lizardman Shaman Alpha"}, "aelder-0058": {"a": [["Squire's Grudge", ""], ["Bone Bite", ""]], "ab": null, "t": "", "s": "Masquerade at Dusk 128", "n": "Bone Squire"}, "aelder-0059": {"a": [["Bone Knight Headbutt", ""]], "ab": ["Knight's Reconnaissance", "Once during your turn, you may look at the top 2 cards of your deck, put 1 of them into your hand, and put the other card on the bottom of your deck."], "t": "", "s": "Masquerade at Dusk 129", "n": "Bone Knight"}, "aelder-0060": {"a": [["Commander's Charge", ""], ["Phantom Command Dive", "Put 6 damage counters on your opponent's Benched creature in any way you like. (Prototype: all 6 on 1 Benched creature.)"]], "ab": null, "t": "", "s": "Masquerade at Dusk 130", "n": "Skeletal Knight Commander"}, "aelder-0061": {"a": [["First, Food", "Attach an reagent card from your hand to this creature. If you do, heal 60 damage from this creature."], ["Hill-Shaking Slam", ""]], "ab": null, "t": "", "s": "Masquerade at Dusk 136", "n": "Slumbering Hill Bear"}, "aelder-0062": {"a": [["Spitting Jet", "This attack does 10 damage to 1 of your opponent's creature. (Don't apply Weakness and Resistance for Benched creature.)"]], "ab": null, "t": "", "s": "Fists of the Current 14 · Preview", "n": "River Serpent Fry"}, "aelder-0063": {"a": [["Foam Blast", "Flip a coin. If heads, your opponent's Active creature is now Paralyzed."]], "ab": null, "t": "", "s": "Fists of the Current 15 · Preview", "n": "Sea Serpent"}, "aelder-0064": {"a": [["Crushing Wave", ""]], "ab": ["Tidecaller's Surge", "As long as this creature is in play, attacks used by your Tide creature do 30 more damage to your opponent's Benched creature (before applying Weakness and Resistance). This Ability's effect doesn't stack. (It boosts Bench damage your attacks already do — it doesn't add splash to attacks that only hit the Active creature.)"], "t": "", "s": "Fists of the Current 16 · Preview", "n": "Deep Sea Serpent"}, "aelder-0065": {"a": [["Snapping Intrusion", "This creature also does 10 damage to itself."]], "ab": null, "t": "", "s": "Heroes Ascendant 41", "n": "Alligator Hatchling"}, "aelder-0066": {"a": [["Bone Crunch", "Flip a coin. If heads, discard an reagent from your opponent's Active creature."]], "ab": null, "t": "", "s": "Heroes Ascendant 42", "n": "Alligator"}, "aelder-0067": {"a": [["Crunch of the Elder", "If your opponent's Active creature already has any damage counters on it, this attack does 200 more damage."]], "ab": null, "t": "", "s": "Heroes Ascendant 43", "n": "Elder Alligator"}, "aelder-0068": {"a": [["Frost Nip", ""]], "ab": null, "t": "", "s": "Heroes Ascendant 46", "n": "Frost Spiderling"}, "aelder-0069": {"a": [["Witch's Refrain", "This attack does 50 damage for each card in your opponent's hand."], ["Absolute Winter", "Your opponent's Active creature is now Asleep."]], "ab": null, "t": "", "s": "Heroes Ascendant 47", "n": "White Witch of the Strait"}, "aelder-0070": {"a": [["Reef Charge", "This creature also does 10 damage to itself."]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 60", "n": "Reef Shark Pup"}, "aelder-0071": {"a": [["Fang of Greed", "Draw 2 cards."], ["Jaws of Hunger", "If this creature has any damage counters on it, this attack does 150 more damage."]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 61", "n": "Deep Shark"}, "aelder-0072": {"a": [["Whelp's Beat", ""], ["Icy Snowfall", ""]], "ab": null, "t": "", "s": "Ascension Rising 35", "n": "Frost Troll Whelp"}, "aelder-0073": {"a": [["Avalanche Hammer", "Discard the top 6 cards of your deck. This attack does 100 damage for each Spring Water card you discarded in this way."], ["Barrier of Frost", "During your opponent's next turn, this creature takes 30 less damage from attacks."]], "ab": null, "t": "", "s": "Ascension Rising 36", "n": "Frost Troll"}, "aelder-0074": {"a": [["Dizzy Ram", ""]], "ab": ["Dampening Headache", "creature in play (both yours and your opponent's) lose any Ability that requires the creature using it to Knock Out itself."], "t": "", "s": "Heroes Ascendant 39", "n": "Dizzy Pond Duck"}, "aelder-0075": {"a": [["River Pump", "This attack does 20 more damage for each Tide reagent attached to this creature."]], "ab": ["Dampening Calm", "creature in play (both yours and your opponent's) lose any Ability that requires the creature using it to Knock Out itself."], "t": "", "s": "Heroes Ascendant 40", "n": "Swift River Duck"}, "aelder-0076": {"a": [["Weasel Cut", ""], ["Pack Besetting", "During your opponent's next turn, the Defending creature can't retreat."]], "ab": null, "t": "", "s": "Heroes Ascendant 44", "n": "Snow Weasel"}, "aelder-0077": {"a": [["Packlord Slash", ""], ["Hailclaw", "Discard all reagents from this creature. Your opponent's Active creature is now Paralyzed."]], "ab": null, "t": "", "s": "Heroes Ascendant 45", "n": "Snow Weasel Packlord"}, "aelder-0078": {"a": [["Glacial Charge", "Attach up to 2 Spring Water cards from your discard pile to this creature."], ["Prison of Ice", "Discard 2 reagents from this creature. Your opponent's Active creature is now Paralyzed."]], "ab": null, "t": "", "s": "Heroes Ascendant 48", "n": "Ancient Ice Elemental"}, "aelder-0079": {"a": [["Harbor Splash", ""], ["Wave Slap", ""]], "ab": null, "t": "", "s": "The Perfected Order 18", "n": "Harbor Seal Pup"}, "aelder-0080": {"a": [["Wave Slap", ""]], "ab": ["Wash Ashore", "As often as you like during your turn, you may move a Tide reagent from 1 of your Benched creature to your Active creature."], "t": "", "s": "The Perfected Order 19", "n": "White Harbor Seal"}, "aelder-0081": {"a": [["Kraken Turn", "This attack does 30 damage for each Tide reagent attached to this creature. Recall Rune this creature with 1 of your Benched creature."], ["Riding Wave", ""]], "ab": null, "t": "", "s": "The Perfected Order 22", "n": "Kraken"}, "aelder-0082": {"a": [["Sharp-Fin Slash", ""]], "ab": null, "t": "", "s": "Chaos Unbound 16", "n": "Harbor Remora"}, "aelder-0083": {"a": [["Ink Jet", "During your opponent's next turn, if the Defending creature tries to attack, your opponent flips 2 coins. If either of them is tails, that attack doesn't happen."], ["Bombardier's Tantrum", "This creature is now Confused."]], "ab": null, "t": "", "s": "Chaos Unbound 17", "n": "Octopus Bombardier"}, "aelder-0084": {"a": [["Strait Charge", "This attack also does 20 damage to 1 of your opponent's Benched creature."], ["Tide Mirror", "Move an reagent from this creature to 1 of your Benched creature."]], "ab": null, "t": "", "s": "Chaos Unbound 19", "n": "Kelpie of the Oreholm Strait"}, "aelder-0085": {"a": [["Chilling Bite", ""], ["Breath of Frost", ""]], "ab": null, "t": "", "s": "Chaos Unbound 23", "n": "Frostback Hatchling"}, "aelder-0086": {"a": [["Iceberg Breaking", "Discard the top 6 cards of your deck. This attack does 60 damage for each Spring Water card you discarded in this way."], ["Elder's Frost Stamp", ""]], "ab": null, "t": "", "s": "Chaos Unbound 24", "n": "Frostback Elder"}, "aelder-0087": {"a": [["Skitter Gnaw", ""], ["Spiral Skitter Punch", ""]], "ab": null, "t": "", "s": "Chaos Unbound 25", "n": "Shore Skitter"}, "aelder-0088": {"a": [["Lord's Critical Slash", "If your opponent's creature is Knocked Out by damage from this attack, during your opponent's next turn, prevent all damage from and effects of attacks done to this creature."], ["Shore Lord's Might", "During your next turn, this creature can't use attacks."]], "ab": null, "t": "", "s": "Chaos Unbound 26", "n": "Armored Shore Lord"}, "aelder-0089": {"a": [["Dockside Pinch", ""], ["Crashing Tackle", "This creature also does 10 damage to itself."]], "ab": null, "t": "", "s": "Ascension Rising 33", "n": "Dock Crab"}, "aelder-0090": {"a": [["Iron Pinch", ""], ["Claw Riposte", "If this creature has any damage counters on it, this attack can be used for 1 Grave reagent."]], "ab": null, "t": "", "s": "Ascension Rising 85", "n": "Dread Dock Crab"}, "aelder-0091": {"a": [["Leviathan Riptide", "This attack does 20 damage for each Spring Water card in your discard pile. Then, shuffle those cards into your deck."], ["Swirling Deep", "Discard 2 reagents from this creature."]], "ab": null, "t": "", "s": "Ascension Rising 34", "n": "Leviathan of the Deep"}, "aelder-0092": {"a": [["Pistol Splash", ""]], "ab": null, "t": "", "s": "Ascension Rising 37", "n": "Pistol Shrimp of the Strait"}, "aelder-0093": {"a": [["Bombard Jet", "Discard all reagents from this creature."]], "ab": ["Fall Back and Reload", "Once during your turn, when this creature moves from the Active Spot to your Bench, you may attach up to 2 Spring Water cards from your hand to this creature."], "t": "", "s": "Ascension Rising 38", "n": "Bombard Shrimp"}, "aelder-0094": {"a": [["Burrow in Snow", "Flip a coin. If heads, during your opponent's next turn, prevent all damage from and effects of attacks done to this creature."]], "ab": null, "t": "", "s": "Ascension Rising 42", "n": "Rime Grub"}, "aelder-0095": {"a": [["Wings of Rime", "This attack does 20 damage to each of your opponent's creature. Your opponent's Active creature is now Asleep."]], "ab": null, "t": "", "s": "Ascension Rising 43", "n": "Rimewing Moth"}, "aelder-0096": {"a": [["Fall of Crystal Water", "If you have at least 4 Tide reagent in play, this attack does 90 more damage."]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 26", "n": "Beast of the North Wind"}, "aelder-0097": {"a": [["Blink Strike", "Recall Rune this creature with 1 of your Benched creature."]], "ab": null, "t": "", "s": "Ascension Rising 54", "n": "Runemere Apprentice"}, "aelder-0098": {"a": [["Journeyman's Bolt", ""]], "ab": ["Draw of the Arcane", "Once during your turn, when you play this creature from your hand to evolve 1 of your creature, you may draw 2 cards."], "t": "", "s": "Ascension Rising 55", "n": "Runemere Journeyman"}, "aelder-0099": {"a": [["Archmage's Hand", "Place 2 damage counters on your opponent's Active creature for each card in your hand."]], "ab": ["Draw of the Arcane", "Once during your turn, when you play this creature from your hand to evolve 1 of your creature, you may draw 3 cards."], "t": "", "s": "Ascension Rising 56", "n": "Archmage of Runemere"}, "aelder-0100": {"a": [["Sage's Rebuke", ""], ["Sage's Counsel", "This attack does 60 damage for each Ascension Alpha creature on your Bench."]], "ab": null, "t": "", "s": "Fists of the Current · Preview", "n": "Lyceum Sage Ape"}, "aelder-0101": {"a": [["Banshee Grudge", ""]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 35", "n": "Banshee Sprite"}, "aelder-0102": {"a": [["Sixfold Hex", "You may draw cards until you have 6 cards in your hand."]], "ab": ["Swirling Dirge", "While this creature is in the Active Spot, whenever your opponent's Active creature moves to the Bench during their turn, their new Active creature is now Confused."], "t": "", "s": "Wyrmfire Phantoms 36", "n": "Banshee Queen"}, "aelder-0103": {"a": [["Garland of Light", "Discard up to 2 reagents from this creature. This attack does 120 damage for each card you discarded in this way."]], "ab": ["Crystal Coat", "This creature takes 30 less damage from attacks (after applying Weakness and Resistance)."], "t": "", "s": "Wyrmfire Phantoms 41", "n": "Crystal Gargoyle"}, "aelder-0104": {"a": [["Beckon", "Recall Rune in 1 of your opponent's Benched creature to the Active Spot."], ["Moonlit Flop", ""]], "ab": null, "t": "", "s": "The Perfected Order 30", "n": "Moon Wisp Maiden"}, "aelder-0105": {"a": [["Falling Moons", "You may discard up to 4 reagents cards from your hand. This attack does 40 more damage for each card you discarded in this way."]], "ab": ["Moonlit Wing", "Prevent all effects of your opponent's creature's Abilities done to this creature."], "t": "", "s": "The Perfected Order 31", "n": "Moon Wisp Matriarch"}, "aelder-0106": {"a": [["Catnap", "Heal 20 damage from this creature."], ["Shop Stampede", ""]], "ab": null, "t": "", "s": "The Perfected Order 33", "n": "Mage-Shop Cat"}, "aelder-0107": {"a": [["Bewilder", "Your opponent's Active creature is now Confused."], ["Arcane Bolt", "This attack does 30 more damage for each reagent attached to your opponent's Active creature."]], "ab": null, "t": "", "s": "The Perfected Order 34", "n": "Mage's Familiar"}, "aelder-0108": {"a": [["Pearl Spin", "Flip 3 coins. This attack does 10 damage for each heads."]], "ab": null, "t": "", "s": "Ascension Rising 62", "n": "Arcane Piglet"}, "aelder-0109": {"a": [["Pearl Sphere", ""]], "ab": ["Pearl-Dance Steps", "Once during your turn, when you play this creature from your hand to evolve 1 of your creature, you may look at the top 4 cards of your deck and attach any number of basic reagent cards you find there to your creature in any way you like. Shuffle the other cards back into your deck."], "t": "", "s": "Ascension Rising 63", "n": "Arcane Pearl Boar"}, "aelder-0110": {"a": [["Hag's Hex", "This attack does 30 more damage for each reagent attached to your opponent's Active creature."]], "ab": null, "t": "", "s": "Ascension Rising 57", "n": "Winter Hag"}, "aelder-0111": {"a": [["Bramble Ambush", "Place 1 damage counter on 1 of your opponent's creature."]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 46", "n": "Haunted Bramble"}, "aelder-0112": {"a": [["Bramble Sphere", ""]], "ab": ["Thorn Prison", "Once during your turn, when you play this creature from your hand to evolve 1 of your creature, you may make your opponent's Active creature Confused."], "t": "", "s": "Wyrmfire Phantoms 47", "n": "Bramble Wraith"}, "aelder-0113": {"a": [["Salt Ram", ""]], "ab": null, "t": "", "s": "Ascension Rising 82", "n": "Salt Sprite"}, "aelder-0114": {"a": [["Salt Hurl", "This attack's damage isn't affected by Resistance."]], "ab": null, "t": "", "s": "Ascension Rising 83", "n": "Salt Golem"}, "aelder-0115": {"a": [["Salt Hammer", ""]], "ab": ["Power of Salt", "Attacks used by your War creature do 30 more damage to your opponent's Active creature (before applying Weakness and Resistance)."], "t": "", "s": "Ascension Rising 84", "n": "Elder Salt Golem"}, "aelder-0116": {"a": [["Coal-Slap", ""]], "ab": null, "t": "", "s": "Heroes Ascendant 118", "n": "Mine Coal Sprite"}, "aelder-0117": {"a": [["Cart Press", "During your opponent's next turn, this creature takes 20 less damage from attacks."], ["Coal Gem", ""]], "ab": null, "t": "", "s": "Heroes Ascendant 119", "n": "Coal Cart Golem"}, "aelder-0118": {"a": [["Tar Blast", "If you have 10 or more Redmoss Tonic cards in your discard pile, this attack does 140 damage to 1 of your opponent's creature. If you don't, this attack does nothing."], ["Mountain Bump", "Discard 3 reagents from this creature."]], "ab": null, "t": "", "s": "Heroes Ascendant 120", "n": "Elder Coal Golem"}, "aelder-0119": {"a": [["Whirlwind Kick", "This attack does 10 damage to each of your opponent's creature. Then, switch this creature with 1 of your Benched creature."], ["Sweeping Kick", ""]], "ab": null, "t": "", "s": "The First Bestiary 106 · Heritage", "n": "Kicker of the Dueling Pit"}, "aelder-0120": {"a": [["Pit Jab", "During your next turn, this creature's Pit Jab attack does 60 more damage (before applying Weakness and Resistance)."]], "ab": ["Counterpunch", "If this creature is in the Active Spot and is damaged by an attack from your opponent's creature (even if this creature is Knocked Out), put 3 damage counters on the Attacking creature."], "t": "", "s": "The First Bestiary 107 · Heritage", "n": "Boxer of the Dueling Pit"}, "aelder-0121": {"a": [["Whirling Draw", "Shuffle your hand into your deck. Then, draw 6 cards."], ["Whirling Sweep", ""]], "ab": null, "t": "", "s": "Heroes Ascendant 102", "n": "Whirling Duelist of Warhaven"}, "aelder-0122": {"a": [["Page's Flurry", "Flip a coin until you get tails. This attack does 30 more damage for each heads."]], "ab": null, "t": "", "s": "Ascension Rising 71", "n": "Dueling Pit Page"}, "aelder-0123": {"a": [["Gather Calm", "Draw a card."], ["Novice Slap", ""]], "ab": null, "t": "", "s": "Heroes Ascendant 103", "n": "Abbey of Mercy Novice"}, "aelder-0124": {"a": [["Seventh Kick of the Abbey", "If you don't have exactly 7 cards in your hand, this attack does nothing."]], "ab": null, "t": "", "s": "Heroes Ascendant 104", "n": "Abbey of Mercy Monk"}, "aelder-0125": {"a": [["Gloomwing Sting", "Your opponent's Active creature is now Poisoned."]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 49", "n": "Gloomwing"}, "aelder-0126": {"a": [["Ring of Poison", "Your opponent's Active creature is now Poisoned. During your opponent's next turn, that creature can't retreat."]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 50", "n": "Gargoyle"}, "aelder-0127": {"a": [["Double Antlion Headbutt", "Flip 2 coins. This attack does 10 damage for each heads."]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 51", "n": "Antlion of the Shattered Coast"}, "aelder-0128": {"a": [["Great Wing Vibration", ""]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 52", "n": "Winged Antlion"}, "aelder-0129": {"a": [["Cutting Sand Wind", ""]], "ab": ["Sand Wingbeats", "Once during your turn, when you play this creature from your hand to evolve 1 of your creature, you may discard the top 2 cards of your opponent's deck. You may also use this Ability if this creature is in the Active Spot and is Knocked Out by damage from an attack from your opponent's creature."], "t": "", "s": "Wyrmfire Phantoms 53", "n": "Sand Wyrm"}, "aelder-0130": {"a": [["Mountain Charge", "Attach up to 2 Redmoss Tonic cards from your discard pile to this creature."], ["Boulder of Ages", "If your opponent's Active creature is a Stage 2 creature, this attack does 140 more damage."]], "ab": null, "t": "", "s": "Heroes Ascendant 107", "n": "Ancient Earth Elemental"}, "aelder-0131": {"a": [["Champion's Somersault Dive", "If there is a Grounds in play, this attack does 140 more damage. Then, discard that Grounds."]], "ab": ["Brigand's Tenacity", "If this creature would be Knocked Out by damage from an attack, flip a coin. If heads, this creature is not Knocked Out and its remaining HP becomes 10."], "t": "", "s": "Heroes Ascendant 116", "n": "Brigand Champion"}, "aelder-0132": {"a": [["Wave of the Earth", "During your opponent's next turn, this creature takes 30 less damage from attacks."], ["Titan's Nullification", "For each of your opponent's creature, flip a coin. If heads, this attack does 150 damage to that creature. (Don't apply Weakness and Resistance for Benched creature.)"]], "ab": null, "t": "", "s": "The Perfected Order 47", "n": "Titan"}, "aelder-0133": {"a": [["Wings of Ash", "If your opponent's Active creature is a Alpha creature, this attack does 90 more damage."]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 14", "n": "Ash Phoenix"}, "aelder-0134": {"a": [["Wyrm Combustion", ""], ["Burning Wyrmfire", "This creature also does 60 damage to itself."]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 17", "n": "Ember Wyrm"}, "aelder-0135": {"a": [["Stoke the Coals", "Search your deck for up to 2 basic reagent cards, reveal them, and put them into your hand. Then, shuffle your deck."], ["Page's Chop", ""]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 19", "n": "Forge Page"}, "aelder-0136": {"a": [["Cinder Slash", "Discard 4 Brimstone Ash cards from your hand. If you can't discard 4 cards in this way, this attack does nothing."]], "ab": null, "t": "", "s": "Wyrmfire Phantoms 20", "n": "Knight of Cinders"}, "aelder-0137": {"a": [["Ember Nip", "Your opponent's Active creature is now Burned."]], "ab": null, "t": "", "s": "Chaos Unbound 8", "n": "Foxfire Kit"}, "aelder-0138": {"a": [["Foxfire Transfer", "Move all damage counters from 1 of your Benched creature to your opponent's Active creature."], ["Corpse-Candle", ""]], "ab": null, "t": "", "s": "Chaos Unbound 9", "n": "Elder Foxfire"}, "aelder-0139": {"a": [["Call the Den", "Search your deck for up to 2 Basic creature and put them onto your Bench. Then, shuffle your deck."], ["Steady Cinder Breath", ""]], "ab": null, "t": "", "s": "Chaos Unbound 11", "n": "Cinder Fox Kit"}, "aelder-0140": {"a": [["Vixen's Flame Jet", "Discard an reagent from this creature."]], "ab": null, "t": "", "s": "Chaos Unbound 12", "n": "Cinder Vixen"}, "aelder-0141": {"a": [["Oracle's Ember Storm", "This attack does 30 damage for each reagent attached to all creature."]], "ab": ["Fire-Reading", "Once during your turn, you may discard a Brimstone Ash card from your hand. If you do, draw cards until you have 7 cards in your hand."], "t": "", "s": "Chaos Unbound 13", "n": "Cinder Oracle"}, "aelder-0142": {"a": [["Cub Tackle", ""]], "ab": null, "t": "", "s": "Chaos Unbound 14", "n": "Hell Cat Cub"}, "aelder-0143": {"a": [["Alpha's Bellow", "During your opponent's next turn, attacks used by the Defending creature do 50 less damage (before applying Weakness and Resistance)."], ["Hellfire Roar", "This attack does 10 less damage for each damage counter on this creature."]], "ab": null, "t": "", "s": "Chaos Unbound 15", "n": "Hell Cat Alpha"}, "aelder-0144": {"a": [["Call the Herd", "Search your deck for up to 2 Basic creature and put them onto your Bench. Then, shuffle your deck."], ["Lava Flare", ""]], "ab": null, "t": "", "s": "Ascension Rising 21", "n": "Lava Calf"}, "aelder-0145": {"a": [["Roasting Breath", "If your opponent's Active creature is Burned, this attack does 160 more damage."], ["Meteor of the Mountain", "Discard 2 reagents from this creature."]], "ab": null, "t": "", "s": "Ascension Rising 22", "n": "Lava Beast"}, "aelder-0146": {"a": [["Ember Snort", ""]], "ab": null, "t": "", "s": "Heroes Ascendant 29", "n": "Ember Piglet"}, "aelder-0147": {"a": [["Great Singe", "Your opponent's Active creature is now Burned."]], "ab": null, "t": "", "s": "Heroes Ascendant 30", "n": "Ember Boar"}, "aelder-0148": {"a": [["Crimson Furnace Blast", "This creature also does 60 damage to itself."]], "ab": null, "t": "", "s": "Heroes Ascendant 31", "n": "Ember Boar Lord"}, "aelder-0149": {"a": [["Pyre Fall", "If you have at least 4 Ember reagent in play, this attack does 90 more damage."]], "ab": null, "t": "", "s": "Heroes Ascendant 25", "n": "Pyre Lion of the Emberdeep"}, "aelder-0150": {"a": [["Steady Lava Breath", ""]], "ab": null, "t": "", "s": "Heroes Ascendant 23", "n": "Lava Slug"}, "aelder-0151": {"a": [["Magma Burst", "Discard up to 5 Ember reagent from this creature. This attack does 70 damage for each card you discarded in this way."]], "ab": ["Melt into the Flow", "If this creature has no reagent attached, it has no Retreat Cost."], "t": "", "s": "Heroes Ascendant 24", "n": "Magma Snail"}, "aelder-0152": {"a": [["Feathers of Daybreak", "Heal 50 damage from each of your creature."]], "ab": ["Golden Phoenix Flame", "Once during your turn, you may attach up to 2 Brimstone Ash cards from your hand to 1 of your Benched Ethan's creature."], "t": "", "s": "Heroes Ascendant 26", "n": "Phoenix Alpha"}, "aelder-0153": {"a": [["Salamander Ember", "Discard an reagent from this creature."]], "ab": null, "t": "", "s": "The Perfected Order 15", "n": "Fire Salamander"}, "aelder-0154": {"a": [["Queen's Plot", "Search your deck for up to 2 cards and put them into your hand. Then, shuffle your deck."], ["Dire Claws", "Your opponent's Active creature is now Burned and Poisoned. Recall Rune this creature with 1 of your Benched creature."]], "ab": null, "t": "", "s": "The Perfected Order 16", "n": "Salamander Queen"}, "aelder-0155": {"a": [["Ember Flare", ""]], "ab": null, "t": "", "s": "The Perfected Order 13", "n": "Ember Robin"}, "aelder-0156": {"a": [["Falcon Wing of Flame", ""]], "ab": ["Hunt from the Thermals", "Once during your turn, you may flip a coin. If heads, discard a random card from your opponent's hand."], "t": "", "s": "The Perfected Order 14", "n": "Flame Falcon"}, "aelder-0157": {"a": [["Hearth Chirp", "Search your deck for up to 2 creature that have War Resistance, reveal them, and put them into your hand. Then, shuffle your deck."], ["Robin Peck", ""]], "ab": null, "t": "", "s": "The Perfected Order 66", "n": "Hearth Robin"}, "aelder-0158": {"a": [["Hedge Pluck", "Before doing damage, discard all creature Gears from your opponent's Active creature."]], "ab": null, "t": "", "s": "Ascension Rising 102", "n": "Hedge Sparrow"}, "aelder-0159": {"a": [["Drilling Beak", "Flip 5 coins. This attack does 30 damage for each heads."]], "ab": null, "t": "", "s": "Ascension Rising 103", "n": "Dread Sparrowhawk"}, "aelder-0160": {"a": [["Postman's Gift", "Search your deck for a card and put it into your hand. Then, shuffle your deck."], ["Wing Slap", ""]], "ab": null, "t": "", "s": "Ascension Rising 105", "n": "Post Bird of Kingsport"}, "aelder-0161": {"a": [["Crumb Errand", "Search your deck for up to 2 basic reagent cards, reveal them, and put them into your hand. Then, shuffle your deck."], ["Park Glide", ""]], "ab": null, "t": "", "s": "Heroes Ascendant 168", "n": "Kingsport Starling"}, "aelder-0162": {"a": [["Wing Buffet", ""], ["Razorwing", ""]], "ab": null, "t": "", "s": "Heroes Ascendant 169", "n": "Greater Starling"}, "aelder-0163": {"a": [["False Calm", "If this creature is Burned or Poisoned, this attack does 100 more damage."], ["Starling Stoop", "Discard 2 reagents from this creature. This attack also does 50 damage to 1 of your opponent's Benched creature. (Don't apply Weakness and Resistance for Benched creature.)"]], "ab": null, "t": "", "s": "Heroes Ascendant 170", "n": "Starling Hawk"}, "aelder-0164": {"a": [["Chimney Landing", "If there is no Grounds in play, this attack does nothing."]], "ab": ["Hearth Call", "Once during your first turn, you may search your deck for up to 3 Mundane creature with 100 HP or less, reveal them, and put them into your hand. Then, shuffle your deck. You can't use more than 1 Hearth Call Ability each turn."], "t": "", "s": "Heroes Ascendant 171", "n": "Hearth Imp"}, "aelder-0165": {"a": [["Wound Peck", "If your opponent's Active creature already has any damage counters on it, this attack does 80 more damage."]], "ab": null, "t": "", "s": "Heroes Ascendant 173", "n": "Eaglet of Courage"}, "aelder-0166": {"a": [["Courage Clutch", "During your opponent's next turn, the Defending creature can't retreat."], ["Stoop of Courage", "This creature also does 30 damage to itself."]], "ab": null, "t": "", "s": "Heroes Ascendant 174", "n": "Eagle of Courage"}, "aelder-0167": {"a": [["Dockside Spitting", "If your opponent doesn't have exactly 3 or 4 Prize cards remaining, this attack does nothing."]], "ab": null, "t": "", "s": "Heroes Ascendant 177", "n": "Dock Cormorant"}, "aelder-0168": {"a": [["Triple Peck", "Flip 3 coins. This attack does 10 damage for each heads."]], "ab": null, "t": "", "s": "Crown of Stars 114 · Heritage", "n": "Library Owlet"}, "aelder-0169": {"a": [["Swift Wing", ""]], "ab": ["Seeker of Bright Things", "Once during your turn, when you play this creature from your hand to evolve 1 of your creature, you may search your deck for up to 2 Ally cards, reveal them, and put them into your hand. Then, shuffle your deck."], "t": "", "s": "Crown of Stars 115 · Heritage", "n": "Library Night Owl"}, "aelder-0170": {"a": [["Grandfather's Slap", ""], ["Elder Wyrm Strike", "During your next turn, this creature can't use Elder Wyrm Strike."]], "ab": null, "t": "", "s": "Heroes Ascendant 176", "n": "Grandfather Wyrm"}, "aelder-0171": {"a": [["Courage Jab", "Attach up to 3 Redmoss Tonic cards from your discard pile to your Benched creature in any way you like."], ["Brave Ascension", "During your next turn, this creature can't use Brave Ascension."]], "ab": null, "t": "", "s": "Gilded Chase", "n": "Ser of Courage"}, "aelder-0172": {"a": [["Dancing Fist of Courage", "If your opponent's Active creature is a Alpha creature, this attack does 120 more damage."]], "ab": ["Seeker of Courage", "Once during your turn, if this creature is in the Active Spot, you may search your deck for a Patron card, reveal it, and put it into your hand. Then, shuffle your deck."], "t": "", "s": "Fists of the Current · Gilded Chase Preview", "n": "Ser of Courage, Forge-Blessed"}, "aelder-0173": {"a": [["Queen's Wishes", "For each of your Benched creature, search your deck for a Nightshade card and attach it to that creature. Then, shuffle your deck."], ["Symphonia of the Court", "This attack does 50 damage for each Arcane reagent attached to all of your creature."]], "ab": null, "t": "", "s": "Gilded Chase", "n": "Pixie Queen"}, "aelder-0174": {"a": [["White Inferno", "Discard any amount of Ember reagent from among your creature, and this attack does 90 damage for each card you discarded in this way."]], "ab": null, "t": "", "s": "Gilded Chase", "n": "White Wyrm"}, "aelder-0175": {"a": [["Gravebloom Crush", "Heal 30 damage from this creature."]], "ab": ["Sapflow", "As often as you like during your turn, you may move a Mandrake Root from 1 of your creature to another of your creature."], "t": "", "s": "Gilded Chase", "n": "Elder Reaper"}, "aelder-0176": {"a": [["Storm of Bone", "This attack does 50 damage for each Ember reagent and each Storm reagent attached to all of your creature."]], "ab": ["Death's Roar", "Once during your turn, when you play this creature from your hand onto your Bench, you may look at the top 4 cards of your deck and attach a basic reagent card you find there to this creature. Shuffle the other cards and put them on the bottom of your deck."], "t": "", "s": "Gilded Chase", "n": "Skeletal Dragon"}, "aelder-0177": {"a": [["Gale of the Void", "Move an reagent from this creature to 1 of your Benched creature."]], "ab": ["Concealment of Shadow", "If any of your Grave creature are Knocked Out by damage from an attack from your opponent's Alpha creature, that player takes 1 fewer Prize card. (This effect doesn't stack.)"], "t": "", "s": "Gilded Chase", "n": "Ancient Lich"}, "aelder-0178": {"a": [["Matriarch's Whirl", "You may put a Tide reagent attached to this creature into your hand. If you do, this attack does 80 more damage."]], "ab": ["Mortal Throwing-Star", "Once during your turn, if this creature is in the Active Spot, you may discard a Spring Water card from your hand in order to use this Ability. Place 6 damage counters on 1 of your opponent's creature."], "t": "", "s": "Chaos Unbound 122", "n": "Serpentfolk Matriarch"}, "aelder-0179": {"a": [["Tidal Lance", "This attack also does 50 damage to 1 of your opponent's Benched creature."], ["Void Gaze", "This attack's damage isn't affected by Weakness or Resistance, or by any effects on your opponent's Active creature."]], "ab": null, "t": "", "s": "Gilded Chase", "n": "Ascended Gazer"}, "aelder-0180": {"a": [["Courtly Miracle", "This creature recovers from all Special Conditions."]], "ab": ["Embrace of the Court", "As often as you like during your turn, you may attach a Nightshade card from your discard pile to 1 of your Arcane creature. If you do, put 2 damage counters on that creature. (You can't use this Ability on a creature that would be Knocked Out.)"], "t": "", "s": "Gilded Chase", "n": "Pixie Courtier"}, "aelder-0181": {"a": [["Wing of Flame", ""]], "ab": ["Fan the Ascension", "As often as you like during your turn, if you have any Ember Ascension Alpha creature in play, you may attach a Brimstone Ash card from your hand to 1 of your Benched Ember creature."], "t": "", "s": "Gilded Chase", "n": "Phoenix Dancer Alpha"}, "aelder-0182": {"a": [["Shower of a Thousand Leaves", "This attack does 30 more damage for each reagent attached to both Active creature."]], "ab": ["Dance of the Grove", "Once during your turn, you may attach a Mandrake Root card from your hand to this creature. If you attached reagent to a creature in this way, draw a card."], "t": "", "s": "Gilded Chase", "n": "Grove Warden Alpha"}, "aelder-0183": {"a": [["Plague Arrow", "This attack does 100 damage to 1 of your opponent's creature."]], "ab": ["Turn the Tale", "Once during your turn, if any of your creature were Knocked Out during your opponent's last turn, you may draw 3 cards. You can't use more than 1 Turn the Tale Ability each turn."], "t": "", "s": "Gilded Chase", "n": "Plague Pheasant Alpha"}, "aelder-0184": {"a": [["Sky Blade", "During your next turn, this creature can't attack."]], "ab": ["Sky Dancer", "Your Basic creature in play have no Retreat Cost."], "t": "", "s": "Gilded Chase", "n": "Scarlet Sky Wyrm Alpha"}, "aelder-0185": {"a": [["Queen's Gale", "You may discard a Grounds in play."]], "ab": ["Keen Search", "Once during your turn, you may search your deck for a card and put it into your hand. Then, shuffle your deck. You can't use more than 1 Keen Search Ability each turn."], "t": "", "s": "Gilded Chase", "n": "Harpy Queen"}, "aelder-0186": {"a": [["Moonlit Mirage", "Your opponent's Active creature is now Confused."], ["Waystone Tithe", "Discard all reagents from this creature, and take a Prize card."]], "ab": null, "t": "", "s": "Gilded Chase", "n": "Hell Hound"}, "aelder-0187": {"a": [["Slip the Watch", "Put this creature and all attached cards into your hand."]], "ab": ["Spymaster's Tip", "Once during your turn, when you play this creature from your hand onto your Bench, you may search your deck for a Patron card, reveal it, and put it into your hand. Then, shuffle your deck."], "t": "", "s": "Gilded Chase", "n": "One-Eyed Tom, Alley Alpha"}, "aelder-0188": {"a": [["Shaman's Blade", "You may search your deck for a card and put it into your hand. Then, shuffle your deck."], ["Mirage of the Marsh", "Discard 2 reagents from this creature. This attack does 120 damage to 2 of your opponent's creature."]], "ab": null, "t": "", "s": "Gilded Chase", "n": "Lizardman Shaman Alpha"}, "aelder-0189": {"a": [["Commander's Charge", ""], ["Phantom Command Dive", "Put 6 damage counters on your opponent's Benched creature in any way you like. (Prototype: all 6 on 1 Benched creature.)"]], "ab": null, "t": "", "s": "Gilded Chase", "n": "Skeletal Knight Commander"}, "aelder-0190": {"a": [["Crunch of the Elder", "If your opponent's Active creature already has any damage counters on it, this attack does 200 more damage."]], "ab": null, "t": "", "s": "Gilded Chase", "n": "Elder Alligator"}, "aelder-0191": {"a": [["Witch's Refrain", "This attack does 50 damage for each card in your opponent's hand."], ["Absolute Winter", "Your opponent's Active creature is now Asleep."]], "ab": null, "t": "", "s": "Gilded Chase", "n": "White Witch of the Strait"}, "aelder-0192": {"a": [["Fang of Greed", "Draw 2 cards."], ["Jaws of Hunger", "If this creature has any damage counters on it, this attack does 150 more damage."]], "ab": null, "t": "", "s": "Gilded Chase", "n": "Deep Shark"}, "aelder-0193": {"a": [["Avalanche Hammer", "Discard the top 6 cards of your deck. This attack does 100 damage for each Spring Water card you discarded in this way."], ["Barrier of Frost", "During your opponent's next turn, this creature takes 30 less damage from attacks."]], "ab": null, "t": "", "s": "Gilded Chase", "n": "Frost Troll"}, "aelder-0194": {"a": [["Wyrmfire Cataclysm", "Discard 3 reagents from this creature, and this attack does 280 damage to 1 of your opponent's creature. (Don't apply Weakness and Resistance for Benched creature.)"]], "ab": null, "t": "", "s": "Heroes Ascendant · Gilded Chase", "n": "Ancient Wyrm"}, "aelder-0195": {"a": [["Sixfold Hex", "You may draw cards until you have 6 cards in your hand."]], "ab": ["Swirling Dirge", "While this creature is in the Active Spot, whenever your opponent's Active creature moves to the Bench during their turn, their new Active creature is now Confused."], "t": "", "s": "Gilded Chase", "n": "Banshee Queen"}, "aelder-0196": {"a": [["Garland of Light", "Discard up to 2 reagents from this creature. This attack does 120 damage for each card you discarded in this way."]], "ab": ["Crystal Coat", "This creature takes 30 less damage from attacks (after applying Weakness and Resistance)."], "t": "", "s": "Gilded Chase", "n": "Crystal Gargoyle"}, "aelder-0197": {"a": [["Falling Moons", "You may discard up to 4 reagents cards from your hand. This attack does 40 more damage for each card you discarded in this way."]], "ab": ["Moonlit Wing", "Prevent all effects of your opponent's creature's Abilities done to this creature."], "t": "", "s": "Gilded Chase", "n": "Moon Wisp Matriarch"}, "aelder-0198": {"a": [["Mountain Charge", "Attach up to 2 Redmoss Tonic cards from your discard pile to this creature."], ["Boulder of Ages", "If your opponent's Active creature is a Stage 2 creature, this attack does 140 more damage."]], "ab": null, "t": "", "s": "Gilded Chase", "n": "Ancient Earth Elemental"}, "aelder-0199": {"a": [["Champion's Somersault Dive", "If there is a Grounds in play, this attack does 140 more damage. Then, discard that Grounds."]], "ab": ["Brigand's Tenacity", "If this creature would be Knocked Out by damage from an attack, flip a coin. If heads, this creature is not Knocked Out and its remaining HP becomes 10."], "t": "", "s": "Gilded Chase", "n": "Brigand Champion"}, "aelder-0200": {"a": [["Wave of the Earth", "During your opponent's next turn, this creature takes 30 less damage from attacks."], ["Titan's Nullification", "For each of your opponent's creature, flip a coin. If heads, this attack does 150 damage to that creature. (Don't apply Weakness and Resistance for Benched creature.)"]], "ab": null, "t": "", "s": "Gilded Chase", "n": "Titan"}, "aelder-0201": {"a": [["Alpha's Bellow", "During your opponent's next turn, attacks used by the Defending creature do 50 less damage (before applying Weakness and Resistance)."], ["Hellfire Roar", "This attack does 10 less damage for each damage counter on this creature."]], "ab": null, "t": "", "s": "Gilded Chase", "n": "Hell Cat Alpha"}, "aelder-0202": {"a": [["Roasting Breath", "If your opponent's Active creature is Burned, this attack does 160 more damage."], ["Meteor of the Mountain", "Discard 2 reagents from this creature."]], "ab": null, "t": "", "s": "Gilded Chase", "n": "Lava Beast"}, "aelder-0203": {"a": [["Crimson Furnace Blast", "This creature also does 60 damage to itself."]], "ab": null, "t": "", "s": "Gilded Chase", "n": "Ember Boar Lord"}, "aelder-0204": {"a": [["Feathers of Daybreak", "Heal 50 damage from each of your creature."]], "ab": ["Golden Phoenix Flame", "Once during your turn, you may attach up to 2 Brimstone Ash cards from your hand to 1 of your Benched Ethan's creature."], "t": "", "s": "Gilded Chase", "n": "Phoenix Alpha"}, "aelder-0205": {"a": [["Queen's Plot", "Search your deck for up to 2 cards and put them into your hand. Then, shuffle your deck."], ["Dire Claws", "Your opponent's Active creature is now Burned and Poisoned. Recall Rune this creature with 1 of your Benched creature."]], "ab": null, "t": "", "s": "Gilded Chase", "n": "Salamander Queen"}, "aelder-0206": {"a": [], "ab": null, "t": "Discard your hand and draw 7 cards.", "s": "Founders' Pool", "n": "Archivist Fenwick's Research"}, "aelder-0207": {"a": [], "ab": null, "t": "Each player shuffles their hand into their deck and draws a card for each of their remaining Prize cards.", "s": "Founders' Pool", "n": "Tamsin, Bard of the Blue Boar"}, "aelder-0208": {"a": [], "ab": null, "t": "Recall Rune 1 of your opponent's Benched creature with their Active creature.", "s": "Founders' Pool", "n": "Captain Rowan's Orders"}, "aelder-0209": {"a": [], "ab": null, "t": "Search your deck for an Item card or a creature Gear card, reveal it, and put it into your hand.", "s": "Founders' Pool", "n": "Quartermaster Blythe"}, "aelder-0210": {"a": [], "ab": null, "t": "Shuffle your hand into your deck. Then, draw 6 cards. If you have exactly 6 Prize cards remaining, draw 8 cards instead.", "s": "Founders' Pool", "n": "Mira, Guild Scribe"}, "aelder-0211": {"a": [], "ab": null, "t": "Search your deck for an Evolution creature, reveal it, and put it into your hand.", "s": "Founders' Pool", "n": "Master Aldric"}, "aelder-0212": {"a": [], "ab": null, "t": "Discard 2 cards from your hand. Search your deck for a creature, reveal it, and put it into your hand.", "s": "Founders' Pool", "n": "Summoning Crystal"}, "aelder-0213": {"a": [], "ab": null, "t": "Search your deck for a Basic creature and put it onto your Bench.", "s": "Founders' Pool", "n": "Herdsman's Call"}, "aelder-0214": {"a": [], "ab": null, "t": "Search your deck for up to 2 Basic creature with 70 HP or less and put them onto your Bench.", "s": "Founders' Pool", "n": "Stablehand's Mash"}, "aelder-0215": {"a": [], "ab": null, "t": "Choose 1 of your Basic creature in play. If you have a Stage 2 card in your hand that evolves from that creature, put it onto that creature to evolve it. (Can't be used on a creature played this turn or during your first turn.)", "s": "Founders' Pool", "n": "Elixir of Growth"}, "aelder-0216": {"a": [], "ab": null, "t": "Recall Rune your Active creature with 1 of your Benched creature.", "s": "Founders' Pool", "n": "Recall Rune"}, "aelder-0217": {"a": [], "ab": null, "t": "Heal 30 damage from 1 of your creature.", "s": "Founders' Pool", "n": "Healing Draught"}, "aelder-0218": {"a": [], "ab": null, "t": "Shuffle up to 3 creature and/or basic reagent cards from your discard pile into your deck.", "s": "Founders' Pool", "n": "Dragnet of the Docks"}, "aelder-0219": {"a": [], "ab": null, "t": "Put up to 2 basic reagent cards from your discard pile into your hand.", "s": "Founders' Pool", "n": "Reagent Pouch"}, "aelder-0220": {"a": [], "ab": null, "t": "Discard a card from your hand. Search your deck for up to 2 basic reagent cards and put them into your hand.", "s": "Founders' Pool", "n": "Soul Vessel"}, "aelder-0221": {"a": [], "ab": null, "t": "Put a creature or a basic reagent card from your discard pile into your hand.", "s": "Founders' Pool", "n": "Resurrection Scroll"}, "aelder-0222": {"a": [], "ab": null, "t": "Search your deck for a creature that doesn't have a Rule Box, reveal it, and put it into your hand. Then, shuffle your deck. (Alpha creature have Rule Boxes.)", "s": "The Perfected Order 81", "n": "Adventurers' Guild Roster"}, "aelder-0223": {"a": [], "ab": null, "t": "ACE SPEC. Recall Rune 1 of your opponent's Benched creature with their Active creature. Then, switch your Active creature with 1 of your Benched creature.", "s": "Founders' Pool", "n": "Bailiff's Summons"}, "aelder-0224": {"a": [], "ab": null, "t": "Choose 1 or both: Shuffle up to 3 Tide creature from your discard pile into your deck. Shuffle up to 3 Spring Water cards from your discard pile into your deck.", "s": "Chaos Unbound 78", "n": "Dockside Seine"}, "aelder-0225": {"a": [], "ab": null, "t": "Heal all damage from 1 of your Ascension Alpha creature. If you healed any damage in this way, put all reagents attached to that creature into your hand.", "s": "Ascension Rising 132", "n": "Healer Anselma of Kingsport"}, "aelder-0226": {"a": [], "ab": null, "t": "Recall Rune your Active creature with 1 of your Benched creature. If you do, draw cards until you have 5 cards in your hand.", "s": "Heroes Ascendant 200", "n": "Ferryman of the Strait"}, "aelder-0227": {"a": [], "ab": null, "t": "Heal 30 damage from 1 of your creature, and it recovers from all Special Conditions.", "s": "Stillfist Sanctuary", "n": "Bell of the Abbey of Mercy"}, "aelder-0228": {"a": [], "ab": null, "t": "Search your deck for up to 2 creature of different types, reveal them, and put them into your hand. Then, shuffle your deck.", "s": "Stillfist Sanctuary", "n": "Guildmaster's Lesson"}, "aelder-0229": {"a": [], "ab": null, "t": "Heal 40 damage from 1 of your creature, and it recovers from all Special Conditions.", "s": "Emberloft", "n": "Cinder Pellet"}, "aelder-0230": {"a": [], "ab": null, "t": "Put up to 2 basic reagent cards from your discard pile into your hand.", "s": "Emberloft", "n": "Forge-Tender's Stoke"}, "aelder-0231": {"a": [], "ab": null, "t": "If the creature this card is attached to would be Knocked Out by damage from an attack, it is not Knocked Out and its remaining HP becomes 10. Then, discard this card.", "s": "Stillfist Sanctuary", "n": "Sash of Second Wind"}, "aelder-0232": {"a": [], "ab": null, "t": "The creature this card is attached to gets +50 HP.", "s": "Founders' Pool", "n": "Charm of Courage"}, "aelder-0233": {"a": [], "ab": null, "t": "ACE SPEC. The creature this card is attached to gets +100 HP.", "s": "Founders' Pool", "n": "Cape of Valorgate Courage"}, "aelder-0234": {"a": [], "ab": null, "t": "The Retreat Cost of the creature this card is attached to is 1 less.", "s": "Founders' Pool", "n": "Dockside Lifeboard"}, "aelder-0235": {"a": [], "ab": null, "t": "Attacks used by the creature this card is attached to do 20 more damage to your opponent's Active creature.", "s": "Founders' Pool", "n": "Ogre-Might Band"}, "aelder-0236": {"a": [], "ab": null, "t": "The Retreat Cost of the creature this card is attached to is 2 less.", "s": "Ebon Bolt 79", "n": "Boots of Fleetness"}, "aelder-0237": {"a": [], "ab": null, "t": "The creature this card is attached to gets +20 HP and its Retreat Cost is 1 less.", "s": "Emberloft", "n": "Harpy Feather Talisman"}, "aelder-0238": {"a": [], "ab": null, "t": "Once during each player's turn, that player may search their deck for a Basic creature and put it onto their Bench.", "s": "Founders' Pool", "n": "East Forest Grove"}, "aelder-0239": {"a": [], "ab": null, "t": "Once during each player's turn, that player may search their deck for a Grave creature and put it into their hand.", "s": "Founders' Pool", "n": "The Dueling Pit of Warhaven"}, "aelder-0240": {"a": [], "ab": null, "t": "Once during each player's turn, that player may heal 20 damage from their Active creature.", "s": "Founders' Pool", "n": "Kingsport Healer's Hall"}, "aelder-0241": {"a": [], "ab": null, "t": "Once during each player's turn, that player may switch their Active Tide creature with 1 of their Benched Tide creature.", "s": "Ascension Rising 129", "n": "Oreholm Strait Shallows"}, "aelder-0242": {"a": [], "ab": null, "t": "The Retreat Cost of each Arcane creature and each War creature in play is 1 less.", "s": "Stillfist Sanctuary", "n": "Abbey of Mercy Garden"}, "aelder-0243": {"a": [], "ab": null, "t": "The Retreat Cost of each Ember creature and each Mundane creature in play is 1 less.", "s": "Emberloft", "n": "Thermals of the Ash Roost"}, "aelder-0244": {"a": [["Grave-Sap Drain", "Heal 10 damage from this creature."]], "ab": null, "t": "", "s": "Evolved Realms", "n": "Corpser Seedpod"}, "aelder-0245": {"a": [["Storm Nuzzle", "Flip a coin. If heads, your opponent's Active creature is now Paralyzed."]], "ab": null, "t": "", "s": "Storm Surge", "n": "Storm Newt"}, "aelder-0246": {"a": [["Candle Singe", "Your opponent's Active creature is now Burned."]], "ab": null, "t": "", "s": "Masquerade at Dusk", "n": "Candle Shade"}, "aelder-0247": {"a": [["Lantern Charge", "Search your deck for a Brimstone Ash card and attach it to this creature. Then, shuffle your deck."], ["Wraith Flare", ""]], "ab": null, "t": "", "s": "Masquerade at Dusk", "n": "Lantern Wraith"}, "aelder-0248": {"a": [["Pup's Rock Throw", ""]], "ab": null, "t": "", "s": "Evolved Realms", "n": "Grey Wolf Pup"}, "aelder-0249": {"a": [["Vault Astonishment", "Flip a coin. If heads, discard a random card from your opponent's hand."]], "ab": null, "t": "", "s": "Evolved Realms", "n": "Vault Wraith"}, "aelder-0250": {"a": [["Scaled Headbutt", ""]], "ab": null, "t": "", "s": "Crown of Stars", "n": "Scaled Whelp"}, "aelder-0251": {"a": [["Scaled Claw", ""]], "ab": null, "t": "", "s": "Crown of Stars", "n": "Scaled Knight"}, "aelder-0252": {"a": [["Call the Barn Clan", "Search your deck for a Barn Mice and put it onto your Bench. Then, shuffle your deck."]], "ab": null, "t": "", "s": "Evolved Realms", "n": "Barn Mice"}, "aelder-0253": {"a": [["Hatchling Bite", ""]], "ab": null, "t": "", "s": "The Shared Road", "n": "Wyvern Hatchling"}, "aelder-0254": {"a": [["Chrysalis Ram", ""]], "ab": null, "t": "", "s": "The Shared Road", "n": "Wyvern Chrysalis"}, "aelder-0255": {"a": [["House Cat's Song", "Flip a coin. If heads, your opponent's Active creature is now Asleep."], ["House Cat Tackle", ""]], "ab": null, "t": "", "s": "Crimson and Amethyst", "n": "House Cat"}, "aelder-0256": {"a": [["Mine Whelp Bite", ""]], "ab": null, "t": "", "s": "Blackglass Flames", "n": "Mine Whelp"}, "aelder-0257": {"a": [["Chrysalis Poison Jab", "Your opponent's Active creature is now Poisoned."]], "ab": null, "t": "", "s": "Return of the Ashen Guild 40", "n": "Mine Chrysalis"}, "aelder-0258": {"a": [["Scythe Flurry", "Flip a coin. If heads, this attack does 20 more damage."]], "ab": null, "t": "", "s": "The First Bestiary", "n": "Spiderfolk Drone"}, "aelder-0259": {"a": [["Lodestone Tackle", "This creature also does 10 damage to itself."]], "ab": null, "t": "", "s": "Crown of Stars", "n": "Lodestone Sprite"}, "aelder-0260": {"a": [["Lodestone Claw", ""]], "ab": null, "t": "", "s": "Crown of Stars", "n": "Lodestone Golem"}, "aelder-0261": {"a": [["Rending of the Deep", ""]], "ab": ["Pearl Tide Return", "Once during your turn, when you put this creature from your hand onto your Bench, you may switch it with your Active creature."], "t": "", "s": "Encounters of Legend 26", "n": "Pearl Sea Wyrm"}, "aelder-0262": {"a": [["Duchess's Shining Wind", "Heal 30 damage from this creature."], ["Leap of Life", ""]], "ab": null, "t": "", "s": "Clash of Ancients 105", "n": "Pixie Duchess"}, "aelder-0263": {"a": [["Mist-Cut", "This attack's damage isn't affected by any effects on your opponent's Active creature."]], "ab": ["Tide Throwing-Star", "Once during your turn, you may discard a Spring Water card from your hand. If you do, put 3 damage counters on 1 of your opponent's creature."], "t": "", "s": "Sundering Point 40", "n": "Lizardman Shaman"}, "aelder-0264": {"a": [["Star Blink", "Recall Rune this creature with 1 of your Benched creature."]], "ab": null, "t": "", "s": "Storm Surge", "n": "Star Wisp"}, "aelder-0265": {"a": [["Moonbeam", "Flip a coin. If heads, your opponent's Active creature is now Confused."]], "ab": null, "t": "", "s": "Storm Surge", "n": "Waystone Chrysalis"}, "aelder-0266": {"a": [["Veiled Leap", "Recall Rune this creature with 1 of your Benched creature."]], "ab": null, "t": "", "s": "The Guildbond 113", "n": "Imp Prince, Veiled"}, "aelder-0267": {"a": [["Charge of the Shrines", "Search your deck for up to 3 basic reagent cards and attach them to your Legendary creature in any way you like. Then, shuffle your deck."], ["Elder's Power Edge", ""]], "ab": null, "t": "", "s": "The Brilliant Sky 122", "n": "Shrine Elder Alpha"}, "aelder-0268": {"a": [["Palm-Corpser Drain", "Heal 50 damage from this creature."]], "ab": ["Towering Growth", "If this creature has 6 or more Wild reagent attached to it, it gets +250 HP."], "t": "", "s": "Thirtieth Celebration 129", "n": "Ashenmere Palm Reaper"}, "aelder-0269": {"a": [["Ashen Spiral", "Discard 2 reagents from this creature."]], "ab": ["Ember Wingbeats", "Once during your turn, if Frost Phoenix and Storm Roc are in play, you may attach a Brimstone Ash card from your hand to this creature."], "t": "", "s": "Thirtieth Celebration 130", "n": "Ash Phoenix"}, "aelder-0270": {"a": [["Ferrying Crossing", "Search your deck for a Patron card, reveal it, and put it into your hand. Then, shuffle your deck."], ["Rime Beam", "Flip a coin. If heads, your opponent's Active creature is now Paralyzed."]], "ab": null, "t": "", "s": "Thirtieth Celebration 131", "n": "Kraken Calf"}, "aelder-0271": {"a": [["Hail of the Strait", "This attack does 30 damage to each of your opponent's creature."]], "ab": ["Rime Wingbeats", "Once during your turn, if Ash Phoenix and Storm Roc are in play, you may attach a Spring Water card from your hand to this creature."], "t": "", "s": "Thirtieth Celebration 132", "n": "Frost Phoenix"}, "aelder-0272": {"a": [["Thundering Roc Lightning", "This creature also does 60 damage to itself."]], "ab": ["Storm Wingbeats", "Once during your turn, if Ash Phoenix and Frost Phoenix are in play, you may attach a Storm Pearl card from your hand to this creature."], "t": "", "s": "Thirtieth Celebration 133", "n": "Storm Roc"}, "aelder-0273": {"a": [["Newt Punch", ""], ["Thunderous Marsh Bolt", "During your next turn, this creature can't attack."]], "ab": null, "t": "", "s": "Thirtieth Celebration 134", "n": "Storm Newt Elder"}, "aelder-0274": {"a": [["Choose a Snack", "Discard the top 3 cards of your deck, then put 1 of those cards into your hand."], ["Granary Slap", ""]], "ab": null, "t": "", "s": "Thirtieth Celebration 135", "n": "Storm Granary Mouse"}, "aelder-0275": {"a": [["Drift Upward", "You may shuffle this creature and all attached cards into your deck."]], "ab": null, "t": "", "s": "Thirtieth Celebration 136", "n": "Drifting Soul"}, "aelder-0276": {"a": [["Spectre's Glow", "Your opponent's Active creature is now Burned and Confused."]], "ab": null, "t": "", "s": "Thirtieth Celebration 137", "n": "Chandelier Spectre"}, "aelder-0277": {"a": [["Dire Counter", "This attack does 10 damage plus the amount of damage this creature took from attacks during your opponent's last turn."], ["Crushing Boulder", ""]], "ab": null, "t": "", "s": "Thirtieth Celebration 138", "n": "Dire Wolf"}, "aelder-0278": {"a": [["Grave Goods", "Draw a card."]], "ab": null, "t": "", "s": "Thirtieth Celebration 139", "n": "Graveyard Cat"}, "aelder-0279": {"a": [["Cutpurse Nitpick", "Your opponent shuffles their hand into their deck and draws 4 cards."], ["Spiral Whelp Punch", ""]], "ab": null, "t": "", "s": "Thirtieth Celebration 140", "n": "Cutpurse Whelp"}, "aelder-0280": {"a": [["Forge Takings", "Draw a card."], ["Rush for Treasure", "This attack does 10 damage for each card in your hand."]], "ab": null, "t": "", "s": "Thirtieth Celebration 141", "n": "Forge Cat"}, "aelder-0281": {"a": [["Vault Celebration", "If you have exactly 30 cards in your hand, take 2 Prize cards. If you do, shuffle your hand into your deck."], ["Triple Golden Smash", "Flip 3 coins. This attack does 50 damage for each heads."]], "ab": null, "t": "", "s": "Thirtieth Celebration 142", "n": "Golden Vault Lord"}, "aelder-0282": {"a": [["Warlord's Blazing Uppercut", ""]], "ab": null, "t": "", "s": "Thirtieth Celebration 143", "n": "Scaled Warlord"}, "aelder-0283": {"a": [["Alley Takings", "Draw a card."]], "ab": null, "t": "", "s": "Thirtieth Celebration 144", "n": "Alley Cat"}, "aelder-0284": {"a": [["Shroud Scratch", ""]], "ab": null, "t": "", "s": "Thirtieth Celebration 145", "n": "Shroud Fox Kit"}, "aelder-0285": {"a": [["Clan Gnawing", "Flip a coin for each Barn Mouse Clan you have in play. For each heads, discard the top 2 cards of your opponent's deck."], ["Clan Pound", ""]], "ab": null, "t": "", "s": "Thirtieth Celebration 146", "n": "Barn Mouse Clan"}, "aelder-0286": {"a": [["Alpha Singe", "Your opponent's Active creature is now Burned."], ["Merry Ember Song", "This attack does 70 damage for each Prize card you have taken."]], "ab": null, "t": "", "s": "Thirtieth Celebration 147", "n": "Cinder Croc Alpha"}, "aelder-0287": {"a": [["Shaman's Stealth Slash", "This attack does 30 damage to 1 of your opponent's creature for each damage counter on this creature."], ["Tide Edge", ""]], "ab": null, "t": "", "s": "Thirtieth Celebration 148", "n": "Lizardman Shaman Alpha"}, "aelder-0288": {"a": [["Strider Parade", "Search your deck for any number of Basic creature and put them onto your Bench. Then, shuffle your deck."], ["Alpha Thunderbolt", "Discard all reagents from this creature."]], "ab": null, "t": "", "s": "Thirtieth Celebration 149 · Day", "n": "Forest Strider Alpha"}, "aelder-0289": {"a": [["Night Spark Frenzy", "Attach any number of basic reagent cards from your hand to your creature in any way you like."], ["Night Thunder", "This creature also does 30 damage to itself."]], "ab": null, "t": "", "s": "Thirtieth Celebration 150 · Night", "n": "Forest Strider Alpha"}, "aelder-0290": {"a": [["Daemonfire Bolts", "This attack does 50 damage to each of your opponent's Alpha creature."], ["Pit Fiend's Might", "During your next turn, this creature can't attack."]], "ab": null, "t": "", "s": "Thirtieth Celebration 151", "n": "Pit Fiend"}, "aelder-0291": {"a": [["Alpha Blink Burst", "You may switch this creature with 1 of your Benched creature."]], "ab": ["Helix of Memory", "This creature can use the attacks of your Benched creature. (You still need the necessary reagent to use each attack.)"], "t": "", "s": "Thirtieth Celebration 152", "n": "Imp Prince Alpha"}, "aelder-0292": {"a": [["Harmony of the Ki-rin", "This attack does 50 damage for each type of basic reagent attached to all of your creature."]], "ab": null, "t": "", "s": "Thirtieth Celebration 153", "n": "Ki-rin"}, "aelder-0293": {"a": [["Chaos of Pain", "Put 13 damage counters on 1 of your opponent's creature."]], "ab": ["Spell of Fainting", "If this creature is Knocked Out by damage from an attack from your opponent's creature, flip a coin. If heads, the Attacking creature is Knocked Out."], "t": "", "s": "Thirtieth Celebration 154", "n": "Lich Alpha"}, "aelder-0294": {"a": [["Granting of Wishes", "Draw cards until you have 7 cards in your hand."], ["Swift Star", "This attack's damage isn't affected by Weakness, Resistance, or any effects on your opponent's Active creature."]], "ab": null, "t": "", "s": "Thirtieth Celebration 155", "n": "Wishing Star Sprite Alpha"}, "aelder-0295": {"a": [["Dread Call", "Put up to 3 Dragon creature from your discard pile onto your Bench."], ["Wyvern Pulse", "Discard the top 2 cards of your deck."]], "ab": null, "t": "", "s": "Thirtieth Celebration 156", "n": "Dread Wyvern"}, "aelder-0296": {"a": [["Daemonfire Bolts", "This attack does 50 damage to each of your opponent's Alpha creature."], ["Pit Fiend's Might", "During your next turn, this creature can't attack."]], "ab": null, "t": "", "s": "Thirtieth Celebration 157 · Visionary", "n": "Pit Fiend"}, "aelder-0297": {"a": [["Alpha Blink Burst", "You may switch this creature with 1 of your Benched creature."]], "ab": ["Helix of Memory", "This creature can use the attacks of your Benched creature. (You still need the necessary reagent to use each attack.)"], "t": "", "s": "Thirtieth Celebration 158 · Visionary", "n": "Imp Prince Alpha"}, "aelder-0298": {"a": [["Imp Prince's Bolt", "This attack does 40 more damage for each reagent attached to your opponent's Active creature."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Prism Imp Prince (Red)", "n": "Imp Prince"}, "aelder-0299": {"a": [["Imp Prince's Bolt", "This attack does 40 more damage for each reagent attached to your opponent's Active creature."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Prism Imp Prince (Green)", "n": "Imp Prince"}, "aelder-0300": {"a": [["Imp Prince's Bolt", "This attack does 40 more damage for each reagent attached to your opponent's Active creature."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Prism Imp Prince (Blue)", "n": "Imp Prince"}, "aelder-0301": {"a": [["Strider Gnaw", ""], ["Cheek Jolt", "Flip a coin. If tails, this creature also does 10 damage to itself."]], "ab": null, "t": "", "s": "Heritage Collection · First Set 58", "n": "Forest Strider"}, "aelder-0302": {"a": [["Dragonfire Spiral", "Discard 2 reagents from this creature."]], "ab": ["Stoke the Inner Fire", "Once during your turn, you may make all reagents attached to this creature provide Ember reagent instead of their usual type until the end of your turn. This Ability can't be used if this creature is affected by a Special Condition."], "t": "", "s": "Heritage Collection · First Set 4", "n": "Greater Dragon"}, "aelder-0303": {"a": [], "ab": null, "t": "Discard 2 other cards from your hand. During this turn, attacks used by your Tide creature do 20 more damage to your opponent's Active creature. (Adapted for Aeldermark: the original boosted Mistress of the Harbor's creature, which aren't in this game.)", "s": "Heritage Collection · Guild Heroes 18", "n": "Mistress of the Harbor"}, "aelder-0304": {"a": [["Song of Mending", "Each player heals 10 damage from each of their damaged creature."], ["Pulled Sprite Punch", "If your opponent's Active creature has no damage counters on it, this attack does 30 more damage."]], "ab": null, "t": "", "s": "Heritage Collection · Guild Challenge 69", "n": "Song Sprite of the Blue Boar"}, "aelder-0305": {"a": [["Fury of Claws", "Flip 3 coins. This attack does 10 damage for each heads."], ["Pack Beating", "Flip a coin for each of your creature in play. This attack does 20 damage for each heads."]], "ab": null, "t": "", "s": "Heritage Collection · New Genesis 25", "n": "Snow Weasel"}, "aelder-0306": {"a": [["Shrine Water", "Heal damage from 1 of your Benched creature equal to 10 times the amount of Tide reagent attached to this creature. You can't have more than 1 Radiant Grove Sprite in your deck."], ["Miracle Frond", "Flip a coin for each reagent attached to your opponent's Active creature. If any of them are heads, that creature is now Asleep, Confused, or Poisoned (your choice)."]], "ab": null, "t": "", "s": "Heritage Collection · New Destiny 106", "n": "Radiant Grove Sprite"}, "aelder-0307": {"a": [["Roc's Arcane Bolt", "This attack does 10 damage for each reagent attached to your opponent's Active creature."], ["Strait Steam Blast", "Discard an reagent from this creature."]], "ab": ["Crystal Plumage", "Whenever you attach a Basic Ember, Tide, or Arcane reagent card from your hand to this creature, this creature's family becomes that reagent's family until the end of your turn."], "t": "", "s": "Heritage Collection · City of Tides 149", "n": "Silver Roc of the Strait"}, "aelder-0308": {"a": [["Matriarch's Full Stores", "This attack does 10 damage for each reagent attached to this creature."]], "ab": ["Draw of Stores", "Once during your turn, you may discard an reagent card from your hand. If you do, draw up to 3 cards. This Ability can't be used if this creature is affected by a Special Condition."], "t": "", "s": "Heritage Collection · Ruby and Sapphire 5", "n": "House Cat Matriarch"}, "aelder-0309": {"a": [["Grinding Jaws", "This attack does 10 damage plus 10 more damage for each reagent attached to this creature."], ["Tyrant's Tail Sweep", "This attack does 20 damage to each of your opponent's creature."], ["Biting Off", "If your opponent's Active creature is a Alpha creature, this attack does 50 more damage."]], "ab": null, "t": "", "s": "Heritage Collection · Return of the Ashen Guild 19", "n": "Tyrant of Oreholm Mines"}, "aelder-0310": {"a": [["Chitin Wing", "During your opponent's next turn, this creature takes 20 less damage from attacks."], ["Avenger's Cross-Cut", "If your opponent's Active creature is an Evolved creature, this attack does 30 more damage."]], "ab": ["Dungeon Senses", "If this creature has 60 or less HP remaining, its attacks do 40 more damage to your opponent's Active creature."], "t": "", "s": "Heritage Collection · Unseen Forces 108", "n": "Spiderfolk Avenger"}, "aelder-0311": {"a": [["Crush and Forge-Burn", "You may discard any number of reagent from your creature. This attack does 20 more damage for each reagent you discarded in this way."]], "ab": ["Elder's Control", "Once during your turn, you may look at the top 4 cards of your deck, put 1 of them into your hand, and put the other cards on the bottom of your deck in any order."], "t": "", "s": "Heritage Collection · Delta Kindred 11", "n": "Lodestone Elder"}, "aelder-0312": {"a": [["Reflecting Deep", "You may move all reagents attached to this creature to 1 of your Benched creature."]], "ab": ["Tides Reshaped", "Once during your turn, you may have your opponent switch your Active creature with 1 of your Benched creature. Then, switch your opponent's Active creature with 1 of their Benched creature. This creature keeps the attacks and Abilities of the Pearl Sea Wyrm under it."], "t": "", "s": "Heritage Collection · Encounters of Legend 106", "n": "Pearl Sea Wyrm Ascendant"}, "aelder-0313": {"a": [["Restoring Candor", "You may put this creature and all attached cards on the bottom of your deck."]], "ab": ["Sprite's Preparation", "Once during your turn, when you put this creature from your hand onto your Bench, you may draw cards until you have 7 cards in your hand."], "t": "", "s": "Heritage Collection · Awakened Legends 43", "n": "Sprite of Candor"}, "aelder-0314": {"a": [["Venom Fang", "Your opponent's Active creature is now Poisoned. Put 2 damage counters instead of 1 on that creature between turns."]], "ab": ["Flashing Bite", "Once during your turn, when you put this creature from your hand onto your Bench, you may put 1 damage counter on 1 of your opponent's creature."], "t": "", "s": "Heritage Collection · Platinum 47", "n": "Greater Gloomwing"}, "aelder-0315": {"a": [["Hurl into the Grave", "Look at your opponent's hand. For each Arcane reagent attached to this creature, choose a creature you find there and put it in the Lost Zone."], ["Cursed Grave-Drop", "Put 4 damage counters on your opponent's creature in any way you like."]], "ab": ["Lich's Catastrophe", "If your opponent's creature is Knocked Out while this creature is your Active creature, put that creature and all cards attached to it in the Lost Zone instead of the discard pile."], "t": "", "s": "Heritage Collection · Triumphant 94", "n": "Lich"}, "aelder-0316": {"a": [["Crisis of the Lost", "Put 2 reagents attached to this creature in the Lost Zone. When this creature is Knocked Out, put it and all attached cards in the Lost Zone."], ["Invitation of the Moon", "Move any number of damage counters on your opponent's creature to their other creature in any way you like."]], "ab": null, "t": "", "s": "Heritage Collection · Triumphant 99", "n": "Mare of Nightmares & Mare of Dreams"}, "aelder-0317": {"a": [["Crisis of the Lost", "Put 2 reagents attached to this creature in the Lost Zone. When this creature is Knocked Out, put it and all attached cards in the Lost Zone."], ["Invitation of the Moon", "Move any number of damage counters on your opponent's creature to their other creature in any way you like."]], "ab": null, "t": "", "s": "Heritage Collection · Triumphant 100", "n": "Mare of Nightmares & Mare of Dreams"}, "aelder-0318": {"a": [], "ab": null, "t": "Each player shuffles their hand into their deck and draws a number of cards equal to their remaining Prize cards.", "s": "Heritage Collection · Noble Triumphs 101", "n": "The Nameless Pilgrim"}, "aelder-0319": {"a": [["Roar of the Shadow Wyrm", "Discard the top 3 cards of your deck. Attach any basic reagent cards you discarded in this way to this creature."], ["Shadow Burst", "Discard all Brimstone Ash or all Storm Pearl attached to this creature. This attack does 60 damage for each reagent you discarded in this way."]], "ab": null, "t": "", "s": "Heritage Collection · Exalted Dragons 85", "n": "Shadow Wyrm Alpha"}, "aelder-0320": {"a": [["Clockwork Cannon", "This attack also does 20 damage to 1 of your opponent's Benched creature."]], "ab": ["Signal of the Hunt", "Once during your turn, you may attach a Mandrake Root card from your hand to this creature. If you do, switch 1 of your opponent's Benched creature with their Active creature. (Adapted for Aeldermark: the original used aether reagent, which isn't in this game.)"], "t": "", "s": "Heritage Collection · Aether Blast 11", "n": "Clockwork Scythe-Mantis"}, "aelder-0321": {"a": [["Arrow of Brilliance", "This attack does 30 damage for each Arcane reagent attached to all of your creature. (the Pixie school is Arcane in Aeldermark, and Ascending doesn't end your turn.)"]], "ab": null, "t": "", "s": "Heritage Collection · Clash of Ancients 106", "n": "Pixie Queen Ascendant"}, "aelder-0322": {"a": [], "ab": ["Great Tide Throwing-Star", "Once during your turn, if this creature is your Active creature, you may discard a Spring Water card from your hand. If you do, put 6 damage counters on 1 of your opponent's creature. This creature keeps the attacks, Ability, Weakness, Resistance, and Retreat Cost of the Lizardman Shaman under it."], "t": "", "s": "Heritage Collection · Sundering Point 41", "n": "Lizardman Battle-Shaman"}, "aelder-0323": {"a": [["Sunsteel Pounce", "Discard all reagents from this creature."], ["Burst of the Sun", "Search your deck for up to 5 basic reagent cards and attach them to your creature in any way you like. Then, shuffle your deck. (You can't use more than 1 Legendary Deed in a game.)"]], "ab": ["Road of the Sun", "Once during your turn, you may switch your Active creature with 1 of your Benched creature."], "t": "", "s": "Heritage Collection · Solar and Lunar 89", "n": "Sun Lion"}, "aelder-0324": {"a": [["Bog Jet Punch", "This attack also does 30 damage to 1 of your opponent's Benched creature."], ["Brute Knuckle", "During your next turn, this creature can't attack."], ["Draining Absorption", "This attack does 40 damage for each of your remaining Prize cards. (You can't use more than 1 Legendary Deed in a game.)"]], "ab": null, "t": "", "s": "Heritage Collection · The Crimson Host 57", "n": "Bog Mosquito Brute"}, "aelder-0325": {"a": [["Full Storm Blitz", "Search your deck for up to 3 Storm Pearl cards and attach them to 1 of your creature. Then, shuffle your deck."], ["Bonded Storm Bolt", "If this creature has at least 3 extra Storm reagent attached to it in addition to this attack's cost, this attack also does 170 damage to 1 of your opponent's Benched creature. (You can't use more than 1 Legendary Deed in a game.)"]], "ab": null, "t": "", "s": "Heritage Collection · Fellowship 33", "n": "Forest Strider & the Storm Wyrm"}, "aelder-0326": {"a": [["Embersteel Blade", "During your next turn, this creature can't attack."]], "ab": ["Intrepid Embersteel Sword", "Once during your turn, you may look at the top 3 cards of your deck and attach any Embersteel Ingot cards you find there to this creature. Put the other cards into your hand. If you use this Ability, your turn ends."], "t": "", "s": "Heritage Collection · Blade and Bulwark 138", "n": "Embersteel Blade Wolf"}, "aelder-0327": {"a": [["Wondrous Storm Shot", "This attack also does 120 damage to 1 of your opponent's Benched creature."]], "ab": null, "t": "", "s": "Heritage Collection · Living Voltage 50", "n": "Storm Tiger"}, "aelder-0328": {"a": [["King's Cross Strike", "Choose 1 of your Benched creature's attacks and use it as this attack. (Adapted for Aeldermark: the original copied guild-bonded creature, which aren't in this game.)"], ["Greatest Miracle", "This attack's damage isn't affected by any effects on your opponent's Active creature."]], "ab": null, "t": "", "s": "Heritage Collection · The Guildbond 114", "n": "Imp King"}, "aelder-0329": {"a": [["Nova of the Shrines", "Search your deck for up to 3 basic reagent cards and attach them to your creature in any way you like. Then, shuffle your deck. (Adapted for Aeldermark: the original attached only to Legendary creature.)"]], "ab": ["Birth of Stars", "During your turn, you may search your deck for up to 2 cards and put them into your hand. Then, shuffle your deck. (You can't use more than 1 Legendary Deed in a game.)"], "t": "", "s": "Heritage Collection · The Brilliant Sky 123", "n": "Shrine Elder Ascendant"}, "aelder-0330": {"a": [["Masterful Splash", "Flip 2 coins. If both of them are heads, this attack does 20 more damage."]], "ab": null, "t": "", "s": "Heritage Collection · Evolved Realms 203", "n": "Harbor Carp"}, "aelder-0331": {"a": [["Storm Shock", "Flip a coin. If heads, your opponent's Active creature is now Paralyzed."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 01/30", "n": "Forest Strider"}, "aelder-0332": {"a": [["Storm Tackle", "This creature also does 30 damage to itself."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 02/30", "n": "Forest Strider"}, "aelder-0333": {"a": [["Strider Spark", "This attack also does 20 damage to 1 of your opponent's Benched creature."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 03/30", "n": "Forest Strider"}, "aelder-0334": {"a": [["Curious Peer", "Your opponent reveals their hand."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 04/30", "n": "Forest Strider"}, "aelder-0335": {"a": [["Strider Nap", "Heal 30 damage from this creature."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 05/30", "n": "Forest Strider"}, "aelder-0336": {"a": [["Strider Ball", ""]], "ab": ["Lonely Strider Gaze", "While this creature is your Active creature, attacks used by your opponent's Active creature do 20 less damage."], "t": "", "s": "Thirtieth Celebration · Forest Strider 06/30", "n": "Forest Strider"}, "aelder-0337": {"a": [["Find a Stablemate", "Search your deck for a creature, reveal it, and put it into your hand. Then, shuffle your deck."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 07/30", "n": "Forest Strider"}, "aelder-0338": {"a": [["Swift Storm Bolt", ""]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 08/30", "n": "Forest Strider"}, "aelder-0339": {"a": [["Strider Gnaw", ""]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 09/30", "n": "Forest Strider"}, "aelder-0340": {"a": [["Scurry of the Yard", "Recall Rune this creature with 1 of your Benched creature."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 10/30", "n": "Forest Strider"}, "aelder-0341": {"a": [["Tiny Storm Charge", ""]], "ab": ["Keep to the Hedge", "Prevent all damage from and effects of attacks done to this creature while it's on your Bench."], "t": "", "s": "Thirtieth Celebration · Forest Strider 11/30", "n": "Forest Strider"}, "aelder-0342": {"a": [["Strider Chain", "This attack does 40 damage for each Forest Strider and Forest Strider Alpha you have in play."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 12/30", "n": "Forest Strider"}, "aelder-0343": {"a": [["Strider Rollout", ""]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 13/30", "n": "Forest Strider"}, "aelder-0344": {"a": [["Slight Stable Intrusion", "This creature also does 10 damage to itself."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 14/30", "n": "Forest Strider"}, "aelder-0345": {"a": [["Storm-Charged Tail", "Search your deck for a basic reagent card, reveal it, and put it into your hand. Then, shuffle your deck."], ["Strider Punch", ""]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 15/30", "n": "Forest Strider"}, "aelder-0346": {"a": [["Aimed Spark", "This attack does 20 damage to 1 of your opponent's creature."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 16/30", "n": "Forest Strider"}, "aelder-0347": {"a": [["Iron Strider Tail", "Flip a coin until you get tails. This attack does 20 damage for each heads."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 17/30", "n": "Forest Strider"}, "aelder-0348": {"a": [["Stormscript Bolt", "Until the end of your next turn, your opponent's Active creature's Weakness is Storm."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 18/30", "n": "Forest Strider"}, "aelder-0349": {"a": [["Hang from the Branch", ""], ["Spark Kick", ""]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 19/30", "n": "Forest Strider"}, "aelder-0350": {"a": [["Charging Dash", "Flip a coin until you get tails. For each heads, search your deck for a Storm Pearl card and attach it to this creature. Then, shuffle your deck."], ["Strider Bolt", ""]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 20/30", "n": "Forest Strider"}, "aelder-0351": {"a": [["Ashenmere Breezes", "This creature is now Asleep. Draw cards until you have 6 cards in your hand."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 21/30", "n": "Forest Strider"}, "aelder-0352": {"a": [["Strider Agility", "Flip a coin. If heads, prevent all damage from and effects of attacks done to this creature during your opponent's next turn."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 22/30", "n": "Forest Strider"}, "aelder-0353": {"a": [["Night Stroll", "Draw a card."], ["Static Cheek Shock", ""]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 23/30", "n": "Forest Strider"}, "aelder-0354": {"a": [["Leap for Air", "This creature recovers from all Special Conditions."], ["Strider Smash Kick", ""]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 24/30", "n": "Forest Strider"}, "aelder-0355": {"a": [["Rough Play", "Flip a coin. If heads, this attack does 20 more damage."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 25/30", "n": "Forest Strider"}, "aelder-0356": {"a": [["Store the Storm", "Put up to 2 basic reagent cards from your discard pile into your hand."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 26/30", "n": "Forest Strider"}, "aelder-0357": {"a": [["Warring Lightning", "If your opponent's Active creature is a Alpha creature, this attack does 80 more damage."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 27/30", "n": "Forest Strider"}, "aelder-0358": {"a": [["Contented Spark", ""]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 28/30", "n": "Forest Strider"}, "aelder-0359": {"a": [["Crashing Lightning", "Discard all Storm reagent from this creature. This attack does 90 damage to 1 of your opponent's creature."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 29/30", "n": "Forest Strider"}, "aelder-0360": {"a": [["Wrathful Bolt", "This attack does 10 more damage for each damage counter on this creature."]], "ab": null, "t": "", "s": "Thirtieth Celebration · Forest Strider 30/30", "n": "Forest Strider"}, "aelder-0361": {"a": [], "ab": null, "t": "Provides Mundane reagent. When you attach this card from your hand to 1 of your Benched creature, switch that creature with your Active creature.", "s": "Founders' Pool", "n": "Swiftwind Rune"}, "aelder-0362": {"a": [], "ab": null, "t": "Provides every type of reagent, but only 1 reagents at a time.", "s": "Founders' Pool", "n": "Waystone"}, "aelder-0363": {"a": [], "ab": null, "t": "Provides Mundane reagent. The creature this card is attached to can't be affected by Special Conditions.", "s": "Founders' Pool", "n": "Mist of the Strait"}, "aelder-0364": {"a": [], "ab": null, "t": "Provides Tide reagent. The Tide creature this card is attached to recovers from all Special Conditions and can't be affected by any Special Conditions.", "s": "Chaos Unbound 84", "n": "Moonwell Water"}, "aelder-0365": {"a": [], "ab": null, "t": "", "s": "Founders' Pool", "n": "Mandrake Root"}, "aelder-0366": {"a": [], "ab": null, "t": "", "s": "Founders' Pool", "n": "Brimstone Ash"}, "aelder-0367": {"a": [], "ab": null, "t": "", "s": "Founders' Pool", "n": "Spring Water"}, "aelder-0368": {"a": [], "ab": null, "t": "", "s": "Founders' Pool", "n": "Storm Pearl"}, "aelder-0369": {"a": [], "ab": null, "t": "", "s": "Founders' Pool", "n": "Nightshade"}, "aelder-0370": {"a": [], "ab": null, "t": "", "s": "Founders' Pool", "n": "Redmoss Tonic"}, "aelder-0371": {"a": [], "ab": null, "t": "", "s": "Founders' Pool", "n": "Grave Dirt"}, "aelder-0372": {"a": [], "ab": null, "t": "", "s": "Founders' Pool", "n": "Embersteel Ingot"}};
for (const card of CARDS) {
  const ct = CARD_TEXT[card.id];
  if (ct) {
    card.attacks?.forEach((atk, i) => { if (ct.a[i]) { atk.name = ct.a[i][0]; atk.text = ct.a[i][1]; } });
    if (card.ability && ct.ab) { card.ability.name = ct.ab[0]; card.ability.text = ct.ab[1]; }
    card.setLabel = ct.s; card.name = ct.n;
    if (ct.t) { if (card.allyText !== undefined) card.allyText = ct.t; if (card.reagentText !== undefined) card.reagentText = ct.t; }
  }
}
for (const card of CARDS) {
  card.evolvesFromIds = card.evolvesFrom
    ? CARDS.filter((c) => c.name === card.evolvesFrom).map((c) => c.id) : [];
}

export const CARD_MAP: Record<string, CardDef> = Object.fromEntries(CARDS.map((c) => [c.id, c]));

// Aeldermark naming canon (delta update, Jan 1 2027). Set prefixes are
// locked: COA = Creatures of Aeldermark (base set, aelder-0001..0372),
// CHA = Champions of Aeldermark (reserved expansion, no printings yet).
// Card ids stay on the one global neutral aelder-#### sequence (never
// reused/renumbered, set membership is the setCode field, not part of
// the id) so collections/decks/saves keyed by id are untouched; the
// next card created is aelder-0373 with setCode "CHA".
export const AELDERMARK_NAMING = {
  brand: "Aeldermark Online",
  shard: "Aeldermark",
  game: "Creatures of Aeldermark",
  baseSet: "Creatures of Aeldermark",
  baseSetCode: "COA",
  reservedExpansionSet: "Champions of Aeldermark",
  reservedExpansionSetCode: "CHA",
  nextCardId: "aelder-0373",
  nextSetCode: "CHA",
} as const;

// Rule Box: ex/EX/GX/V/Legendary Ascendant/Legendary/Tag Team/Legend have one;
// Prime/Sundered/Ascendant/Shining/Crystal/SP/δ and regular creature do not.
// New printings set `ruleBox` explicitly; older ones encode it in
// prize value (1 = no Rule Box, 2 = ex, 3 = Ascended Alpha).
export const hasRuleBox = (d: CardDef): boolean =>
  d.category === "Creature" && (d.ruleBox ?? d.prize >= 2);

// Alpha creature specifically (not GX/V/Legend/Tag Team): name ends in
// " ex" or "-EX" (Pit Fiend, Shadow Wyrm Alpha, Pixie Queen Ascendant, …).
export const isAlphaCreature = (d: CardDef): boolean => d.category === "Creature" && !!d.alpha;

export const defTypes = (d: CardDef): Family[] =>
  d.types ?? (d.type ? [d.type] : []);
export const defWeaknesses = (d: CardDef): Family[] =>
  d.weaknesses ?? (d.weakness ? [d.weakness] : []);
export const defResistances = (d: CardDef): Family[] =>
  d.resistances ?? (d.resistance ? [d.resistance] : []);

// Thirtieth Celebration evolution bases in the regular pool (no artTier).
export const CELEBRATION_BASE_IDS: string[] = [
  "aelder-0244", "aelder-0245", "aelder-0246", "aelder-0247", "aelder-0248", "aelder-0249",
  "aelder-0250", "aelder-0251", "aelder-0252", "aelder-0253", "aelder-0254", "aelder-0255",
  "aelder-0256", "aelder-0257", "aelder-0258", "aelder-0259", "aelder-0260", "aelder-0261",
  "aelder-0262", "aelder-0263", "aelder-0264", "aelder-0265", "aelder-0266", "aelder-0267",
];

// Deck copy limits. Default: 4 copies by card NAME (Basic Reagent
// exempt). Creatures of Aeldermark exceptions, documented on the cards:
//  - the 30 Forest Strider rares and Forest Strider Alpha Day/Night: 4 per PRINTING
//    (otherwise 30 distinct Forest Strider would cap a deck at 4 Forest Strider total);
//  - Radiant Grove Sprite: 1 per deck; each Legend half: 2 per deck.
export function validateDeckCounts(deck: string[]): string[] {
  const errors: string[] = [];
  const byName = new Map<string, number>();
  const byId = new Map<string, number>();
  for (const id of deck) {
    const d = CARD_MAP[id];
    if (!d) continue;
    byId.set(id, (byId.get(id) ?? 0) + 1);
    const perPrinting = d.artTier === "Celebration" || id === "aelder-0288" || id === "aelder-0289";
    if (!perPrinting && d.sub !== "Basic Reagent") {
      byName.set(d.name, (byName.get(d.name) ?? 0) + 1);
    }
  }
  for (const [name, n] of byName) {
    if (n > 4) errors.push(`${name}: ${n} copies (max 4).`);
  }
  for (const [id, n] of byId) {
    const d = CARD_MAP[id] as CardDef;
    const perPrinting = d.artTier === "Celebration" || id === "aelder-0288" || id === "aelder-0289";
    if (!perPrinting && d.copyLimit === undefined) continue;
    const limit = d.copyLimit ?? 4;
    if (d.sub !== "Basic Reagent" && n > limit) {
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

export const TYPE_COLORS: Record<Family, string> = {
  Wild: "#3d9970", Ember: "#e4572e", Tide: "#2e86de", Storm: "#f2c418",
  Arcane: "#a55eea", War: "#c96f2e", Grave: "#3b3b58", Forge: "#8d99ae",
  Dragon: "#b8860b", Mundane: "#d8d3c3",
};

export const TYPE_SYMBOL: Record<Family, string> = {
  Wild: "W", Ember: "E", Tide: "T", Storm: "S", Arcane: "A",
  War: "R", Grave: "G", Forge: "F", Dragon: "D", Mundane: "M",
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
  type: Family;
  style: string;
  keyCards: string[];
  deck: string[];
}

// Starter decks (story opening, 2026-12-27 overhaul): Deep Sea Serpent /
// Ancient Wyrm / Elder Reaper — the Kanto trio. Deliberately
// fairly weak — 2 copies of the headline, trimmed draw/search, no gold
// printings — so booster packs visibly strengthen them. Lizardman Shaman and
// Ser of Courage lines stay in the card pool and booster packs; they are no
// longer starter choices.
export const STARTERS: StarterDeck[] = [
  {
    key: "aelder-deck-01",
    name: "Tidecaller's Surge Deck",
    headline: "Deep Sea Serpent",
    type: "Tide",
    style: "Bench pressure: Deep Sea Serpent's Gushing Pump adds 30 damage to Bench damage your Tide creature already deal (it doesn't grant splash to Active-only attacks like Heavy Splash) — River Serpent Fry's Splatter, Ascended Gazer's Jetting Blow, and Rimewing Moth's Chilling Wings all sting harder. Starts lean — win packs to add more Deep Sea Serpent and Ascended Gazer. (Fists of the Current preview.)",
    keyCards: ["Deep Sea Serpent", "Ascended Gazer", "Rimewing Moth", "Oreholm Strait Shallows"],
    deck: deckOf([
      ["aelder-0062", 4], ["aelder-0063", 2], ["aelder-0064", 2],
      ["aelder-0053", 3], ["aelder-0054", 1], ["aelder-0055", 3],
      ["aelder-0094", 2], ["aelder-0095", 1], ["aelder-0056", 1], ["aelder-0038", 1],
      ["aelder-0210", 3], ["aelder-0208", 1], ["aelder-0211", 1],
      ["aelder-0212", 2], ["aelder-0222", 3], ["aelder-0215", 1], ["aelder-0216", 2],
      ["aelder-0217", 2], ["aelder-0219", 1], ["aelder-0221", 1],
      ["aelder-0220", 2], ["aelder-0236", 1], ["aelder-0241", 2],
      ["aelder-0367", 18],
    ]),
  },
  {
    key: "aelder-deck-02",
    name: "Wyrmfire Deck",
    headline: "Ancient Wyrm",
    type: "Ember",
    style: "Phoenix Dancer Alpha's Excited Turbo and Magma Elemental's Buddy Boost flood the board with Reagent, then Explosion Y discards 3 Reagent to blast any one opposing creature for 280 — even on the Bench. Starts lean — win packs to add more Ancient Wyrm and Elixir of Growth.",
    keyCards: ["Ancient Wyrm", "Phoenix Dancer Alpha", "Magma Elemental", "Elixir of Growth"],
    deck: deckOf([
      ["aelder-0018", 4], ["aelder-0019", 3], ["aelder-0021", 2],
      ["aelder-0022", 2], ["aelder-0023", 3], ["aelder-0024", 3], ["aelder-0025", 1],
      ["aelder-0206", 3], ["aelder-0207", 1], ["aelder-0208", 1], ["aelder-0209", 1], ["aelder-0211", 1],
      ["aelder-0212", 2], ["aelder-0213", 2], ["aelder-0215", 2], ["aelder-0216", 2],
      ["aelder-0217", 1], ["aelder-0219", 2], ["aelder-0218", 1],
      ["aelder-0221", 1], ["aelder-0220", 2],
      ["aelder-0366", 19], ["aelder-0361", 1],
    ]),
  },
  {
    key: "aelder-deck-03",
    name: "Sapflow Deck",
    headline: "Elder Reaper",
    type: "Wild",
    style: "Modeled on the Verdant Club's Wild core: Elder Reaper moves Wild Reagent freely with Solar Transfer and heals as Jungle Dump hits for 240, while Grove Warden Alpha accelerates and Grove Sprite shields your Bench. Starts lean — win packs to add more Elder Reaper and Grove Warden Alpha.",
    keyCards: ["Elder Reaper", "Grove Warden Alpha", "Grove Sprite", "Leafmane"],
    deck: deckOf([
      ["aelder-0028", 4], ["aelder-0029", 3], ["aelder-0030", 2], ["aelder-0031", 1],
      ["aelder-0032", 1], ["aelder-0033", 2], ["aelder-0045", 2], ["aelder-0034", 2],
      ["aelder-0206", 2], ["aelder-0207", 1], ["aelder-0208", 1], ["aelder-0209", 1], ["aelder-0211", 1],
      ["aelder-0212", 2], ["aelder-0213", 2], ["aelder-0215", 1], ["aelder-0216", 2],
      ["aelder-0217", 3], ["aelder-0219", 2], ["aelder-0221", 1],
      ["aelder-0232", 1], ["aelder-0240", 1],
      ["aelder-0365", 20], ["aelder-0363", 1], ["aelder-0361", 1],
    ]),
  },
];

// Professor tutorial loaner decks. These are STACKED (top card first,
// no shuffle) so the first duel teaches in order: opening hand with
// Basics + Reagent, 6 Prize cards from the top of each deck, then a
// Dragon draw for the evolution lesson. The player's first Prize
// is a Herdsman's Call — immediately playable, proving Prizes go to hand.
// The Professor plays gently: three Wild/Mundane Basics, no search,
// no healing early, so Ember Weakness (x2) carries the player to a win
// and three Prize cards along the way.
export const TUTORIAL_PLAYER_DECK: string[] = [
  // Opening hand (7)
  "aelder-0018", "aelder-0018", "aelder-0024",
  "aelder-0366", "aelder-0366", "aelder-0366", "aelder-0217",
  // Prize cards (next 6, face-down)
  "aelder-0213", "aelder-0366", "aelder-0216", "aelder-0018", "aelder-0217", "aelder-0366",
  // Early draws: evolve, attach, keep attacking
  "aelder-0019", "aelder-0366", "aelder-0366", "aelder-0217", "aelder-0024",
  "aelder-0366", "aelder-0216", "aelder-0366", "aelder-0018", "aelder-0366",
  // Rest of the loaner deck
  ...deckOf([
    ["aelder-0019", 2], ["aelder-0023", 2], ["aelder-0024", 2],
    ["aelder-0206", 2], ["aelder-0207", 1], ["aelder-0208", 1],
    ["aelder-0212", 2], ["aelder-0213", 2], ["aelder-0215", 1],
    ["aelder-0219", 2], ["aelder-0221", 1], ["aelder-0235", 1],
    ["aelder-0234", 1], ["aelder-0217", 1],
    ["aelder-0366", 16],
  ]),
];

export const TUTORIAL_PROFESSOR_DECK: string[] = [
  // Opening hand (7): three Basics the player must Knock Out
  "aelder-0028", "aelder-0028", "aelder-0045",
  "aelder-0365", "aelder-0365", "aelder-0365", "aelder-0365",
  // Prize cards (next 6, face-down)
  "aelder-0365", "aelder-0365", "aelder-0365",
  "aelder-0365", "aelder-0365", "aelder-0365",
  // Early draws: Reagent only — the Professor is teaching, not hunting
  "aelder-0365", "aelder-0365", "aelder-0365", "aelder-0365",
  "aelder-0365", "aelder-0365", "aelder-0365", "aelder-0365",
  // Rest of the deck (no more Basics, so the lesson ends cleanly)
  ...deckOf([
    ["aelder-0217", 2], ["aelder-0216", 2], ["aelder-0219", 2],
    ["aelder-0221", 1], ["aelder-0365", 32],
  ]),
];

// Legacy preset deck (no longer a starter): kept so saved presets and
// deck codes referencing it keep working.
export const PRESET_DECK_1: string[] = deckOf([
  ["aelder-0050", 4], ["aelder-0051", 2], ["aelder-0052", 2],
  ["aelder-0053", 4], ["aelder-0054", 1], ["aelder-0055", 3], ["aelder-0056", 1],
  ["aelder-0061", 1], ["aelder-0038", 1],
  ["aelder-0210", 3], ["aelder-0208", 1], ["aelder-0211", 1],
  ["aelder-0212", 2], ["aelder-0222", 3], ["aelder-0215", 1], ["aelder-0216", 2],
  ["aelder-0217", 2], ["aelder-0219", 1], ["aelder-0221", 1],
  ["aelder-0220", 2], ["aelder-0236", 1], ["aelder-0241", 2],
  ["aelder-0367", 19],
]);

export const PRESET_2_NAME = "Seeker of Courage — Preset Deck 2";

// Fists of the Current preview deck: Ser of Courage, Forge-Blessed in the Active Spot
// fetches the exact Patron each turn with Aura Seeker (Boss's
// Orders to drag up ex targets for a 240 Dancing Fist, draw Patrons
// to refill, Master Aldric to find the next Ascended). Mundane attackers
// (One-Eyed Tom, Alley Alpha, Plague Pheasant Alpha, Slumbering Hill Bear, Deep Cave Burrower) run on Forge
// Reagent so the whole deck shares one Reagent type.
export const PRESET_DECK_2: string[] = deckOf([
  ["aelder-0001", 4], ["aelder-0003", 3], ["aelder-0056", 2], ["aelder-0035", 1],
  ["aelder-0061", 2], ["aelder-0038", 3], ["aelder-0039", 2],
  ["aelder-0206", 2], ["aelder-0207", 2], ["aelder-0208", 3],
  ["aelder-0210", 2], ["aelder-0209", 1], ["aelder-0211", 2],
  ["aelder-0212", 4], ["aelder-0213", 3], ["aelder-0222", 2], ["aelder-0216", 2],
  ["aelder-0220", 2], ["aelder-0219", 1], ["aelder-0221", 1],
  ["aelder-0235", 2], ["aelder-0234", 1], ["aelder-0238", 1],
  ["aelder-0372", 12],
]);

// ---------- Deck codes (shareable, multiplayer-ready) ----------
// Stable format: a header line, then "<count> <card-id>" per line, sorted
// creature → Duelist → Reagent, then by name. Card IDs never change, so a
// code shared today still imports after future updates.
export function encodeDeckCode(deck: string[]): string {
  const counts: Record<string, number> = {};
  for (const id of deck) counts[id] = (counts[id] ?? 0) + 1;
  const rank = (id: string) => {
    const c = CARD_MAP[id]?.category;
    return c === "Creature" ? 0 : c === "Ally" ? 1 : 2;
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
    if (!m) { errors.push(`Couldn't read line: “${line}” (use “4 aelder-0001”).`); continue; }
    const count = Number(m[1]) > 0 && /^\d+$/.test(m[1] as string) ? Number(m[1]) : Number(m[2]);
    const id = migrateCardId((/^\d+$/.test(m[1] as string) ? m[2] : m[1]) as string);
    if (!CARD_MAP[id]) { errors.push(`Unknown card id: “${id}”.`); continue; }
    if (!Number.isInteger(count) || count < 1 || count > 60) { errors.push(`Bad count for ${id}: ${count}.`); continue; }
    for (let i = 0; i < count; i++) deck.push(id);
  }
  if (deck.length !== 60) errors.push(`Deck has ${deck.length} cards — it needs exactly 60.`);
  let basics = 0;
  for (const id of deck) {
    const d = cardDef(id);
    if (d.category === "Creature" && d.sub === "Basic") basics++;
  }
  errors.push(...validateDeckCounts(deck));
  if (deck.length > 0 && basics === 0) errors.push("Deck needs at least 1 Basic creature.");
  return { deck, errors };
}

export const MEMBER_DECK = deckOf([
  ["aelder-0028", 4], ["aelder-0029", 3], ["aelder-0030", 2], ["aelder-0031", 2],
  ["aelder-0032", 2], ["aelder-0033", 2], ["aelder-0045", 2], ["aelder-0034", 2],
  ["aelder-0206", 3], ["aelder-0207", 2], ["aelder-0208", 1], ["aelder-0211", 2],
  ["aelder-0212", 2], ["aelder-0213", 3], ["aelder-0215", 2], ["aelder-0216", 2],
  ["aelder-0217", 3], ["aelder-0219", 2], ["aelder-0221", 1],
  ["aelder-0232", 2], ["aelder-0240", 1],
  ["aelder-0365", 14], ["aelder-0363", 1],
]);

export const MASTER_DECK = deckOf([
  ["aelder-0036", 3], ["aelder-0035", 1], ["aelder-0037", 2],
  ["aelder-0038", 3], ["aelder-0039", 2], ["aelder-0040", 3], ["aelder-0041", 2], ["aelder-0042", 2],
  ["aelder-0206", 3], ["aelder-0207", 2], ["aelder-0208", 3], ["aelder-0209", 2],
  ["aelder-0212", 3], ["aelder-0213", 2], ["aelder-0215", 2], ["aelder-0216", 2],
  ["aelder-0223", 1], ["aelder-0221", 2], ["aelder-0218", 1],
  ["aelder-0235", 2], ["aelder-0233", 1],
  ["aelder-0366", 5], ["aelder-0368", 5], ["aelder-0369", 2],
  ["aelder-0362", 2], ["aelder-0361", 2],
]);

// ---------- Tidal Club decks (Tidehaven) ----------
export const HARBOR_MEMBER1_DECK = deckOf([
  ["aelder-0068", 4], ["aelder-0069", 3], ["aelder-0094", 2], ["aelder-0095", 2],
  ["aelder-0079", 2], ["aelder-0080", 2], ["aelder-0055", 2], ["aelder-0078", 1], ["aelder-0084", 1],
  ["aelder-0210", 3], ["aelder-0208", 1], ["aelder-0226", 2], ["aelder-0225", 1], ["aelder-0211", 1],
  ["aelder-0212", 2], ["aelder-0213", 3], ["aelder-0222", 2], ["aelder-0216", 2],
  ["aelder-0224", 1], ["aelder-0221", 1], ["aelder-0219", 1],
  ["aelder-0241", 2],
  ["aelder-0367", 15], ["aelder-0364", 2], ["aelder-0217", 2],
]);

export const HARBOR_MEMBER2_DECK = deckOf([
  ["aelder-0070", 4], ["aelder-0071", 3], ["aelder-0089", 3], ["aelder-0090", 2],
  ["aelder-0046", 2], ["aelder-0038", 2], ["aelder-0039", 2],
  ["aelder-0206", 3], ["aelder-0207", 2], ["aelder-0208", 2], ["aelder-0225", 2], ["aelder-0226", 1],
  ["aelder-0212", 3], ["aelder-0213", 3], ["aelder-0222", 2], ["aelder-0216", 2],
  ["aelder-0221", 1], ["aelder-0219", 1], ["aelder-0235", 1], ["aelder-0232", 1],
  ["aelder-0371", 14], ["aelder-0362", 2], ["aelder-0217", 2],
]);

export const HARBOR_MASTER_DECK = deckOf([
  ["aelder-0065", 4], ["aelder-0066", 2], ["aelder-0067", 3],
  ["aelder-0050", 2], ["aelder-0051", 2], ["aelder-0052", 2],
  ["aelder-0053", 2], ["aelder-0054", 2], ["aelder-0014", 1],
  ["aelder-0081", 1], ["aelder-0091", 1],
  ["aelder-0210", 3], ["aelder-0208", 2], ["aelder-0225", 2], ["aelder-0226", 1],
  ["aelder-0212", 3], ["aelder-0213", 2], ["aelder-0215", 3], ["aelder-0216", 2],
  ["aelder-0224", 2], ["aelder-0221", 1], ["aelder-0241", 2],
  ["aelder-0367", 11], ["aelder-0364", 2], ["aelder-0362", 2],
]);


// ---------- Roaming island battlers (tutorial island) ----------
// Optional street duels for the grind loop: deliberately weaker than
// club members (no Ascended Alpha, at most one regular ex, thinner search),
// one clear type lesson each. Existing pool cards only. Rewards are
// a regular booster pack + 10-15 coins once per opponent per 24h
// (see REWARD_COINS in App.tsx / local-api.ts).
export const ISLAND_SASHA_DECK = deckOf([ // Fire — the Fern answer
  ["aelder-0018", 4], ["aelder-0019", 2], ["aelder-0137", 3], ["aelder-0138", 1],
  ["aelder-0024", 3], ["aelder-0025", 1], ["aelder-0023", 2],
  ["aelder-0206", 2], ["aelder-0210", 2], ["aelder-0208", 1], ["aelder-0209", 1],
  ["aelder-0212", 2], ["aelder-0213", 3], ["aelder-0222", 2], ["aelder-0216", 2],
  ["aelder-0217", 3], ["aelder-0219", 2], ["aelder-0221", 1],
  ["aelder-0220", 2], ["aelder-0235", 1], ["aelder-0214", 2], ["aelder-0234", 1],
  ["aelder-0366", 16], ["aelder-0361", 1],
]);
export const ISLAND_TESS_DECK = deckOf([ // Storm — the Tidal answer
  ["aelder-0043", 4], ["aelder-0044", 2], ["aelder-0026", 3], ["aelder-0027", 1],
  ["aelder-0045", 2], ["aelder-0038", 2], ["aelder-0039", 1],
  ["aelder-0206", 2], ["aelder-0210", 2], ["aelder-0207", 1], ["aelder-0208", 1],
  ["aelder-0212", 2], ["aelder-0213", 3], ["aelder-0222", 3], ["aelder-0216", 2],
  ["aelder-0217", 2], ["aelder-0219", 2], ["aelder-0221", 1],
  ["aelder-0220", 2], ["aelder-0236", 1], ["aelder-0214", 2],
  ["aelder-0368", 18], ["aelder-0361", 1],
]);
export const ISLAND_HOLLIS_DECK = deckOf([ // Mundane — retreat/switch lesson
  ["aelder-0040", 4], ["aelder-0041", 2], ["aelder-0161", 3], ["aelder-0162", 2],
  ["aelder-0038", 3], ["aelder-0039", 1], ["aelder-0061", 1], ["aelder-0045", 2],
  ["aelder-0210", 3], ["aelder-0206", 2], ["aelder-0208", 1], ["aelder-0209", 1],
  ["aelder-0212", 2], ["aelder-0213", 3], ["aelder-0222", 2], ["aelder-0216", 3],
  ["aelder-0217", 2], ["aelder-0221", 1], ["aelder-0234", 2], ["aelder-0236", 1],
  ["aelder-0214", 1],
  ["aelder-0366", 8], ["aelder-0368", 8], ["aelder-0361", 2],
]);
export const ISLAND_SABLE_DECK = deckOf([ // Grave — the Arcane answer
  ["aelder-0045", 3], ["aelder-0046", 1], ["aelder-0047", 3], ["aelder-0048", 2],
  ["aelder-0070", 3], ["aelder-0089", 2], ["aelder-0090", 1], ["aelder-0014", 1],
  ["aelder-0206", 2], ["aelder-0210", 2], ["aelder-0207", 1], ["aelder-0208", 1],
  ["aelder-0212", 2], ["aelder-0213", 3], ["aelder-0222", 2], ["aelder-0216", 2],
  ["aelder-0217", 2], ["aelder-0219", 1], ["aelder-0221", 1],
  ["aelder-0232", 1], ["aelder-0235", 1], ["aelder-0214", 2],
  ["aelder-0371", 16], ["aelder-0369", 4], ["aelder-0362", 1],
]);
export const ISLAND_OPAL_DECK = deckOf([ // Arcane — the War answer
  ["aelder-0010", 4], ["aelder-0011", 2], ["aelder-0106", 3], ["aelder-0107", 1],
  ["aelder-0015", 3], ["aelder-0016", 1], ["aelder-0017", 1], ["aelder-0100", 1],
  ["aelder-0206", 2], ["aelder-0210", 3], ["aelder-0208", 1], ["aelder-0211", 1],
  ["aelder-0212", 2], ["aelder-0213", 3], ["aelder-0222", 3], ["aelder-0216", 2],
  ["aelder-0217", 3], ["aelder-0219", 1], ["aelder-0221", 1],
  ["aelder-0232", 1], ["aelder-0214", 2],
  ["aelder-0369", 18], ["aelder-0362", 1],
]);
export const ISLAND_KADE_DECK = deckOf([ // War — Grave/Mundane answer
  ["aelder-0001", 3], ["aelder-0004", 3], ["aelder-0005", 1], ["aelder-0120", 2],
  ["aelder-0119", 2], ["aelder-0008", 2], ["aelder-0009", 1], ["aelder-0122", 2],
  ["aelder-0206", 2], ["aelder-0210", 2], ["aelder-0208", 2], ["aelder-0209", 1],
  ["aelder-0212", 2], ["aelder-0213", 3], ["aelder-0222", 2], ["aelder-0216", 2],
  ["aelder-0217", 2], ["aelder-0219", 2], ["aelder-0221", 1],
  ["aelder-0220", 2], ["aelder-0231", 1], ["aelder-0235", 1], ["aelder-0214", 1],
  ["aelder-0370", 17], ["aelder-0361", 1],
]);

// ---------- Stillfist Club decks (City 2, duo masters) ----------
// Duelist decks share NO creature with either master's deck.
export const STILLFIST_WREN_DECK = deckOf([
  ["aelder-0100", 2], ["aelder-0106", 4], ["aelder-0107", 2], ["aelder-0101", 3], ["aelder-0103", 1],
  ["aelder-0110", 3], ["aelder-0111", 3],
  ["aelder-0210", 3], ["aelder-0228", 2], ["aelder-0208", 1], ["aelder-0211", 1],
  ["aelder-0213", 3], ["aelder-0212", 2], ["aelder-0222", 2], ["aelder-0216", 2],
  ["aelder-0227", 3], ["aelder-0217", 2], ["aelder-0219", 1], ["aelder-0221", 1],
  ["aelder-0242", 2],
  ["aelder-0369", 16], ["aelder-0362", 1],
]);
export const STILLFIST_PELL_DECK = deckOf([
  ["aelder-0097", 4], ["aelder-0098", 3], ["aelder-0099", 3], ["aelder-0108", 3], ["aelder-0109", 3],
  ["aelder-0104", 2], ["aelder-0105", 1],
  ["aelder-0206", 2], ["aelder-0210", 3], ["aelder-0228", 1], ["aelder-0208", 1], ["aelder-0211", 2],
  ["aelder-0212", 3], ["aelder-0213", 2], ["aelder-0215", 2], ["aelder-0222", 2],
  ["aelder-0216", 2], ["aelder-0227", 1], ["aelder-0219", 2], ["aelder-0221", 1],
  ["aelder-0242", 1],
  ["aelder-0369", 15], ["aelder-0362", 1],
]);
export const STILLFIST_BRAM_DECK = deckOf([
  ["aelder-0113", 3], ["aelder-0114", 2], ["aelder-0115", 3], ["aelder-0116", 3], ["aelder-0117", 2], ["aelder-0118", 3],
  ["aelder-0130", 1],
  ["aelder-0206", 3], ["aelder-0228", 1], ["aelder-0208", 2], ["aelder-0209", 1],
  ["aelder-0212", 3], ["aelder-0213", 3], ["aelder-0215", 2], ["aelder-0216", 4],
  ["aelder-0220", 2], ["aelder-0219", 2], ["aelder-0221", 1], ["aelder-0231", 2],
  ["aelder-0242", 1],
  ["aelder-0370", 16],
]);
export const STILLFIST_AYA_DECK = deckOf([
  ["aelder-0120", 3], ["aelder-0119", 3], ["aelder-0122", 2], ["aelder-0121", 3],
  ["aelder-0123", 3], ["aelder-0124", 2], ["aelder-0125", 2], ["aelder-0126", 2],
  ["aelder-0210", 3], ["aelder-0228", 2], ["aelder-0208", 2],
  ["aelder-0213", 3], ["aelder-0212", 2], ["aelder-0222", 3], ["aelder-0216", 2],
  ["aelder-0227", 1], ["aelder-0231", 2], ["aelder-0219", 1], ["aelder-0221", 1],
  ["aelder-0242", 2],
  ["aelder-0370", 15], ["aelder-0362", 1],
]);
export const STILLFIST_SERENE_DECK = deckOf([
  ["aelder-0010", 4], ["aelder-0011", 3], ["aelder-0012", 2], ["aelder-0013", 2],
  ["aelder-0014", 2], ["aelder-0015", 3], ["aelder-0016", 2], ["aelder-0017", 1],
  ["aelder-0206", 3], ["aelder-0207", 2], ["aelder-0208", 2], ["aelder-0228", 1], ["aelder-0211", 1],
  ["aelder-0212", 3], ["aelder-0213", 2], ["aelder-0215", 2], ["aelder-0222", 2],
  ["aelder-0216", 2], ["aelder-0227", 1], ["aelder-0221", 2], ["aelder-0219", 2],
  ["aelder-0242", 1],
  ["aelder-0369", 13], ["aelder-0371", 2],
]);
export const STILLFIST_KAITO_DECK = deckOf([
  ["aelder-0001", 4], ["aelder-0002", 3], ["aelder-0004", 3], ["aelder-0005", 3],
  ["aelder-0006", 2], ["aelder-0007", 2], ["aelder-0009", 1],
  ["aelder-0206", 3], ["aelder-0207", 1], ["aelder-0208", 2], ["aelder-0228", 1], ["aelder-0209", 1],
  ["aelder-0212", 3], ["aelder-0213", 3], ["aelder-0222", 2], ["aelder-0216", 2],
  ["aelder-0220", 2], ["aelder-0219", 2], ["aelder-0221", 1], ["aelder-0231", 1],
  ["aelder-0235", 2], ["aelder-0242", 1],
  ["aelder-0370", 15],
]);

// Stillfist Pack: creature slots are Arcane/War new printings
// only; Duelist/Reagent slots may repeat the wider pool. Same slot
// mix and gold odds as the regular pack.
export const STILLFIST_NEW_IDS: string[] = [
  "aelder-0097", "aelder-0098", "aelder-0099", "aelder-0100", "aelder-0101", "aelder-0102", "aelder-0103",
  "aelder-0104", "aelder-0105", "aelder-0106", "aelder-0107", "aelder-0108", "aelder-0109", "aelder-0110",
  "aelder-0111", "aelder-0112",
  "aelder-0113", "aelder-0114", "aelder-0115", "aelder-0116", "aelder-0117", "aelder-0118", "aelder-0119",
  "aelder-0120", "aelder-0121", "aelder-0122", "aelder-0123", "aelder-0124", "aelder-0125", "aelder-0126",
  "aelder-0127", "aelder-0128", "aelder-0129", "aelder-0130", "aelder-0131",
  "aelder-0227", "aelder-0228", "aelder-0231", "aelder-0242",
];
// Titan (+ gold) was pulled from the Stillfist Pack
// (2026-12-28) — it stays in the overall pool / regular packs so
// existing collections and saves keep working.
export const STILLFIST_GOLD_IDS: string[] = [
  "aelder-0195", "aelder-0196", "aelder-0197",
  "aelder-0198", "aelder-0199",
];
export const STILLFIST_PACK_POOL: Record<string, string[]> = {
  Common: STILLFIST_NEW_IDS.filter((id) => cardDef(id).rarity === "Common"),
  Uncommon: STILLFIST_NEW_IDS.filter((id) => cardDef(id).rarity === "Uncommon"),
  Rare: STILLFIST_NEW_IDS.filter((id) => cardDef(id).rarity === "Rare"),
  Ultra: STILLFIST_NEW_IDS.filter((id) => cardDef(id).rarity === "Ultra Rare"),
  Gold: STILLFIST_GOLD_IDS,
  // Duelist/Reagent repeat slots: Arcane/War Reagent + the new
  // Stillfist Duelists ride along in their rarity slots above; the
  // Reagent slot is Arcane or War only.
  Reagent: ["aelder-0369", "aelder-0370"],
};
export function rollStillfistPack(rng: () => number = Math.random): string[] {
  const pick = (pool: string[]) => pool[Math.floor(rng() * pool.length)] ?? "aelder-0123";
  const pack: string[] = [];
  for (let i = 0; i < 5; i++) pack.push(pick(STILLFIST_PACK_POOL.Common ?? []));
  for (let i = 0; i < 3; i++) pack.push(pick(STILLFIST_PACK_POOL.Uncommon ?? []));
  pack.push(pick(STILLFIST_PACK_POOL.Reagent ?? []));
  const roll = rng();
  if (roll < GOLD_CHASE_RATE) pack.push(pick(STILLFIST_PACK_POOL.Gold ?? []));
  else if (roll < GOLD_CHASE_RATE + 0.30) pack.push(pick(STILLFIST_PACK_POOL.Ultra ?? []));
  else pack.push(pick(STILLFIST_PACK_POOL.Rare ?? []));
  return pack;
}


// ---------- Emberloft Updraft Club decks (City 3) ----------
// Duelist decks share NO creature species with Master Aurelia's deck.
export const EMBER_PIPPA_DECK = deckOf([
  ["aelder-0161", 4], ["aelder-0162", 3], ["aelder-0163", 2],
  ["aelder-0158", 3], ["aelder-0159", 2], ["aelder-0164", 3], ["aelder-0160", 2],
  ["aelder-0243", 3], ["aelder-0213", 3], ["aelder-0212", 2], ["aelder-0222", 2],
  ["aelder-0216", 2], ["aelder-0217", 3], ["aelder-0237", 2], ["aelder-0206", 2],
  ["aelder-0210", 3], ["aelder-0208", 1], ["aelder-0209", 1], ["aelder-0219", 2],
  ["aelder-0221", 1], ["aelder-0229", 2],
  ["aelder-0366", 12],
]);
export const EMBER_DARIO_DECK = deckOf([
  ["aelder-0146", 4], ["aelder-0147", 3], ["aelder-0148", 2],
  ["aelder-0153", 3], ["aelder-0154", 2], ["aelder-0133", 2],
  ["aelder-0144", 3], ["aelder-0145", 1],
  ["aelder-0206", 3], ["aelder-0210", 2], ["aelder-0208", 2], ["aelder-0211", 2],
  ["aelder-0212", 3], ["aelder-0213", 2], ["aelder-0215", 2], ["aelder-0216", 2],
  ["aelder-0217", 2], ["aelder-0229", 2], ["aelder-0230", 2],
  ["aelder-0243", 2], ["aelder-0209", 1],
  ["aelder-0366", 13],
]);
export const EMBER_JUNO_DECK = deckOf([
  ["aelder-0157", 4], ["aelder-0155", 3], ["aelder-0156", 2],
  ["aelder-0165", 3], ["aelder-0166", 2], ["aelder-0167", 1],
  ["aelder-0168", 3], ["aelder-0169", 2],
  ["aelder-0206", 3], ["aelder-0210", 2], ["aelder-0208", 2], ["aelder-0211", 2],
  ["aelder-0212", 3], ["aelder-0213", 2], ["aelder-0215", 1], ["aelder-0216", 3],
  ["aelder-0237", 2], ["aelder-0243", 2], ["aelder-0217", 2],
  ["aelder-0222", 2], ["aelder-0209", 1],
  ["aelder-0366", 13],
]);
export const EMBER_AURELIA_DECK = deckOf([
  ["aelder-0018", 4], ["aelder-0019", 3], ["aelder-0020", 2],
  ["aelder-0022", 2], ["aelder-0023", 2], ["aelder-0024", 3], ["aelder-0025", 2],
  ["aelder-0206", 3], ["aelder-0210", 2], ["aelder-0208", 2], ["aelder-0211", 1],
  ["aelder-0212", 3], ["aelder-0213", 2], ["aelder-0215", 2], ["aelder-0216", 2],
  ["aelder-0230", 3], ["aelder-0219", 2], ["aelder-0221", 1],
  ["aelder-0243", 2], ["aelder-0237", 1], ["aelder-0217", 1],
  ["aelder-0366", 15],
]);
// Ash Roost secret: the wild legendary roost duel (post-medal).
export const EMBER_ROOST_DECK = deckOf([
  ["aelder-0133", 3], ["aelder-0134", 2], ["aelder-0149", 2],
  ["aelder-0152", 1], ["aelder-0150", 2], ["aelder-0151", 1],
  ["aelder-0157", 2], ["aelder-0155", 1], ["aelder-0156", 1],
  ["aelder-0135", 2], ["aelder-0136", 1], ["aelder-0137", 2], ["aelder-0138", 1],
  ["aelder-0206", 3], ["aelder-0210", 2], ["aelder-0208", 2], ["aelder-0211", 1],
  ["aelder-0212", 3], ["aelder-0213", 2], ["aelder-0216", 2], ["aelder-0217", 2],
  ["aelder-0229", 2], ["aelder-0230", 2], ["aelder-0243", 2],
  ["aelder-0237", 1], ["aelder-0219", 1],
  ["aelder-0366", 14],
]);

// Emberloft Pack: creature/Duelist slots are the Fire + Mundane-
// flying new printings only; the Reagent slot is Brimstone Ash.
// Same slot mix and gold odds as the regular pack.
export const EMBERLOFT_NEW_IDS: string[] = [
  "aelder-0133", "aelder-0134", "aelder-0135", "aelder-0136", "aelder-0137", "aelder-0138",
  "aelder-0139", "aelder-0140", "aelder-0141", "aelder-0142", "aelder-0143", "aelder-0144",
  "aelder-0145", "aelder-0146", "aelder-0147", "aelder-0148", "aelder-0149",
  "aelder-0150", "aelder-0151", "aelder-0152", "aelder-0153",
  "aelder-0154", "aelder-0155", "aelder-0156",
  "aelder-0157", "aelder-0158", "aelder-0159", "aelder-0160", "aelder-0161",
  "aelder-0162", "aelder-0163", "aelder-0164", "aelder-0165",
  "aelder-0166", "aelder-0167", "aelder-0168", "aelder-0169", "aelder-0170",
  "aelder-0243", "aelder-0237", "aelder-0230", "aelder-0229",
];
export const EMBERLOFT_GOLD_IDS: string[] = [
  "aelder-0201", "aelder-0202", "aelder-0203",
  "aelder-0204", "aelder-0205",
];
export const EMBERLOFT_PACK_POOL: Record<string, string[]> = {
  Common: EMBERLOFT_NEW_IDS.filter((id) => cardDef(id).rarity === "Common"),
  Uncommon: EMBERLOFT_NEW_IDS.filter((id) => cardDef(id).rarity === "Uncommon"),
  Rare: EMBERLOFT_NEW_IDS.filter((id) => cardDef(id).rarity === "Rare"),
  Ultra: EMBERLOFT_NEW_IDS.filter((id) => cardDef(id).rarity === "Ultra Rare"),
  Gold: EMBERLOFT_GOLD_IDS,
  Reagent: ["aelder-0366"],
};
export function rollEmberloftPack(rng: () => number = Math.random): string[] {
  const pick = (pool: string[]) => pool[Math.floor(rng() * pool.length)] ?? "aelder-0161";
  const pack: string[] = [];
  for (let i = 0; i < 5; i++) pack.push(pick(EMBERLOFT_PACK_POOL.Common ?? []));
  for (let i = 0; i < 3; i++) pack.push(pick(EMBERLOFT_PACK_POOL.Uncommon ?? []));
  pack.push(pick(EMBERLOFT_PACK_POOL.Reagent ?? []));
  const roll = rng();
  if (roll < GOLD_CHASE_RATE) pack.push(pick(EMBERLOFT_PACK_POOL.Gold ?? []));
  else if (roll < GOLD_CHASE_RATE + 0.30) pack.push(pick(EMBERLOFT_PACK_POOL.Ultra ?? []));
  else pack.push(pick(EMBERLOFT_PACK_POOL.Rare ?? []));
  return pack;
}

// Booster pack pool by rarity slot.
// Regular pack pool. Thirtieth Celebration printings (artTier set) are
// excluded — they come only from the Thirtieth Celebration pack. The
// evolution bases (no artTier) DO enter here.
export const PACK_POOL: Record<string, string[]> = {
  Common: CARDS.filter((c) => !c.artTier && c.rarity === "Common" && c.sub !== "Basic Reagent").map((c) => c.id),
  Uncommon: CARDS.filter((c) => !c.artTier && c.rarity === "Uncommon").map((c) => c.id),
  Rare: CARDS.filter((c) => !c.artTier && c.rarity === "Rare").map((c) => c.id),
  Ultra: CARDS.filter((c) => !c.artTier && c.rarity === "Ultra Rare").map((c) => c.id),
  Gold: CARDS.filter((c) => !c.artTier && c.rarity === "Gilded Hyper Rare").map((c) => c.id),
  Reagent: CARDS.filter((c) => c.sub === "Basic Reagent").map((c) => c.id),
};

export function rollPack(rng: () => number = Math.random): string[] {
  const pick = (pool: string[]) => pool[Math.floor(rng() * pool.length)] ?? "aelder-0043";
  const pack: string[] = [];
  for (let i = 0; i < 5; i++) pack.push(pick(PACK_POOL.Common ?? []));
  for (let i = 0; i < 3; i++) pack.push(pick(PACK_POOL.Uncommon ?? []));
  pack.push(pick(PACK_POOL.Reagent ?? []));
  const roll = rng();
  // Chase slot: gold at GOLD_CHASE_RATE (1 in 100,000, shared with
  // card-economy's rollPackServer), then 30% Ultra, else Rare.
  if (roll < GOLD_CHASE_RATE) pack.push(pick(PACK_POOL.Gold ?? []));
  else if (roll < GOLD_CHASE_RATE + 0.30) pack.push(pick(PACK_POOL.Ultra ?? []));
  else pack.push(pick(PACK_POOL.Rare ?? []));
  return pack;
}

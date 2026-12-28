import { CARDS, cardDef, hasRuleBox, type Attack, type CardDef, type EnergyType, type Status } from "./cards";

export interface Inst { uid: string; cardId: string }
export interface InPlay {
  uid: string;
  stack: Inst[]; // bottom..top (top = current card)
  energy: Inst[];
  tool: Inst | null;
  damage: number;
  statuses: Status[];
  statusTurn: Partial<Record<Status, number>>;
  playedTurn: number;
  evolvedTurn: number;
  abilityUsedTurn: number;
  cooldownAttack: string; // attack name, or "*" for can't attack at all
  cooldownUntilTurn: number;
  shield: number;
  shieldUntilTurn: number;
  cantRetreatUntilTurn: number;
  inkLockUntilTurn: number; // Jet of Ink: must flip 2 heads to attack
  reloadUsedTurn: number; // Fall Back to Reload once-per-turn gate
  punchBonusUntilTurn: number; // Hitmonchan Excited Punch: +60 if used again by this turn
  attackDebuff?: number; // Mega Pyroar ex Ferocious Bellow: this Pokémon's attacks do this much less
  attackDebuffUntilTurn?: number;
}
export interface PlayerState {
  name: string;
  deck: Inst[]; hand: Inst[]; discard: Inst[]; prizes: Inst[];
  active: InPlay | null; bench: InPlay[];
  supporterUsed: boolean; energyAttached: boolean; retreated: boolean;
}
export interface Game {
  players: [PlayerState, PlayerState];
  turn: number;
  turnCount: number;
  firstPlayer: number;
  phase: "setup" | "main" | "promote" | "over";
  promoteQueue: number[];
  afterPromote: "main" | "endTurn";
  stadium: { inst: Inst; owner: number; usedBy: [boolean, boolean] } | null;
  winner: number | null;
  winReason: string;
  // Most recent Prize take, for the reveal banner: which player took
  // which face-down Prize cards into their hand, and how many remain.
  // cardIds is populated only for the human player (0): the opponent's
  // Prize cards are hidden information, so only the count is recorded.
  lastPrizeTaken: { player: number; cardIds: string[]; count: number; left: number; seq: number } | null;
  log: string[];
  coinFlip: string;
  aiSkill: number;
  // Ability bookkeeping
  usedAbilityNames: [string[], string[]]; // once-per-name Abilities used this turn, per player
  kosThisTurn: [boolean, boolean]; // Pokémon each player lost to a KO this turn
  kosLastTurn: [boolean, boolean]; // ...during the previous turn (Flip the Script)
  retreatedThisGame: [boolean, boolean]; // quest tracking (Old Monk Tetsu)
}
// Explicit fail-to-find for a committed deck search: the player
// looked, took nothing, deck shuffles. Distinct from cardId
// undefined (AI / no explicit pick — engine chooses) and "__skip"
// (declined an optional effect BEFORE looking at the deck).
export const SEARCH_FAIL = "__none";
export interface Choice {
  targetUid?: string;
  secondaryUid?: string;
  cardId?: string; // card id, SEARCH_FAIL, or "__skip" (optional decline)
  cardIds?: string[];
  discardUids?: string[];
  recoverUids?: string[]; // discard-pile picks (Night Stretcher / Super Rod / Energy Retrieval)
  count?: number;
}

let uidCounter = 1;
const uid = () => `u${uidCounter++}`;
export const inst = (cardId: string): Inst => ({ uid: uid(), cardId });
export const defOf = (p: InPlay): CardDef => cardDef(p.stack[p.stack.length - 1]?.cardId ?? "");
export const nameOf = (p: InPlay) => defOf(p).name;

export function maxHp(p: InPlay): number {
  const toolBonus = p.tool ? (cardDef(p.tool.cardId).toolEffect?.hpBonus ?? 0) : 0;
  return (defOf(p).hp ?? 0) + toolBonus;
}
export const remainingHp = (p: InPlay) => Math.max(0, maxHp(p) - p.damage);

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i] as T; a[i] = a[j] as T; a[j] = t;
  }
  return a;
}
const coin = () => Math.random() < 0.5;

function log(g: Game, msg: string) {
  g.log.push(msg);
  if (g.log.length > 300) g.log.splice(0, g.log.length - 300);
}

function makePlayer(name: string, deckIds: string[], stacked = false): PlayerState {
  return {
    // Stacked decks (Professor tutorial) keep their authored order,
    // top card first; normal duels shuffle.
    name, deck: (stacked ? deckIds : shuffle(deckIds)).map(inst),
    hand: [], discard: [], prizes: [],
    active: null, bench: [], supporterUsed: false, energyAttached: false, retreated: false,
  };
}
const isBasic = (cardId: string) => {
  const d = cardDef(cardId);
  return d.category === "Pokemon" && d.sub === "Basic";
};
const allInPlay = (p: PlayerState): InPlay[] => [...(p.active ? [p.active] : []), ...p.bench];
const findInPlay = (p: PlayerState, u: string) => allInPlay(p).find((x) => x.uid === u);
const hasAbilityKind = (p: PlayerState, kind: string) =>
  allInPlay(p).some((x) => defOf(x).ability?.effect.kind === kind);

export interface CreateGameOptions {
  // Tutorial: both decks keep authored order (opening hand, then the
  // 6 Prize cards, then early draws) and the coin toss is scripted.
  stacked?: boolean;
  firstPlayer?: 0 | 1;
}

export function createGame(
  playerDeck: string[], aiDeck: string[], aiName: string, aiSkill: number,
  options: CreateGameOptions = {},
): Game {
  const players: [PlayerState, PlayerState] = [
    makePlayer("You", playerDeck, options.stacked),
    makePlayer(aiName, aiDeck, options.stacked),
  ];
  const g: Game = {
    players, turn: 0, turnCount: 1, firstPlayer: 0, phase: "setup",
    promoteQueue: [], afterPromote: "main", stadium: null, winner: null,
    winReason: "", lastPrizeTaken: null, log: [], coinFlip: "", aiSkill,
    usedAbilityNames: [[], []], kosThisTurn: [false, false], kosLastTurn: [false, false], retreatedThisGame: [false, false],
  };
  const mulligans = [0, 0];
  players.forEach((p, i) => {
    p.hand = p.deck.splice(0, 7);
    while (!p.hand.some((c) => isBasic(c.cardId))) {
      mulligans[i] = (mulligans[i] ?? 0) + 1;
      p.deck = shuffle([...p.deck, ...p.hand]);
      p.hand = p.deck.splice(0, 7);
      if ((mulligans[i] ?? 0) > 20) break;
    }
    if ((mulligans[i] ?? 0) > 0) log(g, `${p.name} took ${mulligans[i]} mulligan(s) — no Basic Pokémon in the opening hand.`);
  });
  players.forEach((p, i) => {
    const extra = mulligans[1 - i] ?? 0;
    if (extra > 0) {
      p.hand.push(...p.deck.splice(0, extra));
      log(g, `${p.name} drew ${extra} extra card(s) for the mulligan(s).`);
    }
  });
  g.firstPlayer = options.firstPlayer ?? (coin() ? 0 : 1);
  g.coinFlip = g.firstPlayer === 0 ? "Heads — you go first!" : "Tails — your opponent goes first!";
  log(g, `Coin flip: ${g.coinFlip}`);
  log(g, "Choose your Active Pokémon and Bench.");
  return g;
}

function toInPlay(c: Inst, turn: number): InPlay {
  return {
    uid: c.uid, stack: [c], energy: [], tool: null, damage: 0, statuses: [],
    statusTurn: {}, playedTurn: turn, evolvedTurn: 0, abilityUsedTurn: 0,
    cooldownAttack: "", cooldownUntilTurn: 0, shield: 0, shieldUntilTurn: 0,
    cantRetreatUntilTurn: 0, inkLockUntilTurn: 0, reloadUsedTurn: 0, punchBonusUntilTurn: 0,
    attackDebuff: 0, attackDebuffUntilTurn: 0,
  };
}

export function confirmSetup(g0: Game, activeUid: string, benchUids: string[]): Game {
  const g = structuredClone(g0);
  const me = g.players[0];
  const activeInst = me.hand.find((c) => c.uid === activeUid);
  if (!activeInst || !isBasic(activeInst.cardId)) return g0;
  me.hand = me.hand.filter((c) => c.uid !== activeUid && !benchUids.includes(c.uid));
  me.active = toInPlay(activeInst, 0);
  me.bench = benchUids
    .map((u) => g0.players[0].hand.find((c) => c.uid === u))
    .filter((c): c is Inst => !!c && isBasic(c.cardId))
    .slice(0, 5)
    .map((c) => toInPlay(c, 0));
  const ai = g.players[1];
  const basics = ai.hand.filter((c) => isBasic(c.cardId));
  basics.sort((a, b) => basicScore(b.cardId) - basicScore(a.cardId));
  const aiActive = basics[0];
  if (aiActive) {
    ai.active = toInPlay(aiActive, 0);
    ai.bench = basics.slice(1, 6).map((c) => toInPlay(c, 0));
    const used = new Set([aiActive.uid, ...ai.bench.map((b) => b.uid)]);
    ai.hand = ai.hand.filter((c) => !used.has(c.uid));
  }
  for (const p of g.players) p.prizes = p.deck.splice(0, 6);
  log(g, `You lead with ${nameOf(me.active)}. ${ai.name} leads with ${ai.active ? nameOf(ai.active) : "—"}.`);
  log(g, "6 Prize cards set aside face-down from the top of each deck. Knock Out a Pokémon, take Prize card(s) into your hand — take all 6 to win!");
  // Abilities that are live from setup, so the player sees them working.
  for (const p of g.players) {
    for (const ip of allInPlay(p)) {
      const ab = defOf(ip).ability;
      if (ab && ab.kind === "passive") log(g, `${p.name}'s ${nameOf(ip)} Ability ${ab.name} is in effect.`);
    }
  }
  g.turn = g.firstPlayer;
  g.turnCount = 1;
  g.phase = "main";
  startTurn(g, true);
  return g;
}

function basicScore(cardId: string): number {
  const d = cardDef(cardId);
  let s = d.hp ?? 0;
  if (["Riolu", "Ralts", "Charmander", "Bulbasaur", "Dreepy", "Gastly", "Eevee", "Froakie", "Mantine"].includes(d.name)) s += 60;
  if (d.prize >= 2) s += 30;
  return s;
}

function drawCards(g: Game, pi: number, n: number): boolean {
  const p = g.players[pi] as PlayerState;
  const drawn = p.deck.splice(0, n);
  p.hand.push(...drawn);
  if (drawn.length > 0) log(g, `${p.name} drew ${drawn.length} card(s).`);
  return drawn.length === n;
}

function startTurn(g: Game, firstTurnOfGame = false) {
  const p = g.players[g.turn] as PlayerState;
  p.supporterUsed = false;
  p.energyAttached = false;
  p.retreated = false;
  g.usedAbilityNames[g.turn] = [];
  if (g.stadium) g.stadium.usedBy[g.turn] = false;
  // Turn numbers count each player's own turns: your Turn 1, their
  // Turn 1, your Turn 2… (turnCount is the global half-turn count).
  log(g, `— Turn ${Math.ceil(g.turnCount / 2)} · ${p.name}'s turn —`);
  if (firstTurnOfGame) {
    // Modern rules: the first player DOES draw, but can't play a
    // Supporter or attack on turn one, and neither player can evolve
    // on their own first turn (card text can except, e.g. Eevee's
    // Boosted Evolution).
    log(g, `${p.name} goes first: draw as usual, but no Supporter, no attacking, and no evolving this turn.`);
  } else if (g.turnCount === 2) {
    log(g, `${p.name}'s first turn: attacking and Supporters are allowed, but no evolving on your first turn.`);
  }
  if (p.deck.length === 0) {
    endGame(g, 1 - g.turn, `${p.name} couldn't draw a card at the start of the turn.`);
    return;
  }
  drawCards(g, g.turn, 1);
}

function endGame(g: Game, winner: number, reason: string) {
  if (g.phase === "over") return;
  g.winner = winner;
  g.winReason = reason;
  g.phase = "over";
  log(g, reason);
  log(g, winner === 0 ? "You win the duel!" : `${g.players[1].name} wins the duel.`);
}

function takePrizes(g: Game, pi: number, n: number) {
  const p = g.players[pi] as PlayerState;
  const taken = p.prizes.splice(0, Math.min(n, p.prizes.length));
  p.hand.push(...taken);
  if (taken.length > 0) {
    g.lastPrizeTaken = {
      player: pi,
      // Hidden information: only your own Prize cards are ever named.
      cardIds: pi === 0 ? taken.map((c) => c.cardId) : [],
      count: taken.length,
      left: p.prizes.length, seq: (g.lastPrizeTaken?.seq ?? 0) + 1,
    };
    log(g, pi === 0
      ? `${p.name} took ${taken.length} Prize card(s) into hand: ${taken.map((c) => cardDef(c.cardId).name).join(", ")}. (${p.prizes.length} Prize card(s) left)`
      : `${p.name} took ${taken.length} Prize card(s) into hand. (${p.prizes.length} Prize card(s) left)`);
  }
  if (p.prizes.length === 0) endGame(g, pi, `${p.name} took all 6 Prize cards!`);
}

function discardInPlay(g: Game, pi: number, p: InPlay) {
  const owner = g.players[pi] as PlayerState;
  owner.discard.push(...p.stack, ...p.energy);
  if (p.tool) owner.discard.push(p.tool);
}

export interface KoCause {
  byAttackFrom?: number; // player index whose attack dealt the damage
  attackerPrize?: number; // prize value of the attacking Pokémon (2+ = ex)
}

// Check for KOs everywhere; award prizes (Shadowy Concealment can reduce
// them); Electrical Grounding can rescue a Lightning Energy; queue
// promotions. Returns true if any KO.
function checkKOs(g: Game, cause: KoCause = {}): boolean {
  // KO prevention from attack damage: Focus Sash (discard it, survive
  // at 10 HP) and Mega Hawlucha ex's Tenacious Body (coin flip).
  if (cause.byAttackFrom !== undefined) {
    for (let pi = 0; pi < 2; pi++) {
      const p = g.players[pi] as PlayerState;
      for (const ip of allInPlay(p)) {
        if (ip.damage < maxHp(ip) || maxHp(ip) <= 10) continue;
        if (ip.tool && cardDef(ip.tool.cardId).toolEffect?.focusSash) {
          p.discard.push(ip.tool);
          ip.tool = null;
          ip.damage = maxHp(ip) - 10;
          log(g, `${nameOf(ip)}'s Focus Sash kept it in the fight with 10 HP left!`);
        } else if (defOf(ip).ability?.effect.kind === "tenaciousBody") {
          if (coin()) {
            ip.damage = maxHp(ip) - 10;
            log(g, `Coin flip: heads! ${nameOf(ip)}'s Tenacious Body kept it standing with 10 HP left!`);
          } else {
            log(g, `Coin flip: tails — ${nameOf(ip)}'s Tenacious Body couldn't save it.`);
          }
        }
      }
    }
  }
  let any = false;
  for (let pi = 0; pi < 2; pi++) {
    const p = g.players[pi] as PlayerState;
    const opp = 1 - pi;
    const victims = [
      ...p.bench.filter((b) => b.damage >= maxHp(b)),
      ...(p.active && p.active.damage >= maxHp(p.active) ? [p.active] : []),
    ];
    for (const victim of victims) {
      any = true;
      g.kosThisTurn[pi] = true;
      const vDef = defOf(victim);
      log(g, `${p.name}'s ${vDef.name} was Knocked Out!`);
      // Electrical Grounding (triggered): rescue a Lightning Energy.
      if (cause.byAttackFrom === opp) {
        const raichu = allInPlay(p).find(
          (x) => x.uid !== victim.uid && defOf(x).ability?.effect.kind === "electricalGrounding" && x.damage < maxHp(x),
        );
        const li = victim.energy.findIndex((e) => providedTypes(e).includes("Lightning"));
        if (raichu && li >= 0) {
          const [energy] = victim.energy.splice(li, 1);
          if (energy) {
            raichu.energy.push(energy);
            log(g, `Raichu's Electrical Grounding moved a Lightning Energy from ${vDef.name} to Raichu!`);
          }
        }
      }
      // Shadowy Concealment (passive): 1 fewer Prize, doesn't stack.
      let prizes = vDef.prize;
      if (
        cause.byAttackFrom === opp && (cause.attackerPrize ?? 0) >= 2 &&
        vDef.type === "Darkness" && hasAbilityKind(p, "shadowyConcealment")
      ) {
        prizes = Math.max(0, prizes - 1);
        log(g, `Mega Gengar ex's Shadowy Concealment: ${g.players[opp]?.name} takes 1 fewer Prize card!`);
      }
      // Sandy Flapping (Flygon): KO'd while Active by attack damage →
      // discard the top 2 cards of the attacker's deck.
      if (cause.byAttackFrom === opp && p.active?.uid === victim.uid &&
          vDef.ability?.effect.kind === "sandyFlapping") {
        const milled = (g.players[opp] as PlayerState).deck.splice(0, 2);
        (g.players[opp] as PlayerState).discard.push(...milled);
        if (milled.length > 0) log(g, `${vDef.name}'s Sandy Flapping discarded the top ${milled.length} card(s) of ${g.players[opp]?.name}'s deck!`);
      }
      discardInPlay(g, pi, victim);
      if (p.active?.uid === victim.uid) p.active = null;
      p.bench = p.bench.filter((b) => b.uid !== victim.uid);
      takePrizes(g, opp, prizes);
      if (g.phase === "over") return true;
    }
    if (!p.active && p.bench.length === 0 && victims.length > 0) {
      endGame(g, opp, `${p.name} has no Pokémon left in play.`);
      return true;
    }
    if (!p.active && p.bench.length > 0 && victims.length > 0) {
      if (!g.promoteQueue.includes(pi)) g.promoteQueue.push(pi);
    }
  }
  if (g.promoteQueue.length > 0 && g.phase !== "over") g.phase = "promote";
  return any;
}

export function promote(g0: Game, pi: number, benchUid: string): Game {
  const g = structuredClone(g0);
  const p = g.players[pi] as PlayerState;
  const idx = p.bench.findIndex((b) => b.uid === benchUid);
  if (idx < 0 || p.active) return g0;
  const [next] = p.bench.splice(idx, 1);
  if (!next) return g0;
  next.statuses = [];
  p.active = next;
  g.promoteQueue = g.promoteQueue.filter((q) => q !== pi);
  log(g, `${p.name} promoted ${nameOf(next)} to the Active Spot.`);
  if (g.promoteQueue.length === 0 && g.phase === "promote") {
    if (g.afterPromote === "endTurn") {
      g.afterPromote = "main";
      finishEndTurn(g);
    } else {
      g.phase = "main";
    }
  }
  return g;
}

// ---------- Energy ----------
export function providedTypes(energyInst: Inst): EnergyType[] {
  return cardDef(energyInst.cardId).energyProvides ?? ["Colorless"];
}
export function canPay(attached: Inst[], cost: EnergyType[]): boolean {
  const pool = attached.map(providedTypes);
  const specific = cost.filter((c) => c !== "Colorless");
  const used = new Array(pool.length).fill(false);
  for (const need of specific) {
    const idx = pool.findIndex((types, i) => !used[i] && types.includes(need));
    if (idx < 0) return false;
    used[idx] = true;
  }
  return pool.length >= cost.length;
}
const isBasicEnergyOf = (c: Inst, type: EnergyType) =>
  cardDef(c.cardId).sub === "Basic Energy" && cardDef(c.cardId).type === type;

// Retreat Cost including passive Abilities: Skyliner, Agile, Vamoose.
export function retreatCostOf(g: Game, pi: number, p: InPlay): number {
  const d = defOf(p);
  let cost = d.retreat ?? 1;
  if (p.tool) cost -= cardDef(p.tool.cardId).toolEffect?.retreatReduction ?? 0;
  const owner = g.players[pi] as PlayerState;
  if (hasAbilityKind(owner, "freeRetreatBasics") && d.sub === "Basic") cost = 0;
  if (d.ability?.effect.kind === "agile" && p.energy.length === 0) cost = 0;
  if (d.ability?.effect.kind === "vamoose" && p.damage > 0) cost = 0;
  const stadium = g.stadium ? cardDef(g.stadium.inst.cardId).stadiumEffect : undefined;
  if (stadium?.kind === "retreatReductionTypes" && d.type && stadium.types?.includes(d.type)) {
    cost -= stadium.n ?? 1;
  }
  return Math.max(0, cost);
}
function retreatAbilityNote(g: Game, pi: number, p: InPlay): string {
  const d = defOf(p);
  const owner = g.players[pi] as PlayerState;
  if (d.ability?.effect.kind === "agile" && p.energy.length === 0) return " (Agile: no Retreat Cost)";
  if (d.ability?.effect.kind === "vamoose" && p.damage > 0) return " (Vamoose: no Retreat Cost)";
  if (hasAbilityKind(owner, "freeRetreatBasics") && d.sub === "Basic") return " (Skyliner: no Retreat Cost)";
  return "";
}
const hasMist = (p: InPlay) => p.energy.some((e) => e.cardId === "mist-energy");
const hasBubbly = (p: InPlay) =>
  defOf(p).type === "Water" && p.energy.some((e) => e.cardId === "bubbly-water-energy");
const hasGrassEnergy = (p: InPlay) => p.energy.some((e) => providedTypes(e).includes("Grass"));

function applyStatus(g: Game, ownerPi: number, target: InPlay, status: Status) {
  const owner = g.players[ownerPi] as PlayerState;
  if (hasMist(target)) { log(g, `${nameOf(target)} is protected by Mist Energy.`); return; }
  if (hasBubbly(target)) { log(g, `${nameOf(target)} is protected by Bubbly Water Energy.`); return; }
  if (status === "Confused" && hasGrassEnergy(target) && hasAbilityKind(owner, "curativeBower")) {
    log(g, `Tropius's Curative Bower: ${nameOf(target)} can't be Confused!`);
    return;
  }
  const rotation: Status[] = ["Asleep", "Confused", "Paralyzed"];
  if (rotation.includes(status)) {
    target.statuses = target.statuses.filter((s) => !rotation.includes(s));
  }
  if (!target.statuses.includes(status)) target.statuses.push(status);
  target.statusTurn[status] = g.turnCount;
  log(g, `${owner.name}'s ${nameOf(target)} is now ${status}.`);
}

// Curative Bower also cures existing Confusion when it starts applying.
function cureConfusionCheck(g: Game, pi: number) {
  const p = g.players[pi] as PlayerState;
  if (!hasAbilityKind(p, "curativeBower")) return;
  for (const ip of allInPlay(p)) {
    if (ip.statuses.includes("Confused") && hasGrassEnergy(ip)) {
      ip.statuses = ip.statuses.filter((s) => s !== "Confused");
      log(g, `Tropius's Curative Bower cured ${nameOf(ip)}'s Confusion!`);
    }
  }
}

// ---------- Damage (with passive Ability prevention) ----------
function damageActive(g: Game, attackerPi: number, rawDamage: number, attackType: EnergyType | undefined, attacker: InPlay, ignoreWeakResist = false, ignoreEffects = false, ignoreResistance = false) {
  const defPi = 1 - attackerPi;
  const target = (g.players[defPi] as PlayerState).active;
  if (!target || rawDamage <= 0) return;
  const td = defOf(target);
  if (!ignoreEffects && td.ability?.effect.kind === "preventExDamage" && defOf(attacker).prize >= 2) {
    log(g, `${nameOf(target)}'s Safeguard prevented all the damage!`);
    return;
  }
  let dmg = rawDamage;
  if (!ignoreWeakResist && attackType && td.weakness === attackType) { dmg *= 2; log(g, `Weakness! Damage doubled to ${dmg}.`); }
  if (!ignoreWeakResist && !ignoreResistance && attackType && td.resistance === attackType) { dmg = Math.max(0, dmg - 30); log(g, `Resistance reduced damage to ${dmg}.`); }
  if (!ignoreEffects && target.shield > 0 && g.turnCount <= target.shieldUntilTurn) {
    dmg = Math.max(0, dmg - target.shield);
    log(g, `${nameOf(target)}'s protection reduced damage to ${dmg}.`);
  }
  if (!ignoreEffects && td.ability?.effect.kind === "diamondCoat") {
    dmg = Math.max(0, dmg - td.ability.effect.n);
    log(g, `${nameOf(target)}'s Diamond Coat reduced damage to ${dmg}.`);
  }
  target.damage += dmg;
  log(g, `${nameOf(target)} took ${dmg} damage (${remainingHp(target)}/${maxHp(target)} HP left).`);
  if (dmg > 0 && td.ability?.effect.kind === "counterattack") {
    attacker.damage += td.ability.effect.counters * 10;
    log(g, `${nameOf(target)}'s Counterattack put ${td.ability.effect.counters} damage counters on ${nameOf(attacker)}!`);
  }
}

// Why Bench damage to this Pokémon would be prevented/reduced, or
// null. Exported so the target picker can warn BEFORE the player
// commits — a Bench full of Flower Curtain/Tera protection must read
// as rules, not as the game swallowing damage. Rule Box = ex/Mega ex
// (hasRuleBox); regular Pokémon have none and ARE Flower-Curtain
// protected, ex are NOT (Tera ex are separately Bench-immune).
export function benchDamageProtection(
  g: Game, ownerPi: number, target: InPlay, attacker?: InPlay,
): string | null {
  const owner = g.players[ownerPi] as PlayerState;
  const td = defOf(target);
  if (td.tera) return "Tera rule: no Bench damage";
  if (!hasRuleBox(td) && hasAbilityKind(owner, "flowerCurtain"))
    return "Flower Curtain: no Rule Box, Bench damage prevented";
  if (attacker && td.ability?.effect.kind === "preventExDamage" && hasRuleBox(defOf(attacker)))
    return "Safeguard: no damage from Pokémon ex";
  if (target.shield > 0 && g.turnCount <= target.shieldUntilTurn)
    return target.shield >= 999 ? "Protected this turn: damage prevented" : `Protected: ${target.shield} less damage`;
  if (td.ability?.effect.kind === "diamondCoat")
    return `Diamond Coat: ${td.ability.effect.n} less damage`;
  return null;
}

// Damage to a Benched Pokémon from an attack. Weakness/Resistance do
// NOT apply on the Bench. Prevention: Tera rule, Shaymin's Flower
// Curtain (non-Rule-Box only), Mimikyu's Safeguard (vs ex), turn
// shields; Diamond Coat reduces. Damage COUNTERS bypass all of this
// (separate code paths). Blastoise's Gushing Pump adds 30 when the
// attacker is a Water Pokémon and its owner has Blastoise in play.
function damageBench(g: Game, ownerPi: number, target: InPlay, dmg: number, attacker?: InPlay) {
  const owner = g.players[ownerPi] as PlayerState;
  if (attacker && dmg > 0 && defOf(attacker).type === "Water" &&
      hasAbilityKind(g.players[1 - ownerPi] as PlayerState, "gushingPump")) {
    dmg += 30;
    log(g, `Gushing Pump added 30 damage to the Bench hit (${dmg} total).`);
  }
  const td = defOf(target);
  if (td.tera) {
    log(g, `${nameOf(target)}'s Tera rule prevented the Bench damage!`);
    return;
  }
  if (!hasRuleBox(td) && hasAbilityKind(owner, "flowerCurtain")) {
    log(g, `Shaymin's Flower Curtain prevented the damage to ${nameOf(target)} (it has no Rule Box)!`);
    return;
  }
  if (attacker && td.ability?.effect.kind === "preventExDamage" && hasRuleBox(defOf(attacker))) {
    log(g, `${nameOf(target)}'s Safeguard prevented all the damage!`);
    return;
  }
  if (target.shield > 0 && g.turnCount <= target.shieldUntilTurn) {
    dmg = Math.max(0, dmg - target.shield);
    log(g, `${nameOf(target)}'s protection reduced Bench damage to ${dmg}.`);
    if (dmg === 0) return;
  }
  if (td.ability?.effect.kind === "diamondCoat") {
    dmg = Math.max(0, dmg - td.ability.effect.n);
    log(g, `${nameOf(target)}'s Diamond Coat reduced Bench damage to ${dmg}.`);
    if (dmg === 0) return;
  }
  target.damage += dmg;
  log(g, `${nameOf(target)} on the Bench took ${dmg} damage (${remainingHp(target)}/${maxHp(target)} HP left).`);
}

// Damage to any one opposing Pokémon (Cruel Arrow, Random Spark, Mirage Barrage).
function damageAny(g: Game, attackerPi: number, target: InPlay, dmg: number, attacker: InPlay, applyWeakResist = false) {
  const defPi = 1 - attackerPi;
  const opp = g.players[defPi] as PlayerState;
  if (opp.active?.uid === target.uid) {
    // No Weakness/Resistance for these attacks as printed, unless the
    // card says otherwise for the Active (Explosion Y).
    if (defOf(target).ability?.effect.kind === "preventExDamage" && defOf(attacker).prize >= 2) {
      log(g, `${nameOf(target)}'s Safeguard prevented all the damage!`);
      return;
    }
    if (applyWeakResist) {
      const atkType = defOf(attacker).type;
      if (atkType && defOf(target).weakness === atkType) { dmg *= 2; log(g, `Weakness! Damage doubled to ${dmg}.`); }
      if (atkType && defOf(target).resistance === atkType) { dmg = Math.max(0, dmg - 30); log(g, `Resistance reduced damage to ${dmg}.`); }
      if (target.shield > 0 && g.turnCount <= target.shieldUntilTurn) {
        dmg = Math.max(0, dmg - target.shield);
        log(g, `${nameOf(target)}'s protection reduced damage to ${dmg}.`);
      }
    }
    const targetAbility = defOf(target).ability?.effect;
    if (targetAbility?.kind === "diamondCoat") {
      dmg = Math.max(0, dmg - targetAbility.n);
      log(g, `${nameOf(target)}'s Diamond Coat reduced damage to ${dmg}.`);
    }
    target.damage += dmg;
    log(g, `${nameOf(target)} took ${dmg} damage (${remainingHp(target)}/${maxHp(target)} HP left).`);
    if (dmg > 0 && targetAbility?.kind === "counterattack") {
      attacker.damage += targetAbility.counters * 10;
      log(g, `${nameOf(target)}'s Counterattack put ${targetAbility.counters} damage counters on ${nameOf(attacker)}!`);
    }
  } else {
    damageBench(g, defPi, target, dmg, attacker);
  }
}

// ---------- Turn actions ----------
export function playBasic(g0: Game, pi: number, handUid: string, choice: Choice = {}): Game {
  const g = structuredClone(g0);
  const p = g.players[pi] as PlayerState;
  if (g.phase !== "main" || g.turn !== pi || p.bench.length >= 5) return g0;
  const idx = p.hand.findIndex((c) => c.uid === handUid);
  const card = p.hand[idx];
  if (!card || !isBasic(card.cardId)) return g0;
  p.hand.splice(idx, 1);
  const ip = toInPlay(card, g.turnCount);
  const toBench = !!p.active;
  if (!p.active) p.active = ip; else p.bench.push(ip);
  log(g, `${p.name} played ${cardDef(card.cardId).name} to the ${toBench ? "Bench" : "Active Spot"}.`);
  const ab = defOf(ip).ability;
  if (ab?.kind === "passive") log(g, `${nameOf(ip)}'s ${ab.name} is now in effect.`);
  // Ruler's Roar (triggered on play to Bench). Strictly beneficial, so it
  // resolves automatically and is logged.
  if (toBench && ab?.effect.kind === "rulersRoar" && choice.cardId !== "__skip") {
    const top = p.deck.slice(0, 4);
    // The player picks which Basic Energy (choice.cardId, from the top
    // 4) or declines ("__skip"); the AI takes a Fire/Lightning one if
    // present, else the first found.
    const energies = top.filter((c) => cardDef(c.cardId).sub === "Basic Energy");
    // SEARCH_FAIL = looked at the top 4, attached none (no fallback).
    const energy = choice.cardId === SEARCH_FAIL ? undefined
      : (choice.cardId ? energies.find((c) => c.cardId === choice.cardId) : undefined)
        ?? energies.find((c) => ["Fire", "Lightning"].includes(cardDef(c.cardId).type ?? ""))
        ?? energies[0];
    log(g, `${p.name} used ${nameOf(ip)}'s Ruler's Roar — looked at the top ${top.length} cards.`);
    if (energy) {
      p.deck = p.deck.filter((c) => c.uid !== energy.uid);
      ip.energy.push(energy);
      log(g, `Ruler's Roar attached ${cardDef(energy.cardId).name} to ${nameOf(ip)}.`);
    } else {
      log(g, "Ruler's Roar attached no Energy.");
    }
    const rest = top.filter((c) => c.uid !== energy?.uid);
    p.deck = [...p.deck.filter((c) => !rest.some((r) => r.uid === c.uid)), ...shuffle(rest)];
  }
  // Last-Ditch Catch (triggered on play to Bench): search a Supporter.
  // The player picks via choice.cardId ("__skip" declines); the AI takes
  // the best Supporter available.
  if (toBench && ab?.effect.kind === "lastDitchCatch" && choice.cardId !== "__skip") {
    const isSupporter = (d: CardDef) => d.category === "Trainer" && d.sub === "Supporter";
    log(g, `${p.name} used ${nameOf(ip)}'s Last-Ditch Catch.`);
    const pick = choice.cardId ?? aiBestSearchPick(g, pi, isSupporter);
    // SEARCH_FAIL (looked, took none) and no-Supporter-left both
    // shuffle and log via searchDeck; never auto-substitute.
    searchDeck(g, pi, isSupporter, { cardId: pick ?? SEARCH_FAIL }, "hand", true);
  }
  cureConfusionCheck(g, pi);
  return g;
}

export function canEvolveNow(g: Game, pi: number, target: InPlay, evoCardId: string): boolean {
  const evo = cardDef(evoCardId);
  if (evo.category !== "Pokemon" || evo.evolvesFrom !== nameOf(target)) return false;
  if (g.turn !== pi || g.phase !== "main") return false;
  // Boosted Evolution: Active Eevee can evolve on the first turn / the turn played.
  const boosted =
    defOf(target).ability?.effect.kind === "boostedEvolution" &&
    (g.players[pi] as PlayerState).active?.uid === target.uid;
  if (boosted) return true;
  if (g.turnCount <= 2) return false; // neither player's first turn
  if (target.playedTurn === g.turnCount || target.evolvedTurn === g.turnCount) return false;
  return true;
}

// Triggered-on-evolve Abilities (Stillfist lines). Beneficial ones
// resolve automatically and are logged; Prison Panic is optional in
// print but strictly good here, so it resolves too.
function onEvolveTriggers(g: Game, pi: number, target: InPlay, choice: Choice = {}) {
  const p = g.players[pi] as PlayerState;
  const opp = g.players[1 - pi] as PlayerState;
  const ab = defOf(target).ability;
  if (!ab) return;
  if (ab.effect.kind === "evolveDraw") {
    log(g, `${nameOf(target)}'s ${ab.name} drew ${ab.effect.n} cards.`);
    drawCards(g, pi, ab.effect.n);
  } else if (ab.effect.kind === "prisonPanic") {
    if (opp.active && defOf(opp.active).ability?.effect.kind !== "luminousWing") {
      applyStatus(g, 1 - pi, opp.active, "Confused");
      log(g, `${nameOf(target)}'s Prison Panic confused ${nameOf(opp.active)}!`);
    }
  } else if (ab.effect.kind === "sandyFlapping") {
    const milled = opp.deck.splice(0, 2);
    opp.discard.push(...milled);
    if (milled.length > 0) log(g, `${nameOf(target)}'s Sandy Flapping discarded the top ${milled.length} card(s) of ${opp.name}'s deck!`);
  } else if (ab.effect.kind === "energizedSteps") {
    const top = p.deck.splice(0, Math.min(4, p.deck.length));
    const energies = top.filter((c) => cardDef(c.cardId).sub === "Basic Energy");
    const rest = top.filter((c) => !energies.some((e) => e.uid === c.uid));
    let attached = 0;
    for (const energy of energies) {
      // Spread: Active first, then each Benched Pokémon in turn.
      const hosts = allInPlay(p);
      const host = hosts[attached % Math.max(1, hosts.length)];
      if (host) { host.energy.push(energy); attached++; log(g, `Energized Steps attached ${cardDef(energy.cardId).name} to ${nameOf(host)}.`); }
    }
    p.deck = shuffle([...p.deck, ...rest]);
    if (attached === 0) log(g, `${nameOf(target)}'s Energized Steps found no Basic Energy in the top 4.`);
  } else if (ab.effect.kind === "jewelSeeker") {
    // Printed text requires a Tera Pokémon in play; dropped in-game
    // (no Tera line in Emberloft) so the Ability is live — see the
    // card text in cards.ts. Player picks via choice.cardIds (an
    // explicit empty list declines); the AI takes its best Trainers.
    const isTrainer = (d: CardDef) => d.category === "Trainer";
    if (choice.cardId === "__skip") {
      // Declined before looking — evolution proceeds, no search.
    } else if (choice.cardIds !== undefined) {
      let found = 0;
      for (const cid of choice.cardIds.slice(0, 2)) {
        if (searchDeck(g, pi, isTrainer, { cardId: cid }, "hand", true)) found++;
      }
      if (found === 0) log(g, `${p.name} searched their deck with Jewel Seeker and took no card.`);
      else p.deck = shuffle(p.deck);
    } else {
      for (let i = 0; i < 2; i++) {
        const pick = aiBestSearchPick(g, pi, isTrainer);
        if (!pick || !searchDeck(g, pi, isTrainer, { cardId: pick }, "hand", true)) break;
      }
    }
  }
}

export function evolve(g0: Game, pi: number, handUid: string, targetUid: string, choice: Choice = {}): Game {
  const g = structuredClone(g0);
  const p = g.players[pi] as PlayerState;
  const idx = p.hand.findIndex((c) => c.uid === handUid);
  const card = p.hand[idx];
  const target = findInPlay(p, targetUid);
  if (!card || !target || !canEvolveNow(g, pi, target, card.cardId)) return g0;
  const boosted =
    defOf(target).ability?.effect.kind === "boostedEvolution" &&
    (g.turnCount <= 2 || target.playedTurn === g.turnCount);
  p.hand.splice(idx, 1);
  const oldName = nameOf(target);
  target.stack.push(card);
  target.evolvedTurn = g.turnCount;
  target.statuses = [];
  target.statusTurn = {};
  log(g, `${p.name} evolved ${oldName} into ${nameOf(target)}!${boosted ? " (Boosted Evolution)" : ""}`);
  const ab = defOf(target).ability;
  if (ab?.kind === "passive") log(g, `${nameOf(target)}'s ${ab.name} is now in effect.`);
  onEvolveTriggers(g, pi, target, choice);
  // Heave-Ho Catcher (triggered on evolve): optional gust, target chosen by caller.
  if (ab?.effect.kind === "heaveHoCatcher" && choice.targetUid) {
    const opp = g.players[1 - pi] as PlayerState;
    if (opp.bench.some((b) => b.uid === choice.targetUid)) {
      switchActive(g, 1 - pi, choice.targetUid);
      log(g, `${nameOf(target)}'s Heave-Ho Catcher dragged ${opp.active ? nameOf(opp.active) : ""} to the Active Spot!`);
    }
  }
  cureConfusionCheck(g, pi);
  return g;
}

export function attachEnergy(g0: Game, pi: number, handUid: string, targetUid: string): Game {
  const g = structuredClone(g0);
  const p = g.players[pi] as PlayerState;
  if (g.phase !== "main" || g.turn !== pi || p.energyAttached) return g0;
  const idx = p.hand.findIndex((c) => c.uid === handUid);
  const card = p.hand[idx];
  const target = findInPlay(p, targetUid);
  if (!card || !target || cardDef(card.cardId).category !== "Energy") return g0;
  p.hand.splice(idx, 1);
  target.energy.push(card);
  p.energyAttached = true;
  log(g, `${p.name} attached ${cardDef(card.cardId).name} to ${nameOf(target)}.`);
  if (card.cardId === "jet-energy" && p.active && target.uid !== p.active.uid) {
    switchActive(g, pi, target.uid);
    log(g, `Jet Energy switched ${nameOf(target)} into the Active Spot.`);
  }
  if (card.cardId === "mist-energy" && target.statuses.length > 0) {
    target.statuses = [];
    log(g, `Mist Energy cured ${nameOf(target)}'s Special Conditions.`);
  }
  if (card.cardId === "bubbly-water-energy" && defOf(target).type === "Water" && target.statuses.length > 0) {
    target.statuses = [];
    log(g, `Bubbly Water Energy cured ${nameOf(target)}'s Special Conditions.`);
  }
  cureConfusionCheck(g, pi);
  return g;
}

function switchActive(g: Game, pi: number, benchUid: string) {
  const p = g.players[pi] as PlayerState;
  const idx = p.bench.findIndex((b) => b.uid === benchUid);
  if (idx < 0 || !p.active) return;
  const [next] = p.bench.splice(idx, 1);
  if (!next) return;
  const outgoing = p.active;
  outgoing.statuses = [];
  outgoing.statusTurn = {};
  p.bench.push(outgoing);
  next.statuses = [];
  p.active = next;
  // Fall Back to Reload (Clawitzer): once during your turn, when it
  // moves Active → Bench, attach up to 2 Basic Water from hand to it.
  // Strictly beneficial, resolves automatically and is logged.
  if (
    g.turn === pi && g.phase === "main" &&
    defOf(outgoing).ability?.effect.kind === "fallBackToReload" &&
    outgoing.reloadUsedTurn !== g.turnCount
  ) {
    outgoing.reloadUsedTurn = g.turnCount;
    let attached = 0;
    for (let i = 0; i < 2; i++) {
      const ei = p.hand.findIndex((c) => isBasicEnergyOf(c, "Water"));
      if (ei < 0) break;
      const [energy] = p.hand.splice(ei, 1);
      if (energy) { outgoing.energy.push(energy); attached++; }
    }
    if (attached > 0) log(g, `${nameOf(outgoing)}'s Fall Back to Reload attached ${attached} Basic Water Energy from hand.`);
  }
  // Swirling Prose (Mismagius ex): while it's the opponent's Active,
  // when your Active moves to the Bench during YOUR turn, your new
  // Active is Confused. (Gusts on the opponent's turn don't trigger it.)
  const oppActive = (g.players[1 - pi] as PlayerState).active;
  if (g.turn === pi && g.phase === "main" && oppActive &&
      defOf(oppActive).ability?.effect.kind === "swirlingProse" &&
      defOf(next).ability?.effect.kind !== "luminousWing") {
    applyStatus(g, pi, next, "Confused");
    log(g, `${nameOf(oppActive)}'s Swirling Prose confused ${nameOf(next)}!`);
  }
}

export function retreat(g0: Game, pi: number, benchUid: string): Game {
  const g = structuredClone(g0);
  const p = g.players[pi] as PlayerState;
  if (g.phase !== "main" || g.turn !== pi || p.retreated || !p.active) return g0;
  if (p.active.statuses.includes("Asleep") || p.active.statuses.includes("Paralyzed")) return g0;
  if (g.turnCount <= p.active.cantRetreatUntilTurn) return g0;
  const cost = retreatCostOf(g, pi, p.active);
  if (p.active.energy.length < cost) return g0;
  const note = retreatAbilityNote(g, pi, p.active);
  const discarded = p.active.energy.splice(p.active.energy.length - cost, cost);
  p.discard.push(...discarded);
  const oldName = nameOf(p.active);
  switchActive(g, pi, benchUid);
  p.retreated = true;
  g.retreatedThisGame[pi] = true;
  log(g, `${p.name} retreated ${oldName} (discarded ${cost} Energy)${note}. ${p.active ? nameOf(p.active) : ""} is now Active.`);
  return g;
}

// ---------- Trainer / Ability / Stadium ----------
// reveal=true only when the card text says "reveal it" — otherwise a
// searched card going to the opponent's hand is hidden information and
// the log records only that a card was taken. Cards searched onto the
// Bench are public either way. An explicit pick that isn't in the deck
// finds nothing (never silently substitutes a different card).
function searchDeck(g: Game, pi: number, predicate: (d: CardDef) => boolean, choice: Choice, to: "hand" | "bench", reveal = false): Inst | null {
  const p = g.players[pi] as PlayerState;
  // Committed search, player chose to fail to find (searching your
  // deck may always fail): shuffle, take nothing, say so in the log.
  if (choice.cardId === SEARCH_FAIL) {
    p.deck = shuffle(p.deck);
    log(g, `${p.name} searched their deck and took no card.`);
    return null;
  }
  let idx = -1;
  if (choice.cardId) idx = p.deck.findIndex((c) => c.cardId === choice.cardId && predicate(cardDef(c.cardId)));
  else idx = p.deck.findIndex((c) => predicate(cardDef(c.cardId)));
  if (idx < 0) {
    p.deck = shuffle(p.deck);
    if (choice.cardId) log(g, `${p.name} searched their deck and took no card.`);
    return null;
  }
  const [card] = p.deck.splice(idx, 1);
  if (!card) return null;
  p.deck = shuffle(p.deck);
  if (to === "bench" && p.bench.length < 5 && isBasic(card.cardId)) {
    p.bench.push(toInPlay(card, g.turnCount));
    log(g, `${p.name} searched out ${cardDef(card.cardId).name} onto the Bench.`);
  } else {
    p.hand.push(card);
    log(g, pi === 0 || reveal
      ? `${p.name} searched out ${cardDef(card.cardId).name}${reveal ? " (revealed)" : ""}.`
      : `${p.name} searched their deck and put a card into their hand.`);
  }
  return card;
}


// Poké Pad searches Pokémon without a Rule Box.
function searchPokemonPredicate(filter: string): (d: CardDef) => boolean {
  return (d) => d.category === "Pokemon" && (
    filter === "any" ? true
    : filter === "basic" ? d.sub === "Basic"
    : filter === "noRuleBox" ? !hasRuleBox(d)
    : d.sub !== "Basic");
}

export function trainerNeedsChoice(def: CardDef): string | null {
  if (def.sub === "Tool") return "targetOwn";
  if (def.sub === "Stadium") return null;
  const e = def.trainerEffect;
  if (!e) return null;
  switch (e.kind) {
    case "gust": case "gustAndSwitch": return "targetOpponentBench";
    case "switchOwn": case "healPokemon": case "wallysCompassion": case "switchOwnDrawUntil": case "healAndCure": return "targetOwn";
    case "searchTwoTypes": return "searchTwoTypes";
    case "greatHaulNet": return "recover";
    case "searchPokemon": case "searchItemOrTool": return "search";
    case "searchBasicsBench": return "searchBasicsBench";
    case "searchEnergy": return "searchEnergy";
    case "recoverFromDiscard": case "energyFromDiscard": return "recover";
    case "rareCandy": return "rareCandy";
    default: return null;
  }
}

export function playTrainer(g0: Game, pi: number, handUid: string, choice: Choice = {}): Game {
  const g = structuredClone(g0);
  const p = g.players[pi] as PlayerState;
  const opp = g.players[1 - pi] as PlayerState;
  if (g.phase !== "main" || g.turn !== pi) return g0;
  const idx = p.hand.findIndex((c) => c.uid === handUid);
  const card = p.hand[idx];
  if (!card) return g0;
  const def = cardDef(card.cardId);
  if (def.category !== "Trainer") return g0;
  if (def.sub === "Supporter") {
    if (p.supporterUsed) return g0;
    if (g.turnCount === 1 && pi === g.firstPlayer) return g0;
  }
  const e = def.trainerEffect;
  if (def.sub === "Tool") {
    const target = choice.targetUid ? findInPlay(p, choice.targetUid) : undefined;
    if (!target || target.tool) return g0;
    p.hand.splice(idx, 1);
    target.tool = card;
    log(g, `${p.name} attached ${def.name} to ${nameOf(target)}.`);
    return g;
  }
  if (def.sub === "Stadium") {
    if (g.stadium && g.stadium.inst.cardId === card.cardId) return g0;
    p.hand.splice(idx, 1);
    if (g.stadium) {
      (g.players[g.stadium.owner] as PlayerState).discard.push(g.stadium.inst);
      log(g, `${cardDef(g.stadium.inst.cardId).name} was replaced.`);
    }
    g.stadium = { inst: card, owner: pi, usedBy: [false, false] };
    log(g, `${p.name} played the Stadium ${def.name}.`);
    return g;
  }
  if (!e) return g0;
  const discardCost = "discardCost" in e ? (e.discardCost ?? 0) : 0;
  if (discardCost > 0 && p.hand.length - 1 < discardCost) return g0;

  p.hand.splice(idx, 1);
  if (def.sub === "Supporter") p.supporterUsed = true;
  log(g, `${p.name} played ${def.name}.`);
  if (discardCost > 0) {
    const picks = (choice.discardUids ?? []).filter((u) => p.hand.some((c) => c.uid === u)).slice(0, discardCost);
    while (picks.length < discardCost && p.hand.length > 0) {
      const worst = [...p.hand].sort((a, b) => cardValue(a.cardId) - cardValue(b.cardId))[0];
      if (!worst) break;
      picks.push(worst.uid);
    }
    for (const u of picks) {
      const di = p.hand.findIndex((c) => c.uid === u);
      const [dc] = p.hand.splice(di, 1);
      if (dc) { p.discard.push(dc); log(g, `${p.name} discarded ${cardDef(dc.cardId).name}.`); }
    }
  }

  switch (e.kind) {
    case "discardHandDraw":
      p.discard.push(...p.hand); p.hand = [];
      drawCards(g, pi, e.n);
      break;
    case "shuffleHandDrawPrizes": {
      p.deck = shuffle([...p.deck, ...p.hand]); p.hand = [];
      drawCards(g, pi, Math.max(1, p.prizes.length));
      opp.deck = shuffle([...opp.deck, ...opp.hand]); opp.hand = [];
      const oppDraw = Math.max(1, opp.prizes.length);
      opp.hand.push(...opp.deck.splice(0, oppDraw));
      log(g, `${opp.name} shuffled their hand in and drew ${oppDraw}.`);
      break;
    }
    case "shuffleHandDraw":
      p.deck = shuffle([...p.deck, ...p.hand]); p.hand = [];
      drawCards(g, pi, p.prizes.length === 6 && e.nIfFullPrizes ? e.nIfFullPrizes : e.n);
      break;
    case "gust": {
      const target = choice.targetUid ?? opp.bench[0]?.uid;
      if (target) { switchActive(g, 1 - pi, target); log(g, `${opp.name}'s ${opp.active ? nameOf(opp.active) : ""} was dragged to the Active Spot!`); }
      break;
    }
    case "gustAndSwitch": {
      const target = choice.targetUid ?? opp.bench[0]?.uid;
      if (target) switchActive(g, 1 - pi, target);
      const own = choice.secondaryUid ?? p.bench[0]?.uid;
      if (own) switchActive(g, pi, own);
      log(g, `Both players switched their Active Pokémon.`);
      break;
    }
    case "searchPokemon": {
      const pred = searchPokemonPredicate(e.filter);
      // Ultra Ball / Dawn / Poké Pad say "reveal it"; Nest Ball puts
      // the Pokémon on the Bench, which is public anyway.
      searchDeck(g, pi, pred, choice, e.to, e.to === "hand");
      break;
    }
    case "searchBasicsBench": {
      // Buddy-Buddy Poffin: the player picks up to 2 (choice.cardIds,
      // possibly empty/short — respected exactly). The AI (no explicit
      // picks) takes its best eligible Basics.
      const pred = (d: CardDef) => d.category === "Pokemon" && d.sub === "Basic" && (d.hp ?? 0) <= e.maxHp;
      let found = 0;
      if (choice.cardIds !== undefined) {
        for (const cid of choice.cardIds.slice(0, e.n)) {
          if (p.bench.length >= 5) break;
          if (searchDeck(g, pi, pred, { cardId: cid }, "bench")) found++;
        }
      } else {
        while (found < e.n && p.bench.length < 5) {
          const pick = aiBestSearchPick(g, pi, pred);
          if (!pick || !searchDeck(g, pi, pred, { cardId: pick }, "bench")) break;
          found++;
        }
      }
      if (found === 0) log(g, "No eligible Basic Pokémon found.");
      break;
    }
    case "searchItemOrTool":
      // Arven says "reveal it".
      searchDeck(g, pi, (d) => d.category === "Trainer" && (d.sub === "Item" || d.sub === "Tool"), choice, "hand", true);
      break;
    case "rareCandy": {
      const target = choice.targetUid ? findInPlay(p, choice.targetUid) : undefined;
      const stage2Idx = choice.secondaryUid
        ? p.hand.findIndex((c) => c.uid === choice.secondaryUid)
        : p.hand.findIndex((c) => cardDef(c.cardId).sub === "Stage 2" && target && evolvesInto(cardDef(c.cardId), nameOf(target)));
      const stage2 = p.hand[stage2Idx];
      if (target && stage2 && defOf(target).sub === "Basic" && g.turnCount > 2 &&
          target.playedTurn !== g.turnCount && target.evolvedTurn !== g.turnCount &&
          evolvesInto(cardDef(stage2.cardId), nameOf(target))) {
        p.hand.splice(stage2Idx, 1);
        const old = nameOf(target);
        target.stack.push(stage2);
        target.evolvedTurn = g.turnCount;
        target.statuses = [];
        log(g, `Rare Candy evolved ${old} straight into ${nameOf(target)}!`);
        const ab = defOf(target).ability;
        if (ab?.kind === "passive") log(g, `${nameOf(target)}'s ${ab.name} is now in effect.`);
        onEvolveTriggers(g, pi, target, choice);
      } else {
        log(g, rareCandyBlockReason(g, pi) ?? "Rare Candy had no valid target.");
      }
      break;
    }
    case "switchOwn": {
      const target = choice.targetUid ?? p.bench[0]?.uid;
      if (target) { switchActive(g, pi, target); log(g, `${p.name} switched to ${p.active ? nameOf(p.active) : ""}.`); }
      break;
    }
    case "healPokemon": {
      const target = (choice.targetUid ? findInPlay(p, choice.targetUid) : undefined) ?? p.active ?? undefined;
      if (target && e.n > 0) {
        target.damage = Math.max(0, target.damage - e.n);
        log(g, `Healed ${e.n} damage from ${nameOf(target)}.`);
      }
      break;
    }
    case "recoverFromDiscard": {
      // Night Stretcher (1 to hand) / Super Rod (up to 3 shuffled in):
      // the player picks from the discard pile (choice.recoverUids,
      // respected exactly); the AI takes the most valuable eligible.
      // The discard pile is public, so recovered cards are named.
      const eligible = (c: Inst) => cardDef(c.cardId).category === "Pokemon" || cardDef(c.cardId).sub === "Basic Energy";
      let moved = 0;
      const take = (c: Inst) => {
        const i = p.discard.findIndex((x) => x.uid === c.uid);
        if (i < 0) return;
        p.discard.splice(i, 1);
        if (e.mode === "toHand") { p.hand.push(c); log(g, `${p.name} recovered ${cardDef(c.cardId).name} to hand.`); }
        else p.deck.push(c);
        moved++;
      };
      if (choice.recoverUids !== undefined) {
        for (const u of choice.recoverUids.slice(0, e.n)) {
          const c = p.discard.find((x) => x.uid === u && eligible(x));
          if (c) take(c);
        }
      } else {
        const sorted = [...p.discard].filter(eligible)
          .sort((a, b) => cardValue(b.cardId) - cardValue(a.cardId));
        for (const c of sorted.slice(0, e.n)) take(c);
      }
      if (e.mode === "shuffleDeck") { p.deck = shuffle(p.deck); log(g, `${p.name} shuffled ${moved} card(s) back into the deck.`); }
      break;
    }
    case "energyFromDiscard": {
      // Energy Retrieval: player picks which Basic Energy (up to 2).
      let moved = 0;
      if (choice.recoverUids !== undefined) {
        for (const u of choice.recoverUids.slice(0, e.n)) {
          const i = p.discard.findIndex((x) => x.uid === u && cardDef(x.cardId).sub === "Basic Energy");
          if (i < 0) continue;
          const [c] = p.discard.splice(i, 1);
          if (c) { p.hand.push(c); moved++; }
        }
      } else {
        for (let i = p.discard.length - 1; i >= 0 && moved < e.n; i--) {
          const c = p.discard[i] as Inst;
          if (cardDef(c.cardId).sub === "Basic Energy") {
            p.discard.splice(i, 1); p.hand.push(c); moved++;
          }
        }
      }
      log(g, `${p.name} recovered ${moved} Energy to hand.`);
      break;
    }
    case "searchEnergy": {
      // Earthen Vessel: player picks up to 2 Basic Energy (no reveal
      // in the card text); the AI takes what its Active needs.
      let found = 0;
      if (choice.cardIds !== undefined) {
        for (const cid of choice.cardIds.slice(0, e.n)) {
          if (searchDeck(g, pi, (d) => d.sub === "Basic Energy", { cardId: cid }, "hand")) found++;
        }
      } else {
        for (let i = 0; i < e.n; i++) {
          if (searchDeck(g, pi, (d) => d.sub === "Basic Energy", {}, "hand")) found++;
        }
      }
      if (found === 0) log(g, `${p.name} searched their deck and took no card.`);
      break;
    }
    case "greatHaulNet": {
      // Player picks from discard (recoverUids, respected exactly, up
      // to 3 Water Pokémon + up to 3 Basic Water Energy); AI takes the
      // most valuable eligible of each kind. Discard is public.
      const isWaterPoke = (c: Inst) => cardDef(c.cardId).category === "Pokemon" && cardDef(c.cardId).type === "Water";
      const isWaterEnergy = (c: Inst) => isBasicEnergyOf(c, "Water");
      let pokes = 0; let energies = 0;
      const take = (c: Inst) => {
        const i = p.discard.findIndex((x) => x.uid === c.uid);
        if (i < 0) return;
        p.discard.splice(i, 1);
        p.deck.push(c);
      };
      if (choice.recoverUids !== undefined) {
        for (const u of choice.recoverUids) {
          const c = p.discard.find((x) => x.uid === u);
          if (!c) continue;
          if (isWaterPoke(c) && pokes < 3) { take(c); pokes++; }
          else if (isWaterEnergy(c) && energies < 3) { take(c); energies++; }
        }
      } else {
        const sortedPokes = [...p.discard].filter(isWaterPoke)
          .sort((a, b) => cardValue(b.cardId) - cardValue(a.cardId));
        for (const c of sortedPokes.slice(0, 3)) { take(c); pokes++; }
        for (const c of [...p.discard].filter(isWaterEnergy).slice(0, 3)) { take(c); energies++; }
      }
      p.deck = shuffle(p.deck);
      log(g, `Great Haul Net shuffled ${pokes} Water Pokémon and ${energies} Basic Water Energy back into the deck.`);
      break;
    }
    case "wallysCompassion": {
      const megas = allInPlay(p).filter((x) => defOf(x).prize === 3);
      const target = (choice.targetUid ? megas.find((x) => x.uid === choice.targetUid) : undefined) ??
        [...megas].sort((a, b) => b.damage - a.damage)[0];
      if (target && target.damage > 0) {
        target.damage = 0;
        const returned = target.energy.splice(0, target.energy.length);
        p.hand.push(...returned);
        log(g, `Wally's Compassion healed all damage from ${nameOf(target)} and returned ${returned.length} Energy to hand.`);
      } else {
        log(g, "Wally's Compassion had no damaged Mega Evolution Pokémon ex to heal.");
      }
      break;
    }
    case "healAndCure": {
      const target = (choice.targetUid ? findInPlay(p, choice.targetUid) : undefined) ?? p.active ?? undefined;
      if (target) {
        target.damage = Math.max(0, target.damage - e.n);
        target.statuses = [];
        target.statusTurn = {};
        log(g, `${def.name} healed ${e.n} damage from ${nameOf(target)} and cured its Special Conditions.`);
      }
      break;
    }
    case "searchTwoTypes": {
      // Master's Lesson: up to 2 Pokémon of different types, revealed.
      // Player picks via choice.cardIds (respected, type-checked);
      // AI takes its two best of different types.
      const isPokemon = (d: CardDef) => d.category === "Pokemon";
      const takenTypes = new Set<string>();
      let found = 0;
      const take = (cid: string | undefined) => {
        if (!cid || found >= 2) return;
        const d = cardDef(cid);
        if (!isPokemon(d) || !d.type || takenTypes.has(d.type)) return;
        if (searchDeck(g, pi, isPokemon, { cardId: cid }, "hand", true)) {
          takenTypes.add(d.type);
          found++;
        }
      };
      if (choice.cardIds !== undefined) {
        for (const cid of choice.cardIds.slice(0, 2)) take(cid);
      } else {
        const candidates = [...new Set(p.deck.filter((c) => isPokemon(cardDef(c.cardId))).map((c) => c.cardId))]
          .sort((a, b) => cardValue(b) - cardValue(a));
        for (const cid of candidates) { take(cid); if (found >= 2) break; }
      }
      if (found === 0) log(g, `${p.name} searched their deck with Master's Lesson and took no card.`);
      break;
    }
    case "switchOwnDrawUntil": {
      const target = choice.targetUid ?? p.bench[0]?.uid;
      if (target && p.active && target !== p.active.uid) {
        switchActive(g, pi, target);
        log(g, `${p.name} switched to ${p.active ? nameOf(p.active) : ""}.`);
        if (p.hand.length < e.n) drawCards(g, pi, e.n - p.hand.length);
      } else {
        log(g, "Surfer had no Benched Pokémon to switch with.");
      }
      break;
    }
  }
  p.discard.push(card);
  cureConfusionCheck(g, pi);
  checkKOs(g);
  return g;
}

// Rare Candy chain, derived from card data (never a hardcoded list —
// a hand-maintained map silently missed Blastoise/Charizard Y/
// Alakazam/...): Stage 2 evolvesFrom a Stage 1 name; that Stage 1's
// evolvesFrom is the Basic Rare Candy can target.
export function stage2BasicName(stage2: CardDef): string | null {
  if (stage2.sub !== "Stage 2" || !stage2.evolvesFrom) return null;
  const stage1 = CARDS.find((d) => d.name === stage2.evolvesFrom && d.sub === "Stage 1");
  return stage1?.evolvesFrom ?? null;
}
function evolvesInto(stage2: CardDef, basicName: string): boolean {
  return stage2BasicName(stage2) === basicName;
}
export function rareCandyTargets(g: Game, pi: number): { basic: InPlay; stage2: Inst }[] {
  const p = g.players[pi] as PlayerState;
  const out: { basic: InPlay; stage2: Inst }[] = [];
  if (g.turnCount <= 2) return out; // can't use during your first turn
  for (const ip of allInPlay(p)) {
    if (defOf(ip).sub !== "Basic") continue;
    if (ip.playedTurn === g.turnCount || ip.evolvedTurn === g.turnCount) continue;
    // Every matching Stage 2 copy is its own option (e.g. Charmander
    // can become Charizard X or Y if both are in hand).
    for (const c of p.hand) {
      if (cardDef(c.cardId).sub === "Stage 2" && evolvesInto(cardDef(c.cardId), nameOf(ip))) {
        out.push({ basic: ip, stage2: c });
      }
    }
  }
  return out;
}
// Why Rare Candy can't be played right now, in plain language —
// shown in the choice dialog and battle log instead of a generic
// "no valid target". Null when a legal target exists.
export function rareCandyBlockReason(g: Game, pi: number): string | null {
  if (rareCandyTargets(g, pi).length > 0) return null;
  const p = g.players[pi] as PlayerState;
  if (g.turnCount <= 2) return "Rare Candy can't be used during your first turn.";
  const stage2s = p.hand.filter((c) => cardDef(c.cardId).sub === "Stage 2");
  if (stage2s.length === 0) return "No Stage 2 Pokémon in your hand for Rare Candy to evolve into.";
  const basics = allInPlay(p).filter((ip) => defOf(ip).sub === "Basic");
  const matching = basics.filter((ip) =>
    stage2s.some((c) => evolvesInto(cardDef(c.cardId), nameOf(ip))));
  if (matching.length === 0) {
    const needs = [...new Set(stage2s.map((c) => {
      const d = cardDef(c.cardId);
      const basic = stage2BasicName(d);
      return basic ? `${d.name} needs ${basic} in play` : `${d.name} has no Basic it can evolve from`;
    }))].join("; ");
    return `No Stage 2 in your hand evolves from a Basic Pokémon you have in play (${needs}).`;
  }
  const names = [...new Set(matching.map((ip) => nameOf(ip)))].join(", ");
  return `${names} was played this turn — Rare Candy can't be used on a Pokémon played this turn. Wait until next turn.`;
}

function cardValue(cardId: string): number {
  const d = cardDef(cardId);
  if (d.prize >= 3) return 100;
  if (d.prize === 2) return 80;
  if (d.category === "Pokemon" && d.sub !== "Basic") return 60;
  if (d.sub === "Supporter") return 50;
  if (d.category === "Pokemon") return 40;
  if (d.category === "Energy") return 20;
  return 30;
}

// ---------- Abilities ----------
export function abilityUsable(g: Game, pi: number, ip: InPlay): boolean {
  const ab = defOf(ip).ability;
  if (!ab || ab.kind !== "activated") return false;
  if (g.phase !== "main" || g.turn !== pi) return false;
  if (!ab.asOften && ip.abilityUsedTurn === g.turnCount) return false;
  if (ab.oncePerName && g.usedAbilityNames[pi]?.includes(ab.name)) return false;
  const p = g.players[pi] as PlayerState;
  const opp = g.players[1 - pi] as PlayerState;
  // Damp: Abilities that require self-KO can't be used while any Damp
  // Pokémon is in play. No such Ability exists in the pool yet, so the
  // gate is live but currently matches nothing.
  const selfKoKinds: string[] = [];
  if (selfKoKinds.includes(ab.effect.kind) &&
      (hasAbilityKind(p, "damp") || hasAbilityKind(opp, "damp"))) return false;
  switch (ab.effect.kind) {
    case "washOut":
      return !!p.active && p.bench.some((b) =>
        b.energy.some((e) => providedTypes(e).includes("Water")));
    case "lunarCycle":
      return allInPlay(p).some((x) => nameOf(x) === "Solrock") &&
        p.hand.some((c) => isBasicEnergyOf(c, "Fighting")) && p.deck.length > 0;
    case "discardDraw":
      return p.hand.length > 0 && p.deck.length > 0;
    case "psychicEmbrace":
      return p.discard.some((c) => isBasicEnergyOf(c, "Psychic")) &&
        allInPlay(p).some((x) => defOf(x).type === "Psychic" && x.damage + 20 < maxHp(x));
    case "moveDamage":
      return ip.energy.some((e) => providedTypes(e).includes("Darkness")) &&
        allInPlay(p).some((x) => x.damage > 0) && allInPlay(opp).length > 0;
    case "excitedTurbo":
      return allInPlay(p).some((x) => defOf(x).type === "Fire" && defOf(x).prize === 3) &&
        p.hand.some((c) => isBasicEnergyOf(c, "Fire")) &&
        p.bench.some((b) => defOf(b).type === "Fire");
    case "buddyBoost": {
      const targets = allInPlay(p).filter((x) => ["Electivire", "Magmortar"].includes(nameOf(x)));
      return targets.length > 0 &&
        (p.hand.some((c) => isBasicEnergyOf(c, "Fire")) || p.hand.some((c) => isBasicEnergyOf(c, "Lightning")));
    }
    case "solarTransfer":
      return allInPlay(p).length >= 2 &&
        allInPlay(p).some((x) => x.energy.some((e) => isBasicEnergyOf(e, "Grass")));
    case "tealDance":
      return p.hand.some((c) => isBasicEnergyOf(c, "Grass"));
    case "runAwayDraw":
      return p.deck.length > 0;
    case "quickSearch":
      return p.deck.length > 0;
    case "flipTheScript":
      return !!g.kosLastTurn[pi] && p.deck.length > 0;
    case "reconDirective":
      return p.deck.length > 0;
    case "mortalShuriken":
      return p.active?.uid === ip.uid &&
        p.hand.some((c) => isBasicEnergyOf(c, "Water")) && allInPlay(opp).length > 0;
    case "auraSeeker":
      // Active Spot only, once per turn (abilityUsedTurn gate above),
      // and only while a Supporter remains in the deck.
      return p.active?.uid === ip.uid &&
        p.deck.some((c) => cardDef(c.cardId).category === "Trainer" && cardDef(c.cardId).sub === "Supporter");
    // Emberloft (City 3)
    case "flaringMagic":
      return p.hand.some((c) => isBasicEnergyOf(c, "Fire")) &&
        p.deck.length > 0 && p.hand.length <= ab.effect.n;
    case "goldenFlame":
      return p.hand.some((c) => isBasicEnergyOf(c, "Fire")) &&
        p.bench.some((b) => nameOf(b).startsWith("Ethan's"));
    case "skyHunt":
      return opp.hand.length > 0;
    case "fanCall":
      // Printed: once during your first turn (once per name).
      return g.turnCount === (pi === g.firstPlayer ? 1 : 2) &&
        p.deck.some((c) => {
          const d = cardDef(c.cardId);
          return d.category === "Pokemon" && d.type === "Colorless" && (d.hp ?? 0) <= 100;
        });
    default:
      return false;
  }
}

export function useAbility(g0: Game, pi: number, ipUid: string, choice: Choice = {}): Game {
  const g = structuredClone(g0);
  const p = g.players[pi] as PlayerState;
  const opp = g.players[1 - pi] as PlayerState;
  const ip = findInPlay(p, ipUid);
  if (!ip || !abilityUsable(g, pi, ip)) return g0;
  const ab = defOf(ip).ability as NonNullable<CardDef["ability"]>;
  if (!ab.asOften) ip.abilityUsedTurn = g.turnCount;
  if (ab.oncePerName) g.usedAbilityNames[pi]?.push(ab.name);
  log(g, `${p.name} used ${nameOf(ip)}'s ${ab.name}.`);
  switch (ab.effect.kind) {
    case "washOut": {
      const sources = p.bench.filter((b) => b.energy.some((e) => providedTypes(e).includes("Water")));
      const source = sources.find((b) => b.uid === choice.targetUid) ?? sources[0];
      if (source && p.active) {
        const ei = source.energy.findIndex((e) => providedTypes(e).includes("Water"));
        const [energy] = source.energy.splice(ei, 1);
        if (energy) {
          p.active.energy.push(energy);
          log(g, `Wash Out moved a Water Energy from ${nameOf(source)} to ${nameOf(p.active)}.`);
        }
      }
      break;
    }
    case "lunarCycle": {
      const idx = p.hand.findIndex((c) => isBasicEnergyOf(c, "Fighting"));
      const [dc] = p.hand.splice(idx, 1);
      if (dc) { p.discard.push(dc); log(g, `${p.name} discarded ${cardDef(dc.cardId).name}.`); }
      drawCards(g, pi, 3);
      break;
    }
    case "discardDraw": {
      const picks = (choice.discardUids ?? []).filter((u) => p.hand.some((c) => c.uid === u)).slice(0, ab.effect.discard);
      while (picks.length < ab.effect.discard && p.hand.length > 0) {
        const worst = [...p.hand].sort((a, b) => cardValue(a.cardId) - cardValue(b.cardId))[0];
        if (!worst) break;
        picks.push(worst.uid);
      }
      for (const u of picks) {
        const di = p.hand.findIndex((c) => c.uid === u);
        const [dc] = p.hand.splice(di, 1);
        if (dc) { p.discard.push(dc); log(g, `${p.name} discarded ${cardDef(dc.cardId).name}.`); }
      }
      drawCards(g, pi, ab.effect.draw);
      break;
    }
    case "psychicEmbrace": {
      const idx = p.discard.findIndex((c) => isBasicEnergyOf(c, "Psychic"));
      const [energy] = p.discard.splice(idx, 1);
      const valid = allInPlay(p).filter((x) => defOf(x).type === "Psychic" && x.damage + 20 < maxHp(x));
      const target = valid.find((x) => x.uid === choice.targetUid) ?? valid[0];
      if (energy && target) {
        target.energy.push(energy);
        target.damage += 20;
        log(g, `Psychic Embrace attached Psychic Energy to ${nameOf(target)} (2 damage counters).`);
      }
      break;
    }
    case "moveDamage": {
      const source = (choice.targetUid ? findInPlay(p, choice.targetUid) : undefined) ??
        [...allInPlay(p)].sort((a, b) => b.damage - a.damage)[0];
      let dest = (choice.secondaryUid ? findInPlay(opp, choice.secondaryUid) : undefined) ?? opp.active ?? undefined;
      if (dest && defOf(dest).ability?.effect.kind === "luminousWing") {
        log(g, `${nameOf(dest)}'s Luminous Wing prevented the effect of Adrena-Brain!`);
        dest = undefined;
      }
      if (source && dest && source.damage > 0) {
        const amount = Math.min(ab.effect.max * 10, source.damage);
        source.damage -= amount;
        dest.damage += amount;
        log(g, `Adrena-Brain moved ${amount} damage from ${nameOf(source)} to ${nameOf(dest)}.`);
      }
      break;
    }
    case "excitedTurbo": {
      const idx = p.hand.findIndex((c) => isBasicEnergyOf(c, "Fire"));
      const [energy] = p.hand.splice(idx, 1);
      const valid = p.bench.filter((b) => defOf(b).type === "Fire");
      const target = valid.find((b) => b.uid === choice.targetUid) ?? valid[0];
      if (energy && target) {
        target.energy.push(energy);
        log(g, `Excited Turbo attached Fire Energy to Benched ${nameOf(target)}.`);
      }
      break;
    }
    case "buddyBoost": {
      const targets = allInPlay(p).filter((x) => ["Electivire", "Magmortar"].includes(nameOf(x)));
      const attach = (type: EnergyType, targetUid: string | undefined) => {
        if (targetUid === "__skip") return;
        const idx = p.hand.findIndex((c) => isBasicEnergyOf(c, type));
        if (idx < 0) return;
        const target = targets.find((x) => x.uid === targetUid) ?? targets[0];
        if (!target) return;
        const [energy] = p.hand.splice(idx, 1);
        if (energy) {
          target.energy.push(energy);
          log(g, `Buddy Boost attached ${type} Energy to ${nameOf(target)}.`);
        }
      };
      attach("Fire", choice.targetUid);
      attach("Lightning", choice.secondaryUid);
      break;
    }
    case "solarTransfer": {
      const sources = allInPlay(p).filter((x) => x.energy.some((e) => isBasicEnergyOf(e, "Grass")));
      const source = sources.find((x) => x.uid === choice.targetUid) ?? sources[0];
      const dest = (choice.secondaryUid ? findInPlay(p, choice.secondaryUid) : undefined) ??
        allInPlay(p).find((x) => x.uid !== source?.uid);
      if (source && dest && source.uid !== dest.uid) {
        const ei = source.energy.findIndex((e) => isBasicEnergyOf(e, "Grass"));
        const [energy] = source.energy.splice(ei, 1);
        if (energy) {
          dest.energy.push(energy);
          log(g, `Solar Transfer moved a Grass Energy from ${nameOf(source)} to ${nameOf(dest)}.`);
        }
      }
      break;
    }
    case "tealDance": {
      const idx = p.hand.findIndex((c) => isBasicEnergyOf(c, "Grass"));
      const [energy] = p.hand.splice(idx, 1);
      if (energy) {
        ip.energy.push(energy);
        log(g, `Teal Dance attached Grass Energy to ${nameOf(ip)}.`);
        drawCards(g, pi, 1);
      }
      break;
    }
    case "runAwayDraw": {
      const drawn = drawCards(g, pi, ab.effect.n);
      if (drawn || p.hand.length > 0) {
        const wasActive = p.active?.uid === ip.uid;
        if (wasActive) p.active = null;
        else p.bench = p.bench.filter((b) => b.uid !== ip.uid);
        p.deck = shuffle([...p.deck, ...ip.stack, ...ip.energy, ...(ip.tool ? [ip.tool] : [])]);
        log(g, `${nameOf(ip)} shuffled itself back into the deck.`);
        if (wasActive) {
          if (p.bench.length === 0) endGame(g, 1 - pi, `${p.name} has no Pokémon left in play.`);
          else { g.promoteQueue.push(pi); g.phase = "promote"; g.afterPromote = "main"; }
        }
      }
      break;
    }
    case "quickSearch":
      searchDeck(g, pi, () => true, choice, "hand");
      break;
    case "flipTheScript":
      drawCards(g, pi, 3);
      break;
    case "reconDirective": {
      const top = p.deck.slice(0, 2);
      const pick = top.find((c) => c.cardId === choice.cardId) ??
        [...top].sort((a, b) => cardValue(b.cardId) - cardValue(a.cardId))[0];
      if (pick) {
        p.deck = p.deck.filter((c) => c.uid !== pick.uid);
        p.hand.push(pick);
        const other = top.find((c) => c.uid !== pick.uid);
        if (other) {
          p.deck = [...p.deck.filter((c) => c.uid !== other.uid), other];
        }
        log(g, pi === 0
          ? `Recon Directive put ${cardDef(pick.cardId).name} into ${p.name}'s hand.`
          : `Recon Directive put a card into ${p.name}'s hand.`);
      }
      break;
    }
    case "mortalShuriken": {
      const idx = p.hand.findIndex((c) => isBasicEnergyOf(c, "Water"));
      const [dc] = p.hand.splice(idx, 1);
      if (dc) { p.discard.push(dc); log(g, `${p.name} discarded ${cardDef(dc.cardId).name}.`); }
      const target = (choice.targetUid ? findInPlay(opp, choice.targetUid) : undefined) ??
        [...allInPlay(opp)].sort((a, b) => remainingHp(a) - remainingHp(b))[0];
      if (target && defOf(target).ability?.effect.kind === "luminousWing") {
        log(g, `${nameOf(target)}'s Luminous Wing prevented the effect of Mortal Shuriken!`);
      } else if (target) {
        // Damage counters, not damage: Safeguard / Flower Curtain / Tera don't stop them.
        target.damage += 60;
        log(g, `Mortal Shuriken placed 6 damage counters on ${nameOf(target)} (${remainingHp(target)}/${maxHp(target)} HP left).`);
      }
      break;
    }
    case "auraSeeker": {
      const isSupporter = (d: CardDef) => d.category === "Trainer" && d.sub === "Supporter";
      const pick = choice.cardId ?? aiBestSearchPick(g, pi, isSupporter);
      searchDeck(g, pi, isSupporter, { cardId: pick ?? SEARCH_FAIL }, "hand", true);
      break;
    }
    // Emberloft (City 3)
    case "flaringMagic": {
      const pickUid = (choice.discardUids ?? []).find((u) =>
        p.hand.some((c) => c.uid === u && isBasicEnergyOf(c, "Fire")));
      const idx = pickUid
        ? p.hand.findIndex((c) => c.uid === pickUid)
        : p.hand.findIndex((c) => isBasicEnergyOf(c, "Fire"));
      const [dc] = idx >= 0 ? p.hand.splice(idx, 1) : [];
      if (dc) {
        p.discard.push(dc);
        log(g, `${p.name} discarded ${cardDef(dc.cardId).name}.`);
        if (p.hand.length < ab.effect.n) drawCards(g, pi, ab.effect.n - p.hand.length);
      }
      break;
    }
    case "goldenFlame": {
      const valid = p.bench.filter((b) => nameOf(b).startsWith("Ethan's"));
      const target = valid.find((b) => b.uid === choice.targetUid) ?? valid[0];
      if (target) {
        let attached = 0;
        for (let i = 0; i < 2; i++) {
          const idx = p.hand.findIndex((c) => isBasicEnergyOf(c, "Fire"));
          if (idx < 0) break;
          const [energy] = p.hand.splice(idx, 1);
          if (energy) { target.energy.push(energy); attached++; }
        }
        if (attached > 0) log(g, `Golden Flame attached ${attached} Basic Fire Energy to Benched ${nameOf(target)}.`);
      }
      break;
    }
    case "skyHunt": {
      if (coin()) {
        log(g, "Coin flip: heads!");
        if (opp.hand.length > 0) {
          const idx = Math.floor(Math.random() * opp.hand.length);
          const [dc] = opp.hand.splice(idx, 1);
          if (dc) {
            opp.discard.push(dc);
            log(g, `Sky Hunt discarded ${cardDef(dc.cardId).name} from ${opp.name}'s hand!`);
          }
        }
      } else {
        log(g, "Coin flip: tails.");
      }
      break;
    }
    case "fanCall": {
      const pred = (d: CardDef) =>
        d.category === "Pokemon" && d.type === "Colorless" && (d.hp ?? 0) <= 100;
      if (choice.cardIds !== undefined) {
        let found = 0;
        for (const cid of choice.cardIds.slice(0, 3)) {
          if (searchDeck(g, pi, pred, { cardId: cid }, "hand", true)) found++;
        }
        if (found === 0) log(g, `${p.name} searched their deck with Fan Call and took no card.`);
      } else {
        for (let i = 0; i < 3; i++) {
          const pick = aiBestSearchPick(g, pi, pred);
          if (!pick || !searchDeck(g, pi, pred, { cardId: pick }, "hand", true)) break;
        }
      }
      break;
    }
    default:
      break;
  }
  cureConfusionCheck(g, pi);
  checkKOs(g);
  return g;
}

export function stadiumUsable(g: Game, pi: number): boolean {
  if (!g.stadium || g.phase !== "main" || g.turn !== pi) return false;
  if (g.stadium.usedBy[pi]) return false;
  const def = cardDef(g.stadium.inst.cardId);
  const p = g.players[pi] as PlayerState;
  switch (def.stadiumEffect?.kind) {
    case "searchBasicBench": return p.bench.length < 5 && p.deck.some((c) => isBasic(c.cardId));
    case "searchTypeHand": return p.deck.some((c) => cardDef(c.cardId).type === "Darkness" && cardDef(c.cardId).category === "Pokemon");
    case "healActive": return !!p.active && p.active.damage > 0;
    case "switchWater":
      return !!p.active && defOf(p.active).type === "Water" &&
        p.bench.some((b) => defOf(b).type === "Water");
    default: return false;
  }
}

export function useStadium(g0: Game, pi: number, choice: Choice = {}): Game {
  const g = structuredClone(g0);
  if (!g.stadium || !stadiumUsable(g, pi)) return g0;
  const def = cardDef(g.stadium.inst.cardId);
  g.stadium.usedBy[pi] = true;
  const p = g.players[pi] as PlayerState;
  log(g, `${p.name} used ${def.name}.`);
  switch (def.stadiumEffect?.kind) {
    case "searchBasicBench":
      searchDeck(g, pi, (d) => d.category === "Pokemon" && d.sub === "Basic", choice, "bench");
      break;
    case "searchTypeHand":
      searchDeck(g, pi, (d) => d.category === "Pokemon" && d.type === "Darkness", choice, "hand");
      break;
    case "healActive":
      if (p.active) p.active.damage = Math.max(0, p.active.damage - (def.stadiumEffect.n ?? 20));
      break;
    case "switchWater": {
      const target = (choice.targetUid ? p.bench.find((b) => b.uid === choice.targetUid && defOf(b).type === "Water") : undefined) ??
        p.bench.find((b) => defOf(b).type === "Water");
      if (target && p.active && defOf(p.active).type === "Water") {
        switchActive(g, pi, target.uid);
        log(g, `Surfing Beach switched ${nameOf(target)} into the Active Spot.`);
      }
      break;
    }
  }
  cureConfusionCheck(g, pi);
  return g;
}

// ---------- Attack ----------
export function attackUsable(g: Game, pi: number, attack: Attack): { ok: boolean; reason: string } {
  const p = g.players[pi] as PlayerState;
  if (g.phase !== "main" || g.turn !== pi) return { ok: false, reason: "Not your turn" };
  if (!p.active) return { ok: false, reason: "No Active Pokémon" };
  if (g.turnCount === 1 && pi === g.firstPlayer) return { ok: false, reason: "Can't attack on the first turn" };
  if (p.active.statuses.includes("Asleep")) return { ok: false, reason: "Asleep" };
  if (p.active.statuses.includes("Paralyzed")) return { ok: false, reason: "Paralyzed" };
  if (g.turnCount <= p.active.cooldownUntilTurn &&
      (p.active.cooldownAttack === "*" || p.active.cooldownAttack === attack.name))
    return { ok: false, reason: "Can't use it this turn" };
  const cost = attack.reducedCostIfDamaged && p.active.damage > 0
    ? attack.reducedCostIfDamaged : attack.cost;
  if (!canPay(p.active.energy, cost)) return { ok: false, reason: "Not enough Energy" };
  return { ok: true, reason: "" };
}

export function estimateAttackDamage(g: Game, pi: number, attack: Attack): number {
  const p = g.players[pi] as PlayerState;
  if (!p.active) return 0;
  let dmg = attack.damage;
  for (const e of attack.effects ?? []) {
    switch (e.kind) {
      case "scaleEnergyInPlay":
        dmg += e.per * allInPlay(p).reduce((s, x) => s + x.energy.filter((en) => providedTypes(en).includes(e.energy)).length, 0);
        break;
      case "scaleEnergyTypesInPlay":
        dmg += e.per * allInPlay(p).reduce((s, x) => s + x.energy.filter((en) => e.energies.some((t) => providedTypes(en).includes(t))).length, 0);
        break;
      case "bonusPerBench": dmg += e.per * p.bench.length; break;
      case "bonusVsEx": {
        const oppActive = (g.players[1 - pi] as PlayerState).active;
        if (oppActive && defOf(oppActive).prize >= 2) dmg += e.n;
        break;
      }
      case "bonusPerActiveEnergy": {
        const oppActive = (g.players[1 - pi] as PlayerState).active;
        dmg += e.per * (p.active.energy.length + (oppActive?.energy.length ?? 0));
        break;
      }
      case "scalePerNamedInPlay":
        dmg += e.per * allInPlay(p).filter((x) => e.names.includes(nameOf(x))).length;
        break;
      case "coinBonus": dmg += (e.flips * e.perHeads) / 2; break;
      case "discardEnergyForDamage": {
        const available = allInPlay(p).reduce((s, x) => s + x.energy.filter((en) => providedTypes(en).includes(e.energy) && cardDef(en.cardId).sub === "Basic Energy").length, 0);
        dmg += e.per * available;
        break;
      }
      case "discardSelfEnergyForDamage": {
        const available = p.active.energy.filter((en) => cardDef(en.cardId).sub === "Basic Energy").length;
        dmg += e.per * available;
        break;
      }
      case "damageAnyOpponent": dmg += e.n; break;
      case "countersActive": dmg += e.n * 10; break;
      case "returnEnergyForBonus":
        if (p.active.energy.some((en) => providedTypes(en).includes(e.energy))) dmg += e.bonus;
        break;
      case "requiresAllyBench":
        if (!p.bench.some((x) => nameOf(x) === e.name)) return 0;
        break;
      case "bonusIfDamaged": {
        const oppActive = (g.players[1 - pi] as PlayerState).active;
        if (e.who === "self" ? p.active.damage > 0 : (oppActive?.damage ?? 0) > 0) dmg += e.n;
        break;
      }
      case "scalePerOpponentHand":
        dmg += e.per * (g.players[1 - pi] as PlayerState).hand.length;
        break;
      case "millTopForDamage": {
        // Expected value: share of Basic Energy of that type in deck.
        const inDeck = p.deck.filter((c) => isBasicEnergyOf(c, e.energy)).length;
        const expected = p.deck.length > 0 ? Math.min(e.mill, p.deck.length) * (inDeck / p.deck.length) : 0;
        dmg += Math.round(e.per * expected);
        break;
      }
      case "bonusPerSelfEnergy":
      case "scalePerSelfEnergy":
        dmg += e.per * p.active.energy.filter((en) => providedTypes(en).includes(e.energy)).length;
        break;
      case "riptide":
        dmg += e.per * p.discard.filter((c) => isBasicEnergyOf(c, e.energy)).length;
        break;
      case "bonusIfEnergyInPlayAtLeast": {
        const count = allInPlay(p).reduce((sum, x) =>
          sum + x.energy.filter((en) => providedTypes(en).includes(e.energy)).length, 0);
        if (count >= e.count) dmg += e.bonus;
        break;
      }
      case "countersPerHandCard": dmg += e.per * 10 * p.hand.length; break;
      case "scalePerBenchMegaEx":
        dmg += e.per * p.bench.filter((b) => defOf(b).prize === 3).length;
        break;
      case "discardSelfEnergyChoiceForDamage":
        dmg += e.per * Math.min(e.max, p.active.energy.length);
        break;
      case "discardHandEnergyForBonus":
        dmg += e.per * Math.min(e.max, p.hand.filter((c) => cardDef(c.cardId).category === "Energy").length);
        break;
      case "bonusPerDefendingEnergy": {
        const oppActive = (g.players[1 - pi] as PlayerState).active;
        dmg += e.per * (oppActive?.energy.length ?? 0);
        break;
      }
      case "exactHandGate": if (p.hand.length !== e.n) return 0; break;
      case "discardCountGate":
        if (p.discard.filter((c) => isBasicEnergyOf(c, e.energy)).length < e.count) return 0;
        break;
      case "bonusVsStage2": {
        const oppActive = (g.players[1 - pi] as PlayerState).active;
        if (oppActive && defOf(oppActive).sub === "Stage 2") dmg += e.n;
        break;
      }
      case "stadiumBonusDiscard": if (g.stadium) dmg += e.bonus; break;
      case "flipUntilTails": dmg += e.per; break; // expected ~1 extra heads
      case "excitedPunch":
        if (g.turnCount <= p.active.punchBonusUntilTurn) dmg += 60;
        break;
      // Emberloft (City 3)
      case "discardHandEnergyGate":
        if (p.hand.filter((c) => isBasicEnergyOf(c, e.energy)).length < e.n) return 0;
        break;
      case "moveBenchDamageToActive":
        dmg += Math.max(0, ...p.bench.map((b) => b.damage));
        break;
      case "scaleAllEnergyInPlay": {
        const opp = g.players[1 - pi] as PlayerState;
        dmg += e.per * [...allInPlay(p), ...allInPlay(opp)].reduce((s, x) => s + x.energy.length, 0);
        break;
      }
      case "minusPerSelfCounter":
        dmg = Math.max(0, dmg - e.per * Math.floor(p.active.damage / 10));
        break;
      case "bonusIfStatus": {
        const oppActive = (g.players[1 - pi] as PlayerState).active;
        if (oppActive?.statuses.includes(e.status)) dmg += e.n;
        break;
      }
      case "bonusIfSelfStatus":
        if (e.statuses.some((s) => p.active?.statuses.includes(s))) dmg += e.n;
        break;
      case "requiresStadium": if (!g.stadium) return 0; break;
      case "prizeCountGate":
        if (!e.counts.includes((g.players[1 - pi] as PlayerState).prizes.length)) return 0;
        break;
      default: break;
    }
  }
  if (dmg > 0 && defOf(p.active).type === "Fighting") {
    dmg += 30 * allInPlay(p).filter((x) => defOf(x).ability?.effect.kind === "powerfulASalt").length;
  }
  if (p.active.tool) dmg += cardDef(p.active.tool.cardId).toolEffect?.damageBonus ?? 0;
  // Ferocious Bellow debuff: attacks do less (before Weakness/Resistance).
  if (dmg > 0 && g.turnCount <= (p.active.attackDebuffUntilTurn ?? 0)) {
    dmg = Math.max(0, dmg - (p.active.attackDebuff ?? 0));
  }
  const target = (g.players[1 - pi] as PlayerState).active;
  // Damage counters placed by an effect (Powerful Hand, Nine-Tailed
  // Transfer) ignore Weakness/Resistance and Diamond Coat.
  const placesCounters = (attack.effects ?? []).some(
    (e) => e.kind === "countersPerHandCard" || e.kind === "moveBenchDamageToActive");
  if (target && !placesCounters && !attack.ignoreWeakResist && defOf(p.active).type && defOf(target).weakness === defOf(p.active).type) dmg *= 2;
  if (target && !placesCounters && !attack.ignoreWeakResist && !attack.ignoreResistance && defOf(p.active).type && defOf(target).resistance === defOf(p.active).type) dmg = Math.max(0, dmg - 30);
  const targetAbility = target ? defOf(target).ability?.effect : undefined;
  if (target && !attack.ignoreEffects && !placesCounters && targetAbility?.kind === "diamondCoat") dmg = Math.max(0, dmg - targetAbility.n);
  if (target && !attack.ignoreEffects && defOf(target).ability?.effect.kind === "preventExDamage" && defOf(p.active).prize >= 2) return 0;
  return dmg;
}

export function doAttack(g0: Game, pi: number, attackIndex: number, choice: Choice = {}): Game {
  const g = structuredClone(g0);
  const p = g.players[pi] as PlayerState;
  const attacker = p.active;
  if (!attacker) return g0;
  const attack = defOf(attacker).attacks[attackIndex];
  if (!attack || !attackUsable(g, pi, attack).ok) return g0;

  log(g, `${p.name}'s ${nameOf(attacker)} used ${attack.name}!`);

  if (g.turnCount <= attacker.inkLockUntilTurn) {
    const f1 = coin(); const f2 = coin();
    log(g, `Jet of Ink: coin flips ${f1 ? "heads" : "tails"}, ${f2 ? "heads" : "tails"}.`);
    if (!f1 || !f2) {
      log(g, "The attack doesn't happen!");
      endTurnFlow(g);
      return g;
    }
    log(g, "Both heads — the attack goes through.");
  }

  if (attacker.statuses.includes("Confused")) {
    if (!coin()) {
      log(g, `Coin flip: tails! ${nameOf(attacker)} hurt itself in confusion (30 damage).`);
      attacker.damage += 30;
      checkKOs(g);
      endTurnFlow(g);
      return g;
    }
    log(g, "Coin flip: heads! The attack goes through.");
  }

  let damage = attack.damage;
  let failed = false;
  const deferred: (() => void)[] = [];

  for (const e of attack.effects ?? []) {
    switch (e.kind) {
      case "coinBonus":
        for (let i = 0; i < e.flips; i++) {
          const heads = coin();
          log(g, `Coin flip: ${heads ? "heads" : "tails"}.`);
          if (heads) damage += e.perHeads;
        }
        break;
      case "coinFail":
        if (!coin()) { log(g, "Coin flip: tails — the attack failed."); failed = true; }
        break;
      case "coinRecoil":
        deferred.push(() => {
          if (!coin()) { attacker.damage += e.n; log(g, `Coin flip: tails — ${nameOf(attacker)} took ${e.n} recoil damage.`); }
          else log(g, "Coin flip: heads — no recoil.");
        });
        break;
      case "scaleEnergyInPlay": {
        const count = allInPlay(p).reduce((s, x) => s + x.energy.filter((en) => providedTypes(en).includes(e.energy)).length, 0);
        damage += e.per * count;
        log(g, `${count} ${e.energy} Energy in play → ${damage} damage.`);
        break;
      }
      case "scaleEnergyTypesInPlay": {
        const count = allInPlay(p).reduce((s, x) => s + x.energy.filter((en) => e.energies.some((t) => providedTypes(en).includes(t))).length, 0);
        damage += e.per * count;
        log(g, `${count} ${e.energies.join("/")} Energy in play → ${damage} damage.`);
        break;
      }
      case "bonusPerBench": damage += e.per * p.bench.length; break;
      case "bonusVsEx": {
        const oppActive = (g.players[1 - pi] as PlayerState).active;
        if (oppActive && defOf(oppActive).prize >= 2) {
          damage += e.n;
          log(g, `${nameOf(oppActive)} is a Pokémon ex — ${attack.name} does ${e.n} more damage (${damage} total before Weakness/Resistance).`);
        }
        break;
      }
      case "bonusPerActiveEnergy": {
        const oppActive = (g.players[1 - pi] as PlayerState).active;
        damage += e.per * (attacker.energy.length + (oppActive?.energy.length ?? 0));
        break;
      }
      case "scalePerNamedInPlay": {
        const count = allInPlay(p).filter((x) => e.names.includes(nameOf(x))).length;
        damage += e.per * count;
        log(g, `${count} ${e.names.join("/")} in play → ${damage} damage.`);
        break;
      }
      case "requiresAllyBench":
        if (!p.bench.some((x) => nameOf(x) === e.name)) {
          log(g, `No ${e.name} on the Bench — the attack does nothing.`);
          failed = true;
          damage = 0;
        }
        break;
      case "discardEnergyForDamage": {
        const sources = [...p.bench, attacker];
        const available = sources.reduce((s, x) => s + x.energy.filter((en) => providedTypes(en).includes(e.energy) && cardDef(en.cardId).sub === "Basic Energy").length, 0);
        const count = Math.max(0, Math.min(choice.count ?? available, available));
        let toDiscard = count;
        for (const src of sources) {
          for (let i = src.energy.length - 1; i >= 0 && toDiscard > 0; i--) {
            const en = src.energy[i] as Inst;
            if (providedTypes(en).includes(e.energy) && cardDef(en.cardId).sub === "Basic Energy") {
              src.energy.splice(i, 1);
              p.discard.push(en);
              toDiscard--;
            }
          }
        }
        damage += e.per * count;
        log(g, `Discarded ${count} ${e.energy} Energy → ${damage} damage.`);
        break;
      }
      case "discardSelfEnergyForDamage": {
        const available = attacker.energy.filter((en) => cardDef(en.cardId).sub === "Basic Energy").length;
        const count = Math.max(0, Math.min(choice.count ?? available, available));
        let toDiscard = count;
        for (let i = attacker.energy.length - 1; i >= 0 && toDiscard > 0; i--) {
          const en = attacker.energy[i] as Inst;
          if (cardDef(en.cardId).sub === "Basic Energy") {
            attacker.energy.splice(i, 1);
            p.discard.push(en);
            toDiscard--;
          }
        }
        damage += e.per * count;
        log(g, `Discarded ${count} Basic Energy → ${damage} damage.`);
        break;
      }
      case "returnEnergyForBonus": {
        // Ninja Spinner: optional bounce. choice.count 0 declines; the AI
        // and default both take the bonus (the Energy can be re-attached
        // or discarded for Mortal Shuriken next turn).
        if ((choice.count ?? 1) >= 1) {
          const ei = attacker.energy.findIndex((en) => providedTypes(en).includes(e.energy));
          if (ei >= 0) {
            const [energy] = attacker.energy.splice(ei, 1);
            if (energy) {
              p.hand.push(energy);
              damage += e.bonus;
              log(g, `${nameOf(attacker)} put a ${e.energy} Energy back into hand → ${damage} damage.`);
            }
          }
        }
        break;
      }
      case "bonusIfDamaged": {
        const oppActive = (g.players[1 - pi] as PlayerState).active;
        const armed = e.who === "self" ? attacker.damage > 0 : (oppActive?.damage ?? 0) > 0;
        if (armed) {
          damage += e.n;
          log(g, `${e.who === "self" ? nameOf(attacker) : oppActive ? nameOf(oppActive) : ""} already has damage counters — ${attack.name} does ${e.n} more damage (${damage} total before Weakness/Resistance).`);
        }
        break;
      }
      case "scalePerOpponentHand": {
        const n = (g.players[1 - pi] as PlayerState).hand.length;
        damage += e.per * n;
        log(g, `${n} card(s) in opponent's hand → ${damage} damage.`);
        break;
      }
      case "millTopForDamage": {
        const milled = p.deck.splice(0, Math.min(e.mill, p.deck.length));
        const hits = milled.filter((c) => isBasicEnergyOf(c, e.energy)).length;
        p.discard.push(...milled);
        damage += e.per * hits;
        log(g, `Discarded the top ${milled.length} cards — ${hits} Basic ${e.energy} Energy → ${damage} damage.`);
        break;
      }
      case "bonusPerSelfEnergy":
      case "scalePerSelfEnergy": {
        const count = attacker.energy.filter((en) => providedTypes(en).includes(e.energy)).length;
        damage += e.per * count;
        log(g, `${count} ${e.energy} Energy on ${nameOf(attacker)} → ${damage} damage.`);
        break;
      }
      case "riptide": {
        const inDiscard = p.discard.filter((c) => isBasicEnergyOf(c, e.energy));
        damage += e.per * inDiscard.length;
        p.discard = p.discard.filter((c) => !inDiscard.some((x) => x.uid === c.uid));
        p.deck = shuffle([...p.deck, ...inDiscard]);
        log(g, `${inDiscard.length} Basic ${e.energy} Energy in discard → ${damage} damage; shuffled them into the deck.`);
        break;
      }
      case "bonusIfEnergyInPlayAtLeast": {
        const count = allInPlay(p).reduce((sum, x) =>
          sum + x.energy.filter((en) => providedTypes(en).includes(e.energy)).length, 0);
        if (count >= e.count) {
          damage += e.bonus;
          log(g, `${count} ${e.energy} Energy in play — ${attack.name} does ${e.bonus} more damage (${damage} total before Weakness/Resistance).`);
        }
        break;
      }
      case "countersPerHandCard": {
        const counters = e.per * p.hand.length;
        deferred.push(() => {
          const oppActive = (g.players[1 - pi] as PlayerState).active;
          if (oppActive && counters > 0) {
            oppActive.damage += counters * 10;
            log(g, `Powerful Hand placed ${counters} damage counters on ${nameOf(oppActive)} (${remainingHp(oppActive)}/${maxHp(oppActive)} HP left).`);
          }
        });
        break;
      }
      case "scalePerBenchMegaEx": {
        const count = p.bench.filter((b) => defOf(b).prize === 3).length;
        damage += e.per * count;
        log(g, `${count} Mega Evolution Pokémon ex on the Bench → ${damage} damage.`);
        break;
      }
      case "discardSelfEnergyChoiceForDamage": {
        const available = attacker.energy.length;
        const count = Math.max(0, Math.min(choice.count ?? Math.min(e.max, available), e.max, available));
        const discarded = attacker.energy.splice(attacker.energy.length - count, count);
        p.discard.push(...discarded);
        damage += e.per * count;
        log(g, `Discarded ${count} Energy from ${nameOf(attacker)} → ${damage} damage.`);
        break;
      }
      case "discardHandEnergyForBonus": {
        const energyInHand = p.hand.filter((c) => cardDef(c.cardId).category === "Energy");
        const count = Math.max(0, Math.min(choice.count ?? Math.min(e.max, energyInHand.length), e.max, energyInHand.length));
        let toDiscard = count;
        for (let i = p.hand.length - 1; i >= 0 && toDiscard > 0; i--) {
          const c = p.hand[i] as Inst;
          if (cardDef(c.cardId).category === "Energy") {
            p.hand.splice(i, 1);
            p.discard.push(c);
            toDiscard--;
          }
        }
        damage += e.per * count;
        if (count > 0) log(g, `Discarded ${count} Energy from hand → ${damage} damage.`);
        break;
      }
      case "bonusPerDefendingEnergy": {
        const oppActive = (g.players[1 - pi] as PlayerState).active;
        damage += e.per * (oppActive?.energy.length ?? 0);
        break;
      }
      case "exactHandGate":
        if (p.hand.length !== e.n) {
          log(g, `${p.name} has ${p.hand.length} card(s) in hand, not exactly ${e.n} — the attack does nothing.`);
          failed = true;
          damage = 0;
        }
        break;
      case "discardCountGate": {
        const count = p.discard.filter((c) => isBasicEnergyOf(c, e.energy)).length;
        if (count < e.count) {
          log(g, `Only ${count} Basic ${e.energy} Energy in the discard pile (needs ${e.count}) — the attack does nothing.`);
          failed = true;
          damage = 0;
        }
        break;
      }
      case "bonusVsStage2": {
        const oppActive = (g.players[1 - pi] as PlayerState).active;
        if (oppActive && defOf(oppActive).sub === "Stage 2") {
          damage += e.n;
          log(g, `${nameOf(oppActive)} is a Stage 2 Pokémon — ${attack.name} does ${e.n} more damage (${damage} total before Weakness/Resistance).`);
        }
        break;
      }
      case "stadiumBonusDiscard":
        if (g.stadium) {
          damage += e.bonus;
          log(g, `A Stadium is in play — ${attack.name} does ${e.bonus} more damage (${damage} total before Weakness/Resistance).`);
          deferred.push(() => {
            if (g.stadium) {
              const owner = g.players[g.stadium.owner] as PlayerState;
              owner.discard.push(g.stadium.inst);
              log(g, `${cardDef(g.stadium.inst.cardId).name} was discarded.`);
              g.stadium = null;
            }
          });
        }
        break;
      case "flipUntilTails": {
        let heads = 0;
        while (coin()) { heads++; log(g, "Coin flip: heads!"); if (heads >= 10) break; }
        log(g, "Coin flip: tails.");
        damage += e.per * heads;
        if (heads > 0) log(g, `${heads} heads → ${damage} damage.`);
        break;
      }
      case "excitedPunch":
        if (g.turnCount <= attacker.punchBonusUntilTurn) {
          damage += 60;
          log(g, `Excited Punch is fired up — 60 more damage (${damage} total before Weakness/Resistance).`);
        }
        attacker.punchBonusUntilTurn = g.turnCount + 2;
        break;
      case "preventNextTurnIfKO":
        // Resolved after damage: if the Defending Pokémon was KO'd by
        // this attack, shield the attacker through opponent's turn.
        deferred.push(() => {
          const oppActive = (g.players[1 - pi] as PlayerState).active;
          if (oppActive && oppActive.damage >= maxHp(oppActive)) {
            attacker.shield = 999;
            attacker.shieldUntilTurn = g.turnCount + 1;
            log(g, `Knock Out! ${nameOf(attacker)} will prevent damage and effects next turn.`);
          }
        });
        break;
      // Emberloft (City 3)
      case "discardHandEnergyGate": {
        const inHand = p.hand.filter((c) => isBasicEnergyOf(c, e.energy));
        if (inHand.length < e.n) {
          log(g, `${p.name} has only ${inHand.length} Basic ${e.energy} Energy in hand (needs ${e.n}) — the attack does nothing.`);
          failed = true;
          damage = 0;
        } else {
          let toDiscard = e.n;
          for (let i = p.hand.length - 1; i >= 0 && toDiscard > 0; i--) {
            const c = p.hand[i] as Inst;
            if (isBasicEnergyOf(c, e.energy)) {
              p.hand.splice(i, 1);
              p.discard.push(c);
              toDiscard--;
            }
          }
          log(g, `Discarded ${e.n} Basic ${e.energy} Energy from hand.`);
        }
        break;
      }
      case "scaleAllEnergyInPlay": {
        const opp = g.players[1 - pi] as PlayerState;
        const count = [...allInPlay(p), ...allInPlay(opp)].reduce((s, x) => s + x.energy.length, 0);
        damage += e.per * count;
        log(g, `${count} Energy attached to all Pokémon → ${damage} damage.`);
        break;
      }
      case "minusPerSelfCounter": {
        const counters = Math.floor(attacker.damage / 10);
        if (counters > 0) {
          damage = Math.max(0, damage - e.per * counters);
          log(g, `${counters} damage counter(s) on ${nameOf(attacker)} → ${damage} damage.`);
        }
        break;
      }
      case "bonusIfStatus": {
        const oppActive = (g.players[1 - pi] as PlayerState).active;
        if (oppActive?.statuses.includes(e.status)) {
          damage += e.n;
          log(g, `${nameOf(oppActive)} is ${e.status} — ${attack.name} does ${e.n} more damage (${damage} total before Weakness/Resistance).`);
        }
        break;
      }
      case "bonusIfSelfStatus":
        if (e.statuses.some((s) => attacker.statuses.includes(s))) {
          damage += e.n;
          log(g, `${nameOf(attacker)} is ${e.statuses.filter((s) => attacker.statuses.includes(s)).join("/")} — ${attack.name} does ${e.n} more damage (${damage} total before Weakness/Resistance).`);
        }
        break;
      case "discardOpponentTools": {
        // Pluck: before damage.
        const opp = g.players[1 - pi] as PlayerState;
        if (opp.active?.tool) {
          log(g, `${attack.name} discarded ${cardDef(opp.active.tool.cardId).name} from ${nameOf(opp.active)}!`);
          opp.discard.push(opp.active.tool);
          opp.active.tool = null;
        }
        break;
      }
      case "requiresStadium":
        if (!g.stadium) {
          log(g, "No Stadium in play — the attack does nothing.");
          failed = true;
          damage = 0;
        }
        break;
      case "prizeCountGate": {
        const left = (g.players[1 - pi] as PlayerState).prizes.length;
        if (!e.counts.includes(left)) {
          log(g, `Opponent has ${left} Prize card(s) remaining (needs exactly ${e.counts.join(" or ")}) — the attack does nothing.`);
          failed = true;
          damage = 0;
        }
        break;
      }
      default:
        deferred.push(() => applyAttackEffect(g, pi, attacker, attack, e, choice));
        break;
    }
  }

  if (!failed) {
    if (damage > 0 && defOf(attacker).type === "Fighting") {
      const aura = 30 * allInPlay(p).filter((x) => defOf(x).ability?.effect.kind === "powerfulASalt").length;
      if (aura > 0) { damage += aura; log(g, `Powerful a-Salt added ${aura} damage (${damage} total before Weakness/Resistance).`); }
    }
    if (attacker.tool && damage > 0) damage += cardDef(attacker.tool.cardId).toolEffect?.damageBonus ?? 0;
    // Ferocious Bellow debuff (before Weakness/Resistance). Applies to
    // the attack's main damage; Bench-damage effects are not reduced.
    if (damage > 0 && g.turnCount <= (attacker.attackDebuffUntilTurn ?? 0) && (attacker.attackDebuff ?? 0) > 0) {
      damage = Math.max(0, damage - (attacker.attackDebuff ?? 0));
      log(g, `${nameOf(attacker)}'s attacks do ${attacker.attackDebuff} less damage — ${damage} total before Weakness/Resistance.`);
    }
    damageActive(g, pi, damage, defOf(attacker).type, attacker, attack.ignoreWeakResist, attack.ignoreEffects, attack.ignoreResistance);
    for (const fn of deferred) fn();
    // Gushing Pump clarity: it boosts Bench damage an attack already
    // does; it does not grant splash. Say so when a Water attack with
    // Blastoise in play has no Bench damage to boost, so the player
    // doesn't read the Ability as broken.
    const benchKinds = ["benchDamage", "eachBenchDamage", "damageAnyOpponent", "damageTwoOpponent"];
    if (defOf(attacker).type === "Water" && hasAbilityKind(p, "gushingPump") &&
        !(attack.effects ?? []).some((e) => benchKinds.includes(e.kind))) {
      log(g, `Gushing Pump: ${attack.name} does no Bench damage, so there's no Bench damage to boost — the +30 only applies to attacks that already damage the Bench.`);
    }
  }
  checkKOs(g, { byAttackFrom: pi, attackerPrize: defOf(attacker).prize });
  endTurnFlow(g);
  return g;
}

function applyAttackEffect(g: Game, pi: number, attacker: InPlay, attack: Attack, e: NonNullable<Attack["effects"]>[number], choice: Choice) {
  const p = g.players[pi] as PlayerState;
  const opp = g.players[1 - pi] as PlayerState;
  switch (e.kind) {
    case "draw": drawCards(g, pi, e.n); break;
    case "healSelf":
      attacker.damage = Math.max(0, attacker.damage - e.n);
      log(g, `${nameOf(attacker)} healed ${e.n} damage.`);
      break;
    case "cureSelf":
      if (attacker.statuses.length > 0) {
        attacker.statuses = [];
        log(g, `${nameOf(attacker)} recovered from all Special Conditions.`);
      }
      break;
    case "benchDamage": {
      const target = (choice.targetUid ? opp.bench.find((b) => b.uid === choice.targetUid) : undefined) ??
        [...opp.bench].sort((a, b) => remainingHp(a) - remainingHp(b))[0];
      if (target) damageBench(g, 1 - pi, target, e.n, attacker);
      break;
    }
    case "eachBenchDamage":
      for (const b of [...opp.bench]) damageBench(g, 1 - pi, b, e.n, attacker);
      break;
    case "damageAnyOpponent": {
      const target = (choice.targetUid ? findInPlay(opp, choice.targetUid) : undefined) ?? opp.active ?? undefined;
      if (target) damageAny(g, pi, target, e.n, attacker, e.applyWeakResist);
      break;
    }
    case "damageTwoOpponent": {
      const picked: InPlay[] = [];
      for (const u of [choice.targetUid, choice.secondaryUid]) {
        const t = u ? findInPlay(opp, u) : undefined;
        if (t && !picked.some((x) => x.uid === t.uid)) picked.push(t);
      }
      const rest = allInPlay(opp)
        .filter((x) => !picked.some((y) => y.uid === x.uid))
        .sort((a, b) => remainingHp(a) - remainingHp(b));
      while (picked.length < 2 && rest.length > 0) picked.push(rest.shift() as InPlay);
      for (const t of picked) damageAny(g, pi, t, e.n, attacker);
      break;
    }
    case "countersActive":
      if (opp.active) {
        opp.active.damage += e.n * 10;
        log(g, `Put ${e.n} damage counters on ${nameOf(opp.active)} (${remainingHp(opp.active)}/${maxHp(opp.active)} HP left).`);
      }
      break;
    case "countersBench": {
      const target = (choice.targetUid ? opp.bench.find((b) => b.uid === choice.targetUid) : undefined) ??
        [...opp.bench].sort((a, b) => remainingHp(a) - remainingHp(b))[0];
      if (target) {
        target.damage += e.n * 10;
        log(g, `Put ${e.n} damage counters on Benched ${nameOf(target)} (${remainingHp(target)}/${maxHp(target)} HP left).`);
      }
      break;
    }
    case "damageEachNamedOwn":
      for (const x of allInPlay(p).filter((y) => e.names.includes(nameOf(y)))) {
        x.damage += e.n;
        log(g, `${nameOf(x)} took ${e.n} damage from the explosion (${remainingHp(x)}/${maxHp(x)} HP left).`);
      }
      break;
    case "status":
      if (opp.active) applyStatus(g, 1 - pi, opp.active, e.status);
      break;
    case "statusSelf":
      applyStatus(g, pi, attacker, e.status);
      break;
    case "statusCoin":
      if (coin()) { log(g, "Coin flip: heads!"); if (opp.active) applyStatus(g, 1 - pi, opp.active, e.status); }
      else log(g, "Coin flip: tails.");
      break;
    case "discardEnergySelf": {
      const n = Math.min(e.n, attacker.energy.length);
      const discarded = attacker.energy.splice(attacker.energy.length - n, n);
      p.discard.push(...discarded);
      if (n > 0) log(g, `${nameOf(attacker)} discarded ${n} Energy.`);
      break;
    }
    case "discardEnergyOpponent":
      if (opp.active && opp.active.energy.length > 0) {
        const [discarded] = opp.active.energy.splice(opp.active.energy.length - 1, 1);
        if (discarded) { opp.discard.push(discarded); log(g, `${nameOf(opp.active)} lost an Energy.`); }
      }
      break;
    case "attachFromDiscardBench": {
      let attached = 0;
      // Spread one per Benched Pokémon first, then stack the rest on the first.
      for (const b of p.bench) {
        if (attached >= e.n) break;
        const idx = p.discard.findIndex((c) => isBasicEnergyOf(c, e.energy));
        if (idx < 0) break;
        const [energy] = p.discard.splice(idx, 1);
        if (energy) { b.energy.push(energy); attached++; log(g, `Attached ${e.energy} Energy to ${nameOf(b)}.`); }
      }
      while (attached < e.n && p.bench.length > 0) {
        const idx = p.discard.findIndex((c) => isBasicEnergyOf(c, e.energy));
        if (idx < 0) break;
        const [energy] = p.discard.splice(idx, 1);
        const first = p.bench[0] as InPlay;
        if (energy) { first.energy.push(energy); attached++; log(g, `Attached ${e.energy} Energy to ${nameOf(first)}.`); }
      }
      break;
    }
    case "attachFromDiscardSelf": {
      for (let i = 0; i < e.n; i++) {
        const idx = p.discard.findIndex((c) => isBasicEnergyOf(c, e.energy));
        if (idx < 0) break;
        const [energy] = p.discard.splice(idx, 1);
        if (energy) { attacker.energy.push(energy); log(g, `Attached ${e.energy} Energy to ${nameOf(attacker)}.`); }
      }
      break;
    }
    case "attachFromDeckEachBench":
      for (const b of p.bench) {
        const idx = p.deck.findIndex((c) => isBasicEnergyOf(c, e.energy));
        if (idx < 0) break;
        const [energy] = p.deck.splice(idx, 1);
        if (energy) { b.energy.push(energy); log(g, `Attached ${e.energy} Energy from the deck to ${nameOf(b)}.`); }
      }
      p.deck = shuffle(p.deck);
      break;
    case "cannotUseNextTurn":
      attacker.cooldownAttack = attack.name;
      attacker.cooldownUntilTurn = g.turnCount + 2;
      break;
    case "cannotAttackNextTurn":
      attacker.cooldownAttack = "*";
      attacker.cooldownUntilTurn = g.turnCount + 2;
      break;
    case "recoil":
      if (e.n > 0) { attacker.damage += e.n; log(g, `${nameOf(attacker)} took ${e.n} recoil damage.`); }
      break;
    case "switchSelf": {
      const target = choice.secondaryUid ?? choice.targetUid ??
        [...p.bench].sort((a, b) => basicScore(defOf(b).id) - basicScore(defOf(a).id))[0]?.uid;
      if (target && p.active?.uid === attacker.uid) {
        switchActive(g, pi, target);
        log(g, `${p.name} switched to ${p.active ? nameOf(p.active) : ""}.`);
      }
      break;
    }
    case "gust": {
      const target = choice.targetUid ?? opp.bench[0]?.uid;
      if (target) { switchActive(g, 1 - pi, target); log(g, `${opp.name}'s ${opp.active ? nameOf(opp.active) : ""} was dragged Active!`); }
      break;
    }
    case "shieldNextTurn":
      attacker.shield = Math.max(attacker.shield, e.n);
      attacker.shieldUntilTurn = g.turnCount + 1;
      break;
    case "preventNextTurn":
      if (coin()) {
        log(g, `Coin flip: heads! ${nameOf(attacker)} will prevent damage next turn.`);
        attacker.shield = 999;
        attacker.shieldUntilTurn = g.turnCount + 1;
      } else log(g, "Coin flip: tails.");
      break;
    case "searchEnergyToHand": {
      // Gather Strength: player picks up to 2 Basic Energy (revealed);
      // the AI takes the first ones it finds.
      let found = 0;
      if (choice.cardIds !== undefined) {
        for (const cid of choice.cardIds.slice(0, e.n)) {
          if (searchDeck(g, pi, (d) => d.sub === "Basic Energy", { cardId: cid }, "hand", true)) found++;
        }
      } else {
        for (let i = 0; i < e.n; i++) {
          if (searchDeck(g, pi, (d) => d.sub === "Basic Energy", {}, "hand", true)) found++;
        }
      }
      if (found === 0) log(g, `${p.name} searched their deck and took no card.`);
      break;
    }
    case "searchAnyCard": {
      const n = e.n ?? 1;
      if (choice.cardId === "__skip") {
        // Optional search declined before looking (Shinobi Blade).
      } else if (choice.cardId === SEARCH_FAIL) {
        searchDeck(g, pi, () => true, choice, "hand");
      } else if (choice.cardIds !== undefined) {
        let found = 0;
        for (const cid of choice.cardIds.slice(0, n)) {
          if (searchDeck(g, pi, () => true, { cardId: cid }, "hand")) found++;
        }
        if (found === 0) log(g, `${p.name} searched their deck and took no card.`);
      } else if (choice.cardId) {
        searchDeck(g, pi, () => true, choice, "hand");
        for (let i = 1; i < n; i++) {
          const pick = aiBestSearchPick(g, pi, () => true);
          if (!pick || !searchDeck(g, pi, () => true, { cardId: pick }, "hand")) break;
        }
      } else {
        for (let i = 0; i < n; i++) {
          const pick = aiBestSearchPick(g, pi, () => true);
          if (!pick || !searchDeck(g, pi, () => true, { cardId: pick }, "hand")) break;
        }
      }
      break;
    }
    case "searchPokemonToHand": {
      const isPokemon = (d: CardDef) =>
        d.category === "Pokemon" && (!e.resistance || d.resistance === e.resistance);
      const wanted = (choice.cardIds ?? []).slice(0, e.n);
      let found = 0;
      for (const cid of wanted) {
        // Summoning Jutsu says "reveal them".
        if (searchDeck(g, pi, isPokemon, { cardId: cid }, "hand", true)) found++;
      }
      // AI / no explicit picks: take the most useful Pokémon available.
      // An explicit (possibly short) pick list from the player is respected.
      while (choice.cardIds === undefined && found < e.n && p.deck.some((c) => isPokemon(cardDef(c.cardId)))) {
        const pick = aiBestSearchPick(g, pi, isPokemon);
        if (!searchDeck(g, pi, isPokemon, { cardId: pick }, "hand", true)) break;
        found++;
      }
      if (found === 0) log(g, `${p.name} searched their deck and took no card.`);
      break;
    }
    case "returnSelfToHand": {
      if (p.active?.uid === attacker.uid && attacker.damage < maxHp(attacker)) {
        p.active = null;
        p.hand.push(...attacker.stack, ...attacker.energy, ...(attacker.tool ? [attacker.tool] : []));
        log(g, `${nameOf(attacker)} and all attached cards went back into ${p.name}'s hand.`);
        if (p.bench.length === 0) {
          endGame(g, 1 - pi, `${p.name} has no Pokémon left in play.`);
        } else if (!g.promoteQueue.includes(pi)) {
          g.promoteQueue.push(pi);
        }
      }
      break;
    }
    case "searchBenchBasics": {
      // Call for Family: the player CHOOSES up to 2 Basics from their
      // deck (choice.cardIds, possibly fewer — respected exactly, then
      // the deck shuffles). The AI takes its best Basics.
      const pred = (d: CardDef) => d.category === "Pokemon" && d.sub === "Basic" && (!e.name || d.name === e.name);
      let found = 0;
      if (choice.cardIds !== undefined) {
        for (const cid of choice.cardIds.slice(0, e.n)) {
          if (p.bench.length >= 5) break;
          if (searchDeck(g, pi, pred, { cardId: cid }, "bench")) found++;
        }
      } else {
        while (found < e.n && p.bench.length < 5) {
          const pick = aiBestSearchPick(g, pi, pred);
          if (!pick || !searchDeck(g, pi, pred, { cardId: pick }, "bench")) break;
          found++;
        }
      }
      if (found === 0) log(g, `${attack.name} found no Basic Pokémon to Bench.`);
      break;
    }
    case "attachGrassHealBench": {
      const idx = p.hand.findIndex((c) => isBasicEnergyOf(c, "Grass"));
      const target = (choice.targetUid ? p.bench.find((b) => b.uid === choice.targetUid) : undefined) ??
        [...p.bench].sort((a, b) => b.damage - a.damage)[0];
      if (idx >= 0 && target) {
        const [energy] = p.hand.splice(idx, 1);
        if (energy) {
          target.energy.push(energy);
          target.damage = 0;
          log(g, `Leaflet Blessings attached Grass Energy to ${nameOf(target)} and healed all its damage.`);
        }
      }
      break;
    }
    case "attachEnergyHealSelf": {
      const idx = p.hand.findIndex((c) => cardDef(c.cardId).category === "Energy");
      if (idx >= 0) {
        const [energy] = p.hand.splice(idx, 1);
        if (energy) {
          attacker.energy.push(energy);
          attacker.damage = Math.max(0, attacker.damage - e.n);
          log(g, `${nameOf(attacker)} attached ${cardDef(energy.cardId).name} and healed ${e.n} damage.`);
        }
      }
      break;
    }
    case "returnEnergyToHand": {
      let moved = 0;
      for (let i = attacker.energy.length - 1; i >= 0 && moved < e.n; i--) {
        const en = attacker.energy[i] as Inst;
        if (providedTypes(en).includes(e.energy)) {
          attacker.energy.splice(i, 1);
          p.hand.push(en);
          moved++;
        }
      }
      if (moved > 0) log(g, `${nameOf(attacker)} put ${moved} ${e.energy} Energy back into ${p.name}'s hand.`);
      break;
    }
    case "moveEnergySelfToBench": {
      const target = (choice.secondaryUid ? p.bench.find((b) => b.uid === choice.secondaryUid) : undefined) ?? p.bench[0];
      const energy = attacker.energy[attacker.energy.length - 1];
      if (target && energy) {
        attacker.energy.pop();
        target.energy.push(energy);
        log(g, `Moved an Energy from ${nameOf(attacker)} to ${nameOf(target)}.`);
      }
      break;
    }
    case "coinDiscardOpponentEnergy":
      if (coin()) {
        log(g, "Coin flip: heads!");
        if (opp.active && opp.active.energy.length > 0) {
          const [discarded] = opp.active.energy.splice(opp.active.energy.length - 1, 1);
          if (discarded) { opp.discard.push(discarded); log(g, `${nameOf(opp.active)} lost an Energy.`); }
        }
      } else log(g, "Coin flip: tails.");
      break;
    case "attackLockCoin":
      if (opp.active) {
        opp.active.inkLockUntilTurn = g.turnCount + 1;
        log(g, `${nameOf(opp.active)} is inked — it must flip 2 heads to attack next turn.`);
      }
      break;
    case "cantRetreatNextTurn":
      if (opp.active) {
        opp.active.cantRetreatUntilTurn = g.turnCount + 1;
        log(g, `${nameOf(opp.active)} can't retreat next turn.`);
      }
      break;
    case "drawUntil":
      if (p.hand.length < e.n) drawCards(g, pi, e.n - p.hand.length);
      break;
    case "countersAnyOpponent": {
      const target = (choice.targetUid ? findInPlay(opp, choice.targetUid) : undefined) ??
        [...allInPlay(opp)].sort((a, b) => remainingHp(a) - remainingHp(b))[0];
      if (target) {
        target.damage += e.n * 10;
        log(g, `Put ${e.n} damage counter(s) on ${nameOf(target)} (${remainingHp(target)}/${maxHp(target)} HP left).`);
      }
      break;
    }
    case "damageEachOpponent":
      for (const t of [...allInPlay(opp)]) {
        if (opp.active?.uid === t.uid) damageActive(g, pi, e.n, undefined, attacker, true);
        else damageBench(g, 1 - pi, t, e.n, attacker);
      }
      break;
    case "shuffleHandDrawSelf":
      p.deck = shuffle([...p.deck, ...p.hand]);
      p.hand = [];
      drawCards(g, pi, e.n);
      break;
    case "nullifyingZero":
      for (const t of [...allInPlay(opp)]) {
        if (coin()) {
          log(g, `Coin flip for ${nameOf(t)}: heads!`);
          if (opp.active?.uid === t.uid) damageActive(g, pi, e.n, undefined, attacker, true);
          else damageBench(g, 1 - pi, t, e.n, attacker);
        } else {
          log(g, `Coin flip for ${nameOf(t)}: tails.`);
        }
      }
      break;
    case "takePrize":
      takePrizes(g, pi, 1);
      break;
    case "discardStadium":
      if (g.stadium && g.stadium.owner !== pi) {
        const owner = g.players[g.stadium.owner] as PlayerState;
        owner.discard.push(g.stadium.inst);
        log(g, `${cardDef(g.stadium.inst.cardId).name} was discarded.`);
        g.stadium = null;
      }
      break;
    // Emberloft (City 3)
    case "moveBenchDamageToActive": {
      const source = (choice.targetUid ? p.bench.find((b) => b.uid === choice.targetUid) : undefined) ??
        [...p.bench].sort((a, b) => b.damage - a.damage)[0];
      if (source && opp.active && source.damage > 0) {
        const moved = source.damage;
        source.damage = 0;
        opp.active.damage += moved;
        log(g, `Nine-Tailed Transfer moved ${moved / 10} damage counter(s) from ${nameOf(source)} to ${nameOf(opp.active)} (${remainingHp(opp.active)}/${maxHp(opp.active)} HP left).`);
      } else if (source) {
        log(g, `${nameOf(source)} has no damage counters to move.`);
      }
      break;
    }
    case "attackDebuffNextTurn":
      if (opp.active) {
        opp.active.attackDebuff = Math.max(opp.active.attackDebuff ?? 0, e.n);
        opp.active.attackDebuffUntilTurn = g.turnCount + 1;
        log(g, `${nameOf(opp.active)}'s attacks will do ${e.n} less damage next turn.`);
      }
      break;
    case "healAllOwn":
      for (const x of allInPlay(p)) {
        if (x.damage > 0) {
          x.damage = Math.max(0, x.damage - e.n);
          log(g, `${nameOf(x)} healed ${e.n} damage.`);
        }
      }
      break;
    default:
      break;
  }
}

export function endTurn(g0: Game, pi: number): Game {
  const g = structuredClone(g0);
  if (g.phase !== "main" || g.turn !== pi) return g0;
  log(g, `${(g.players[pi] as PlayerState).name} ended their turn.`);
  endTurnFlow(g);
  return g;
}

function endTurnFlow(g: Game) {
  if (g.phase === "over") return;
  if (g.promoteQueue.length > 0) {
    g.phase = "promote";
    g.afterPromote = "endTurn";
    return;
  }
  finishEndTurn(g);
}

function finishEndTurn(g: Game) {
  // Pokémon Checkup: Poison, Burn, Sleep, Paralysis for both Actives.
  for (let pi = 0; pi < 2; pi++) {
    const p = g.players[pi] as PlayerState;
    const a = p.active;
    if (!a) continue;
    if (a.statuses.includes("Poisoned")) {
      a.damage += 10;
      log(g, `${nameOf(a)} took 10 Poison damage.`);
    }
    if (a.statuses.includes("Burned")) {
      a.damage += 20;
      log(g, `${nameOf(a)} took 20 Burn damage.`);
      if (coin()) {
        a.statuses = a.statuses.filter((s) => s !== "Burned");
        log(g, `Coin flip: heads — ${nameOf(a)} recovered from Burn.`);
      } else log(g, `Coin flip: tails — ${nameOf(a)} is still Burned.`);
    }
    if (a.statuses.includes("Asleep")) {
      if (coin()) {
        a.statuses = a.statuses.filter((s) => s !== "Asleep");
        log(g, `Coin flip: heads — ${nameOf(a)} woke up!`);
      } else log(g, `Coin flip: tails — ${nameOf(a)} is still Asleep.`);
    }
    if (a.statuses.includes("Paralyzed") && pi === g.turn && (a.statusTurn.Paralyzed ?? 0) < g.turnCount) {
      a.statuses = a.statuses.filter((s) => s !== "Paralyzed");
      log(g, `${nameOf(a)} recovered from Paralysis.`);
    }
  }
  checkKOs(g);
  if (g.phase === "over") return;
  // Snapshot KOs for Flip the Script before the turn changes hands.
  g.kosLastTurn = [...g.kosThisTurn] as [boolean, boolean];
  g.kosThisTurn = [false, false];
  g.turn = 1 - g.turn;
  g.turnCount++;
  if (g.promoteQueue.length > 0) {
    g.phase = "promote";
    g.afterPromote = "main";
    startTurn(g);
    return;
  }
  g.phase = "main";
  startTurn(g);
}

// ---------- AI ----------
function aiBestSearchPick(g: Game, pi: number, predicate: (d: CardDef) => boolean): string | undefined {
  const p = g.players[pi] as PlayerState;
  const options = [...new Set(p.deck.filter((c) => predicate(cardDef(c.cardId))).map((c) => c.cardId))];
  if (options.length === 0) return undefined;
  const inPlayNames = allInPlay(p).map(nameOf);
  const score = (id: string) => {
    const d = cardDef(id);
    let s = cardValue(id);
    if (d.evolvesFrom && inPlayNames.includes(d.evolvesFrom)) s += 80;
    if (d.category === "Pokemon" && d.sub === "Basic" && p.bench.length < 3) s += 25;
    if (p.hand.some((c) => c.cardId === id)) s -= 15;
    return s;
  };
  return options.sort((a, b) => score(b) - score(a))[0];
}

function aiChoiceForTrainer(g: Game, pi: number, def: CardDef): Choice {
  const p = g.players[pi] as PlayerState;
  const opp = g.players[1 - pi] as PlayerState;
  const e = def.trainerEffect;
  if (def.sub === "Tool") {
    const target = [...allInPlay(p)].sort((a, b) => (defOf(b).prize - defOf(a).prize) || (maxHp(b) - maxHp(a)))[0];
    return { targetUid: target?.uid };
  }
  if (!e) return {};
  switch (e.kind) {
    case "gust": case "gustAndSwitch": {
      const target = [...opp.bench].sort((a, b) => remainingHp(a) - remainingHp(b))[0];
      const own = [...p.bench].sort((a, b) => remainingHp(b) - remainingHp(a))[0];
      return { targetUid: target?.uid, secondaryUid: own?.uid };
    }
    case "switchOwn": {
      const target = [...p.bench].sort((a, b) => remainingHp(b) - remainingHp(a))[0];
      return { targetUid: target?.uid };
    }
    case "healPokemon": case "healAndCure": {
      const target = [...allInPlay(p)].sort((a, b) => (b.damage + b.statuses.length * 20) - (a.damage + a.statuses.length * 20))[0];
      return { targetUid: target?.uid };
    }
    case "searchPokemon": {
      const pred = searchPokemonPredicate(e.filter);
      const discardUids = [...p.hand]
        .filter((c) => c.cardId !== def.id)
        .sort((a, b) => cardValue(a.cardId) - cardValue(b.cardId))
        .slice(0, "discardCost" in e ? (e.discardCost ?? 0) : 0)
        .map((c) => c.uid);
      return { cardId: aiBestSearchPick(g, pi, pred), discardUids };
    }
    case "searchItemOrTool":
      return { cardId: aiBestSearchPick(g, pi, (d) => d.category === "Trainer" && (d.sub === "Item" || d.sub === "Tool")) };
    case "searchBasicsBench": {
      const pred = (d: CardDef) => d.category === "Pokemon" && d.sub === "Basic" && (d.hp ?? 0) <= e.maxHp;
      const picks: string[] = [];
      const pool = [...p.deck];
      while (picks.length < e.n && p.bench.length + picks.length < 5) {
        const options = [...new Set(pool.filter((c) => pred(cardDef(c.cardId))).map((c) => c.cardId))];
        if (options.length === 0) break;
        const best = options.sort((a, b) => cardValue(b) - cardValue(a))[0] as string;
        picks.push(best);
        const i = pool.findIndex((c) => c.cardId === best);
        if (i >= 0) pool.splice(i, 1);
      }
      return { cardIds: picks };
    }
    case "recoverFromDiscard": {
      const eligible = p.discard.filter((c) => cardDef(c.cardId).category === "Pokemon" || cardDef(c.cardId).sub === "Basic Energy")
        .sort((a, b) => cardValue(b.cardId) - cardValue(a.cardId));
      return { recoverUids: eligible.slice(0, e.n).map((c) => c.uid) };
    }
    case "energyFromDiscard": {
      const eligible = p.discard.filter((c) => cardDef(c.cardId).sub === "Basic Energy");
      return { recoverUids: eligible.slice(0, e.n).map((c) => c.uid) };
    }
    case "searchEnergy": {
      const discardUids = [...p.hand]
        .filter((c) => c.cardId !== def.id)
        .sort((a, b) => cardValue(a.cardId) - cardValue(b.cardId))
        .slice(0, e.discardCost ?? 0).map((c) => c.uid);
      const energies = p.deck.filter((c) => cardDef(c.cardId).sub === "Basic Energy")
        .slice(0, e.n).map((c) => c.cardId);
      return { discardUids, cardIds: energies };
    }
    case "rareCandy": {
      const t = rareCandyTargets(g, pi)[0];
      return t ? { targetUid: t.basic.uid, secondaryUid: t.stage2.uid } : {};
    }
    case "wallysCompassion": {
      const target = allInPlay(p).filter((x) => defOf(x).prize === 3)
        .sort((a, b) => b.damage - a.damage)[0];
      return { targetUid: target?.uid };
    }
    case "switchOwnDrawUntil": {
      const target = [...p.bench].sort((a, b) =>
        (defOf(b).prize - defOf(a).prize) || (b.energy.length - a.energy.length))[0];
      return { targetUid: target?.uid };
    }
    case "greatHaulNet":
      return {}; // engine auto-picks best Water Pokémon + Energy
    default:
      return {};
  }
}

function aiWantsTrainer(g: Game, pi: number, def: CardDef): boolean {
  const p = g.players[pi] as PlayerState;
  const opp = g.players[1 - pi] as PlayerState;
  const skill = g.aiSkill;
  if (def.sub === "Tool") return allInPlay(p).some((x) => !x.tool);
  if (def.sub === "Stadium") return !g.stadium || g.stadium.inst.cardId !== def.id;
  const e = def.trainerEffect;
  if (!e) return false;
  switch (e.kind) {
    case "discardHandDraw": return p.hand.length <= 5;
    case "shuffleHandDraw": return p.hand.length <= 4;
    case "shuffleHandDrawPrizes": return p.hand.length <= 3 || opp.hand.length >= 8;
    case "gust": case "gustAndSwitch": {
      if (opp.bench.length === 0) return false;
      if (skill < 2) return opp.bench.some((b) => remainingHp(b) <= 130);
      return opp.bench.some((b) => remainingHp(b) < (opp.active ? remainingHp(opp.active) : 999));
    }
    case "searchPokemon": {
      if (e.to === "bench" && p.bench.length >= 5) return false;
      const pred = searchPokemonPredicate(e.filter);
      if (!p.deck.some((c) => pred(cardDef(c.cardId)))) return false;
      if (("discardCost" in e ? (e.discardCost ?? 0) : 0) > 0 && p.hand.length <= 3) return false;
      return true;
    }
    case "searchBasicsBench":
      return p.bench.length < 5 && p.deck.some((c) => isBasic(c.cardId) && (cardDef(c.cardId).hp ?? 0) <= e.maxHp);
    case "searchItemOrTool": return true;
    case "rareCandy": return rareCandyTargets(g, pi).length > 0;
    case "switchOwn":
      return !!p.active && p.bench.length > 0 &&
        (p.active.statuses.includes("Asleep") || p.active.statuses.includes("Paralyzed") ||
          remainingHp(p.active) <= 40);
    case "healPokemon": return allInPlay(p).some((x) => x.damage >= 30);
    case "healAndCure": return allInPlay(p).some((x) => x.damage >= 30 || x.statuses.length > 0);
    case "searchTwoTypes": return p.deck.some((c) => cardDef(c.cardId).category === "Pokemon");
    case "recoverFromDiscard":
      return p.discard.some((c) => cardDef(c.cardId).category === "Pokemon" || cardDef(c.cardId).sub === "Basic Energy");
    case "energyFromDiscard":
      return p.discard.some((c) => cardDef(c.cardId).sub === "Basic Energy") &&
        !p.hand.some((c) => cardDef(c.cardId).category === "Energy");
    case "searchEnergy":
      return !p.hand.some((c) => cardDef(c.cardId).category === "Energy") && p.hand.length > 2;
    case "greatHaulNet":
      return p.discard.some((c) =>
        (cardDef(c.cardId).category === "Pokemon" && cardDef(c.cardId).type === "Water" && cardDef(c.cardId).prize >= 2) ||
        isBasicEnergyOf(c, "Water")) && p.deck.length <= 25;
    case "wallysCompassion":
      return allInPlay(p).some((x) => defOf(x).prize === 3 && x.damage >= 150);
    case "switchOwnDrawUntil":
      return !!p.active && p.bench.length > 0 && p.hand.length <= 3 &&
        (p.active.statuses.includes("Asleep") || p.active.statuses.includes("Paralyzed") ||
          remainingHp(p.active) <= 60);
    default: return false;
  }
}

// Sensible AI choice for an activated Ability, or null to skip it.
function aiAbilityChoice(g: Game, pi: number, ip: InPlay): Choice | null {
  const p = g.players[pi] as PlayerState;
  const opp = g.players[1 - pi] as PlayerState;
  const ab = defOf(ip).ability;
  if (!ab) return null;
  const needsEnergy = (x: InPlay) => {
    const maxCost = Math.max(0, ...defOf(x).attacks.map((a) => a.cost.length));
    return Math.max(0, maxCost - x.energy.length);
  };
  switch (ab.effect.kind) {
    case "lunarCycle":
    case "tealDance":
    case "flipTheScript":
      return {};
    case "discardDraw": {
      if (p.hand.length <= 1) return null;
      const worst = [...p.hand].sort((a, b) => cardValue(a.cardId) - cardValue(b.cardId))[0];
      return { discardUids: worst ? [worst.uid] : [] };
    }
    case "psychicEmbrace": {
      const valid = allInPlay(p)
        .filter((x) => defOf(x).type === "Psychic" && x.damage + 20 < maxHp(x))
        .sort((a, b) => (needsEnergy(b) - needsEnergy(a)) || (defOf(b).prize - defOf(a).prize));
      const target = valid[0];
      if (!target || (needsEnergy(target) === 0 && defOf(target).name !== "Mega Gardevoir ex")) return null;
      return { targetUid: target.uid };
    }
    case "moveDamage": {
      const source = [...allInPlay(p)].sort((a, b) => b.damage - a.damage)[0];
      const dest = [...allInPlay(opp)].sort((a, b) => remainingHp(a) - remainingHp(b))[0];
      if (!source || !dest || source.damage === 0) return null;
      return { targetUid: source.uid, secondaryUid: dest.uid };
    }
    case "excitedTurbo": {
      const target = [...p.bench]
        .filter((b) => defOf(b).type === "Fire")
        .sort((a, b) => needsEnergy(b) - needsEnergy(a))[0];
      return target ? { targetUid: target.uid } : null;
    }
    case "buddyBoost": {
      const targets = allInPlay(p)
        .filter((x) => ["Electivire", "Magmortar"].includes(nameOf(x)))
        .sort((a, b) => needsEnergy(b) - needsEnergy(a));
      const best = targets[0];
      if (!best) return null;
      return { targetUid: best.uid, secondaryUid: best.uid };
    }
    case "washOut": {
      // Only feed the Active while it still needs Energy (terminates).
      const active = p.active;
      if (!active || needsEnergy(active) === 0) return null;
      const source = p.bench.find((b) => b.energy.some((e) => providedTypes(e).includes("Water")));
      return source ? { targetUid: source.uid } : null;
    }
    case "solarTransfer": {
      // Only move Grass toward the Active if it still needs Energy — this
      // also guarantees the as-often-as-you-like loop terminates.
      const active = p.active;
      if (!active || needsEnergy(active) === 0) return null;
      const source = p.bench.find((b) => b.energy.some((e) => isBasicEnergyOf(e, "Grass")));
      if (!source) return null;
      return { targetUid: source.uid, secondaryUid: active.uid };
    }
    case "runAwayDraw":
      // Don't shuffle away our only Pokémon.
      if (allInPlay(p).length <= 1) return null;
      return {};
    case "quickSearch":
      return { cardId: aiBestSearchPick(g, pi, () => true) };
    case "auraSeeker": {
      // Fetch the Supporter this turn actually wants: Boss's Orders to
      // drag up a target, draw when the hand is thin, Dawn for the
      // next evolution, otherwise the best remaining Supporter.
      const inDeck = (id: string) => p.deck.some((c) => c.cardId === id);
      const oppBench = opp.bench;
      if (!p.supporterUsed && oppBench.length > 0 && inDeck("boss-orders") &&
          oppBench.some((b) => remainingHp(b) <= 240 || defOf(b).prize >= 2)) {
        return { cardId: "boss-orders" };
      }
      if (!p.supporterUsed && p.hand.length <= 4) {
        for (const id of ["professors-research", "lillie", "iono"]) {
          if (inDeck(id)) return { cardId: id };
        }
      }
      const needsEvo = p.hand.some((c) => cardDef(c.cardId).sub === "Basic") &&
        !p.hand.some((c) => cardDef(c.cardId).sub === "Stage 1" || cardDef(c.cardId).sub === "Stage 2");
      if (!p.supporterUsed && needsEvo && inDeck("dawn")) return { cardId: "dawn" };
      return { cardId: aiBestSearchPick(g, pi, (d) => d.category === "Trainer" && d.sub === "Supporter") };
    }
    case "reconDirective": {
      const top = p.deck.slice(0, 2);
      const pick = [...top].sort((a, b) => cardValue(b.cardId) - cardValue(a.cardId))[0];
      return { cardId: pick?.cardId };
    }
    case "mortalShuriken": {
      // Keep the last Water Energy for Ninja Spinner if we still need it.
      const handWater = p.hand.filter((c) => isBasicEnergyOf(c, "Water")).length;
      if (ip.energy.length < 2 && handWater <= 1 && !p.energyAttached) return null;
      const targets = [...allInPlay(opp)].sort((a, b) =>
        (remainingHp(a) <= 60 ? 0 : 1) - (remainingHp(b) <= 60 ? 0 : 1) ||
        defOf(b).prize - defOf(a).prize || remainingHp(a) - remainingHp(b));
      const target = targets[0];
      return target ? { targetUid: target.uid } : null;
    }
    // Emberloft (City 3)
    case "flaringMagic":
      return p.hand.length <= 5 ? {} : null;
    case "goldenFlame": {
      const target = [...p.bench]
        .filter((b) => nameOf(b).startsWith("Ethan's"))
        .sort((a, b) => needsEnergy(b) - needsEnergy(a))[0];
      return target ? { targetUid: target.uid } : null;
    }
    case "skyHunt":
      return {};
    case "fanCall": {
      const pred = (d: CardDef) =>
        d.category === "Pokemon" && d.type === "Colorless" && (d.hp ?? 0) <= 100;
      const picks: string[] = [];
      const pool = [...p.deck];
      while (picks.length < 3) {
        const options = [...new Set(pool.filter((c) => pred(cardDef(c.cardId))).map((c) => c.cardId))];
        if (options.length === 0) break;
        const best = options.sort((a, b) => cardValue(b) - cardValue(a))[0] as string;
        picks.push(best);
        const i = pool.findIndex((c) => c.cardId === best);
        if (i >= 0) pool.splice(i, 1);
      }
      return picks.length > 0 ? { cardIds: picks } : null;
    }
    default:
      return null;
  }
}

// One AI action per call so the UI can animate the turn step by step.
export function aiStep(g0: Game, pi = 1): Game {
  const g = g0;
  if (g.phase === "over") return g;
  const p = g.players[pi] as PlayerState;
  const opp = g.players[1 - pi] as PlayerState;

  if (g.phase === "promote") {
    if (g.promoteQueue.includes(pi)) {
      const best = [...p.bench].sort((a, b) =>
        (defOf(b).prize - defOf(a).prize) || (b.energy.length - a.energy.length) || (remainingHp(b) - remainingHp(a)))[0];
      if (best) return promote(g, pi, best.uid);
    }
    return g;
  }
  if (g.phase !== "main" || g.turn !== pi) return g;

  // 1. Bench Basics (Ruler's Roar fires automatically for Mega Rayquaza ex)
  if (p.bench.length < 5) {
    const basic = p.hand.find((c) => isBasic(c.cardId));
    if (basic) return playBasic(g, pi, basic.uid);
  }
  // 2. Evolve (prefer Megas / highest prize; Heave-Ho Catcher gusts the frailest)
  const evolutions = p.hand
    .filter((c) => cardDef(c.cardId).category === "Pokemon" && cardDef(c.cardId).sub !== "Basic")
    .sort((a, b) => cardDef(b.cardId).prize - cardDef(a.cardId).prize);
  for (const evo of evolutions) {
    const target = allInPlay(p).find((x) => canEvolveNow(g, pi, x, evo.cardId));
    if (target) {
      const choice: Choice = {};
      if (cardDef(evo.cardId).ability?.effect.kind === "heaveHoCatcher" && opp.bench.length > 0) {
        const frail = [...opp.bench].sort((a, b) => remainingHp(a) - remainingHp(b))[0];
        if (frail && (remainingHp(frail) <= 160 || !opp.active || remainingHp(frail) < remainingHp(opp.active))) {
          choice.targetUid = frail.uid;
        }
      }
      return evolve(g, pi, evo.uid, target.uid, choice);
    }
  }
  // 3. Abilities — use every beneficial activated Ability before attacking.
  for (const ip of allInPlay(p)) {
    if (abilityUsable(g, pi, ip)) {
      const choice = aiAbilityChoice(g, pi, ip);
      if (choice) return useAbility(g, pi, ip.uid, choice);
    }
  }
  // 4. Stadium play + use
  const stadiumCard = p.hand.find((c) => cardDef(c.cardId).sub === "Stadium");
  if (stadiumCard && aiWantsTrainer(g, pi, cardDef(stadiumCard.cardId))) {
    return playTrainer(g, pi, stadiumCard.uid);
  }
  if (stadiumUsable(g, pi)) {
    const def = g.stadium ? cardDef(g.stadium.inst.cardId) : null;
    const choice: Choice = {};
    if (def?.stadiumEffect?.kind === "searchBasicBench") choice.cardId = aiBestSearchPick(g, pi, (d) => d.category === "Pokemon" && d.sub === "Basic");
    if (def?.stadiumEffect?.kind === "searchTypeHand") choice.cardId = aiBestSearchPick(g, pi, (d) => d.category === "Pokemon" && d.type === "Darkness");
    if (def?.stadiumEffect?.kind === "switchWater") {
      // Swap only if a Benched Water attacker is readier than the Active,
      // or the Active is about to fall. (Mortal Shuriken already fired
      // in step 3, so Greninja can hand off to Mega Starmie ex.)
      const active = p.active;
      const ready = (x: InPlay) => defOf(x).attacks.some((a) => canPay(x.energy, a.cost) && a.damage >= 100);
      const candidate = p.bench
        .filter((b) => defOf(b).type === "Water" && ready(b))
        .sort((a, b) => defOf(b).prize - defOf(a).prize)[0];
      const activeReady = active ? ready(active) : false;
      if (candidate && active && (!activeReady || remainingHp(active) <= 60)) {
        choice.targetUid = candidate.uid;
        return useStadium(g, pi, choice);
      }
      // Not a good swap — fall through to trainers/attack.
    } else {
      return useStadium(g, pi, choice);
    }
  }
  // 5. Trainers (supporter first if hand is thin, then items)
  const trainers = p.hand.filter((c) => cardDef(c.cardId).category === "Trainer");
  const ordered = [...trainers].sort((a, b) => {
    const rank = (id: string) => {
      const d = cardDef(id);
      if (d.trainerEffect?.kind === "rareCandy") return 0;
      if (d.sub === "Supporter") return 1;
      if (d.trainerEffect?.kind === "searchPokemon") return 2;
      return 3;
    };
    return rank(a.cardId) - rank(b.cardId);
  });
  for (const t of ordered) {
    const def = cardDef(t.cardId);
    if (def.sub === "Supporter" && (p.supporterUsed || (g.turnCount === 1 && pi === g.firstPlayer))) continue;
    if (aiWantsTrainer(g, pi, def)) {
      const next = playTrainer(g, pi, t.uid, aiChoiceForTrainer(g, pi, def));
      if (next !== g) return next;
    }
  }
  // 6. Attach Energy (prefer feeding Adrena-Brain / Buddy Boost lines too)
  if (!p.energyAttached) {
    const energies = p.hand.filter((c) => cardDef(c.cardId).category === "Energy");
    if (energies.length > 0 && allInPlay(p).length > 0) {
      const targets = g.aiSkill >= 2 ? allInPlay(p) : (p.active ? [p.active] : allInPlay(p));
      let bestTarget: InPlay | undefined;
      let bestEnergy: Inst | undefined;
      let bestScore = -1;
      for (const target of targets) {
        const attacks = defOf(target).attacks;
        const maxCost = Math.max(0, ...attacks.map((a) => a.cost.length));
        const needs = Math.max(0, maxCost - target.energy.length);
        for (const energy of energies) {
          const types = providedTypes(energy);
          const matchesCost = attacks.some((a) => a.cost.some((c) => c !== "Colorless" && types.includes(c)));
          let score = defOf(target).prize * 30 + (target.uid === p.active?.uid ? 25 : 0) + needs * 15 + (matchesCost ? 20 : 0);
          if (defOf(target).ability?.effect.kind === "moveDamage" && types.includes("Darkness") &&
              !target.energy.some((e) => providedTypes(e).includes("Darkness"))) score += 35;
          if (energy.cardId === "jet-energy" && target.uid !== p.active?.uid && p.active && remainingHp(p.active) > 60) score -= 40;
          if (score > bestScore) { bestScore = score; bestTarget = target; bestEnergy = energy; }
        }
      }
      if (bestTarget && bestEnergy) return attachEnergy(g, pi, bestEnergy.uid, bestTarget.uid);
    }
  }
  // 7. Retreat a badly damaged Active (master only)
  if (g.aiSkill >= 2 && p.active && !p.retreated && p.bench.length > 0 &&
      remainingHp(p.active) <= 50 && defOf(p.active).prize >= 2 &&
      !p.active.statuses.includes("Asleep") && !p.active.statuses.includes("Paralyzed") &&
      g.turnCount > p.active.cantRetreatUntilTurn &&
      p.active.energy.length >= retreatCostOf(g, pi, p.active)) {
    const replacement = [...p.bench].sort((a, b) => remainingHp(b) - remainingHp(a))[0];
    if (replacement && remainingHp(replacement) > remainingHp(p.active) + 60) {
      return retreat(g, pi, replacement.uid);
    }
  }
  // 8. Attack: prefer KO, then most damage; setup attacks if no damage option.
  if (p.active) {
    const oppActive = opp.active;
    const options = defOf(p.active).attacks
      .map((attack, i) => ({ attack, i, dmg: estimateAttackDamage(g, pi, attack), usable: attackUsable(g, pi, attack).ok }))
      .filter((o) => o.usable);
    if (options.length > 0) {
      const ko = options.find((o) => oppActive && o.dmg >= remainingHp(oppActive) && o.dmg > 0);
      const best = ko ?? [...options].sort((a, b) => b.dmg - a.dmg)[0];
      if (best) {
        const choice: Choice = {};
        const benchByHp = [...opp.bench].sort((a, b) => remainingHp(a) - remainingHp(b));
        const anyByHp = [...allInPlay(opp)].sort((a, b) => remainingHp(a) - remainingHp(b));
        choice.targetUid = benchByHp[0]?.uid;
        const effects = best.attack.effects ?? [];
        if (effects.some((e) => e.kind === "damageAnyOpponent")) {
          // Big snipes (Explosion Y): take the most valuable KO, not
          // the frailest target. Small pings still finish the frailest.
          const snipe = effects.find((e) => e.kind === "damageAnyOpponent");
          const snipeDmg = snipe && snipe.kind === "damageAnyOpponent" ? snipe.n : 0;
          const kos = allInPlay(opp).filter((x) => remainingHp(x) <= snipeDmg);
          choice.targetUid = (snipeDmg >= 100 && kos.length > 0
            ? [...kos].sort((a, b) => defOf(b).prize - defOf(a).prize || remainingHp(b) - remainingHp(a))[0]
            : anyByHp[0])?.uid;
        }
        if (effects.some((e) => e.kind === "countersAnyOpponent")) {
          const kos = allInPlay(opp).filter((x) => remainingHp(x) <= 10);
          choice.targetUid = (kos.length > 0
            ? [...kos].sort((a, b) => defOf(b).prize - defOf(a).prize)[0]
            : anyByHp[0])?.uid;
        }
        if (effects.some((e) => e.kind === "switchSelf") && p.bench.length > 0) {
          choice.secondaryUid = [...p.bench].sort((a, b) =>
            (defOf(b).prize - defOf(a).prize) || (b.energy.length - a.energy.length) ||
            (remainingHp(b) - remainingHp(a)))[0]?.uid;
        }
        const countEffect = effects.find((e) => e.kind === "discardSelfEnergyChoiceForDamage" || e.kind === "discardHandEnergyForBonus");
        if (countEffect && oppActive) {
          const available = countEffect.kind === "discardSelfEnergyChoiceForDamage"
            ? Math.min(countEffect.max, p.active.energy.length)
            : Math.min(countEffect.max, p.hand.filter((c) => cardDef(c.cardId).category === "Energy").length);
          const base = countEffect.kind === "discardHandEnergyForBonus" ? best.attack.damage : 0;
          const needed = Math.max(0, Math.ceil((remainingHp(oppActive) - base) / countEffect.per));
          choice.count = Math.min(available, Math.max(needed, countEffect.kind === "discardHandEnergyForBonus" ? 0 : 1));
        }
        if (effects.some((e) => e.kind === "damageTwoOpponent")) {
          choice.targetUid = anyByHp[0]?.uid;
          choice.secondaryUid = anyByHp[1]?.uid;
        }
        if (effects.some((e) => e.kind === "searchAnyCard")) {
          const search = effects.find((e) => e.kind === "searchAnyCard");
          const n = search && search.kind === "searchAnyCard" ? (search.n ?? 1) : 1;
          const picks: string[] = [];
          const pool = [...p.deck];
          while (picks.length < n) {
            const options = [...new Set(pool.map((c) => c.cardId))];
            if (options.length === 0) break;
            const best = options.sort((a, b) => cardValue(b) - cardValue(a))[0] as string;
            picks.push(best);
            const i = pool.findIndex((c) => c.cardId === best);
            if (i >= 0) pool.splice(i, 1);
          }
          choice.cardId = picks[0];
          choice.cardIds = picks;
        }
        if (effects.some((e) => e.kind === "moveBenchDamageToActive")) {
          // Source is our own most-damaged Benched Pokémon.
          choice.targetUid = [...p.bench].sort((a, b) => b.damage - a.damage)[0]?.uid;
        }
        for (const e of effects) {
          if (e.kind === "searchBenchBasics") {
            const pred = (d: CardDef) => d.category === "Pokemon" && d.sub === "Basic" && (!e.name || d.name === e.name);
            const picks: string[] = [];
            const pool = [...p.deck];
            while (picks.length < e.n && p.bench.length + picks.length < 5) {
              const options = [...new Set(pool.filter((c) => pred(cardDef(c.cardId))).map((c) => c.cardId))];
              if (options.length === 0) break;
              const best = options.sort((a, b) => cardValue(b) - cardValue(a))[0] as string;
              picks.push(best);
              const i = pool.findIndex((c) => c.cardId === best);
              if (i >= 0) pool.splice(i, 1);
            }
            choice.cardIds = picks;
          }
          if (e.kind === "searchEnergyToHand" || e.kind === "searchPokemonToHand") {
            const pred = e.kind === "searchEnergyToHand"
              ? (d: CardDef) => d.sub === "Basic Energy"
              : (d: CardDef) => d.category === "Pokemon" && (!e.resistance || d.resistance === e.resistance);
            const picks: string[] = [];
            const pool = [...p.deck];
            while (picks.length < e.n) {
              const options = [...new Set(pool.filter((c) => pred(cardDef(c.cardId))).map((c) => c.cardId))];
              if (options.length === 0) break;
              const best = options.sort((a, b) => cardValue(b) - cardValue(a))[0] as string;
              picks.push(best);
              const i = pool.findIndex((c) => c.cardId === best);
              if (i >= 0) pool.splice(i, 1);
            }
            choice.cardIds = picks;
          }
        }
        if (effects.some((e) => e.kind === "attachGrassHealBench")) {
          choice.targetUid = [...p.bench].sort((a, b) => b.damage - a.damage)[0]?.uid;
        }
        if (effects.some((e) => e.kind === "moveEnergySelfToBench")) {
          choice.secondaryUid = [...p.bench].sort((a, b) => defOf(b).prize - defOf(a).prize)[0]?.uid;
        }
        const discardEffect = effects.find((e) => e.kind === "discardEnergyForDamage" || e.kind === "discardSelfEnergyForDamage");
        if (discardEffect && oppActive) {
          const per = discardEffect.per;
          const needed = Math.ceil(remainingHp(oppActive) / per);
          const available = discardEffect.kind === "discardEnergyForDamage"
            ? allInPlay(p).reduce((s, x) => s + x.energy.filter((en) => providedTypes(en).includes(discardEffect.energy) && cardDef(en.cardId).sub === "Basic Energy").length, 0)
            : p.active.energy.filter((en) => cardDef(en.cardId).sub === "Basic Energy").length;
          choice.count = Math.min(available, Math.max(1, needed));
        }
        return doAttack(g, pi, best.i, choice);
      }
    }
  }
  // 9. Nothing else — end turn.
  return endTurn(g, pi);
}

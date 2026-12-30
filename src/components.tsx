import { cardDef, defResistances, defWeaknesses, TYPE_COLORS, type CardDef, type EnergyType } from "./game/cards";
import { InkPortrait, hasInkArt } from "./art";
import { SpritePortrait, hasSpriteArt, PixelIcon, NpcSprite, type NpcKind } from "./sprites";
import { ArtImage, CustomArtImage, useCardArt } from "./custom-art";
import { defaultArtFor, defaultThumbFor } from "./default-art";
import { cloudArtUrl, useArtSourceVersion } from "./supabase";

export { InkPortrait, hasInkArt, SpritePortrait, hasSpriteArt, PixelIcon, NpcSprite };
export type { NpcKind };

// Pokémon artwork: the player's own uploaded art when they have set it
// (Art Studio), otherwise the built-in generated default for that exact
// printing (gold/rainbow art for gold chases, painterly art otherwise).
// Pixel sprites remain only as a last-resort fallback.
export function PokemonArt({ cardId, size = 64, backdrop = true }: { cardId: string; size?: number; backdrop?: boolean }) {
  const d = cardDef(cardId);
  const custom = useCardArt(cardId);
  useArtSourceVersion(); // re-render if the CDN manifest arrives / CDN is disabled
  if (custom) return <CustomArtImage entry={custom} alt={`${d.name} — your custom art`} size={size} />;
  // Board/hand tiles are small: 320px thumb; only large views load 768px.
  // Supabase CDN only; generated placeholder if it fails.
  const builtIn = size <= 160 ? defaultThumbFor(cardId) : defaultArtFor(cardId);
  const cloud = builtIn ? cloudArtUrl(cardId, size <= 160 ? "thumb" : "full") : undefined;
  if (builtIn) return <ArtImage src={cloud ?? builtIn} fallbackSrc={builtIn} alt={`${d.name} artwork`} transform={{ fit: "cover", zoom: 1, panX: 50, panY: 50 }} size={size} />;
  // Last-resort fallback for any future card without generated art
  // yet: proper icon treatment, never a random pixel blob. (All 162
  // current printings, Trainers and Energy included, have built-in
  // art above.) Special Energy has no single type, so Colorless pip.
  if (d.category === "Energy") {
    return (
      <span style={{ display: "inline-flex", width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <EnergyPip type={d.type ?? "Colorless"} size={Math.round(size * 0.72)} />
      </span>
    );
  }
  if (d.category === "Trainer") {
    return (
      <span style={{ display: "inline-flex", width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <PixelIcon kind={d.sub === "Supporter" ? "star" : d.sub === "Tool" ? "gear" : d.sub === "Stadium" ? "leaf" : "ball"} size={Math.round(size * 0.72)} />
      </span>
    );
  }
  if (hasSpriteArt(cardId)) return <SpritePortrait cardId={cardId} size={size} backdrop={backdrop} label={`${d.name} pixel sprite`} />;
  if (hasInkArt(cardId)) return <InkPortrait cardId={cardId} size={size} />;
  return <PixelSprite seed={d.name} type={d.type} size={size} gold={d.rarity === "Mega Hyper Rare"} />;
}

// Original pixel-art-style sprite: a mirrored seeded pattern in the card's
// type colors. No official artwork or sprites are used anywhere.
export function PixelSprite({ seed, type, size = 64, gold = false }: {
  seed: string; type?: EnergyType; size?: number; gold?: boolean;
}) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  const rand = () => { h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h >>> 13) & 1023) / 1023; };
  const N = 10;
  const cells: boolean[][] = [];
  for (let y = 0; y < N; y++) {
    cells.push([]);
    for (let x = 0; x < N / 2; x++) {
      const edge = y === 0 || y === N - 1;
      (cells[y] as boolean[]).push(edge ? rand() > 0.75 : rand() > 0.42);
    }
  }
  const main = gold ? "#e8b90f" : (type ? TYPE_COLORS[type] : "#9bbc0f");
  const dark = "#1a1c2c";
  const rects: React.ReactNode[] = [];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const mx = x < N / 2 ? x : N - 1 - x;
      if ((cells[y] as boolean[])[mx]) {
        rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={main} />);
      }
    }
  }
  return (
    <svg width={size} height={size} viewBox={`0 0 ${N} ${N}`} role="img" aria-label={`${seed} pixel sprite`}
      style={{ imageRendering: "pixelated", filter: "drop-shadow(2px 2px 0 rgba(0,0,0,.35))" }}>
      {rects}
      <rect x={3} y={4} width={1} height={1} fill={dark} />
      <rect x={6} y={4} width={1} height={1} fill={dark} />
      <rect x={4} y={7} width={2} height={0.6} fill={dark} />
    </svg>
  );
}

// Type glyphs drawn as simple stepped shapes, Gen 5 icon style.
function TypeGlyph({ type, size }: { type: EnergyType; size: number }) {
  const fg = type === "Lightning" || type === "Colorless" ? "#1b2340" : "#ffffff";
  const paths: Record<EnergyType, React.ReactNode> = {
    Grass: <path d="M18 4C10 4 5 9 5 18c9 0 13-5 13-14z" fill={fg} />,
    Fire: <path d="M12 3c1 4-4 6-4 10a4.5 4.5 0 0 0 9 0c0-2-1-3.5-2-5-.3 1.2-1 2-2 2.5C13.5 7.5 13 5 12 3z" fill={fg} />,
    Water: <path d="M12 3c3 4.5 6 8 6 11a6 6 0 1 1-12 0c0-3 3-6.5 6-11z" fill={fg} />,
    Lightning: <polygon points="13,2 6,13 11,13 9,22 18,10 13,10" fill={fg} />,
    Psychic: (<><ellipse cx="12" cy="12" rx="8" ry="5" fill="none" stroke={fg} strokeWidth="2.4" /><circle cx="12" cy="12" r="2.6" fill={fg} /></>),
    Fighting: <path d="M7 21V11a2.5 2.5 0 0 1 5 0V9a2.5 2.5 0 0 1 5 0v7a5 5 0 0 1-5 5h-1a4 4 0 0 1-4-4z" fill={fg} transform="translate(-1.5,-1)" />,
    Darkness: <path d="M19 15A8 8 0 1 1 9 5a6.5 6.5 0 0 0 10 10z" fill={fg} />,
    Metal: (<><circle cx="12" cy="12" r="3.2" fill="none" stroke={fg} strokeWidth="2.6" /><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8" stroke={fg} strokeWidth="2.6" /></>),
    Dragon: <path d="M4 20c6-1 7-5 7-9l-3-5 6 2 2-5 2 6c2 4 1 9-3 11z" fill={fg} />,
    Colorless: <polygon points="12,3 14.5,9.5 21,10 16,14 17.5,20.5 12,17 6.5,20.5 8,14 3,10 9.5,9.5" fill={fg} />,
  };
  return (
    <svg width={size * 0.72} height={size * 0.72} viewBox="0 0 24 24" aria-hidden="true" style={{ imageRendering: "pixelated" }}>
      {paths[type]}
    </svg>
  );
}

export function EnergyPip({ type, size = 18 }: { type: EnergyType; size?: number }) {
  return (
    <span aria-label={`${type} Energy`} title={type}
      style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        width: size, height: size, borderRadius: "50%", flex: "0 0 auto",
        background: `radial-gradient(circle at 35% 30%, rgba(255,255,255,.55), transparent 55%), ${TYPE_COLORS[type]}`,
        border: "2px solid #1b2340",
        boxShadow: "1px 1px 0 rgba(10,16,40,.4)",
      }}>
      <TypeGlyph type={type} size={size} />
    </span>
  );
}

export function rarityColor(rarity: CardDef["rarity"]): string {
  switch (rarity) {
    case "Mega Hyper Rare": return "#e8b90f";
    case "Ultra Rare": return "#c77dff";
    case "Rare": return "#ffd60a";
    case "Uncommon": return "#c0c8d0";
    default: return "#5a5a6e";
  }
}

export function CardFace({ cardId, owned, inDeck, compact = false }: {
  cardId: string; owned?: number; inDeck?: number; compact?: boolean;
}) {
  const d = cardDef(cardId);
  const custom = useCardArt(cardId);
  useArtSourceVersion(); // re-render if the CDN manifest arrives / CDN is disabled
  // Compact faces (grids, hand, selection menus, pack reveal) use the
  // 320px thumb; the full-size detail face keeps the 768px art.
  // Supabase CDN only; generated placeholder if it fails.
  const builtIn = custom ? undefined : compact ? defaultThumbFor(cardId) : defaultArtFor(cardId);
  const cloud = builtIn ? cloudArtUrl(cardId, compact ? "thumb" : "full") : undefined;
  const gold = d.rarity === "Mega Hyper Rare";
  const frame = gold ? "linear-gradient(160deg,#ffe873,#e8b90f 45%,#fff3b0 70%,#c9930a)"
    : d.category === "Trainer" ? "#e8e3d3"
    : d.category === "Energy" ? TYPE_COLORS[d.type ?? "Colorless"]
    : (d.type ? TYPE_COLORS[d.type] : "#ccc");
  // Header type scale: long names / long single words step down a
  // size so normal word wrapping (never mid-word breaks) fits narrow
  // tiles (74px Deck Lab thumb) and stays readable.
  const longestWord = Math.max(...d.name.split(/\s+/).map((w) => w.length));
  const nameFontSize = compact
    ? longestWord >= 12 ? 8.5 : d.name.length > 18 ? 9.5 : d.name.length > 14 ? 10 : 11
    : d.name.length > 18 ? 12 : 13;
  return (
    <div style={{
      background: frame, border: "3px solid #1a1c2c", borderRadius: 10,
      padding: compact ? 4 : 6, color: "#1a1c2c",
      boxShadow: "3px 3px 0 rgba(0,0,0,.4)", display: "flex", flexDirection: "column", gap: 3,
    }}>
      {/* Header, two rows (Rusty's layout): HP alone in the top-right
          corner, then the name full-width below it with normal word
          wrapping only — words are never broken mid-name. The HP row
          is always reserved (empty for Trainer/Energy) and the name
          reserves two lines, so grid tiles stay aligned. */}
      <div aria-hidden={!d.hp} style={{
        textAlign: "right", fontWeight: 900, whiteSpace: "nowrap",
        fontSize: compact ? 9 : 11, lineHeight: 1.15,
        minHeight: compact ? 11 : 13, opacity: 0.9,
      }}>
        {d.hp ? `${d.hp} HP` : "\u00a0"}
      </div>
      <div style={{
        fontWeight: 900, fontSize: nameFontSize, lineHeight: 1.15,
        letterSpacing: -0.2, overflowWrap: "normal", wordBreak: "normal",
        minHeight: Math.ceil(nameFontSize * 1.15 * 2),
      }}>
        {d.name}
      </div>
      <div style={{ fontSize: compact ? 8 : 10, fontWeight: 700, opacity: 0.85, overflowWrap: "normal" }}>
        {d.sub}{d.type && d.category === "Pokemon" ? ` · ${d.type}` : ""}{d.prize >= 2 ? ` · ${d.prize} Prizes` : ""}
      </div>
      {/* Art window: artwork fills it edge-to-edge — no side bars. The
          window is 7:5 (taller than a classic card window) so the square
          illustrations crop only modestly, biased up to keep heads in
          frame. Player uploads keep their saved fit/zoom/pan exactly:
          "contain" letterboxes by their choice, "cover" fills. */}
      <div style={{
        background: custom && custom.fit === "contain"
          ? "radial-gradient(rgba(255,255,255,.45) 1.2px, transparent 1.8px) 0 0 / 10px 10px, linear-gradient(180deg,#bfe6f7,#e8f7d8)"
          : custom || builtIn ? "#141a33"
          : d.category === "Energy"
            ? `radial-gradient(rgba(255,255,255,.35) 1.2px, transparent 1.8px) 0 0 / 10px 10px, radial-gradient(circle at 50% 42%, rgba(255,255,255,.55), transparent 62%), linear-gradient(180deg, ${TYPE_COLORS[d.type ?? "Colorless"]}, ${TYPE_COLORS[d.type ?? "Colorless"]})`
          : d.category === "Trainer"
            ? `radial-gradient(rgba(255,255,255,.35) 1.2px, transparent 1.8px) 0 0 / 10px 10px, radial-gradient(circle at 50% 42%, rgba(255,255,255,.45), transparent 62%), linear-gradient(160deg, ${d.sub === "Supporter" ? "#4361ee,#7b2ff7" : d.sub === "Tool" ? "#2a9d8f,#1d6f65" : d.sub === "Stadium" ? "#57cc5e,#2e7d32" : "#f4a261,#e76f51"})`
          : hasSpriteArt(cardId) ? "transparent"
          : hasInkArt(cardId) ? "#0b3d5c"
          : "radial-gradient(rgba(255,255,255,.5) 1.2px, transparent 1.8px) 0 0 / 10px 10px, linear-gradient(180deg,#bfe6f7,#8fe388)",
        border: "2px solid #1b2340", borderRadius: 6,
        display: "flex", alignItems: "center", justifyContent: "center",
        width: "100%", aspectRatio: "7 / 5", padding: 0, overflow: "hidden",
      }}>
        {custom
          ? <CustomArtImage entry={custom} alt={`${d.name} — your custom art`} fill radius={4} />
          : builtIn
          ? <ArtImage src={cloud ?? builtIn} fallbackSrc={builtIn} alt={`${d.name} artwork`} transform={{ fit: "cover", zoom: 1, panX: 50, panY: 40 }} fill radius={4} />
          : d.category === "Energy"
          ? <EnergyPip type={d.type ?? "Colorless"} size={compact ? 40 : 56} />
          : d.category === "Trainer"
            ? <PixelIcon kind={d.sub === "Supporter" ? "star" : d.sub === "Tool" ? "gear" : d.sub === "Stadium" ? "leaf" : "ball"} size={compact ? 40 : 56} />
            : <PokemonArt cardId={cardId} size={compact ? 72 : 116} />}
      </div>
      {compact && (d.ability || (d.abilities?.length ?? 0) > 0) && (
        <div style={{
          background: "#c1121f", color: "#fff", border: "2px solid #1a1c2c", borderRadius: 5,
          fontSize: 8, fontWeight: 900, padding: "1px 4px", lineHeight: 1.2, overflowWrap: "normal",
        }}>
          ★ Ability · {[...(d.ability ? [d.ability] : []), ...(d.abilities ?? [])].map((a) => a.name).join(" · ★ ")}
        </div>
      )}
      {compact && d.tera && (
        <div style={{
          background: "#4361ee", color: "#fff", border: "2px solid #1a1c2c", borderRadius: 5,
          fontSize: 8, fontWeight: 900, padding: "1px 4px", lineHeight: 1.2,
        }}>
          Tera — no Bench damage
        </div>
      )}
      {!compact && (
        <div style={{ fontSize: 10, lineHeight: 1.35 }}>
          {d.tera && (
            <div style={{
              background: "rgba(67,97,238,.18)", border: "2px solid #4361ee", borderRadius: 6,
              padding: "3px 5px", marginBottom: 3,
            }}>
              <span style={{ background: "#4361ee", color: "#fff", fontWeight: 900, borderRadius: 4, padding: "0 4px" }}>Tera</span>{" "}
              As long as this Pokémon is on your Bench, prevent all damage done to this Pokémon by attacks.
            </div>
          )}
          {[...(d.ability ? [d.ability] : []), ...(d.abilities ?? [])].map((ab) => (
            <div key={ab.name} style={{
              background: "rgba(193,18,31,.12)", border: "2px solid #c1121f", borderRadius: 6,
              padding: "3px 5px", marginBottom: 3,
            }}>
              <span style={{ background: "#c1121f", color: "#fff", fontWeight: 900, borderRadius: 4, padding: "0 4px" }}>
                ★ Ability
              </span>{" "}
              <b>{ab.name}</b>
              <span style={{ opacity: 0.75, fontWeight: 700 }}>
                {" "}({ab.kind === "activated" ? (ab.asOften ? "as often as you like" : "once per turn") : ab.kind}{ab.vstarPower ? " · VSTAR Power" : ""})
              </span>
              <div>{ab.text}</div>
            </div>
          ))}
          {d.attacks.map((a) => (
            <div key={a.name} style={{ display: "flex", gap: 4, alignItems: "flex-start", marginTop: 2 }}>
              <span style={{ display: "inline-flex", gap: 1 }}>{a.cost.map((c, i) => <EnergyPip key={i} type={c} size={13} />)}</span>
              <span><b>{a.name}</b>{a.damageLabel ? ` ${a.damageLabel}` : (a.damage ? ` ${a.damage}` : "")}{a.text ? ` — ${a.text}` : ""}</span>
            </div>
          ))}
          {d.trainerText && <div>{d.trainerText}</div>}
          {d.energyText && <div>{d.energyText}</div>}
          {d.category === "Pokemon" && (
            <div style={{ marginTop: 3, opacity: 0.85 }}>
              {defWeaknesses(d).length ? `Weak ${defWeaknesses(d).join("/")} ×2 · ` : ""}{defResistances(d).length ? `Resist ${defResistances(d).join("/")} −30 · ` : ""}Retreat {d.retreat ?? 1}
              {d.evolvesFrom ? ` · Evolves from ${d.evolvesFrom}` : ""}
            </div>
          )}
          <div style={{ marginTop: 2, opacity: 0.7, fontWeight: 700 }}>{d.setLabel}</div>
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", columnGap: 4, rowGap: 1, fontSize: compact ? 8 : 10, fontWeight: 800 }}>
        <span style={{ color: gold ? "#7a5b00" : undefined, flex: "1 1 auto", minWidth: 0, overflowWrap: "normal" }}>
          <span style={{ color: rarityColor(d.rarity), textShadow: "0 0 1px #1a1c2c" }}>●</span> {d.rarity}
        </span>
        {owned !== undefined && <span style={{ flex: "0 0 auto", whiteSpace: "nowrap" }}>Owned ×{owned}{inDeck !== undefined ? ` · Deck ${inDeck}` : ""}</span>}
      </div>
    </div>
  );
}

export function DialogueBox({ speaker, text, npc }: { speaker: string; text: string; npc?: NpcKind }) {
  return (
    <div className="gbc-box" style={{ padding: "10px 14px", position: "relative", background: "linear-gradient(180deg,#fffdf2,#fdf6df)", color: "#1b2340" }}>
      <div style={{
        position: "absolute", top: -13, left: 12,
        background: "linear-gradient(180deg,#ffe873,#ffd60a)",
        border: "3px solid #1b2340", borderRadius: "6px 12px 6px 6px",
        padding: "1px 10px", fontWeight: 900, fontSize: 12, letterSpacing: 1,
        textTransform: "uppercase", boxShadow: "2px 2px 0 rgba(10,16,40,.4)", color: "#1b2340",
      }}>
        {speaker}
      </div>
      <div className="flex items-start gap-3" style={{ paddingTop: 6 }}>
        {npc && <NpcSprite kind={npc} size={44} label={`${speaker} sprite`} />}
        <div style={{ fontSize: 15, lineHeight: 1.45, color: "#1b2340" }}>{text} <span className="gbc-blink">▼</span></div>
      </div>
    </div>
  );
}

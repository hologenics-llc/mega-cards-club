import { useEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import {
  CARDS, PRESET_DECK_2, MASTER_DECK, MEMBER_DECK, STARTERS, cardDef, type CardDef,
} from "./game/cards";
import { CardFace } from "./components";
import { PixelIcon } from "./sprites";
import {
  ArtImage, CUSTOM_ART_QUERY_KEY, formatBytes, processImageFile, useCustomArt,
  type ArtTransform, type CustomArtEntry, type ProcessedImage,
} from "./custom-art";
import { defaultArtFor, hasDefaultArt } from "./default-art";
import {
  backupCustomArtToCloud, cloudArtUrl, removeCustomArtFromCloud,
  updateCloudArtTransform, useArtSourceVersion,
} from "./supabase";

// Art Studio: the player supplies their own artwork per card printing.
// Nothing official is bundled or fetched — custom art is only what the
// player uploads here, stored against their own save. Every card ships
// with built-in generated art (gold chases get gold/rainbow art;
// Duelists and Reagent, incl. Swiftwind Rune, have painterly base art).
// Uploads override the
// built-in art for the chosen scope; removing one reverts to it.

const DECK_FILTERS: { key: string; label: string; deck: string[] }[] = [
  ...STARTERS.map((s) => ({ key: `deck:${s.key}`, label: `${s.name} deck`, deck: s.deck })),
  { key: "deck:preset-2", label: "Seeker of Courage (Ser of Courage, Forge-Blessed) deck", deck: PRESET_DECK_2 },
  { key: "deck:fern", label: "Fern's deck (opponent)", deck: MEMBER_DECK },
  { key: "deck:skyler", label: "Master Skyler's deck (opponent)", deck: MASTER_DECK },
];
const TYPES = ["Wild", "Ember", "Tide", "Storm", "Arcane", "War", "Grave", "Forge", "Dragon", "Mundane"];

function siblingsOf(card: CardDef): CardDef[] {
  return CARDS.filter((c) => c.name === card.name);
}

function printingLabel(card: CardDef): string {
  return card.rarity === "Gilded Hyper Rare" ? `${card.name} (gold chase)` : card.name;
}

// ---------- Bulk filename matching ----------

export function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

interface MatchResult {
  status: "matched" | "ambiguous" | "unmatched";
  candidates: CardDef[]; // best printing(s) per candidate name
  defaultTarget: string; // "skip" | cardId | "all:<name>"
}

export function matchFilename(filename: string): MatchResult {
  const base = filename.replace(/\.[a-z0-9]+$/i, "");
  const f = normalizeName(base);
  if (!f) return { status: "unmatched", candidates: [], defaultTarget: "skip" };
  const wantsGold = /gold|hyperrare|mhr/.test(f);
  const scored: { card: CardDef; score: number }[] = [];
  for (const card of CARDS) {
    const keys = [normalizeName(card.id), normalizeName(card.name)];
    if (card.rarity === "Gilded Hyper Rare") keys.push(`${normalizeName(card.name)}gold`);
    let score = 0;
    for (const k of keys) {
      if (!k) continue;
      if (f === k) score = Math.max(score, 100);
      else if (k.length >= 4 && f.includes(k)) score = Math.max(score, 70 + Math.min(20, k.length));
      else if (f.length >= 4 && k.includes(f)) score = Math.max(score, 60);
    }
    if (score > 0) scored.push({ card, score });
  }
  if (scored.length === 0) return { status: "unmatched", candidates: [], defaultTarget: "skip" };
  // Best score per distinct card name.
  const bestByName = new Map<string, { card: CardDef; score: number }>();
  for (const s of scored) {
    const prev = bestByName.get(s.card.name);
    if (!prev || s.score > prev.score) bestByName.set(s.card.name, s);
  }
  const ranked = [...bestByName.values()].sort((a, b) => b.score - a.score);
  const top = ranked[0] as { card: CardDef; score: number };
  const rivals = ranked.filter((r) => r.score >= top.score - 5 && r.card.name !== top.card.name);
  const candidates = ranked.slice(0, 6).map((r) => r.card);
  if (rivals.length > 0 && top.score < 100) {
    return { status: "ambiguous", candidates, defaultTarget: "skip" };
  }
  const sibs = siblingsOf(top.card);
  let defaultTarget: string;
  if (wantsGold) {
    const gold = sibs.find((c) => c.rarity === "Gilded Hyper Rare");
    defaultTarget = gold ? gold.id : top.card.id;
  } else if (sibs.length > 1) {
    defaultTarget = `all:${top.card.name}`;
  } else {
    defaultTarget = top.card.id;
  }
  return { status: "matched", candidates, defaultTarget };
}

function targetCardIds(target: string): string[] {
  if (target === "skip") return [];
  if (target.startsWith("all:")) {
    const name = target.slice(4);
    return CARDS.filter((c) => c.name === name).map((c) => c.id);
  }
  return [target];
}

interface BulkRow {
  key: string;
  filename: string;
  image: ProcessedImage | null;
  error: string;
  match: MatchResult;
  target: string;
}

interface PackEntry {
  cardId: string;
  fit: "cover" | "contain";
  zoom: number;
  panX: number;
  panY: number;
  mimeType: ProcessedImage["mimeType"];
  dataBase64: string;
}

const PACK_FORMAT = "creatures-of-aeldermark-art-pack";
// Legacy packs exported before the Jan 1 2027 rename still import.
const LEGACY_PACK_FORMATS = ["mega-card-clubs-art-pack"];
const MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

export function ArtStudioScreen({ onBack }: { onBack: () => void }) {
  const queryClient = useQueryClient();
  const { byCardId, list, loading } = useCustomArt();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [bulkRows, setBulkRows] = useState<BulkRow[]>([]);
  const [bulkBusy, setBulkBusy] = useState("");
  const [packPreview, setPackPreview] = useState<{ entries: PackEntry[]; skipped: string[] } | null>(null);
  const [packBusy, setPackBusy] = useState("");
  const scrollRef = useRef(0);
  const openEditor = (id: string) => { scrollRef.current = window.scrollY; setEditingId(id); setError(""); };
  const closeEditor = () => {
    setEditingId(null);
    requestAnimationFrame(() => window.scrollTo(0, scrollRef.current));
  };
  const bulkInputRef = useRef<HTMLInputElement>(null);
  const packInputRef = useRef<HTMLInputElement>(null);

  const refreshArt = (next?: unknown) => {
    if (next) queryClient.setQueryData(CUSTOM_ART_QUERY_KEY, next);
    void queryClient.invalidateQueries({ queryKey: CUSTOM_ART_QUERY_KEY });
  };

  const deckIds = useMemo(() => {
    const found = DECK_FILTERS.find((d) => d.key === filter);
    return found ? new Set(found.deck) : null;
  }, [filter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CARDS.filter((c) => {
      const hasArt = byCardId.has(c.id) || hasDefaultArt(c.id);
      if (filter === "has" && !hasArt) return false;
      if (filter === "missing" && hasArt) return false;
      if (deckIds && !deckIds.has(c.id)) return false;
      if (filter.startsWith("type:") && c.type !== filter.slice(5)) return false;
      if (filter.startsWith("cat:") && c.category !== filter.slice(4)) return false;
      if (!q) return true;
      const hay = `${c.name} ${c.id} ${c.type ?? ""} ${c.sub} ${c.rarity} ${c.setLabel} ${c.ability?.name ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [search, filter, byCardId, deckIds]);

  const withArt = CARDS.filter((c) => byCardId.has(c.id)).length;
  const withBuiltIn = CARDS.filter((c) => !byCardId.has(c.id) && hasDefaultArt(c.id)).length;
  const missingArt = CARDS.length - withArt - withBuiltIn;
  const totalBytes = list?.totalBytes ?? 0;
  const maxBytes = list?.maxTotalBytes ?? 80_000_000;
  const storagePct = Math.min(100, (totalBytes / maxBytes) * 100);

  // ---- bulk import ----
  const onBulkFiles = async (files: FileList | File[]) => {
    setError("");
    const rows: BulkRow[] = [];
    for (const file of Array.from(files as FileList)) {
      const match = matchFilename(file.name);
      try {
        const image = await processImageFile(file);
        rows.push({ key: `${file.name}-${rows.length}`, filename: file.name, image, error: "", match, target: match.defaultTarget });
      } catch (e) {
        rows.push({
          key: `${file.name}-${rows.length}`, filename: file.name, image: null,
          error: e instanceof Error ? e.message : String(e), match, target: "skip",
        });
      }
    }
    setBulkRows(rows);
    const matched = rows.filter((r) => r.match.status === "matched").length;
    setNotice(`Checked ${rows.length} file(s): ${matched} matched automatically. Review below, then apply.`);
  };

  const applyBulk = async () => {
    const todo = bulkRows.filter((r) => r.image && r.target !== "skip");
    if (todo.length === 0) { setError("Nothing to apply — pick a card for at least one file."); return; }
    setError("");
    let done = 0;
    const failures: string[] = [];
    for (const row of todo) {
      setBulkBusy(`Applying ${done + 1} of ${todo.length}: ${row.filename}…`);
      try {
        const img = row.image as ProcessedImage;
        const next = await api.setCustomArt({
          cardIds: targetCardIds(row.target),
          dataBase64: img.dataBase64, mimeType: img.mimeType,
          fit: "contain", zoom: 1, panX: 50, panY: 50,
        });
        refreshArt(next);
        void backupCustomArtToCloud({
          cardIds: targetCardIds(row.target), dataBase64: img.dataBase64, mimeType: img.mimeType,
          fit: "contain", zoom: 1, panX: 50, panY: 50,
        });
        done++;
      } catch (e) {
        failures.push(`${row.filename}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    setBulkBusy("");
    setBulkRows([]);
    setNotice(`Bulk import done: ${done} image(s) applied.${failures.length ? ` Failed: ${failures.join(" · ")}` : ""}`);
    if (failures.length) setError(failures.join(" · "));
  };

  // ---- art pack export / import ----
  const exportPack = async () => {
    setError("");
    const entries = list?.entries ?? [];
    if (entries.length === 0) { setError("No custom art to export yet."); return; }
    setPackBusy("Building art pack…");
    try {
      const base64ByUrl = new Map<string, string>();
      const packEntries: PackEntry[] = [];
      for (const e of entries) {
        let dataBase64 = base64ByUrl.get(e.url);
        if (!dataBase64) {
          const res = await fetch(e.url);
          if (!res.ok) throw new Error(`Couldn't read the art for ${cardDef(e.cardId).name}.`);
          const blob = await res.blob();
          dataBase64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result ?? "").split(",")[1] ?? "");
            reader.onerror = () => reject(new Error("Couldn't read an art file."));
            reader.readAsDataURL(blob);
          });
          base64ByUrl.set(e.url, dataBase64);
        }
        packEntries.push({
          cardId: e.cardId, fit: e.fit, zoom: e.zoom, panX: e.panX, panY: e.panY,
          mimeType: (MIME_TYPES.includes(e.contentType) ? e.contentType : "image/png") as PackEntry["mimeType"],
          dataBase64,
        });
      }
      const pack = { format: PACK_FORMAT, version: 1, exportedAt: new Date().toISOString(), entries: packEntries };
      const blob = new Blob([JSON.stringify(pack)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "creatures-of-aeldermark-art-pack.json";
      a.click();
      queueMicrotask(() => URL.revokeObjectURL(url));
      setNotice(`Art pack exported: ${packEntries.length} card printing(s). Keep the file somewhere safe — importing it restores this exact art.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPackBusy("");
    }
  };

  const onPackFile = async (file: File) => {
    setError("");
    try {
      const parsed = JSON.parse(await file.text()) as { format?: string; entries?: unknown };
      if ((parsed.format !== PACK_FORMAT && !LEGACY_PACK_FORMATS.includes(parsed.format ?? "")) || !Array.isArray(parsed.entries)) {
        throw new Error("That file isn't a Creatures of Aeldermark art pack.");
      }
      const entries: PackEntry[] = [];
      const skipped: string[] = [];
      for (const raw of parsed.entries as Record<string, unknown>[]) {
        const cardId = String(raw.cardId ?? "");
        const mimeType = String(raw.mimeType ?? "");
        const dataBase64 = String(raw.dataBase64 ?? "");
        if (!CARDS.some((c) => c.id === cardId)) { skipped.push(`${cardId || "(no card)"} — unknown card`); continue; }
        if (!MIME_TYPES.includes(mimeType) || !dataBase64 || dataBase64.length > 4_200_000) {
          skipped.push(`${cardDef(cardId).name} — image missing or too large`); continue;
        }
        const clamp = (v: unknown, lo: number, hi: number, fallback: number) => {
          const n = Number(v);
          return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
        };
        entries.push({
          cardId,
          fit: raw.fit === "cover" ? "cover" : "contain",
          zoom: clamp(raw.zoom, 1, 3, 1),
          panX: clamp(raw.panX, 0, 100, 50),
          panY: clamp(raw.panY, 0, 100, 50),
          mimeType: mimeType as PackEntry["mimeType"],
          dataBase64,
        });
      }
      setPackPreview({ entries, skipped });
      setNotice(`Art pack checked: ${entries.length} printing(s) ready to import${skipped.length ? `, ${skipped.length} skipped` : ""}. Importing replaces art on those cards only.`);
    } catch (e) {
      setPackPreview(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const applyPack = async () => {
    if (!packPreview) return;
    setError("");
    // Group identical images+transforms so shared printings stay shared.
    const groups = new Map<string, PackEntry[]>();
    for (const e of packPreview.entries) {
      const key = `${e.mimeType}|${e.fit}|${e.zoom}|${e.panX}|${e.panY}|${e.dataBase64}`;
      groups.set(key, [...(groups.get(key) ?? []), e]);
    }
    let done = 0;
    const failures: string[] = [];
    const groupList = [...groups.values()];
    for (let i = 0; i < groupList.length; i++) {
      const group = groupList[i] as PackEntry[];
      const first = group[0] as PackEntry;
      setPackBusy(`Importing ${i + 1} of ${groupList.length} image(s)…`);
      try {
        for (let j = 0; j < group.length; j += 8) {
          const next = await api.setCustomArt({
            cardIds: group.slice(j, j + 8).map((e) => e.cardId),
            dataBase64: first.dataBase64, mimeType: first.mimeType,
            fit: first.fit, zoom: first.zoom, panX: first.panX, panY: first.panY,
          });
          refreshArt(next);
          void backupCustomArtToCloud({
            cardIds: group.slice(j, j + 8).map((e) => e.cardId),
            dataBase64: first.dataBase64, mimeType: first.mimeType,
            fit: first.fit, zoom: first.zoom, panX: first.panX, panY: first.panY,
          });
        }
        done += group.length;
      } catch (e) {
        failures.push(`${group.map((g) => cardDef(g.cardId).name).join(", ")}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    setPackBusy("");
    setPackPreview(null);
    setNotice(`Art pack imported: ${done} printing(s) restored.${failures.length ? ` Failed: ${failures.join(" · ")}` : ""}`);
    if (failures.length) setError(failures.join(" · "));
  };

  const editingCard = editingId ? cardDef(editingId) : null;
  const duplicateTargets = useMemo(() => {
    const seen = new Map<string, number>();
    for (const r of bulkRows) {
      for (const id of targetCardIds(r.target)) seen.set(id, (seen.get(id) ?? 0) + 1);
    }
    return [...seen.entries()].filter(([, n]) => n > 1).map(([id]) => cardDef(id).name);
  }, [bulkRows]);

  return (
    <div className="pt-2">
      <h1 className="gbc-title flex items-center justify-center gap-2 text-center text-xl text-white" style={{ textShadow: "2px 2px 0 #1b2340" }}>
        <PixelIcon kind="sparkle" size={24} /> Art Studio — Your Own Art
      </h1>
      <div className="gbc-box mt-3 p-4">
        <details>
          <summary className="cursor-pointer text-sm font-black">How Art Studio works (tap to expand)</summary>
        <p className="mt-2 text-sm leading-relaxed">
          <b>Every card ships with generated artwork</b> — painterly art for creature, Duelists, and
          Reagent (Swiftwind Rune included), etched-gold-on-rainbow art for the gold chases. Upload your
          own artwork for any card and it shows everywhere that card
          appears: battle, hand, Collection, Deck Lab, booster packs, and the title screen. Your art
          always wins: scoped to one printing it overrides only that printing, scoped to all
          printings it covers base + gold. Removing it reverts to the built-in art for that printing
          (gold/rainbow for a gold chase).
        </p>
        <p className="mt-2 text-sm leading-relaxed">
          Only upload art you made or have permission to use. Your art is stored with <b>your</b> save
          only — it is <b>not</b> included when you share the game, and nobody else sees it unless you
          deliberately export an art pack below and send that file. Images are resized to at most
          1024px to keep storage sensible.
        </p>
        </details>
        <div className="mt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-black">
            <span>{loading ? "Loading your art…" : `${withArt + withBuiltIn} of ${CARDS.length} cards have art (${withArt} your uploads, ${withBuiltIn} built-in)`}</span>
            <span>Storage: {formatBytes(totalBytes)} of {formatBytes(maxBytes)}</span>
          </div>
          <div style={{ height: 12, border: "2px solid #1b2340", borderRadius: 6, background: "#f8f7ee", overflow: "hidden", marginTop: 4 }}
            role="progressbar" aria-label="Custom art storage used" aria-valuenow={Math.round(storagePct)} aria-valuemin={0} aria-valuemax={100}>
            <div style={{
              width: `${Math.max(storagePct, totalBytes > 0 ? 1 : 0)}%`, height: "100%",
              background: storagePct > 90 ? "#d90429" : storagePct > 70 ? "#f2a007" : "#2d9d4e",
            }} />
          </div>
          {storagePct > 70 && (
            <p className="mt-1 text-sm font-black" style={{ color: storagePct > 90 ? "#9d0208" : "#8a5a00" }} role="alert">
              {storagePct > 90
                ? "Art storage is nearly full — new uploads may be refused. Export an art pack as a backup, then remove art you don't need. Your game save is never affected."
                : "Art storage is getting full. Smaller images help; an art-pack export is a good backup."}
            </p>
          )}
        </div>
      </div>

      {(notice || error) && (
        <div className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-2xl items-start gap-2" style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
          <p className="gbc-box flex-1 px-3 py-2 text-sm font-bold" role={error ? "alert" : "status"}
            style={error ? { color: "#9d0208" } : undefined}>{error || notice}</p>
          <button type="button" className="gbc-btn" style={{ padding: "2px 12px", minHeight: 36 }}
            aria-label="Dismiss message" onClick={() => { setNotice(""); setError(""); }}>OK</button>
        </div>
      )}

      <div className="gbc-box art-gearbar mt-3 flex flex-wrap items-end gap-2 p-3">
        <div className="w-full text-xs font-black" role="status">
          {loading ? "Loading your art…" : `${withArt} your uploads · ${withBuiltIn} built-in · ${missingArt} missing · showing ${filtered.length} of ${CARDS.length}`}
          {" · "}Storage {formatBytes(totalBytes)} of {formatBytes(maxBytes)}
        </div>
        <label className="min-w-[180px] flex-1 text-xs font-black">
          Search cards
          <input aria-label="Search cards" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, type, set, Ability…"
            className="mt-1 w-full rounded-lg border-[3px] border-[#1b2340] px-2 py-2 text-sm font-bold" />
        </label>
        <label className="text-xs font-black">
          Show
          <select aria-label="Filter cards" value={filter} onChange={(e) => setFilter(e.target.value)}
            className="mt-1 block rounded-lg border-[3px] border-[#1b2340] px-2 py-2 text-sm font-bold">
            <option value="all">All cards ({CARDS.length})</option>
            <option value="has">Has art ({withArt + withBuiltIn})</option>
            <option value="missing">Missing art ({missingArt})</option>
            <optgroup label="By deck">
              {DECK_FILTERS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
            </optgroup>
            <optgroup label="By category">
              <option value="cat:Creature">creature</option>
              <option value="cat:Duelist">Duelists</option>
              <option value="cat:Reagent">Reagent</option>
            </optgroup>
            <optgroup label="By type">
              {TYPES.map((t) => <option key={t} value={`type:${t}`}>{t}</option>)}
            </optgroup>
          </select>
        </label>
      </div>

      <details className="gbc-box mt-3 p-4">
        <summary className="gbc-title cursor-pointer text-sm">Bulk import — a whole deck at once (tap to expand)</summary>
        <p className="mt-1 text-sm leading-relaxed">
          Select many image files at once. Files are matched to cards by filename — name them after
          the card (<span className="font-mono text-xs">ascended-lucario-ex.png</span>,{" "}
          <span className="font-mono text-xs">Knight Errant.jpg</span>,{" "}
          <span className="font-mono text-xs">aelder-0178.png</span> for the gold chase).
          You'll review every match before anything is applied.
        </p>
        <input ref={bulkInputRef} type="file" accept="image/*" multiple className="sr-only"
          aria-label="Choose many art image files"
          onChange={(e) => { if (e.target.files?.length) void onBulkFiles(e.target.files); e.target.value = ""; }} />
        <button type="button" className="gbc-btn gbc-btn-primary mt-2 w-full"
          onClick={() => bulkInputRef.current?.click()}>
          Choose image files…
        </button>
        {bulkRows.length > 0 && (
          <div className="mt-3">
            <div className="grid gap-2">
              {bulkRows.map((row, i) => (
                <div key={row.key} className="flex flex-wrap items-center gap-2 rounded-lg border-[3px] border-[#1b2340] bg-white/60 p-2">
                  {row.image
                    ? <ArtImage src={row.image.dataUrl} alt={`Preview of ${row.filename}`} transform={{ fit: "contain", zoom: 1, panX: 50, panY: 50 }} size={52} />
                    : <span className="flex h-[52px] w-[52px] items-center justify-center text-xs font-black" style={{ color: "#9d0208" }}>No image</span>}
                  <div className="min-w-[150px] flex-1">
                    <div className="break-all text-sm font-black">{row.filename}</div>
                    <div className="text-xs font-bold">
                      {row.error
                        ? <span style={{ color: "#9d0208" }}>{row.error}</span>
                        : row.match.status === "matched" ? "✓ Matched"
                        : row.match.status === "ambiguous" ? "⚠ Ambiguous — pick the card"
                        : "⚠ No match — pick a card or skip"}
                      {row.image ? ` · ${row.image.width}×${row.image.height} · ${formatBytes(row.image.byteSize)}` : ""}
                    </div>
                  </div>
                  <label className="text-xs font-black">
                    Apply to
                    <select aria-label={`Card for ${row.filename}`} value={row.target} disabled={!row.image}
                      className="mt-1 block max-w-[230px] rounded-lg border-[3px] border-[#1b2340] px-2 py-2 text-sm font-bold"
                      onChange={(e) => setBulkRows((rows) => rows.map((r, j) => (j === i ? { ...r, target: e.target.value } : r)))}>
                      <option value="skip">Skip this file</option>
                      {row.match.candidates.map((c) => {
                        const sibs = siblingsOf(c);
                        return (
                          <optgroup key={c.name} label={c.name}>
                            {sibs.length > 1 && <option value={`all:${c.name}`}>All printings of {c.name} ({sibs.length})</option>}
                            {sibs.map((s) => <option key={s.id} value={s.id}>{printingLabel(s)} only</option>)}
                          </optgroup>
                        );
                      })}
                      {row.match.status !== "matched" && (
                        <optgroup label="Every card">
                          {CARDS.map((c) => <option key={c.id} value={c.id}>{printingLabel(c)}</option>)}
                        </optgroup>
                      )}
                    </select>
                  </label>
                </div>
              ))}
            </div>
            {duplicateTargets.length > 0 && (
              <p className="mt-2 text-sm font-black" style={{ color: "#8a5a00" }} role="alert">
                ⚠ More than one file targets {duplicateTargets.join(", ")} — the last one applied wins.
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="gbc-btn gbc-btn-primary flex-1" disabled={!!bulkBusy} onClick={() => void applyBulk()}>
                {bulkBusy || `Apply ${bulkRows.filter((r) => r.image && r.target !== "skip").length} image(s)`}
              </button>
              <button type="button" className="gbc-btn" disabled={!!bulkBusy} onClick={() => setBulkRows([])}>Cancel</button>
            </div>
          </div>
        )}
      </details>
      <details className="gbc-box mt-3 p-4">
        <summary className="gbc-title cursor-pointer text-sm">Art pack — back up or share your art (tap to expand)</summary>
        <p className="mt-1 text-sm leading-relaxed">
          Export every custom image + its card mapping and framing as one file. Import it on another
          device (or after starting over) to restore your art exactly. This file is the only way your
          art leaves your save.
        </p>
        <input ref={packInputRef} type="file" accept="application/json,.json" className="sr-only"
          aria-label="Choose an art pack file to import"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void onPackFile(f); e.target.value = ""; }} />
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="gbc-btn flex-1" disabled={!!packBusy || withArt === 0} onClick={() => void exportPack()}>
            Export art pack ({withArt} card{withArt === 1 ? "" : "s"})
          </button>
          <button type="button" className="gbc-btn flex-1" disabled={!!packBusy} onClick={() => packInputRef.current?.click()}>
            Import art pack…
          </button>
        </div>
        {packBusy && <p className="mt-2 text-sm font-black" role="status">{packBusy}</p>}
        {packPreview && (
          <div className="mt-3 rounded-lg border-[3px] border-[#1b2340] bg-white/60 p-3">
            <p className="text-sm font-black">
              Ready to import art for {packPreview.entries.length} printing(s):
              {" "}{packPreview.entries.slice(0, 8).map((e) => printingLabel(cardDef(e.cardId))).join(", ")}
              {packPreview.entries.length > 8 ? `, and ${packPreview.entries.length - 8} more` : ""}
            </p>
            {packPreview.skipped.length > 0 && (
              <p className="mt-1 text-sm font-bold" style={{ color: "#8a5a00" }}>
                Skipped: {packPreview.skipped.join(" · ")}
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className="gbc-btn gbc-btn-primary flex-1" disabled={!!packBusy || packPreview.entries.length === 0}
                onClick={() => void applyPack()}>
                Import {packPreview.entries.length} printing(s)
              </button>
              <button type="button" className="gbc-btn" disabled={!!packBusy} onClick={() => setPackPreview(null)}>Cancel</button>
            </div>
          </div>
        )}
      </details>

      <div className="mt-3 grid gap-2">
        {filtered.map((c) => {
          const entry = byCardId.get(c.id);
          return (
            <div key={c.id} className="gbc-box flex items-center gap-3 p-2">
              <div style={{ width: 88, flex: "0 0 auto" }}><CardFace cardId={c.id} compact /></div>
              <div className="min-w-0 flex-1">
                <div className="font-black leading-tight">{printingLabel(c)}</div>
                <div className="text-xs font-bold">
                  {c.sub}{c.type ? ` · ${c.type}` : ""} · {c.rarity} · {c.setLabel}
                </div>
                <div className="mt-0.5">
                  {entry ? (
                    <span className="inline-block rounded-md border-2 border-[#1b2340] px-1.5 py-0.5 text-[11px] font-black" style={{ background: "#b7e4c7", color: "#1b2340" }}>
                      ✓ Your art{entry.sharedWith > 1 ? ` · shared by ${entry.sharedWith} printings` : " · this printing only"}
                    </span>
                  ) : hasDefaultArt(c.id) ? (
                    <span className="inline-block rounded-md border-2 border-[#1b2340] px-1.5 py-0.5 text-[11px] font-black" style={{ background: c.rarity === "Gilded Hyper Rare" ? "#ffe873" : "#cfe8f7", color: "#1b2340" }}>
                      {c.rarity === "Gilded Hyper Rare" ? "Built-in gold/rainbow chase art" : "Built-in generated art"}
                    </span>
                  ) : (
                    <span className="inline-block rounded-md border-2 border-[#1b2340] px-1.5 py-0.5 text-[11px] font-black" style={{ background: "#f3e9c8" }}>
                      Pixel fallback
                    </span>
                  )}
                </div>
              </div>
              <button type="button" className={entry ? "gbc-btn" : "gbc-btn gbc-btn-primary"}
                aria-label={`${entry ? "Edit" : "Add"} art for ${printingLabel(c)}`}
                onClick={() => openEditor(c.id)}>
                {entry ? "Edit art" : "Add art"}
              </button>
            </div>
          );
        })}
        {filtered.length === 0 && <p className="gbc-box p-3 font-bold">No cards match that search/filter.</p>}
      </div>

      <button type="button" className="gbc-btn gbc-btn-primary mt-4 w-full" onClick={onBack}>Back</button>

      {editingCard && (
        <ArtEditor
          key={editingCard.id}
          card={editingCard}
          entry={byCardId.get(editingCard.id)}
          onClose={closeEditor}
          onDone={(msg, next) => { refreshArt(next); setNotice(msg); closeEditor(); }}
        />
      )}
    </div>
  );
}

function ArtEditor({ card, entry, onClose, onDone }: {
  card: CardDef;
  entry: CustomArtEntry | undefined;
  onClose: () => void;
  onDone: (msg: string, next: unknown) => void;
}) {
  const sibs = siblingsOf(card);
  const [pending, setPending] = useState<ProcessedImage | null>(null);
  const [transform, setTransform] = useState<ArtTransform>(
    entry ? { fit: entry.fit, zoom: entry.zoom, panX: entry.panX, panY: entry.panY }
      : { fit: "cover", zoom: 1, panX: 50, panY: 50 },
  );
  const [scope, setScope] = useState<"one" | "all">(entry && entry.sharedWith > 1 ? "all" : "one");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const builtIn = defaultArtFor(card.id);
  const hasBuiltIn = hasDefaultArt(card.id);
  useArtSourceVersion();
  const builtInSrc = builtIn ? (cloudArtUrl(card.id, "full") ?? builtIn) : null;
  const src = pending?.dataUrl ?? entry?.url ?? builtInSrc ?? null;
  const showingBuiltIn = !pending && !entry && hasBuiltIn;
  const targetIds = scope === "all" ? sibs.map((s) => s.id) : [card.id];

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    try {
      setPending(await processImageFile(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    void pickFile(e.dataTransfer.files?.[0]);
  };

  const onPanStart = (e: PointerEvent<HTMLDivElement>) => {
    dragRef.current = { x: e.clientX, y: e.clientY, panX: transform.panX, panY: transform.panY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPanMove = (e: PointerEvent<HTMLDivElement>) => {
    const start = dragRef.current;
    if (!start) return;
    const clamp = (n: number) => Math.min(100, Math.max(0, n));
    setTransform((t) => ({
      ...t,
      panX: clamp(start.panX + ((e.clientX - start.x) / 280) * 100),
      panY: clamp(start.panY + ((e.clientY - start.y) / 200) * 100),
    }));
  };

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const next = pending
        ? await api.setCustomArt({
            cardIds: targetIds, dataBase64: pending.dataBase64, mimeType: pending.mimeType, ...transform,
          })
        : await api.updateCustomArtTransform({ cardIds: targetIds, sourceCardId: card.id, ...transform });
      // Private cloud backup (fire-and-forget; local save already done).
      if (pending) {
        void backupCustomArtToCloud({
          cardIds: targetIds, dataBase64: pending.dataBase64, mimeType: pending.mimeType, ...transform,
        });
      } else {
        void updateCloudArtTransform({ cardIds: targetIds, ...transform });
      }
      onDone(
        `Your art is live on ${scope === "all" && sibs.length > 1 ? `all ${sibs.length} printings of ${card.name}` : printingLabel(card)} — check it in battle, your hand, and the Collection!`,
        next,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      const next = await api.removeCustomArt({ cardIds: [card.id] });
      void removeCustomArtFromCloud([card.id]);
      onDone(`${printingLabel(card)} is back to the built-in ${hasBuiltIn ? (card.rarity === "Gilded Hyper Rare" ? "gold/rainbow chase" : "generated") : "fallback"} art.`, next);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center" style={{ background: "rgba(10,10,30,.65)" }}
      role="dialog" aria-modal="true" aria-label={`Art for ${printingLabel(card)}`}>
      <div className="gbc-box max-h-[92vh] w-full max-w-lg overflow-y-auto p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="gbc-title text-base">{entry ? "Edit" : "Add"} art — {printingLabel(card)}</h2>
          <button type="button" aria-label="Close art editor" className="gbc-btn" style={{ padding: "2px 12px", minHeight: 36 }} onClick={onClose}>✕</button>
        </div>
        <p className="text-xs font-bold">{card.sub}{card.type ? ` · ${card.type}` : ""} · {card.rarity} · {card.setLabel}</p>

        <input ref={fileRef} type="file" accept="image/*" className="sr-only"
          aria-label={`Choose an art image for ${printingLabel(card)}`}
          onChange={(e) => { void pickFile(e.target.files?.[0]); e.target.value = ""; }} />
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className="mt-3 rounded-xl border-[3px] border-dashed p-3 text-center"
          style={{ borderColor: dragOver ? "#d90429" : "#1b2340", background: dragOver ? "#ffe8ec" : "rgba(255,255,255,.55)" }}
        >
          {src ? (
            <>
              <div className="flex justify-center">
                <div
                  role="img" aria-label={`Framing preview for ${printingLabel(card)} — drag to reposition`}
                  style={{ cursor: "grab", touchAction: "none", borderRadius: 8, outline: "2px solid #1b2340" }}
                  onPointerDown={onPanStart}
                  onPointerMove={onPanMove}
                  onPointerUp={() => { dragRef.current = null; }}
                  onPointerCancel={() => { dragRef.current = null; }}
                >
                  <ArtImage src={src} fallbackSrc={showingBuiltIn ? builtIn : undefined} alt="" transform={transform} width={280} height={200} radius={8} />
                </div>
              </div>
              <p className="mt-1 text-xs font-bold">Drag the image to reposition it.</p>
              {pending && <p className="text-xs font-bold">New image: {pending.width}×{pending.height} · {formatBytes(pending.byteSize)} after resizing</p>}
              {showingBuiltIn && <p className="text-xs font-bold">This is the built-in {card.rarity === "Gilded Hyper Rare" ? "gold/rainbow chase" : "generated"} art. Upload your own to replace it — removing yours later brings this back.</p>}
            </>
          ) : (
            <p className="py-4 text-sm font-bold">
              No custom art yet — this card uses the built-in fallback.
              <br />Drop an image here, or choose a file.
            </p>
          )}
          <button type="button" className="gbc-btn gbc-btn-primary mt-2 w-full" onClick={() => fileRef.current?.click()}>
            {pending || entry ? "Replace image…" : "Upload my own image…"}
          </button>
        </div>

        {src && !showingBuiltIn && (
          <>
            <div className="mt-3 flex items-end justify-center gap-4 text-center">
              <figure>
                <ArtImage src={src} fallbackSrc={showingBuiltIn ? builtIn : undefined} alt="" transform={transform} width={140} height={100} />
                <figcaption className="mt-1 text-[11px] font-black">Card size</figcaption>
              </figure>
              <figure>
                <ArtImage src={src} fallbackSrc={showingBuiltIn ? builtIn : undefined} alt="" transform={transform} width={84} height={60} />
                <figcaption className="mt-1 text-[11px] font-black">Hand size</figcaption>
              </figure>
              <figure>
                <ArtImage src={src} fallbackSrc={showingBuiltIn ? builtIn : undefined} alt="" transform={transform} size={46} />
                <figcaption className="mt-1 text-[11px] font-black">Battle size</figcaption>
              </figure>
            </div>

            <div className="mt-3 grid gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black">Fit:</span>
                {(["contain", "cover"] as const).map((fit) => (
                  <button key={fit} type="button" aria-pressed={transform.fit === fit}
                    className={transform.fit === fit ? "gbc-btn gbc-btn-primary" : "gbc-btn"}
                    style={{ padding: "4px 12px", minHeight: 36 }}
                    onClick={() => setTransform((t) => ({ ...t, fit }))}>
                    {fit === "contain" ? "Contain (whole image)" : "Cover (fill frame)"}
                  </button>
                ))}
              </div>
              <label className="text-xs font-black">
                Zoom: {transform.zoom.toFixed(2)}×
                <input type="range" aria-label="Zoom" min={1} max={3} step={0.05} value={transform.zoom}
                  className="w-full" onChange={(e) => setTransform((t) => ({ ...t, zoom: Number(e.target.value) }))} />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-black">
                  Position ↔ {Math.round(transform.panX)}%
                  <input type="range" aria-label="Horizontal position" min={0} max={100} step={1} value={transform.panX}
                    className="w-full" onChange={(e) => setTransform((t) => ({ ...t, panX: Number(e.target.value) }))} />
                </label>
                <label className="text-xs font-black">
                  Position ↕ {Math.round(transform.panY)}%
                  <input type="range" aria-label="Vertical position" min={0} max={100} step={1} value={transform.panY}
                    className="w-full" onChange={(e) => setTransform((t) => ({ ...t, panY: Number(e.target.value) }))} />
                </label>
              </div>
            </div>

            {sibs.length > 1 && (
              <fieldset className="mt-3 rounded-lg border-[3px] border-[#1b2340] bg-white/60 p-3">
                <legend className="px-1 text-xs font-black">Apply this art to</legend>
                <label className="flex items-start gap-2 text-sm font-bold">
                  <input type="radio" name="art-scope" checked={scope === "one"} onChange={() => setScope("one")} />
                  <span>This printing only — {printingLabel(card)}</span>
                </label>
                <label className="mt-1 flex items-start gap-2 text-sm font-bold">
                  <input type="radio" name="art-scope" checked={scope === "all"} onChange={() => setScope("all")} />
                  <span>All printings of {card.name} ({sibs.map(printingLabel).join(" + ")}) — one image covers them all; give the gold its own art later by editing it separately.</span>
                </label>
              </fieldset>
            )}
          </>
        )}

        {error && <p className="mt-3 text-sm font-black" style={{ color: "#9d0208" }} role="alert">{error}</p>}

        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="gbc-btn gbc-btn-primary flex-1" disabled={busy || (!pending && !entry)} onClick={() => void save()}>
            {busy ? "Saving…" : pending ? "Save my art" : "Save framing"}
          </button>
          <button type="button" className="gbc-btn" disabled={busy} onClick={onClose}>Cancel</button>
        </div>
        {entry && !confirmRemove && (
          <button type="button" className="gbc-btn gbc-btn-danger mt-2 w-full" disabled={busy} onClick={() => setConfirmRemove(true)}>
            Remove my art from this printing
          </button>
        )}
        {entry && confirmRemove && (
          <div className="mt-2 rounded-lg border-[3px] border-[#9d0208] bg-[#ffe8ec] p-3">
            <p className="text-sm font-black">
              Remove your art from {printingLabel(card)}? It reverts to the built-in {hasBuiltIn ? (card.rarity === "Gilded Hyper Rare" ? "gold/rainbow chase art" : "generated art") : "pixel fallback"}.
              {entry.sharedWith > 1 ? " Other printings sharing this image keep theirs." : ""}
            </p>
            <div className="mt-2 flex gap-2">
              <button type="button" className="gbc-btn gbc-btn-danger flex-1" disabled={busy} onClick={() => void remove()}>
                Yes, remove it
              </button>
              <button type="button" className="gbc-btn flex-1" disabled={busy} onClick={() => setConfirmRemove(false)}>Keep my art</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

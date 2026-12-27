import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { markCloudArtFailed, SUPABASE_URL } from "./supabase";

// Player-uploaded card art. One entry per card printing; printings that
// share an image (applied to "all printings") share a URL and transform.
// Cards without an entry render the built-in pixel fallback.
export type CustomArtList = ApiResponse<typeof api, "getCustomArt">;
export type CustomArtEntry = CustomArtList["entries"][number];
export type ArtFit = "cover" | "contain";
export interface ArtTransform { fit: ArtFit; zoom: number; panX: number; panY: number }

export const CUSTOM_ART_QUERY_KEY = ["customArt"] as const;

interface CustomArtContextValue {
  byCardId: Map<string, CustomArtEntry>;
  list: CustomArtList | null;
  loading: boolean;
}

const CustomArtContext = createContext<CustomArtContextValue>({
  byCardId: new Map(), list: null, loading: false,
});

export function CustomArtProvider({ children }: { children: ReactNode }) {
  const query = useQuery({
    queryKey: CUSTOM_ART_QUERY_KEY,
    queryFn: () => api.getCustomArt({}),
    staleTime: 30_000,
  });
  const value = useMemo<CustomArtContextValue>(() => {
    const byCardId = new Map<string, CustomArtEntry>();
    for (const e of query.data?.entries ?? []) byCardId.set(e.cardId, e);
    return { byCardId, list: query.data ?? null, loading: query.isPending };
  }, [query.data, query.isPending]);
  return <CustomArtContext.Provider value={value}>{children}</CustomArtContext.Provider>;
}

export function useCustomArt(): CustomArtContextValue {
  return useContext(CustomArtContext);
}

export function useCardArt(cardId: string): CustomArtEntry | undefined {
  return useContext(CustomArtContext).byCardId.get(cardId);
}

// Renders a custom image inside a box honoring fit/zoom/pan. Default box
// is square (size×size); pass width/height for a rectangle, or fill to
// stretch edge-to-edge across the parent (the card art window).
// Pan is object-position (0–100%); zoom scales from the pan point, so
// portrait, landscape, square, and transparent images all stay framed.
export function ArtImage({ src, fallbackSrc, alt, transform, size, width, height, fill = false, radius = 6 }: {
  src: string; fallbackSrc?: string; alt: string; transform: ArtTransform; size?: number;
  width?: number; height?: number; fill?: boolean; radius?: number;
}) {
  // CDN art with generated placeholder fallback: if the Supabase
  // image fails (offline, paused project), swap to fallbackSrc when
  // one is given, otherwise show a generated gradient placeholder —
  // never a broken-image icon. The game stays fully playable.
  const [currentSrc, setCurrentSrc] = useState(src);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setCurrentSrc(src); setFailed(false); }, [src]);
  return (
    <span style={{
      display: "block",
      width: fill ? "100%" : (width ?? size),
      height: fill ? "100%" : (height ?? size),
      overflow: "hidden",
      borderRadius: radius, position: "relative", flex: "0 0 auto",
    }}>
      {failed ? (
        <span role="img" aria-label={alt} style={{
          width: "100%", height: "100%", display: "flex", alignItems: "center",
          justifyContent: "center", textAlign: "center", padding: 4,
          background: "radial-gradient(rgba(255,255,255,.4) 1.2px, transparent 1.8px) 0 0 / 10px 10px, linear-gradient(160deg,#4361ee,#7b2ff7)",
          color: "#fdf6df", fontWeight: 900, fontSize: 11, lineHeight: 1.2,
        }}>{alt.replace(/ artwork$| — your custom art$/, "")}</span>
      ) : (
      <img
        src={currentSrc}
        alt={alt}
        draggable={false}
        loading="lazy"
        decoding="async"
        onError={() => {
          if (currentSrc.startsWith(SUPABASE_URL)) markCloudArtFailed();
          if (fallbackSrc && currentSrc !== fallbackSrc) setCurrentSrc(fallbackSrc);
          else setFailed(true);
        }}
        style={{
          width: "100%", height: "100%", display: "block",
          objectFit: transform.fit,
          objectPosition: `${transform.panX}% ${transform.panY}%`,
          transform: transform.zoom !== 1 ? `scale(${transform.zoom})` : undefined,
          transformOrigin: `${transform.panX}% ${transform.panY}%`,
        }}
      />
      )}
    </span>
  );
}

export function CustomArtImage({ entry, alt, size, fill = false, radius }: {
  entry: CustomArtEntry; alt: string; size?: number; fill?: boolean; radius?: number;
}) {
  return <ArtImage src={entry.url} alt={alt} transform={entry} size={size} fill={fill} radius={radius} />;
}

// ---- Image processing: downscale/compress before upload ----

export interface ProcessedImage {
  dataBase64: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp" | "image/gif";
  dataUrl: string;
  width: number;
  height: number;
  byteSize: number;
}

const MAX_DIMENSION = 1024;
const TARGET_MAX_BYTES = 1_800_000;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error("Couldn't read that image file."));
    reader.readAsDataURL(blob);
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

// Downscale to at most 1024px on the long edge. PNG/GIF sources keep
// transparency as PNG; photos become WebP (JPEG fallback) at good quality.
// If the result is still very large, step dimension/quality down — the
// original file is never uploaded as-is, so storage stays predictable.
export async function processImageFile(file: File): Promise<ProcessedImage> {
  if (!file.type.startsWith("image/")) {
    throw new Error(`“${file.name}” isn't an image file.`);
  }
  const bitmap = await createImageBitmap(file).catch(() => null);
  let width = bitmap?.width ?? 0;
  let height = bitmap?.height ?? 0;
  let source: CanvasImageSource | null = bitmap;
  if (!bitmap) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error(`Couldn't open “${file.name}”. Try PNG, JPG, WebP, or GIF.`));
        el.src = url;
      });
      width = img.naturalWidth;
      height = img.naturalHeight;
      source = img;
    } finally {
      // Revoked after draw below via the timeout-free path: keep alive
      // until the canvas draw completes by revoking in a microtask.
      queueMicrotask(() => URL.revokeObjectURL(url));
    }
  }
  if (!source || width === 0 || height === 0) {
    throw new Error(`Couldn't open “${file.name}”. Try PNG, JPG, WebP, or GIF.`);
  }
  const keepAlpha = file.type === "image/png" || file.type === "image/gif" || file.type === "image/webp";
  let maxDim = MAX_DIMENSION;
  let quality = 0.88;
  for (let attempt = 0; attempt < 5; attempt++) {
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) throw new Error("Image processing isn't available in this browser.");
    ctx2d.drawImage(source, 0, 0, w, h);
    let blob: Blob | null = null;
    let mimeType: ProcessedImage["mimeType"] = "image/png";
    if (keepAlpha) {
      blob = await canvasToBlob(canvas, "image/png");
      mimeType = "image/png";
      // A huge photographic PNG: fall back to WebP (keeps alpha too).
      if (blob && blob.size > TARGET_MAX_BYTES) {
        const webp = await canvasToBlob(canvas, "image/webp", quality);
        if (webp && webp.size < blob.size) { blob = webp; mimeType = "image/webp"; }
      }
    } else {
      blob = await canvasToBlob(canvas, "image/webp", quality);
      mimeType = "image/webp";
      if (!blob || blob.type !== "image/webp") {
        blob = await canvasToBlob(canvas, "image/jpeg", quality);
        mimeType = "image/jpeg";
      }
    }
    if (!blob) throw new Error(`Couldn't process “${file.name}”.`);
    if (blob.size <= TARGET_MAX_BYTES || attempt === 4) {
      const dataBase64 = await blobToBase64(blob);
      return {
        dataBase64, mimeType,
        dataUrl: `data:${mimeType};base64,${dataBase64}`,
        width: w, height: h, byteSize: blob.size,
      };
    }
    maxDim = Math.round(maxDim * 0.75);
    quality = Math.max(0.6, quality - 0.1);
  }
  throw new Error(`Couldn't process “${file.name}”.`);
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

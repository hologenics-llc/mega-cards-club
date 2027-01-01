// Built-in default artwork, standalone edition: the 372
// illustrations live in the public Supabase `card-art` bucket
// (768px full + 320px thumb WebP) and load from the CDN. There are
// no bundled copies in this build — if the CDN is unreachable the
// card renders a generated placeholder (see ArtImage) and the game
// stays fully playable; custom Portrait Studio uploads always override.
//
// The card-id list below is baked in so "has built-in art" checks
// work before/without the manifest fetch; supabase.ts still fetches
// the card_art manifest on boot so a future art version can ship by
// updating the table, no rebuild needed. Regenerate this list when
// the card pool changes — scripts/test-art-coverage.mjs fails if
// any pool printing is missing here.

import { cloudArtUrl } from "./supabase";

export const BUILT_IN_ART_IDS = new Set<string>([
  "aelder-0001", "aelder-0002", "aelder-0003", "aelder-0004", "aelder-0005", "aelder-0006",
  "aelder-0007", "aelder-0008", "aelder-0009", "aelder-0010", "aelder-0011", "aelder-0012",
  "aelder-0013", "aelder-0014", "aelder-0015", "aelder-0016", "aelder-0017", "aelder-0018",
  "aelder-0019", "aelder-0020", "aelder-0022", "aelder-0023", "aelder-0024", "aelder-0025",
  "aelder-0026", "aelder-0027", "aelder-0028", "aelder-0029", "aelder-0030", "aelder-0031",
  "aelder-0032", "aelder-0033", "aelder-0034", "aelder-0035", "aelder-0036", "aelder-0037",
  "aelder-0038", "aelder-0039", "aelder-0040", "aelder-0041", "aelder-0042", "aelder-0043",
  "aelder-0044", "aelder-0045", "aelder-0046", "aelder-0047", "aelder-0048", "aelder-0049",
  "aelder-0050", "aelder-0051", "aelder-0052", "aelder-0053", "aelder-0054", "aelder-0055",
  "aelder-0056", "aelder-0057", "aelder-0058", "aelder-0059", "aelder-0060", "aelder-0061",
  "aelder-0171", "aelder-0172", "aelder-0173", "aelder-0174", "aelder-0175", "aelder-0176",
  "aelder-0177", "aelder-0178", "aelder-0179", "aelder-0180", "aelder-0181", "aelder-0182",
  "aelder-0183", "aelder-0184", "aelder-0185", "aelder-0186", "aelder-0187", "aelder-0188",
  "aelder-0189", "aelder-0206", "aelder-0207", "aelder-0208", "aelder-0209", "aelder-0210",
  "aelder-0211", "aelder-0212", "aelder-0213", "aelder-0214", "aelder-0215", "aelder-0216",
  "aelder-0217", "aelder-0218", "aelder-0219", "aelder-0220", "aelder-0221", "aelder-0222",
  "aelder-0223", "aelder-0232", "aelder-0233", "aelder-0234", "aelder-0235", "aelder-0236",
  "aelder-0238", "aelder-0239", "aelder-0240", "aelder-0241", "aelder-0361", "aelder-0362",
  "aelder-0363", "aelder-0365", "aelder-0366", "aelder-0367", "aelder-0368", "aelder-0369",
  "aelder-0370", "aelder-0371", "aelder-0372",
  // Oreholm Harbour (City #2) — art under v2/ paths (see ART_V2_IDS in supabase.ts).
  "aelder-0065", "aelder-0066", "aelder-0067", "aelder-0068", "aelder-0069", "aelder-0070",
  "aelder-0071", "aelder-0072", "aelder-0073", "aelder-0074", "aelder-0075", "aelder-0076",
  "aelder-0077", "aelder-0078", "aelder-0079", "aelder-0080", "aelder-0081", "aelder-0082",
  "aelder-0083", "aelder-0084", "aelder-0085", "aelder-0086", "aelder-0087", "aelder-0088",
  "aelder-0089", "aelder-0090", "aelder-0091", "aelder-0092", "aelder-0093", "aelder-0094",
  "aelder-0095", "aelder-0096", "aelder-0224", "aelder-0225", "aelder-0226", "aelder-0364",
  "aelder-0190", "aelder-0191", "aelder-0192", "aelder-0193",
  // Starters v2 — art under v3/ paths (see ART_V3_IDS in supabase.ts).
  "aelder-0021", "aelder-0194", "aelder-0062", "aelder-0063", "aelder-0064",
  // Warhaven Sanctuary (City 2) — art under v4/ paths (see ART_V4_IDS).
  "aelder-0097", "aelder-0098", "aelder-0099", "aelder-0100", "aelder-0101", "aelder-0102",
  "aelder-0103", "aelder-0104", "aelder-0105", "aelder-0106", "aelder-0107", "aelder-0108",
  "aelder-0109", "aelder-0110", "aelder-0111", "aelder-0112", "aelder-0113", "aelder-0114",
  "aelder-0115", "aelder-0116", "aelder-0117", "aelder-0118", "aelder-0119", "aelder-0120",
  "aelder-0121", "aelder-0122", "aelder-0123", "aelder-0124", "aelder-0125", "aelder-0126",
  "aelder-0127", "aelder-0128", "aelder-0129", "aelder-0130", "aelder-0131", "aelder-0132",
  "aelder-0227", "aelder-0228", "aelder-0231", "aelder-0242", "aelder-0195", "aelder-0196",
  "aelder-0197", "aelder-0198", "aelder-0199", "aelder-0200",
  // Ashenmere Heights (City 3) — art under v5/ paths (see ART_V5_IDS).
  // Titan (+ gold) also moved to v5 for its art redo.
  "aelder-0133", "aelder-0134", "aelder-0135", "aelder-0136", "aelder-0137", "aelder-0138",
  "aelder-0139", "aelder-0140", "aelder-0141", "aelder-0142", "aelder-0143", "aelder-0144",
  "aelder-0145", "aelder-0146", "aelder-0147", "aelder-0148", "aelder-0149",
  "aelder-0150", "aelder-0151", "aelder-0152", "aelder-0153",
  "aelder-0154", "aelder-0155", "aelder-0156", "aelder-0157", "aelder-0158",
  "aelder-0159", "aelder-0160", "aelder-0161", "aelder-0162",
  "aelder-0163", "aelder-0164", "aelder-0165", "aelder-0166",
  "aelder-0167", "aelder-0168", "aelder-0169", "aelder-0170", "aelder-0243",
  "aelder-0237", "aelder-0230", "aelder-0229",
  "aelder-0201", "aelder-0202", "aelder-0203",
  "aelder-0204", "aelder-0205",
  // Strider's Chronicle — art under v6/ paths (see ART_V6_IDS).
  "aelder-0244", "aelder-0245", "aelder-0246", "aelder-0247", "aelder-0248", "aelder-0249",
  "aelder-0250", "aelder-0251", "aelder-0252", "aelder-0253", "aelder-0254", "aelder-0255",
  "aelder-0256", "aelder-0257", "aelder-0258", "aelder-0259", "aelder-0260", "aelder-0261",
  "aelder-0262", "aelder-0263", "aelder-0264", "aelder-0265", "aelder-0266", "aelder-0267",
  "aelder-0268", "aelder-0269", "aelder-0270", "aelder-0271", "aelder-0272", "aelder-0273",
  "aelder-0274", "aelder-0275", "aelder-0276", "aelder-0277", "aelder-0278", "aelder-0279",
  "aelder-0280", "aelder-0281", "aelder-0282", "aelder-0283", "aelder-0284", "aelder-0285",
  "aelder-0286", "aelder-0287", "aelder-0288", "aelder-0289", "aelder-0290", "aelder-0291",
  "aelder-0292", "aelder-0293", "aelder-0294", "aelder-0295", "aelder-0296", "aelder-0297",
  "aelder-0298", "aelder-0299", "aelder-0300", "aelder-0301", "aelder-0302", "aelder-0303",
  "aelder-0304", "aelder-0305", "aelder-0306", "aelder-0307", "aelder-0308", "aelder-0309",
  "aelder-0310", "aelder-0311", "aelder-0312", "aelder-0313", "aelder-0314", "aelder-0315",
  "aelder-0316", "aelder-0317", "aelder-0318", "aelder-0319", "aelder-0320", "aelder-0321",
  "aelder-0322", "aelder-0323", "aelder-0324", "aelder-0325", "aelder-0326", "aelder-0327",
  "aelder-0328", "aelder-0329", "aelder-0330", "aelder-0331", "aelder-0332", "aelder-0333",
  "aelder-0334", "aelder-0335", "aelder-0336", "aelder-0337", "aelder-0338", "aelder-0339",
  "aelder-0340", "aelder-0341", "aelder-0342", "aelder-0343", "aelder-0344", "aelder-0345",
  "aelder-0346", "aelder-0347", "aelder-0348", "aelder-0349", "aelder-0350", "aelder-0351",
  "aelder-0352", "aelder-0353", "aelder-0354", "aelder-0355", "aelder-0356", "aelder-0357",
  "aelder-0358", "aelder-0359", "aelder-0360",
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
return undefined;
}

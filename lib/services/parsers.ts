/**
 * Pure parsers for external API responses (Pl@ntNet, Open Pet Food Facts, openFDA).
 * Kept free of network code so they can be unit-tested with fixture JSON.
 */
import type { IdCandidate } from "@/lib/safety/types";

// ---------------------------------------------------------------------------
// Pl@ntNet v2 identify
// ---------------------------------------------------------------------------
export interface PlantCandidate extends IdCandidate {
  scientificName: string;
  score: number;
  commonNames: string[];
}

export function parsePlantNet(json: unknown, max: number): PlantCandidate[] {
  const results = (json as { results?: unknown[] } | null)?.results;
  if (!Array.isArray(results)) return [];
  const out: PlantCandidate[] = [];
  for (const r of results) {
    const item = r as {
      score?: unknown;
      species?: { scientificNameWithoutAuthor?: unknown; commonNames?: unknown };
    };
    const sci = typeof item.species?.scientificNameWithoutAuthor === "string" ? item.species.scientificNameWithoutAuthor.trim() : "";
    const score = typeof item.score === "number" && Number.isFinite(item.score) ? item.score : NaN;
    if (!sci || Number.isNaN(score)) continue;
    const commonNames = Array.isArray(item.species?.commonNames)
      ? (item.species.commonNames as unknown[]).filter((n): n is string => typeof n === "string")
      : [];
    out.push({ name: sci, scientificName: sci, score: Math.max(0, Math.min(1, score)), commonNames });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, max);
}

// ---------------------------------------------------------------------------
// Open Pet Food Facts v3 product
// ---------------------------------------------------------------------------
export interface PetFoodProduct {
  barcode: string;
  name: string | null;
  brand: string | null;
  ingredientsText: string | null;
  imageUrl: string | null;
  url: string;
}

export type OpffParsed = { found: true; product: PetFoodProduct } | { found: false };

export function opffProductUrl(barcode: string): string {
  return `https://world.openpetfoodfacts.org/product/${barcode}`;
}

export function parseOpff(json: unknown, barcode: string): OpffParsed {
  const body = json as { status?: unknown; product?: Record<string, unknown> } | null;
  if (!body || body.status === "failure" || !body.product || typeof body.product !== "object") return { found: false };
  const p = body.product;
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const ingredients = text(p.ingredients_text_en) ?? text(p.ingredients_text);
  return {
    found: true,
    product: {
      barcode,
      name: text(p.product_name_en) ?? text(p.product_name),
      brand: text(p.brands),
      ingredientsText: ingredients,
      imageUrl: text(p.image_front_small_url) ?? text(p.image_front_url),
      url: opffProductUrl(barcode),
    },
  };
}

// ---------------------------------------------------------------------------
// openFDA drug label
// ---------------------------------------------------------------------------
export interface FdaLabelMatch {
  brandName: string | null;
  genericName: string | null;
  setId: string | null;
  dailyMedUrl: string | null;
}

export function parseOpenFda(json: unknown): FdaLabelMatch | null {
  const first = (json as { results?: unknown[] } | null)?.results?.[0] as
    | { set_id?: unknown; openfda?: { brand_name?: unknown; generic_name?: unknown; spl_set_id?: unknown } }
    | undefined;
  if (!first) return null;
  const pick = (v: unknown) => (Array.isArray(v) && typeof v[0] === "string" ? v[0] : typeof v === "string" ? v : null);
  const setId = pick(first.openfda?.spl_set_id) ?? pick(first.set_id);
  return {
    brandName: pick(first.openfda?.brand_name),
    genericName: pick(first.openfda?.generic_name),
    setId,
    dailyMedUrl: setId ? `https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid=${encodeURIComponent(setId)}` : null,
  };
}

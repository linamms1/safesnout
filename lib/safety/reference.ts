import type { SafetyCategory, SafetyStatus } from "./types";

/** Shape of data/safety_reference.json rows. */
export interface ReferenceFileRow {
  key: string;
  category: string;
  common_names: string[];
  scientific_name: string | null;
  genus: string[] | string | null;
  dog_status: string;
  cat_status: string;
  toxic_principle: string | null;
  symptoms: string | null;
  source_name: string | null;
  source_url: string | null;
  notes: string | null;
}

export interface ReferenceInsertRow {
  ref_key: string;
  category: SafetyCategory;
  common_names: string[];
  scientific_name: string | null;
  genus: string[] | null;
  dog_status: SafetyStatus;
  cat_status: SafetyStatus;
  toxic_principle: string | null;
  symptoms: string | null;
  source_name: string;
  source_url: string;
  notes: string | null;
}

const CATEGORIES: SafetyCategory[] = ["plant", "food", "otc_medication", "ingredient", "household", "human_medication"];
const STATUSES: SafetyStatus[] = ["toxic", "mild", "non_toxic", "unknown"];

export interface BuildResult {
  rows: ReferenceInsertRow[];
  skipped: { key: string; reason: string }[];
}

/**
 * Turn the reference file into rows for safety_reference. Never invents data: rows
 * without a source, or with values outside the allowed sets, are skipped and reported.
 * An unrecognized species status becomes "unknown" (which always means not_sure).
 */
export function buildReferenceRows(file: { rows: ReferenceFileRow[] }): BuildResult {
  const rows: ReferenceInsertRow[] = [];
  const skipped: BuildResult["skipped"] = [];
  const seen = new Set<string>();
  for (const r of file.rows) {
    const key = (r.key ?? "").trim();
    if (!key) {
      skipped.push({ key: "(no key)", reason: "missing key" });
      continue;
    }
    if (seen.has(key)) {
      skipped.push({ key, reason: "duplicate key" });
      continue;
    }
    if (!r.source_name?.trim() || !r.source_url?.trim()) {
      skipped.push({ key, reason: "missing source_name or source_url" });
      continue;
    }
    if (!CATEGORIES.includes(r.category as SafetyCategory)) {
      skipped.push({ key, reason: `unknown category "${r.category}"` });
      continue;
    }
    const names = (r.common_names ?? []).map((n) => n.trim()).filter(Boolean);
    if (names.length === 0) {
      skipped.push({ key, reason: "no common names" });
      continue;
    }
    seen.add(key);
    const genus = r.genus == null ? null : (Array.isArray(r.genus) ? r.genus : [r.genus]).map((g) => g.trim()).filter(Boolean);
    rows.push({
      ref_key: key,
      category: r.category as SafetyCategory,
      common_names: names,
      scientific_name: r.scientific_name?.trim() || null,
      genus: genus && genus.length > 0 ? genus : null,
      dog_status: STATUSES.includes(r.dog_status as SafetyStatus) ? (r.dog_status as SafetyStatus) : "unknown",
      cat_status: STATUSES.includes(r.cat_status as SafetyStatus) ? (r.cat_status as SafetyStatus) : "unknown",
      toxic_principle: r.toxic_principle?.trim() || null,
      symptoms: r.symptoms?.trim() || null,
      source_name: r.source_name.trim(),
      source_url: r.source_url.trim(),
      notes: r.notes?.trim() || null,
    });
  }
  return { rows, skipped };
}

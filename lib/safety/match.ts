import type { Species } from "@/lib/types";
import { binomialOf, genusOf, normalizeName, parseBinomials } from "./normalize";
import type { IdCandidate, ReferenceMatch, SafetyReferenceRow, SafetyStatus } from "./types";

/** Higher = more cautious. "unknown" outranks non_toxic so it can never be hidden behind "safe". */
const STATUS_RANK: Record<SafetyStatus, number> = { toxic: 4, mild: 3, unknown: 2, non_toxic: 1 };

export function statusFor(row: SafetyReferenceRow, species: Species): SafetyStatus {
  return species === "dog" ? row.dog_status : row.cat_status;
}

export function mostSevere(matches: ReferenceMatch[], species: Species): ReferenceMatch | null {
  let best: ReferenceMatch | null = null;
  for (const m of matches) {
    if (!best || STATUS_RANK[statusFor(m.row, species)] > STATUS_RANK[statusFor(best.row, species)]) best = m;
  }
  return best;
}

export function severityRank(status: SafetyStatus): number {
  return STATUS_RANK[status];
}

/**
 * Prepared lookup tables for a set of reference rows. Building them once per request
 * keeps every match an O(1) map lookup.
 */
export interface ReferenceIndex {
  byName: Map<string, SafetyReferenceRow[]>;
  byBinomial: Map<string, SafetyReferenceRow[]>;
  byGenus: Map<string, SafetyReferenceRow[]>;
}

function push(map: Map<string, SafetyReferenceRow[]>, key: string, row: SafetyReferenceRow) {
  const list = map.get(key);
  if (list) {
    if (!list.includes(row)) list.push(row);
  } else map.set(key, [row]);
}

export function buildReferenceIndex(rows: SafetyReferenceRow[]): ReferenceIndex {
  const index: ReferenceIndex = { byName: new Map(), byBinomial: new Map(), byGenus: new Map() };
  for (const row of rows) {
    for (const name of row.common_names) {
      const key = normalizeName(name);
      if (key) push(index.byName, key, row);
    }
    for (const binomial of parseBinomials(row.scientific_name)) push(index.byBinomial, binomial, row);
    for (const genus of row.genus ?? []) {
      const g = genusOf(genus);
      if (g) push(index.byGenus, g, row);
    }
  }
  return index;
}

/**
 * Exact matches (common name or full scientific binomial) win. Only when there is
 * no exact match are genus-level matches returned; the verdict code never turns a
 * genus match into "safe".
 */
export function findMatches(index: ReferenceIndex, candidate: IdCandidate): ReferenceMatch[] {
  const exact = new Set<SafetyReferenceRow>();
  const name = normalizeName(candidate.name);
  for (const row of index.byName.get(name) ?? []) exact.add(row);

  for (const raw of [candidate.scientificName, candidate.name]) {
    const binomial = binomialOf(raw ?? null);
    if (binomial) for (const row of index.byBinomial.get(binomial) ?? []) exact.add(row);
  }
  if (exact.size > 0) return [...exact].map((row) => ({ row, kind: "exact" as const }));

  // Genus-level: only from a scientific name (Pl@ntNet) or a typed single genus word / binomial.
  const genusSource = candidate.scientificName ?? candidate.name;
  const genus = genusOf(genusSource);
  // A typed genus ("Lilium") or binomial ("Lilium longiflorum") of one or two words.
  const looksScientific = Boolean(candidate.scientificName) || /^[A-Za-z-]+(\s+[A-Za-z-]+)?$/.test(candidate.name.trim());
  if (!genus || !looksScientific) return [];
  return (index.byGenus.get(genus) ?? []).map((row) => ({ row, kind: "genus" as const }));
}

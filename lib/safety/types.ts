import type { Species } from "@/lib/types";

export type SafetyStatus = "toxic" | "mild" | "non_toxic" | "unknown";
export type SafetyVerdict = "toxic" | "mild" | "safe" | "not_sure";
export type SafetyCategory = "plant" | "food" | "otc_medication" | "ingredient" | "household" | "human_medication";
export type IdConfidence = "high" | "medium" | "low";

/** A row of public.safety_reference (genus is text[] since the Phase 3 migration). */
export interface SafetyReferenceRow {
  id: string;
  ref_key: string | null;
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

/** How a candidate matched a reference row. Genus matches may never produce "safe". */
export type MatchKind = "exact" | "genus";

export interface ReferenceMatch {
  row: SafetyReferenceRow;
  kind: MatchKind;
}

/** One identification candidate (a typed name, a vision result, or a Pl@ntNet species). */
export interface IdCandidate {
  /** Name as identified (common or scientific). */
  name: string;
  /** Scientific name when the identifier provides one (Pl@ntNet). */
  scientificName?: string | null;
  /** Pl@ntNet score in 0..1; undefined for typed text and vision results. */
  score?: number;
}

export interface VerdictInput {
  species: Species;
  /** "text" = typed name; "vision" = Claude photo identification; "plant" = Pl@ntNet. */
  source: "text" | "vision" | "plant";
  candidates: IdCandidate[];
  /** For vision results: the model's own confidence. */
  confidence?: IdConfidence;
  /** Set when the identification service failed or is not configured. */
  serviceError?: string | null;
}

export interface VerdictResult {
  verdict: SafetyVerdict;
  /** The reference row the verdict came from (null for not_sure without a match). */
  matched: SafetyReferenceRow | null;
  matchKind: MatchKind | null;
  /** Which candidate produced the verdict. */
  candidate: IdCandidate | null;
  /** True when the verdict is a possibility ("might be") rather than the top identification. */
  possible: boolean;
  /** Short machine-readable reason, useful for tests and history. */
  reason:
    | "match"
    | "possible_match"
    | "no_match"
    | "unknown_status"
    | "low_confidence"
    | "genus_only"
    | "service_error"
    | "no_candidates";
}

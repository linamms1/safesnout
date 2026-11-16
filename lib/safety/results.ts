/**
 * Results returned by the Check tab server actions to the client. Plain data only
 * (no functions), so they cross the server/client boundary.
 */
import type { AllergenHit } from "./allergens";
import type { SafetyCategory, SafetyVerdict } from "./types";
import type { FdaLabelMatch, PetFoodProduct } from "@/lib/services/parsers";
import type { Species } from "@/lib/types";

export interface MatchedReference {
  names: string[];
  scientificName: string | null;
  category: SafetyCategory;
  toxicPrinciple: string | null;
  symptoms: string | null;
  notes: string | null;
  sourceName: string;
  sourceUrl: string;
  matchKind: "exact" | "genus";
}

export interface PlantCandidateView {
  scientificName: string;
  commonName: string | null;
  score: number;
  /** Status for the selected species, when the candidate is in the reference data. */
  status: "toxic" | "mild" | "non_toxic" | "unknown" | null;
}

export interface VerdictCheckResult {
  kind: "verdict";
  checkId: string | null;
  petId: string;
  petName: string;
  species: Species;
  inputKind: "text" | "photo";
  input: string;
  /** What was identified (typed name, Claude item name, or Pl@ntNet species). */
  identifiedName: string | null;
  verdict: SafetyVerdict;
  headline: string;
  possible: boolean;
  matched: MatchedReference | null;
  sourceLine: string;
  /** Human-readable identification confidence, e.g. "Typed by you", "Pl@ntNet: 82% match". */
  confidenceText: string;
  candidates: PlantCandidateView[];
  /** Configuration or service problem, shown alongside the not_sure result. */
  serviceError: string | null;
  allergens: AllergenHit[];
  /** Where "Log this" sends the owner: the extra-food form or a health event note. */
  logAs: "food" | "event";
}

export interface ProductCheckResult {
  kind: "product";
  checkId: string | null;
  petId: string;
  petName: string;
  product: PetFoodProduct;
  allergens: AllergenHit[];
  fromCache: boolean;
}

export interface ProductMissingResult {
  kind: "product_missing";
  petId: string;
  barcode: string | null;
  /**
   * not_found = barcode not in Open Pet Food Facts; no_ingredients = product without an
   * ingredient list; manual = the owner chose to check an ingredient list without a barcode.
   */
  reason: "not_found" | "no_ingredients" | "manual";
  product: PetFoodProduct | null;
}

export interface IngredientsCheckResult {
  kind: "ingredients";
  checkId: string | null;
  petId: string;
  petName: string;
  ingredientsText: string;
  productName: string | null;
  barcode: string | null;
  allergens: AllergenHit[];
}

export interface TranscriptionResult {
  kind: "transcription";
  ingredientsText: string;
}

export interface LabelScanResult {
  kind: "label";
  checkId: string | null;
  petId: string;
  fields: { product_name: string; strength: string; count: string; directions: string };
  fda: FdaLabelMatch | null;
}

export interface DosingResult {
  kind: "dosing";
}

export interface ErrorResult {
  kind: "error";
  message: string;
  /** True for a missing key / env var (configuration problem, not a user error). */
  config?: boolean;
}

export type CheckActionResult =
  | VerdictCheckResult
  | ProductCheckResult
  | ProductMissingResult
  | IngredientsCheckResult
  | TranscriptionResult
  | LabelScanResult
  | DosingResult
  | ErrorResult;

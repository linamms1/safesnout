"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeBarcode } from "@/lib/barcode";
import { requireHousehold, requireUser } from "@/lib/household";
import { PHOTO_MAX_BYTES } from "@/lib/rules-config";
import { checkAllergens } from "@/lib/safety/allergens";
import { DOSING_SENTENCE, NO_MATCH_SOURCE, OPFF_ATTRIBUTION, sourceLine, verdictHeadline } from "@/lib/safety/copy";
import { isDosingQuestion } from "@/lib/safety/dosing";
import { buildReferenceIndex, findMatches, mostSevere, statusFor } from "@/lib/safety/match";
import type {
  CheckActionResult,
  ErrorResult,
  LabelScanResult,
  PlantCandidateView,
  VerdictCheckResult,
} from "@/lib/safety/results";
import type { IdCandidate, IdConfidence, SafetyReferenceRow, VerdictInput } from "@/lib/safety/types";
import { decideVerdict } from "@/lib/safety/verdict";
import { findFdaLabel } from "@/lib/services/openfda";
import { lookupProduct } from "@/lib/services/opff";
import type { PlantCandidate } from "@/lib/services/parsers";
import { identifyPlant } from "@/lib/services/plantnet";
import { identifyItem, transcribeIngredients, transcribeMedicationLabel } from "@/lib/services/vision";
import type { Pet } from "@/lib/types";

/*
 * Check tab server actions. RULE 1: identification may come from a model or Pl@ntNet,
 * but every verdict is computed by decideVerdict() from the safety_reference table.
 * Every completed check is recorded in safety_checks (Safety History).
 */

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

async function loadContext(petId: string) {
  const ctx = await requireHousehold();
  const pet = ctx.pets.find((p) => p.id === petId) ?? null;
  const { supabase } = await requireUser();
  return { ctx, pet, supabase };
}

async function loadAllergies(supabase: SupabaseClient, petId: string): Promise<string[]> {
  const { data } = await supabase.from("pet_allergies").select("ingredient_term").eq("pet_id", petId);
  return (data ?? []).map((r) => r.ingredient_term as string);
}

async function loadReferenceIndex(supabase: SupabaseClient) {
  const { data, error } = await supabase.from("safety_reference").select("*");
  if (error) throw new Error(`Could not load the safety reference list: ${error.message}`);
  return buildReferenceIndex((data ?? []) as SafetyReferenceRow[]);
}

interface CheckRow {
  household_id: string;
  pet_id: string;
  check_type: "toxicity" | "barcode" | "ingredients" | "label";
  input_kind: "text" | "photo" | "barcode";
  input_text: string | null;
  identified_name: string | null;
  identification_source: string | null;
  identification_confidence: string | null;
  matched_reference_id: string | null;
  verdict: "toxic" | "mild" | "safe" | "not_sure";
  verdict_text: string;
  source_attribution: string;
}

/** Write the Safety History row. A failed write never changes the result shown. */
async function recordCheck(supabase: SupabaseClient, row: CheckRow): Promise<string | null> {
  const { data, error } = await supabase.from("safety_checks").insert(row).select("id").single();
  if (error) {
    console.error("safety_checks insert failed:", error.message);
    return null;
  }
  revalidatePath("/check/history");
  return data.id as string;
}

async function readPhoto(formData: FormData): Promise<{ bytes: Uint8Array; type: string } | ErrorResult> {
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { kind: "error", message: "Choose or take a photo first." };
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return { kind: "error", message: "Use a JPEG, PNG, or WebP photo." };
  if (file.size > PHOTO_MAX_BYTES) return { kind: "error", message: "That photo is too large. Try a smaller one." };
  return { bytes: new Uint8Array(await file.arrayBuffer()), type: file.type };
}

function petError(): ErrorResult {
  return { kind: "error", message: "Choose a pet in this household first." };
}

// ---------------------------------------------------------------------------
// Toxicity checks (typed name or photo)
// ---------------------------------------------------------------------------

interface VerdictRun {
  pet: Pet;
  householdId: string;
  supabase: SupabaseClient;
  input: VerdictInput;
  inputKind: "text" | "photo";
  inputText: string;
  identificationSource: "typed" | "claude_vision" | "plantnet";
  confidenceValue: string | null;
  confidenceText: string;
  plantCandidates?: PlantCandidate[];
  allergenText: string | null;
  identifiedCategory?: string;
}

async function runVerdict(run: VerdictRun): Promise<VerdictCheckResult> {
  const { pet, supabase, input } = run;
  const index = await loadReferenceIndex(supabase);
  const result = decideVerdict(index, input);

  const plantName = (c: IdCandidate | null) => {
    const pc = run.plantCandidates?.find((p) => p === c || p.scientificName === c?.scientificName);
    return pc ? (pc.commonNames[0] ? `${pc.commonNames[0]} (${pc.scientificName})` : pc.scientificName) : null;
  };
  const topCandidate = input.candidates[0] ?? null;
  const shownCandidate = result.candidate ?? topCandidate;
  const identifiedName = shownCandidate ? (plantName(shownCandidate) ?? shownCandidate.name) : null;
  const headlineName = result.matched
    ? (input.source === "plant" ? plantName(result.candidate) : null) ?? shownCandidate?.name ?? result.matched.common_names[0]
    : identifiedName;
  const headline = verdictHeadline(result.verdict, headlineName, pet.species, result.possible);
  const source = result.matched ? sourceLine(result.matched.source_name) : NO_MATCH_SOURCE;

  const candidates: PlantCandidateView[] = (run.plantCandidates ?? []).slice(0, 5).map((c) => {
    const m = mostSevere(findMatches(index, c), pet.species);
    return {
      scientificName: c.scientificName,
      commonName: c.commonNames[0] ?? null,
      score: c.score,
      status: m ? statusFor(m.row, pet.species) : null,
    };
  });

  const allergies = run.allergenText ? await loadAllergies(supabase, pet.id) : [];
  const allergens = run.allergenText ? checkAllergens(run.allergenText, allergies, pet.name) : [];

  const checkId = await recordCheck(supabase, {
    household_id: run.householdId,
    pet_id: pet.id,
    check_type: "toxicity",
    input_kind: run.inputKind,
    input_text: run.inputText,
    identified_name: identifiedName,
    identification_source: input.serviceError ? `${run.identificationSource} (error)` : run.identificationSource,
    identification_confidence: run.confidenceValue,
    matched_reference_id: result.matched?.id ?? null,
    verdict: result.verdict,
    verdict_text: headline,
    source_attribution: source,
  });

  const isFood = result.matched?.category === "food" || run.identifiedCategory === "food" || (run.inputKind === "text" && !result.matched);
  return {
    kind: "verdict",
    checkId,
    petId: pet.id,
    petName: pet.name,
    species: pet.species,
    inputKind: run.inputKind,
    input: run.inputText,
    identifiedName,
    verdict: result.verdict,
    headline,
    possible: result.possible,
    matched: result.matched
      ? {
          names: result.matched.common_names,
          scientificName: result.matched.scientific_name,
          category: result.matched.category,
          toxicPrinciple: result.matched.toxic_principle,
          symptoms: result.matched.symptoms,
          notes: result.matched.notes,
          sourceName: result.matched.source_name,
          sourceUrl: result.matched.source_url,
          matchKind: result.matchKind ?? "exact",
        }
      : null,
    sourceLine: source,
    confidenceText: run.confidenceText,
    candidates,
    serviceError: input.serviceError ?? null,
    allergens,
    logAs: isFood ? "food" : "event",
  };
}

/** Check a typed food, plant, or medication ingredient name. */
export async function checkText(petId: string, rawText: string): Promise<CheckActionResult> {
  const text = rawText.trim().replace(/\s+/g, " ");
  if (!text) return { kind: "error", message: "Type the name of a food, plant, or medication." };
  if (text.length > 200) return { kind: "error", message: "Keep it under 200 characters: just the item's name." };
  // Rule 5: dosing questions are never answered, and no lookup is made.
  if (isDosingQuestion(text)) return { kind: "dosing" };

  const { ctx, pet, supabase } = await loadContext(petId);
  if (!pet) return petError();
  return runVerdict({
    pet,
    householdId: ctx.household.id,
    supabase,
    input: { species: pet.species, source: "text", candidates: [{ name: text }] },
    inputKind: "text",
    inputText: text,
    identificationSource: "typed",
    confidenceValue: "high",
    confidenceText: "Typed by you (exact name match only)",
    allergenText: text,
  });
}

/** Check a photo: kind "plant" uses Pl@ntNet, kind "item" uses Claude identification. */
export async function checkPhoto(formData: FormData): Promise<CheckActionResult> {
  const petId = String(formData.get("pet_id") ?? "");
  const kind = formData.get("kind") === "plant" ? "plant" : "item";
  const photo = await readPhoto(formData);
  if ("kind" in photo) return photo;
  const { ctx, pet, supabase } = await loadContext(petId);
  if (!pet) return petError();
  const base = { pet, householdId: ctx.household.id, supabase, inputKind: "photo" as const };

  if (kind === "plant") {
    const id = await identifyPlant(new Blob([photo.bytes as BlobPart], { type: photo.type }));
    if (!id.ok) {
      return runVerdict({
        ...base,
        input: { species: pet.species, source: "plant", candidates: [], serviceError: id.error },
        inputText: "Plant photo",
        identificationSource: "plantnet",
        confidenceValue: null,
        confidenceText: id.kind === "not_found" ? "Pl@ntNet did not recognize a plant" : "Plant identification unavailable",
        allergenText: null,
      });
    }
    const top = id.candidates[0];
    return runVerdict({
      ...base,
      input: { species: pet.species, source: "plant", candidates: id.candidates },
      inputText: "Plant photo",
      identificationSource: "plantnet",
      confidenceValue: top.score.toFixed(2),
      confidenceText: `Pl@ntNet: ${Math.round(top.score * 100)}% match for ${top.scientificName}`,
      plantCandidates: id.candidates,
      allergenText: null,
    });
  }

  const id = await identifyItem(photo.bytes, photo.type);
  if (!id.ok) {
    return runVerdict({
      ...base,
      input: { species: pet.species, source: "vision", candidates: [], serviceError: id.error },
      inputText: "Item photo",
      identificationSource: "claude_vision",
      confidenceValue: null,
      confidenceText: "Photo identification unavailable",
      allergenText: null,
    });
  }
  const confidence: IdConfidence = id.data.confidence;
  return runVerdict({
    ...base,
    input: {
      species: pet.species,
      source: "vision",
      candidates: id.data.item_name.trim() ? [{ name: id.data.item_name }] : [],
      confidence,
    },
    inputText: "Item photo",
    identificationSource: "claude_vision",
    confidenceValue: confidence,
    confidenceText: `Photo identification: ${confidence} confidence${confidence === "high" ? "" : " (only high confidence can give a verdict)"}`,
    allergenText: id.data.category === "food" ? `${id.data.item_name}. ${id.data.visible_text}` : null,
    identifiedCategory: id.data.category,
  });
}

// ---------------------------------------------------------------------------
// Pet food barcode, ingredient fallback, and allergen cross-check
// ---------------------------------------------------------------------------

export async function lookupBarcode(petId: string, rawCode: string): Promise<CheckActionResult> {
  const code = normalizeBarcode(rawCode);
  if (!code.ok) return { kind: "error", message: code.error };
  const { ctx, pet, supabase } = await loadContext(petId);
  if (!pet) return petError();

  const lookup = await lookupProduct(code.code);
  if (!lookup.ok) return { kind: "error", message: lookup.error, config: lookup.kind === "config" };

  const record = (identified: string | null, verdictText: string) =>
    recordCheck(supabase, {
      household_id: ctx.household.id,
      pet_id: pet.id,
      check_type: "barcode",
      input_kind: "barcode",
      input_text: code.code,
      identified_name: identified,
      identification_source: "open_pet_food_facts",
      identification_confidence: null,
      matched_reference_id: null,
      verdict: "not_sure",
      verdict_text: verdictText,
      source_attribution: `Source: ${OPFF_ATTRIBUTION}`,
    });

  if (!lookup.found) {
    await record(null, `Barcode ${code.code} was not found in Open Pet Food Facts.`);
    return { kind: "product_missing", petId: pet.id, barcode: code.code, reason: "not_found", product: null };
  }
  const product = lookup.product;
  if (!product.ingredientsText) {
    await record(product.name, `${product.name ?? "Product"} has no ingredient list in Open Pet Food Facts.`);
    return { kind: "product_missing", petId: pet.id, barcode: code.code, reason: "no_ingredients", product };
  }
  const allergens = checkAllergens(product.ingredientsText, await loadAllergies(supabase, pet.id), pet.name);
  const checkId = await record(product.name, allergenSummary(allergens, pet.name));
  return { kind: "product", checkId, petId: pet.id, petName: pet.name, product, allergens, fromCache: lookup.fromCache };
}

function allergenSummary(hits: ReturnType<typeof checkAllergens>, petName: string): string {
  if (hits.length === 0) return `Ingredients checked: none of ${petName}'s logged allergens were found in the listed ingredients.`;
  return `Allergen warning: ${hits.map((h) => h.message).join(" ")}`;
}

/** Transcribe an ingredient-list photo for the owner to review. Nothing is saved yet. */
export async function transcribeIngredientPhoto(formData: FormData): Promise<CheckActionResult> {
  const photo = await readPhoto(formData);
  if ("kind" in photo) return photo;
  await requireHousehold();
  const res = await transcribeIngredients(photo.bytes, photo.type);
  if (!res.ok) return { kind: "error", message: res.error, config: res.kind === "config" };
  const text = res.data.ingredients_text?.trim() ?? "";
  if (!text) return { kind: "error", message: "No ingredient list could be read. Type it in, or try a clearer photo." };
  return { kind: "transcription", ingredientsText: text };
}

/** Allergen cross-check on ingredient text the owner has confirmed. */
export async function checkIngredients(input: {
  petId: string;
  text: string;
  productName?: string | null;
  barcode?: string | null;
  fromPhoto?: boolean;
}): Promise<CheckActionResult> {
  const text = input.text.trim();
  if (!text) return { kind: "error", message: "Add the ingredient list first." };
  if (text.length > 4000) return { kind: "error", message: "That ingredient list is too long (4000 characters max)." };
  const { ctx, pet, supabase } = await loadContext(input.petId);
  if (!pet) return petError();
  const allergens = checkAllergens(text, await loadAllergies(supabase, pet.id), pet.name);
  const checkId = await recordCheck(supabase, {
    household_id: ctx.household.id,
    pet_id: pet.id,
    check_type: "ingredients",
    input_kind: input.barcode ? "barcode" : input.fromPhoto ? "photo" : "text",
    input_text: input.barcode ?? null,
    identified_name: input.productName?.trim() || "Ingredient list",
    identification_source: input.fromPhoto ? "claude_vision_transcription (owner confirmed)" : "typed by owner",
    identification_confidence: null,
    matched_reference_id: null,
    verdict: "not_sure",
    verdict_text: allergenSummary(allergens, pet.name),
    source_attribution: input.fromPhoto ? "Source: ingredient list photo, confirmed by you" : "Source: ingredient list typed by you",
  });
  return {
    kind: "ingredients",
    checkId,
    petId: pet.id,
    petName: pet.name,
    ingredientsText: text,
    productName: input.productName ?? null,
    barcode: input.barcode ?? null,
    allergens,
  };
}

// ---------------------------------------------------------------------------
// Medication label scan (transcription only, rule 5)
// ---------------------------------------------------------------------------

export async function scanMedicationLabel(formData: FormData): Promise<CheckActionResult> {
  const petId = String(formData.get("pet_id") ?? "");
  const photo = await readPhoto(formData);
  if ("kind" in photo) return photo;
  const { ctx, pet, supabase } = await loadContext(petId);
  if (!pet) return petError();

  const res = await transcribeMedicationLabel(photo.bytes, photo.type);
  if (!res.ok) return { kind: "error", message: res.error, config: res.kind === "config" };
  const clean = (v: string | null) => v?.trim() ?? "";
  const fields: LabelScanResult["fields"] = {
    product_name: clean(res.data.product_name),
    strength: clean(res.data.strength),
    count: clean(res.data.count),
    directions: clean(res.data.directions),
  };
  const fda = await findFdaLabel(fields.product_name || null);
  const fdaText = fda ? `; Matched FDA label: ${[fda.brandName, fda.genericName].filter(Boolean).join(" / ")}` : "";
  const checkId = await recordCheck(supabase, {
    household_id: ctx.household.id,
    pet_id: pet.id,
    check_type: "label",
    input_kind: "photo",
    input_text: "Medication label photo",
    identified_name: fields.product_name || null,
    identification_source: "claude_vision_transcription",
    identification_confidence: null,
    matched_reference_id: null,
    verdict: "not_sure",
    verdict_text: `Label transcribed for you to confirm. SafeSnout gives no dose. ${DOSING_SENTENCE}`,
    source_attribution: `Source: transcribed from your label photo${fdaText}`,
  });
  return { kind: "label", checkId, petId: pet.id, fields, fda };
}

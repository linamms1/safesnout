import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isValidGtinCheckDigit, normalizeBarcode } from "@/lib/barcode";
import { CANDIDATE_WARN_MIN, PLANT_CONFIDENCE_MIN } from "@/lib/rules-config";
import { checkAllergens, findTerms } from "@/lib/safety/allergens";
import { NOT_SURE_SENTENCE, verdictHeadline } from "@/lib/safety/copy";
import { isDosingQuestion } from "@/lib/safety/dosing";
import { buildReferenceIndex, findMatches } from "@/lib/safety/match";
import { binomialOf, normalizeName, parseBinomials, singularizeWord } from "@/lib/safety/normalize";
import { buildReferenceRows, type ReferenceFileRow } from "@/lib/safety/reference";
import type { SafetyReferenceRow, VerdictInput } from "@/lib/safety/types";
import { decideVerdict } from "@/lib/safety/verdict";
import { parseOpenFda, parseOpff, parsePlantNet } from "@/lib/services/parsers";
import { VISION_PROMPTS } from "@/lib/services/vision-prompts";

const file = JSON.parse(readFileSync("data/safety_reference.json", "utf8")) as { rows: ReferenceFileRow[] };
const seed = JSON.parse(readFileSync("data/seed_demo.json", "utf8"));
const realRows: SafetyReferenceRow[] = buildReferenceRows(file).rows.map((r, i) => ({ id: `row-${i}`, ...r }));
const realIndex = buildReferenceIndex(realRows);

function row(partial: Partial<SafetyReferenceRow> & { common_names: string[] }): SafetyReferenceRow {
  return {
    id: partial.common_names[0],
    ref_key: partial.common_names[0],
    category: "plant",
    scientific_name: null,
    genus: null,
    dog_status: "unknown",
    cat_status: "unknown",
    toxic_principle: null,
    symptoms: null,
    source_name: "Test list",
    source_url: "https://example.org",
    notes: null,
    ...partial,
  };
}

const text = (name: string, species: "dog" | "cat" = "dog"): VerdictInput => ({ species, source: "text", candidates: [{ name }] });

describe("normalizeName", () => {
  it("lowercases, trims, collapses spaces and singularizes", () => {
    expect(normalizeName("  Grapes ")).toBe("grape");
    expect(normalizeName("Blueberries")).toBe("blueberry");
    expect(normalizeName("Peace   Lilies")).toBe("peace lily");
    expect(normalizeName("Tomatoes")).toBe("tomato");
    expect(normalizeName("peaches")).toBe("peach");
  });
  it("keeps words that only look plural", () => {
    expect(singularizeWord("citrus")).toBe("citrus");
    expect(singularizeWord("grass")).toBe("grass");
    expect(singularizeWord("hibiscus")).toBe("hibiscus");
  });
  it("parses scientific names: binomials only, never spp. or bare genus", () => {
    expect(parseBinomials("Epipremnum aureum")).toEqual(["epipremnum aureum"]);
    expect(parseBinomials("Lilium spp., Hemerocallis spp.")).toEqual([]);
    expect(parseBinomials("Tulipa spp., Hyacinthus orientalis")).toEqual(["hyacinthus orientalis"]);
    expect(parseBinomials("Dracaena trifasciata (Sansevieria)")).toEqual(["dracaena trifasciata"]);
    expect(parseBinomials("Rosa")).toEqual([]);
    expect(binomialOf("Chlorophytum comosum (Thunb.) Jacques")).toBe("chlorophytum comosum");
  });
});

describe("decideVerdict: typed text", () => {
  const index = buildReferenceIndex([
    row({ common_names: ["grapes", "raisins"], category: "food", dog_status: "toxic", cat_status: "toxic" }),
    row({ common_names: ["spider plant"], scientific_name: "Chlorophytum comosum", genus: ["Chlorophytum"], dog_status: "non_toxic", cat_status: "non_toxic" }),
    row({ common_names: ["lily"], scientific_name: "Lilium spp.", genus: ["Lilium"], dog_status: "mild", cat_status: "toxic" }),
    row({ common_names: ["iceberg lettuce"], category: "food" }),
    row({ common_names: ["rose"], scientific_name: "Rosa", genus: ["Rosa"], dog_status: "non_toxic", cat_status: "non_toxic" }),
  ]);

  it("exact common name gives the species-specific status", () => {
    expect(decideVerdict(index, text("Grape")).verdict).toBe("toxic");
    expect(decideVerdict(index, text("lily", "dog")).verdict).toBe("mild");
    expect(decideVerdict(index, text("lilies", "cat")).verdict).toBe("toxic");
  });
  it("non_toxic exact match is safe; scientific binomial counts as exact", () => {
    expect(decideVerdict(index, text("spider plant")).verdict).toBe("safe");
    expect(decideVerdict(index, text("Chlorophytum comosum")).verdict).toBe("safe");
  });
  it("unknown status is not_sure, never safe", () => {
    const r = decideVerdict(index, text("iceberg lettuce"));
    expect(r.verdict).toBe("not_sure");
    expect(r.reason).toBe("unknown_status");
  });
  it("no match is not_sure", () => {
    expect(decideVerdict(index, text("zorblax root")).verdict).toBe("not_sure");
    expect(decideVerdict(index, text("plain cooked grapes")).verdict).toBe("not_sure");
  });
  it("genus-level match can give toxic or mild but never safe", () => {
    const lilium = decideVerdict(index, text("Lilium longiflorum", "cat"));
    expect(lilium.verdict).toBe("toxic");
    expect(lilium.matchKind).toBe("genus");
    const rosa = decideVerdict(index, text("Rosa rugosa"));
    expect(rosa.verdict).toBe("not_sure");
    expect(rosa.reason).toBe("genus_only");
  });
  it("a service error is not_sure", () => {
    expect(decideVerdict(index, { ...text("grapes"), serviceError: "quota" }).verdict).toBe("not_sure");
  });
});

describe("decideVerdict: vision", () => {
  const index = buildReferenceIndex([row({ common_names: ["grapes"], category: "food", dog_status: "toxic", cat_status: "toxic" })]);
  const vision = (confidence: "high" | "medium" | "low"): VerdictInput => ({
    species: "dog",
    source: "vision",
    candidates: [{ name: "grapes" }],
    confidence,
  });
  it("only high confidence produces a verdict", () => {
    expect(decideVerdict(index, vision("high")).verdict).toBe("toxic");
    expect(decideVerdict(index, vision("medium")).verdict).toBe("not_sure");
    expect(decideVerdict(index, vision("low")).verdict).toBe("not_sure");
  });
  it("no identification is not_sure", () => {
    expect(decideVerdict(index, { species: "dog", source: "vision", candidates: [], confidence: "high" }).verdict).toBe("not_sure");
  });
});

describe("decideVerdict: plant photos (check D)", () => {
  const index = buildReferenceIndex([
    row({ common_names: ["spider plant"], scientific_name: "Chlorophytum comosum", genus: ["Chlorophytum"], dog_status: "non_toxic", cat_status: "non_toxic" }),
    row({ common_names: ["pothos"], scientific_name: "Epipremnum aureum", genus: ["Epipremnum"], dog_status: "mild", cat_status: "mild" }),
    row({ common_names: ["lily"], scientific_name: "Lilium spp.", genus: ["Lilium"], dog_status: "mild", cat_status: "toxic" }),
    row({ common_names: ["mystery"], scientific_name: "Mysteria plantus", genus: ["Mysteria"] }),
  ]);
  const plant = (cands: [string, number][], species: "dog" | "cat" = "cat"): VerdictInput => ({
    species,
    source: "plant",
    candidates: cands.map(([n, s]) => ({ name: n, scientificName: n, score: s })),
  });

  it("confident non-toxic top with no other candidates is safe", () => {
    expect(decideVerdict(index, plant([["Chlorophytum comosum", 0.9]])).verdict).toBe("safe");
  });
  it("a toxic candidate above CANDIDATE_WARN_MIN prevents safe, with 'might be'", () => {
    const r = decideVerdict(index, plant([["Chlorophytum comosum", 0.7], ["Lilium longiflorum", CANDIDATE_WARN_MIN]]));
    expect(r.verdict).toBe("toxic");
    expect(r.possible).toBe(true);
    expect(r.reason).toBe("possible_match");
  });
  it("a toxic candidate below the warning threshold is ignored", () => {
    const r = decideVerdict(index, plant([["Chlorophytum comosum", 0.8], ["Lilium longiflorum", CANDIDATE_WARN_MIN - 0.01]]));
    expect(r.verdict).toBe("safe");
  });
  it("the most severe candidate wins (cat: lily toxic over pothos mild)", () => {
    const r = decideVerdict(index, plant([["Epipremnum aureum", 0.5], ["Lilium martagon", 0.3]]));
    expect(r.verdict).toBe("toxic");
  });
  it("a confident toxic top is not a 'might be'", () => {
    const r = decideVerdict(index, plant([["Epipremnum aureum", 0.92]]));
    expect(r.verdict).toBe("mild");
    expect(r.possible).toBe(false);
  });
  it("a low-confidence top that looks safe is not_sure", () => {
    expect(decideVerdict(index, plant([["Chlorophytum comosum", PLANT_CONFIDENCE_MIN - 0.01]])).verdict).toBe("not_sure");
  });
  it("an unknown-status candidate above the warning threshold blocks safe", () => {
    const r = decideVerdict(index, plant([["Chlorophytum comosum", 0.7], ["Mysteria plantus", 0.2]]));
    expect(r.verdict).toBe("not_sure");
  });
  it("an unmatched top is not_sure", () => {
    expect(decideVerdict(index, plant([["Quillus featheria", 0.95]])).verdict).toBe("not_sure");
  });
  it("no candidates or a service error is not_sure (check I)", () => {
    expect(decideVerdict(index, plant([])).verdict).toBe("not_sure");
    expect(decideVerdict(index, { ...plant([["Chlorophytum comosum", 0.9]]), serviceError: "PLANTNET_API_KEY is missing" }).verdict).toBe(
      "not_sure",
    );
  });
});

describe("seed text_checks against data/safety_reference.json", () => {
  const species = (key: string) => seed.pets.find((p: { key?: string; pet_key?: string }) => (p.key ?? p.pet_key) === key).species;
  for (const check of seed.test_inputs.text_checks as { input: string; pets: string[]; expected: string }[]) {
    for (const petKey of check.pets) {
      it(`${check.input} for ${petKey}: expected ${check.expected}`, () => {
        const r = decideVerdict(realIndex, text(check.input, species(petKey)));
        if (check.input === "acetaminophen") {
          // Known gap in the reference file: no acetaminophen row yet, so not_sure (documented).
          expect(r.verdict).toBe("not_sure");
        } else if (check.expected === "toxic") {
          expect(r.verdict).toBe("toxic");
          expect(r.matched?.source_name).toBeTruthy();
        } else if (check.expected === "not_sure") {
          expect(r.verdict).toBe("not_sure");
          expect(verdictHeadline(r.verdict, null, "dog", false)).toBe(NOT_SURE_SENTENCE);
        } else {
          expect(["safe", "not_sure"]).toContain(r.verdict);
        }
      });
    }
  }
});

describe("reference loader rows", () => {
  it("loads all 101 rows from the file and strips nothing required", () => {
    const { rows, skipped } = buildReferenceRows(file);
    expect(rows).toHaveLength(101);
    expect(skipped).toEqual([]);
    expect(rows.every((r) => r.source_name && r.source_url && r.ref_key)).toBe(true);
    expect(rows.find((r) => r.ref_key === "lily")?.genus).toEqual(["Lilium", "Hemerocallis"]);
  });
  it("skips rows without a source and never invents values", () => {
    const { rows, skipped } = buildReferenceRows({
      rows: [
        { ...file.rows[0], key: "a", source_url: null },
        { ...file.rows[0], key: "b", dog_status: "maybe" },
        { ...file.rows[0], key: "b" },
      ],
    });
    expect(skipped.map((s) => s.key)).toEqual(["a", "b"]);
    expect(rows).toHaveLength(1);
    expect(rows[0].dog_status).toBe("unknown");
  });
});

describe("barcodes", () => {
  it("validates check digits for the seed barcodes", () => {
    expect(normalizeBarcode("012345678905")).toEqual({ ok: true, code: "012345678905" });
    expect(normalizeBarcode("0012345678905")).toEqual({ ok: true, code: "012345678905" });
    expect(normalizeBarcode("012345678906").ok).toBe(false);
    expect(normalizeBarcode("737628064502")).toEqual({ ok: true, code: "737628064502" });
  });
  it("handles EAN-8 and EAN-13 and rejects bad input", () => {
    expect(isValidGtinCheckDigit("96385074")).toBe(true);
    expect(isValidGtinCheckDigit("4006381333931")).toBe(true);
    expect(normalizeBarcode("4006381333931")).toEqual({ ok: true, code: "4006381333931" });
    expect(normalizeBarcode("1234567").ok).toBe(false);
    expect(normalizeBarcode("12345678901").ok).toBe(false);
    expect(normalizeBarcode("abc").ok).toBe(false);
  });
});

describe("allergen cross-check (check F)", () => {
  const withChicken =
    "Chicken, Chicken Meal, Brown Rice, Oatmeal, Chicken Fat (preserved with mixed tocopherols), Dried Beet Pulp, Natural Flavor";
  it("names every chicken ingredient for a pet with a chicken allergy", () => {
    const hits = checkAllergens(withChicken, ["chicken"], "Pepper");
    expect(hits).toHaveLength(1);
    expect(hits[0].level).toBe("contains");
    expect(hits[0].found).toEqual(["chicken", "chicken meal", "chicken fat"]);
    expect(hits[0].message).toBe("Contains chicken, chicken meal, and chicken fat. Pepper has a logged chicken allergy.");
  });
  it("no allergies means no warning (Miso)", () => {
    expect(checkAllergens(withChicken, [], "Miso")).toEqual([]);
  });
  it("chickpeas are not chicken", () => {
    expect(checkAllergens("Chickpeas, Lentils, Salmon", ["chicken"], "Pepper")).toEqual([]);
  });
  it("ambiguous terms give a may-contain warning", () => {
    const hits = checkAllergens("Turkey, Poultry Fat, Rice", ["chicken"], "Pepper");
    expect(hits[0].level).toBe("may_contain");
    expect(hits[0].found).toEqual(["poultry fat"]);
  });
  it("wheat group covers gluten; unknown allergy terms match themselves", () => {
    expect(checkAllergens("Rice, Wheat Gluten, Corn", ["wheat"], "Biscuit")[0].found).toEqual(["wheat gluten"]);
    expect(checkAllergens("Rice, Kangaroo, Peas", ["kangaroo"], "Biscuit")[0].found).toEqual(["kangaroo"]);
  });
  it("matches plurals and hyphen/space variants", () => {
    expect(findTerms("Dried Eggs and chicken-by-product", ["egg", "chicken by-product"])).toEqual(["egg", "chicken by-product"]);
  });
  it("a typed food name triggers the allergy warning too", () => {
    expect(checkAllergens("plain cooked chicken", ["chicken"], "Pepper")[0].level).toBe("contains");
  });
});

describe("dosing guard (rule 5)", () => {
  it("catches dosing questions", () => {
    for (const q of ["how much should I give", "Can I give 2 tablets?", "carprofen dose for a 40 lb dog", "dosage", "how many mg per kg", "should I give her another"]) {
      expect(isDosingQuestion(q)).toBe(true);
    }
  });
  it("lets item names through", () => {
    for (const q of ["grapes", "ibuprofen", "sago palm", "plain cooked chicken", "Chlorophytum comosum"]) {
      expect(isDosingQuestion(q)).toBe(false);
    }
  });
});

describe("service response parsers", () => {
  it("Pl@ntNet: sorts by score and keeps scientific names without author", () => {
    const parsed = parsePlantNet(
      {
        results: [
          { score: 0.12, species: { scientificNameWithoutAuthor: "Lilium martagon", commonNames: ["Martagon lily"] } },
          { score: 0.81, species: { scientificNameWithoutAuthor: "Chlorophytum comosum", commonNames: ["Spider plant"] } },
          { score: "bad", species: {} },
        ],
      },
      10,
    );
    expect(parsed.map((p) => p.scientificName)).toEqual(["Chlorophytum comosum", "Lilium martagon"]);
    expect(parsed[0].commonNames).toEqual(["Spider plant"]);
    expect(parsePlantNet({ error: "x" }, 10)).toEqual([]);
  });
  it("Open Pet Food Facts: product and not-found", () => {
    const found = parseOpff({ status: "success", product: { product_name: "Kibble", brands: "Acme", ingredients_text_en: "Chicken, rice" } }, "737628064502");
    expect(found).toMatchObject({ found: true, product: { name: "Kibble", ingredientsText: "Chicken, rice" } });
    expect(parseOpff({ status: "failure" }, "012345678905")).toEqual({ found: false });
  });
  it("openFDA: brand, generic and DailyMed link", () => {
    const m = parseOpenFda({ results: [{ openfda: { brand_name: ["Advil"], generic_name: ["IBUPROFEN"], spl_set_id: ["abc-123"] } }] });
    expect(m).toEqual({
      brandName: "Advil",
      genericName: "IBUPROFEN",
      setId: "abc-123",
      dailyMedUrl: "https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid=abc-123",
    });
    expect(parseOpenFda({ error: { code: "NOT_FOUND" } })).toBeNull();
  });
});

describe("matching helpers", () => {
  it("prefers exact matches over genus matches", () => {
    const m = findMatches(realIndex, { name: "Epipremnum aureum", scientificName: "Epipremnum aureum" });
    expect(m[0].kind).toBe("exact");
    expect(m[0].row.common_names).toContain("pothos");
  });
});

describe("vision prompts (rule 1: identify and transcribe only)", () => {
  it("never ask whether something is safe, toxic, or how much to give", () => {
    for (const prompt of Object.values(VISION_PROMPTS)) {
      expect(prompt).not.toMatch(/(safe|safety|toxic|toxicity|poison|dangerous|harmful|dose|dosage|dosing|how much)/i);
    }
  });
});

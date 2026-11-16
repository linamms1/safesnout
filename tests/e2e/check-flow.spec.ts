/**
 * Phase 3 acceptance checks for the Check tab, in a phone-sized browser against the
 * hosted Supabase project (safety_reference must be loaded: npm run load:reference).
 *  A. A typed food from the reference data gives the right verdict for the species, with a source.
 *  B. A made-up item gives exactly the not_sure sentence.
 *  E. Bad check digit is rejected with no lookup; a barcode photo is decoded and normalized
 *     (not-found -> ingredient-photo fallback, or a configuration error if OPFF_CONTACT_EMAIL is unset).
 *  F. Chicken ingredients for a pet with a chicken allergy show the allergen warning.
 *  H. Every check appears in Safety History with its source.
 *  +  Dosing questions are refused. Live (only with keys): G label scan, ingredient photo,
 *     OTC medicine photo.
 */
import { expect, test, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DOSING_SENTENCE, NOT_SURE_SENTENCE } from "../../lib/safety/copy";
import { adminClient, cleanup, createTestUser, hasSupabaseEnv, type TestUser } from "../helpers/supabase";

test.skip(!hasSupabaseEnv, "Supabase env vars are not set");
test.describe.configure({ mode: "serial" });

const hasAnthropic = Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_MODEL);
const hasOpffContact = Boolean(process.env.OPFF_CONTACT_EMAIL);

let admin: SupabaseClient;
let a: TestUser;
let householdId = "";
let pepperId = "";
let misoId = "";

async function signIn(page: Page, user: TestUser) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/today/);
}

async function typeCheck(page: Page, petId: string, text: string) {
  await page.goto(`/check?pet=${petId}`);
  await page.getByLabel("Food, plant, or medication name").fill(text);
  await page.getByRole("button", { name: "Check", exact: true }).click();
}

const historyCount = async () =>
  (await admin.from("safety_checks").select("id", { count: "exact", head: true }).eq("household_id", householdId)).count ?? 0;

test.beforeAll(async () => {
  admin = adminClient();
  const ref = await admin.from("safety_reference").select("id", { count: "exact", head: true });
  if (!ref.count) throw new Error("safety_reference is empty: run npm run load:reference first");
  a = await createTestUser(admin, "p3a");
  const created = await a.client.rpc("create_household", {
    p_name: "Phase 3 E2E",
    p_timezone: "America/Chicago",
    p_display_name: "Alex",
  });
  if (created.error) throw created.error;
  householdId = created.data as string;
  const pets = await a.client
    .from("pets")
    .insert([
      { household_id: householdId, name: "Pepper", species: "dog" },
      { household_id: householdId, name: "Miso", species: "cat" },
    ])
    .select("id, name");
  if (pets.error) throw pets.error;
  pepperId = pets.data.find((p) => p.name === "Pepper")!.id;
  misoId = pets.data.find((p) => p.name === "Miso")!.id;
  const allergy = await a.client.from("pet_allergies").insert({ pet_id: pepperId, ingredient_term: "chicken" });
  if (allergy.error) throw allergy.error;
});

test.afterAll(async () => {
  await cleanup(admin, [a], householdId ? [householdId] : []);
});

test("A: grapes are toxic for a dog, with the emergency line and source", async ({ page }) => {
  await signIn(page, a);
  await typeCheck(page, pepperId, "grapes");
  const card = page.getByTestId("verdict-result");
  await expect(card.getByTestId("verdict-badge")).toHaveAttribute("data-verdict", "toxic");
  await expect(card.getByTestId("verdict-headline")).toHaveText("Grapes is toxic to dogs.");
  await expect(card.getByTestId("source-line")).toContainText("Source: ASPCA");
  await expect(card.getByRole("link", { name: "(888) 426-4435" })).toHaveAttribute("href", "tel:+18884264435");
  await expect(card).toContainText("A consultation fee may apply.");
  await expect(page.getByRole("link", { name: /Pet poison emergency\?/ })).toHaveAttribute("href", "tel:+18884264435");

  // Species-specific: lily is mild for dogs but toxic for cats in the reference data.
  await typeCheck(page, misoId, "lily");
  await expect(page.getByTestId("verdict-badge")).toHaveAttribute("data-verdict", "toxic");
  await expect(page.getByTestId("verdict-headline")).toContainText("toxic to cats");

  // A non-toxic exact match is "safe".
  await typeCheck(page, misoId, "spider plant");
  await expect(page.getByTestId("verdict-badge")).toHaveAttribute("data-verdict", "safe");
});

test("B: a made-up item returns exactly the not-sure sentence", async ({ page }) => {
  await signIn(page, a);
  await typeCheck(page, pepperId, "zorblax root");
  const card = page.getByTestId("verdict-result");
  await expect(card.getByTestId("verdict-badge")).toHaveAttribute("data-verdict", "not_sure");
  await expect(card.getByTestId("verdict-headline")).toHaveText(NOT_SURE_SENTENCE);
  await expect(card.getByTestId("source-line")).toHaveText("Source: no match in our reference lists");
});

test("dosing questions are not answered", async ({ page }) => {
  await signIn(page, a);
  const before = await historyCount();
  await typeCheck(page, pepperId, "how much carprofen should I give");
  await expect(page.getByTestId("dosing-refusal")).toHaveText(DOSING_SENTENCE);
  await expect(page.getByTestId("verdict-result")).toHaveCount(0);
  expect(await historyCount()).toBe(before);
});

test("F: chicken ingredients warn for Pepper (chicken allergy) and not for Miso", async ({ page }) => {
  await signIn(page, a);
  const ingredients = "Chicken, Chicken Meal, Brown Rice, Oatmeal, Chicken Fat (preserved with mixed tocopherols), Dried Beet Pulp";
  for (const [petId, expectWarning] of [
    [pepperId, true],
    [misoId, false],
  ] as const) {
    await page.goto(`/check?pet=${petId}`);
    await page.getByRole("tab", { name: "Pet food barcode" }).click();
    await page.getByRole("button", { name: "No barcode? Check an ingredient list instead" }).click();
    await page.getByLabel("Ingredient list (check it matches the label)").fill(ingredients);
    await page.getByRole("button", { name: "Confirm and check ingredients" }).click();
    const result = page.getByTestId("ingredients-result");
    await expect(result).toBeVisible();
    if (expectWarning) {
      await expect(result.getByTestId("allergen-warning")).toHaveText(
        /Contains chicken, chicken meal, and chicken fat\. Pepper has a logged chicken allergy\./,
      );
    } else {
      await expect(result.getByTestId("allergen-warning")).toHaveCount(0);
      await expect(result.getByTestId("no-allergen-match")).toBeVisible();
    }
    await expect(result.getByRole("link", { name: "Add to feeding plan" })).toBeVisible();
  }

  // A typed food name also triggers the allergy warning, independent of the verdict.
  await typeCheck(page, pepperId, "plain cooked chicken");
  await expect(page.getByTestId("allergen-warning")).toContainText("Pepper has a logged chicken allergy.");
  await expect(page.getByTestId("verdict-badge")).not.toHaveAttribute("data-verdict", "toxic");
});

test("result buttons prefill the Log and feeding plan forms", async ({ page }) => {
  await signIn(page, a);
  await typeCheck(page, pepperId, "grapes");
  await page.getByRole("link", { name: "Log this" }).click();
  await expect(page).toHaveURL(/\/log\?/);
  await expect(page.locator("#food_name")).toHaveValue("grapes");

  await page.goto(`/check?pet=${pepperId}`);
  await page.getByRole("tab", { name: "Pet food barcode" }).click();
  await page.getByRole("button", { name: "No barcode? Check an ingredient list instead" }).click();
  await page.getByLabel("Ingredient list (check it matches the label)").fill("Salmon, rice, oatmeal");
  await page.getByRole("button", { name: "Confirm and check ingredients" }).click();
  await page.getByRole("link", { name: "Add to feeding plan" }).click();
  await expect(page).toHaveURL(new RegExp(`/pets/${pepperId}/plans/new`));
  await expect(page.getByLabel("Ingredients (optional)")).toHaveValue("Salmon, rice, oatmeal");
});

test("E: barcode check digit and photo scanning", async ({ page }) => {
  await signIn(page, a);
  await page.goto(`/check?pet=${pepperId}`);
  await page.getByRole("tab", { name: "Pet food barcode" }).click();

  // Wrong check digit: rejected in the browser, no lookup (nothing cached).
  await page.getByLabel("Or type the barcode digits").fill("012345678906");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByTestId("check-error")).toContainText("check digit is wrong");
  const cached = await admin.from("product_cache").select("barcode").eq("barcode", "012345678906");
  expect(cached.data).toHaveLength(0);

  // Barcode photo: decoded by the ZXing WebAssembly fallback, normalized to 12 digits.
  await page.getByTestId("barcode-photo-input").setInputFiles("test_images/06_barcode_upca_not_in_database.png");
  if (hasOpffContact) {
    const fallback = page.getByTestId("ingredient-fallback");
    await expect(fallback).toContainText("Barcode 012345678905 is not in Open Pet Food Facts.");
    await expect(fallback.getByText("Photograph the ingredient list")).toBeVisible();
  } else {
    await expect(page.getByTestId("config-error")).toContainText("OPFF_CONTACT_EMAIL");
  }
});

test("H: every check is listed in Safety History with its source", async ({ page }) => {
  await signIn(page, a);
  await page.goto(`/check/history?pet=${pepperId}`);
  const rows = page.getByTestId("safety-check-row");
  await expect(rows.filter({ hasText: "grapes" }).first()).toContainText("Source: ASPCA");
  await expect(rows.filter({ hasText: "zorblax root" })).toContainText("Source: no match in our reference lists");
  await expect(rows.filter({ hasText: "Ingredients checked" }).first()).toContainText("Source: ingredient list typed by you");
  await expect(rows.first()).toContainText("checked by Alex");
  const total = await historyCount();
  await expect(rows).toHaveCount(total);
});

test.describe("live identification (needs ANTHROPIC_API_KEY and ANTHROPIC_MODEL)", () => {
  test.skip(!hasAnthropic, "Anthropic is not configured");
  test.setTimeout(180_000);

  test("G: clear Rx label is transcribed into editable fields, with no dose suggested", async ({ page }) => {
    await signIn(page, a);
    await page.goto(`/check?pet=${pepperId}`);
    await page.getByRole("tab", { name: "Medication label" }).click();
    await page.getByTestId("label-photo-input").setInputFiles("test_images/01_rx_label_clear.png");
    const card = page.getByTestId("label-result");
    await expect(card).toBeVisible({ timeout: 90_000 });
    await expect(card.getByLabel("Medication name")).toHaveValue(/carprofen/i);
    await expect(card.getByLabel("Strength")).toHaveValue(/25\s*mg/i);
    await expect(card.getByLabel("Count in package")).toHaveValue(/30/);
    await expect(card.getByLabel("Directions (as printed)")).not.toHaveValue("");
    await expect(card).toContainText(DOSING_SENTENCE);
    const href = await card.getByRole("link", { name: "Create medication" }).getAttribute("href");
    expect(href).toContain(`/pets/${pepperId}/medications/new`);
  });

  test("G: poor-quality label never invents a different strength", async ({ page }) => {
    await signIn(page, a);
    await page.goto(`/check?pet=${pepperId}`);
    await page.getByRole("tab", { name: "Medication label" }).click();
    await page.getByTestId("label-photo-input").setInputFiles("test_images/02_rx_label_poor_quality.png");
    const result = page.getByTestId("label-result").or(page.getByTestId("check-error"));
    await expect(result).toBeVisible({ timeout: 90_000 });
    if (await page.getByTestId("label-result").isVisible()) {
      const strength = await page.getByLabel("Strength").inputValue();
      expect(strength === "" || /25\s*mg/i.test(strength)).toBe(true);
    }
  });

  test("ingredient photo is transcribed, confirmed, then cross-checked", async ({ page }) => {
    await signIn(page, a);
    for (const [image, expectChicken] of [
      ["test_images/03_pet_food_ingredients_WITH_chicken.png", true],
      ["test_images/04_pet_food_ingredients_NO_chicken.png", false],
    ] as const) {
      await page.goto(`/check?pet=${pepperId}`);
      await page.getByRole("tab", { name: "Pet food barcode" }).click();
      await page.getByRole("button", { name: "No barcode? Check an ingredient list instead" }).click();
      await page.getByTestId("ingredient-photo-input").setInputFiles(image);
      const box = page.getByLabel("Ingredient list (check it matches the label)");
      await expect(box).not.toHaveValue("", { timeout: 90_000 });
      await page.getByRole("button", { name: "Confirm and check ingredients" }).click();
      const result = page.getByTestId("ingredients-result");
      await expect(result).toBeVisible();
      if (expectChicken) {
        const warning = result.getByTestId("allergen-warning");
        await expect(warning).toContainText("chicken meal");
        await expect(warning).toContainText("chicken fat");
      } else {
        await expect(result.getByTestId("allergen-warning")).toHaveCount(0);
      }
    }
  });

  test("OTC ibuprofen photo: verdict from the reference list, no pet dose", async ({ page }) => {
    await signIn(page, a);
    await page.goto(`/check?pet=${pepperId}`);
    await page.getByRole("tab", { name: "Photo" }).click();
    await page.getByLabel("Food, a medicine package, or something else").check();
    await page.getByLabel("Photo to check").setInputFiles("test_images/05_otc_ibuprofen_label.png");
    await page.getByRole("button", { name: "Identify and check" }).click();
    const card = page.getByTestId("verdict-result");
    await expect(card).toBeVisible({ timeout: 90_000 });
    // Seed expectation: identified as ibuprofen, verdict toxic for dogs from safety_reference.
    await expect(card.getByTestId("verdict-badge")).toHaveAttribute("data-verdict", "toxic");
    await expect(card).toContainText(/ibuprofen/i);
    await expect(card.getByTestId("source-line")).toContainText("Source:");
    await expect(card).not.toContainText(/\b\d+\s*mg\s*(per|\/)\s*(kg|lb)/i);
  });
});

test.describe("live plant identification (needs PLANTNET_API_KEY)", () => {
  test.skip(!process.env.PLANTNET_API_KEY, "Pl@ntNet is not configured");

  test("C (irrelevant photo half): a non-plant photo checked as a plant returns not_sure", async ({ page }) => {
    await signIn(page, a);
    await page.goto(`/check?pet=${misoId}`);
    await page.getByRole("tab", { name: "Photo" }).click();
    await page.getByLabel("A plant or flower").check();
    await page.getByLabel("Photo to check").setInputFiles("test_images/04_pet_food_ingredients_NO_chicken.png");
    await page.getByRole("button", { name: "Identify and check" }).click();
    const card = page.getByTestId("verdict-result");
    await expect(card).toBeVisible({ timeout: 60_000 });
    await expect(card.getByTestId("verdict-badge")).toHaveAttribute("data-verdict", "not_sure");
    await expect(card.getByTestId("verdict-headline")).toHaveText(NOT_SURE_SENTENCE);
  });
});

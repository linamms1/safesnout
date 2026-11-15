/**
 * Phase 2 acceptance checks, end to end in a phone-sized browser against the hosted
 * Supabase project. Test users and their household are created with the admin API
 * and deleted afterwards.
 *  A. Log a usual meal in 2 taps or fewer.
 *  B. Log a meal as "half" and one as "none"; both appear in history.
 *  C. A checks off a dose; B sees it live, gets the confirmation naming A and the
 *     time; Cancel saves nothing; Confirm saves with was_duplicate_confirmed.
 *  D. quantity_on_hand decreases; days remaining updates.
 *  E. A task created for the cat does not appear on the dog's screens.
 *  F. Weight entries are saved and listed.
 *  +  Undo a meal logged by mistake.
 */
import { expect, test, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, cleanup, createTestUser, hasSupabaseEnv, type TestUser } from "../helpers/supabase";

test.skip(!hasSupabaseEnv, "Supabase env vars are not set");
test.describe.configure({ mode: "serial" });

let admin: SupabaseClient;
let a: TestUser;
let b: TestUser;
let householdId = "";
let pepperId = "";
let misoId = "";
let carprofenId = "";

async function signIn(page: Page, user: TestUser) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/today/);
}

test.beforeAll(async () => {
  admin = adminClient();
  a = await createTestUser(admin, "p2a");
  b = await createTestUser(admin, "p2b");
  const created = await a.client.rpc("create_household", {
    p_name: "Phase 2 E2E",
    p_timezone: "America/Chicago",
    p_display_name: "Alex",
  });
  if (created.error) throw created.error;
  householdId = created.data as string;
  const join = await admin
    .from("household_members")
    .insert({ household_id: householdId, user_id: b.id, role: "member", display_name: "Jordan", email: b.email });
  if (join.error) throw join.error;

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

  const plan = await a.client.from("feeding_plans").insert({
    pet_id: pepperId,
    food_name: "Salmon & Rice",
    amount_text: "1 cup",
    meals_per_day: 3,
    meal_times: ["07:30", "12:00", "18:00"],
  });
  if (plan.error) throw plan.error;
  const med = await a.client
    .from("medications")
    .insert({
      pet_id: pepperId,
      name: "Carprofen",
      strength_text: "25 mg chewable tablet",
      directions_text: "1 tablet by mouth once daily with food.",
      doses_per_day: 1,
      dose_times: ["08:00"],
      quantity_per_dose: 1,
      quantity_on_hand: 6,
    })
    .select("id")
    .single();
  if (med.error) throw med.error;
  carprofenId = med.data.id;
  const task = await a.client.from("care_tasks").insert({
    household_id: householdId,
    pet_id: misoId,
    title: "Brush Miso's teeth",
    kind: "dental",
    recurrence_days: 2,
    next_due_at: new Date().toISOString(),
  });
  if (task.error) throw task.error;
});

test.afterAll(async () => {
  await cleanup(admin, [a, b], householdId ? [householdId] : []);
});

test("A + B + Undo: usual meal in 1 tap, other amounts in 2, history shows amounts, undo removes", async ({ page }) => {
  await signIn(page, a);
  await page.goto(`/today?pet=${pepperId}`);
  const cards = page.getByTestId("meal-card");
  await expect(cards).toHaveCount(3);

  // A: one tap logs the usual meal as "ate all".
  let taps = 0;
  await page.getByRole("button", { name: /Log Pepper's 7:30 AM meal .* as ate all/ }).click();
  taps++;
  await expect(cards.nth(0)).toHaveAttribute("data-logged", "true");
  await expect(cards.nth(0).getByText(/Ate all · logged by Alex at/)).toBeVisible();
  expect(taps).toBeLessThanOrEqual(2);

  // B: "half" and "none" in 2 taps each.
  await cards.nth(1).getByRole("button", { name: "Other amount" }).click();
  await cards.nth(1).getByRole("button", { name: "Ate half" }).click();
  await expect(cards.nth(1).getByText(/Ate half · logged by Alex/)).toBeVisible();
  await cards.nth(2).getByRole("button", { name: "Other amount" }).click();
  await cards.nth(2).getByRole("button", { name: "Skipped or refused" }).click();
  await expect(cards.nth(2).getByText(/Skipped or refused · logged by Alex/)).toBeVisible();

  await page.goto(`/history?pet=${pepperId}&type=meal`);
  const amounts = page.getByTestId("meal-amount");
  await expect(amounts).toHaveCount(3);
  await expect(amounts.filter({ hasText: "Ate half" })).toHaveCount(1);
  await expect(amounts.filter({ hasText: "Skipped or refused" })).toHaveCount(1);
  await expect(page.getByText(/logged by Alex/).first()).toBeVisible();

  // Undo: remove the 7:30 log from Today.
  await page.goto(`/today?pet=${pepperId}`);
  await page.getByRole("button", { name: "Undo Pepper's 7:30 AM meal log" }).click();
  await expect(cards.nth(0)).toHaveAttribute("data-logged", "false");
  await expect(cards.nth(0).getByText("Tap to log as ate all")).toBeVisible();
  await expect
    .poll(async () => (await admin.from("meal_logs").select("id", { count: "exact", head: true }).eq("pet_id", pepperId)).count)
    .toBe(2);
  // After the server round trip the card stays not-logged (no Undo button).
  await page.reload();
  await expect(cards.nth(0)).toHaveAttribute("data-logged", "false");
  await expect(cards.nth(1)).toHaveAttribute("data-logged", "true");
});

test("C + D: double-dose prevention across two members in real time", async ({ browser }) => {
  const ctxA = await browser.newContext({ ...test.info().project.use });
  const ctxB = await browser.newContext({ ...test.info().project.use });
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();
  try {
    await signIn(pageA, a);
    await signIn(pageB, b);
    await pageA.goto(`/today?pet=${pepperId}`);
    await pageB.goto(`/today?pet=${pepperId}`);
    await expect(pageB.locator("html")).toHaveAttribute("data-realtime", "on");
    await pageB.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true));

    const doseB = pageB.getByTestId("dose-card");
    await expect(doseB.getByText("Supply: 6 days left")).toBeVisible();

    // A checks off the morning dose.
    await pageA.getByRole("button", { name: "Check off Pepper's 8:00 AM Carprofen" }).click();
    await expect(pageA.getByTestId("dose-card").getByText(/Given by Alex at/)).toBeVisible();

    // B sees it without refreshing; D: supply went down.
    await expect(doseB.getByText(/Given by Alex at \d{1,2}:\d{2} [AP]M/)).toBeVisible();
    await expect(doseB.getByText("Supply: 5 days left")).toBeVisible();
    expect(await pageB.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);

    const doses = async () =>
      (await admin.from("medication_doses").select("was_duplicate_confirmed, given_by").eq("medication_id", carprofenId)).data!;
    expect(await doses()).toHaveLength(1);

    // B tries again: confirmation names A and the time, Cancel is the default.
    await pageB.getByRole("button", { name: /Pepper's 8:00 AM Carprofen already given/ }).click();
    const dialog = pageB.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(/Alex gave Pepper's Carprofen at \d{1,2}:\d{2} [AP]M\. Give another dose\?/);
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    expect(await doses()).toHaveLength(1);

    // Confirm saves with was_duplicate_confirmed = true.
    await pageB.getByRole("button", { name: /Pepper's 8:00 AM Carprofen already given/ }).click();
    await pageB.getByRole("alertdialog").getByRole("button", { name: "Give another dose" }).click();
    await expect.poll(async () => (await doses()).length).toBe(2);
    expect((await doses()).filter((d) => d.was_duplicate_confirmed)).toHaveLength(1);

    // D: quantity_on_hand 6 -> 4, days remaining shown on both screens.
    const med = await admin.from("medications").select("quantity_on_hand").eq("id", carprofenId).single();
    expect(Number(med.data!.quantity_on_hand)).toBe(4);
    await expect(doseB.getByText("Supply: 4 days left")).toBeVisible();
    await expect(pageA.getByTestId("dose-card").getByText("Supply: 4 days left")).toBeVisible();
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});

test("E: a cat-only care task never shows on the dog", async ({ page }) => {
  await signIn(page, a);
  await page.goto(`/today?pet=${misoId}`);
  await expect(page.getByTestId("care-task").filter({ hasText: "Brush Miso's teeth" })).toBeVisible();

  await page.goto(`/today?pet=${pepperId}`);
  await expect(page.getByRole("heading", { name: "Care tasks" })).toBeVisible();
  await expect(page.getByText("Brush Miso's teeth")).toHaveCount(0);
  await page.goto(`/log?pet=${pepperId}`);
  await expect(page.getByRole("heading", { name: "Log" })).toBeVisible();
  await expect(page.getByText("Brush Miso's teeth")).toHaveCount(0);
});

test("F: weight entries are saved and listed", async ({ page }) => {
  await signIn(page, a);
  await page.goto(`/log?pet=${pepperId}`);
  await page.getByLabel("Weight", { exact: true }).fill("37.6");
  await page.getByRole("button", { name: "Save weight" }).click();
  await expect(page.getByText("Weight saved for Pepper.")).toBeVisible();

  await page.goto(`/pets/${pepperId}?pet=${pepperId}`);
  await expect(page.getByTestId("weight-row").filter({ hasText: "37.6 lb" })).toBeVisible();
  await page.goto(`/history?pet=${pepperId}&type=weight`);
  await expect(page.getByText("Weight: 37.6 lb")).toBeVisible();
});

test("feeding plan and as-needed medication can be set up from the pet profile", async ({ page }) => {
  await signIn(page, a);
  await page.goto(`/pets/${misoId}/plans/new?pet=${misoId}`);
  await page.getByLabel("Food name").fill("Ocean Whitefish Pate");
  await page.getByLabel("Amount per meal").fill("1/2 can");
  await page.getByLabel("Meal time 1", { exact: true }).fill("07:00");
  await page.getByLabel("Meal time 2", { exact: true }).fill("18:30");
  await page.getByRole("button", { name: "Add plan" }).click();
  await expect(page.getByText("Feeding plan saved.")).toBeVisible();

  await page.goto(`/pets/${misoId}/medications/new?pet=${misoId}`);
  await page.getByLabel("Medication name").fill("Calming chew");
  await page.getByLabel("As needed (no fixed schedule)").check();
  await page.getByRole("button", { name: "Add medication" }).click();
  await expect(page.getByText("Medication saved.")).toBeVisible();

  await page.goto(`/today?pet=${misoId}`);
  await expect(page.getByTestId("meal-card")).toHaveCount(2);
  const prn = page.getByRole("button", { name: "Give a dose of Miso's Calming chew (as needed)" });
  await prn.click();
  await expect(page.getByText(/1 given today/)).toBeVisible();
  await prn.click();
  await expect(page.getByText(/2 given today/)).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

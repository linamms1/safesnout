/**
 * Acceptance checks A and B, end to end in a real browser (phone viewport) against
 * the hosted Supabase project. Test accounts are created with the admin API and
 * deleted afterwards.
 *  A. A creates a household and a pet, invites B by email, B joins and sees the pet.
 *  B. While B has the app open, A renames the pet; B sees it without refreshing.
 */
import { expect, test, type Page } from "@playwright/test";
import { adminClient, cleanup, createTestUser, hasSupabaseEnv, type TestUser } from "../helpers/supabase";

test.skip(!hasSupabaseEnv, "Supabase env vars are not set");

async function signIn(page: Page, user: TestUser, next?: string) {
  await page.goto(next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("signed-out visitors only reach the sign-in pages", async ({ page }) => {
  await page.goto("/today");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Ftoday/);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/sign-in/);
  await page.goto("/sign-up");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
});

test("A invites B, B joins and sees the pet, and a rename syncs live", async ({ browser }) => {
  const admin = adminClient();
  const a = await createTestUser(admin, "e2ea");
  const b = await createTestUser(admin, "e2eb");
  let householdId = "";

  try {
    const ctxA = await browser.newContext({ ...test.info().project.use });
    const ctxB = await browser.newContext({ ...test.info().project.use });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    // --- A: sign in, create household, add a pet --------------------------
    await signIn(pageA, a);
    await expect(pageA).toHaveURL(/\/onboarding/);
    await pageA.getByLabel("Household name").fill("E2E Household");
    await pageA.getByLabel("Time zone").selectOption("America/Chicago");
    await pageA.getByRole("button", { name: "Create household" }).click();

    await expect(pageA).toHaveURL(/\/pets\/new/);
    await pageA.getByLabel("Name", { exact: true }).fill("Pepper");
    await pageA.getByText("Dog", { exact: true }).click();
    await pageA.getByLabel("Breed").fill("Border Collie mix");
    await pageA.getByRole("button", { name: "Add pet" }).click();
    await expect(pageA.getByText("Pepper was added to the household.")).toBeVisible();

    const { data: membership } = await admin.from("household_members").select("household_id").eq("user_id", a.id).single();
    householdId = membership!.household_id;

    // --- A: invite B by email --------------------------------------------
    await pageA.goto("/settings");
    await pageA.getByLabel("Invite by email").fill(b.email);
    await pageA.getByRole("button", { name: "Create invite" }).click();
    const linkCode = pageA.locator("code", { hasText: "/invite/" }).first();
    await expect(linkCode).toBeVisible();
    const inviteUrl = new URL((await linkCode.textContent())!.trim());

    // --- B: open the invite link while signed out, sign in, join ----------
    await pageB.goto(inviteUrl.pathname);
    await expect(pageB).toHaveURL(/\/sign-in\?next=/);
    await pageB.getByLabel("Email").fill(b.email);
    await pageB.getByLabel("Password").fill(b.password);
    await pageB.getByRole("button", { name: "Sign in" }).click();
    await expect(pageB.getByRole("heading", { name: "Join E2E Household" })).toBeVisible();
    await pageB.getByRole("button", { name: "Join household" }).click();
    await expect(pageB).toHaveURL(/\/today/);
    const petsNavB = pageB.getByRole("navigation", { name: "Pets" });
    await expect(petsNavB.getByRole("link", { name: /Pepper/ })).toBeVisible();

    // --- Check B: live rename without refreshing -------------------------
    await expect(pageB.locator("html")).toHaveAttribute("data-realtime", "on");
    await pageB.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true));

    await pageA.goto("/pets");
    await pageA.getByRole("link", { name: "Edit Pepper" }).click();
    await pageA.getByLabel("Name", { exact: true }).fill("Pepper Jack");
    await pageA.getByRole("button", { name: "Save changes" }).click();
    await expect(pageA.getByText("Pepper Jack was saved.")).toBeVisible();

    await expect(petsNavB.getByRole("link", { name: /Pepper Jack/ })).toBeVisible();
    await expect(pageB.getByRole("heading", { name: "Pepper Jack" })).toBeVisible();
    // Same document: the page was not reloaded.
    expect(await pageB.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);

    await ctxA.close();
    await ctxB.close();
  } finally {
    await cleanup(admin, [a, b], householdId ? [householdId] : []);
  }
});

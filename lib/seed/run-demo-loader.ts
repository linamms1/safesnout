import type { SupabaseClient } from "@supabase/supabase-js";
import seedJson from "@/data/seed_demo.json";
import { buildDemoPayload, parseDemoSeed, seedOwnerEmail, type DemoSeed } from "./build-demo-payload";

/**
 * Shared by the Settings "Load / Reset demo data" action and `npm run seed:demo`.
 * Requires a SERVICE-ROLE client: it calls two RPCs that only service_role may execute.
 * Idempotent: running it again replaces the demo household's data with fresh seed data.
 */
export function loadDemoSeed(): DemoSeed {
  return parseDemoSeed(seedJson);
}

export function demoOwnerEmail(): string {
  return seedOwnerEmail(loadDemoSeed());
}

export function demoHouseholdKey(): string {
  return loadDemoSeed().household.key;
}

export async function runDemoLoader(admin: SupabaseClient, now: Date = new Date()) {
  const seed = loadDemoSeed();
  const emails = seed.household_members.map((m) => m.email.toLowerCase());

  const { data: users, error: lookupError } = await admin.rpc("admin_find_user_ids", { p_emails: emails });
  if (lookupError) throw new Error(`Could not look up demo member accounts: ${lookupError.message}`);
  const userIdsByEmail = Object.fromEntries(
    ((users ?? []) as { email: string; user_id: string }[]).map((u) => [u.email.toLowerCase(), u.user_id]),
  );

  const { payload, summary } = buildDemoPayload(seed, { now, userIdsByEmail });
  const { data: householdId, error } = await admin.rpc("load_demo_household", { payload });
  if (error) throw new Error(`Demo load failed: ${error.message}`);

  const unlinked = seed.household_members
    .filter((m) => !userIdsByEmail[m.email.toLowerCase()])
    .map((m) => m.email);

  return { householdId: householdId as string, summary, unlinkedMemberEmails: unlinked };
}

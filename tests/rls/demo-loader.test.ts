/**
 * Acceptance checks D and E against the hosted project:
 *  D. Loading creates the demo household with all pets and logs; running it again
 *     (Reset) returns it to the original state (same counts, fresh rows, same household id).
 *  E. Seed timestamps land at the right local time in the household time zone.
 * Only the demo household (demo_key from the seed file) is touched.
 */
import { describe, expect, it } from "vitest";
import seedJson from "@/data/seed_demo.json";
import { parseDemoSeed } from "@/lib/seed/build-demo-payload";
import { runDemoLoader } from "@/lib/seed/run-demo-loader";
import { formatTime, localDateString } from "@/lib/time";
import { adminClient, hasSupabaseEnv } from "../helpers/supabase";

const TABLES = [
  "pets",
  "pet_allergies",
  "feeding_plans",
  "meal_logs",
  "health_events",
  "weight_logs",
  "medications",
  "medication_doses",
  "care_tasks",
  "invites",
  "household_members",
] as const;

describe.skipIf(!hasSupabaseEnv)("demo data loader (hosted)", () => {
  const admin = hasSupabaseEnv ? adminClient() : (undefined as never);
  const seed = parseDemoSeed(seedJson);

  async function counts(householdId: string) {
    const out: Record<string, number> = {};
    for (const t of TABLES) {
      const { count, error } = await admin.from(t).select("*", { count: "exact", head: true }).eq("household_id", householdId);
      if (error) throw new Error(`${t}: ${error.message}`);
      out[t] = count ?? 0;
    }
    return out;
  }

  it("loads the full seed, and Reset restores the same state", async () => {
    const first = await runDemoLoader(admin);
    const c1 = await counts(first.householdId);

    const expectedMeals = first.summary.meal_logs;
    expect(c1).toEqual({
      pets: seed.pets.length,
      pet_allergies: seed.pet_allergies.length,
      feeding_plans: seed.feeding_plans.length,
      meal_logs: expectedMeals,
      health_events: seed.health_events.length,
      weight_logs: seed.weight_logs.length,
      medications: seed.medications.length,
      medication_doses: seed.medication_doses.length,
      care_tasks: seed.care_tasks.length,
      invites: seed.invites.length,
      household_members: expect.any(Number),
    });
    expect(c1.household_members).toBeGreaterThanOrEqual(seed.household_members.length);

    const { data: household } = await admin.from("households").select("*").eq("id", first.householdId).single();
    expect(household).toMatchObject({ is_demo: true, demo_key: seed.household.key, timezone: "America/Chicago" });

    // Simulate a user edit, then Reset.
    const { data: pepper } = await admin
      .from("pets")
      .select("id")
      .eq("household_id", first.householdId)
      .eq("name", "Pepper")
      .single();
    await admin.from("pets").update({ name: "Renamed" }).eq("id", pepper!.id);
    await admin.from("health_events").insert({ pet_id: pepper!.id, type: "other", household_id: first.householdId });

    const second = await runDemoLoader(admin);
    expect(second.householdId).toBe(first.householdId);
    expect(await counts(second.householdId)).toEqual({ ...c1, meal_logs: second.summary.meal_logs });

    const names = await admin.from("pets").select("name").eq("household_id", second.householdId).order("name");
    expect(names.data!.map((p) => p.name)).toEqual(["Biscuit", "Luna", "Miso", "Pepper"]);
  });

  it("stores UTC timestamps that display at the seed's local times (America/Chicago)", async () => {
    const { data: household } = await admin.from("households").select("id, timezone").eq("demo_key", seed.household.key).single();
    const tz = household!.timezone as string;
    const { data: pepper } = await admin.from("pets").select("id").eq("household_id", household!.id).eq("name", "Pepper").single();

    // Seed "-1d@18:14" — Pepper's dinner yesterday.
    const { data: dinner } = await admin
      .from("meal_logs")
      .select("logged_at, scheduled_for")
      .eq("pet_id", pepper!.id)
      .eq("notes", "Barely touched dinner, scratching a lot.")
      .single();
    expect(formatTime(dinner!.logged_at, tz)).toBe("6:14 PM");
    expect(formatTime(dinner!.scheduled_for, tz)).toBe("6:00 PM");
    const yesterday = new Date(Date.now() - 24 * 3600 * 1000);
    expect(localDateString(dinner!.logged_at, tz)).toBe(localDateString(yesterday, tz));

    // Seed "-1d@22:00" — the allergic flare-up.
    const { data: flare } = await admin
      .from("health_events")
      .select("occurred_at")
      .eq("pet_id", pepper!.id)
      .eq("type", "allergic_flare_up")
      .single();
    expect(formatTime(flare!.occurred_at, tz)).toBe("10:00 PM");

    // Seed dose "-6d@08:00" for carprofen maps to slot 0 (dose_times ["08:00"]).
    const { data: dup } = await admin
      .from("medication_doses")
      .select("slot_index, scheduled_for, was_duplicate_confirmed")
      .eq("pet_id", pepper!.id)
      .eq("was_duplicate_confirmed", true)
      .single();
    expect(dup!.slot_index).toBe(0);
    expect(formatTime(dup!.scheduled_for, tz)).toBe("8:00 AM");

    // quantity_on_hand is the seed value (not decremented by seeded doses).
    const { data: carprofen } = await admin.from("medications").select("quantity_on_hand").eq("pet_id", pepper!.id).single();
    expect(Number(carprofen!.quantity_on_hand)).toBe(6);
  });
});

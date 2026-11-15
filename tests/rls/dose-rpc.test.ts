/**
 * Double-dose prevention in the database (give_medication_dose), against the hosted
 * Supabase project with throwaway users that are deleted afterwards.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, cleanup, createTestUser, hasSupabaseEnv, type TestUser } from "../helpers/supabase";

const admin = hasSupabaseEnv ? adminClient() : (undefined as never);
const DATE = "2026-11-15";

describe.skipIf(!hasSupabaseEnv)("give_medication_dose", () => {
  let a: TestUser, b: TestUser, outsider: TestUser;
  let householdId = "";
  let petId = "";
  let scheduledMed = "";
  let prnMed = "";

  beforeAll(async () => {
    [a, b, outsider] = await Promise.all([
      createTestUser(admin, "dosea"),
      createTestUser(admin, "doseb"),
      createTestUser(admin, "dosex"),
    ]);
    const created = await a.client.rpc("create_household", {
      p_name: "Dose test household",
      p_timezone: "America/Chicago",
      p_display_name: "Alex",
    });
    expect(created.error).toBeNull();
    householdId = created.data as string;
    // B joins as a member (service role, to keep the test focused on doses).
    const join = await admin
      .from("household_members")
      .insert({ household_id: householdId, user_id: b.id, role: "member", display_name: "Jordan", email: b.email });
    expect(join.error).toBeNull();

    const pet = await a.client
      .from("pets")
      .insert({ household_id: householdId, name: "Pepper", species: "dog" })
      .select("id")
      .single();
    expect(pet.error).toBeNull();
    petId = pet.data!.id;

    const meds = await a.client
      .from("medications")
      .insert([
        {
          pet_id: petId,
          name: "Carprofen",
          doses_per_day: 1,
          dose_times: ["08:00"],
          quantity_per_dose: 1,
          quantity_on_hand: 2,
        },
        { pet_id: petId, name: "Calming chew", doses_per_day: null, dose_times: [], quantity_per_dose: 1, quantity_on_hand: 10 },
      ])
      .select("id, name");
    expect(meds.error).toBeNull();
    scheduledMed = meds.data!.find((m) => m.name === "Carprofen")!.id;
    prnMed = meds.data!.find((m) => m.name === "Calming chew")!.id;
  });

  afterAll(async () => {
    await cleanup(admin, [a, b, outsider], householdId ? [householdId] : []);
  });

  const give = (u: TestUser, med: string, slot: number, confirm: boolean) =>
    u.client.rpc("give_medication_dose", {
      p_medication_id: med,
      p_scheduled_date: DATE,
      p_slot_index: slot,
      p_confirm_duplicate: confirm,
    });
  const doseCount = async (med: string) =>
    (await admin.from("medication_doses").select("id", { count: "exact", head: true }).eq("medication_id", med)).count;
  const onHand = async (med: string) =>
    Number((await admin.from("medications").select("quantity_on_hand").eq("id", med).single()).data!.quantity_on_hand);

  it("A gives the morning dose: saved, quantity decreases", async () => {
    const res = await give(a, scheduledMed, 0, false);
    expect(res.error).toBeNull();
    expect(res.data).toMatchObject({ status: "saved", was_duplicate_confirmed: false });
    expect(await onHand(scheduledMed)).toBe(1);
    const row = await admin.from("medication_doses").select("*").eq("medication_id", scheduledMed).single();
    expect(row.data!.scheduled_for).toBe("2026-11-15T14:00:00+00:00");
  });

  it("B tries the same slot: conflict naming A, and nothing is saved", async () => {
    const res = await give(b, scheduledMed, 0, false);
    expect(res.error).toBeNull();
    expect(res.data).toMatchObject({ status: "conflict", reason: "slot_taken", given_by_name: "Alex" });
    expect((res.data as { given_at: string }).given_at).toBeTruthy();
    expect(await doseCount(scheduledMed)).toBe(1);
    expect(await onHand(scheduledMed)).toBe(1);
  });

  it("B confirms: saved with was_duplicate_confirmed = true", async () => {
    const res = await give(b, scheduledMed, 0, true);
    expect(res.data).toMatchObject({ status: "saved", was_duplicate_confirmed: true });
    expect(await doseCount(scheduledMed)).toBe(2);
    const dup = await admin
      .from("medication_doses")
      .select("was_duplicate_confirmed, given_by")
      .eq("medication_id", scheduledMed)
      .eq("was_duplicate_confirmed", true);
    expect(dup.data).toHaveLength(1);
    expect(await onHand(scheduledMed)).toBe(0);
  });

  it("quantity never goes below zero", async () => {
    await give(a, scheduledMed, 0, true);
    expect(await onHand(scheduledMed)).toBe(0);
  });

  it("rejects a slot outside the schedule", async () => {
    const res = await give(a, scheduledMed, 5, true);
    expect(res.error).not.toBeNull();
  });

  it("as-needed medication: 3 doses in a day, no conflict, each its own slot", async () => {
    const results = [];
    for (let i = 0; i < 3; i++) results.push((await give(a, prnMed, 0, false)).data as Record<string, unknown>);
    expect(results.map((r) => r.status)).toEqual(["saved", "saved", "saved"]);
    expect(results.map((r) => r.slot_index)).toEqual([0, 1, 2]);
    expect(results.every((r) => r.was_duplicate_confirmed === false)).toBe(true);
    expect(await onHand(prnMed)).toBe(7);
    const rows = await admin.from("medication_doses").select("scheduled_for").eq("medication_id", prnMed);
    expect(rows.data!.every((r) => r.scheduled_for === null)).toBe(true);
  });

  it("a non-member cannot give a dose", async () => {
    const before = await doseCount(prnMed);
    const res = await give(outsider, prnMed, 0, true);
    expect(res.error).not.toBeNull();
    expect(await doseCount(prnMed)).toBe(before);
  });

  it("a non-member cannot delete the household's meal logs", async () => {
    const meal = await a.client
      .from("meal_logs")
      .insert({ pet_id: petId, food_name: "Kibble", amount_eaten: "all" })
      .select("id")
      .single();
    expect(meal.error).toBeNull();
    const del = await outsider.client.from("meal_logs").delete().eq("id", meal.data!.id).select("id");
    expect(del.data ?? []).toHaveLength(0);
    // A member can undo it.
    const undo = await b.client.from("meal_logs").delete().eq("id", meal.data!.id).select("id");
    expect(undo.data).toHaveLength(1);
  });
});

/**
 * Phase 3 data rules, against the hosted Supabase project with throwaway users:
 * the reference loader is idempotent, safety_checks are private to the household,
 * and shared reference data (safety_reference, product_cache) is read-only for users.
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadSafetyReference } from "@/lib/safety/load-reference";
import { adminClient, cleanup, createTestUser, hasSupabaseEnv, type TestUser } from "../helpers/supabase";

const admin = hasSupabaseEnv ? adminClient() : (undefined as never);

describe.skipIf(!hasSupabaseEnv)("safety data", () => {
  let member: TestUser, outsider: TestUser;
  let householdId = "";
  let petId = "";

  beforeAll(async () => {
    [member, outsider] = await Promise.all([createTestUser(admin, "safem"), createTestUser(admin, "safex")]);
    const created = await member.client.rpc("create_household", {
      p_name: "Safety test household",
      p_timezone: "America/Chicago",
      p_display_name: "Alex",
    });
    expect(created.error).toBeNull();
    householdId = created.data as string;
    const pet = await member.client.from("pets").insert({ household_id: householdId, name: "Pepper", species: "dog" }).select("id").single();
    expect(pet.error).toBeNull();
    petId = pet.data!.id;
  });

  afterAll(async () => {
    await cleanup(admin, [member, outsider], householdId ? [householdId] : []);
  });

  it("the reference loader is idempotent (101 rows after loading twice)", async () => {
    const file = JSON.parse(readFileSync("data/safety_reference.json", "utf8"));
    const first = await loadSafetyReference(admin, file);
    const second = await loadSafetyReference(admin, file);
    expect(first.totalRows).toBe(101);
    expect(second.totalRows).toBe(101);
    expect(second.skipped).toEqual([]);
    const lily = await admin.from("safety_reference").select("genus, category").eq("ref_key", "lily").single();
    expect(lily.data).toEqual({ genus: ["Lilium", "Hemerocallis"], category: "plant" });
  });

  it("signed-in users can read reference data but cannot change it", async () => {
    const read = await member.client.from("safety_reference").select("id", { count: "exact", head: true });
    expect(read.count).toBe(101);
    const insert = await member.client.from("safety_reference").insert({
      category: "food",
      common_names: ["fake safe food"],
      dog_status: "non_toxic",
      cat_status: "non_toxic",
      source_name: "made up",
      source_url: "https://example.org",
    });
    expect(insert.error).not.toBeNull();
    const update = await member.client.from("safety_reference").update({ dog_status: "non_toxic" }).eq("ref_key", "grapes-raisins").select("id");
    expect(update.data ?? []).toHaveLength(0);
    const grapes = await admin.from("safety_reference").select("dog_status").eq("ref_key", "grapes-raisins").single();
    expect(grapes.data!.dog_status).toBe("toxic");
  });

  it("signed-in users cannot write the shared product cache", async () => {
    const res = await member.client.from("product_cache").insert({ barcode: "000000000000", source: "test", payload: { found: true } });
    expect(res.error).not.toBeNull();
  });

  it("a member records a check; only household members can see it", async () => {
    const ins = await member.client
      .from("safety_checks")
      .insert({
        household_id: householdId,
        pet_id: petId,
        check_type: "toxicity",
        input_kind: "text",
        input_text: "grapes",
        verdict: "toxic",
        verdict_text: "Grapes is toxic to dogs.",
        source_attribution: "Source: test",
      })
      .select("id, user_id")
      .single();
    expect(ins.error).toBeNull();
    expect(ins.data!.user_id).toBe(member.id);

    const mine = await member.client.from("safety_checks").select("id").eq("household_id", householdId);
    expect(mine.data).toHaveLength(1);
    const theirs = await outsider.client.from("safety_checks").select("id").eq("household_id", householdId);
    expect(theirs.data ?? []).toHaveLength(0);
    const forged = await outsider.client.from("safety_checks").insert({
      household_id: householdId,
      pet_id: petId,
      check_type: "toxicity",
      input_kind: "text",
      verdict: "safe",
      verdict_text: "x",
      source_attribution: "x",
    });
    expect(forged.error).not.toBeNull();
  });
});

/**
 * Acceptance check C: an account that is not in a household cannot read or write
 * that household's data, even calling the API directly. Runs against the hosted
 * Supabase project with throwaway users that are deleted afterwards.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  adminClient,
  anonClient,
  ANON_KEY,
  cleanup,
  createTestUser,
  hasSupabaseEnv,
  SUPABASE_URL,
  type TestUser,
} from "../helpers/supabase";

const admin = hasSupabaseEnv ? adminClient() : (undefined as never);

describe.skipIf(!hasSupabaseEnv)("Row Level Security: household isolation", () => {
  let a: TestUser, b: TestUser, c: TestUser;
  let householdA = "";
  let householdC = "";
  let petId = "";
  let inviteToken = "";

  beforeAll(async () => {
    [a, b, c] = await Promise.all([
      createTestUser(admin, "a"),
      createTestUser(admin, "b"),
      createTestUser(admin, "c"),
    ]);

    const created = await a.client.rpc("create_household", {
      p_name: "RLS test household",
      p_timezone: "America/Chicago",
      p_display_name: "Test A",
    });
    expect(created.error).toBeNull();
    householdA = created.data as string;

    const pet = await a.client
      .from("pets")
      .insert({ household_id: householdA, name: "Secret Pepper", species: "dog", weight_unit: "lb" })
      .select("id")
      .single();
    expect(pet.error).toBeNull();
    petId = pet.data!.id;

    const allergy = await a.client.from("pet_allergies").insert({ pet_id: petId, ingredient_term: "chicken" });
    expect(allergy.error).toBeNull();
    const meal = await a.client
      .from("meal_logs")
      .insert({ pet_id: petId, food_name: "Kibble", amount_eaten: "all", household_id: householdA });
    expect(meal.error).toBeNull();

    const invite = await a.client
      .from("invites")
      .insert({ household_id: householdA, email: b.email })
      .select("token")
      .single();
    expect(invite.error).toBeNull();
    inviteToken = invite.data!.token;

    const cHousehold = await c.client.rpc("create_household", {
      p_name: "Outsider household",
      p_timezone: "America/Chicago",
      p_display_name: "Test C",
    });
    expect(cHousehold.error).toBeNull();
    householdC = cHousehold.data as string;
  });

  afterAll(async () => {
    if (hasSupabaseEnv) await cleanup(admin, [a, b, c], [householdA, householdC]);
  });

  it("owner A can read their own pet (sanity check)", async () => {
    const { data } = await a.client.from("pets").select("id, name").eq("id", petId);
    expect(data).toEqual([{ id: petId, name: "Secret Pepper" }]);
  });

  it("outsider C cannot read A's household, pets, members, invites, allergies, or logs", async () => {
    for (const [table, column, value] of [
      ["households", "id", householdA],
      ["pets", "household_id", householdA],
      ["pets", "id", petId],
      ["household_members", "household_id", householdA],
      ["invites", "household_id", householdA],
      ["pet_allergies", "pet_id", petId],
      ["meal_logs", "pet_id", petId],
    ] as const) {
      const { data, error } = await c.client.from(table).select("*").eq(column, value);
      expect(error, `${table} select error`).toBeNull();
      expect(data, `${table} rows visible to outsider`).toEqual([]);
    }
    // Unfiltered: C only sees its own household's pets (none).
    const all = await c.client.from("pets").select("id");
    expect(all.data).toEqual([]);
  });

  it("outsider C cannot read pets through a raw REST call either", async () => {
    const session = (await c.client.auth.getSession()).data.session!;
    const res = await fetch(`${SUPABASE_URL}/rest/v1/pets?select=*&id=eq.${petId}`, {
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${session.access_token}` },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
  });

  it("signed-out (anon) requests get nothing", async () => {
    const anon = anonClient();
    const { data } = await anon.from("pets").select("*").eq("id", petId);
    expect(data ?? []).toEqual([]);
  });

  it("outsider C cannot insert a pet into A's household", async () => {
    const { error } = await c.client
      .from("pets")
      .insert({ household_id: householdA, name: "Intruder", species: "cat", weight_unit: "lb" });
    expect(error).not.toBeNull();
  });

  it("outsider C cannot attach rows to A's pet, even by spoofing household_id", async () => {
    const allergy = await c.client.from("pet_allergies").insert({ pet_id: petId, ingredient_term: "beef" });
    expect(allergy.error).not.toBeNull();
    const meal = await c.client
      .from("meal_logs")
      .insert({ pet_id: petId, household_id: householdC, food_name: "Spoof", amount_eaten: "all" });
    expect(meal.error).not.toBeNull();
  });

  it("outsider C cannot update or delete A's pet", async () => {
    const upd = await c.client.from("pets").update({ name: "Hacked" }).eq("id", petId).select("id");
    expect(upd.data ?? []).toEqual([]);
    const del = await c.client.from("pets").delete().eq("id", petId).select("id");
    expect(del.data ?? []).toEqual([]);
    const check = await admin.from("pets").select("name").eq("id", petId).single();
    expect(check.data!.name).toBe("Secret Pepper");
  });

  it("outsider C cannot accept an invite addressed to someone else", async () => {
    const { error } = await c.client.rpc("accept_invite", { p_token: inviteToken });
    expect(error).not.toBeNull();
    const still = await c.client.from("pets").select("id").eq("id", petId);
    expect(still.data).toEqual([]);
  });

  it("signed-in users cannot call the service-only demo RPCs", async () => {
    const load = await c.client.rpc("load_demo_household", { payload: { household: { demo_key: "x" } } });
    expect(load.error).not.toBeNull();
    const find = await c.client.rpc("admin_find_user_ids", { p_emails: [a.email] });
    expect(find.error).not.toBeNull();
  });

  it("users cannot flag their own household as the demo household", async () => {
    const { error } = await c.client.from("households").update({ is_demo: true, demo_key: "demo_home" }).eq("id", householdC);
    expect(error).not.toBeNull();
  });

  it("B sees nothing before joining, sees the pet after accepting the invite", async () => {
    const before = await b.client.from("pets").select("id").eq("id", petId);
    expect(before.data).toEqual([]);

    const accepted = await b.client.rpc("accept_invite", { p_token: inviteToken, p_display_name: "Test B" });
    expect(accepted.error).toBeNull();
    expect(accepted.data).toBe(householdA);

    const after = await b.client.from("pets").select("id, name").eq("id", petId);
    expect(after.data).toEqual([{ id: petId, name: "Secret Pepper" }]);
  });

  it("member B cannot promote themself, invite people, or remove the owner", async () => {
    const promote = await b.client
      .from("household_members")
      .update({ role: "owner" })
      .eq("household_id", householdA)
      .eq("user_id", b.id);
    expect(promote.error).not.toBeNull();

    const invite = await b.client.from("invites").insert({ household_id: householdA, email: "x@example.com" });
    expect(invite.error).not.toBeNull();

    const removeOwner = await b.client
      .from("household_members")
      .delete()
      .eq("household_id", householdA)
      .eq("user_id", a.id)
      .select("id");
    expect(removeOwner.data ?? []).toEqual([]);
  });

  it("outsider C still cannot read A's pet after B joined", async () => {
    const { data } = await c.client.from("pets").select("id").eq("household_id", householdA);
    expect(data).toEqual([]);
  });
});

import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Household, Member, Pet } from "@/lib/types";

export const ACTIVE_HOUSEHOLD_COOKIE = "ss_household";

/** The signed-in user, or a redirect to sign-in. */
export const requireUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  return { supabase, user };
});

export interface HouseholdContext {
  user: { id: string; email: string };
  household: Household;
  me: Member;
  memberships: { household: Household; me: Member }[];
  pets: Pet[];
  isOwner: boolean;
}

/** Memberships of the signed-in user (RLS limits rows to their own households). */
export const getMemberships = cache(async () => {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("household_members")
    .select("*, household:households(*)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Could not load your households: ${error.message}`);
  return (data ?? []).map((row) => {
    const { household, ...me } = row as Member & { household: Household };
    return { household, me: me as Member };
  });
});

/**
 * Active household for this request. Users with no household are sent to onboarding.
 */
export const requireHousehold = cache(async (): Promise<HouseholdContext> => {
  const { supabase, user } = await requireUser();
  const memberships = await getMemberships();
  if (memberships.length === 0) redirect("/onboarding");

  const cookieStore = await cookies();
  const wanted = cookieStore.get(ACTIVE_HOUSEHOLD_COOKIE)?.value;
  const active = memberships.find((m) => m.household.id === wanted) ?? memberships[0];

  const { data: pets, error } = await supabase
    .from("pets")
    .select("*")
    .eq("household_id", active.household.id)
    .order("created_at", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw new Error(`Could not load pets: ${error.message}`);

  return {
    user: { id: user.id, email: user.email ?? "" },
    household: active.household,
    me: active.me,
    memberships,
    pets: (pets ?? []) as Pet[],
    isOwner: active.me.role === "owner",
  };
});

/** Pet chosen with ?pet=<id>, defaulting to the first pet. */
export function selectPet(pets: Pet[], petParam: string | string[] | undefined): Pet | null {
  const id = Array.isArray(petParam) ? petParam[0] : petParam;
  return pets.find((p) => p.id === id) ?? pets[0] ?? null;
}
